import { isProduction, normalizeOrigin, productionProblems } from './config/env.js';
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
import { ensureUsersTable, pingDatabase } from './config/db.js';
import { verifySocketToken } from './middleware/auth.js';
import { authenticate } from './middleware/authMiddleware.js';
import { createFleet, HISTORY } from './services/fleet.js';
import { createMlClient, readForecastMetrics, readModelMetrics } from './services/mlClient.js';
import { FAULTS } from './services/simulator.js';
import { FEATURES, parseMetrics } from './services/telemetry.js';

if (isProduction) {
  const problems = productionProblems(process.env);
  if (problems.length) {
    console.error(`The API cannot start in production:\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
}

const app = express();
// Render ends HTTPS in front of the app. Without this, secure cookies are never sent.
if (isProduction) app.set('trust proxy', 1);
const port = Number(process.env.PORT || 5001);
const frontendOrigin = normalizeOrigin(process.env.FRONTEND_ORIGIN || 'http://localhost:5173');
const mlApiOrigin = process.env.ML_API_ORIGIN || 'http://localhost:8000';
const tickMs = Number(process.env.TICK_MS || 2000);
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

  // Local addresses are for development only.
  if (isProduction) return origin === frontendOrigin;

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

      callback(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true
  },
  // Every update is about 100 KB of text, and 16 KB compressed.
  perMessageDeflate: { threshold: 1024, serverNoContextTakeover: true }
});

app.use(helmet());
app.use(cors({
  origin: (origin, callback) => {
    if (isAllowedOrigin(origin)) {
      callback(null, true);
      return;
    }

    // No CORS headers, so the browser blocks it. Not a server error.
    callback(null, false);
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

app.get('/health', (_req, res) => {
  // Render sets the commit, which shows whether an update has arrived.
  res.json({ success: true, service: 'sentinel-ai-api', version: process.env.RENDER_GIT_COMMIT?.slice(0, 7) });
});

const ml = createMlClient({ origin: mlApiOrigin, apiKey: process.env.ML_API_KEY, timeoutMs: Number(process.env.ML_TIMEOUT_MS || 2000) });

// Also asks the database. Kept apart from /health, which the host calls every
// few seconds and which would never let a hosted database sleep.
app.get('/health/ready', async (_req, res) => {
  const database = await pingDatabase();
  res.status(database ? 200 : 503).json({ success: database, database: database ? 'connected' : 'unavailable', engine: ml.getEngine().name });
});

const fleet = createFleet({ ml, tickMs });

// In production the fleet stands still while nobody is looking, so an unused
// site does not spend the host's monthly data. Development always runs.
const IDLE_MS = 60000;
let lastUsed = 0;
const inUse = () => !isProduction || io.of('/').sockets.size > 0 || Date.now() - lastUsed < IDLE_MS;

function broadcast() {
  io.emit('telemetryUpdate', fleet.snapshot());
}

// Readings from a real machine (scripts/agent.mjs). An agent is a program, not
// a signed-in person, so it uses its own key. On a developer's own computer
// the key is optional.
function authenticateAgent(req, res, next) {
  const key = process.env.AGENT_KEY;
  const isLocal = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
  const allowed = key ? req.get('x-agent-key') === key : isLocal && process.env.NODE_ENV !== 'production';
  if (!allowed) return res.status(401).json({ success: false, message: 'Unknown agent' });
  return next();
}

app.post('/api/telemetry', authenticateAgent, (req, res) => {
  const { id, name, metrics: input, estimated } = req.body || {};
  if (![id, name].every((v) => typeof v === 'string' && v.length > 0 && v.length <= 60)) {
    return res.status(400).json({ success: false, message: 'Send an id and a name, each up to 60 characters.' });
  }
  const { metrics, error } = parseMetrics(input);
  if (error) return res.status(400).json({ success: false, message: error });
  const list = Array.isArray(estimated) ? estimated.filter((e) => e in metrics) : [];
  if (!fleet.reportFromAgent({ id, name, metrics, estimated: list })) {
    return res.status(409).json({ success: false, message: 'That id belongs to a simulated server.' });
  }
  lastUsed = Date.now();
  return res.status(202).json({ success: true });
});

// Opening the site is enough to start the ML service, so it is ready by the time someone has signed in.
if (isProduction) {
  app.use('/api', (_req, _res, next) => {
    ml.wake();
    next();
  });
}

// Everything below needs a signed-in user.
app.use('/api', authenticate, (_req, _res, next) => {
  lastUsed = Date.now();
  next();
});

app.get('/api/me', (req, res) => {
  res.json({ success: true, user: req.user });
});

app.get('/api/dashboard', (_req, res) => {
  res.json({
    ...fleet.snapshot(),
    faults: Object.entries(FAULTS).map(([id, { label, description }]) => ({ id, label, description }))
  });
});

app.get('/api/model', (_req, res) => {
  res.json({ ...readModelMetrics(), forecast: readForecastMetrics() });
});

app.post('/api/autopilot', (req, res) => {
  if (typeof req.body?.on !== 'boolean') return res.status(400).json({ success: false, message: 'Send { "on": true } or { "on": false }.' });
  fleet.setAutopilot(req.body.on, req.user?.name || 'Operator');
  broadcast();
  return res.json({ success: true });
});

// What an outage and each fix cost. Decisions use the new numbers from the next check.
app.put('/api/costs', (req, res) => {
  const error = fleet.setCosts(req.body);
  if (error) return res.status(400).json({ success: false, message: error });
  broadcast();
  return res.json({ success: true });
});

const RANGE_STEPS = 41;
const between = (min, max, steps) => Array.from({ length: steps }, (_, i) => min + ((max - min) * i) / (steps - 1));
// Checks the ranges a chart asked for, then returns the value of each step.
function chartAxis(metrics, { feature, min, max } = {}, steps) {
  if (!FEATURES.includes(feature) || !Number.isFinite(min) || !Number.isFinite(max) || min >= max) return null;
  if ([min, max].some((value) => parseMetrics({ ...metrics, [feature]: value }).error)) return null;
  return between(min, max, steps);
}

// One risk curve for each reading: the other nine stay as they are.
app.post('/api/predict/curves', async (req, res) => {
  const { metrics, error } = parseMetrics(req.body?.metrics);
  if (error) return res.status(400).json({ success: false, message: error });
  const ranges = Array.isArray(req.body.ranges) ? req.body.ranges.slice(0, FEATURES.length) : [];
  const axes = ranges.map((range) => chartAxis(metrics, range || {}, RANGE_STEPS));
  if (!axes.length || axes.includes(null)) return res.status(400).json({ success: false, message: 'Send a known feature, min and max for each curve.' });
  const { risks } = await ml.predictRisk(axes.flatMap((values, i) => values.map((value) => ({ ...metrics, [ranges[i].feature]: value }))));
  return res.json({
    curves: Object.fromEntries(axes.map((values, i) => [
      ranges[i].feature, values.map((value, j) => ({ value: Number(value.toFixed(2)), risk: risks[i * RANGE_STEPS + j] }))
    ]))
  });
});

// Risk for every combination of two readings.
app.post('/api/predict/map', async (req, res) => {
  const { metrics, error } = parseMetrics(req.body?.metrics);
  if (error) return res.status(400).json({ success: false, message: error });
  const { x, y } = req.body;
  const steps = 25;
  const xs = chartAxis(metrics, x || {}, steps);
  const ys = chartAxis(metrics, y || {}, steps);
  if (!xs || !ys || x.feature === y.feature) return res.status(400).json({ success: false, message: 'Send two different known features, each with a min and max.' });
  const { risks } = await ml.predictRisk(ys.flatMap((b) => xs.map((a) => ({ ...metrics, [x.feature]: a, [y.feature]: b }))));
  return res.json({ xs, ys, rows: ys.map((_, i) => risks.slice(i * steps, (i + 1) * steps)) });
});

app.post('/api/predict', async (req, res) => {
  const { metrics, error } = parseMetrics(req.body);
  if (error) return res.status(400).json({ success: false, message: error });
  const { results } = await ml.predictBatch([metrics]);
  return res.json({ ...results[0], engine: ml.getEngine() });
});

// Risk across the whole range of one reading, with the other nine held still.
app.post('/api/predict/sweep', async (req, res) => {
  const { feature, min, max } = req.body || {};
  const { metrics, error } = parseMetrics(req.body?.metrics);
  if (error) return res.status(400).json({ success: false, message: error });
  if (!(feature in metrics) || !Number.isFinite(min) || !Number.isFinite(max) || min >= max) {
    return res.status(400).json({ success: false, message: 'Send a known feature and a valid min and max.' });
  }
  const values = Array.from({ length: 41 }, (_, i) => min + ((max - min) * i) / 40);
  const rows = values.map((value) => ({ ...metrics, [feature]: value }));
  const invalid = rows.map(parseMetrics).find((r) => r.error);
  if (invalid) return res.status(400).json({ success: false, message: invalid.error });
  const { results } = await ml.predictBatch(rows.map((r) => parseMetrics(r).metrics));
  return res.json({ points: values.map((value, i) => ({ value, risk: results[i].probability })) });
});

app.post('/api/servers/:id/fault', (req, res) => {
  if (!fleet.injectFault(req.params.id, req.body?.type)) {
    return res.status(400).json({ success: false, message: 'Pick a simulated server and a known fault.' });
  }
  broadcast();
  return res.json({ success: true });
});

app.delete('/api/faults', (_req, res) => {
  fleet.clearFaults();
  broadcast();
  res.json({ success: true });
});

app.post('/api/servers/:id/actions', (req, res) => {
  const result = fleet.applyAction(req.params.id, req.body?.action, req.user?.name || 'Operator');
  if (!result) {
    return res.status(400).json({ success: false, message: 'Pick a simulated server and a known action.' });
  }
  broadcast();
  return res.json({ success: true, faultStillActive: result.faultStillActive });
});

app.post('/api/incidents/:id/acknowledge', (req, res) => {
  if (!fleet.acknowledge(req.params.id, req.user?.name || 'Operator')) {
    return res.status(404).json({ success: false, message: 'That incident is not open.' });
  }
  broadcast();
  return res.json({ success: true });
});

io.use(verifySocketToken);
io.on('connection', (socket) => {
  socket.emit('telemetryUpdate', fleet.snapshot());
});

app.use((err, _req, res, _next) => {
  // A body that is not valid JSON, or is too large, is the caller's mistake.
  if (err.expose && err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ success: false, message: 'That request could not be read.' });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: 'Internal server error' });
});

try {
  await ensureUsersTable();
} catch (error) {
  console.error('The API cannot start without its database:', error.message);
  process.exit(1);
}

if (!process.env.VERCEL) {
  httpServer.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.warn(`Port ${port} is already in use. If backend is already running, no need to start it again.`);
      process.exit(0);
    }
    console.error('Backend server error:', err);
    process.exit(1);
  });

  httpServer.listen(port, () => {
    console.log(`Sentinel AI API running on port ${port}`);
  });
}

// Fill the chart. The port is already open, because a slow ML service would
// otherwise make the host think the start has failed.
try {
  for (let i = 0; i < HISTORY; i += 1) await fleet.tick();
} catch (error) {
  console.error('Could not fill the chart:', error);
}

setInterval(async () => {
  try {
    if (inUse() && await fleet.tick()) broadcast();
  } catch (error) {
    console.error('Telemetry pass failed:', error);
  }
}, tickMs);

export default app;
