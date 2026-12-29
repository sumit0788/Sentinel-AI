import { useEffect, useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ChartTip from '../components/ChartTip.jsx';
import Contributions from '../components/Contributions.jsx';
import Explain from '../components/Explain.jsx';
import Hall, { toRack } from '../components/Hall.jsx';
import RiskMap from '../components/RiskMap.jsx';
import { useTelemetry } from '../context/TelemetryContext.jsx';
import { api } from '../lib/api.js';
import { FEATURES, LEVEL_MARK, percent, reading } from '../lib/format.js';

const CALM = {
  cpu: 35, ram: 45, disk: 45, temperature: 54, latency: 85, throughput: 230,
  error_rate: 0.1, response_time: 165, active_processes: 130, uptime_hours: 900
};
const PRESETS = [
  { label: 'Calm server', values: CALM },
  { label: 'Busy but fine', values: { ...CALM, cpu: 65, throughput: 380 } },
  { label: 'Busy and hot', values: { ...CALM, cpu: 65, throughput: 380, temperature: 84 } },
  { label: 'Disk nearly full', values: { ...CALM, disk: 96 } }
];

const VIEW = { pos: [0.85, 1.6, 5.2], look: [0, 1.45, 1.5] };

export default function Lab() {
  const { selected } = useTelemetry();
  const [metrics, setMetrics] = useState(CALM);
  const [feature, setFeature] = useState('cpu');
  const [result, setResult] = useState(null);
  const [sweep, setSweep] = useState([]);
  const [error, setError] = useState('');
  const spec = FEATURES.find((f) => f.id === feature);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const [prediction, curve] = await Promise.all([
          api('/predict', { method: 'POST', body: metrics }),
          api('/predict/sweep', { method: 'POST', body: { metrics, feature, min: spec.min, max: spec.max } })
        ]);
        if (!active) return;
        setResult(prediction);
        setSweep(curve.points);
        setError('');
      } catch (err) {
        if (active) setError(err.message);
      }
    }, 90);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [metrics, feature, spec]);

  const racks = useMemo(() => (result ? [toRack({ id: 'yours', name: 'Your server', metrics, prediction: result })] : []), [metrics, result]);

  const change = (id, value) => {
    setFeature(id);
    setMetrics((m) => ({ ...m, [id]: value }));
  };
  const load = (values) =>
    setMetrics(Object.fromEntries(FEATURES.map((f) => [f.id, Math.min(f.max, Math.max(f.min, values[f.id]))])));

  return (
    <>
      <header className="page-head">
        <h1>Build a server and see what the model thinks.</h1>
        <p>Move a slider. The real model scores the new readings and explains itself.</p>
      </header>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="lab">
        <div className="lab-rack dark">
          {result && <Hall racks={racks} selectedId="yours" view={VIEW} />}
        </div>
        <section data-tour="lab">
          <div className="break-buttons">
            {PRESETS.map((p) => (
              <button key={p.label} type="button" className="button" onClick={() => load(p.values)}>{p.label}</button>
            ))}
            <button type="button" className="button" onClick={() => load(selected.metrics)}>Copy {selected.name}</button>
          </div>
          <div className="sliders">
            {FEATURES.map((f) => (
              <label key={f.id} className={f.id === feature ? 'current' : ''}>
                <span>{f.label}</span>
                <input type="range" min={f.min} max={f.max} step={f.step} value={metrics[f.id]} onFocus={() => setFeature(f.id)} onChange={(e) => change(f.id, Number(e.target.value))} />
                <output>{reading(metrics[f.id], f.unit)}</output>
              </label>
            ))}
          </div>
        </section>
        {result && (
          <section aria-live="polite">
            <p className="lab-score">
              <strong>{percent(result.probability, 1)}</strong>
              <span className={`level ${result.riskLevel.toLowerCase()}`}>
                <i aria-hidden="true">{LEVEL_MARK[result.riskLevel]}</i> {result.riskLevel}
              </span>
            </p>
            <Contributions prediction={result} />
          </section>
        )}
      </div>
      {result && sweep.length > 0 && (
        <section>
          <h2>How risk changes with {spec.label === 'CPU' ? 'CPU' : spec.label.toLowerCase()} alone</h2>
          <div className="chart">
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={sweep} margin={{ top: 16, right: 24, bottom: 20, left: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--line)" />
                <XAxis dataKey="value" type="number" domain={[spec.min, spec.max]} tickLine={false} stroke="var(--ink-2)" label={{ value: `${spec.label}${spec.unit ? ` (${spec.unit})` : ''}`, position: 'insideBottom', offset: -12, fill: 'var(--ink-2)' }} />
                <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={(v) => percent(v)} tickLine={false} axisLine={false} stroke="var(--ink-2)" />
                <Tooltip content={<ChartTip title={(p) => `${spec.label} ${reading(Number(p.value.toFixed(1)), spec.unit)}`} rows={(p) => [['Failure risk', percent(p.risk, 1)]]} />} />
                <ReferenceLine y={result.engine.threshold} stroke="var(--ink-2)" strokeDasharray="6 4" label={{ value: `Alert line ${percent(result.engine.threshold)}`, position: 'insideTopLeft', fill: 'var(--ink-2)' }} />
                <Line dataKey="risk" type="stepAfter" stroke="var(--series)" strokeWidth={2} dot={false} isAnimationActive={false} />
                <ReferenceDot x={metrics[feature]} y={result.probability} r={6} fill="var(--series)" stroke="var(--ground)" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <Explain question="Why does the line move in steps, and never the wrong way?">
            XGBoost is built from decision trees, and every split is a yes or no question, so risk moves in small steps. The model is also
            trained with monotonic constraints: more CPU, memory, disk, heat, errors or delay can never lower the risk, and more uptime can never raise it.
            Without that rule, noise in the training data can teach a model that a hotter server is safer.
          </Explain>
        </section>
      )}
      {result && <RiskMap metrics={metrics} engine={result.engine} />}
    </>
  );
}
