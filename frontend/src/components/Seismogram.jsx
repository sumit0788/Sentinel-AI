import { useEffect, useId, useRef, useState } from 'react';
import { LEVEL_MARK, percent } from '../lib/format.js';

const ROW = 62;
const PEAK = 112; // height of a 100% risk, taller than a row so big quakes overlap the server above
const TOP = 64;
const POINTS = 60;

function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

// Each trace is one server. Height is the failure probability from the model.
export default function Seismogram({ servers, selectedId, onSelect, engine, tick, tickMs }) {
  const [ref, width] = useWidth();
  const uid = useId().replace(/:/g, '');
  const left = width < 640 ? 0 : 190;
  const right = width < 640 ? 64 : 112;
  const plot = Math.max(0, width - left - right);
  const step = plot / (POINTS - 1);
  const height = TOP + servers.length * ROW + 10;
  const line = engine.threshold;
  const critical = engine.criticalThreshold;

  return (
    <div className="seismo" ref={ref} style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} aria-hidden="true">
          <defs>
            <clipPath id={`${uid}clip`}>
              <rect x={left} y={0} width={plot} height={height} />
            </clipPath>
            {servers.map((server, i) => {
              const base = TOP + (i + 1) * ROW - 14;
              const stops = (
                <>
                  <stop offset={0} stopColor="var(--good)" />
                  <stop offset={line} stopColor="var(--good)" />
                  <stop offset={line} stopColor="var(--warn)" />
                  <stop offset={critical} stopColor="var(--warn)" />
                  <stop offset={critical} stopColor="var(--critical)" />
                </>
              );
              return (
                <linearGradient key={server.id} id={`${uid}${i}`} gradientUnits="userSpaceOnUse" x1={0} x2={0} y1={base} y2={base - PEAK}>
                  {stops}
                </linearGradient>
              );
            })}
          </defs>
          {servers.map((server, i) => {
            const base = TOP + (i + 1) * ROW - 14;
            const chosen = server.id === selectedId;
            const points = server.history.map((h, j) => [
              left + plot - (server.history.length - 1 - j) * step,
              base - h.risk * PEAK
            ]);
            const path = points.map(([x, y], j) => `${j ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
            const area = `${path}L${left + plot} ${base}L${points[0][0].toFixed(1)} ${base}Z`;
            const level = server.prediction.riskLevel.toLowerCase();
            return (
              <g key={server.id} className={chosen ? 'trace chosen' : 'trace'}>
                <line x1={left} x2={left + plot} y1={base} y2={base} className="trace-base" />
                <g clipPath={`url(#${uid}clip)`}>
                  <g key={tick} className="trace-slide" style={{ '--step': `${step}px`, animationDuration: `${tickMs}ms` }}>
                    <path d={area} className="trace-occlude" />
                    <path d={area} fill={`url(#${uid}${i})`} className="trace-fill" />
                    <path d={path} stroke={`url(#${uid}${i})`} className="trace-line" />
                  </g>
                </g>
                {chosen && (
                  <g>
                    <line x1={left} x2={left + plot} y1={base - line * PEAK} y2={base - line * PEAK} className="alert-line" />
                    {width >= 640 && <text x={left + 6} y={base - line * PEAK - 6} className="alert-line-label">
                      Alert line {percent(line)}
                    </text>}
                  </g>
                )}
                <circle
                  cx={left + plot}
                  cy={base - server.prediction.probability * PEAK}
                  r={chosen ? 6 : 4.5}
                  className={`trace-pen ${level}`}
                  style={{ transitionDuration: `${tickMs}ms` }}
                />
              </g>
            );
          })}
        </svg>
      )}
      {servers.map((server, i) => {
        const { probability, riskLevel } = server.prediction;
        return (
          <button
            key={server.id}
            type="button"
            className="seismo-row"
            aria-pressed={server.id === selectedId}
            aria-label={`${server.name}, ${riskLevel}, failure risk ${percent(probability)}`}
            style={{ top: TOP + i * ROW, height: ROW }}
            onClick={() => onSelect(server.id)}
          >
            <span className="seismo-name">
              {server.name}
              <small>{server.source === 'agent' ? 'Real readings' : server.fault ? `Fault: ${server.fault.label.toLowerCase()}` : server.role}</small>
            </span>
            <span className="seismo-value">
              {percent(probability)}
              <small className={`level ${riskLevel.toLowerCase()}`}>
                <i aria-hidden="true">{LEVEL_MARK[riskLevel]}</i> {riskLevel}
              </small>
            </span>
          </button>
        );
      })}
    </div>
  );
}
