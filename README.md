# Sentinel AI

Sentinel AI watches a fleet of servers, estimates each one's chance of failing, explains the estimate, and tests possible fixes before anyone makes them.

- **Front page:** scroll through a recorded failure, from calm to broken to fixed. No sign-in needed.
- **Live:** a 3D server hall driven by the model's output. Each rack is a server and its ten units are the ten readings. Break one and watch the model find the cause.
- **Forecast:** the next 60 seconds of risk with a likely range, and a running record of how accurate it has been.
- **Decisions:** finds the cause, weighs the cost of waiting against the cost of each fix, and explains the choice. An optional autopilot applies safe fixes.
- **Parameters:** each of the ten readings in depth: its risk curve, what is normal for this server, and the point where it raises an alert.
- **Lab:** set ten readings by hand and see how the model scores them, plus a map of how any two combine.
- **Model:** how good it is, how the alert line was chosen, and a data leak that was found and fixed.
- **How it works:** the pipeline with live timings, what happens when a part fails, and why it was built this way.

The **Present** button runs an 13-step walkthrough. [INTERVIEW_GUIDE.md](INTERVIEW_GUIDE.md) has the talking points.

## Run it

Needs Node 20+, Python 3.11+ and, optionally, PostgreSQL.

```bash
npm run install:all
npm run dev          # Python on 8000, Node on 5001, website on http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run agent` | Adds this computer's real CPU, memory and disk readings to the fleet |
| `npm test` | Backend and model tests |
| `npm run train-ml` | Retrains the models and rewrites the numbers on the Model page |
| `npm run evaluate-forecast` | Measures the forecast and the decisions on simulated faults. Run it after retraining, with Python running |
| `npm run record-demo` | Records the front page story and its numbers again. Run it after retraining, with Python running |

Settings go in `backend/.env` ([example](backend/.env.example)). To put it online, see [DEPLOYMENT.md](DEPLOYMENT.md).

| Name | Purpose |
|---|---|
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | PostgreSQL. Without it, accounts live in memory. Production needs a database |
| `DATABASE_URL` | One address, instead of the five above |
| `JWT_SECRET`, `SESSION_SECRET` | **Set both before deploying.** The built-in defaults are public in this repository, so production refuses to start with them |
| `GOOGLE_*`, `GITHUB_*` | OAuth client id, secret and callback URL |
| `AGENT_KEY` | Key a remote agent must send. Optional on your own computer |
| `JWT_DEMO_RECOVERY` | `true` lets a wrong password reset an account. Local demos only |

## How it fits together

```text
Browser (React)  <-- Socket.IO, every 2 s --  Node.js (Express)  -- one batch request -->  Python (FastAPI + XGBoost)
                 -- REST with JWT ---------->  fleet, incidents, fixes                      scores + SHAP explanations
                                               PostgreSQL: user accounts
```

Every two seconds Node reads ten values per server and sends each server five times: as it is, and as it would be after each of four fixes. Python returns a probability and an explanation for every row. Node also projects each server's readings up to a minute ahead and has Python score 192 possible futures per server. It then opens or closes incidents, makes a decision for each server and pushes one message to every browser.

If Python stops, Node scores with a logistic regression trained on the same rows, and the status changes to "Backup model".

## Results

20,000 test rows, kept out of training and tuning. 15.6% are failures.

| Model | Log loss | ROC-AUC | PR-AUC | Accuracy at 50% |
|---|---|---|---|---|
| Always "no failure" | – | 0.500 | 0.156 | 84.4% |
| Logistic regression (backup) | 0.303 | 0.846 | 0.636 | 88.5% |
| Random forest | 0.286 | 0.861 | 0.675 | 89.2% |
| **XGBoost (in use)** | **0.282** | **0.862** | **0.681** | **89.4%** |

At the 15% alert line it catches 75% of failures, and 43% of alerts are real.

Forecast and decisions, on 72 simulated faults and 18 calm runs that were not used for tuning:

| | |
|---|---|
| Error in the risk 60 s ahead | 9.3 points, against 23.4 for assuming nothing changes |
| Same, on calm servers | 0.9 points, against 0.5: no better than assuming nothing changes |
| Outcomes inside the 80% range | 80% |
| Matching fix chosen first | 71 of 72, none on calm servers |

## Limits

- The training data and the six servers are simulated. The results show the method works, not how it would do in production.
- Rows have no time window, so the model gives a chance of failure, not a time. The countdown on the Live page is a separate straight-line trend.
- What each fix does to the readings is assumed. Only the resulting risk comes from the model.
- Fleet state and incidents are held in memory and reset when Node restarts.
- Vercel functions do not keep timers or WebSockets alive, so the backend runs on a normal server and only the website runs on Vercel.

## Where things are

```text
ml/features.py                    the ten readings, shared by training and serving
ml/generate_dataset.py            simulated data (100,000 rows, fixed seed)
ml/train_model.py                 split, compare, choose the alert line, export
ml/api.py                         scoring and SHAP explanations
backend/server.js                 routes and the two-second loop
backend/services/fleet.js         one pass: read, score, decide
backend/services/simulator.js     servers and faults
backend/services/incidents.js     when incidents open, escalate and close
backend/services/remediation.js   fixes and their assumed effects
backend/services/mlClient.js      calls Python, falls back when it is down
frontend/src/pages/               Live, Lab, Model, How it works, Login
frontend/src/components/          Seismogram, Contributions, Tour
scripts/agent.mjs                 reads this computer
```
