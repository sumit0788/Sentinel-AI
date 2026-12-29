import { useTelemetry } from '../context/TelemetryContext.jsx';
import { clock, FEATURES, money, oddsEffect, percent, reading } from '../lib/format.js';

const DECISIONS = [
  ['Why three services instead of one?', 'The model needs Python libraries. Live connections to many browsers suit Node. Keeping them apart means the model can be retrained and restarted while the dashboard stays up. The cost is one extra network call, which is why every server is scored in a single batch request.'],
  ['Why WebSockets instead of asking every few seconds?', 'New scores exist every two seconds and every viewer needs the same ones. The server pushes one message instead of answering the same question from every browser.'],
  ['Why XGBoost and not deep learning?', 'There are ten columns of table data. Boosted trees usually do as well or better there, train in seconds on a laptop, and give exact explanations. Logistic regression came close, which is worth knowing: it is now the backup.'],
  ['Why is the alert line so low?', 'Because missing a failure is assumed to cost five times as much as a false alarm. At 50% the model would be right more often but would miss more failures.'],
  ['Why not simply pick the fix with the lowest expected cost?', 'The first decision rule did, and in tests it chose the wrong fix in 43 of 96 simulated faults. Early on, a fix that hides slow responses can look better than one that treats the cause. Now it first finds which resource has used up most of its spare room, and the fix has to treat that.'],
  ['Why a damped trend for the forecast and not a neural network?', 'There are ten short, smooth series and a new value every two seconds. A damped trend learns from the first few readings, needs no training and can be explained in a sentence. It is measured against assuming nothing changes, on the Forecast page.'],
  ['Why ten readings and not eleven?', 'The eleventh, health_score, leaked the answer. The Model page shows what it did to the results.'],
  ['How would this scale to 10,000 servers?', 'Collection would move behind a queue such as Kafka, scoring would run on several stateless Python workers, and history would go to a time-series database. Socket.IO would need a Redis adapter so that several Node servers can share viewers. The model is not the bottleneck: it scores rows in batches.']
];

const FAILURES = [
  ['The Python service stops', 'Node switches to a logistic regression it can run itself. The status at the top changes to “Backup model”. It switches back when Python returns.'],
  ['The database stops', 'New accounts are kept in memory so the demo keeps running. They are lost on restart, and existing accounts cannot sign in until the database is back and Node restarts.'],
  ['The browser loses its connection', 'Socket.IO reconnects on its own. The status shows “Reconnecting” until it does.'],
  ['A scoring pass runs long', 'The next one is skipped, so passes never pile up.'],
  ['A real machine stops reporting', 'It leaves the fleet after 20 seconds, so an old score is never shown as current.']
];

export default function How() {
  const { data, selected } = useTelemetry();
  const { trace, engine, receivedAt } = data;
  const python = engine.name === 'xgboost';
  const delay = receivedAt - new Date(trace.at).getTime();
  const { probability, riskLevel, contributions } = selected.prediction;
  const stages = [
    { name: 'Collect', where: 'Node.js', time: trace.collectMs, text: `Read ten values from each of ${trace.servers} servers.`, detail: FEATURES.map((f) => [f.label, reading(selected.metrics[f.id], f.unit)]) },
    {
      name: 'Score', where: python ? 'Python, FastAPI, XGBoost' : 'Node.js, backup model', time: trace.predictMs,
      text: `Send ${trace.rows} rows in one request: each server as it is, plus as it would be after each of four fixes. Then score ${(trace.futures || 0).toLocaleString('en-US')} possible futures for the forecast.`,
      detail: [['Failure risk', percent(probability, 1)], ['Level', riskLevel], ['Biggest factor', `${contributions[0].label}, ${oddsEffect(contributions[0].logOdds)}`]]
    },
    {
      name: 'Decide', where: 'Node.js', time: trace.decideMs, text: 'Find the cause, compare the cost of waiting with the cost of each fix, and open or close incidents.',
      detail: [['Alert line', percent(engine.threshold)], ['Cost of waiting', money(selected.decision.waitCost)], ['Decision', selected.decision.title]]
    },
    {
      name: 'Show', where: 'Socket.IO, React', time: delay >= 0 && delay < 5000 ? delay : null, text: 'Push one message to every open dashboard and redraw.',
      detail: [['Incidents on record', data.incidents.length], ['Checked at', clock(trace.at)]]
    }
  ];

  return (
    <>
      <header className="page-head">
        <h1>From a reading to a decision, every {data.tickMs / 1000} seconds.</h1>
        <p>This is check number {trace.tick.toLocaleString('en-US')}, happening now. The values shown are for {selected.name}.</p>
      </header>

      <ol className="pipeline" data-tour="pipeline">
        {stages.map((s, i) => (
          <li key={s.name}>
            <i key={trace.tick} className="pipeline-pulse" style={{ animationDelay: `${i * 0.35}s` }} aria-hidden="true" />
            <h2>{s.name}</h2>
            <p className="pipeline-where">{s.where}</p>
            <p className="pipeline-time">{s.time === null ? '–' : `${s.time} ms`}</p>
            <p>{s.text}</p>
            <dl>{s.detail.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          </li>
        ))}
      </ol>

      <section data-tour="failures">
        <h2>What happens when a part fails</h2>
        <table className="data text">
          <tbody>{FAILURES.map(([a, b]) => <tr key={a}><th scope="row">{a}</th><td>{b}</td></tr>)}</tbody>
        </table>
      </section>

      <section data-tour="decisions">
        <h2>Decisions, and why</h2>
        <div className="decisions">
          {DECISIONS.map(([q, a]) => (
            <details key={q}><summary>{q}</summary><p>{a}</p></details>
          ))}
        </div>
      </section>

      <section>
        <h2>What is real and what is not</h2>
        <ul className="plain">
          <li><strong>Real:</strong> the trained model, every score and explanation, incidents, sign-in, and the timings above.</li>
          <li><strong>Simulated:</strong> the six servers, their faults, and the data the model learned from.</li>
          <li><strong>Assumed:</strong> what each fix does to the readings, the rupee costs on the Decisions page, and that a missed failure costs five false alarms.</li>
          <li><strong>Want real readings?</strong> Run <code>npm run agent</code> and this computer joins the fleet. Its alert line of {percent(engine.threshold)} was learned from simulated servers, so treat its score as a demonstration.</li>
        </ul>
      </section>
    </>
  );
}
