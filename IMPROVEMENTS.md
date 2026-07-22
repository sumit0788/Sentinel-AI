# Sentinel AI Improvement Plan

- Completed Python ML pipeline:
  - `ml/generate_dataset.py` generates `datasets/server_telemetry.csv` with 100,000 realistic telemetry rows
  - `ml/train_model.py` trains Logistic Regression, Random Forest, and XGBoost and saves the best model to `ml/models/model.pkl`
  - `ml/api.py` exposes the Python ML service at `/predict` and `/health`
- Backend updated to proxy prediction requests to the Python ML API while preserving the existing React dashboard and Express app.
- Root project scripts now include dataset generation, model training, and ML service startup commands.

## Still required

- Start the Python ML service and verify backend requests are routed to `ml/api.py`.
- Add PostgreSQL persistence:
  - store users, servers, telemetry history, predictions, alerts, incidents, and maintenance logs
  - create migration-ready schema files
- Add JWT authentication and role-based access:
  - Admin, Engineer, Viewer
  - protect backend endpoints and adjust dashboard UI based on role
- Implement Docker + docker-compose for backend, frontend, ML service, and database.
- Improve the dashboard UI further:
  - add a server details page or modal
  - add a map or infrastructure topology view
  - add more charts for network, disk, error rate, and health trend
  - add a dark theme palette with blue/yellow/orange/red risk colors
- Build a proper incident timeline component with event labels like "AI warning", "Engineer dispatched", and "Resolved".
- Build a historical analytics section for last 30 days health, downtime, most failed server, and failure cause.
- Add PDF report generation, alert delivery channels, SHAP-style explainability visuals, and CI/CD deployment definitions.

## 1. High priority

- Verify the Python ML service is running and the backend uses it successfully for prediction.
- Add PostgreSQL persistence:
  - Store users, servers, telemetry history, predictions, alerts, incidents, and maintenance logs
  - Create migration-ready schema files
- Add JWT authentication and role-based access:
  - Admin, Engineer, Viewer roles
  - Protect backend endpoints and adjust dashboard UI based on role
- Implement Docker + docker-compose:
  - Containerize backend, frontend, ML service, and database
  - Provide a single command to start the full stack

## 2. Medium priority

- Improve the dashboard UI further:
  - Add a server details page or modal
  - Add a map or infrastructure topology view
  - Add more charts for network, disk, error rate, and health trend
  - Add a dark theme palette with blue/yellow/orange/red risk colors
- Build a proper incident timeline component:
  - Show events over time for each server
  - Add human-readable labels like "AI warning", "Engineer dispatched", and "Resolved"
- Build a historical analytics section:
  - Last 30 days average health
  - Average downtime
  - Most failed server
  - Most common failure cause

## 3. Lower priority

- Add PDF report generation:
  - Monthly incident summary
  - Uptime/downtime report
  - Health score and recommendations
- Add alert delivery channels:
  - Email, Slack, or webhook notifications
- Add SHAP-style explainability and feature importance visuals
- Add CI/CD deployment definitions for Vercel / Render / Neon / Railway

## 4. Current technical gaps

- The dataset is generated synthetically, though now created by a realistic Python telemetry generator.
- The model is now persisted in Python as `ml/models/model.pkl`, but the ML service must be run and verified end to end.
- There is no database persistence; server state is still in-memory.
- Authentication and authorization are not implemented.
- The frontend currently polls or uses Socket.IO but is not yet fully split into role-based pages.
- No Docker compose or cloud deployment configuration currently exists.

## 5. Suggested next step

Start with the real model + database layer first. That is the most impactful improvement for placement-ready work.

Then add authentication and Docker.
