import { existsSync, readFileSync } from 'fs';
import { gzipSync } from 'zlib';
import { FEATURES } from './telemetry.js';

const MODELS_DIR = new URL('../../ml/models/', import.meta.url);
const fallbackModel = JSON.parse(readFileSync(new URL('fallback_model.json', MODELS_DIR), 'utf8'));

const LABELS = {
  cpu: ['CPU', '%'],
  ram: ['Memory', '%'],
  disk: ['Disk', '%'],
  temperature: ['Temperature', '°C'],
  latency: ['Network latency', 'ms'],
  throughput: ['Throughput', 'req/s'],
  error_rate: ['Error rate', '%'],
  response_time: ['Response time', 'ms'],
  active_processes: ['Processes', ''],
  uptime_hours: ['Uptime', 'h']
};

const WAKE_TIMEOUT_MS = 120000;
const AWAKE_MS = 10 * 60000; // free services sleep after 15 minutes

const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const round4 = (x) => Number(x.toFixed(4));
const round2 = (x) => Math.round(x * 100) / 100;

// Compressed, because a host counts every byte sent and a forecast is over a thousand rows every two seconds.
const post = (body) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' },
  body: gzipSync(JSON.stringify(body))
});

export function readModelMetrics() {
  return JSON.parse(readFileSync(new URL('metrics.json', MODELS_DIR), 'utf8'));
}

// Written by scripts/evaluate-forecast.mjs. Null until it has been run.
export function readForecastMetrics() {
  const file = new URL('forecast_metrics.json', MODELS_DIR);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
}

// Backup model: a logistic regression trained on the same rows as the main
// one. Its explanation is exact too: weight x distance from the average.
export function predictWithFallback(metrics) {
  const contributions = FEATURES.map((feature, i) => ({
    feature,
    label: LABELS[feature][0],
    unit: LABELS[feature][1],
    value: metrics[feature],
    logOdds: round4(((metrics[feature] - fallbackModel.mean[i]) / fallbackModel.scale[i]) * fallbackModel.coef[i])
  })).sort((a, b) => Math.abs(b.logOdds) - Math.abs(a.logOdds));
  const probability = sigmoid(contributions.reduce((sum, c) => sum + c.logOdds, fallbackModel.intercept));

  return {
    probability: round4(probability),
    riskLevel:
      probability >= fallbackModel.criticalThreshold
        ? 'Critical'
        : probability >= fallbackModel.threshold
          ? 'Warning'
          : 'Healthy',
    baseProbability: round4(sigmoid(fallbackModel.intercept)),
    baseLogOdds: round4(fallbackModel.intercept),
    contributions
  };
}

export function createMlClient({ origin, apiKey, timeoutMs = 2000, retryMs = 10000, fetchImpl = fetch }) {
  let engine = { name: 'unknown' };
  let waking = false;
  let answeredAt = 0; // when the service last answered
  let retryAt = 0; // after a failure, use the backup for a while instead of waiting on every check

  function setEngine(next) {
    if (next.name !== engine.name) console.log(`Prediction engine: ${next.name} (${next.version})`);
    engine = next;
  }

  async function call(path, options = {}) {
    const response = await fetchImpl(`${origin}${path}`, {
      ...options,
      headers: { ...options.headers, ...(apiKey ? { 'x-ml-key': apiKey } : {}) },
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!response.ok) throw new Error(`ML service answered ${response.status}`);
    return response.json();
  }

  // A free host puts the service to sleep and needs about a minute to start it.
  // One patient request does that, while the backup model keeps answering.
  function wake() {
    if (waking || Date.now() - answeredAt < AWAKE_MS) return;
    waking = true;
    fetchImpl(`${origin}/health`, { signal: AbortSignal.timeout(WAKE_TIMEOUT_MS) })
      .then((response) => {
        if (!response.ok) return;
        answeredAt = Date.now();
        retryAt = 0;
      })
      .catch(() => {})
      .finally(() => { waking = false; });
  }

  // One request for every row, instead of one per server.
  async function predictBatch(rows) {
    try {
      if (waking || Date.now() < retryAt) throw new Error('Waiting before asking the ML service again');
      if (engine.name !== 'xgboost') {
        const health = await call('/health');
        if (health.threshold === undefined) throw new Error('ML service is an older version');
        setEngine({
          name: 'xgboost',
          version: health.version,
          threshold: health.threshold,
          criticalThreshold: health.criticalThreshold
        });
      }
      const body = await call('/predict/batch', post({ items: rows }));
      answeredAt = Date.now();
      // The service may have been restarted with a newly trained model.
      if (body.version !== engine.version) engine = { name: 'unknown' };
      return { results: body.results, inferenceMs: body.inferenceMs };
    } catch (error) {
      if (Date.now() >= retryAt) retryAt = Date.now() + retryMs;
      if (error.name === 'TimeoutError') { // no answer at all: probably asleep
        answeredAt = 0;
        wake();
      }
      const started = performance.now();
      setEngine({
        name: 'fallback',
        version: fallbackModel.version,
        threshold: fallbackModel.threshold,
        criticalThreshold: fallbackModel.criticalThreshold
      });
      const results = rows.map(predictWithFallback);
      return { results, inferenceMs: Number((performance.now() - started).toFixed(2)) };
    }
  }

  // Scores only, no reasons, for the thousand or so rows a forecast needs.
  // Says which model answered, so a forecast is never mixed with another model's score.
  async function predictRisk(rows) {
    if (engine.name === 'xgboost') {
      try {
        // Readings have at most two decimals, so more in a forecast is only weight.
        const body = await call('/predict/risk', post({ rows: rows.map((r) => FEATURES.map((f) => round2(r[f]))) }));
        return { risks: body.risks, by: 'xgboost' };
      } catch (_error) {
        // predictBatch notices and switches the engine on the next check.
      }
    }
    return { risks: rows.map((r) => predictWithFallback(r).probability), by: 'fallback' };
  }

  return { predictBatch, predictRisk, wake, getEngine: () => engine };
}
