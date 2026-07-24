# Sentinel AI - Infrastructure Health Console

Sentinel AI is a full-stack predictive maintenance dashboard for monitoring server telemetry, estimating failure risk, showing urgent alerts, and recommending maintenance actions.

## What Runs

- Frontend: React/Vite on `http://localhost:5173`
- Backend: Express + Socket.IO on `http://localhost:5001`
- Required backend ports: one, only `5001`

The app no longer requires a separate Python/FastAPI service on port `8000`. Prediction runs inside the Node backend with the built-in JavaScript model.

## Features

- Live server telemetry dashboard
- One backend API port for REST and Socket.IO
- Built-in failure-risk prediction
- Health score and fleet summary
- Urgent alerts and maintenance reports
- Server detail view with trend charts
- Configurable backend port through `PORT`, defaulting to `5001`

## Start The Project

From the workspace root:

```bash
npm run install:all
npm run dev
```

Open:

```text
http://localhost:5173
```

Check backend health:

```text
http://localhost:5001/api/health
```

If `5001` is already busy, stop the old backend process and start again. The backend intentionally does not move to `5002`, because this project is configured to use one main backend port.

## Useful Commands

```bash
npm run dev
npm run start-backend
npm run start-all
npm run gen-data
npm run train-ml
```

`gen-data` and `train-ml` are offline ML/data commands. They are not required to run the dashboard.

## API Endpoints

- `GET /api/health` - backend status, model name, active port, uptime
- `GET /api/servers` - current server telemetry
- `GET /api/summary` - fleet health counts
- `GET /api/alerts` - active urgent alerts
- `GET /api/reports` - maintenance report list
- `POST /api/predict` - prediction for telemetry payload
- `POST /api/telemetry` - submit updated telemetry

## Folder Structure

```text
backend/
  package.json
  server.js
frontend/
  package.json
  index.html
  vite.config.js
  src/
    App.jsx
    main.jsx
    styles.css
ml/
  generate_dataset.py
  preprocess.py
  train_model.py
  evaluate_model.py
datasets/
  server_telemetry.csv
```

## Current Status

- Backend startup is fixed to use only `5001` by default.
- Old fallback backend ports were removed.
- The extra runtime ML service dependency was removed from startup.
- Unused backend dependencies and unused database config were removed.
- The frontend dashboard UI has been cleaned up and made more responsive.
