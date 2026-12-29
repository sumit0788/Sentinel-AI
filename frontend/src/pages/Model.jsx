import { useEffect, useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ChartTip from '../components/ChartTip.jsx';
import Explain from '../components/Explain.jsx';
import Hundred from '../components/Hundred.jsx';
import { api } from '../lib/api.js';
import { percent } from '../lib/format.js';

const count = (n) => n.toLocaleString('en-US');
const RATIOS = [1, 5, 10, 20];
const axis = { tickLine: false, stroke: 'var(--ink-2)' };

function Threshold({ metrics }) {
  const [ratio, setRatio] = useState(metrics.missCost);
  const [threshold, setThreshold] = useState(metrics.threshold);
  const rows = useMemo(() => metrics.thresholds.map((r) => ({ ...r, cost: r.fn * ratio + r.fp })), [metrics, ratio]);
  const best = rows.reduce((a, b) => (b.cost < a.cost ? b : a));
  const row = rows.find((r) => r.threshold === threshold) || best;
  const failures = row.tp + row.fn;
  const flagged = row.tp + row.fp;

  return (
    <>
      <div className="threshold-controls">
        <fieldset>
          <legend>A missed failure costs as much as</legend>
          <div className="segmented">
            {RATIOS.map((r) => (
              <button key={r} type="button" aria-pressed={r === ratio} onClick={() => setRatio(r)}>
                {r} false {r === 1 ? 'alarm' : 'alarms'}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          <span>Alert when risk reaches <strong>{percent(row.threshold)}</strong></span>
          <input type="range" min={rows[0].threshold} max={rows.at(-1).threshold} step={0.01} value={threshold} onChange={(e) => setThreshold(Number(Number(e.target.value).toFixed(2)))} />
        </label>
        <button type="button" className="button" onClick={() => setThreshold(best.threshold)}>Use cheapest ({percent(best.threshold)})</button>
      </div>
      <div className="columns">
        <div>
          <table className="matrix">
            <caption>{count(metrics.data.test)} test rows the model never saw</caption>
            <thead>
              <tr><td /><th scope="col">Alert raised</th><th scope="col">No alert</th></tr>
            </thead>
            <tbody>
              <tr><th scope="row">Really failed</th><td className="right">{count(row.tp)}<small>caught</small></td><td className="wrong">{count(row.fn)}<small>missed</small></td></tr>
              <tr><th scope="row">Stayed up</th><td className="wrong">{count(row.fp)}<small>false alarm</small></td><td className="right">{count(row.tn)}<small>correctly quiet</small></td></tr>
            </tbody>
          </table>
          <p className="lead">
            Catches {percent(row.tp / failures)} of failures (recall). {percent(flagged ? row.tp / flagged : 0)} of alerts are real (precision).
          </p>
        </div>
        <div className="chart">
          <h3>Total cost at each alert line</h3>
          <ResponsiveContainer width="100%" height={250}>
            <LineChart data={rows} margin={{ top: 20, right: 16, bottom: 20, left: 8 }}>
              <CartesianGrid vertical={false} stroke="var(--line)" />
              <XAxis {...axis} dataKey="threshold" type="number" domain={[0, 0.9]} ticks={[0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9]} tickFormatter={(v) => percent(v)} label={{ value: 'Alert line', position: 'insideBottom', offset: -12, fill: 'var(--ink-2)' }} />
              <YAxis {...axis} axisLine={false} domain={[0, 'auto']} tickFormatter={count} width={60} />
              <Tooltip content={<ChartTip title={(p) => `Alert at ${percent(p.threshold)}`} rows={(p) => [['total cost', count(p.cost)], ['missed', count(p.fn)], ['false alarms', count(p.fp)]]} />} />
              <ReferenceLine x={row.threshold} stroke="var(--ink-2)" strokeDasharray="6 4" label={{ value: percent(row.threshold), position: 'top', fill: 'var(--ink)' }} />
              <Line dataKey="cost" stroke="var(--series)" strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </>
  );
}

export default function Model() {
  const [m, setMetrics] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/model').then(setMetrics).catch((err) => setError(err.message));
  }, []);
  if (error) return <p className="error" role="alert">{error}</p>;
  if (!m) return <p className="lead">Loading model results…</p>;

  const served = m.comparison.find((c) => c.name === m.served);
  const top = m.importance[0].value;
  const cost = (r) => r.fn * m.missCost + r.fp;
  const cheapest = m.thresholds.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  const chosen = m.thresholds.find((r) => r.threshold === m.threshold);

  return (
    <>
      <header className="page-head">
        <h1>A percentage you can bet on.</h1>
        <p>
          {m.served}, {m.trees} trees, trained on {count(m.data.train)} simulated server readings. Every number here comes from {count(m.data.test)} rows
          that were kept out of training and tuning.
        </p>
      </header>
      <section className="first" data-tour="calibration">
        <Hundred calibration={m.calibration} />
      </section>

      <section className="columns">
        <div className="chart">
          <h2>Predicted risk against what happened</h2>
          <ResponsiveContainer width="100%" height={320}>
            <LineChart data={m.calibration} margin={{ top: 16, right: 16, bottom: 24, left: 0 }}>
              <CartesianGrid stroke="var(--line)" />
              <XAxis {...axis} dataKey="predicted" type="number" domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={(v) => percent(v)} label={{ value: 'Risk the model predicted', position: 'insideBottom', offset: -14, fill: 'var(--ink-2)' }} />
              <YAxis {...axis} axisLine={false} domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={(v) => percent(v)} />
              <Tooltip content={<ChartTip title={(p) => `${count(p.count)} servers`} rows={(p) => [['predicted', percent(p.predicted, 1)], ['really failed', percent(p.actual, 1)]]} />} />
              <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} stroke="var(--ink-2)" strokeDasharray="6 4" />
              <Line dataKey="actual" stroke="var(--series)" strokeWidth={2} isAnimationActive={false} dot={{ r: 5, fill: 'var(--series)', stroke: 'var(--ground)', strokeWidth: 2 }} />
            </LineChart>
          </ResponsiveContainer>
          <p className="note">Dashed line: perfect predictions. Each dot is a tenth of the test rows.</p>
        </div>
        <div>
          <h2>Why this matters more than accuracy</h2>
          <p className="lead">
            Only {percent(m.data.baseRate, 1)} of rows are failures. A program that always says “no failure” is right {percent(m.majorityAccuracy, 1)} of the
            time and catches nothing, so accuracy alone proves little.
          </p>
          <p className="lead">
            People act on the percentage, so it has to be honest. That is why the model is chosen by log loss, which punishes confident wrong
            answers, and trained without class weights, which would inflate every score.
          </p>
        </div>
      </section>

      <section data-tour="leak">
        <h2>The mistake in the first version</h2>
        <p className="lead">
          The first model relied most on a column called <code>health_score</code>. The simulator computes that column from the same hidden value that decides
          whether a server fails, so the model was reading the answer. A live server does not report it either, so the API filled it in with a different formula.
        </p>
        <table className="data">
          <thead><tr><th scope="col">Same test rows</th><th scope="col">Ranking (ROC-AUC)</th><th scope="col">Error (log loss, lower is better)</th></tr></thead>
          <tbody>
            <tr><th scope="row">With the leaked column, as tested</th><td>{m.leakage.offlineAuc.toFixed(3)}</td><td>{m.leakage.offlineLogLoss.toFixed(3)}</td></tr>
            <tr><th scope="row">With the leaked column, as really served</th><td>{m.leakage.servedAuc.toFixed(3)}</td><td>{m.leakage.servedLogLoss.toFixed(3)}</td></tr>
            <tr className="chosen"><th scope="row">Without it (this model)</th><td>{served.rocAuc.toFixed(3)}</td><td>{served.logLoss.toFixed(3)}</td></tr>
          </tbody>
        </table>
        <p className="lead">
          Served that way, the average predicted risk was {percent(m.leakage.servedMeanRisk, 1)} when {percent(m.data.baseRate, 1)} really failed. The test score looked fine and the
          live system was quietly under-reporting risk.
        </p>
      </section>

      <section data-tour="threshold">
        <h2>Where to draw the alert line</h2>
        <p className="lead">The model gives a probability. When to wake someone up is a business decision, so set the cost and see what changes.</p>
        <Threshold metrics={m} />
        <Explain>
          The dashboard uses {percent(m.threshold)}, chosen on the validation rows assuming a miss costs {m.missCost} times a false alarm. For a calibrated model
          theory gives almost the same answer: 1 ÷ (1 + {m.missCost}) = {percent(1 / (1 + m.missCost))}. On these test rows {percent(cheapest.threshold)} would have been
          cheapest, but only by {percent(1 - cost(cheapest) / cost(chosen), 1)}: the curve is almost flat there. Moving the line to match the test rows would be tuning on the test set, so it stays put.
        </Explain>
      </section>

      <section>
        <h2>Models compared</h2>
        <div className="scroll">
          <table className="data">
            <thead>
              <tr><th scope="col">Model</th><th scope="col">Log loss</th><th scope="col">ROC-AUC</th><th scope="col">PR-AUC</th><th scope="col">Accuracy at 50%</th><th scope="col">Failures caught</th><th scope="col">Alerts that are real</th></tr>
            </thead>
            <tbody>
              <tr><th scope="row">Always “no failure”</th><td>–</td><td>0.500</td><td>{m.data.baseRate.toFixed(3)}</td><td>{percent(m.majorityAccuracy, 1)}</td><td>0%</td><td>–</td></tr>
              {m.comparison.map((c) => (
                <tr key={c.name} className={c.name === m.served ? 'chosen' : ''}>
                  <th scope="row">{c.name}{c.name === 'Logistic regression' ? ' (backup)' : c.name === m.served ? ' (in use)' : ''}</th>
                  <td>{c.logLoss.toFixed(3)}</td><td>{c.rocAuc.toFixed(3)}</td><td>{c.prAuc.toFixed(3)}</td><td>{percent(c.accuracyAtHalf, 1)}</td><td>{percent(c.recall, 1)}</td><td>{percent(c.precision, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note">Failures caught and real alerts are measured at each model’s own alert line.</p>
      </section>

      <section className="columns">
        <div>
          <h2>What the model pays attention to</h2>
          <table className="bars">
            <tbody>
              {m.importance.map((row) => (
                <tr key={row.feature}>
                  <th scope="row">{row.label}</th>
                  <td><span style={{ width: `${(row.value / top) * 100}%` }} /></td>
                  <td>{row.value.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="note">Average size of each reading’s SHAP value, in log-odds, over the test rows.</p>
        </div>
        <div className="chart">
          <h2>Failures caught against false alarms</h2>
          <ResponsiveContainer width="100%" height={320}>
            <LineChart data={m.roc} margin={{ top: 16, right: 16, bottom: 24, left: 0 }}>
              <CartesianGrid stroke="var(--line)" />
              <XAxis {...axis} dataKey="x" type="number" domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={(v) => percent(v)} label={{ value: 'Healthy servers wrongly flagged', position: 'insideBottom', offset: -14, fill: 'var(--ink-2)' }} />
              <YAxis {...axis} axisLine={false} domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={(v) => percent(v)} />
              <Tooltip content={<ChartTip title={() => 'ROC curve'} rows={(p) => [['failures caught', percent(p.y, 1)], ['wrongly flagged', percent(p.x, 1)]]} />} />
              <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} stroke="var(--ink-2)" strokeDasharray="6 4" />
              <Line dataKey="y" stroke="var(--series)" strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
          <p className="note">Dashed line: random guessing. Area under the curve: {served.rocAuc.toFixed(3)}.</p>
        </div>
      </section>

      <section data-tour="limits">
        <h2>What these results do not prove</h2>
        <ul className="plain">
          <li>The data is simulated. The scores show the method works. They do not show how it would do on real servers.</li>
          <li>
            Some failures in the simulator leave extra heat and errors behind, and the model uses them.
            {m.simulatorReferenceAuc && ` That is how it beats the simulator’s own hidden probability (${served.rocAuc.toFixed(3)} against ${m.simulatorReferenceAuc.toFixed(3)}).`} So
            part of what it does is detect a failure under way, not predict one.
          </li>
          <li>Each row is a single moment with no time window, so the model cannot say when a failure will happen. The Forecast page gets around this by projecting the readings a minute ahead and scoring those.</li>
        </ul>
      </section>
    </>
  );
}
