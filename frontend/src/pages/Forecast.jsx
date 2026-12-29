import { useEffect, useState } from 'react';
import Explain from '../components/Explain.jsx';
import FanChart from '../components/FanChart.jsx';
import ServerPicker from '../components/ServerPicker.jsx';
import { useTelemetry } from '../context/TelemetryContext.jsx';
import { api } from '../lib/api.js';
import { FEATURES, percent, reading } from '../lib/format.js';

function headline(servers) {
  const over = servers.filter((s) => s.prediction.riskLevel !== 'Healthy');
  const next = servers.filter((s) => s.crossesInSeconds).sort((a, b) => a.crossesInSeconds - b.crossesInSeconds)[0];
  if (next) return `${next.name} will need help in about ${next.crossesInSeconds} seconds.`;
  if (over.length) {
    const worst = over.reduce((a, b) => (b.prediction.probability > a.prediction.probability ? b : a));
    const last = worst.forecast?.at(-1);
    if (!last) return `${worst.name} is already over the line.`;
    return `${worst.name} is at ${percent(worst.prediction.probability)}. In a minute, expect ${percent(last.risk)}.`;
  }
  return 'No trouble expected in the next minute.';
}

const points = (x) => (x === null ? '–' : `${(x * 100).toFixed(1)} points`);

export default function Forecast() {
  const { data, servers, selected } = useTelemetry();
  const [tested, setTested] = useState(null);
  useEffect(() => { api('/model').then((m) => setTested(m.forecast)).catch(() => {}); }, []);
  const { engine, tickMs, track } = data;
  const last = selected.forecast?.at(-1);

  return (
    <>
      <header className="page-head"><h1 aria-live="polite">{headline(servers)}</h1></header>
      <ServerPicker />
      <section className="first forecast" data-tour="forecast">
        <FanChart server={selected} engine={engine} tickMs={tickMs} />
        {last ? (
          <dl className="facts">
            <div><dt>In 60 seconds</dt><dd>{percent(last.risk)}</dd></div>
            <div><dt>Likely range</dt><dd>{percent(last.low)} to {percent(last.high)}</dd></div>
            <div><dt>Chance of an alert by then</dt><dd>{percent(last.chanceOver)}</dd></div>
          </dl>
        ) : <p className="lead">No forecast this second. The model service is changing over.</p>}
      </section>
      <Explain question="How does it see ahead?">
        First it follows each of the ten readings: where it is, how fast it is moving, and how that movement is fading. Then it draws 32 possible
        futures at six moments up to a minute away, using how much each reading usually surprises it. The same XGBoost model scores all of
        them. The dashed line is the middle score and the band holds the middle 80%. That is {data.trace.futures?.toLocaleString('en-US')} extra scores every {tickMs / 1000} seconds.
      </Explain>

      <div className="columns">
        <section>
          <h2>Where {selected.name}’s readings are heading</h2>
          <table className="data">
            <thead><tr><th scope="col">Reading</th><th scope="col">Now</th><th scope="col">In 60 s</th><th scope="col">Likely range</th></tr></thead>
            <tbody>
              {FEATURES.map((f) => {
                const to = selected.ahead[f.id];
                return (
                  <tr key={f.id}><th scope="row">{f.label}</th><td>{reading(selected.metrics[f.id], f.unit)}</td><td>{reading(to.value, f.unit)}</td><td>{reading(to.low, '')} to {reading(to.high, '')}</td></tr>
                );
              })}
            </tbody>
          </table>
        </section>
        <section data-tour="track">
          <h2>It marks its own work</h2>
          <p className="lead">When the time comes, each forecast is compared with what happened. Beating “nothing will change” is the least it should do.</p>
          <table className="data">
            <thead><tr><th scope="col">Since the server started</th><th scope="col">Checked</th><th scope="col">Its error</th><th scope="col">If nothing changed</th><th scope="col">Inside range</th></tr></thead>
            <tbody>
              {track.map((t) => (
                <tr key={t.seconds}><th scope="row">{t.seconds} s ahead</th><td>{t.count.toLocaleString('en-US')}</td><td>{points(t.error)}</td><td>{points(t.still)}</td><td>{t.inside === null ? '–' : percent(t.inside)}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="note">On calm servers both errors are tiny. The gap opens when something breaks. Forecasts made before a fix are not counted, because the fix changed the future.</p>
        </section>
      </div>

      {tested && (
        <section data-tour="tested">
          <h2>Tested on {tested.faults} simulated faults</h2>
          <div className="columns tight">
            <table className="bars pairs">
              <caption>Average error in the risk, in percentage points</caption>
              <tbody>
                {tested.horizons.map((h) => (
                  <tr key={h.seconds}>
                    <th scope="row">{h.seconds} s ahead</th>
                    <td>
                      <span className="forecast-bar" style={{ width: `${(h.error / tested.horizons.at(-1).still) * 80}%` }} /><b>{(h.error * 100).toFixed(1)}</b>
                      <span className="still-bar" style={{ width: `${(h.still / tested.horizons.at(-1).still) * 80}%` }} /><b>{(h.still * 100).toFixed(1)}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td colSpan={2}><p className="legend"><span><i className="swatch up-swatch" /> forecast</span><span><i className="swatch still-swatch" /> assuming nothing changes</span></p></td></tr></tfoot>
            </table>
            <div>
              <ul className="plain">
                <li>Warned before the alert line in {tested.earlyWarning.warned} of {tested.earlyWarning.crossed} faults, usually about {tested.earlyWarning.medianSeconds} seconds early. These simulated faults go from calm to alert in under 20 seconds, so there is not much more to gain.</li>
                <li>{tested.earlyWarning.falseShare ? `False warnings on ${percent(tested.earlyWarning.falseShare, 2)} of calm checks.` : 'No false warnings on calm servers.'}</li>
                <li>The range is meant to hold 80% of outcomes. It held {percent(tested.horizons.reduce((sum, h) => sum + h.inside, 0) / tested.horizons.length)}.</li>
                <li>On calm servers it does not beat assuming no change: {(tested.calm.error * 100).toFixed(1)} points of error against {(tested.calm.still * 100).toFixed(1)} a minute ahead. It earns its place when something breaks.</li>
              </ul>
              <Explain question="What can it not do?">
                It cannot foresee a fault that has not begun. It sees the first signs and works out where they lead. The faults here are simulated
                and drift smoothly, which suits this method. Real incidents can be sudden, so expect worse numbers there. Settings were chosen on
                separate runs from the ones measured.
              </Explain>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
