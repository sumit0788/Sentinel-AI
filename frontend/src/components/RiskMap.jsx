import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { FEATURES, percent, reading } from '../lib/format.js';
import Explain from './Explain.jsx';

const STOPS = [[0, [36, 28, 92]], [0.15, [88, 38, 150]], [0.35, [168, 33, 143]], [0.55, [240, 84, 52]], [0.8, [255, 173, 51]], [1, [255, 245, 204]]];
function heat(risk) {
  const next = Math.max(1, STOPS.findIndex(([at]) => at >= risk));
  const [[a, from], [b, to]] = [STOPS[next - 1], STOPS[next]];
  const t = (risk - a) / (b - a);
  return `rgb(${from.map((v, i) => Math.round(v + (to[i] - v) * t)).join()})`;
}
const spec = (id) => FEATURES.find((f) => f.id === id);

// Risk for every mix of two readings, with the other eight held still.
export default function RiskMap({ metrics, engine }) {
  const [pair, setPair] = useState({ x: 'cpu', y: 'temperature' });
  const [map, setMap] = useState(null);
  const [error, setError] = useState('');
  const [over, setOver] = useState(null);
  const [x, y] = [spec(pair.x), spec(pair.y)];

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      const range = ({ id, min, max }) => ({ feature: id, min, max });
      api('/predict/map', { method: 'POST', body: { metrics, x: range(x), y: range(y) } })
        .then((data) => { if (active) { setMap(data); setError(''); } })
        .catch((err) => active && setError(err.message));
    }, 120);
    return () => { active = false; clearTimeout(timer); };
  }, [metrics, x, y]);

  const choose = (axis) => (event) => setPair((p) => {
    const other = axis === 'x' ? 'y' : 'x';
    return p[other] === event.target.value ? { [axis]: p[other], [other]: p[axis] } : { ...p, [axis]: event.target.value };
  });
  const n = map?.xs.length;
  const edges = [];
  map?.rows.forEach((row, j) => row.forEach((risk, i) => {
    const alert = risk >= engine.threshold;
    if (i + 1 < n && (row[i + 1] >= engine.threshold) !== alert) edges.push(`M${i + 1} ${n - j}v-1`);
    if (j + 1 < n && (map.rows[j + 1][i] >= engine.threshold) !== alert) edges.push(`M${i} ${n - j - 1}h1`);
  }));
  const place = (f) => ((metrics[f.id] - f.min) / (f.max - f.min)) * (n - 1) + 0.5;
  const at = over && map ? { risk: map.rows[over.j][over.i], x: map.xs[over.i], y: map.ys[over.j] } : null;
  const show = (value, f) => reading(Number(value.toFixed(f.step < 1 ? 2 : 0)), f.unit);
  const select = (axis) => (
    <select value={pair[axis]} onChange={choose(axis)}>
      {FEATURES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
    </select>
  );

  return (
    <section data-tour="map">
      <h2>How two readings combine</h2>
      <p className="lead">Every square is a server the model scored. The white line is where alerts begin, and the ring is your server.</p>
      <div className="map-controls">
        <label>Across {select('x')}</label>
        <label>Up {select('y')}</label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {map && map.xs[0] === x.min && (
        <div className="map">
          <div className="map-plot">
            <span className="map-top">{reading(y.max, y.unit)}</span>
            <span className="map-bottom">{reading(y.min, y.unit)}</span>
            <svg
              viewBox={`0 0 ${n} ${n}`} preserveAspectRatio="none" role="img" aria-label={`Failure risk for each mix of ${x.label} and ${y.label}`}
              onPointerLeave={() => setOver(null)}
              onPointerMove={(e) => {
                const box = e.currentTarget.getBoundingClientRect();
                const cell = (v) => Math.min(n - 1, Math.max(0, Math.floor(v * n)));
                setOver({ i: cell((e.clientX - box.left) / box.width), j: n - 1 - cell((e.clientY - box.top) / box.height) });
              }}
            >
              {map.rows.map((row, j) => row.map((risk, i) => <rect key={`${i}-${j}`} x={i} y={n - 1 - j} width="1.03" height="1.03" fill={heat(risk)} />))}
              <path d={edges.join('')} className="map-edge" vectorEffect="non-scaling-stroke" />
            </svg>
            <i className="map-you" style={{ left: `${(place(x) / n) * 100}%`, top: `${100 - (place(y) / n) * 100}%` }} aria-hidden="true" />
            <div className="map-x"><span>{reading(x.min, x.unit)}</span><span>{reading(x.max, x.unit)}</span></div>
          </div>
          <div className="map-side">
            {at ? (
              <p><strong>{percent(at.risk)}</strong> {x.label} {show(at.x, x)}<br />{y.label} {show(at.y, y)}</p>
            ) : <p><strong>{percent(map.rows.flat().filter((r) => r >= engine.threshold).length / n ** 2)}</strong> of this map is above the alert line. Point at a square to read it.</p>}
            <div className="map-scale" aria-hidden="true"><i style={{ background: `linear-gradient(90deg, ${STOPS.map(([at_, c]) => `rgb(${c}) ${at_ * 100}%`).join()})` }} /><span>0%</span><span>risk</span><span>100%</span></div>
            <Explain question="Why look at pairs?">
              A model that only added readings up would give the same step everywhere. Trees can learn that heat matters more when the
              processor is also busy, and this map shows it. {n * n} squares are scored in one request.
            </Explain>
          </div>
        </div>
      )}
    </section>
  );
}
