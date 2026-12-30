import assert from 'node:assert/strict';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { normalizeOrigin, productionProblems } from '../config/env.js';
import { createMlClient } from '../services/mlClient.js';
import { FLEET } from '../services/simulator.js';

const good = {
  JWT_SECRET: 'a'.repeat(44),
  SESSION_SECRET: 'b'.repeat(44),
  FRONTEND_ORIGIN: 'https://site.example',
  DATABASE_URL: 'postgresql://user:pass@db.example/app'
};

test('production starts only with real secrets, a public frontend and a database', () => {
  assert.deepEqual(productionProblems(good), []);
  assert.deepEqual(productionProblems({ ...good, DATABASE_URL: '', DB_HOST: 'h', DB_NAME: 'n', DB_USER: 'u' }), []);
  for (const change of [
    { JWT_SECRET: undefined }, { SESSION_SECRET: 'short' }, { DATABASE_URL: undefined },
    { FRONTEND_ORIGIN: undefined }, { FRONTEND_ORIGIN: 'http://localhost:5173' }, { FRONTEND_ORIGIN: 'http://site.example' },
    { GOOGLE_CLIENT_ID: 'id', GOOGLE_CALLBACK_URL: 'http://localhost:5001/auth/google/callback' }
  ]) assert.equal(productionProblems({ ...good, ...change }).length, 1, JSON.stringify(change));
});

test('a problem never repeats the secret it is about', () => {
  assert.ok(!productionProblems({ ...good, JWT_SECRET: 'hunter2' }).join().includes('hunter2'));
});

test('a slash at the end of the frontend address does not break CORS', () => {
  assert.equal(normalizeOrigin('https://site.example/'), 'https://site.example');
});

test('after a failure the ML service is left alone for a while, then asked again', async () => {
  let calls = 0;
  const ml = createMlClient({ origin: 'http://ml', retryMs: 40, fetchImpl: async () => { calls += 1; throw new Error('down'); } });
  const rows = [FLEET[0].baseline];
  for (let i = 0; i < 5; i += 1) await ml.predictBatch(rows);
  assert.equal(calls, 1);
  await new Promise((resolve) => setTimeout(resolve, 60));
  await ml.predictBatch(rows);
  assert.equal(calls, 2);
});

test('the ML key is sent only when there is one', async () => {
  const seen = [];
  const fetchImpl = async (_url, options) => { seen.push(options.headers['x-ml-key']); throw new Error('down'); };
  await createMlClient({ origin: 'http://ml', apiKey: 'k', fetchImpl }).predictBatch([FLEET[0].baseline]);
  await createMlClient({ origin: 'http://ml', fetchImpl }).predictBatch([FLEET[0].baseline]);
  assert.deepEqual(seen, ['k', undefined]);
});

test('rows go to the ML service compressed and with two decimals', async () => {
  let sent;
  const fetchImpl = async (url, options) => {
    if (url.endsWith('/health')) return Response.json({ version: 'v', threshold: 0.15, criticalThreshold: 0.5 });
    if (url.endsWith('/predict/risk')) {
      assert.equal(options.headers['Content-Encoding'], 'gzip');
      sent = JSON.parse(gunzipSync(options.body)).rows;
      return Response.json({ version: 'v', risks: [0.2] });
    }
    return Response.json({ version: 'v', results: [{}], inferenceMs: 1 });
  };
  const ml = createMlClient({ origin: 'http://ml', fetchImpl });
  await ml.predictBatch([FLEET[0].baseline]);
  assert.deepEqual(await ml.predictRisk([{ ...FLEET[0].baseline, cpu: 41.23456 }]), { risks: [0.2], by: 'xgboost' });
  assert.equal(sent[0][0], 41.23);
});

test('a sleeping ML service is woken once, and nobody waits for it', async () => {
  let asleep = true;
  let finishWaking;
  let health = 0;
  const fetchImpl = async (url) => {
    if (url.endsWith('/health')) {
      health += 1;
      if (asleep && health === 1) throw new DOMException('slow', 'TimeoutError');
      if (asleep) await new Promise((resolve) => { finishWaking = resolve; });
      return Response.json({ version: 'v', threshold: 0.15, criticalThreshold: 0.5 });
    }
    return Response.json({ version: 'v', results: [{}], inferenceMs: 1 });
  };
  const ml = createMlClient({ origin: 'http://ml', retryMs: 0, fetchImpl });
  const rows = [FLEET[0].baseline];
  for (let i = 0; i < 4; i += 1) await ml.predictBatch(rows);
  ml.wake();
  assert.equal(health, 2); // the first try, then one patient request
  assert.equal(ml.getEngine().name, 'fallback');
  asleep = false;
  finishWaking();
  await new Promise((resolve) => setTimeout(resolve, 10));
  await ml.predictBatch(rows);
  assert.equal(ml.getEngine().name, 'xgboost');
  const before = health;
  ml.wake();
  assert.equal(health, before); // awake already
});
