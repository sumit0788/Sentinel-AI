import express from 'express';
import cors from 'cors';
import fetch from 'node-fetch';
import { createServer } from 'http';
import { Server } from 'socket.io';

const app = express();
const port = process.env.PORT || 5001;
const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: '*' } });

app.use(cors());
app.use(express.json());

const model = trainLogisticRegression();
let serverState = [];
let alerts = [];
let reports = [];
const PYTHON_MODEL_NAME = 'random_forest';

const SERVER_PROFILES = [
  { id: 'srv-01', name: 'App Server 01', role: 'Application', cpu: 34, ram: 52, disk: 42, temperature: 58, errorRate: 0.18, network: 120, latency: 95, throughput: 210, responseTime: 175, activeProcesses: 132, uptimeHours: 920, healthScore: 84 },
  { id: 'srv-02', name: 'Compute Node 02', role: 'Compute', cpu: 62, ram: 68, disk: 55, temperature: 66, errorRate: 0.88, network: 232, latency: 118, throughput: 180, responseTime: 195, activeProcesses: 178, uptimeHours: 740, healthScore: 72 },
  { id: 'srv-03', name: 'Database Pool 05', role: 'Database', cpu: 84, ram: 76, disk: 91, temperature: 69, errorRate: 1.05, network: 150, latency: 135, throughput: 160, responseTime: 220, activeProcesses: 192, uptimeHours: 680, healthScore: 58 },
  { id: 'srv-04', name: 'API Gateway 04', role: 'API', cpu: 48, ram: 41, disk: 50, temperature: 61, errorRate: 0.72, network: 310, latency: 88, throughput: 240, responseTime: 150, activeProcesses: 125, uptimeHours: 1020, healthScore: 78 },
  { id: 'srv-05', name: 'Cache Cluster 07', role: 'Cache', cpu: 39, ram: 47, disk: 30, temperature: 53, errorRate: 0.25, network: 96, latency: 65, throughput: 264, responseTime: 122, activeProcesses: 108, uptimeHours: 980, healthScore: 90 },
  { id: 'srv-06', name: 'Auth Service 09', role: 'Authentication', cpu: 78, ram: 69, disk: 62, temperature: 64, errorRate: 0.94, network: 178, latency: 140, throughput: 170, responseTime: 205, activeProcesses: 164, uptimeHours: 820, healthScore: 64 }
];

function createInitialServers() {
  return Promise.all(SERVER_PROFILES.map(createServer));
}

function metricsFromProfile(profile) {
  return {
    cpu: profile.cpu,
    ram: profile.ram,
    disk: profile.disk,
    temperature: profile.temperature,
    latency: profile.latency ?? 0,
    throughput: profile.throughput ?? 0,
    errorRate: profile.errorRate ?? 0,
    responseTime: profile.responseTime ?? 0,
    activeProcesses: profile.activeProcesses ?? 0,
    uptimeHours: profile.uptimeHours ?? 0,
    healthScore: profile.healthScore ?? null
  };
}

async function createServer(profile) {
  const metrics = metricsFromProfile(profile);
  const prediction = await predictFailure(metrics);
  return {
    ...profile,
    ...metrics,
    probability: prediction.probability,
    healthScore: prediction.healthScore ?? computeHealthScore(prediction.probability),
    status: prediction.riskLevel,
    dangerLabel: prediction.dangerLabel,
    recommendation: prediction.recommendation,
    rootCause: prediction.rootCause,
    estimatedDowntime: prediction.estimatedDowntime,
    predictedConfidence: prediction.predictedConfidence,
    explanation: prediction.explanation,
    timeline: generateTimeline(profile, prediction),
    history: generateMetricHistory(profile),
    lastUpdated: new Date().toISOString()
  };
}

function generateMetricHistory(profile) {
  const points = 16;
  const makeHistory = (base, variance) => Array.from({ length: points }, (_, index) => {
    const drift = ((index / points) - 0.5) * variance;
    const jitter = (Math.random() - 0.5) * (variance * 0.6);
    return Number(Math.min(100, Math.max(0, base + drift + jitter)).toFixed(1));
  });

  return {
    cpu: makeHistory(profile.cpu, 18),
    ram: makeHistory(profile.ram, 14),
    disk: makeHistory(profile.disk, 10),
    temperature: makeHistory(profile.temperature, 8),
    errorRate: makeHistory(profile.errorRate * 50, 20).map((value) => Number((value / 50).toFixed(2))),
    network: makeHistory(profile.network, 70)
  };
}

function generateTimeline(profile, prediction) {
  const now = Date.now();
  const format = (timestamp) => new Date(timestamp).toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' });
  const events = [
    { time: format(now - 12 * 60 * 1000), message: 'Normal operation detected' },
    { time: format(now - 9 * 60 * 1000), message: 'Traffic spike incoming' },
    { time: format(now - 6 * 60 * 1000), message: 'CPU utilization increased' }
  ];

  if (prediction.healthScore < 50) {
    events.push({ time: format(now - 4 * 60 * 1000), message: 'Resource contention detected' });
    events.push({ time: format(now - 2 * 60 * 1000), message: 'AI warning issued' });
  } else {
    events.push({ time: format(now - 4 * 60 * 1000), message: 'Performance drift observed' });
    events.push({ time: format(now - 1 * 60 * 1000), message: 'Stability remains acceptable' });
  }

  return events;
}

function sigmoid(value) {
  return 1 / (1 + Math.exp(-value));
}

function computeHealthScore(probabilityPercent) {
  return Number(Math.max(5, 100 - probabilityPercent).toFixed(0));
}

function trainLogisticRegression() {
  const samples = [];
  const labels = [];

  for (let index = 0; index < 180; index += 1) {
    const cpu = 40 + Math.random() * 60;
    const ram = 30 + Math.random() * 60;
    const disk = 35 + Math.random() * 60;
    const temperature = 45 + Math.random() * 35;
    const errorRate = Math.random() * 2;

    const riskScore =
      (cpu > 80 ? 0.4 : 0) +
      (ram > 75 ? 0.35 : 0) +
      (disk > 85 ? 0.35 : 0) +
      (temperature > 72 ? 0.25 : 0) +
      (errorRate > 1.1 ? 0.35 : 0);

    const label = riskScore > 0.85 + Math.random() * 0.2 ? 1 : 0;

    samples.push([cpu, ram, disk, temperature, errorRate]);
    labels.push(label);
  }

  const means = samples[0].map(() => 0);
  const scales = samples[0].map(() => 1);

  for (const sample of samples) {
    sample.forEach((value, index) => {
      means[index] += value;
    });
  }

  means.forEach((value, index) => {
    means[index] = value / samples.length;
  });

  for (const sample of samples) {
    sample.forEach((value, index) => {
      const diff = value - means[index];
      scales[index] += diff * diff;
    });
  }

  scales.forEach((value, index) => {
    scales[index] = Math.sqrt(value / samples.length) || 1;
  });

  const normalized = samples.map((sample) =>
    sample.map((value, index) => (value - means[index]) / scales[index])
  );

  let weights = Array.from({ length: 5 }, () => (Math.random() - 0.5) * 0.05);
  let bias = 0;

  for (let step = 0; step < 900; step += 1) {
    let gradientW = Array.from({ length: 5 }, () => 0);
    let gradientB = 0;

    for (let row = 0; row < normalized.length; row += 1) {
      const features = normalized[row];
      const label = labels[row];
      const z = bias + features.reduce((sum, value, index) => sum + value * weights[index], 0);
      const probability = sigmoid(z);
      const error = probability - label;

      features.forEach((value, index) => {
        gradientW[index] += error * value;
      });
      gradientB += error;
    }

    const scale = normalized.length;
    weights = weights.map((value, index) => value - 0.04 * gradientW[index] / scale);
    bias -= 0.04 * gradientB / scale;
  }

  return { weights, bias, means, scales };
}

function predictFailureJS(metrics) {
  const features = [metrics.cpu, metrics.ram, metrics.disk, metrics.temperature, metrics.errorRate];
  const normalized = features.map((value, index) => (value - model.means[index]) / model.scales[index]);
  const z = model.bias + normalized.reduce((sum, value, index) => sum + value * model.weights[index], 0);
  const probability = sigmoid(z);

  let riskLevel = 'Healthy';
  let dangerLabel = 'Operational';
  if (probability > 0.92) {
    riskLevel = 'Critical';
    dangerLabel = 'Imminent failure';
  } else if (probability > 0.78) {
    riskLevel = 'High risk';
    dangerLabel = 'Critical alert';
  } else if (probability > 0.6) {
    riskLevel = 'Warning';
    dangerLabel = 'Performance degradation';
  } else if (probability > 0.45) {
    riskLevel = 'Watch';
    dangerLabel = 'Increased variance';
  }

  const healthScore = Number(Math.max(5, 100 - probability * 100).toFixed(0));
  const estimatedDowntime = probability > 0.78 ? `${Math.max(6, Math.round((1 - probability) * 100))} mins` : `${Math.max(12, Math.round((1 - probability) * 120))} mins`;
  const confidence = Number((0.9 + Math.min(0.1, probability * 0.1)).toFixed(2));

  const rootCause = metrics.cpu > 80 ? 'CPU saturation' : metrics.ram > 75 ? 'Memory pressure' : metrics.disk > 85 ? 'Disk utilization spike' : metrics.temperature > 72 ? 'Thermal drift' : 'Error bursts';
  const recommendation = probability > 0.92 ? 'Restart service and reroute traffic' : probability > 0.78 ? 'Scale pods and clear logs' : probability > 0.6 ? 'Investigate memory/disk pressure' : 'Monitor and balance load';

  const explanation = [
    { label: 'CPU', value: `${metrics.cpu}%`, weight: Number((metrics.cpu / 100).toFixed(2)) },
    { label: 'RAM', value: `${metrics.ram}%`, weight: Number((metrics.ram / 100).toFixed(2)) },
    { label: 'Disk', value: `${metrics.disk}%`, weight: Number((metrics.disk / 100).toFixed(2)) },
    { label: 'Temperature', value: `${metrics.temperature}°C`, weight: Number((metrics.temperature / 100).toFixed(2)) },
    { label: 'Error rate', value: `${metrics.errorRate}`, weight: Number((Math.min(metrics.errorRate, 2) / 2).toFixed(2)) }
  ];

  return {
    probability: Number((probability * 100).toFixed(0)),
    riskLevel,
    dangerLabel,
    explanation,
    recommendation,
    rootCause,
    healthScore,
    estimatedDowntime,
    predictedConfidence: `${Math.round(confidence * 100)}%`
  };
}

async function fetchPythonPrediction(metrics) {
  try {
    const response = await fetch('http://localhost:8000/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cpu: metrics.cpu,
        ram: metrics.ram,
        disk: metrics.disk,
        temperature: metrics.temperature,
        latency: metrics.latency ?? 0,
        throughput: metrics.throughput ?? 0,
        error_rate: metrics.errorRate ?? 0,
        response_time: metrics.responseTime ?? 0,
        active_processes: metrics.activeProcesses ?? 0,
        uptime_hours: metrics.uptimeHours ?? 0,
        health_score: metrics.healthScore ?? null
      })
    });

    if (!response.ok) {
      throw new Error(`Python ML service returned ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.warn('Python ML service unavailable, falling back to built-in model:', error.message);
    return null;
  }
}

async function predictFailure(metrics) {
  const pythonPrediction = await fetchPythonPrediction(metrics);
  if (pythonPrediction) {
    pythonPrediction.healthScore = pythonPrediction.healthScore ?? computeHealthScore(pythonPrediction.probability);
    return pythonPrediction;
  }

  return predictFailureJS(metrics);
}

async function refreshServerState() {
  serverState = await Promise.all(serverState.map(async (server) => {
    const nextCpu = Math.min(100, Math.max(30, server.cpu + (Math.random() - 0.45) * 24));
    const nextRam = Math.min(100, Math.max(25, server.ram + (Math.random() - 0.45) * 18));
    const nextDisk = Math.min(100, Math.max(30, server.disk + (Math.random() - 0.45) * 16));
    const nextTemperature = Math.min(104, Math.max(42, server.temperature + (Math.random() - 0.45) * 12));
    const nextErrorRate = Math.max(0.05, server.errorRate + (Math.random() - 0.4) * 0.55);
    const prediction = await predictFailure({
      cpu: nextCpu,
      ram: nextRam,
      disk: nextDisk,
      temperature: nextTemperature,
      latency: server.latency ?? 0,
      throughput: server.throughput ?? 0,
      errorRate: nextErrorRate,
      responseTime: server.responseTime ?? 0,
      activeProcesses: server.activeProcesses ?? 0,
      uptimeHours: server.uptimeHours ?? 0,
      healthScore: server.healthScore ?? null
    });

    return {
      ...server,
      cpu: Number(nextCpu.toFixed(1)),
      ram: Number(nextRam.toFixed(1)),
      disk: Number(nextDisk.toFixed(1)),
      temperature: Number(nextTemperature.toFixed(1)),
      errorRate: Number(nextErrorRate.toFixed(2)),
      probability: prediction.probability,
      healthScore: prediction.healthScore,
      status: prediction.riskLevel,
      dangerLabel: prediction.dangerLabel,
      recommendation: prediction.recommendation,
      rootCause: prediction.rootCause,
      estimatedDowntime: prediction.estimatedDowntime,
      predictedConfidence: prediction.predictedConfidence,
      explanation: prediction.explanation,
      lastUpdated: new Date().toISOString()
    };
  }));

  alerts = serverState
    .filter((server) => server.probability > 0.6)
    .map((server) => ({
      id: `${server.id}-alert`,
      server: server.name,
      message: server.dangerLabel,
      detail: server.recommendation,
      level: server.probability > 0.92 ? 'critical' : 'urgent',
      probability: server.probability
    }));

  reports = serverState.map((server) => ({
    id: server.id,
    server: server.name,
    probability: server.probability,
    status: server.status,
    recommendation: server.recommendation
  }));
}

async function initializeServerState() {
  serverState = await createInitialServers();
  await refreshServerState();
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', model: PYTHON_MODEL_NAME, inference: 'python', servers: serverState.length });
});

app.get('/api/servers', async (_req, res) => {
  await refreshServerState();
  res.json(serverState);
});

app.get('/api/summary', async (_req, res) => {
  await refreshServerState();
  const critical = serverState.filter((server) => server.status === 'Critical').length;
  const warning = serverState.filter((server) => server.status === 'Warning').length;
  const healthy = serverState.length - critical - warning;
  const averageHealth = Number((serverState.reduce((sum, server) => sum + server.healthScore, 0) / serverState.length).toFixed(0));
  const overallStatus = averageHealth > 80 ? 'Healthy' : averageHealth > 60 ? 'Warning' : 'Critical';
  res.json({
    totalServers: serverState.length,
    healthy,
    warning,
    critical,
    averageHealth,
    overallStatus
  });
});

app.get('/api/alerts', async (_req, res) => {
  await refreshServerState();
  res.json(alerts);
});

app.get('/api/reports', async (_req, res) => {
  await refreshServerState();
  res.json(reports);
});

app.post('/api/predict', async (req, res) => {
  const prediction = await predictFailure(req.body);
  res.json(prediction);
});

app.post('/api/telemetry', async (req, res) => {
  const { serverId, metrics } = req.body;
  if (serverId && metrics) {
    const target = serverState.find((server) => server.id === serverId);
    if (target) {
      const prediction = await predictFailure(metrics);
      Object.assign(target, metrics, prediction);
    }
  }

  await refreshServerState();
  emitTelemetry();
  res.json({ ok: true, servers: serverState });
});

function getSummary() {
  const critical = serverState.filter((server) => server.status === 'Critical').length;
  const warning = serverState.filter((server) => server.status === 'Warning').length;
  const healthy = serverState.length - critical - warning;
  const averageHealth = Number((serverState.reduce((sum, server) => sum + server.healthScore, 0) / serverState.length).toFixed(0));
  const overallStatus = averageHealth > 80 ? 'Healthy' : averageHealth > 60 ? 'Warning' : 'Critical';
  return { totalServers: serverState.length, healthy, warning, critical, averageHealth, overallStatus };
}

function emitTelemetry() {
  io.emit('telemetryUpdate', {
    servers: serverState,
    alerts,
    reports,
    summary: getSummary()
  });
}

io.on('connection', (socket) => {
  socket.emit('telemetryUpdate', { servers: serverState, alerts, reports, summary: getSummary() });
  socket.on('requestUpdate', async () => {
    await refreshServerState();
    emitTelemetry();
  });
});

setInterval(async () => {
  await refreshServerState();
  emitTelemetry();
}, 4000);

await initializeServerState();

httpServer.listen(port, () => {
  console.log(`Sentinel AI API running on http://localhost:${port}`);
});
