# Sentinel AI — Technical Case Study

**Repository-grounded system design and implementation review**  
Review basis: source and configuration files in this repository. No production environment or external provider account was available for independent verification.

## Evidence and status conventions

- **Implemented** means the behavior is present in checked-in source.
- **Configured path** means the repository contains deployment or provider configuration, but a live deployment or credential configuration was not verified.
- **Recommendation** means a proposed improvement, not a current feature.

The earlier `README.md`, `TECHNICAL_DOCUMENTATION.md`, and `PPT_CONTENT.md` contain helpful orientation, but some claims differ from the implementation. This case study gives precedence to the source code. In particular, the account password hash uses 120,000 PBKDF2 iterations; the telemetry fleet is generated and held in Node process memory; active runtime persistence covers users only; a separate `backend/db.js` defines telemetry-related schemas and helper functions but no imports or callers were found, so those tables are not initialized or used by the current app; model evaluation currently evaluates the stored model against the full source dataset; and the UI explanation/confidence/downtime fields should not be treated as calibrated model outputs.

## 1. Project Introduction

Sentinel AI is a web-based infrastructure monitoring demonstration. It presents a fleet dashboard, simulated changing server telemetry, thresholded risk categories, recommendations, alerts, reports, and an interactive scenario panel. The system joins a React client, an Express application server with REST and Socket.IO, a Python FastAPI inference service, and a PostgreSQL user repository with an in-memory fallback.

Intended users are infrastructure operators, platform engineers, and students demonstrating predictive monitoring concepts. Its distinctive technical contribution is the end-to-end integration of a telemetry-oriented dashboard with a separately served tabular classifier and operator-facing explanations. The current fleet values are seeded profiles that fluctuate in memory; this repository does not include a host agent or production Prometheus/CloudWatch ingestion integration.

Potential application settings include an educational reliability dashboard, an internal prototype, or a starting point for connecting real observability sources. It should not be represented as validated production outage prediction without external telemetry, independent evaluation, and operational validation.

## 2. Problem Statement

Operators often need to combine resource signals, service errors, and latency to understand possible degradation. Threshold-only alerting can be noisy, while manually correlating many metrics can delay diagnosis. Sentinel AI demonstrates a consolidated view with a risk estimate, a coarse cause label, and suggested operator action.

The ML component is useful as a demonstration of multi-feature binary classification and probability-based risk stratification. However, the training labels are synthetic and generated from a programmed failure-score function. Results therefore show how the model learns those generated patterns; they do not establish predictive performance on real outages. The dashboard's telemetry generator also means the current live mode demonstrates streaming behavior rather than monitoring actual machines.

## 3. Goals and Objectives

### Primary goals

- Present fleet-level and per-server operating indicators in one UI.
- Demonstrate a protected client-to-server workflow using REST and Socket.IO.
- Keep ML inference in a Python service while Node handles API and realtime orchestration.
- Turn an input feature vector into a binary failure probability and human-readable risk response.

### Technical objectives

- Provide credential and OAuth sign-in paths, JWT-protected REST routes, and authenticated socket handshakes.
- Train and serialize a tabular model with a fitted scaler, then serve it over HTTP.
- Support a local JavaScript prediction fallback when the Python service is unreachable.

### User experience objectives

- Show summary cards, selected-server details, threat radar, history charts, incident-style text, and downloadable report output.
- Let an operator perturb CPU, RAM, and error-rate inputs and request a scenario prediction.

### Security and reliability objectives

- Hash passwords, sign expiring JWTs, restrict browser origins, and set security headers.
- Keep the demonstration usable without PostgreSQL through volatile in-memory user storage.
- Preserve a prediction response path when the ML HTTP call fails.

## 4. Functional Requirements

| Module / feature | User interaction and behavior | Frontend | Backend / service | Persistence |
|---|---|---|---|---|
| Credential sign-up | Submit name, email, password; on success enter dashboard | `Login.jsx`, `AuthContext.jsx`, `authService.js` | `POST /auth/signup`; validation/hash in `authService.js`; JWT in controller | `users` row when PostgreSQL works, else process memory |
| Credential sign-in / sign-out | Submit credentials; sign out from dashboard | Same auth modules | `POST /auth/login`, `POST /auth/logout` | User account only; token/session state transient |
| Google / GitHub OAuth | Redirect to provider then return to dashboard | Login and auth service redirect | Passport routes and callback strategies | User identity/profile fields in `users` |
| Protected workspace | Dashboard is shown only after auth context resolves a user | `routes.jsx`, `ProtectedRoute.jsx`, `AuthContext.jsx` | `/api/*` uses `authenticate`; `/auth/me` is authenticated | Looks up user by ID |
| Fleet overview | Review server list, summary counts and selected server | `Dashboard.jsx`, `DigitalTwinCard.jsx`, `WorldMapCard.jsx` | `GET /api/dashboard`, `/api/servers`, `/api/summary` | Fleet state is process memory, not a table |
| Live telemetry | Dashboard receives `telemetryUpdate` events on a 5-second refresh cadence | `Dashboard.jsx`, Socket.IO client | Socket middleware validates JWT; server emits telemetry | In-memory state only |
| Prediction lab | Adjust CPU/RAM/error perturbation and run a scenario | `Dashboard.jsx` | `POST /api/predict` → FastAPI `/predict`, JS fallback on failure | None |
| Risk signals and operator text | View risk class, cause, recommendation, threat radar and thinking panel | `ThreatRadarPanel`, `LiveThinkingConsole`, `Dashboard.jsx` | Python response or JS fallback, plus frontend-derived summaries | None |
| Incident/report presentation | View generated incident text and download a locally assembled PDF report | `IncidentReportGenerator.jsx`, `Dashboard.jsx` | Report/alert arrays are derived from current memory state | None |
| Telemetry submission | Submit a server-like payload through the API | No dedicated submission form identified | `POST /api/telemetry` creates in-memory profile and broadcasts update | None |

The rendered UI includes a download action that builds report content client-side. It is not evidence of server-side report storage or an audit-log subsystem. The UI's “digital twin”, world map, and thinking console are visualization/presentation components, not infrastructure control-plane integrations.

## 5. Non-Functional Requirements

| Attribute | Current implementation | Goal / limitation |
|---|---|---|
| Performance | Express APIs; async parallel prediction across the six seeded profiles; 3.5 s timeout for ML HTTP calls | Every refresh sends one inference per server; throughput under concurrent clients has not been benchmarked |
| Scalability | Frontend and backend are separated; inference is a separate service | Single process owns global fleet state and broadcast; Vercel serverless lifecycle is a poor fit for persistent Socket.IO and interval state without redesign |
| Availability | ML request has JS fallback; PostgreSQL query failure switches to memory store | Memory fallback loses accounts on restart; it is not durable HA. There is no telemetry-store recovery |
| Reliability | Health routes, request timeouts, reconnect status in UI, exception responses | No retry/backoff policy for normal prediction calls, no queue, circuit breaker, durable event log, or multi-instance coordination |
| Security | PBKDF2-SHA256, JWT issuer/audience/expiry, HTTP-only cookie, Helmet, origin allowlist, protected APIs and socket handshake | JWT also stored in localStorage; demo fallback secrets exist in code; OAuth demo fallback exists; no role-specific authorization or demonstrated CSRF/rate-limit control |
| Maintainability | Frontend, backend, and ML concerns live in separate directories; service/model layers exist | `backend/server.js` combines many concerns and owns mutable state; no checked-in automated tests identified |
| Usability | Responsive React dashboard, summary and selected-server views, scenario interaction | A number of explanations are heuristic/presentation-derived; values need provenance labels before operational use |
| Extensibility | Provider strategies and model pipeline are separable; deployment rewrite config exists | Real telemetry adapters, model/version registry, and persistence contracts are not present |

## 6. Technology Stack

| Technology | Category | Actual usage | Why it is used here | Location / status |
|---|---|---|---|---|
| React 18, React Router | Frontend | SPA login/dashboard routes and component state | Interactive operator console | `frontend/src` |
| Vite 5 | Build/dev | Frontend dev server/build | Fast local workflow and static output | `frontend/vite.config.js`, package scripts |
| Recharts | Visualization | Telemetry history and threat charts | React chart components | `Dashboard.jsx`, `ThreatRadarPanel.jsx` |
| Framer Motion | UI motion | UI transitions/animation (dependency present) | Dashboard presentation | dependency; component use should be checked per view |
| Three.js | 3D visualization | Floating AI core rendered in WebGL | Decorative status visualization | `FloatingAICore.jsx` |
| Tailwind CSS, custom CSS | Styling | Login utilities and dashboard styling | Rapid layout plus custom visual system | Tailwind config, `styles.css` |
| Node.js ES modules | Runtime | Backend and app startup scripts | Main API orchestration | `backend/server.js` |
| Express 4 | HTTP API | Auth, protected API, health checks | Lightweight routing/middleware | `backend/server.js`, routes/controllers |
| Socket.IO 4 | Realtime transport | Authenticated client connection and telemetry events | Push updates to open dashboards | Backend server and frontend client |
| PostgreSQL / `pg` | Database | User accounts only; schema is created at startup | Persistent account/profile storage | `backend/config/db.js`, `userModel.js` |
| In-memory user fallback | Storage fallback | Mimics a narrow set of user SQL operations after DB errors | Local/demo operation without DB | `backend/config/db.js`; volatile |
| Python 3, FastAPI, Uvicorn | ML API | `/health`, `/predict` service | Keep inference isolated behind HTTP | `ml/api.py` |
| pandas, NumPy | Data processing | Dataframe construction and numerical feature calculations | Tabular ML input handling | ML scripts/API |
| scikit-learn | ML | `StandardScaler`, Logistic Regression, Random Forest | Baseline and ensemble classifiers | `ml/train_model.py` |
| XGBoost | ML | `XGBClassifier` candidate in training | Gradient-boosted tree candidate | `ml/train_model.py` |
| joblib | Artifact serialization | Stores and loads model/scaler/features/name bundle | Reuse fitted model for serving | `ml/train_model.py`, `ml/api.py` |
| Passport Google/GitHub strategies | OAuth | Google and GitHub callback flows | Federated identity sign-in | `backend/config/passport.js` |
| JWT / cookie parser / express-session | Auth | Signed bearer/cookie token; Passport session support | API and OAuth session continuity | backend services/config |
| Helmet / CORS | Security middleware | Headers and origin/credentials checks | Basic browser/API boundary protections | `backend/server.js` |
| Vercel config | Deployment path | Static frontend build and rewrites to `api/index.js` | Repository includes serverless routing configuration | `vercel.json`, `api/index.js`; live deployment unverified |
| Automated test framework | Testing | No test suite or test script found in repository inventory | N/A | No evidence found |

Some declared packages may not be used by every current route. For example, dependency presence alone is not treated as proof of a feature. No external LLM or AI provider integration is present in the inspected implementation.

## 7. High-Level System Architecture (HLD)

The browser serves a static React application. The browser calls Express REST endpoints and connects to Socket.IO using a bearer token and/or cookie. Express authenticates protected requests, maintains a shared in-memory simulated fleet, periodically changes selected metrics, calls FastAPI for a prediction, then sends a snapshot by REST and broadcasts updates. FastAPI loads `ml/models/model.pkl` at import/startup and applies the serialized estimator and scaler. User account operations go to PostgreSQL, with the limited in-memory fallback when DB access errors occur.

No external AI provider is called. The OAuth providers (Google/GitHub) are external identity providers and require credentials/callback configuration. The current checked-in Vercel setup maps HTTP rewrites; it does not establish that a durable production DB, long-running Python service, or persistent Socket.IO deployment exists.

```mermaid
flowchart LR
  U[Operator browser] --> FE[React 18 SPA / Vite build]
  FE -->|REST + cookie / Bearer JWT| BE[Express API]
  FE <-->|Socket.IO; JWT handshake| RT[Socket.IO on Express]
  BE --> AUTH[Auth routes, controllers, JWT, Passport]
  AUTH --> DB[(PostgreSQL users)]
  AUTH -. on DB failure .-> MEM[(In-memory user fallback)]
  BE --> STATE[In-memory server profiles, alerts, reports]
  BE -->|POST /predict| ML[FastAPI inference service]
  ML --> ART[Serialized model + fitted scaler]
  BE -. ML call fails .-> JS[Node heuristic/logistic fallback]
  RT -->|telemetryUpdate| FE
  OAUTH[Google / GitHub OAuth] <--> AUTH
  V[Vercel static + HTTP rewrite config; deployment unverified] -. configured path .-> FE
  V -. configured path .-> BE
```

## 8. Low-Level Design (LLD)

### Frontend modules

| Module | Responsibility |
|---|---|
| `main.jsx`, `App.jsx`, `routes.jsx` | React bootstrap, routing, auth provider boundary |
| `pages/Login.jsx` | Credential form and OAuth controls |
| `context/AuthContext.jsx`, `hooks/useAuth.js` | Current user, loading, login/logout and refresh operations |
| `services/authService.js` | Auth REST requests, token localStorage helpers, API-origin selection |
| `ProtectedRoute.jsx` | Redirects unauthenticated users |
| `pages/Dashboard.jsx` | Initial data load, socket lifecycle, selected server, scenario prediction, client PDF generation, dashboard composition |
| `ThreatRadarPanel.jsx` | Threat summary and chart display |
| `DigitalTwinCard.jsx`, `WorldMapCard.jsx`, `FloatingAICore.jsx` | Visual server/status representations |
| `IncidentReportGenerator.jsx`, `LiveThinkingConsole.jsx` | UI-generated narrative and staged status content |
| `AnimatedBackground.jsx` | Decorative animated background |

### Backend modules

| Module | Responsibility |
|---|---|
| `backend/server.js` | Middleware wiring, Express routes, Socket.IO server, seeded fleet, simulation loop, predictions, summaries, alerts/reports |
| `routes/authRoutes.js` | Credential and OAuth endpoints, route-to-controller wiring |
| `controllers/authController.js` | Input workflow responses, token cookie, OAuth redirect and logout |
| `services/authService.js` | Credential validation, PBKDF2 hashing/verification, user registration/login, OAuth account lookup/create |
| `services/jwtService.js` | JWT signing/verification and cookie options |
| `middleware/authMiddleware.js` | Passport, bearer, then cookie authentication for HTTP requests |
| `middleware/auth.js` | JWT verification for Socket.IO handshake |
| `models/userModel.js` | Parameterized user queries/inserts/updates |
| `config/db.js` | PostgreSQL pool, schema/index creation and limited memory fallback |
| `config/passport.js` | Google/GitHub strategy registration and Passport serialization |
| `api/index.js` | Vercel function entry importing Express app |

### ML modules

| Module | Responsibility |
|---|---|
| `ml/generate_dataset.py` | Seeded 100,000-row synthetic data generator; generated failure labels derive from a hand-coded risk-score function plus random draw |
| `ml/preprocess.py` | Separate cleaning script: median fill and clipping; training script does not call this file |
| `ml/train_model.py` | Drop-null raw dataset, stratified 80/20 split, fit StandardScaler on training split, fit LR/RF/XGBoost candidates and select by held-out ROC-AUC; serialize bundle |
| `ml/evaluate_model.py` | Loads artifact and scores full dataset, printing accuracy, ROC-AUC, report, confusion matrix and tree feature importances |
| `ml/api.py` | Pydantic input validation, default health-score calculation, scaler transform, `predict_proba`, risk mapping and heuristic output enrichment |
| `scripts/start-ml.mjs` | Reuse a responding local ML endpoint or spawn Uvicorn |

There are no active runtime domain relations beyond the user record. Runtime server/alert/report structures are JavaScript objects held in module-level arrays; they are not ORM models. The separate inactive schema draft is documented in Section 10.

```mermaid
classDiagram
  class AuthRoutes { +signup() +login() +logout() +me() +google() +github() }
  class AuthController { +signup(req,res) +login(req,res) +logout(req,res) +profile(req,res) +finishOAuthLogin() }
  class AuthService { +registerCredentialUser() +authenticateCredentialUser() +findOrCreateGoogleUser() +findOrCreateGithubUser() }
  class JwtService { +createAuthToken(user) +verifyAuthToken(token) +getAuthCookieOptions() }
  class AuthMiddleware { +authenticate(req,res,next) }
  class UserModel { +findUserByEmail() +findUserById() +createCredentialUser() +createGoogleUser() +createGithubUser() }
  class DatabaseConfig { +query(sql,params) +ensureUsersTable() }
  class ExpressServer { +predictFailure(metrics) +refreshServerState() +emitTelemetry() }
  class FastAPIService { +predict(payload) +health() }
  AuthRoutes --> AuthController
  AuthController --> AuthService
  AuthController --> JwtService
  AuthMiddleware --> JwtService
  AuthMiddleware --> AuthService
  AuthService --> UserModel
  UserModel --> DatabaseConfig
  ExpressServer --> AuthRoutes
  ExpressServer --> AuthMiddleware
  ExpressServer --> FastAPIService
```

## 9. AI/ML Architecture

### Learning task and source data

The Python pipeline is supervised binary classification (`failure` 0/1). `ml/generate_dataset.py` creates 100,000 synthetic rows from application/database/cache profile distributions. It computes a weighted nonlinear failure score from CPU, RAM, disk, temperature, latency, error rate, response time, and uptime; converts it through a sigmoid into a sampling probability; samples the binary target; and derives a health score with noise. The dataset is therefore synthetic and its label-generation process is known by construction. The checked-in model bundle identifies its estimator as `RandomForestClassifier` (`random_forest`).

The model feature vector contains 11 inputs in a fixed order: `cpu`, `ram`, `disk`, `temperature`, `latency`, `throughput`, `error_rate`, `response_time`, `active_processes`, `uptime_hours`, and `health_score`. The `failure` column is the target. `ml/preprocess.py` can median-fill and clip data, but `train_model.py` currently reads the raw CSV, drops null rows, and does not call the preprocessing script.

### Training and selection

`train_model.py` makes a stratified train/test split (`test_size=0.2`, `random_state=42`), fits `StandardScaler` on training data only, and transforms both partitions. Candidate estimators are Logistic Regression (`class_weight='balanced'`), Random Forest (150 trees, max depth 10, balanced class weights), and XGBoost (150 estimators, depth 6). It selects the model with the highest ROC-AUC on the held-out split and stores model, scaler, feature names, and model name in `ml/models/model.pkl` via joblib.

The actual stored artifact's type is discovered at runtime from the bundle metadata and should be checked when retraining/replacing the artifact. The evaluation run performed for this document reports **84.02% accuracy and 0.8885 ROC-AUC on all 100,000 source rows**. This is not a held-out test score: `evaluate_model.py` applies the stored model to the full dataset, which includes training rows. Treat this as an in-sample descriptive check, not a generalization claim. Its failure-class precision is 0.4929, recall 0.7707, F1 0.6013; confusion matrix is `[[71966, 12397], [3585, 12052]]`. The class support is 84,363 non-failure / 15,637 failure. A new independent test set and calibration analysis are needed before making reliability claims.

### Online inference

1. Node builds a feature payload from profile/scenario metrics and maps camelCase fields to Python snake_case.
2. Express posts JSON to FastAPI `/predict` with a 3.5-second timeout.
3. Pydantic validates required bounds and non-negative values. Optional `health_score` is calculated if absent.
4. FastAPI arranges values in the stored feature order, applies the stored scaler, and calls `MODEL.predict_proba`.
5. The failure probability is rounded to an integer percentage.
6. Thresholds map the unrounded probability to Healthy (<45%), Watch (>45%), Warning (>60%), High risk (>78%), Critical (>92%). These labels are application policy thresholds, not model classes.
7. API returns probability, risk label, recommendation, root-cause heuristic, health score, estimated downtime string, confidence string, and top five explanation items.
8. Express returns that response to the caller and includes it in the in-memory server state; Socket.IO sends the state to clients.

The root-cause label is selected by fixed input thresholds (CPU, RAM, disk, temperature, otherwise errors). For tree estimators the explanation weights are global `feature_importances_` normalized and repeated for the input; they are not instance-level attribution. For a linear model the code uses absolute coefficient-times-raw-input terms, not SHAP or a calibrated causal explanation. The `predictedConfidence` and `estimatedDowntime` strings are formula-derived heuristics and are not a calibrated confidence interval or learned time-to-failure model. The API's `healthScore` is computed as `100 - rounded_probability` with a floor, rather than the dataset's health score.

### Fallback path

If FastAPI health checks fail at startup, Express logs that the fallback will be used; every prediction call also falls back on request errors/timeouts. `predictFailureJS` runs a small in-memory logistic regression fit against randomly generated synthetic samples at backend startup, then combines its score (10% weight) with a hand-coded operational risk formula (90%). This is separate from the saved Python artifact and is not trained on the repository CSV. Its explanation weights are simple metric scaling; no external AI/LLM service or prompt engineering exists.

```mermaid
flowchart LR
  D[Generated synthetic CSV] --> G[Failure score + sampled binary label]
  G --> S[Stratified split 80/20]
  S --> SC[Fit StandardScaler on train]
  SC --> C[Train LR / Random Forest / XGBoost]
  C --> SEL[Select by held-out ROC-AUC]
  SEL --> J[Joblib bundle: estimator, scaler, feature order]
  UI[Scenario or server metrics] --> N[Express field mapping]
  N -->|POST /predict| P[Pydantic validation]
  P --> T[Stored scaler transform]
  T --> I[predict_proba]
  I --> R[Risk thresholds + heuristic enrichment]
  R --> N2[Express response / fleet state]
  N2 --> O[Dashboard visualization]
  N -. timeout / error .-> F[JS synthetic logistic + operational-risk fallback]
  F --> N2
```

## 10. Database Design

PostgreSQL is the configured persistent database. In the active application path, `backend/config/db.js` creates/updates one `users` relation. A unique lowercased-email index and partial unique provider-ID indexes are created. SQL queries use positional parameters. Fleet telemetry, alerts, reports, histories, and predictions are not stored by the active runtime.

### Relation

| Column | Type | Constraints / meaning |
|---|---|---|
| `id` | SERIAL | Primary key |
| `name` | TEXT | NOT NULL |
| `email` | TEXT | NOT NULL, UNIQUE; additionally unique lower(email) index |
| `password` | TEXT | Nullable PBKDF2 encoded hash; null for OAuth-only users |
| `google_id` | TEXT | Nullable UNIQUE; partial unique index when non-null |
| `github_id` | TEXT | Nullable UNIQUE; partial unique index when non-null |
| `provider` | TEXT | Account provider marker |
| `picture` | TEXT | Nullable profile image URL |
| `role` | TEXT | NOT NULL, default `viewer`; credential account creation currently passes operator default in model |
| `is_verified` | BOOLEAN | NOT NULL, default false |
| `created_at`, `updated_at` | TIMESTAMPTZ | NOT NULL, default NOW() |

```mermaid
erDiagram
  USERS {
    SERIAL id PK
    TEXT name
    TEXT email UK
    TEXT password "nullable encoded hash"
    TEXT google_id UK "nullable"
    TEXT github_id UK "nullable"
    TEXT provider
    TEXT picture "nullable"
    TEXT role
    BOOLEAN is_verified
    TIMESTAMPTZ created_at
    TIMESTAMPTZ updated_at
  }
```

The active runtime ERD contains one entity. A distinct, currently unused module, `backend/db.js`, defines a second schema and helpers: `servers` (text primary key, name, role, JSONB baseline, timestamps); `telemetry` (bigserial primary key, `server_id` foreign key to `servers`, resource/performance metrics, prediction fields, explanation JSONB, timestamp); `alerts` (text primary key, `server_id` foreign key, message/detail/level/probability, active/acknowledged flags, timestamps); and `reports` (text primary key, `server_id` foreign key, server name, probability, status, recommendation, updated timestamp). It also defines telemetry-by-server/time and active-alert indexes. Its `initializeDatabase`, `loadServersFromDatabase`, `saveTelemetrySnapshot`, `saveAlerts`, `saveReports`, and related functions have no callers in the inspected repository, so this schema is not migrated or used by `backend/server.js` and should not be presented as current persisted behavior. The active in-memory fallback in `backend/config/db.js` is a partial SQL-pattern interpreter, not a second relational database; it is volatile and covers user operations only.

Declared-but-inactive relation details (from `backend/db.js`):

| Relation | Declared columns and types | Constraints / indexes |
|---|---|---|
| `servers` | `id TEXT`, `name TEXT`, `role TEXT`, `baseline JSONB`, `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ` | `id` primary key; name/role non-null; baseline defaults to `{}` |
| `telemetry` | `id BIGSERIAL`, `server_id TEXT`, `cpu/ram/disk/temperature NUMERIC(6,2)`, `latency/throughput/network/response_time NUMERIC(8,2)`, `error_rate NUMERIC(8,3)`, `active_processes INTEGER`, `uptime_hours NUMERIC(12,2)`, `health_score/probability NUMERIC(6,2)`, `status/danger_label/recommendation/root_cause/estimated_downtime/predicted_confidence TEXT`, `explanation JSONB`, `created_at TIMESTAMPTZ` | Primary key; server FK with `ON DELETE CASCADE`; index `(server_id, created_at DESC)` |
| `alerts` | `id TEXT`, `server_id TEXT`, `server_name/message/detail/level TEXT`, `probability NUMERIC(6,2)`, `active/acknowledged BOOLEAN`, `created_at/updated_at TIMESTAMPTZ` | Primary key; server FK with cascade; index on `active` |
| `reports` | `id TEXT`, `server_id TEXT`, `server_name/status/recommendation TEXT`, `probability NUMERIC(6,2)`, `updated_at TIMESTAMPTZ` | Primary key; server FK with cascade |

## 11. API Documentation

All `/api/*` routes are mounted behind `authenticate`. Auth routes are mounted at `/auth`. JSON bodies are used for credential and prediction/telemetry POSTs. Exact response examples may vary with current in-memory state.

| Method + route | Auth | Purpose / request | Response / errors | Handler |
|---|---|---|---|---|
| `GET /health` | Public | API liveness | `{success, service}` | `backend/server.js` |
| `POST /auth/signup` | Public | `{name,email,password}`; validates name/email/password | 201 `{success,token,user}`; 400 validation, 409 duplicate, 500 generic | auth controller/service |
| `POST /auth/login` | Public | `{email,password}` | `{success,token,user}`; 400 invalid fields, 401 invalid credentials, 500 | auth controller/service |
| `POST /auth/logout` | Public/session cleanup | No required body | `{success:true}`; may return 500 on session error; clears cookie/session | auth controller |
| `GET /auth/me` | Authenticated | Cookie or bearer | `{success,user}`; 401 | auth route/controller |
| `GET /auth/google`, `/auth/github` | Public entry | OAuth redirect | Redirect to provider; configuration/provider errors may redirect to frontend error | Passport routes |
| `GET /auth/google/callback`, `/auth/github/callback` | OAuth callback | Provider callback | Sets cookie and redirects to dashboard with provider/token query; failure redirects with error | Passport + auth controller |
| `GET /api/health` | Required | API/inference status | Runtime metadata incl. configured ML origin/model and server count | `backend/server.js` |
| `GET /api/me` | Required | Current user | `{success,user}` | auth middleware + server route |
| `GET /api/dashboard` | Required | Dashboard snapshot | `{servers,alerts,reports,summary}` | `backend/server.js` |
| `GET /api/servers` | Required | Current fleet list | Server object array | `backend/server.js` |
| `GET /api/servers/:id` | Required | Retrieve one profile | Server object; 404 `{success:false,message}` | `backend/server.js` |
| `GET /api/summary` | Required | Fleet totals and health | Summary object | `backend/server.js` |
| `GET /api/alerts`, `/api/reports` | Required | Current derived lists | Array | `backend/server.js` |
| `GET /api/predict` | Required | Predict using first current profile | Prediction payload; 500 generic on thrown error | `backend/server.js` |
| `POST /api/predict` | Required | Telemetry feature JSON | Prediction payload; 500 generic on thrown error. Python validates; JS fallback path has no equivalent schema validator | backend → FastAPI/fallback |
| `POST /api/telemetry` | Required | Server profile-like JSON; name/role/env defaults supported | 201 `{success,server}`; 500 ingestion error | `backend/server.js` |
| Socket.IO `telemetryUpdate` | Authenticated handshake | Server emits snapshot on connect and each refresh; `requestUpdate` asks for refresh | `{servers,alerts,reports,summary}` | Socket.IO in `backend/server.js` |

OAuth requires provider client ID/secret and callback configuration in environment; variables are named in code but values are not reported here. The route code includes demo fallback behavior under certain callback errors; treat that as a development/demo path and disable/remove before production.

## 12. Data Flow Diagrams

### Context (Level 0)

```mermaid
flowchart LR
  Operator[Operator] -->|credentials, scenario inputs| SA((Sentinel AI))
  SA -->|dashboard, risk and recommendations| Operator
  SA <-->|identity consent and profile| IdP[Google / GitHub]
  SA <-->|user account queries| DB[(PostgreSQL or memory fallback)]
  SA <-->|prediction features / prediction response| ML[FastAPI ML service or JS fallback]
```

### Level 1

```mermaid
flowchart LR
  Op[Operator] --> UI[1. React UI + AuthContext]
  UI -->|REST requests| API[2. Express routes/controllers]
  UI <-->|Socket.IO telemetryUpdate| RT[3. Socket.IO gateway]
  API --> AUTH[4. Auth/JWT/Passport]
  AUTH --> USERS[(Users repository)]
  API --> FLEET[(In-memory fleet and derived lists)]
  FLEET -->|feature vector| ML[5. FastAPI inference]
  ML -->|scores + enrichment| FLEET
  API -. on ML error .-> FALLBACK[JS fallback predictor]
  FALLBACK --> FLEET
  FLEET --> RT
  RT --> UI
  UI -->|charts, alerts, report| Op
```

### Prediction lab data flow

```mermaid
flowchart TD
  Sliders[CPU / RAM / error adjustments] --> Derived[Dashboard derives projected metrics]
  Derived -->|POST /api/predict + JWT| Express[Express protected route]
  Express --> Map[camelCase to snake_case mapping]
  Map --> FastAPI[FastAPI schema + scaler + classifier]
  FastAPI --> Response[Risk / probability / cause / action]
  Express -. network/service failure .-> JS[JS fallback predictor]
  JS --> Response
  Response --> UI[Prediction result panel]
```

## 13. Use Case Diagram

```mermaid
flowchart LR
  Operator([Operator])
  Google([Google identity provider])
  GitHub([GitHub identity provider])
  subgraph SentinelAI[Sentinel AI]
    UC1((Create account / sign in))
    UC2((Open protected dashboard))
    UC3((Review fleet and live updates))
    UC4((Select server and inspect risk))
    UC5((Run scenario prediction))
    UC6((Review recommendations / incident view))
    UC7((Download report))
    UC8((Sign out))
  end
  Operator --> UC1
  Google --> UC1
  GitHub --> UC1
  Operator --> UC2
  Operator --> UC3
  Operator --> UC4
  Operator --> UC5
  Operator --> UC6
  Operator --> UC7
  Operator --> UC8
```

## 14. Sequence Diagrams

### Registration / credential login and authorization

```mermaid
sequenceDiagram
  actor Operator
  participant UI as React Login/AuthContext
  participant API as Express auth routes/controller
  participant Auth as Auth service/JWT service
  participant DB as PostgreSQL or memory fallback
  Operator->>UI: Submit credentials
  UI->>API: POST /auth/signup or /auth/login
  API->>Auth: Validate; hash or verify password
  Auth->>DB: Find/create user
  DB-->>Auth: User record
  Auth-->>API: Public user result
  API->>API: Sign JWT
  API-->>UI: JSON token/user + HTTP-only cookie
  UI->>UI: Store token in localStorage; set user
  UI->>API: GET /api/dashboard (Bearer/cookie)
  API->>Auth: Verify JWT and look up subject
  Auth->>DB: Find user by ID
  API-->>UI: Dashboard snapshot
```

### OAuth login

```mermaid
sequenceDiagram
  actor Operator
  participant UI as React client
  participant API as Express + Passport
  participant IdP as Google or GitHub
  participant Users as User repository
  Operator->>UI: Choose provider
  UI->>API: Navigate /auth/{provider}
  API->>IdP: Redirect to authorization
  IdP-->>API: Callback with provider profile
  API->>Users: Find or create/link provider identity
  Users-->>API: User
  API->>API: Sign JWT and set cookie
  API-->>UI: Redirect to /dashboard with token query
  UI->>UI: Save token, remove token query, refresh /api/me
```

### Main telemetry and inference workflow

```mermaid
sequenceDiagram
  participant Timer as Express refresh loop (5 s)
  participant State as In-memory fleet
  participant ML as FastAPI /predict
  participant JS as JS fallback
  participant Socket as Socket.IO
  participant UI as Dashboard
  Timer->>State: Fluctuate selected metrics
  loop Per server profile
    State->>ML: POST normalized feature payload (timeout 3.5 s)
    alt Python service responds
      ML-->>State: probability and enriched result
    else request error or timeout
      State->>JS: Calculate fallback result
      JS-->>State: fallback result
    end
  end
  State->>State: Recalculate alerts, reports, summary and histories
  State->>Socket: Emit telemetryUpdate
  Socket-->>UI: Push current snapshot
  UI->>UI: Update React state and charts
```

## 15. Security and Privacy

### Implemented controls

- Credential validation includes required name, email format, and minimum password length; email is normalized to lowercase.
- Passwords are encoded using PBKDF2-SHA256, a random 16-byte salt (hex-encoded), 120,000 iterations, and a 32-byte derived key. Comparison uses `timingSafeEqual` after length validation.
- JWT includes subject, email, role, provider, issuer, audience, and configurable expiry (default seven days). Secret values are read from environment with code defaults present for development.
- JWT is returned in JSON and set as `sentinel_auth_token` HTTP-only cookie. Cookie `secure` and `sameSite` change by environment. The frontend also saves JWT to localStorage for bearer/API and Socket.IO use.
- `authenticate` guards all `/api/*`; Socket.IO checks handshake token or cookie. Both accept a verified token; HTTP middleware also allows an authenticated Passport session.
- Helmet headers and CORS origin checks are configured. SQL uses parameterized values.
- OAuth profile callbacks create/link users by provider identifier and account email.

### Authorization and privacy boundaries

All authenticated users can access the same routes and shared demo fleet. Roles are included in JWT/user records, but no role-based access checks or per-user fleet tenancy are implemented. Socket.IO broadcasts the same shared telemetry snapshot to all authenticated connections. No user telemetry persistence or tenant separation exists.

### Gaps to address before production

- Replace code fallback JWT/session secrets with mandatory high-entropy secrets; fail startup when absent in production.
- Remove or strictly disable demo OAuth fallback and static demo identities in production.
- Avoid storing bearer JWT in localStorage if the threat model requires stronger XSS token protection; design cookie-only CSRF defenses as needed.
- Add rate limiting, request size limits, explicit server-side schema validation for `POST /api/telemetry` and the JS prediction fallback path, and OAuth state/CSRF review.
- Review session storage: express-session uses its default in-memory store; this is not durable or multi-instance safe. The dormant `backend/db.js` also sets `rejectUnauthorized: false` when its optional `DB_SSL` branch is enabled; review certificate validation before activating that module.
- Ensure PostgreSQL TLS, least-privilege credentials, backup/retention policy, and production migration management.
- Review error logging to avoid accidental disclosure; no secret values were copied into this document.

## 16. Deployment and Infrastructure

### Local development

Root scripts start three processes: Python/Uvicorn on port 8000, Express on port 5001, and Vite on port 5173. `scripts/start-ml.mjs` checks the configured health URL and can reuse an existing service. PostgreSQL defaults target local `sentinel_ai`; connection failure activates memory fallback for users.

### Configured deployment path

`vercel.json` builds the frontend, serves `frontend/dist`, and rewrites `/api/*`, `/auth/*`, and `/health` to `api/index.js`, which exports the Express app. This establishes a deployment configuration path only. It does not prove a successful or currently active deployment. The provided Vercel entry does not launch the Python ML process, and serverless lifecycle semantics do not preserve a process-wide 5-second interval, fleet memory, or persistent Socket.IO connections reliably. A production deployment therefore needs a separately hosted ML endpoint and an architecture for shared/durable state and realtime fanout, or a long-running backend host.

### Environment variable names (values intentionally omitted)

`PORT`, `FRONTEND_ORIGIN`, `ML_API_ORIGIN`, `ML_API_STARTUP_ATTEMPTS`, `ML_API_HEALTH_URL`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL` (dormant DB module), `JWT_SECRET`, `JWT_EXPIRES_IN`, `SESSION_SECRET`, `NODE_ENV`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_CALLBACK_URL`, `DEMO_GOOGLE_EMAIL`, `DEMO_GITHUB_EMAIL`, `JWT_DEMO_RECOVERY`, `VITE_API_ORIGIN`, and `VERCEL` are read by source. No values are reproduced.

## 17. Scalability, Reliability and Performance

### Current bottlenecks

- One Node process stores fleet state, histories, alert/report arrays, and a five-second timer; restart loses them.
- Each refresh performs sequential work per server inside a `Promise.all` set; with six seeded profiles this is small, but cost grows with fleet size and ML service latency.
- A timeout is 3.5 seconds per individual inference; there is no bounded concurrency, batching, cache, circuit breaker, or queue.
- `io.emit` broadcasts to every connected socket in one process; no adapter or tenant rooms exist.
- PostgreSQL pool max is ten. No telemetry tables are active in the running app; `backend/db.js` contains an unused schema draft with basic telemetry and active-alert indexes. There are no active telemetry rollups or retention policies because the runtime does not write telemetry to PostgreSQL.
- Vercel serverless configuration conflicts with long-lived socket/timer/global-state assumptions unless the design is changed.

### Recommended future architecture

Use real exporters/agents (e.g. OpenTelemetry/Prometheus adapters), validate and timestamp telemetry at ingestion, publish events through a queue/stream, keep the inference service horizontally scalable and versioned, store time series in an appropriate metrics database, store alert lifecycle/audit records durably, and use Redis or a managed Socket.IO adapter for multi-instance fanout. Add concurrency limits, timeouts with circuit breaking, model monitoring/calibration, and load tests. These are recommendations, not current capabilities.

## 18. Testing and Evaluation

No automated frontend/backend test suite, test runner dependency, or test script was identified in the repository files. There are Python training/evaluation scripts; these are not unit or integration tests. The evaluation script was run against the committed model artifact and full `datasets/server_telemetry.csv` during documentation preparation:

| Metric | Observed output | Interpretation |
|---|---:|---|
| Accuracy | 0.8402 | Full-dataset score, not independent holdout |
| ROC-AUC | 0.8885 | Full-dataset score; optimistic for generalization |
| Failure precision / recall / F1 | 0.4929 / 0.7707 / 0.6013 | On 15,637 positive rows in the full data |
| Confusion matrix | TN 71,966; FP 12,397; FN 3,585; TP 12,052 | At the estimator's default classification threshold |

`train_model.py` chooses a candidate using a stratified held-out split, but the stored artifact does not include the split's reported output in repository evidence. `evaluate_model.py` then evaluates on every raw row, including training data. No latency, throughput, real-world, calibration, robustness, UI, API, or security test results were found. The model's output may have been generated from an artifact whose provenance is not recorded; reproducibility requires recording generator version/seed, dependency lock, chosen estimator, and training metrics.

## 19. Limitations and Potential Bottlenecks

- Synthetic training target is generated from hand-authored scoring rules; feature importance and performance can reflect those rules rather than operational failure mechanisms.
- No real infrastructure data collector or production observability integration exists.
- Fleet and alert/report state are in-memory and shared across users; the current six profiles are seeded demonstration nodes.
- The Python evaluation number is full-data and not a generalization estimate.
- Root cause, confidence, downtime estimate, and parts of explanations are heuristics; confidence/downtime are not calibrated or trained time-to-event outputs.
- Health score input exists in training, but online API computes it if omitted; backend live payload generally sends `null` until metrics include a score. Training and inference distributions/provenance should be verified.
- `preprocess.py` is not in the current training execution path.
- JS fallback is a separate synthetic, startup-randomized model and hand-coded risk blend; Python and JS scores are not guaranteed to agree.
- OAuth callback demo fallback, hardcoded development secrets, localStorage bearer token, in-memory session store, and no role enforcement require production hardening.
- Configured Vercel wrapper does not itself deploy the separate Python service or provide durable global state and realtime behavior.
- No automated tests or CI evidence were identified.

## 20. Future Scope

### Data and ML

- Connect real telemetry adapters and versioned feature contracts.
- Train/evaluate on time-separated, incident-labeled operational data; keep a final holdout untouched and report PR-AUC, class-wise metrics, calibration, and confidence intervals.
- Compare threshold policy using incident costs; add drift and calibration monitoring.
- Replace heuristic root cause with validated local attribution (for example SHAP) and clearly separate contribution from causality.
- Build a supervised time-to-event dataset before adding downtime forecasting.

### Architecture and product

- Persist server inventory, telemetry, predictions, alert state, and audit history in appropriate stores.
- Add tenant scoping, role authorization, schema validation, rate controls, durable sessions, secret management, and provider configuration checks.
- Deploy the API/Socket.IO backend and ML service on lifecycle-appropriate long-running/container infrastructure; coordinate state and socket rooms across instances.
- Add API/frontend integration tests, Python unit tests, end-to-end auth/prediction flows, model reproducibility and load tests.
- Add real operator alert delivery only after event acknowledgement and escalation lifecycle are designed.
- Consider automated remediation only after human approval controls, audit logging, and tested guardrails exist.

All items above are proposed improvements, not implemented features.

## 21. Conclusion

Sentinel AI is an educational full-stack prototype that demonstrates a credible service boundary between a React operations console, a Node REST/realtime backend, and a Python tabular ML inference API. It includes credential/OAuth flows, JWT protection, synthetic telemetry generation, a training and serialization pipeline, a prediction fallback, and a rich dashboard presentation layer. Its strongest technical demonstration is the end-to-end orchestration of telemetry features into a classified risk response and live UI update.

The repository also makes its boundaries clear: data is synthetic, operational fleet state is ephemeral, the PostgreSQL schema holds users only, explanation and forecast-style fields are heuristic, and the reported model evaluation is in-sample. With real telemetry, durable state, independent model validation, production-grade auth/session controls, and automated tests, the prototype could form the basis for an operational reliability product.

## Source map

- Overall: `README.md`, `TECHNICAL_DOCUMENTATION.md`
- Auth: `frontend/src/pages/Login.jsx`, `frontend/src/context/AuthContext.jsx`, `frontend/src/services/authService.js`, `backend/routes/authRoutes.js`, `backend/controllers/authController.js`, `backend/services/authService.js`, `backend/services/jwtService.js`, `backend/middleware/authMiddleware.js`, `backend/middleware/auth.js`, `backend/config/passport.js`
- DB: `backend/config/db.js`, `backend/models/userModel.js`; inactive schema/helper draft: `backend/db.js`
- Runtime API/realtime: `backend/server.js`, `api/index.js`, `vercel.json`
- Dashboard: `frontend/src/pages/Dashboard.jsx`, `frontend/src/components/*.jsx`
- ML: `ml/generate_dataset.py`, `ml/preprocess.py`, `ml/train_model.py`, `ml/evaluate_model.py`, `ml/api.py`, `ml/models/model.pkl`
- Dataset description: `DATASET_EXPLANATION.md`
