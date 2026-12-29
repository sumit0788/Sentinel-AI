// Records a real run for the front page: a disk fills up, the model notices, the best fix is applied.
// Needs the Python service running. Run it again after retraining: npm run record-demo
import { readFileSync, writeFileSync } from 'node:fs';
import { createFleet } from '../backend/services/fleet.js';
import { createMlClient } from '../backend/services/mlClient.js';
import { FEATURES } from '../backend/services/telemetry.js';

const SERVER = 'database-05';
const FAULT_AT = 5;
const ACT_AT_RISK = 0.75;
const CALM_AFTER = 12;

// A fixed seed, so the same model always gives the same recording.
let seed = 11;
const random = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

const ml = createMlClient({ origin: process.env.ML_API_ORIGIN || 'http://127.0.0.1:8000', timeoutMs: 10000 });
const tickMs = 2000;
const fleet = createFleet({ ml, tickMs, random });
const frames = [];
let fixAt = null;
let applied = null;
let topCause = null;

for (let i = 0; i < 80; i += 1) {
  if (i === FAULT_AT) fleet.injectFault(SERVER, 'disk_fill');
  await fleet.tick();
  const { servers, engine } = fleet.snapshot();
  if (engine.name !== 'xgboost') throw new Error('The main model is not answering, so there is nothing worth recording.');
  const round = (x, d) => Number(x.toFixed(d));
  const broken = servers.find((s) => s.id === SERVER);
  frames.push({
    servers: servers.map((s) => ({
      risk: round(s.prediction.probability, 3),
      values: FEATURES.map((f) => s.metrics[f]),
      push: FEATURES.map((f) => round(s.prediction.contributions.find((c) => c.feature === f).logOdds, 2))
    })),
    fixes: broken.actions.map((a) => ({ id: a.id, after: round(a.riskAfter, 3) }))
  });
  if (fixAt === null && broken.prediction.probability >= ACT_AT_RISK) {
    [applied] = broken.actions;
    topCause = broken.prediction.contributions[0].label;
    fleet.applyAction(SERVER, applied.id, 'Demo');
    fixAt = i;
  }
  if (fixAt !== null && i >= fixAt + CALM_AFTER) break;
}
if (fixAt === null) throw new Error('The fault never became critical.');

const { servers, engine } = fleet.snapshot();
const m = JSON.parse(readFileSync(new URL('../ml/models/metrics.json', import.meta.url), 'utf8'));
const served = m.comparison.find((c) => c.name === m.served);
const demo = {
  tickMs, features: FEATURES, faultAt: FAULT_AT, fixAt, broken: servers.findIndex((s) => s.id === SERVER),
  threshold: engine.threshold, criticalThreshold: engine.criticalThreshold, applied: applied.id, topCause,
  servers: servers.map(({ id, name, role }) => ({ id, name, role })),
  actions: Object.fromEntries(servers[0].actions.map((a) => [a.id, a.label])),
  frames,
  model: {
    name: m.served, train: m.data.train, test: m.data.test, baseRate: m.data.baseRate, majorityAccuracy: m.majorityAccuracy,
    accuracy: served.accuracyAtHalf, rocAuc: served.rocAuc, recall: served.recall, precision: served.precision,
    leakedMeanRisk: m.leakage.servedMeanRisk,
    calibration: m.calibration.map(({ predicted, actual }) => ({ predicted, actual }))
  }
};
writeFileSync(new URL('../frontend/src/data/demo.json', import.meta.url), JSON.stringify(demo));
console.log(`${frames.length} frames. Fault at ${FAULT_AT}, "${applied.label}" at ${fixAt}. Main cause: ${topCause}.`);
console.log(frames.map((f) => Math.round(f.servers[demo.broken].risk * 100)).join(' '));
console.log(frames[fixAt].fixes);
