# Sentinel AI: interview guide

Learn sections 1 to 3 by heart. Read the rest until you can say it in your own words.

## 1. The 30-second version

> "Servers usually show signs before they fail. Sentinel AI reads ten of those signs every two seconds, estimates the chance of failure, and explains it. It forecasts the next minute, finds the cause, and picks the fix that costs less than waiting. It's React, Node and a Python service running XGBoost. The part I'm proudest of is that I found my first model was cheating through a data leak, fixed it, and measured what the leak had cost."

## 2. The demo (about 5 minutes)

**Open on the front page** (`http://localhost:5173`), before you sign in. Say "this is a recording of my model watching a real run" and scroll slowly: it fails, rewinds, breaks again, names the cause, fixes it. That takes under a minute and gets their attention. Then sign in and do it live.

Click **Present**. The right arrow key moves on, Escape closes it.

| Step | Say this |
|---|---|
| 1. Signs before failure | "This sentence is written from live model output. Right now the fleet is healthy." |
| 2. The hall | "Each rack is a server and its ten units are the ten inputs to the model. Bar length is the reading. Bar colour is how far that reading pushed the risk. The rack glows and the floor ripples with the final probability." |
| 3. Break one | Click **Fill the disk**. "The model isn't told what I did. It only sees the readings move." It crosses the line in roughly 10 seconds and turns critical at about 25. Explain debouncing (section 4) while you wait. |
| 4. Why | "Disk multiplied the odds of failing by about four. These are SHAP values, and they add up exactly to the score." |
| 5. Forecast | "It follows each reading, draws 32 possible futures and scores them with the same model. The dashed line is the middle one and the band is the likely range." |
| 6. Decision | "Four questions: is there a problem, what's the cause, what does each choice cost, so what should happen." Click **Apply**. |
| 7. Incident | "Opened, escalated, fixed, resolved, with times and who did it." |
| 8. Parameters | "Each chart moves one reading and holds the other nine still. The dot is now, the strip is normal for this server." |
| 9. The leak | Your best story. See section 3. |
| 10. Calibration | "When it says 32%, 30 in 100 really failed." Move the slider to another group. |
| 11. Alert line | Click **20 false alarms**, then **Use cheapest**. "If missing a failure costs more, we should alert earlier." |
| 12. Pipeline | "These timings are from the last two seconds." |
| 13. Failure handling | If you have time, stop the Python service. The status changes to "Backup model" and the page keeps working. |

**To impress them after the demo:** open **Decisions**, turn on **Autopilot**, then fill a disk on Live. It fixes the server by itself and the log compares the promised risk with the real one. Then set the price of "Restore cooling" to 900000 and break the cooling: the decision changes to "Call a person".

**If someone asks whether the data is real:** run `npm run agent`. Your laptop joins the fleet. Open something heavy and its CPU moves.

## 3. The leak story

This shows more judgement than any score, so tell it slowly.

1. **What I saw.** The most important feature was `health_score`, at 29% of the model's importance.
2. **Why it was wrong.** The simulator calculates `health_score` from the same hidden number that decides whether the server fails. The model was partly reading the answer.
3. **It got worse in production.** Live servers don't report that column, so the API filled it in with a different formula. Training and serving disagreed. That is called training/serving skew.
4. **What it cost.** On the same test rows, log loss went from 0.276 as tested to 0.325 as served. The average predicted risk was 9.7% when 15.6% really failed.
5. **The fix.** I removed the column. Log loss is 0.282 and ROC-AUC is 0.862, almost what the leaky model scored in testing, and now it holds in use. A test fails if the column ever comes back.

**The second trap.** The old model was 82.4% accurate, which sounds good. But 84.4% of servers don't fail, so always answering "no failure" beats it. That's why I don't lead with accuracy.

## 4. Questions you should expect

### The model

**Why XGBoost?** Ten columns of table data. Boosted trees are strong there, train in seconds and can be explained exactly. I compared three models and chose by validation log loss: 0.287, against 0.291 for random forest and 0.305 for logistic regression.

**The gap to random forest is small. Does it matter?** Not much on score. XGBoost also gave me monotonic constraints and built-in SHAP, and the saved file went from 15 MB to 0.4 MB.

**What is a monotonic constraint?** A rule that risk can never fall when CPU, memory, disk, heat, errors or delay rise. Without it, noise can teach the model that a hotter server is safer. The Lab chart shows it.

**What is SHAP?** It splits one prediction fairly between the inputs. It starts from the average and each reading pushes the score up or down. The pushes are in log-odds, so I show them as "odds ×4". It explains the model. It doesn't prove a physical cause.

**What is log loss?** A penalty for wrong probabilities that grows quickly when the model is confident and wrong. It rewards honest percentages, not only good ranking.

**What is ROC-AUC?** Pick one server that failed and one that didn't. It's the chance the model scores the failed one higher: 86%.

**How do you handle imbalance? 15.6% are failures.** With the threshold, not class weights. Weights inflate the probabilities, and people read those.

**Why alert at 15%?** I assume a missed failure costs five false alarms. For an honest model the best line is 1 ÷ (1 + 5) = 17%. The validation rows gave 15%. The test rows would have liked 21%, but only 2% cheaper, and moving it to match would be tuning on the test set.

**Only 43% of alerts are real. Isn't that bad?** It follows from that cost choice. Alerting at 15% catches 75% of failures. Fewer false alarms means more missed failures, and the slider on the Model page shows the trade.

**Why three splits?** Train fits the model. Validation picks the model, the number of trees and the alert line. Test only gives the final numbers.

**Do you scale the features?** Only for logistic regression. Trees split on order, so scaling changes nothing for them.

**Is it overfitting?** Trees are shallow (depth 4) and training stops when validation loss stops improving, at 230 trees. Validation and test loss are close, 0.287 and 0.282.

### The system

**Why Node and Python?** The model needs Python libraries. Node is good at holding many live connections. Apart, I can restart the model and the dashboard stays up. The cost is a network call, so I send everything in batches. The How it works page shows the live timing.

**Why WebSockets?** Every viewer needs the same update every two seconds. The server pushes once and nobody has to keep asking.

**What if Python goes down?** Node uses a logistic regression trained on the same data. I killed Python during a test and the backup took over in about a second. It's weaker, and it can name a different main cause, so the screen says "Backup model".

**How do you avoid alert noise?** Debounce: two checks in a row over the line before an incident opens. Hysteresis: it must fall below 80% of the line, three times, to close.

**How does the countdown work?** It reads the forecast and finds when the middle line meets the alert line. It only shows if at least 60% of the futures cross. In the test it warned about 8 seconds before every alert, with no false warnings.

**How does sign-in work?** Passwords are hashed with PBKDF2-SHA256, 120,000 rounds and a random salt. Then the server signs a JWT that lasts 7 days. Google and GitHub use OAuth 2.0 through Passport.

**How would you scale it to 10,000 servers?** A queue such as Kafka for incoming readings, several Python workers, a time-series database for history, and a Redis adapter so several Node servers can share viewers.

### The forecast and the decisions

**How does the forecast work?** Three steps. Follow each reading with a damped trend: a level, a slope, and a slope that fades because real climbs flatten out. Use the size of its usual surprises for the spread. Then draw 32 futures at six moments up to 60 seconds away and score them all with XGBoost. The middle score is the line and the middle 80% is the band.

**Is it any good?** On 72 simulated faults it was off by 9.3 points at 60 seconds. Assuming nothing changes was off by 23.4. On calm servers it's no better than that simple guess, and the site says so.

**Why not an LSTM?** Ten short, smooth series. A damped trend needs no training, starts working after a few readings and I can explain it in a sentence. I'd try something heavier only if it beat this on the same test.

**How does it choose a fix?** Cost of waiting = risk × cost of an outage. Cost of a fix = its price + the risk left × cost of an outage. It acts if the fix is cheaper and treats the cause.

**How does it find the cause?** CPU, memory, disk and temperature are resources that can run out. Latency and errors are symptoms. It blames the resource that has used the most of the room between its usual level and full. If disk is usually 66% and is now 83%, half its spare room is gone.

**What went wrong while building it?** The first version just took the lowest expected cost. I measured it: right in only 53 of 96 faults, because some fixes hide a symptom without treating the cause. With the cause check it was right in 71 of 72 on new runs. That's a good story about testing a decision, not only a model.

**Is the autopilot safe?** It needs the same decision twice, waits after each fix, stops after two failed tries, never restarts a server or touches a real machine alone, and stands down on the backup model.

**What does "unusual" mean?** Each server has its own memory of its usual level and wobble. Five wobbles away is unusual. The model can't know this, because it never sees which server a reading came from.

### The 3D hall

**Is the 3D just decoration?** No. Every glow is a number from the model: rack colour is the probability, unit colour is the SHAP value, bar length is the reading, ripple height is the probability again. The same numbers are in plain text beside it. The dim racks behind the front page and sign-in page are scenery, and so are the drifting sparks.

**How is it built?** Three.js, with small programs called shaders that run on the graphics chip. The floor is one flat grid. For each point the shader adds up a wave from every rack, and the wave's height depends on that rack's risk. The rack fronts are ordinary 2D canvas drawings used as textures.

**Is it slow?** It ran at 144 frames a second on my laptop's built-in graphics. It loads separately from the rest of the page, stops when it's off screen, and lowers its resolution if frames get slow. Without WebGL the page still works, just without the hall.

**Is the front page live?** No, it's a recording. `scripts/record-demo.mjs` ran the real pipeline and saved each check, and scrolling moves through them. So it works without a sign-in or the backend.

### The hard ones

**"Your data is fake."** "Yes, and the site says so. Real failure data is private and rare. I built the full method: a clean split, a leak check, calibration, cost-based alerts. With real data I'd retrain and keep the pipeline. I'd split by time instead of at random."

**"So your model just learned your own formula?"** "Mostly, yes. It learned it from noisy yes/no outcomes, not from the formula. It also scores above the simulator's hidden probability, 0.862 against 0.807, because 35% of simulated failures leave extra heat and errors behind. So part of what it does is detect a failure already starting. I say that on the Model page."

**"Does it really predict the future?"** "One minute ahead, in a limited way. The model scores a single moment, so I project the readings forward and score those. It sees where a problem that has started is heading. It can't foresee one that hasn't begun. With real history I'd label 'failed within the next hour' and train on that."

**"Are the fixes and costs real?"** "The rupee costs are my assumptions and you can change them on the page. What each fix does to the readings is my assumption, and it's written next to each one. The risk afterwards comes from the model. Real maintenance records would replace the assumptions."

**"What would you improve first?"** "Real data with timestamps. Then storing incident history in PostgreSQL, because it's in memory now. Then moving the login token out of localStorage, because a script injected into the page could read it there."

**"Did you use AI tools?"** Answer truthfully. Then show you understand it: open `backend/services/incidents.js` or `ml/train_model.py` and walk through it.

## 5. Code to be ready to open

| File | What to point at |
|---|---|
| `ml/features.py` | One list of features shared by training and serving, so they can't drift apart |
| `ml/api.py`, `predict_many` | Baseline plus SHAP values gives the exact score |
| `ml/train_model.py`, `leakage_study` | How the cost of the leak was measured |
| `backend/services/fleet.js`, `tick` | The whole pipeline in one function |
| `backend/services/forecast.js`, `project` | The damped trend and the widening range |
| `backend/services/decisions.js`, `diagnose` and `decide` | How the cause and the fix are chosen |
| `backend/services/incidents.js`, `observe` | Debounce and hysteresis |
| `frontend/src/lib/hall.js`, `FLOOR_VERT` | How risk becomes a ripple in the floor |

## 6. Numbers to remember

| | |
|---|---|
| Rows | 100,000: 60,000 train, 20,000 validation, 20,000 test |
| Failures | 15.6% |
| Test ROC-AUC, log loss | 0.862, 0.282 |
| Accuracy, against always guessing "no failure" | 89.4%, against 84.4% |
| Forecast error at 60 s | 9.3 points, against 23.4 if nothing changed |
| Right fix chosen first | 71 of 72 simulated faults |
| At the 15% alert line | Catches 75% of failures, 43% of alerts are real |

## 7. Before you present

- [ ] Run `npm run dev` ten minutes early and sign in.
- [ ] The status at the top says **Live**, not "Backup model".
- [ ] Click **Light** if the room is bright. The hall stays dark, so dim the lights if you can.
- [ ] Plug the laptop in. Battery saving can slow the 3D.
- [ ] Press **Stop all faults**, then rehearse the walkthrough once.
- [ ] Have `npm run agent` typed in a spare terminal.
- [ ] Google sign-in needs internet. Have an email account ready as well.

## 8. CV lines

- Built a server failure prediction platform (React, Node.js, FastAPI, XGBoost) that scores a simulated fleet every 2 seconds and explains each prediction with SHAP.
- Found and removed a target leak and training/serving skew. Reached 0.862 ROC-AUC on 20,000 held-out simulated rows with calibrated probabilities.
- Built a 60-second risk forecast (60% lower error than a no-change baseline on simulated faults) and a cost-based decision engine that chose the matching fix in 71 of 72.
- Designed cost-based alerting, incident tracking with debounce and hysteresis, and automatic failover to a backup model.
