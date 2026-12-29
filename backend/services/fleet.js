import { createDecisionDesk } from './decisions.js';
import { createScoreboard, crossingTime, futureRows, readingsAhead, restart, SAMPLES, startTracking, STEPS, summarise, track } from './forecast.js';
import { createIncidentLog } from './incidents.js';
import { describeNormal, learnNormal, startNormal } from './normal.js';
import { ACTIONS, ACTION_IDS, rankActions, simulateActions } from './remediation.js';
import { FAULTS, FLEET, nextMetrics } from './simulator.js';
import { roundMetrics } from './telemetry.js';

export const HISTORY = 60;
const SURE = 0.6; // share of forecast futures over the line before we say "it will cross"
const AGENT_TIMEOUT_MS = 20000;

export function createFleet({ ml, tickMs, profiles = FLEET, random = Math.random }) {
  let servers = profiles.map((p) => ({ ...p, metrics: { ...p.baseline }, fault: null, history: [] }));
  let trace = null;
  let tickNumber = 0;
  let running = false;
  const incidents = createIncidentLog();
  const desk = createDecisionDesk();
  const scoreboard = createScoreboard();
  const notes = new Map(); // what is remembered about each server: its trend and its normal range
  const find = (id) => servers.find((s) => s.id === id);

  // One pass of the pipeline: read, score, decide. Broadcasting is the caller's job.
  async function tick() {
    if (running) return false; // never let a slow pass overlap the next one
    running = true;
    try {
      const t0 = performance.now();
      const cutoff = Date.now() - AGENT_TIMEOUT_MS;
      servers = servers.filter((s) => s.source === 'simulated' || s.lastSeen > cutoff);
      const batch = servers;
      const readings = batch.map((s) => (s.source === 'simulated' ? nextMetrics(s, random) : s.metrics));

      const t1 = performance.now();
      const width = 1 + ACTION_IDS.length;
      const rows = readings.flatMap((m) => [m, ...simulateActions(m)]);
      const { results, inferenceMs } = await ml.predictBatch(rows);
      const engine = ml.getEngine();

      // Look a minute ahead: score many possible futures of every server with the same model.
      batch.forEach((server, i) => {
        if (!notes.has(server.id)) notes.set(server.id, { trend: startTracking(readings[i]), normal: startNormal() });
        else track(notes.get(server.id).trend, readings[i]);
      });
      const futures = batch.flatMap((s) => futureRows(notes.get(s.id).trend));
      const ahead = await ml.predictRisk(futures);
      const usable = ahead.by === engine.name;
      const t2 = performance.now();
      const span = STEPS.length * SAMPLES;
      const next = tickNumber + 1;
      scoreboard.settle(next, (id) => {
        const i = batch.findIndex((s) => s.id === id);
        return i < 0 ? undefined : results[i * width].probability;
      });
      const wanted = [];
      const at = new Date().toISOString();
      batch.forEach((server, i) => {
        const [prediction, ...afterActions] = results.slice(i * width, (i + 1) * width);
        server.metrics = readings[i];
        server.prediction = prediction;
        server.actions = rankActions(prediction.probability, afterActions);
        server.history = [...server.history, { at, risk: prediction.probability, ...readings[i] }].slice(-HISTORY);
        const note = notes.get(server.id);
        learnNormal(note.normal, readings[i], prediction.probability < engine.threshold);
        server.normal = describeNormal(note.normal);
        server.forecast = usable ? summarise(ahead.risks.slice(i * span, (i + 1) * span), engine.threshold, tickMs) : null;
        server.ahead = readingsAhead(note.trend);
        const sure = server.forecast?.at(-1).chanceOver >= SURE;
        server.crossesInSeconds = sure ? crossingTime(prediction.probability, server.forecast, engine.threshold) : null;
        if (server.forecast) scoreboard.record(server.id, next, prediction.probability, server.forecast);
        incidents.observe(server, engine);
        const { decision, act } = desk.review(server, engine);
        server.decision = decision;
        if (act) wanted.push([server.id, act]);
      });
      const t3 = performance.now();

      wanted.forEach(([id, act]) => applyAction(id, act, 'Autopilot', true));

      tickNumber += 1;
      const ms = (a, b) => Number((b - a).toFixed(2));
      trace = {
        tick: tickNumber, at, servers: batch.length, rows: rows.length, futures: futures.length,
        collectMs: ms(t0, t1), predictMs: ms(t1, t2), inferenceMs, decideMs: ms(t2, t3)
      };
      return true;
    } finally {
      running = false;
    }
  }

  function injectFault(id, type) {
    const server = find(id);
    if (!server || !Object.hasOwn(FAULTS, type)) return null;
    if (server.source !== 'simulated') return null; // never pretend to break a real machine
    server.fault = { type, label: FAULTS[type].label, startedAt: new Date().toISOString() };
    return server;
  }

  function clearFaults() {
    servers.forEach((s) => { s.fault = null; });
  }

  function applyAction(id, actionId, person, automatic = false) {
    const server = find(id);
    if (!server || !Object.hasOwn(ACTIONS, actionId) || server.source !== 'simulated') return null;
    const action = ACTIONS[actionId];
    if (server.actions) desk.acted(server, actionId, person, automatic);
    const curesCause = server.fault?.type === action.fixes;
    const hidden = server.fault && !curesCause;
    server.metrics = roundMetrics(action.apply(server.metrics));
    if (notes.has(id)) restart(notes.get(id).trend, server.metrics);
    scoreboard.forget(id);
    if (curesCause) server.fault = null;
    incidents.note(id, `${person} applied: ${action.label.toLowerCase()}${hidden ? '. The cause is still active' : ''}`);
    return { server, curesCause, faultStillActive: Boolean(hidden) };
  }

  function reportFromAgent({ id, name, metrics, estimated }) {
    let server = find(id);
    if (server?.source === 'simulated') return null;
    if (!server) {
      server = { id, name, role: 'Real machine', owner: 'You', source: 'agent', fault: null, history: [] };
      servers = [server, ...servers];
    }
    Object.assign(server, { metrics, estimated, lastSeen: Date.now() });
    return server;
  }

  function snapshot() {
    const engine = ml.getEngine();
    const scored = servers.filter((s) => s.prediction);
    const count = (level) => scored.filter((s) => s.prediction.riskLevel === level).length;
    return {
      servers: scored.map(({ baseline: _baseline, lastSeen: _lastSeen, ...rest }) => rest),
      incidents: incidents.list(),
      summary: { total: scored.length, healthy: count('Healthy'), warning: count('Warning'), critical: count('Critical') },
      engine, trace, tickMs, desk: desk.snapshot(), track: scoreboard.list(tickMs)
    };
  }

  return {
    tick, snapshot, injectFault, clearFaults, applyAction, reportFromAgent, acknowledge: incidents.acknowledge,
    setAutopilot: desk.setAutopilot, setCosts: desk.setCosts
  };
}
