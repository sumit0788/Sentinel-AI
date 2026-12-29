// How good are the one-minute forecast and the decisions? Plays many simulated
// problems and compares each forecast with what really happened.
// Needs the Python service. Writes ml/models/forecast_metrics.json.
//   node scripts/evaluate-forecast.mjs           measure the settings in use
//   node scripts/evaluate-forecast.mjs --tune    compare settings on separate runs
import { writeFileSync } from 'node:fs';
import { decide, DEFAULT_COSTS } from '../backend/services/decisions.js';
import { createMlClient } from '../backend/services/mlClient.js';
import { crossingTime, futureRows, project, SETTINGS, startTracking, STEPS, summarise, track } from '../backend/services/forecast.js';
import { describeNormal, learnNormal, startNormal } from '../backend/services/normal.js';
import { ACTIONS, rankActions, simulateActions } from '../backend/services/remediation.js';
import { FAULTS, FLEET, nextMetrics } from '../backend/services/simulator.js';
import { clamp, FEATURES, FEATURE_RANGES } from '../backend/services/telemetry.js';

// --set doubt=0.3,grow=1 tries other settings without editing the code.
const trial = process.argv[process.argv.indexOf('--set') + 1];
if (process.argv.includes('--set')) trial.split(',').forEach((pair) => { const [k, v] = pair.split('='); SETTINGS[k] = Number(v); });

const TICK = 2000;
const WARM = 30;
const LENGTH = 95;
const ml = createMlClient({ origin: process.env.ML_API_ORIGIN || 'http://127.0.0.1:8000', timeoutMs: 20000 });
await ml.predictBatch([FLEET[0].baseline]);
const engine = ml.getEngine();
if (engine.name !== 'xgboost') throw new Error('Start the Python service first.');

async function score(rows) {
  const parts = [];
  for (let i = 0; i < rows.length; i += 8000) {
    const { risks, by } = await ml.predictRisk(rows.slice(i, i + 8000));
    if (by !== 'xgboost') throw new Error('The model stopped answering.');
    parts.push(risks);
  }
  return parts.flat();
}

function generator(seed) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

// Every server, calm and with each fault, for each seed. The fault starts at a random moment.
function play(seeds) {
  const runs = [];
  for (const seed of seeds) {
    const random = generator(seed * 7919);
    for (const profile of FLEET) {
      for (const type of [null, ...Object.keys(FAULTS)]) {
        const server = { ...profile, metrics: { ...profile.baseline }, fault: null };
        const startsAt = WARM + 5 + Math.floor(random() * 20);
        const readings = [];
        for (let t = 0; t < LENGTH; t += 1) {
          if (t === startsAt && type) server.fault = { type };
          server.metrics = nextMetrics(server, random);
          readings.push(server.metrics);
        }
        runs.push({ profile, type, startsAt, readings });
      }
    }
  }
  return runs;
}
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const r4 = (x) => Number(x.toFixed(4));

if (process.argv.includes('--tune')) {
  const runs = play([101, 102]);
  const actual = await score(runs.flatMap((r) => r.readings));
  for (const alpha of [0.5, 0.7]) for (const beta of [0.2, 0.35]) for (const doubt of [0.01, 0.2, 0.4, 0.7]) {
    const settings = { ...SETTINGS, alpha, beta, doubt };
    const rows = [];
    const truth = [];
    const calmRow = [];
    runs.forEach((run, k) => {
      const state = startTracking(run.readings[0]);
      run.readings.forEach((m, t) => {
        if (t) track(state, m, settings);
        if (t < WARM || t % 3) return;
        for (const step of STEPS) {
          if (t + step >= LENGTH) continue;
          rows.push(Object.fromEntries(project(state, step, settings).map((p, i) => [FEATURES[i], clamp(p.mean, ...FEATURE_RANGES[FEATURES[i]])])));
          truth.push(actual[k * LENGTH + t + step]);
          calmRow.push(!run.type);
        }
      });
    });
    const risks = await score(rows);
    const errors = risks.map((r, i) => Math.abs(r - truth[i]));
    console.log('error', r4(mean(errors)), 'on calm servers', r4(mean(errors.filter((_, i) => calmRow[i]))), JSON.stringify(settings));
  }
  process.exit(0);
}

// Seeds 101 and 102 chose the settings, and 1 to 24 were looked at while designing the rules. These are fresh.
const quick = process.argv.includes('--quick'); // one of the tuning seeds, for trying ideas
const runs = play(quick ? [101] : [31, 32, 33]);
const actual = await score(runs.flatMap((r) => r.readings));
const totals = STEPS.map(() => ({ error: [], still: [], inside: [] }));
const early = [];
let warnedLate = 0;
let calmChecks = 0;
let calmWarnings = 0;
let calmOdd = 0;
let calmActs = 0;
let calmWatches = 0;
const calmErrors = { error: [], still: [], inside: [] };
const picks = [];

for (const [k, run] of runs.entries()) {
  const risk = actual.slice(k * LENGTH, (k + 1) * LENGTH);
  const state = startTracking(run.readings[0]);
  const normal = startNormal();
  const origins = [];
  const rows = [];
  run.readings.forEach((m, t) => {
    if (t) track(state, m);
    learnNormal(normal, m, risk[t] < engine.threshold);
    if (t < WARM) return;
    origins.push({ t, normal: describeNormal(normal) });
    rows.push(...futureRows(state), ...simulateActions(m));
  });
  const scores = await score(rows);
  const width = rows.length / origins.length;
  let firstWarning = null;
  let firstAct = null;
  let streak = 0;
  origins.forEach((origin, i) => {
    const { t } = origin;
    const part = scores.slice(i * width, (i + 1) * width);
    const points = summarise(part.slice(0, -4), engine.threshold, TICK);
    const calm = !run.type || t < run.startsAt;
    points.forEach((p, s) => {
      const then = risk[t + STEPS[s]];
      if (then === undefined || (run.type && t < run.startsAt && t + STEPS[s] >= run.startsAt)) return; // nobody can foresee a fault that has not begun
      if (!run.type && s === STEPS.length - 1) {
        calmErrors.error.push(Math.abs(p.risk - then));
        calmErrors.still.push(Math.abs(risk[t] - then));
        calmErrors.inside.push(then >= p.low - 0.005 && then <= p.high + 0.005 ? 1 : 0);
      }
      totals[s].error.push(Math.abs(p.risk - then));
      totals[s].still.push(Math.abs(risk[t] - then));
      totals[s].inside.push(then >= p.low - 0.005 && then <= p.high + 0.005 ? 1 : 0);
    });
    const crossing = points.at(-1).chanceOver >= 0.6 ? crossingTime(risk[t], points, engine.threshold) : null;
    const server = {
      ...run.profile, metrics: run.readings[t], prediction: { probability: risk[t] }, forecast: points, normal: origin.normal,
      actions: rankActions(risk[t], part.slice(-4).map((probability) => ({ probability })))
    };
    const choice = decide(server, engine, DEFAULT_COSTS);
    streak = choice.kind === 'act' ? streak + 1 : 0;
    if (calm) {
      calmChecks += 1;
      if (crossing) calmWarnings += 1;
      if (Object.values(origin.normal).some((n) => n.unusual)) calmOdd += 1;
      if (streak >= 2) calmActs += 1;
      if (choice.kind === 'watch') calmWatches += 1;
    } else {
      if (firstWarning === null && crossing) firstWarning = t;
      if (firstAct === null && streak >= 2) firstAct = { t, action: choice.action };
    }
  });
  if (run.type) {
    const crossed = risk.findIndex((r, t) => t >= run.startsAt && r >= engine.threshold);
    if (crossed >= 0) {
      if (firstWarning !== null && firstWarning < crossed) early.push(((crossed - firstWarning) * TICK) / 1000);
      else warnedLate += 1;
    }
    picks.push({ type: run.type, server: run.profile.id, right: firstAct ? ACTIONS[firstAct.action].fixes === run.type : null, action: firstAct?.action, wait: firstAct ? ((firstAct.t - run.startsAt) * TICK) / 1000 : null });
  }
}

early.sort((a, b) => a - b);
const acted = picks.filter((p) => p.right !== null);
const report = {
  settings: SETTINGS, faults: picks.length, calmRuns: runs.length - picks.length, checks: totals[0].error.length,
  horizons: totals.map((t, i) => ({ seconds: (STEPS[i] * TICK) / 1000, error: r4(mean(t.error)), still: r4(mean(t.still)), inside: r4(mean(t.inside)) })),
  earlyWarning: { warned: early.length, crossed: early.length + warnedLate, medianSeconds: early[Math.floor(early.length / 2)], falseShare: r4(calmWarnings / calmChecks) },
  calm: { error: r4(mean(calmErrors.error)), still: r4(mean(calmErrors.still)), inside: r4(mean(calmErrors.inside)), watchShare: r4(calmWatches / calmChecks) },
  unusualFalseShare: r4(calmOdd / calmChecks),
  decisions: { acted: acted.length, right: acted.filter((p) => p.right).length, medianSeconds: acted.map((p) => p.wait).sort((a, b) => a - b)[Math.floor(acted.length / 2)], falseShare: r4(calmActs / calmChecks) }
};
console.log(JSON.stringify(report));
const wrong = {};
acted.filter((p) => !p.right).forEach((p) => { const key = `${p.type} on ${p.server} -> ${p.action}`; wrong[key] = (wrong[key] || 0) + 1; });
console.log('Wrong first choice:', wrong);
console.log('Never acted:', picks.filter((p) => p.right === null).map((p) => `${p.type} on ${p.server}`).join(', ') || 'none');
if (!quick) writeFileSync(new URL('../ml/models/forecast_metrics.json', import.meta.url), `${JSON.stringify(report, null, 2)}\n`);
