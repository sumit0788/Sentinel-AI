import { useEffect, useState } from 'react';
import Explain from '../components/Explain.jsx';
import { useTelemetry } from '../context/TelemetryContext.jsx';
import { api } from '../lib/api.js';
import { clock, FEATURES, money, percent, reading } from '../lib/format.js';

const label = (id) => FEATURES.find((f) => f.id === id).label;
const unit = (id) => FEATURES.find((f) => f.id === id).unit;
const MARK = { act: '■', call: '■', watch: '▲', wait: '●', done: '✓', note: '●' };
const TONE = { act: 'critical', call: 'critical', watch: 'warning', wait: 'healthy', done: 'healthy', note: 'healthy' };

function headline(servers) {
  const urgent = servers.filter((s) => ['act', 'call'].includes(s.decision.kind)).sort((a, b) => b.decision.waitCost - a.decision.waitCost);
  if (!urgent.length) {
    const watching = servers.filter((s) => s.decision.kind === 'watch');
    return watching.length ? `Nothing to do yet. Watching ${watching[0].name}.` : 'Nothing needs doing.';
  }
  const [first] = urgent;
  const more = urgent.length > 1 ? ` ${urgent.length - 1} more waiting.` : '';
  return `${first.name}: ${first.decision.title.toLowerCase()}.${more}`;
}

function CostInput({ name, value, onSave }) {
  const [text, setText] = useState(String(value));
  useEffect(() => { setText(String(value)); }, [value]);
  const save = () => {
    const next = Number(text);
    if (text.trim() === '' || !Number.isFinite(next) || next < 0) setText(String(value));
    else if (next !== value) onSave(next);
  };
  return (
    <label className="cost">
      <span>{name}</span>
      <span className="cost-field">₹<input type="number" min={0} max={100000000} step={1000} value={text} onChange={(e) => setText(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></span>
    </label>
  );
}

function Trail({ server, engine, desk }) {
  const d = server.decision;
  const { cause, ranking } = d.diagnosis;
  const choices = [{ id: 'wait', label: 'Do nothing', fixCost: 0, lossAfter: d.waitCost, total: d.waitCost, riskAfter: d.riskIfWait }, ...d.options];
  const top = Math.max(1, ...choices.map((c) => c.total));
  const treats = cause && ['act', 'call'].includes(d.kind) ? cause.fix : null;
  return (
    <ol className="trail">
      <li>
        <h3>Is there a problem?</h3>
        <p>
          Risk is <strong>{percent(d.riskNow)}</strong> now and <strong>{percent(d.riskLater)}</strong> in a minute. The alert line is {percent(engine.threshold)}, and {percent(d.chanceOver)} of
          the forecast futures end above it. It acts when risk is over the line or at least 60% of futures are.
        </p>
      </li>
      <li>
        <h3>What is the cause?</h3>
        <p>Of the spare room each resource usually has, this much is gone:</p>
        <ul className="rooms">
          {ranking.map((r) => (
            <li key={r.feature} className={r.feature === cause?.feature ? 'cause' : ''}>
              <span>{label(r.feature)}</span>
              <i aria-hidden="true"><b style={{ width: `${Math.min(100, Math.max(0, r.used * 100))}%` }} /></i>
              <span>{percent(Math.max(0, r.used))}<small> usual {reading(Math.round(r.usual), unit(r.feature))}, now {reading(r.now, unit(r.feature))}</small></span>
            </li>
          ))}
        </ul>
        <p className="note">{cause ? `${label(cause.feature)} stands out, so the fix must treat it.` : 'Nothing has used more than a tenth, so no cause stands out.'}</p>
      </li>
      <li>
        <h3>What would each choice cost?</h3>
        <ul className="choices">
          {choices.map((c) => (
            <li key={c.id} className={c.id === d.action ? 'picked' : ''}>
              <span>{c.label}{c.id === d.action && <em> chosen</em>}{c.id === treats && c.id !== d.action && <em> treats the cause</em>}</span>
              <i aria-hidden="true"><b className="price" style={{ width: `${(c.fixCost / top) * 100}%` }} /><b className="loss" style={{ width: `${(c.lossAfter / top) * 100}%` }} /></i>
              <strong>{money(c.total)}</strong>
              <small>{c.fixCost ? `${money(c.fixCost)} for the fix + ` : ''}{percent(c.riskAfter)} risk × {money(d.outage)} outage</small>
            </li>
          ))}
        </ul>
        <p className="legend"><span><i className="swatch price" /> price of the fix</span><span><i className="swatch loss" /> expected outage cost</span></p>
      </li>
      <li>
        <h3>So what should happen?</h3>
        <p><strong className="verdict">{d.title}</strong></p>
        <p>{d.reason}{d.saves > 0 ? ` Expected saving: ${money(d.saves)}.` : ''}</p>
        {d.kind === 'act' && <p className="note">{d.hold || (desk.autopilot ? 'The autopilot may do this alone.' : 'The autopilot could do this alone, but it is off.')}</p>}
      </li>
    </ol>
  );
}

export default function Decisions() {
  const { data, servers, selected, select, setAutopilot, setCosts, applyAction } = useTelemetry();
  const { desk, engine } = data;
  const [tested, setTested] = useState(null);
  useEffect(() => { api('/model').then((m) => setTested(m.forecast)).catch(() => {}); }, []);
  const queue = [...servers].sort((a, b) => b.decision.waitCost - a.decision.waitCost);

  return (
    <>
      <header className="page-head"><h1 aria-live="polite">{headline(servers)}</h1></header>

      <section className="first autopilot" data-tour="autopilot">
        <button type="button" role="switch" aria-checked={desk.autopilot} aria-label="Autopilot" className="switch" onClick={() => setAutopilot(!desk.autopilot)}><i /></button>
        <div>
          <h2>Autopilot is {desk.autopilot ? 'on' : 'off'}</h2>
          <p>
            {desk.autopilot
              ? 'It clears disks and adds capacity by itself. Restarts and cooling still wait for a person.'
              : 'Every decision below is advice until someone applies it.'}
          </p>
        </div>
      </section>
      <Explain question="What stops the autopilot doing damage?">
        It needs the same decision twice in a row. It waits after each fix to see the effect. After two failed tries it stops and calls a person.
        It never restarts a server or acts on a real machine without approval, and it stands down when only the backup model is running.
      </Explain>

      <section data-tour="queue">
        <h2>What needs attention first</h2>
        <div className="scroll">
          <table className="data queue">
            <thead><tr><th scope="col">Server</th><th scope="col">Risk now</th><th scope="col">In 60 s</th><th scope="col">Cost of waiting</th><th scope="col">Decision</th><th scope="col"><span className="sr-only">Apply</span></th></tr></thead>
            <tbody>
              {queue.map((s) => (
                <tr key={s.id} className={s.id === selected.id ? 'chosen' : ''}>
                  <th scope="row"><button type="button" onClick={() => select(s.id)}>{s.name}</button></th>
                  <td>{percent(s.decision.riskNow)}</td>
                  <td>{percent(s.decision.riskLater)}</td>
                  <td>{money(s.decision.waitCost)}</td>
                  <td className="left"><span className={TONE[s.decision.kind]}><i aria-hidden="true">{MARK[s.decision.kind]}</i></span> {s.decision.title}</td>
                  <td>{s.decision.kind === 'act' && s.source !== 'agent' && <button type="button" className="button primary" onClick={() => applyAction(s.id, s.decision.action)}>Apply</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note">Cost of waiting is the higher of the two risks times what an outage of that server costs. The most expensive one to ignore is on top.</p>
      </section>

      <div className="decide">
        <section data-tour="decision">
          <h2>How it decided for {selected.name}</h2>
          <Trail server={selected} engine={engine} desk={desk} />
          {tested && (
            <Explain question="How often is the first decision right?">
              In {tested.decisions.right} of {tested.decisions.acted} simulated faults it chose the matching fix first, usually {tested.decisions.medianSeconds} seconds after the fault began. It
              acted on {percent(tested.decisions.falseShare)} of calm checks. Each simulated fault has one clear cause. Real problems can have several at once, so expect less there.
            </Explain>
          )}
        </section>
        <section data-tour="costs">
          <h2>Your costs</h2>
          <p className="lead">These are assumptions. Change one and the decision follows at the next check.</p>
          <h3>If it goes down</h3>
          {Object.entries(desk.costs.outage).map(([name, value]) => (
            <CostInput key={name} name={name} value={value} onSave={(next) => setCosts({ outage: { [name]: next } })} />
          ))}
          <h3>To fix it</h3>
          {desk.actions.map((a) => (
            <CostInput key={a.id} name={a.label} value={desk.costs.fix[a.id]} onSave={(next) => setCosts({ fix: { [a.id]: next } })} />
          ))}
        </section>
      </div>

      <section data-tour="log">
        <h2>Every decision, and whether it worked</h2>
        {desk.log.length ? (
          <div className="scroll">
            <table className="data text log">
              <thead><tr><th scope="col">Time</th><th scope="col">Server</th><th scope="col">Decision</th><th scope="col">Why</th><th scope="col">Promised</th><th scope="col">Got</th></tr></thead>
              <tbody>
                {desk.log.slice(0, 20).map((e) => (
                  <tr key={e.id}>
                    <td>{clock(e.at)}</td>
                    <td>{e.serverName || '–'}</td>
                    <td><span className={TONE[e.kind]}><i aria-hidden="true">{MARK[e.kind]}</i></span> {e.title}{e.kind === 'done' || e.kind === 'note' ? `, by ${e.by}` : ''}</td>
                    <td>{e.reason}</td>
                    <td>{e.expected === null ? '' : percent(e.expected)}</td>
                    <td>{e.expected === null ? '' : e.actual === null ? 'checking' : percent(e.actual)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="lead">No decisions yet. Break a server on the Live page and come back.</p>}
        <p className="note">“Promised” is the risk the model expected after the fix. “Got” is the real score three checks later.</p>
      </section>
    </>
  );
}
