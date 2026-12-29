import assert from 'node:assert/strict';
import test from 'node:test';
import { createDecisionDesk, decide, DEFAULT_COSTS, diagnose } from '../services/decisions.js';
import { createFleet } from '../services/fleet.js';
import { createScoreboard, crossingTime, project, startTracking, STEPS, track } from '../services/forecast.js';
import { createIncidentLog } from '../services/incidents.js';
import { createMlClient, predictWithFallback } from '../services/mlClient.js';
import { describeNormal, learnNormal, startNormal } from '../services/normal.js';
import { FLEET } from '../services/simulator.js';
import { parseMetrics } from '../services/telemetry.js';

const LINES = { threshold: 0.15, criticalThreshold: 0.5 };
const at = (risk) => ({ id: 's', name: 'S', prediction: { probability: risk, contributions: [{ label: 'CPU', logOdds: 1 }] } });
const offline = () => createMlClient({ origin: 'http://ml', fetchImpl: async () => { throw new Error('down'); } });

test('one noisy reading does not open an incident, two in a row do', () => {
  const log = createIncidentLog();
  [0.3, 0.05, 0.3].forEach((r) => log.observe(at(r), LINES));
  assert.equal(log.list().length, 0);
  log.observe(at(0.3), LINES);
  assert.equal(log.list()[0].status, 'open');
});

test('an incident escalates once and closes only when risk is clearly down', () => {
  const log = createIncidentLog();
  [0.3, 0.3, 0.6, 0.7].forEach((r) => log.observe(at(r), LINES));
  assert.equal(log.list()[0].events.filter((e) => e.message.startsWith('Escalated')).length, 1);
  [0.13, 0.13, 0.13, 0.13].forEach((r) => log.observe(at(r), LINES)); // under the line, above 80% of it
  assert.equal(log.list()[0].status, 'open');
  [0.1, 0.1, 0.1].forEach((r) => log.observe(at(r), LINES));
  assert.equal(log.list()[0].status, 'resolved');
});

test('the forecast follows a climb and lets it flatten out', () => {
  const calm = FLEET[0].baseline;
  const state = startTracking(calm);
  let disk = calm.disk;
  for (let i = 0; i < 12; i += 1) track(state, { ...calm, disk: (disk += (99 - disk) * 0.1) });
  const at = (step) => project(state, step)[2].mean;
  assert.ok(at(3) > disk && at(30) > at(3));
  assert.ok(at(30) < 115, 'a straight line would shoot far past full');
  assert.ok(Math.abs(project(state, 30)[0].mean - calm.cpu) < 0.01, 'a steady reading stays put');
});

test('the crossing time is read off the forecast', () => {
  const points = [{ seconds: 10, risk: 0.1 }, { seconds: 20, risk: 0.2 }];
  assert.equal(crossingTime(0.05, points, 0.15), 15);
  assert.equal(crossingTime(0.05, points, 0.5), null);
  assert.equal(crossingTime(0.2, points, 0.15), null); // already over
});

test('forecasts are marked against what happened, except after a fix', () => {
  const board = createScoreboard();
  const points = STEPS.map(() => ({ risk: 0.3, low: 0.2, high: 0.4 }));
  board.record('a', 0, 0.1, points);
  board.record('b', 0, 0.1, points);
  board.forget('b');
  for (let t = 1; t <= 30; t += 1) board.settle(t, () => 0.35);
  assert.deepEqual(board.list(2000)[0], { seconds: 6, count: 1, error: 0.05, still: 0.25, inside: 1 });
});

test('a slow fault is unusual and never becomes the new normal', () => {
  const calm = FLEET[4].baseline;
  const state = startNormal();
  for (let i = 0; i < 40; i += 1) learnNormal(state, { ...calm, disk: 30 + (i % 2) }, true);
  assert.equal(describeNormal(state).disk.unusual, false);
  for (let i = 0; i < 40; i += 1) learnNormal(state, { ...calm, disk: 60 }, true);
  assert.equal(describeNormal(state).disk.unusual, true);
  assert.ok(describeNormal(state).disk.usual < 32);
});

const ENGINE = { name: 'xgboost', ...LINES };
const troubled = (changes = {}) => ({
  id: 's', name: 'S', role: 'Database', source: 'simulated', metrics: { ...FLEET[3].baseline, disk: 95 },
  normal: Object.fromEntries(Object.entries(FLEET[3].baseline).map(([k, usual]) => [k, { usual, unusual: false }])),
  prediction: { probability: 0.7 }, forecast: [{ risk: 0.8, chanceOver: 1 }],
  actions: [['add_capacity', 0.05], ['clear_disk', 0.1], ['restart_workers', 0.3], ['restore_cooling', 0.6]].map(([id, riskAfter]) => ({ id, label: id, riskAfter })),
  ...changes
});

test('the decision treats the cause, not whichever fix scores lowest', () => {
  assert.equal(diagnose(troubled()).cause.feature, 'disk');
  const d = decide(troubled(), ENGINE, DEFAULT_COSTS);
  assert.equal(d.action, 'clear_disk');
  assert.equal(d.waitCost, 400000);           // 80% x 500,000
  assert.equal(d.saves, 400000 - 2000 - 50000);
});

test('it waits when calm, watches when unsure, and calls a person when no fix pays', () => {
  const calm = { prediction: { probability: 0.05 }, forecast: [{ risk: 0.06, chanceOver: 0 }] };
  assert.equal(decide(troubled(calm), ENGINE, DEFAULT_COSTS).kind, 'wait');
  assert.equal(decide(troubled({ ...calm, forecast: [{ risk: 0.12, chanceOver: 0.3 }] }), ENGINE, DEFAULT_COSTS).kind, 'watch');
  const dear = { ...DEFAULT_COSTS, fix: { ...DEFAULT_COSTS.fix, clear_disk: 900000 } };
  assert.equal(decide(troubled(), ENGINE, dear).kind, 'call');
});

test('the autopilot confirms first, respects its limits and checks its own work', () => {
  const desk = createDecisionDesk();
  assert.equal(desk.review(troubled(), ENGINE).act, null); // off by default
  desk.setAutopilot(true, 'Test');
  assert.equal(desk.review(troubled(), ENGINE).act, 'clear_disk');
  desk.acted(troubled(), 'clear_disk', 'Autopilot', true);
  for (let i = 0; i < 3; i += 1) assert.equal(desk.review(troubled(), ENGINE).act, null); // cooling down
  const done = desk.snapshot().log.find((e) => e.kind === 'done');
  assert.equal(done.expected, 0.1);
  assert.equal(done.actual, 0.7);

  const hot = troubled({ metrics: { ...FLEET[3].baseline, temperature: 95 }, actions: troubled().actions.map((a) => ({ ...a, riskAfter: 0.1 })) });
  const careful = createDecisionDesk();
  careful.setAutopilot(true, 'Test');
  careful.review(hot, ENGINE);
  const { decision, act } = careful.review(hot, ENGINE);
  assert.equal(act, null);
  assert.match(decision.hold, /approve/);
  careful.review(troubled(), { ...ENGINE, name: 'fallback' });
  assert.equal(careful.review(troubled(), { ...ENGINE, name: 'fallback' }).act, null);
  assert.match(careful.setCosts({ fix: { clear_disk: -1 } }), /clear_disk/);
});

test('when the ML service is down the backup model answers and says so', async () => {
  const ml = offline();
  const { results } = await ml.predictBatch([FLEET[0].baseline]);
  assert.equal(ml.getEngine().name, 'fallback');
  assert.ok(results[0].probability < 0.15);
});

test('backup model explanations add up to its prediction', () => {
  const p = predictWithFallback({ ...FLEET[3].baseline, cpu: 90, disk: 95 });
  const total = p.contributions.reduce((sum, c) => sum + c.logOdds, p.baseLogOdds);
  assert.ok(Math.abs(1 / (1 + Math.exp(-total)) - p.probability) < 1e-3);
});

test('the matching fix cures a fault, any other fix leaves it running', async () => {
  const fleet = createFleet({ ml: offline(), tickMs: 2000 });
  await fleet.tick();
  fleet.injectFault('app-01', 'disk_fill');
  for (let i = 0; i < 40; i += 1) await fleet.tick();
  const server = () => fleet.snapshot().servers.find((s) => s.id === 'app-01');
  assert.ok(server().metrics.disk > 90);
  assert.equal(fleet.applyAction('app-01', 'restore_cooling', 'Test').faultStillActive, true);
  assert.equal(server().fault.type, 'disk_fill');
  assert.equal(fleet.applyAction('app-01', 'clear_disk', 'Test').faultStillActive, false);
  assert.equal(server().fault, null);
});

test('a real machine can report but cannot be broken on purpose', async () => {
  const fleet = createFleet({ ml: offline(), tickMs: 2000 });
  fleet.reportFromAgent({ id: 'laptop', name: 'Laptop', metrics: FLEET[0].baseline, estimated: [] });
  await fleet.tick();
  assert.equal(fleet.injectFault('laptop', 'memory_leak'), null);
  assert.equal(fleet.applyAction('laptop', 'clear_disk', 'Test'), null);
});

test('missing and out-of-range readings are rejected', () => {
  assert.match(parseMetrics({ ...FLEET[0].baseline, cpu: 140 }).error, /cpu/);
  const { disk: _disk, ...partial } = FLEET[0].baseline;
  assert.match(parseMetrics(partial).error, /disk/);
  assert.ok(parseMetrics(FLEET[0].baseline).metrics);
});
