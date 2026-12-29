import { useEffect, useRef, useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ChartTip from '../components/ChartTip.jsx';
import Explain from '../components/Explain.jsx';
import ServerPicker from '../components/ServerPicker.jsx';
import { useTelemetry } from '../context/TelemetryContext.jsx';
import { api } from '../lib/api.js';
import { FEATURES, oddsEffect, percent, reading } from '../lib/format.js';
import { PARAMETERS, turningPoint } from '../lib/parameters.js';

const RULE = { up: 'More of it can never lower the risk.', down: 'More of it can never raise the risk.', free: 'None. The model may learn either direction.' };
const ruleFor = (id) => (id === 'uptime_hours' ? RULE.down : ['throughput', 'active_processes'].includes(id) ? RULE.free : RULE.up);

function verdict(curve, now, line, f) {
  if (!curve) return '';
  const { over, value } = turningPoint(curve, now, line);
  if (value === null) return over ? 'Fixing this alone is not enough' : 'Cannot cause an alert alone';
  return over ? `Safe again at ${reading(Math.round(value * 100) / 100, f.unit)}` : `Alert at ${reading(Math.round(value * 100) / 100, f.unit)}`;
}

function Small({ f, curve, server, line }) {
  const x = (v) => ((Math.min(f.max, Math.max(f.min, v)) - f.min) / (f.max - f.min)) * 100;
  const y = (r) => 48 - r * 46;
  const normal = server.normal[f.id];
  const now = server.metrics[f.id];
  const here = curve?.reduce((a, b) => (Math.abs(b.value - now) < Math.abs(a.value - now) ? b : a));
  return (
    <span className="small-plot" aria-hidden="true">
      <svg viewBox="0 0 100 50" preserveAspectRatio="none">
        <rect x={x(normal.low)} width={Math.max(0.6, x(normal.high) - x(normal.low))} y="0" height="50" />
        <line x1="0" x2="100" y1={y(line)} y2={y(line)} />
        {curve && <path d={curve.map((p, i) => `${i ? 'L' : 'M'}${x(p.value).toFixed(1)} ${y(p.risk).toFixed(1)}`).join('')} />}
      </svg>
      {here && <i style={{ left: `${x(now)}%`, top: `${(y(here.risk) / 50) * 100}%` }} />}
    </span>
  );
}

export default function Parameters() {
  const { data, selected } = useTelemetry();
  const { engine, trace } = data;
  const [id, setId] = useState('disk');
  const [curves, setCurves] = useState(null);
  const [importance, setImportance] = useState(null);
  const [error, setError] = useState('');
  const latest = useRef(selected);
  latest.current = selected;
  const pulse = Math.floor(trace.tick / 3); // the curves are redrawn every third check

  useEffect(() => { api('/model').then((m) => setImportance(m.importance)).catch((err) => setError(err.message)); }, []);
  useEffect(() => {
    let active = true;
    const server = latest.current;
    api('/predict/curves', { method: 'POST', body: { metrics: server.metrics, ranges: FEATURES.map((f) => ({ feature: f.id, min: f.min, max: f.max })) } })
      .then((d) => { if (active) { setCurves(d.curves); setError(''); } })
      .catch((err) => active && setError(err.message));
    return () => { active = false; };
  }, [selected.id, pulse]);

  const f = FEATURES.find((x) => x.id === id);
  const text = PARAMETERS[id];
  const curve = curves?.[id];
  const now = selected.metrics[id];
  const normal = selected.normal[id];
  const push = selected.prediction.contributions.find((c) => c.feature === id).logOdds;
  const rank = importance ? importance.findIndex((x) => x.feature === id) + 1 : 0;
  const unusual = FEATURES.filter((x) => selected.normal[x.id].unusual);

  return (
    <>
      <header className="page-head">
        <h1 aria-live="polite">{unusual.length ? `${unusual.length} of 10 readings ${unusual.length === 1 ? 'is' : 'are'} unusual for ${selected.name}.` : `All ten readings are normal for ${selected.name}.`}</h1>
        <p>Each chart shows how the risk changes if only that reading moves. The dot is where it is now, and the shaded strip is what is normal for this server.</p>
      </header>
      <ServerPicker />
      {error && <p className="error" role="alert">{error}</p>}
      <section className="first" data-tour="parameters">
        <ul className="params">
          {FEATURES.map((x) => (
            <li key={x.id}>
              <button type="button" aria-pressed={x.id === id} onClick={() => setId(x.id)}>
                <span className="param-name">{x.label}{selected.normal[x.id].unusual && <em><i aria-hidden="true">▲</i> unusual</em>}</span>
                <strong>{reading(selected.metrics[x.id], x.unit)}</strong>
                <Small f={x} curve={curves?.[x.id]} server={selected} line={engine.threshold} />
                <small>{verdict(curves?.[x.id], selected.metrics[x.id], engine.threshold, x)}</small>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="param-detail" data-tour="parameter">
        <div>
          <h2>{f.label}</h2>
          <p className="lead">{text.means} {text.harm}</p>
          <p className="lead"><strong>Look first at:</strong> {text.check}</p>
          <dl className="param-facts">
            <div><dt>Now</dt><dd>{reading(now, f.unit)}</dd></div>
            <div><dt>Normal for {selected.name}</dt><dd>{reading(normal.low, '')} to {reading(normal.high, f.unit)}</dd></div>
            <div><dt>Expected in 60 seconds</dt><dd>{reading(selected.ahead[id].value, f.unit)}</dd></div>
            <div><dt>Turning point</dt><dd>{verdict(curve, now, engine.threshold, f)}</dd></div>
            <div><dt>Effect on the score now</dt><dd>{oddsEffect(push)}</dd></div>
            {rank > 0 && <div><dt>Importance to the model</dt><dd>{rank} of 10</dd></div>}
            <div><dt>Rule given to the model</dt><dd>{ruleFor(id)}</dd></div>
          </dl>
        </div>
        <div className="chart">
          <h3>Failure risk of {selected.name} as {f.label === 'CPU' ? 'CPU' : f.label.toLowerCase()} changes</h3>
          {curve && (
            <ResponsiveContainer width="100%" height={380}>
              <LineChart data={curve} margin={{ top: 20, right: 24, bottom: 20, left: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--line)" />
                <XAxis dataKey="value" type="number" domain={[f.min, f.max]} tickLine={false} stroke="var(--ink-2)" label={{ value: `${f.label}${f.unit ? ` (${f.unit})` : ''}`, position: 'insideBottom', offset: -12, fill: 'var(--ink-2)' }} />
                <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={(v) => percent(v)} tickLine={false} axisLine={false} stroke="var(--ink-2)" />
                <Tooltip content={<ChartTip title={(p) => `${f.label} ${reading(p.value, f.unit)}`} rows={(p) => [['failure risk', percent(p.risk, 1)]]} />} />
                <ReferenceArea x1={Math.max(f.min, normal.low)} x2={Math.min(f.max, normal.high)} fill="var(--series)" fillOpacity={0.2} label={{ value: 'normal', position: 'insideTop', fill: 'var(--ink-2)' }} />
                <ReferenceLine y={engine.threshold} stroke="var(--ink-2)" strokeDasharray="6 4" label={{ value: `Alert line ${percent(engine.threshold)}`, position: 'insideTopLeft', fill: 'var(--ink-2)' }} />
                <Line dataKey="risk" type="stepAfter" stroke="var(--series)" strokeWidth={2.5} dot={false} isAnimationActive={false} />
                <ReferenceDot x={Math.min(f.max, Math.max(f.min, now))} y={selected.prediction.probability} r={7} fill="var(--up)" stroke="var(--ground)" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          )}
          <Explain question="How is “normal” worked out?">
            Each server has its own memory of its usual level and wobble, learned while it is calm. A reading five wobbles away is unusual. This is
            separate from the model, which never sees which server a reading came from. 65% disk is ordinary for a database and strange for a cache.
          </Explain>
        </div>
      </section>
    </>
  );
}
