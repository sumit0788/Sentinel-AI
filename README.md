# Sentinel AI – Intelligent Infrastructure Monitoring & Predictive Maintenance Platform

## 1. Project Overview

Sentinel AI is a full-stack predictive maintenance platform for infrastructure monitoring. It combines a reactive React dashboard, a RESTful Express API, and a machine learning inference service to estimate server failure risk, generate explainable recommendations, and visualize infrastructure health in real time.

## 2. Problem Statement

Enterprises running large server fleets need early warning before infrastructure failure causes downtime. Sentinel AI addresses this by analyzing telemetry, scoring risk, generating incident recommendations, and surfacing urgent alerts so engineers can act before the next outage.

## 3. Features

- Real-time monitoring dashboard with urgent alert visualization
- Machine learning inference service for binary server failure prediction
- Synthetic server telemetry generated using configurable workload profiles
- Explainable AI output with feature-level reasoning
- Health score presentation (health percentage + criticality)
- Maintenance recommendation engine for action guidance
- Incident-like alert timeline and historical analytics concepts
- Backend API endpoints for telemetry, prediction, alerts, and reports
- Production-ready frontend build using Vite

## 4. System Architecture

```
                User
                  │
         React Dashboard
                  │
           Axios API Calls
                  │
             Express API
        ┌────────┴────────┐
        │                 │
   ML Prediction      PostgreSQL
        │                 │
        └────────┬────────┘
             Alert Engine
                  │
           Response to UI
```

## 5. Tech Stack

- Frontend: React, Vite, JavaScript
- Backend: Node.js, Express, CORS
- Data/API: JSON-based REST endpoints
- Model inference: in-memory binary classification model
- Build tools: npm, Vite

## 6. Machine Learning Pipeline

This project implements a binary classification model for server failure prediction with the following pipeline:

1. Dataset simulation using server telemetry profiles
2. Data cleaning and normalization inside the inference service
3. Feature engineering for CPU, RAM, disk, temperature, and error rate
4. Training a binary classification model in JavaScript
5. Saving inference parameters in memory for runtime prediction
6. Loading the model in the backend and serving predictions through API

> Note: The current implementation uses a JavaScript-based inference service. The README is structured to support a future upgrade to scikit-learn, Random Forest, and XGBoost with `model.pkl` persistence.

## 7. API Endpoints

- `GET /api/health` — service status and model metadata
- `GET /api/servers` — current telemetry for each server
- `GET /api/summary` — aggregated health counts and average risk
- `GET /api/alerts` — active incident alerts
- `GET /api/reports` — server risk report cards
- `POST /api/predict` — run inference for a custom telemetry payload
- `POST /api/telemetry` — submit updated server telemetry

## 8. Folder Structure

```
/ (workspace root)
  package.json
  README.md
  backend/
    package.json
    server.js
  frontend/
    package.json
    index.html
    vite.config.js
    src/
      main.jsx
      App.jsx
      styles.css
  ml/
    generate_dataset.py
    preprocess.py
    train_model.py
    evaluate_model.py
    api.py
    requirements.txt
    models/
      model.pkl
  datasets/
    server_telemetry.csv
```

## 9. Installation

1. Open a terminal in `e:\aiml project`
2. Install dependencies:
   ```bash
   npm run install:all
   ```
3. Install Python dependencies for the ML service:
   ```bash
   python -m pip install -r ml/requirements.txt
   ```
4. Generate the server telemetry dataset:
   ```bash
   npm run gen-data
   ```
5. Train the ML model:
   ```bash
   npm run train-ml
   ```
6. Start the Python ML API:
   ```bash
   npm run run-ml
   ```
7. Start the frontend and backend:
   ```bash
   npm run dev
   ```
8. Open the dashboard:
   ```
   http://localhost:5173
   ```
9. Backend health endpoint:
   ```
   http://localhost:5001/api/health
   ```

## 10. Python ML Pipeline

This project now includes a standalone Python ML service in `ml/` that trains and serves a classification model for server failure prediction. The service is designed to run independently on `http://localhost:8000` and is consumed by the Express backend via `/api/predict`.

Key files:
- `ml/generate_dataset.py`: generates a realistic server telemetry dataset with 100,000 rows.
- `ml/preprocess.py`: cleans and clips dataset values for model training.
- `ml/train_model.py`: trains Logistic Regression, Random Forest, and XGBoost models, then saves the best model to `ml/models/model.pkl`.
- `ml/evaluate_model.py`: evaluates the saved model against the dataset and prints accuracy and feature importance.
- `ml/api.py`: FastAPI service that loads `model.pkl` and exposes `/predict` and `/health` endpoints.

## 11. Future Enhancements

This project is ready to grow into a placement-worthy portfolio application with the following upgrades:

- Replace synthetic telemetry generation with a real dataset (NASA Predictive Maintenance, Azure Telemetry, or Google Cluster data)
- Switch from JS inference to Python scikit-learn with Random Forest and XGBoost
- Save the trained model as `model.pkl` and load it from the backend
- Add PostgreSQL persistence for users, server history, alerts, incidents, and reports
- Implement JWT authentication with roles (`admin`, `engineer`, `viewer`)
- Add WebSockets or Socket.IO for real-time updates instead of polling
- Containerize with Docker and `docker-compose`
- Deploy frontend on Vercel, backend on Render, database on Neon PostgreSQL

## Resume Description

**Developed Sentinel AI, a full-stack predictive maintenance platform that analyzes server telemetry to estimate failure probability, generate maintenance recommendations, and visualize infrastructure health through an interactive real-time dashboard. Built REST APIs using Express.js, implemented a binary classification model for server risk prediction, designed a React monitoring dashboard, and engineered an alerting pipeline for proactive incident management.**

---

### Current Implementation Summary

- Machine Learning inference service: yes
- Synthetic server telemetry generated using configurable workload profiles: yes
- Binary classification model for server failure prediction: yes
- Explainable risk output with recommendations: yes
- Real-time dashboard polling with dramatic alert visuals: yes

If you want, I can also implement the next phase with a real dataset, Python model training, PostgreSQL persistence, JWT auth, Socket.IO, Docker, and cloud deployment.