import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import session from 'express-session';
import passport from 'passport';
import { createServer } from 'http';
import { Server } from 'socket.io';
import './config/passport.js';
import authRoutes from './routes/authRoutes.js';
import { ensureUsersTable } from './config/db.js';
import { verifySocketToken } from './middleware/auth.js';
import { authenticate } from './middleware/authMiddleware.js';

dotenv.config();

const app = express();
const port = Number(process.env.PORT || 5001);
const frontendOrigin = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';
const allowedFrontendOrigins = Array.from(
  new Set([
    frontendOrigin,
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:5174',
    'http://127.0.0.1:5174',
    'http://localhost:5175',
    'http://127.0.0.1:5175',
    'http://localhost:5176',
    'http://127.0.0.1:5176'
  ])
).filter(Boolean);

function isAllowedOrigin(origin) {
  if (!origin) {
    return true;
  }

  return allowedFrontendOrigins.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1):517\d+$/.test(origin);
}

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true
  }
});

app.use(helmet());
app.use(cors({
  origin: (origin, callback) => {
    if (isAllowedOrigin(origin)) {
      callback(null, true);
      return;
    }

    callback(new Error(`Origin ${origin} is not allowed by CORS`));
  },
  credentials: true
}));
app.use(cookieParser());
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'sentinel_session_secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax'
    }
  })
);
app.use(passport.initialize());
app.use(passport.session());
app.use(express.json());
app.use('/auth', authRoutes);
app.use('/api', authenticate);

app.get('/health', (_req, res) => {
  res.json({ success: true, service: 'sentinel-ai-api' });
});

const MODEL_NAME = 'built_in_logistic_regression';

const SERVER_PROFILES = [
  { id: 'srv-01', name: 'App Server 01', role: 'Application', owner: 'Platform Team', environment: 'production', cpu: 34, ram: 52, disk: 42, temperature: 58, errorRate: 0.18, network: 120, latency: 95, throughput: 210, responseTime: 175, activeProcesses: 132, uptimeHours: 920 },
  { id: 'srv-02', name: 'Compute Node 02', role: 'Compute', owner: 'Compute Team', environment: 'production', cpu: 62, ram: 68, disk: 55, temperature: 66, errorRate: 0.88, network: 232, latency: 118, throughput: 180, responseTime: 195, activeProcesses: 178, uptimeHours: 740 },
  { id: 'srv-03', name: 'Database Pool 05', role: 'Database', owner: 'DB Team', environment: 'production', cpu: 84, ram: 76, disk: 91, temperature: 69, errorRate: 1.05, network: 150, latency: 135, throughput: 160, responseTime: 220, activeProcesses: 192, uptimeHours: 680 },
  { id: 'srv-04', name: 'API Gateway 04', role: 'API', owner: 'Platform Team', environment: 'staging', cpu: 48, ram: 41, disk: 50, temperature: 61, errorRate: 0.72, network: 310, latency: 88, throughput: 240, responseTime: 150, activeProcesses: 125, uptimeHours: 1020 },
  { id: 'srv-05', name: 'Cache Cluster 07', role: 'Cache', owner: 'Platform Team', environment: 'production', cpu: 39, ram: 47, disk: 30, temperature: 53, errorRate: 0.25, network: 96, latency: 65, throughput: 264, responseTime: 122, activeProcesses: 108, uptimeHours: 980 },
  { id: 'srv-06', name: 'Telemetry Hub 09', role: 'Telemetry', owner: 'Security Team', environment: 'production', cpu: 78, ram: 69, disk: 62, temperature: 64, errorRate: 0.94, network: 178, latency: 140, throughput: 170, responseTime: 205, activeProcesses: 164, uptimeHours: 820 }
];

let serverState = [];
let alerts = [];
let reports = [];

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
    uptimeHours: profile.uptimeHours ?? 0
  };
}

function generateMetricHistory(profile) {
  const points = 24;
  const makeHistory = (base, variance, divisor = 1) =>
    Array.from({ length: points }, (_, index) => {
      const drift = ((index / points) - 0.5) * variance;
      const jitter = (Math.random() - 0.5) * variance * 0.6;
      return Number(Math.min(100, Math.max(0, base + drift + jitter) / divisor).toFixed(divisor === 1 ? 1 : 2));
    });

  return {
    cpu: makeHistory(profile.cpu, 18),
    ram: makeHistory(profile.ram, 14),
    disk: makeHistory(profile.disk, 10),
    temperature: makeHistory(profile.temperature, 8),
    errorRate: makeHistory(profile.errorRate * 50, 20, 50),
    network: makeHistory(profile.network ?? 0, 70)
  };
}

function appendHistory(server, metrics) {
  const keys = ['cpu', 'ram', 'disk', 'temperature', 'errorRate', 'network'];
  keys.forEach((key) => {
    if (!server.history[key]) server.history[key] = [];
    const value = metrics[key] ?? server[key] ?? 0;
    server.history[key].push(Number((key === 'errorRate' ? value : value).toFixed(key === 'errorRate' ? 2 : 1)));
    if (server.history[key].length > 24) server.history[key].shift();
  });
}

function sigmoid(value) {
  return 1 / (1 + Math.exp(-value));
}

function computeHealthScore(probabilityPercent) {
  return Number(Math.max(8, 100 - probabilityPercent).toFixed(0));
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
    const gradientW = Array.from({ length: 5 }, () => 0);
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

const model = trainLogisticRegression();

function predictFailureJS(metrics) {
  const features = [metrics.cpu, metrics.ram, metrics.disk, metrics.temperature, metrics.errorRate];
  const normalized = features.map((value, index) => (value - model.means[index]) / model.scales[index]);
  const z = model.bias + normalized.reduce((sum, value, index) => sum + value * model.weights[index], 0);
  const modelProbability = sigmoid(z);

  // Keep the demo model explainable and consistently calibrated. The trained
  // score is retained as a small signal, while operational thresholds drive
  // the visible risk so a normal fleet is not reported as universally critical.
  const operationalRisk =
    metrics.cpu * 0.26 +
    metrics.ram * 0.22 +
    metrics.disk * 0.2 +
    Math.max(0, Math.min(100, ((metrics.temperature - 35) / 45) * 100)) * 0.18 +
    Math.min(100, metrics.errorRate * 50) * 0.14;
  const probability = Math.max(0.05, Math.min(0.97, operationalRisk / 100 * 0.9 + modelProbability * 0.1));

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

  const probabilityPercent = Number((probability * 100).toFixed(0));
  const healthScore = computeHealthScore(probabilityPercent);
  const estimatedDowntime = probability > 0.78 ? `${Math.max(6, Math.round((1 - probability) * 100))} mins` : `${Math.max(12, Math.round((1 - probability) * 120))} mins`;
  const confidence = Number((0.9 + Math.min(0.1, probability * 0.1)).toFixed(2));

  const rootCause =
    metrics.cpu > 80
      ? 'CPU saturation'
      : metrics.ram > 75
      ? 'Memory pressure'
      : metrics.disk > 85
      ? 'Disk utilization spike'
      : metrics.temperature > 72
      ? 'Thermal drift'
      : 'Error bursts';

  const recommendation =
    probability > 0.92
      ? 'Restart service and reroute traffic'
      : probability > 0.78
      ? 'Scale pods and clear logs'
      : probability > 0.6
      ? 'Investigate memory/disk pressure'
      : 'Monitor and balance load';

  const explanation = [
    { label: 'CPU', value: `${metrics.cpu}%`, weight: Number((metrics.cpu / 100).toFixed(2)) },
    { label: 'RAM', value: `${metrics.ram}%`, weight: Number((metrics.ram / 100).toFixed(2)) },
    { label: 'Disk', value: `${metrics.disk}%`, weight: Number((metrics.disk / 100).toFixed(2)) },
    { label: 'Temperature', value: `${metrics.temperature} C`, weight: Number((metrics.temperature / 100).toFixed(2)) },
    { label: 'Error rate', value: `${metrics.errorRate}`, weight: Number((Math.min(metrics.errorRate, 2) / 2).toFixed(2)) }
  ];

  return {
    probability: probabilityPercent,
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

async function predictFailure(metrics) {
  return predictFailureJS(metrics);
}

function generateTimeline(profile, prediction) {
  const now = Date.now();
  const format = (timestamp) =>
    new Date(timestamp).toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' });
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

function generateServerId() {
  return `srv-${String(serverState.length + 1).padStart(2, '0')}-${Date.now().toString().slice(-4)}`;
}

async function createServerProfile(profile) {
  const metrics = metricsFromProfile(profile);
  const prediction = await predictFailure(metrics);
  return {
    ...profile,
    baseline: metrics,
    ...metrics,
    probability: prediction.probability,
    healthScore: prediction.healthScore,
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

async function refreshServerState() {
  serverState = await Promise.all(
    serverState.map(async (server) => {
      const baseline = server.baseline || metricsFromProfile(server);
      const fluctuate = (current, target, variance, min, max) =>
        Math.min(max, Math.max(min, current + (target - current) * 0.2 + (Math.random() - 0.5) * variance));
      const nextCpu = fluctuate(server.cpu, baseline.cpu, 7, 20, 98);
      const nextRam = fluctuate(server.ram, baseline.ram, 6, 20, 98);
      const nextDisk = fluctuate(server.disk, baseline.disk, 5, 20, 98);
      const nextTemperature = fluctuate(server.temperature, baseline.temperature, 4, 38, 92);
      const nextErrorRate = fluctuate(server.errorRate, baseline.errorRate, 0.18, 0.03, 2.5);
      const nextMetrics = {
        cpu: Number(nextCpu.toFixed(1)),
        ram: Number(nextRam.toFixed(1)),
        disk: Number(nextDisk.toFixed(1)),
        temperature: Number(nextTemperature.toFixed(1)),
        latency: server.latency ?? 0,
        throughput: server.throughput ?? 0,
        errorRate: Number(nextErrorRate.toFixed(2)),
        responseTime: server.responseTime ?? 0,
        activeProcesses: server.activeProcesses ?? 0,
        uptimeHours: server.uptimeHours ?? 0
      };
      const prediction = await predictFailure(nextMetrics);
      const updated = {
        ...server,
        ...nextMetrics,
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

      appendHistory(updated, nextMetrics);
      return updated;
    })
  );

  alerts = serverState
    .filter((server) => server.probability > 60)
    .map((server) => ({
      id: `${server.id}-alert`,
      server: server.name,
      message: server.dangerLabel,
      detail: server.recommendation,
      level: server.probability > 92 ? 'critical' : server.probability > 78 ? 'urgent' : 'watch',
      probability: server.probability,
      acknowledged: false
    }));

  reports = serverState.filter((server) => server.probability > 45).map((server) => ({
    id: server.id,
    server: server.name,
    probability: server.probability,
    status: server.status,
    recommendation: server.recommendation
  }));
}

async function initializeServerState() {
  serverState = await Promise.all(SERVER_PROFILES.map(createServerProfile));
  await refreshServerState();
}

function getSummary() {
  const critical = serverState.filter((server) => ['Critical', 'High risk'].includes(server.status)).length;
  const warning = serverState.filter((server) => ['Warning', 'Watch'].includes(server.status)).length;
  const healthy = serverState.filter((server) => server.status === 'Healthy').length;
  const averageHealth = Number((serverState.reduce((sum, server) => sum + server.healthScore, 0) / serverState.length).toFixed(0));
  return {
    totalServers: serverState.length,
    healthy,
    warning,
    critical,
    averageHealth,
    overallStatus: averageHealth > 80 ? 'Healthy' : averageHealth > 60 ? 'Warning' : 'Critical'
  };
}

function emitTelemetry() {
  io.emit('telemetryUpdate', {
    servers: serverState,
    alerts,
    reports,
    summary: getSummary()
  });
}

io.use(verifySocketToken);

io.on('connection', (socket) => {
  socket.emit('telemetryUpdate', { servers: serverState, alerts, reports, summary: getSummary() });
  socket.on('requestUpdate', async () => {
    await refreshServerState();
    emitTelemetry();
  });
});

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    model: MODEL_NAME,
    inference: 'node',
    backendPort: port,
    servers: serverState.length,
    uptimeSeconds: Math.round(process.uptime())
  });
});

app.get('/api/me', (req, res) => {
  res.json({ success: true, user: req.user });
});

app.get('/api/dashboard', (_req, res) => {
  res.json({
    servers: serverState,
    alerts,
    reports,
    summary: getSummary()
  });
});

app.get('/api/servers', (_req, res) => {
  res.json(serverState);
});

app.get('/api/servers/:id', (req, res) => {
  const server = serverState.find((item) => item.id === req.params.id);
  if (!server) {
    return res.status(404).json({ success: false, message: 'Server not found' });
  }
  res.json(server);
});

app.post('/api/predict', async (req, res) => {
  try {
    const prediction = await predictFailure(req.body);
    res.json(prediction);
  } catch (error) {
    res.status(500).json({ success: false, message: 'Prediction failed' });
  }
});

app.get('/api/predict', async (_req, res) => {
  try {
    const server = serverState[0];
    const prediction = await predictFailure(metricsFromProfile(server));
    res.json(prediction);
  } catch (error) {
    res.status(500).json({ success: false, message: 'Prediction failed' });
  }
});

app.post('/api/telemetry', async (req, res) => {
  try {
    const profile = {
      id: req.body.id || generateServerId(),
      name: req.body.name || 'Custom Server',
      role: req.body.role || 'Application',
      owner: req.body.owner || req.user?.name || 'Operator',
      environment: req.body.environment || 'production',
      ...req.body
    };

    const created = await createServerProfile(profile);
    serverState.push(created);
    await refreshServerState();
    emitTelemetry();

    res.status(201).json({ success: true, server: created });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Telemetry ingestion failed' });
  }
});

app.get('/api/summary', (_req, res) => {
  res.json(getSummary());
});

app.get('/api/alerts', (_req, res) => {
  res.json(alerts);
});

app.get('/api/reports', (_req, res) => {
  res.json(reports);
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ success: false, message: 'Internal server error' });
});

setInterval(async () => {
  await refreshServerState();
  emitTelemetry();
}, 5000);

await ensureUsersTable();
await initializeServerState();

httpServer.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.warn(`Port ${port} is already in use. If backend is already running, no need to start it again.`);
    process.exit(0);
  }
  console.error('Backend server error:', err);
  process.exit(1);
});

httpServer.listen(port, () => {
  console.log(`Sentinel AI API running on http://localhost:${port}`);
});
