import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import Hall from '../components/Hall.jsx';
import Hundred from '../components/Hundred.jsx';
import { useAuth } from '../hooks/useAuth.js';
import demo, { levelOf, racksAt } from '../lib/demo.js';
import { FEATURES, LEVEL_MARK, oddsEffect, percent, reading } from '../lib/format.js';

const LAST = demo.frames.length - 1;
const riskAt = (frame) => demo.frames[frame].servers[demo.broken].risk;
const NAME = demo.servers[demo.broken].name;
const worst = demo.frames[demo.fixAt].servers[demo.broken];
const causes = FEATURES.map((f, i) => ({ ...f, value: worst.values[i], push: worst.push[i] })).sort((a, b) => b.push - a.push).slice(0, 4);
const fixes = demo.frames[demo.fixAt].fixes;

// Scroll position (0 to 1) to a moment in the recording.
const TIMELINE = [[0, demo.fixAt], [0.08, demo.fixAt], [0.15, 0], [0.27, demo.faultAt - 1], [0.52, demo.fixAt], [0.84, demo.fixAt], [0.95, LAST], [1, LAST]];
// Scroll position to where the camera stands.
const CAMERA = [
  [0, [2.1, 0.75, 6.9], [0, 1.72, 1], 0.23],
  [0.08, [1.7, 0.9, 7.4], [0, 1.6, 1], 0.23],
  [0.17, [-1.2, 2.4, 10.6], [0.2, 1.15, 0], 0.2],
  [0.3, [-0.6, 2.2, 10], [0.5, 1.2, 0], 0.2],
  [0.48, [2.6, 1.5, 6.9], [0.9, 1.35, 0], 0.22],
  [0.57, [0.9, 1.5, 7.0], [0, 1.36, 1.5], 0.21],
  [0.82, [-0.9, 1.6, 7.0], [0, 1.36, 1.5], 0.21],
  [0.93, [-3.4, 3.4, 10], [0.4, 0.9, -0.4], 0.18],
  [1, [-4.6, 4.8, 11.5], [0.1, 0.4, -1], 0.16]
];
const CHAPTERS = [['open', 0, 0.07], ['calm', 0.12, 0.25], ['break', 0.28, 0.5], ['why', 0.53, 0.67], ['fix', 0.7, 0.83], ['settle', 0.87, 1.01]];

const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);
function between(stops, p) {
  const next = Math.max(1, stops.findIndex(([at]) => at >= p));
  const [from, to] = [stops[next - 1], stops[next]];
  const t = Math.min(1, Math.max(0, (p - from[0]) / (to[0] - from[0])));
  return from.slice(1).map((v, i) => mix(v, to[i + 1], t));
}

function Trace({ frame }) {
  const x = (i) => (i / LAST) * 1000;
  const y = (risk) => 98 - risk * 96;
  const path = demo.frames.slice(0, frame + 1).map((_, i) => `${i ? 'L' : 'M'}${x(i)} ${y(riskAt(i))}`).join('');
  return (
    <div className="story-trace" aria-hidden="true">
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
        <defs>
          <linearGradient id="trace" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={y(0)} y2={y(1)}>
            <stop offset={demo.threshold} stopColor="var(--series)" />
            <stop offset={demo.threshold} stopColor="var(--warn)" />
            <stop offset={demo.criticalThreshold} stopColor="var(--warn)" />
            <stop offset={demo.criticalThreshold} stopColor="var(--critical)" />
          </linearGradient>
        </defs>
        <path d={`${path}L${x(frame)} 100L0 100Z`} fill="url(#trace)" opacity="0.22" />
        <path d={path} stroke="url(#trace)" fill="none" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
        <line x1="0" x2="1000" y1={y(demo.threshold)} y2={y(demo.threshold)} vectorEffect="non-scaling-stroke" />
      </svg>
      <span style={{ top: `${y(demo.threshold)}%` }}>Alert line {percent(demo.threshold)}</span>
    </div>
  );
}

const Story = memo(function Story({ start }) {
  const ref = useRef(null);
  const [p, setP] = useState(0);
  useEffect(() => {
    const read = () => {
      const { top, height } = ref.current.getBoundingClientRect();
      const travelled = -top / Math.max(1, height - window.innerHeight);
      setP(Math.round(Math.min(1, Math.max(0, travelled)) * 1000) / 1000);
    };
    read();
    window.addEventListener('scroll', read, { passive: true });
    window.addEventListener('resize', read);
    return () => {
      window.removeEventListener('scroll', read);
      window.removeEventListener('resize', read);
    };
  }, []);

  const frame = Math.round(between(TIMELINE, p)[0]);
  const racks = useMemo(() => racksAt(frame), [frame]);
  const view = useMemo(() => {
    const [pos, look, shift] = between(CAMERA, p);
    const narrow = window.innerWidth < 900;
    return { pos, look, shiftX: narrow ? 0 : shift, shiftY: narrow ? -0.1 : 0 };
  }, [p]);
  const risk = riskAt(frame);
  const level = levelOf(risk);
  // The rack in trouble steps forward when the story is about it alone.
  const forward = p < 0.09 || (p >= 0.52 && p < 0.86);
  const seconds = Math.max(0, frame - demo.faultAt + 1) * (demo.tickMs / 1000);
  const chapter = (id) => {
    const [, from, to] = CHAPTERS.find(([name]) => name === id);
    const on = p >= from && p < to;
    return { className: `chapter chapter-${id}${on ? ' on' : ''}` };
  };

  return (
    <section className="story" ref={ref} aria-label="A recorded failure, played as you scroll">
      <div className="story-stage">
        <Hall racks={racks} selectedId={forward ? demo.servers[demo.broken].id : null} view={view} scenery />
        <div {...chapter('open')}>
          <h1>Feel the tremor before the outage.</h1>
          <p>Sentinel AI scores every server’s chance of failing, says why, and tests the fix before you make it.</p>
          <div className="chapter-actions">
            <Link to={start} className="button primary">Open the live hall</Link>
            <span>or scroll to see how this failed</span>
          </div>
        </div>
        <div {...chapter('calm')}>
          <h2>Rewind one minute. Nothing is wrong.</h2>
          <p>Each rack is a server. Its ten units are ten readings, such as CPU, disk and temperature. The model checks all of them every two seconds.</p>
        </div>
        <div {...chapter('break')}>
          <h2>Then a disk starts to fill.</h2>
          <p>Nobody tells the model. It only sees the readings drift. Colour works like a thermal camera: the hotter the rack, the likelier it is to fail.</p>
        </div>
        <div {...chapter('why')}>
          <h2>It names the cause.</h2>
          <p>Every reading gets its share of the score. {demo.topCause} did the most damage.</p>
          <ul className="chapter-list">
            {causes.map((c) => (
              <li key={c.id}><span>{c.label} {reading(c.value, c.unit)}</span><i style={{ width: `${(c.push / causes[0].push) * 100}%` }} /><b>{oddsEffect(c.push)}</b></li>
            ))}
          </ul>
        </div>
        <div {...chapter('fix')}>
          <h2>It tries every fix first.</h2>
          <p>The model scores the server again as if each fix had been made. Best one on top.</p>
          <ul className="chapter-list cool">
            {fixes.map((f) => (
              <li key={f.id}><span>{demo.actions[f.id]}</span><i style={{ width: `${(f.after / worst.risk) * 100}%` }} /><b>{percent(worst.risk)} to {percent(f.after)}</b></li>
            ))}
          </ul>
        </div>
        <div {...chapter('settle')}>
          <h2>And the floor goes still.</h2>
          <p>One fix, applied in time. Risk fell from {percent(worst.risk)} to {percent(riskAt(demo.fixAt + 1))} at the next check.</p>
        </div>
        <div className={`story-readout ${p > 0.12 ? 'on' : ''}`} style={{ '--risk': risk }}>
          <strong>{percent(risk)}</strong>
          <span>{NAME}</span>
          <span className={level.toLowerCase()}><i aria-hidden="true">{LEVEL_MARK[level]}</i> {level}{seconds > 0 && p < 0.84 ? `, ${seconds} seconds in` : ''}</span>
        </div>
        <Trace frame={frame} />
      </div>
    </section>
  );
});

export default function Landing() {
  const { user } = useAuth();
  const { search } = useLocation();
  const start = user ? '/dashboard' : '/login';
  const { model } = demo;
  // Google and GitHub sign-in come back here when something goes wrong.
  if (new URLSearchParams(search).has('error')) return <Navigate to={`/login${search}`} replace />;

  return (
    <div className="landing dark">
      <header className="landing-nav">
        <span className="brand">Sentinel</span>
        <Link to={start} className="button">{user ? 'Open the live hall' : 'Sign in'}</Link>
      </header>
      <main className="landing-main">
        <Story start={start} />

        <section className="proof">
          <div>
            <h2>A percentage you can bet on.</h2>
            <p>
              The model was tested on {model.test.toLocaleString('en-US')} server readings it had never seen. When it says 32%, close to 32 in 100 fail.
              That honesty is what makes an alert worth waking up for.
            </p>
          </div>
          <Hundred calibration={model.calibration} />
        </section>

        <section className="confession">
          <h2>The first version was cheating.</h2>
          <div className="confession-text">
            <p>One column in the training data was calculated from the answer. The test score looked fine. Live, the model warned of far less danger than there was.</p>
            <p>Finding that leak, removing it and measuring the damage is the most important work in this project.</p>
          </div>
          <dl>
            <div><dt>What the leaky model warned of, on average</dt><dd style={{ '--w': model.leakedMeanRisk / model.baseRate }}><b>{percent(model.leakedMeanRisk, 1)}</b></dd></div>
            <div className="truth"><dt>How many really failed</dt><dd style={{ '--w': 1 }}><b>{percent(model.baseRate, 1)}</b></dd></div>
          </dl>
        </section>

        <section className="route">
          <h2>From a reading to a decision, every two seconds.</h2>
          <ol>
            <li><h3>Collect</h3><p>Node.js reads ten values from every server.</p></li>
            <li><h3>Score</h3><p>Python and XGBoost turn them into a probability, with exact reasons.</p></li>
            <li><h3>Decide</h3><p>Node.js opens an incident, or stays quiet, and ranks four fixes.</p></li>
            <li><h3>Show</h3><p>Socket.IO pushes it to React, and the hall changes colour.</p></li>
          </ol>
        </section>

        <section className="finale">
          <h2>Your turn to break something.</h2>
          <Link to={start} className="button primary">Open the live hall</Link>
          <p>The servers and training data are simulated. The model, its scores and its explanations are real, and the failure above is a recording of them.</p>
        </section>
      </main>
    </div>
  );
}
