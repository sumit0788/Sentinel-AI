# Sentinel AI — Technical Inventory

Repository map and implementation evidence for `PROJECT_CASE_STUDY.md`. Secret values and local machine-only values are intentionally excluded. Paths are relative to repository root.

## Directory and file structure

```text
.
├── api/index.js                    Vercel HTTP function entry; exports Express app
├── backend/
│   ├── server.js                   Express API, Socket.IO, simulated fleet and prediction orchestration
│   ├── config/
│   │   ├── db.js                   PostgreSQL pool/schema and memory fallback
│   │   └── passport.js             Google/GitHub Passport strategies
│   ├── db.js                       Separate telemetry schema/helper draft; no active callers found
│   ├── controllers/authController.js Auth request handlers and redirects
│   ├── middleware/
│   │   ├── authMiddleware.js       HTTP authentication
│   │   └── auth.js                 Socket handshake JWT verification
│   ├── models/userModel.js         SQL-backed user operations
│   ├── routes/authRoutes.js        Auth/OAuth routes
│   └── services/
│       ├── authService.js          Validation, password hash, account operations
│       └── jwtService.js           JWT and cookie helpers
├── datasets/
│   └── server_telemetry.csv        Synthetic 100k-row training dataset
├── docs/diagrams/                 Mermaid source diagrams (created for this case study)
├── frontend/
│   ├── index.html                  SPA entry HTML
│   ├── vite.config.js              Vite dev/build configuration
│   └── src/
│       ├── App.jsx, main.jsx       React application bootstrap
│       ├── routes.jsx              Login/dashboard routes
│       ├── ProtectedRoute.jsx      Auth guard
│       ├── context/AuthContext.jsx Auth state and operations
│       ├── hooks/useAuth.js        Auth context hook
│       ├── pages/Login.jsx         Credential/OAuth login UI
│       ├── pages/Dashboard.jsx     Dashboard orchestration, realtime, scenario and report UI
│       ├── services/authService.js Auth API and token helper
│       ├── components/             Radar, digital twin, world map, incident/console, 3D core, background
│       └── styles.css              Dashboard styling
├── ml/
│   ├── api.py                      FastAPI model inference API
│   ├── generate_dataset.py         Synthetic data generator
│   ├── preprocess.py               Optional clean/clip script (not called by train script)
│   ├── train_model.py              Train/select/serialize candidates
│   ├── evaluate_model.py           Dataset evaluation script
│   ├── requirements.txt            Python runtime dependencies
│   └── models/model.pkl            Serialized estimator/scaler/features bundle
├── scripts/start-ml.mjs            Reuse or spawn local ML API
├── package.json                    Monorepo scripts
├── backend/package.json            Backend dependencies/scripts
├── frontend/package.json           Frontend dependencies/build scripts
├── vercel.json                     Frontend build and HTTP rewrites
├── README.md                       Existing project overview (claims cross-checked)
├── TECHNICAL_DOCUMENTATION.md      Existing implementation guide (cross-checked)
├── DATASET_EXPLANATION.md           Dataset overview
├── PPT_CONTENT.md                  Earlier slide draft; not authoritative where conflicting
└── PROJECT_DATASET.*                Derived 1,000-row presentation/export files
```

Other repository files include `PRESENTATION_SLIDES.html`, `PROJECT_DATASET_TABULAR.txt`, `PROJECT_DATASET_SPACED.csv`, `generate_clean_dataset_files.py`, `dev-logs/`, root/frontend/backend lockfiles, and generated `frontend/dist/`. Temporary debug files `backend/tmp_pool_debug.mjs` and `backend/tmp_db_debug.mjs` exist; no test suite was identified. `node_modules/`, Python cache, build output, and logs are generated/runtime artifacts rather than system modules.

## Frontend module map

| File | Responsibility / evidence |
|---|---|
| `frontend/src/main.jsx`, `App.jsx` | React mount and application wrapper |
| `frontend/src/routes.jsx` | `/`, `/login`, `/dashboard`, catch-all behavior |
| `frontend/src/ProtectedRoute.jsx` | Loading state and auth redirect |
| `frontend/src/context/AuthContext.jsx` | Loads current profile, consumes OAuth query token, login/logout actions |
| `frontend/src/hooks/useAuth.js` | Context access |
| `frontend/src/pages/Login.jsx` | Sign-in/sign-up mode and provider actions |
| `frontend/src/services/authService.js` | API origin, requests, cookie credentials, localStorage JWT, auth header |
| `frontend/src/pages/Dashboard.jsx` | `GET /api/dashboard`, authenticated Socket.IO, `POST /api/predict`, UI-derived summaries, PDF byte generation |
| `frontend/src/components/ThreatRadarPanel.jsx` | Threat display and charts |
| `frontend/src/components/DigitalTwinCard.jsx` | Selected server visualization |
| `frontend/src/components/WorldMapCard.jsx` | Decorative world-map/status card; not geo telemetry |
| `frontend/src/components/FloatingAICore.jsx` | Three.js WebGL visualization |
| `frontend/src/components/IncidentReportGenerator.jsx` | Client-generated incident narrative presentation |
| `frontend/src/components/LiveThinkingConsole.jsx` | Staged status narrative presentation |
| `frontend/src/components/AnimatedBackground.jsx` | Decorative motion/circuit background |
| `frontend/src/styles.css` | Main custom dashboard UI styles |

## Backend module map

| File | Responsibility / evidence |
|---|---|
| `backend/server.js` | Express middleware; `/health`; `/api/*`; shared profiles; synthetic fluctuation; prediction orchestration; alerts/reports; Socket.IO timer/emits |
| `backend/routes/authRoutes.js` | `/auth/me`, signup/login/logout, OAuth start/callback |
| `backend/controllers/authController.js` | Credential response, JWT cookie, logout and OAuth redirects |
| `backend/services/authService.js` | Credential validation, PBKDF2-SHA256 hash/verify, account and OAuth profile operations |
| `backend/services/jwtService.js` | JWT claims, expiry, issuer/audience and cookie options |
| `backend/middleware/authMiddleware.js` | Passport session, bearer, cookie lookup; user hydration |
| `backend/middleware/auth.js` | Socket bearer/cookie verification |
| `backend/config/passport.js` | Provider strategy config and profile handling |
| `backend/config/db.js` | `pg` pool, `ensureUsersTable`, indexes, process-memory SQL fallback |
| `backend/models/userModel.js` | User select/insert/update queries |
| `api/index.js` | Serverless entry export |

## AI/ML source and artifact map

| File/artifact | Inputs | Actual responsibility |
|---|---|---|
| `datasets/server_telemetry.csv` | 12 columns, 100k generated rows | Source data for training/evaluation |
| `ml/generate_dataset.py` | Fixed synthetic profile distributions | Generates 11 metric columns + binary label; failure label from synthetic formula and random draw |
| `ml/preprocess.py` | Raw CSV | Median fill and clipping; standalone path, currently not invoked by training |
| `ml/train_model.py` | Raw CSV; 11 features + `failure` | Drop nulls; stratified split; StandardScaler; train LR/RF/XGBoost; select by held-out AUC; joblib bundle |
| `ml/models/model.pkl` | Trained bundle | Current metadata identifies `RandomForestClassifier` (`random_forest`); contains fitted scaler and ordered features |
| `ml/api.py` | 11-field JSON payload | Pydantic validation, health-score default, scaling, predict_proba, risk bands and heuristic enrichments |
| `ml/evaluate_model.py` | Artifact + all raw rows | In-sample accuracy/AUC/report/confusion matrix/feature importances |
| `backend/server.js` fallback | Five metrics for synthetic JS-generated starter data | In-memory logistic fit plus fixed operational-risk blend; separate from Python model |

Observed evaluation output: accuracy 0.8402; ROC-AUC 0.8885; failure precision 0.4929, recall 0.7707, F1 0.6013; full dataset 100,000 rows. This is a full-dataset score, not a held-out evaluation. Confusion matrix `[[71966,12397],[3585,12052]]`.

## Database schema and access

Active application path persists only `users`. A separate `backend/db.js` defines a dormant schema and access helpers for `servers`, `telemetry`, `alerts`, and `reports`, but its initialization and CRUD functions have no imports/callers in the inspected code. It is not part of the current runtime persistence flow.

```text
users(
 id SERIAL PRIMARY KEY,
 name TEXT NOT NULL,
 email TEXT UNIQUE NOT NULL,
 password TEXT NULL,
 google_id TEXT UNIQUE NULL,
 github_id TEXT UNIQUE NULL,
 provider TEXT NULL,
 picture TEXT NULL,
 role TEXT NOT NULL DEFAULT 'viewer',
 is_verified BOOLEAN NOT NULL DEFAULT false,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)
```

Active user indexes: unique index on `LOWER(email)`, partial unique indexes for non-null `google_id` and `github_id`. User functions are in `backend/models/userModel.js`; active schema and fallback are in `backend/config/db.js`.

Dormant schema declared in `backend/db.js` (not initialized by active application): `servers` (`id`, `name`, `role`, JSONB `baseline`, timestamps); `telemetry` (server FK, resource/performance and prediction fields, JSONB explanation, timestamp); `alerts` (server FK, message/detail/severity/probability and active/acknowledged state); `reports` (server FK, probability/status/recommendation). The module includes foreign keys from telemetry/alerts/reports to servers and indexes for telemetry server/time and alert active state. Do not report these as live persistence.

## API endpoint inventory

| Method | Route/event | Access | Implemented behavior |
|---|---|---|---|
| GET | `/health` | Public | API liveness |
| POST | `/auth/signup` | Public | Validate/create credential account, issue JWT |
| POST | `/auth/login` | Public | Verify credential, issue JWT |
| POST | `/auth/logout` | Public | Destroy Passport session and clear auth cookies |
| GET | `/auth/me` | Authenticated | Return current user |
| GET | `/auth/google` | Public | Start Google Passport flow |
| GET | `/auth/google/callback` | Provider callback | Resolve profile, JWT and dashboard redirect |
| GET | `/auth/github` | Public | Start GitHub Passport flow |
| GET | `/auth/github/callback` | Provider callback | Resolve profile, JWT and dashboard redirect |
| GET | `/api/health` | Authenticated | Runtime/ML metadata |
| GET | `/api/me` | Authenticated | Return current user |
| GET | `/api/dashboard` | Authenticated | Snapshot `{servers, alerts, reports, summary}` |
| GET | `/api/servers` | Authenticated | Current server array |
| GET | `/api/servers/:id` | Authenticated | One server; 404 if absent |
| GET | `/api/summary` | Authenticated | Fleet counts/average health/status |
| GET | `/api/alerts` | Authenticated | Derived alert list |
| GET | `/api/reports` | Authenticated | Derived report list |
| GET | `/api/predict` | Authenticated | Predict first profile |
| POST | `/api/predict` | Authenticated | Predict request body feature vector |
| POST | `/api/telemetry` | Authenticated | Create in-memory profile and refresh/broadcast |
| Socket.IO | `telemetryUpdate` | Authenticated handshake | Initial and recurring dashboard snapshot |
| Socket.IO | `requestUpdate` | Authenticated connection | Trigger refresh and broadcast |

Python service additionally exposes `GET /`, `GET /health`, and `POST /predict` on the configured ML host (default local port 8000); these are service endpoints, not browser-facing `/api` routes.

## External dependencies and integrations

| Integration | Evidence | Runtime requirement / status |
|---|---|---|
| Google OAuth | Passport Google strategy | OAuth client credentials and callback URL; not verified configured |
| GitHub OAuth | Passport GitHub strategy | OAuth client credentials and callback URL; not verified configured |
| PostgreSQL | `pg` pool in DB config | Optional locally due fallback; persistence requires reachable configured DB |
| FastAPI | Node fetch to ML origin | Required for Python model path; JS fallback on failure |
| Vercel | `vercel.json`, `api/index.js` | Configured deployment path; deployment status not verified |
| LLM / external AI provider | No source integration found | Not implemented |
| Prometheus / OpenTelemetry / Cloud metrics | No ingestion client found | Not implemented |

## Deployment and startup configuration

| Path | Configuration |
|---|---|
| Local frontend | Vite, `127.0.0.1:5173` |
| Local backend | Express, default `5001` |
| Local ML | Uvicorn/FastAPI, default `8000` |
| Monorepo development | `npm run dev` concurrently starts ML, backend, frontend |
| Training | `npm run train-ml` → `python ./ml/train_model.py` |
| Dataset generation | `npm run gen-data` → `python ./ml/generate_dataset.py` |
| Frontend build | `npm run build` delegates to frontend Vite build |
| Vercel | Build frontend; rewrites API/auth/health to serverless Express entry |

Environment variable names observed (values omitted): `PORT`, `FRONTEND_ORIGIN`, `ML_API_ORIGIN`, `ML_API_STARTUP_ATTEMPTS`, `ML_API_HEALTH_URL`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL` (dormant DB module), `JWT_SECRET`, `JWT_EXPIRES_IN`, `SESSION_SECRET`, `NODE_ENV`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_CALLBACK_URL`, `DEMO_GOOGLE_EMAIL`, `DEMO_GITHUB_EMAIL`, `JWT_DEMO_RECOVERY`, `VITE_API_ORIGIN`, and `VERCEL`.

## Dependencies and tooling inventory

- Root: `concurrently`; root scripts for build/dev/start/install/data generation/model training.
- Backend runtime: Express, Socket.IO, `pg`, JWT, Passport providers, sessions, CORS, Helmet, cookie parser, dotenv.
- Frontend runtime: React, React Router, Recharts, Socket.IO client, Three.js, Framer Motion, Tailwind tooling, React icons, tsParticles packages.
- Framer Motion is imported by dashboard components; tsParticles packages are declared but no current source imports were found.
- Python: FastAPI, Uvicorn, pandas, NumPy, scikit-learn, XGBoost, joblib, Pydantic.
- No `pytest`, Jest, Vitest, Playwright, Cypress, or test command found in package manifests/source inventory.

## Evidence notes and unverifiable items

- Source establishes application behavior; it does not establish active cloud hosting, OAuth credentials, production database availability, security review, or real-world model performance.
- Evaluation run for this inventory uses the full training CSV and is therefore not a held-out performance claim.
- No external provider secret values or `.env` contents were copied.
- Current repository contained pre-existing modified/untracked application/documentation files at review time. This work adds documentation artifacts only and does not alter application source or dependencies.
