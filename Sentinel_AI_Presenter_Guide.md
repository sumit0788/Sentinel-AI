# Sentinel AI — Presenter Guide

Speaker notes for [Sentinel_AI_System_Design.pptx](Sentinel_AI_System_Design.pptx). Replace the team and supervisor placeholders on slide 1.

## Slide 1: SENTINEL AI

Introduce Sentinel AI as a full-stack predictive monitoring prototype. Explain that it demonstrates telemetry-to-risk-to-operator guidance with an explicit split between React, Node, and Python. Fill in team and supervisor names before presenting. Set expectations: fleet telemetry is simulated and the ML dataset is synthetic.

## Slide 2: A monitoring console with a predictive layer

Describe the value as an integrated workflow, not as an autonomous operations product. The system turns changing metrics into a risk category and advice. Emphasize the boundary: it demonstrates prediction and presentation, but it does not control servers or consume real host telemetry.

## Slide 3: Infrastructure signals are fragmented

Frame the problem in terms of operational work: multiple signals, manual correlation, and prioritization. Avoid unsourced financial claims. The prototype demonstrates a combined feature model and response layer, but the synthetic data means it does not prove fewer outages in a real environment.

## Slide 4: Build a complete, explainable prototype

Walk across product, architecture, ML, and security goals. Distinguish implementation goals from outcome claims. The repository implements the pipeline and protected UI; it does not include an objective such as measured uptime improvement.

## Slide 5: Operator workflow and implemented modules

Present the operator journey from sign-in to report. The overview loads once over REST; the same dashboard then receives Socket.IO snapshots. Prediction lab values are adjusted in the browser and submitted to the protected API. Reports and incident narratives are generated from current state, not stored as an audit trail.

## Slide 6: Choose the right runtime for each responsibility

Explain that Node handles API and event connections while Python serves the tabular model using the scientific Python ecosystem. PostgreSQL is only used for accounts. Vercel configuration is present, but the repository does not prove deployment or provide a hosted Python service.

## Slide 7: Decoupled client, application, inference and identity

Trace each boundary carefully. The browser uses authenticated REST and Socket.IO. Express manages users, shared demo fleet, predictions, and event emission. FastAPI uses a model bundle. PostgreSQL contains only users. Google/GitHub are identity providers, not AI providers. The JS predictor is invoked when the Python request fails.

## Slide 8: Responsibilities are divided by module boundary

The low-level structure is a mixture of layered modules and centralized runtime orchestration. Explain the user storage adapter as a narrow fallback, not a full alternate database. The JS app remains the owner of global fleet state and refresh logic.

## Slide 9: Synthetic data → selected classifier → online risk response

Walk the training pipeline in sequence and name the 11 inputs. The checked-in artifact is a RandomForestClassifier; the training script can compare logistic regression, random forest, and XGBoost, selecting by ROC-AUC on the split. The evaluator later scores the artifact on the entire CSV, including training records. State 84.02% and 0.8885 only with the in-sample caveat. Confidence and downtime strings are formulas, not calibrated outputs. Root cause and tree explanation are heuristics/global importance rather than causal local attribution.

## Slide 10: One persistent entity: user accounts

Show the active users entity and its uniqueness constraints. PostgreSQL persists accounts only in the current runtime; telemetry, alerts, and reports are JavaScript objects. A separate backend/db.js declares a server/telemetry/alerts/reports schema and helper functions, but no code imports or invokes it, so it is dormant. The active user fallback loses data at process exit.

## Slide 11: Snapshot, stream, and prediction have different roles

Differentiate the request-response snapshot from the push stream and prediction action. Protected routes require auth. The live stream is a shared process-level fleet, not a per-user telemetry feed. The downstream Python API is not itself exposed under the browser’s /api path.

## Slide 12: Two important journeys: sign-in and inference

Explain how authentication transitions into dashboard access and how a model response becomes a realtime UI refresh. The OAuth alternative redirects to the provider, links/creates a user, sets a cookie, then returns a token query parameter that AuthContext removes from the URL. During prediction, Python errors route to a separate JS fallback.

## Slide 13: Implemented controls plus production hardening needs

Correct a common draft discrepancy: PBKDF2 uses 120,000 iterations in source, not 1,000. A JWT may travel both in an HTTP-only cookie and localStorage-backed bearer header/socket handshake. The middleware enforces login but does not use roles for authorization. Mention shared data scope and the listed production gaps candidly.

## Slide 14: Graceful fallback today; shared state is the scaling limit

Reliability mechanisms are fallbacks, not high availability. Node state, timer and Socket.IO are process-local. Vercel HTTP rewrites do not provide a running Python process or persistent shared state. Recommend durable telemetry and shared event fanout, but clearly label those as future work.

## Slide 15: Report what was measured — and how

Show the three actual numbers only with the full-data caveat. The training script uses a held-out split to select candidates, but the output reported here comes from evaluate_model.py scoring the whole CSV. Explain the class imbalance and precision/recall tradeoff briefly. No frontend/backend automated test suite or response-time benchmark was found.

## Slide 16: Turn a convincing demo into an operational system

Prioritize improvements by dependencies: real data and independent evaluation, then durable state and safe tenancy, then integrations and remediation. LSTM/transformer forecasting, Slack, Kubernetes actions, and real exporters are not implemented in this repository.

## Slide 17: A complete systems prototype — with honest boundaries

Close by restating the technical contribution and the next validation steps. Invite questions on the Python/Node boundary, why synthetic data was used, how the fallback works, and why model evaluation must be repeated on unseen operational data.
