import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { percent } from '../lib/format.js';
import ChartTip from './ChartTip.jsx';

const SHOWN = 30;

export function fanPoints(server, tickMs) {
  const past = server.history.slice(-SHOWN - 1);
  const now = server.prediction.probability;
  const points = past.map((h, i) => ({ t: ((i - past.length + 1) * tickMs) / 1000, risk: h.risk }));
  if (!server.forecast || !points.length) return points;
  Object.assign(points.at(-1), { ahead: now, range: [now, now] });
  return [...points, ...server.forecast.map((f) => ({ t: f.seconds, ahead: f.risk, range: [f.low, f.high], chanceOver: f.chanceOver }))];
}

// The last minute as it was, and the next minute as the model expects it.
export default function FanChart({ server, engine, tickMs, height = 360 }) {
  const points = fanPoints(server, tickMs);
  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height={height}>
        <ComposedChart data={points} margin={{ top: 16, right: 24, bottom: 24, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="t" type="number" domain={[-60, 60]} ticks={[-60, -40, -20, 0, 20, 40, 60]} tickFormatter={(t) => (t === 0 ? 'now' : `${t > 0 ? '+' : '−'}${Math.abs(t)} s`)} tickLine={false} stroke="var(--ink-2)" />
          <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={(v) => percent(v)} tickLine={false} axisLine={false} stroke="var(--ink-2)" />
          <Tooltip content={<ChartTip
            title={(p) => (p.t > 0 ? `In ${p.t} seconds` : p.t === 0 ? 'Now' : `${-p.t} seconds ago`)}
            rows={(p) => (p.t > 0 ? [['expected risk', percent(p.ahead)], ['likely range', `${percent(p.range[0])} to ${percent(p.range[1])}`], ['chance of an alert', percent(p.chanceOver)]] : [['risk', percent(p.risk, 1)]])}
          />} />
          <Area dataKey="range" stroke="none" fill="var(--up)" fillOpacity={0.24} isAnimationActive={false} activeDot={false} />
          <ReferenceLine y={engine.threshold} stroke="var(--ink-2)" strokeDasharray="6 4" label={{ value: `Alert line ${percent(engine.threshold)}`, position: 'insideTopLeft', fill: 'var(--ink-2)' }} />
          <ReferenceLine x={0} stroke="var(--line)" />
          <Line dataKey="risk" stroke="var(--series)" strokeWidth={2.5} dot={false} isAnimationActive={false} />
          <Line dataKey="ahead" stroke="var(--up)" strokeWidth={2.5} strokeDasharray="7 5" dot={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
      <p className="legend">
        <span><i className="key-line" /> what happened</span>
        <span><i className="key-line ahead" /> forecast</span>
        <span><i className="swatch band" /> likely range</span>
      </p>
    </div>
  );
}

// The small version beside the hall. The numbers are written next to it.
export function MiniFan({ server, engine, tickMs }) {
  const points = fanPoints(server, tickMs);
  const x = (t) => 50 + (t / 60) * 50;
  const y = (r) => 58 - r * 56;
  const line = (key) => points.filter((p) => p[key] !== undefined).map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p[key]).toFixed(1)}`).join('');
  const fan = points.filter((p) => p.range);
  const band = fan.length ? `M${fan.map((p) => `${x(p.t)} ${y(p.range[1])}`).join('L')}L${[...fan].reverse().map((p) => `${x(p.t)} ${y(p.range[0])}`).join('L')}Z` : '';
  return (
    <svg className="mini-fan" viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true">
      <line x1="0" x2="100" y1={y(engine.threshold)} y2={y(engine.threshold)} />
      <path d={band} className="band" />
      <path d={line('risk')} className="past" />
      <path d={line('ahead')} className="ahead" />
    </svg>
  );
}
