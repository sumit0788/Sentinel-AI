import { useTelemetry } from '../context/TelemetryContext.jsx';
import { LEVEL_MARK, percent } from '../lib/format.js';

export default function ServerPicker() {
  const { servers, selected, select } = useTelemetry();
  return (
    <ul className="picker" aria-label="Servers">
      {servers.map((s) => (
        <li key={s.id}>
          <button type="button" aria-pressed={s.id === selected.id} onClick={() => select(s.id)}>
            <span>{s.name}</span>
            <strong className={s.prediction.riskLevel.toLowerCase()}><i aria-hidden="true">{LEVEL_MARK[s.prediction.riskLevel]}</i> {percent(s.prediction.probability)}</strong>
          </button>
        </li>
      ))}
    </ul>
  );
}
