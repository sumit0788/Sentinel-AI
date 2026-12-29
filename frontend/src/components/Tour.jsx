import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTelemetry } from '../context/TelemetryContext.jsx';

const DEMO = { server: 'database-05', fault: 'disk_fill' };

// Captions are for the audience. What to say out loud is in INTERVIEW_GUIDE.md.
const STEPS = [
  { path: '/dashboard', target: 'headline', title: 'Servers show signs before they fail', text: 'Sentinel AI reads those signs, estimates the chance of failure, and says it in one sentence.' },
  { path: '/dashboard', target: 'hall', title: 'Every rack is a server', text: 'Its ten units are the ten readings the model sees. Colour works like a thermal camera: hot means likely to fail.' },
  { path: '/dashboard', target: 'hall', title: 'Let’s break one', text: 'This fills the disk on Database Pool 05. The model is not told. It takes about 25 seconds to turn critical, so watch the rack.', action: 'break' },
  { path: '/dashboard', target: 'why', title: 'It says why', text: 'Each bar is how much one reading pushed the score. These are the five biggest. All ten add up exactly to the prediction.' },
  { path: '/forecast', target: 'forecast', title: 'It looks a minute ahead', text: 'It follows each reading, draws possible futures and scores them with the same model. The band is the likely range.' },
  { path: '/decisions', target: 'decision', title: 'It decides, and shows its working', text: 'Is there a problem, what is the cause, what would each choice cost, and so what should happen.', action: 'fix' },
  { path: '/dashboard', target: 'incidents', title: 'Everything is on record', text: 'When it opened, how bad it got, who did what, and when it closed.' },
  { path: '/parameters', target: 'parameters', title: 'All ten readings, one by one', text: 'How each reading changes the risk, what is normal for this server, and the point where it would raise an alert.' },
  { path: '/model', target: 'leak', title: 'The first model was cheating', text: 'One column gave away the answer. Finding that, removing it and measuring the damage taught me the most.' },
  { path: '/model', target: 'calibration', title: 'The percentage can be trusted', text: 'When the model says 32%, about 32 in 100 should fail. In the test, 30 did. Move the slider to try other predictions.' },
  { path: '/model', target: 'threshold', title: 'When to raise the alarm', text: 'That depends on what a missed failure costs. Change the cost and the best alert line moves.' },
  { path: '/how', target: 'pipeline', title: 'How it runs', text: 'Node collects, Python scores, Node decides, React shows. These timings are live.' },
  { path: '/how', target: 'failures', title: 'It is built to keep working', text: 'If the Python service stops, a simpler backup model takes over and the dashboard says so.' }
];

export default function Tour({ onClose }) {
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState({});
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { servers, select, breakServer, applyAction } = useTelemetry();
  const step = STEPS[index];
  const server = servers.find((s) => s.id === DEMO.server);

  useEffect(() => { select(DEMO.server); }, [select]);

  useEffect(() => {
    if (pathname !== step.path) {
      navigate(step.path);
      return undefined;
    }
    let element;
    let tries = 0;
    const find = setInterval(() => {
      element = document.querySelector(`[data-tour="${step.target}"]`);
      if (element || ++tries > 40) clearInterval(find);
      if (!element) return;
      element.classList.add('tour-target');
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const top = element.closest('.cockpit') ? 0 : element.getBoundingClientRect().top + window.scrollY - 96;
      window.scrollTo({ top, behavior: calm ? 'auto' : 'smooth' });
    }, 50);
    return () => {
      clearInterval(find);
      element?.classList.remove('tour-target');
    };
  }, [step, pathname, navigate]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.target.matches('input, textarea')) return;
      if (event.key === 'ArrowRight' || event.key === 'PageDown') setIndex((i) => Math.min(STEPS.length - 1, i + 1));
      else if (event.key === 'ArrowLeft' || event.key === 'PageUp') setIndex((i) => Math.max(0, i - 1));
      else if (event.key === 'Escape') onClose();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const last = index === STEPS.length - 1;
  const run = async () => {
    const ok = step.action === 'break'
      ? await breakServer(DEMO.server, DEMO.fault)
      : await applyAction(DEMO.server, server.decision.action);
    if (ok) setDone((d) => ({ ...d, [step.action]: true }));
  };

  return (
    <aside className="tour" aria-label="Walkthrough">
      <div className="tour-text" aria-live="polite">
        <h2>{step.title}</h2>
        <p>{step.text}</p>
      </div>
      <div className="tour-controls">
        {step.action === 'break' && (
          <button type="button" className="button danger" disabled={Boolean(server?.fault)} onClick={run}>
            {server?.fault ? 'Disk is filling' : 'Fill the disk'}
          </button>
        )}
        {step.action === 'fix' && server && (
          <button type="button" className="button primary" disabled={!server.decision.action} onClick={run}>
            {server.decision.action ? `Apply: ${server.decision.title.toLowerCase()}` : done.fix ? 'Fixed' : 'Nothing to fix yet'}
          </button>
        )}
        <span>{index + 1} of {STEPS.length}</span>
        <button type="button" className="button" disabled={index === 0} onClick={() => setIndex(index - 1)}>Back</button>
        <button type="button" className="button primary" onClick={() => (last ? onClose() : setIndex(index + 1))}>{last ? 'Finish' : 'Next'}</button>
        <button type="button" className="button" onClick={onClose}>Close</button>
      </div>
    </aside>
  );
}
