import { useEffect, useMemo, useState } from 'react';
import Contributions from '../components/Contributions.jsx';
import Explain from '../components/Explain.jsx';
import Hall, { toRack } from '../components/Hall.jsx';
import Seismogram from '../components/Seismogram.jsx';
import Sparkline from '../components/Sparkline.jsx';
import { useTelemetry } from '../context/TelemetryContext.jsx';
import { MiniFan } from '../components/FanChart.jsx';
import { clock, FEATURES, LEVEL_MARK, money, oddsEffect, percent, reading } from '../lib/format.js';
import { downloadIncidentPdf } from '../lib/incidentPdf.js';

const mainCause = (server) => server.prediction.contributions.find((c) => c.logOdds > 0)?.label;

function headline(servers) {
  const byRisk = [...servers].sort((a, b) => b.prediction.probability - a.prediction.probability);
  const worst = byRisk[0];
  const others = servers.filter((s) => s.prediction.riskLevel !== 'Healthy').length - 1;
  const more = others > 0 ? ` ${others} more ${others === 1 ? 'server needs' : 'servers need'} attention.` : '';
  if (worst.prediction.riskLevel === 'Critical') return `${worst.name} is likely to fail. ${mainCause(worst)} is the main cause.${more}`;
  if (worst.prediction.riskLevel === 'Warning') return `${worst.name} is at risk. ${mainCause(worst)} is pushing it up.${more}`;
  const heading = byRisk.find((s) => s.crossesInSeconds);
  if (heading) return `${heading.name} is climbing. It crosses the alert line in about ${heading.crossesInSeconds} seconds.`;
  return `All ${servers.length} servers are healthy.`;
}

// The decision for the most expensive problem, in one line.
function advice(servers, desk) {
  const urgent = servers.filter((s) => ['act', 'call'].includes(s.decision.kind)).sort((a, b) => b.decision.waitCost - a.decision.waitCost)[0];
  if (!urgent) return desk.autopilot ? 'Autopilot is on. Nothing needs doing.' : 'Nothing needs doing.';
  const { kind, title, saves, hold, reason } = urgent.decision;
  if (kind === 'call') return `Call a person. ${reason}`;
  const next = desk.autopilot && !hold ? 'Autopilot is on it.' : hold || '';
  return `Best move: ${title.toLowerCase()}. Expected saving ${money(saves)}. ${next}`;
}

const WIDE = { pos: [0, 2.05, 8.7], look: [0, 1.24, 0], shiftX: -0.035, shiftY: 0.03 };
const SHORT = { pos: [0, 2.05, 9.1], look: [0, 1.24, 0], shiftX: -0.035, shiftY: -0.03 };
const NARROW = { pos: [0, 1.8, 7.4], look: [0, 1.36, 0.5] };

function useWide() {
  const query = '(min-width: 1101px)';
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setWide(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return wide;
}

// The short version of "why" and "what to do", beside the hall.
function Inspector({ server, engine, tickMs, onApply }) {
  const last = server.forecast?.at(-1);
  const pick = server.decision.action;
  const { probability, riskLevel, contributions } = server.prediction;
  const calm = riskLevel === 'Healthy';
  const causes = contributions.slice(0, 4);
  const scale = Math.max(1, ...causes.map((c) => Math.abs(c.logOdds)));
  return (
    <aside className="inspector">
      <div className="risk" style={{ '--risk': probability }}>
        <h2>Chance {server.name} fails</h2>
        <div className="risk-row">
          <strong>{percent(probability)}</strong>
          <MiniFan server={server} engine={engine} tickMs={tickMs} />
        </div>
        <p>
          <span className={riskLevel.toLowerCase()}><i aria-hidden="true">{LEVEL_MARK[riskLevel]}</i> {riskLevel}</span>
          {last && <span className="soon">in 60 s: {percent(last.risk)}</span>}
        </p>
      </div>
      <section data-tour="why">
        <h3>Why</h3>
        <ul className="causes">
          {causes.map((c) => (
            <li key={c.feature}>
              <span>{c.label}</span>
              <i aria-hidden="true"><b className={c.logOdds > 0 ? 'up' : 'down'} style={{ width: `${(Math.abs(c.logOdds) / scale) * 50}%` }} /></i>
              <small>{oddsEffect(c.logOdds)}</small>
            </li>
          ))}
        </ul>
      </section>
      <section data-tour="fixes">
        <h3>{calm && !pick ? 'Nothing needs fixing' : 'Risk after each fix'}</h3>
        <ol className="quick-fixes">
          {server.actions.map((action) => (
            <li key={action.id}>
              <span>{action.label}</span>
              <strong>{percent(action.riskAfter)}</strong>
              {server.source !== 'agent' && (
                <button type="button" className={`button ${action.id === pick ? 'primary' : ''}`} disabled={calm && action.id !== pick} aria-label={`Apply: ${action.label}`} onClick={() => onApply(action.id)}>Apply</button>
              )}
            </li>
          ))}
        </ol>
      </section>
      {server.source === 'agent' && <p className="note">This is a real machine, so fixes are advice only.</p>}
      <p className="sr-only">The alert line is {percent(engine.threshold)}.</p>
    </aside>
  );
}

function Fixes({ server, engine }) {
  const { probability } = server.prediction;
  return (
    <ol className="fixes">
      {server.actions.map((action) => {
        const low = Math.min(action.riskAfter, probability);
        const high = Math.max(action.riskAfter, probability);
        return (
          <li key={action.id}>
            <div>
              <strong>{action.label}</strong>
              <small>Assumes: {action.assumption}</small>
            </div>
            <div className="fix-scale" aria-hidden="true">
              <span className="fix-line" style={{ left: `${engine.threshold * 100}%` }} />
              <span className="fix-range" style={{ left: `${low * 100}%`, width: `${(high - low) * 100}%` }} />
              <span className="fix-now" style={{ left: `${probability * 100}%` }} />
              <span className="fix-after" style={{ left: `${action.riskAfter * 100}%` }} />
            </div>
            <span className="fix-numbers">{percent(probability)} to <strong>{percent(action.riskAfter)}</strong></span>
          </li>
        );
      })}
    </ol>
  );
}

function Incidents({ incidents, onAcknowledge }) {
  if (!incidents.length) return <p className="lead">No incidents yet. Cause a fault above and one will open here.</p>;
  return (
    <ul className="incidents">
      {incidents.slice(0, 8).map((incident, i) => (
        <li key={incident.id}>
          <details open={i === 0}>
            <summary>
              <span className={`level ${incident.status === 'resolved' ? 'healthy' : incident.severity.toLowerCase()}`}>
                <i aria-hidden="true">{LEVEL_MARK[incident.status === 'resolved' ? 'Healthy' : incident.severity]}</i>
              </span>
              <strong>{incident.serverName}</strong>
              <span>{incident.status === 'resolved' ? 'Resolved' : `${incident.severity}, ${incident.status}`}</span>
              <span className="incident-peak">peak risk {percent(incident.peakRisk)}</span>
            </summary>
            <ol className="events">
              {incident.events.map((event, j) => (
                <li key={`${event.at}${j}`}>
                  <time>{clock(event.at)}</time>
                  <span>{event.message}</span>
                  <span className="event-risk">{event.risk === null ? '' : percent(event.risk)}</span>
                </li>
              ))}
            </ol>
            {incident.status === 'open' && (
              <button type="button" className="button" onClick={() => onAcknowledge(incident.id)}>Acknowledge</button>
            )}
          </details>
        </li>
      ))}
    </ul>
  );
}

export default function Live() {
  const t = useTelemetry();
  const { data, servers, selected, faults } = t;
  const { engine, trace, tickMs, incidents } = data;
  const real = selected.source === 'agent';
  const anyFault = servers.some((s) => s.fault);
  const wide = useWide();
  const racks = useMemo(() => servers.map(toRack), [servers]);
  const levels = servers.map((s) => s.prediction.riskLevel);
  const mood = levels.includes('Critical') ? 'critical' : levels.includes('Warning') ? 'warning' : 'healthy';

  return (
    <>
      <div className={`cockpit dark mood-${mood}`} data-tour="hall">
        <Hall racks={racks} selectedId={selected.id} onSelect={t.select} view={!wide ? NARROW : window.innerHeight < 780 ? SHORT : WIDE} />
        <header className="cockpit-head" data-tour="headline">
          <h1 aria-live="polite">{headline(servers)}</h1>
          <p>{advice(servers, data.desk)}</p>
        </header>
        <ul className="fleet" aria-label="Servers">
          {servers.map((s) => (
            <li key={s.id}>
              <button type="button" aria-pressed={s.id === selected.id} onClick={() => t.select(s.id)}>
                <span>{s.name}<small>{s.source === 'agent' ? 'Real readings' : s.fault ? `Fault: ${s.fault.label.toLowerCase()}` : s.role}</small></span>
                <strong className={s.prediction.riskLevel.toLowerCase()}><i aria-hidden="true">{LEVEL_MARK[s.prediction.riskLevel]}</i> {percent(s.prediction.probability)}</strong>
              </button>
            </li>
          ))}
        </ul>
        <Inspector server={selected} engine={engine} tickMs={tickMs} onApply={(action) => t.applyAction(selected.id, action)} />
        <section className="break" data-tour="break">
          {real ? (
            <p>{selected.name} is a real machine. Pick a simulated server to break.</p>
          ) : (
            <>
              <p><strong>Break {selected.name}</strong> The model is not told.</p>
              <div className="break-buttons">
                {faults.map((fault) => (
                  <button
                    key={fault.id}
                    type="button"
                    className="button danger"
                    aria-pressed={selected.fault?.type === fault.id}
                    title={fault.description}
                    onClick={() => t.breakServer(selected.id, fault.id)}
                  >
                    {fault.label}
                  </button>
                ))}
                <button type="button" className="button" disabled={!anyFault} onClick={t.stopFaults}>Stop all faults</button>
              </div>
            </>
          )}
        </section>
      </div>

      <Explain question="How do I read the hall?">
        Each rack is a server and its ten units are the ten readings the model sees. A bar’s length is the reading. Its colour is how far that
        reading pushed the risk: blue lowers it, orange to white raises it. The rack’s own glow is the failure risk, and the floor ripples in
        proportion to it. {percent(engine.threshold)} is the alert line, {percent(engine.criticalThreshold)} is critical, and every server is scored every {tickMs / 1000} seconds.
      </Explain>

      <section className="seismo-section" data-tour="seismogram">
        <h2>The last {Math.round((60 * tickMs) / 60000)} minutes</h2>
        <Seismogram servers={servers} selectedId={selected.id} onSelect={t.select} engine={engine} tick={trace.tick} tickMs={tickMs} />
        <Explain question="How do I read this?">
          Each trace is one server. Its height is the failure probability the model gave, on the same scale for every server. The trace turns
          amber above the alert line and red above {percent(engine.criticalThreshold)}.
        </Explain>
      </section>

      <div className="columns">
        <section>
          <h2>Why {selected.name} scored {percent(selected.prediction.probability)}</h2>
          <Contributions prediction={selected.prediction} />
          <Explain>
            {engine.name === 'xgboost'
              ? 'These are SHAP values from the XGBoost model. SHAP shares the score out fairly between the readings, so the starting point plus every bar adds up exactly to the prediction.'
              : 'The Python service is offline, so this is the backup logistic regression. Each effect is the model weight times how far the reading is from average.'}{' '}
            They explain the model, which is not the same as proving a physical cause.
          </Explain>
        </section>
        <section>
          <h2>What each fix assumes</h2>
          <Fixes server={selected} engine={engine} />
          <Explain>
            For each fix we change the readings by the stated assumption, then ask the same model for a new score. The ranking comes from
            the model. The assumptions are written by hand and would need real maintenance data to replace. The tall mark is the alert line.
          </Explain>
        </section>
      </div>

      <section>
        <h2>Readings from {selected.name}</h2>
        <ul className="readings">
          {FEATURES.map((f) => {
            const values = selected.history.map((h) => h[f.id]);
            const fixedScale = f.unit === '%' && f.id !== 'error_rate';
            const low = Math.min(...values);
            const high = Math.max(...values);
            return (
              <li key={f.id}>
                <span>{f.label}{selected.estimated?.includes(f.id) ? ' (estimated)' : ''}</span>
                <strong>{reading(selected.metrics[f.id], f.unit)}</strong>
                <Sparkline values={values} min={fixedScale ? 0 : Math.min(low, f.min)} max={fixedScale ? 100 : Math.max(high, f.max)} />
                <small>{low === high ? 'steady' : `${reading(low, '')} to ${reading(high, '')}`}</small>
              </li>
            );
          })}
        </ul>
      </section>

      <section data-tour="incidents">
        <div className="section-head">
          <h2>Incidents</h2>
          <button type="button" className="button" onClick={() => downloadIncidentPdf({ server: selected, incidents, engine })}>
            Download report for {selected.name}
          </button>
        </div>
        <Incidents incidents={incidents} onAcknowledge={t.acknowledge} />
        <Explain question="When does an incident open and close?">
          It opens after two checks in a row over the alert line, so one noisy reading does not wake anyone. It closes after three checks in a
          row below 80% of the line. The gap stops an incident flapping open and shut when risk hovers around the line.
        </Explain>
      </section>
    </>
  );
}
