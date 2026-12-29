# Sentinel AI Technical Documentation

This file explains how the project is built, what technology is used, how the auth system works, how the main dashboard is assembled, how Tailwind/CSS is used, and how important parts such as the AI threat radar, live telemetry, prediction lab, incident report generator, and floating AI core are made.

## 1. Project Purpose

Sentinel AI is a full-stack predictive infrastructure monitoring dashboard. It shows server health, live telemetry, AI-style failure prediction, alerts, incident reports, and operator recommendations.

The project has three main parts:

1. Frontend: React dashboard and login UI in `frontend`.
2. Backend: Express API, auth, Socket.IO, and prediction logic in `backend`.
3. ML service and tooling: FastAPI prediction service plus Python scripts for dataset generation, training, and evaluation in `ml`.

The normal running app uses the Python ML API on port `8000`. The Node backend calls it for predictions.

## 2. High-Level Architecture

```text
User browser
  |
  | React + Vite frontend
  | AuthContext stores user state
  | ProtectedRoute guards dashboard
  | fetch() calls REST API
  | Socket.IO listens for live telemetry
  v
Express backend
  |
  | /auth endpoints for signup, login, logout, OAuth
  | /api endpoints protected by JWT middleware
  | Socket.IO protected by token verification
  | Calls Python ML API for risk scores
  v
FastAPI ML service
  |
  | Loads ml/models/model.pkl
  v
PostgreSQL or fallback memory store
  |
  | users table when database is available
  | in-memory users when database is unavailable
```

Important ports:

```text
Frontend: http://localhost:5173
Backend:  http://localhost:5001
Python ML API: http://localhost:8000
```

## 3. Technology Stack

### Frontend

- React 18: builds the UI using reusable components.
- Vite: runs the development server and builds frontend assets.
- React Router: handles `/`, `/login`, and `/dashboard`.
- Socket.IO Client: receives live telemetry from the backend.
- Recharts: renders line, area, and bar charts.
- Framer Motion: animates panels, cards, pulses, and UI transitions.
- Three.js: renders the floating AI core in a canvas.
- Tailwind CSS: utility classes used heavily in login and visual components.
- Custom CSS: dashboard layout, animations, responsive behavior, and special effects.

### Backend

- Node.js with ES modules.
- Express: REST API server.
- Socket.IO: realtime telemetry stream.
- Passport: Google and GitHub OAuth.
- JSON Web Token: secure user sessions.
- Cookie parser: reads auth cookies.
- Express session: supports Passport OAuth sessions.
- Helmet: sets security-related HTTP headers.
- CORS: allows the Vite frontend to talk to the backend.
- pg: PostgreSQL database client.

### ML / Data

- Python, pandas, numpy, scikit-learn, XGBoost, joblib.
- `datasets/server_telemetry.csv` stores generated synthetic telemetry.
- `ml/models/model.pkl` stores the trained Python model.
- The live dashboard uses the FastAPI service in `ml/api.py` through the Node backend.

## 4. Folder Structure

```text
.
|-- README.md
|-- TECHNICAL_DOCUMENTATION.md
|-- package.json
|-- backend
|   |-- server.js
|   |-- config
|   |   |-- db.js
|   |   `-- passport.js
|   |-- controllers
|   |   `-- authController.js
|   |-- middleware
|   |   |-- auth.js
|   |   `-- authMiddleware.js
|   |-- models
|   |   `-- userModel.js
|   |-- routes
|   |   `-- authRoutes.js
|   `-- services
|       |-- authService.js
|       `-- jwtService.js
|-- frontend
|   |-- src
|   |   |-- App.jsx
|   |   |-- routes.jsx
|   |   |-- ProtectedRoute.jsx
|   |   |-- context
|   |   |   `-- AuthContext.jsx
|   |   |-- services
|   |   |   `-- authService.js
|   |   |-- pages
|   |   |   |-- Login.jsx
|   |   |   `-- Dashboard.jsx
|   |   |-- components
|   |   `-- styles.css
|   |-- tailwind.config.js
|   |-- postcss.config.js
|   `-- vite.config.js
|-- ml
`-- datasets
```

## 5. App Startup

Root `package.json` gives the main commands:

```json
{
  "scripts": {
    "dev": "concurrently \"npm run dev:ml\" \"npm run dev --prefix backend\" \"npm run dev --prefix frontend\"",
    "dev:ml": "node scripts/start-ml.mjs",
    "install:all": "npm install --prefix backend && npm install --prefix frontend && pip install -r ml/requirements.txt",
    "gen-data": "python ./ml/generate_dataset.py",
    "train-ml": "python ./ml/train_model.py"
  }
}
```

How it works:

1. `npm run dev` starts ML API, backend, and frontend.
2. ML API listens on port `8000`.
3. Backend listens on port `5001` and waits for the ML API health endpoint.
4. Frontend listens on port `5173`.
5. User opens the frontend.
6. Frontend checks auth state.
7. If not logged in, user sees the login page.
8. If logged in, user is sent to `/dashboard`.
9. Dashboard fetches `/api/dashboard`.
10. Dashboard opens a Socket.IO connection for live updates.

## 6. Authentication System

The auth system supports:

1. Email/password signup.
2. Email/password login.
3. Google OAuth.
4. GitHub OAuth.
5. Logout.
6. Profile refresh.

### Auth Files

```text
frontend/src/pages/Login.jsx
frontend/src/context/AuthContext.jsx
frontend/src/services/authService.js
frontend/src/ProtectedRoute.jsx
backend/routes/authRoutes.js
backend/controllers/authController.js
backend/services/authService.js
backend/services/jwtService.js
backend/middleware/authMiddleware.js
backend/config/passport.js
backend/models/userModel.js
backend/config/db.js
```

### Signup Flow

Frontend file: `frontend/src/pages/Login.jsx`

The login page stores form state:

```jsx
const [mode, setMode] = useState('signin');
const [form, setForm] = useState({ name: '', email: '', password: '' });
```

When the mode is `signup`, the form calls:

```jsx
await signupWithJwt(form);
navigate('/dashboard', { replace: true });
```

That function comes from `AuthContext`.

Frontend context file: `frontend/src/context/AuthContext.jsx`

```jsx
const signupWithJwt = async (credentials) => {
  const data = await authService.signupWithJwt(credentials);
  setUser(data.user);
  setLoading(false);
  return data.user;
};
```

Frontend service file: `frontend/src/services/authService.js`

```js
export async function signupWithJwt({ name, email, password }) {
  const data = await requestJson(`${AUTH_URL}/signup`, {
    method: 'POST',
    body: JSON.stringify({ name, email, password })
  });

  setStoredToken(data.token);
  return data;
}
```

Backend route file: `backend/routes/authRoutes.js`

```js
router.post('/signup', signup);
```

Backend controller file: `backend/controllers/authController.js`

```js
export async function signup(req, res) {
  const result = await registerCredentialUser(req.body || {});
  if (!result.success) {
    return res.status(result.status || 400).json({ success: false, message: result.message });
  }

  return sendTokenResponse(res, result.user, 201);
}
```

Backend service file: `backend/services/authService.js`

Signup validation checks:

- Name is required for signup and must be at least 2 characters.
- Email must match email format.
- Password must be at least 8 characters.
- Email is normalized to lowercase.
- Existing credential account is rejected.
- Password is hashed before saving.

Password hashing:

```js
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto
    .pbkdf2Sync(String(password), salt, PASSWORD_ITERATIONS, PASSWORD_KEY_LENGTH, PASSWORD_DIGEST)
    .toString('hex');

  return `${PASSWORD_ALGORITHM}$${PASSWORD_ITERATIONS}$${salt}$${hash}`;
}
```

This uses PBKDF2 with SHA-256 and a random salt. The actual password is never stored directly.

### Login Flow

Frontend login calls:

```jsx
await loginWithJwt(form);
navigate('/dashboard', { replace: true });
```

Backend route:

```js
router.post('/login', login);
```

Backend controller:

```js
export async function login(req, res) {
  const result = await authenticateCredentialUser(req.body || {});
  if (!result.success) {
    return res.status(result.status || 401).json({ success: false, message: result.message });
  }

  return sendTokenResponse(res, result.user);
}
```

Password verification:

```js
export function verifyPassword(password, storedHash = '') {
  const [algorithm, iterationsText, salt, hash] = storedHash.split('$');
  const computed = crypto
    .pbkdf2Sync(String(password), salt, Number(iterationsText), PASSWORD_KEY_LENGTH, PASSWORD_DIGEST)
    .toString('hex');

  return crypto.timingSafeEqual(Buffer.from(computed, 'hex'), Buffer.from(hash, 'hex'));
}
```

`timingSafeEqual` is used so password comparison is safer against timing attacks.

### JWT Creation

Backend file: `backend/services/jwtService.js`

```js
export function createAuthToken(user) {
  return jwt.sign(
    {
      sub: String(user.id),
      email: user.email,
      role: user.role || 'viewer',
      provider: user.provider || 'oauth'
    },
    getJwtSecret(),
    {
      expiresIn: JWT_EXPIRES_IN,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE
    }
  );
}
```

What the token contains:

- `sub`: user id.
- `email`: user email.
- `role`: user role.
- `provider`: jwt, google, github, or oauth.
- issuer: `sentinel-ai`.
- audience: `sentinel-dashboard`.

The backend sends the token in two ways:

1. HTTP-only cookie named `sentinel_auth_token`.
2. JSON response body as `token`.

Frontend stores the token in local storage under:

```js
const TOKEN_STORAGE_KEY = 'sentinel_jwt';
```

Why both are used:

- Cookie helps browser requests include session automatically.
- Local storage token is used for `Authorization: Bearer <token>` and Socket.IO auth.

### Protected API Flow

Backend file: `backend/server.js`

```js
app.use('/api', authenticate);
```

This means every `/api/*` endpoint requires authentication.

Middleware file: `backend/middleware/authMiddleware.js`

```js
const token = getBearerToken(req) || req.cookies?.[AUTH_TOKEN_COOKIE];
const payload = verifyAuthToken(token);
const user = await findUserById(payload.sub);
req.user = user;
```

The middleware:

1. Checks Passport session first.
2. Checks bearer token in the `Authorization` header.
3. Checks the `sentinel_auth_token` cookie.
4. Verifies JWT.
5. Finds the user from database/fallback store.
6. Adds `req.user`.
7. Allows the route to continue.

### Protected Frontend Route

Frontend file: `frontend/src/ProtectedRoute.jsx`

```jsx
if (loading) {
  return <main>Loading dashboard...</main>;
}

if (!user) {
  return <Navigate to="/" state={{ from: location }} replace />;
}

return children;
```

This prevents direct access to `/dashboard` when the user is not logged in.

### OAuth Flow

OAuth starts from the login page:

```jsx
await googleLogin();
await githubLogin();
```

Frontend service:

```js
window.location.assign(`${AUTH_URL}/${provider}`);
```

Backend routes:

```js
router.get('/google', passport.authenticate('google', { scope: ['profile', 'email'] }));
router.get('/github', passport.authenticate('github', { scope: ['user:email'] }));
```

Passport config file: `backend/config/passport.js`

Google strategy:

```js
new GoogleStrategy(
  {
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: oauthCallbackUrls.google
  },
  async (_accessToken, _refreshToken, profile, done) => {
    const email = profile.emails?.[0]?.value?.toLowerCase();
    const user = await findOrCreateGoogleUser({ googleId: profile.id, name, email });
    return done(null, user);
  }
)
```

After successful OAuth, backend redirects to:

```text
http://localhost:5173/dashboard?login=google&token=<jwt>
```

Then `AuthContext` reads the `token` query parameter, stores it, removes it from the URL, and refreshes the profile.

## 7. Database and User Storage

File: `backend/config/db.js`

The app tries to connect to PostgreSQL first. If PostgreSQL is unavailable, it uses an in-memory fallback user array.

Why this is useful:

- Development works even without installing PostgreSQL.
- Production can use a real persistent database.

The `users` table contains:

```sql
id SERIAL PRIMARY KEY,
name TEXT NOT NULL,
email TEXT UNIQUE NOT NULL,
password TEXT,
google_id TEXT UNIQUE,
github_id TEXT UNIQUE,
provider TEXT,
picture TEXT,
role TEXT NOT NULL DEFAULT 'viewer',
is_verified BOOLEAN NOT NULL DEFAULT false,
created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
```

User model file: `backend/models/userModel.js`

This file contains database functions:

- `findUserByEmail`
- `findUserById`
- `findUserByGoogleId`
- `findUserByGithubId`
- `createCredentialUser`
- `updateUserPassword`
- `createGoogleUser`
- `createGithubUser`
- `updateUserGoogleProfile`
- `updateUserGithubProfile`

## 8. Main Dashboard Page

Main file: `frontend/src/pages/Dashboard.jsx`

The dashboard controls:

- Current user.
- Server list.
- Fleet summary.
- Alerts.
- Reports.
- Selected server.
- Search text.
- Prediction result.
- Loading state.
- Socket connection state.
- Scenario lab inputs.
- Emergency toast.

Important state:

```jsx
const [servers, setServers] = useState([]);
const [summary, setSummary] = useState(null);
const [alerts, setAlerts] = useState([]);
const [reports, setReports] = useState([]);
const [selectedServer, setSelectedServer] = useState('');
const [prediction, setPrediction] = useState(null);
const [socketConnected, setSocketConnected] = useState(false);
```

### Initial Dashboard Load

Dashboard first loads data through REST:

```jsx
const response = await fetch(`${API_URL}/dashboard`, {
  credentials: 'include',
  headers: authService.getAuthHeaders()
});
```

The request includes:

- `credentials: 'include'` so cookies are sent.
- `Authorization: Bearer <token>` if local storage has a JWT.

The backend responds with:

```json
{
  "servers": [],
  "alerts": [],
  "reports": [],
  "summary": {}
}
```

### Live Telemetry

Dashboard opens Socket.IO:

```jsx
const socket = io(API_ORIGIN, {
  auth: { token: authService.getStoredToken() },
  withCredentials: true,
  transports: ['websocket', 'polling']
});
```

Backend verifies sockets in `backend/middleware/auth.js`:

```js
const authToken = socket.handshake.auth?.token;
const token = authToken || cookieToken;
socket.user = verifyAuthToken(token);
```

Backend emits:

```js
io.emit('telemetryUpdate', {
  servers: serverState,
  alerts,
  reports,
  summary: getSummary()
});
```

Frontend listens:

```jsx
socket.on('telemetryUpdate', (data) => {
  setServers(data.servers || []);
  setSummary(data.summary || null);
  setAlerts(data.alerts || []);
  setReports(data.reports || []);
});
```

This is how the dashboard changes automatically every few seconds.

## 9. Backend Prediction System

Main file: `backend/server.js`

The backend sends telemetry to the Python FastAPI service:

```js
async function predictFailure(metrics) {
  const prediction = await fetchJsonWithTimeout(`${mlApiOrigin}/predict`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(toMlPayload(metrics))
  });

  return {
    ...prediction,
    healthScore: prediction.healthScore ?? computeHealthScore(prediction.probability)
  };
}
```

The backend maps camelCase runtime fields to the snake_case fields expected by Python:

```js
function toMlPayload(metrics) {
  return {
    cpu: metrics.cpu,
    ram: metrics.ram,
    disk: metrics.disk,
    temperature: metrics.temperature,
    error_rate: metrics.errorRate,
    response_time: metrics.responseTime,
    active_processes: metrics.activeProcesses,
    uptime_hours: metrics.uptimeHours
  };
}
```

Risk labels:

```text
> 92%: Critical
> 78%: High risk
> 60%: Warning
> 45%: Watch
else: Healthy
```

Prediction output includes:

- `probability`
- `riskLevel`
- `dangerLabel`
- `explanation`
- `recommendation`
- `rootCause`
- `healthScore`
- `estimatedDowntime`
- `predictedConfidence`

## 10. Server Telemetry System

Static server profiles are defined in `SERVER_PROFILES` inside `backend/server.js`.

Each server has:

- `id`
- `name`
- `role`
- `owner`
- `environment`
- `cpu`
- `ram`
- `disk`
- `temperature`
- `errorRate`
- `network`
- `latency`
- `throughput`
- `responseTime`
- `activeProcesses`
- `uptimeHours`

The backend creates full server objects with:

```js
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
    timeline: generateTimeline(profile, prediction),
    history: generateMetricHistory(profile),
    lastUpdated: new Date().toISOString()
  };
}
```

Every 5 seconds:

```js
setInterval(async () => {
  await refreshServerState();
  emitTelemetry();
}, 5000);
```

This changes telemetry slightly, recalculates prediction, updates alerts, updates reports, and pushes live data to users.

## 11. Dashboard Feature Map

### Top Bar

File: `frontend/src/pages/Dashboard.jsx`

Purpose:

- Shows the product name.
- Shows user-facing command center message.
- Shows connection state.
- Provides report download.
- Provides logout button.

Important actions:

```jsx
<button type="button" className="report-button" onClick={handleDownloadReport}>
  Download report
</button>

<button type="button" className="logout-button" onClick={handleLogout}>
  Logout
</button>
```

### Overview Metrics

The dashboard displays fleet counts:

- Total servers.
- Healthy servers.
- Warning servers.
- Critical servers.
- Average health.
- Active alerts.
- Reports.
- Live connection status.

These values come from:

```js
summary.totalServers
summary.healthy
summary.warning
summary.critical
summary.averageHealth
alerts.length
reports.length
socketConnected
```

### Predictive Recovery Engine

File: `frontend/src/pages/Dashboard.jsx`

This panel uses `remediationPlan`.

`remediationPlan` calculates:

- Primary action.
- Root cause.
- Risk after action.
- Confidence.
- ETA.
- Main pressure points.
- Recovery steps.

Example:

```jsx
const pressure = [
  { label: 'CPU', value: Number(activeServer.cpu || 0), action: 'scale compute capacity' },
  { label: 'RAM', value: Number(activeServer.ram || 0), action: 'restart memory-heavy workers' },
  { label: 'Disk', value: Number(activeServer.disk || 0), action: 'clear logs and archive cold data' },
  { label: 'Errors', value: Math.min(100, Number(activeServer.errorRate || 0) * 48), action: 'throttle noisy requests' }
].sort((a, b) => b.value - a.value);
```

This means the dashboard looks at the biggest pressure value and turns it into an operator action.

### AI Threat Radar

File: `frontend/src/components/ThreatRadarPanel.jsx`

This is the component the user sees as "AI threat radar".

It receives two props:

```jsx
<ThreatRadarPanel telemetry={dashboardTelemetry} liveEvents={commandFeed} />
```

`dashboardTelemetry` is prepared in `Dashboard.jsx`:

```jsx
const dashboardTelemetry = useMemo(() => ({
  threatScore: Math.max(24, activeThreat),
  cpu: activeServer?.cpu ?? 0,
  ram: activeServer?.ram ?? 0,
  network: activeServer?.latency ?? 0,
  alertCount: alerts.length || 11,
  anomalyRate: serverIntelligence?.anomalyScore ?? 0,
  lineData: pulse,
  barData: [
    { name: 'CPU', value: activeServer?.cpu ?? 55 },
    { name: 'RAM', value: activeServer?.ram ?? 63 },
    { name: 'Net', value: activeServer?.latency ?? 28 }
  ]
}), [activeServer, activeThreat, alerts.length, historyData, serverIntelligence]);
```

Inside `ThreatRadarPanel`:

- Framer Motion animates the panel when it appears.
- Recharts `AreaChart` shows the threat pulse.
- Recharts `BarChart` shows CPU, RAM, and network load.
- `telemetry.threatScore` displays the main threat index.
- `telemetry.alertCount` displays alert count.
- `liveEvents` displays the command queue.

Main libraries used:

```jsx
import { motion } from 'framer-motion';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
```

Area chart code:

```jsx
<ResponsiveContainer width="100%" height="100%">
  <AreaChart data={telemetry.lineData}>
    <Area type="monotone" dataKey="value" stroke="#22d3ee" fill="url(#rainfall)" />
  </AreaChart>
</ResponsiveContainer>
```

Bar chart code:

```jsx
<ResponsiveContainer width="100%" height="100%">
  <BarChart data={telemetry.barData}>
    <Bar dataKey="value" fill="#8b5cf6" radius={[10, 10, 0, 0]} />
  </BarChart>
</ResponsiveContainer>
```

How it is made visually:

- Dark glass card background.
- Cyan and violet radial gradients.
- Rounded panels.
- Glow shadows.
- Chart colors: cyan for pulse, violet for bar load.
- Small live status pill.

### Live Thinking Console

File: `frontend/src/components/LiveThinkingConsole.jsx`

Purpose:

- Shows fake AI reasoning steps based on current server.
- Updates active step every 1.8 seconds.
- Makes the dashboard feel like a live decision engine.

Code idea:

```jsx
const steps = useMemo(() => [
  { label: 'analyzing telemetry', detail: `${activeServer?.name || 'Selected asset'} stream locked.` },
  { label: 'checking memory', detail: `RAM pressure ${activeServer?.ram ?? 0}% with CPU ${activeServer?.cpu ?? 0}%.` },
  { label: 'predicting failure', detail: `Threat pulse recalculated at ${threatScore}%.` }
], [activeServer, threatScore]);
```

Timer:

```jsx
useEffect(() => {
  const interval = window.setInterval(() => {
    setIndex((current) => (current + 1) % steps.length);
  }, 1800);

  return () => window.clearInterval(interval);
}, [steps.length]);
```

### Floating AI Core

File: `frontend/src/components/FloatingAICore.jsx`

Purpose:

- Displays a 3D glowing AI sphere.
- Changes color based on threat score.
- Uses Three.js to render directly into a canvas.

Main libraries:

```jsx
import * as THREE from 'three';
import { motion } from 'framer-motion';
```

Color logic:

```js
function coreTone(score) {
  if (score >= 78) return { color: '#fb7185', label: 'critical' };
  if (score >= 56) return { color: '#fbbf24', label: 'elevated' };
  return { color: '#22d3ee', label: 'stable' };
}
```

Three.js scene setup:

```js
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
```

Objects created:

- Sphere mesh.
- Wireframe sphere.
- Torus rings.
- Particle points.
- Ambient light.
- Point lights.

Animation loop:

```js
const animate = (time) => {
  const pulse = 1 + Math.sin(time * 0.0028) * 0.045 + Number(threatScore || 0) / 4200;
  sphere.scale.setScalar(pulse);
  sphere.rotation.y += 0.006;
  renderer.render(scene, camera);
  frame = window.requestAnimationFrame(animate);
};
```

Cleanup is important:

```js
return () => {
  window.cancelAnimationFrame(frame);
  observer.disconnect();
  sphere.geometry.dispose();
  sphere.material.dispose();
  renderer.dispose();
};
```

This prevents memory leaks when React unmounts the component.

### Global Telemetry Mesh

File: `frontend/src/components/WorldMapCard.jsx`

Purpose:

- Shows a stylized network map.
- Shows live node count, mesh health, and focused risk state.
- Uses inline SVG paths for map shapes.
- Uses Framer Motion pings for activity points.

Animated pings:

```jsx
{pingCoords.map((ping) => (
  <motion.div
    style={{ left: `${ping.x}%`, top: `${ping.y}%` }}
    animate={{ scale: [0.6, 1.8, 0.6], opacity: [0.3, 0.9, 0.3] }}
    transition={{ duration: 2.8, repeat: Infinity, delay: ping.delay }}
  />
))}
```

### Digital Twin Card

File: `frontend/src/components/DigitalTwinCard.jsx`

Purpose:

- Shows a visual model of the active server.
- Uses risk and health to pick colors.
- Shows AI confidence, current prediction, failure probability, and maintenance window.

Theme function:

```js
function toneForServer(activeServer) {
  const risk = Number(activeServer?.probability || 0);
  const health = Number(activeServer?.healthScore || 100);

  if (health >= 80 && risk < 35) return { label: 'Optimal' };
  if (health >= 60 && risk < 65) return { label: 'Watch' };
  if (health >= 40) return { label: 'Elevated' };
  return { label: 'Critical' };
}
```

### Prediction Lab

File: `frontend/src/pages/Dashboard.jsx`

Purpose:

- Lets the user simulate worse CPU, RAM, and error conditions.
- Updates projected metrics instantly.
- Sends projected metrics to `/api/predict`.
- Displays AI prediction result.

State:

```jsx
const [scenario, setScenario] = useState({
  cpuBoost: 8,
  ramBoost: 6,
  errorBoost: 0.25
});
```

Projected metrics:

```jsx
const projectedMetrics = useMemo(() => ({
  cpu: clampNumber(Number(selectedTelemetryServer.cpu || 0) + Number(scenario.cpuBoost)),
  ram: clampNumber(Number(selectedTelemetryServer.ram || 0) + Number(scenario.ramBoost)),
  disk: Number(selectedTelemetryServer.disk || 0),
  temperature: clampNumber(Number(selectedTelemetryServer.temperature || 0) + Number(scenario.cpuBoost) * 0.18, 0, 104),
  errorRate: Number((Number(selectedTelemetryServer.errorRate || 0) + Number(scenario.errorBoost)).toFixed(2))
}), [selectedTelemetryServer, scenario]);
```

Predict button calls:

```jsx
const response = await fetch(`${API_URL}/predict`, {
  method: 'POST',
  credentials: 'include',
  headers: {
    'Content-Type': 'application/json',
    ...authService.getAuthHeaders()
  },
  body: JSON.stringify({ ...activeServer, ...projectedMetrics })
});
```

### Incident Report Generator

File: `frontend/src/components/IncidentReportGenerator.jsx`

Purpose:

- Creates a text incident report from current dashboard data.
- Shows it line by line like a terminal.

Report data:

```jsx
const reportLines = useMemo(() => [
  `INCIDENT REPORT: ${server.name || 'Selected asset'}`,
  `Status classified as ${server.status || 'Scanning'} with ${server.probability ?? 0}% predicted failure risk.`,
  `Primary driver: ${intelligence?.leadingFactor || server.rootCause || 'Telemetry drift'}.`,
  `Recommendation: ${intelligence?.operatorMove || server.recommendation || 'Continue monitoring and reduce pressure.'}`
], [activeServer, alerts.length, intelligence, summary]);
```

Typing effect:

```jsx
const interval = window.setInterval(() => {
  setLines((current) => [...current, reportLines[index]]);
  index += 1;
}, 420);
```

### PDF Report Download

File: `frontend/src/pages/Dashboard.jsx`

Purpose:

- Generates a simple PDF report in the browser.
- Does not need a backend PDF library.
- Builds PDF commands manually and returns a Blob.

Download flow:

```jsx
const report = buildServerPdfReport({ server: activeServer, summary, fleetAnalytics, alerts, reports, intelligence });
const url = URL.createObjectURL(report);
const link = document.createElement('a');
link.href = url;
link.download = `${activeServer.name}-sentinel-report.pdf`;
link.click();
URL.revokeObjectURL(url);
```

### Server Fleet Panel

File: `frontend/src/pages/Dashboard.jsx`

Purpose:

- Lists all servers.
- Allows search by name, role, owner, environment, or status.
- Allows selecting active server.

Filter logic:

```jsx
return servers.filter((server) =>
  [server.name, server.role, server.owner, server.environment, server.status]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(query))
);
```

When a server tile is clicked:

```jsx
onClick={() => setSelectedServer(server.id)}
```

## 12. Tailwind CSS Usage

Tailwind is configured in:

```text
frontend/tailwind.config.js
frontend/postcss.config.js
frontend/src/styles.css
```

Tailwind config:

```js
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {},
  },
  plugins: [],
};
```

This tells Tailwind to scan:

- `frontend/index.html`
- every JS/JSX/TS/TSX file under `frontend/src`

Tailwind directives in `styles.css`:

```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

These inject:

- Base browser reset and default styles.
- Component classes.
- Utility classes like `flex`, `grid`, `bg-slate-950`, `text-cyan-100`, `rounded-2xl`, `p-6`, etc.

### Tailwind in Login Page

`Login.jsx` uses Tailwind heavily:

```jsx
<main className="auth-shell relative min-h-screen overflow-hidden bg-[#02050d] text-slate-100">
```

Meaning:

- `relative`: allows absolutely positioned children.
- `min-h-screen`: full viewport height.
- `overflow-hidden`: hides animated background overflow.
- `bg-[#02050d]`: custom dark background.
- `text-slate-100`: light text.

Auth card:

```jsx
className="auth-card relative w-full max-w-[620px] overflow-hidden rounded-[2rem] border border-cyan-300/20 bg-white/5 p-10 shadow-[0_45px_120px_rgba(8,30,79,0.45)] ring-1 ring-cyan-400/10 backdrop-blur-[32px]"
```

What each part does:

- `w-full`: uses full available width.
- `max-w-[620px]`: card cannot become wider than 620px.
- `rounded-[2rem]`: custom rounded corners.
- `border border-cyan-300/20`: translucent cyan border.
- `bg-white/5`: transparent white glass background.
- `p-10`: padding.
- `shadow-[...]`: custom glow shadow.
- `ring-1 ring-cyan-400/10`: subtle outline glow.
- `backdrop-blur-[32px]`: glass blur effect.

### Why Custom CSS Is Also Used

Tailwind is great for component-level styling. The project also uses custom CSS because the dashboard has:

- Large layout grids.
- Reusable class names like `.surface`, `.app-shell`, `.server-tile`.
- Keyframe animations.
- Canvas and processor background effects.
- Responsive dashboard fixes.
- Complex selectors.

Examples from `frontend/src/styles.css`:

```css
.app-shell {
  width: min(1600px, calc(100% - 44px));
  padding: 28px 0 44px;
  font-size: 17px;
}
```

```css
.dashboard-radar-sweep {
  position: fixed;
  width: min(78vw, 54rem);
  aspect-ratio: 1;
  border-radius: 999px;
  animation: dashboard-radar-rotate 8s linear infinite;
}
```

```css
@keyframes dashboard-radar-rotate {
  to {
    transform: rotate(360deg);
  }
}
```

## 13. Animated Background

File: `frontend/src/components/AnimatedBackground.jsx`

Purpose:

- Creates the premium AI processor style background.
- Used behind login and dashboard.
- Creates stars, particles, grid glints, aurora shapes, circuit paths, pixels, fog, and scan waves.

How the objects are generated:

```jsx
const stars = useMemo(() => Array.from({ length: 72 }, (_, index) => makeStar(index)), []);
const particles = useMemo(() => Array.from({ length: 180 }, (_, index) => makeParticle(index)), []);
const pixels = useMemo(() => Array.from({ length: 150 }, (_, index) => makePixel(index)), []);
```

The component uses a seeded random function:

```js
const seeded = (index, salt = 1) => {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
};
```

Why seeded random is used:

- It looks random.
- It remains stable between renders.
- It prevents background particles from changing positions every render.

Pointer interaction:

```js
window.addEventListener('pointermove', updatePointer, { passive: true });
```

The pointer position updates CSS variables:

```js
root.style.setProperty('--mouse-x', `${smooth.x * 100}%`);
root.style.setProperty('--mouse-y', `${smooth.y * 100}%`);
```

CSS uses those variables to move the spotlight, grid, particles, and circuit layers.

## 14. Routing System

Files:

```text
frontend/src/main.jsx
frontend/src/App.jsx
frontend/src/routes.jsx
frontend/src/ProtectedRoute.jsx
```

`routes.jsx` defines:

```jsx
<Routes>
  <Route path="/" element={<HomeRoute />} />
  <Route path="/login" element={<Navigate to="/" replace />} />
  <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
  <Route path="*" element={<Navigate to="/" replace />} />
</Routes>
```

Behavior:

- `/` shows login if signed out.
- `/` redirects to dashboard if signed in.
- `/login` redirects to `/`.
- `/dashboard` requires auth.
- Unknown routes redirect to `/`.

## 15. API Endpoints

Public backend endpoints:

```text
GET  /health
POST /auth/signup
POST /auth/login
POST /auth/logout
GET  /auth/me
GET  /auth/google
GET  /auth/google/callback
GET  /auth/github
GET  /auth/github/callback
```

Protected backend endpoints:

```text
GET  /api/health
GET  /api/me
GET  /api/dashboard
GET  /api/servers
GET  /api/servers/:id
GET  /api/summary
GET  /api/alerts
GET  /api/reports
GET  /api/predict
POST /api/predict
POST /api/telemetry
```

The protected endpoints are guarded by:

```js
app.use('/api', authenticate);
```

## 16. Important Data Flow

### Login to Dashboard

```text
User submits login form
  -> frontend authService POST /auth/login
  -> backend validates credentials
  -> backend creates JWT
  -> backend sets sentinel_auth_token cookie
  -> frontend stores token in localStorage
  -> AuthContext sets user
  -> React Router navigates to /dashboard
  -> ProtectedRoute allows access
```

### Dashboard Data Flow

```text
Dashboard mounts
  -> GET /api/dashboard
  -> set servers, summary, alerts, reports
  -> connect Socket.IO with token
  -> backend verifies socket token
  -> backend emits telemetryUpdate
  -> frontend updates dashboard state
```

### Prediction Lab Flow

```text
User moves sliders
  -> projectedMetrics recalculates
  -> activeServer uses projected values
  -> user clicks Run scenario
  -> POST /api/predict
  -> backend returns risk and recommendation
  -> dashboard displays prediction box
```

## 17. Why useMemo Is Used

The dashboard uses many calculated values:

- Active server.
- Projected metrics.
- Active threat score.
- ML factors.
- Server intelligence.
- Remediation plan.
- Chart data.
- Fleet analytics.

These are derived from state. `useMemo` avoids recalculating them unnecessarily on every render.

Example:

```jsx
const activeServer = useMemo(() => {
  if (!selectedTelemetryServer || !projectedMetrics) return selectedTelemetryServer;
  const probability = Math.max(Number(selectedTelemetryServer.probability || 0), estimateFailureRisk(projectedMetrics));
  return { ...selectedTelemetryServer, ...projectedMetrics, probability };
}, [projectedMetrics, selectedTelemetryServer]);
```

## 18. Security Decisions

Current security-related choices:

- Passwords are hashed with PBKDF2-SHA256.
- JWT has issuer and audience.
- Auth cookie is HTTP-only.
- Production cookies use `secure: true` and `sameSite: 'none'`.
- Helmet is enabled.
- CORS checks allowed frontend origins.
- Protected routes are handled on both frontend and backend.
- Socket.IO requires token verification.

Important improvement for production:

- Use strong `JWT_SECRET` and `SESSION_SECRET`.
- Use HTTPS.
- Disable demo OAuth fallback.
- Use persistent PostgreSQL.
- Consider storing JWT only in HTTP-only cookie, not local storage, if maximum XSS resistance is required.

## 19. ML Files

```text
ml/generate_dataset.py
ml/preprocess.py
ml/train_model.py
ml/evaluate_model.py
ml/api.py
ml/models/model.pkl
```

Purpose:

- `generate_dataset.py`: creates synthetic telemetry data.
- `preprocess.py`: cleans data for model training.
- `train_model.py`: trains and saves a model.
- `evaluate_model.py`: checks model quality.
- `api.py`: required FastAPI prediction API.
- `model.pkl`: saved trained model.

The live React dashboard requires the Python API. The backend waits for `http://localhost:8000/health` before initializing telemetry.

## 20. How to Explain This Project

Short explanation:

```text
Sentinel AI is a full-stack server reliability dashboard. Users authenticate through JWT or OAuth, then access a protected React dashboard. The backend streams live server telemetry with Socket.IO and calls a FastAPI ML service to calculate failure risk. The frontend converts that data into charts, threat radar, incident reports, digital twin visuals, and operator recovery recommendations.
```

Auth explanation:

```text
The user signs up or logs in from React. The backend validates the input, hashes or verifies the password, creates a JWT, sets it in an HTTP-only cookie, and returns the token to the frontend. The frontend stores the token, refreshes the user profile, and ProtectedRoute only allows the dashboard when AuthContext has a valid user.
```

Dashboard explanation:

```text
The dashboard first loads a REST snapshot from /api/dashboard, then opens a Socket.IO connection. The backend refreshes server metrics every 5 seconds and emits telemetryUpdate events. React state updates automatically, which refreshes charts, risk cards, alerts, recommendations, and the active server view.
```

Tailwind explanation:

```text
Tailwind is used for fast utility styling, especially in the login UI and component shells. Custom CSS is used for reusable dashboard classes, complex grids, media queries, and animations that would be too large or repetitive as inline utility classes.
```

AI threat radar explanation:

```text
The AI threat radar is a React component powered by Recharts and Framer Motion. It receives prepared telemetry from Dashboard.jsx, displays the threat index and alert count, renders an AreaChart for the threat pulse, renders a BarChart for CPU/RAM/network load, and lists command queue events.
```

## 21. Main Files to Study First

Study in this order:

1. `frontend/src/services/authService.js`
2. `frontend/src/context/AuthContext.jsx`
3. `frontend/src/ProtectedRoute.jsx`
4. `frontend/src/pages/Login.jsx`
5. `backend/routes/authRoutes.js`
6. `backend/controllers/authController.js`
7. `backend/services/authService.js`
8. `backend/services/jwtService.js`
9. `backend/middleware/authMiddleware.js`
10. `backend/server.js`
11. `frontend/src/pages/Dashboard.jsx`
12. `frontend/src/components/ThreatRadarPanel.jsx`
13. `frontend/src/styles.css`

## 22. Final Summary

The app is built as a protected AI-style infrastructure dashboard:

- React builds the UI.
- Vite runs the frontend.
- Tailwind and custom CSS create the visual design.
- Express serves auth and telemetry APIs.
- JWT protects private routes.
- Passport supports Google/GitHub OAuth.
- PostgreSQL stores users when available.
- Socket.IO streams live telemetry.
- Recharts shows charts.
- Framer Motion creates UI animation.
- Three.js renders the floating AI core.
- Backend prediction logic converts server metrics into risk, health, root cause, ETA, and recommendations.

The complete user journey is:

```text
Login or signup
  -> JWT is created
  -> user profile is loaded
  -> dashboard route is allowed
  -> server telemetry is fetched
  -> Socket.IO streams live updates
  -> React recalculates dashboard intelligence
  -> charts, radar, AI core, recovery plan, and incident report update
```
