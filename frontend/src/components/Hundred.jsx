import { useState } from 'react';

// One hundred servers the model gave the same risk, and how many of them really failed.
export default function Hundred({ calibration }) {
  const [index, setIndex] = useState(8);
  const { predicted, actual } = calibration[index];
  const said = Math.round(predicted * 100);
  const failed = Math.round(actual * 100);
  return (
    <div className="hundred">
      <div className="hundred-dots" role="img" aria-label={`Of 100 servers given ${said}% risk, ${failed} failed`}>
        {Array.from({ length: 100 }, (_, i) => <span key={i} className={i < failed ? 'failed' : ''} style={{ transitionDelay: `${i * 3}ms` }} />)}
      </div>
      <div className="hundred-text">
        <p>The model says <strong>{said}%</strong></p>
        <p><strong className="failed">{failed}</strong> in 100 really failed</p>
        <label>
          <span>Try other predictions</span>
          <input type="range" min={0} max={calibration.length - 1} value={index} aria-valuetext={`${said}%`} onChange={(e) => setIndex(Number(e.target.value))} />
        </label>
      </div>
    </div>
  );
}
