import { oddsEffect, percent, reading } from '../lib/format.js';

const SHOWN = 6;

// Diverging bars: how far each reading moved the score, up or down.
export default function Contributions({ prediction }) {
  const { contributions, baseProbability, probability } = prediction;
  const shown = contributions.slice(0, SHOWN);
  const rest = contributions.slice(SHOWN).reduce((sum, c) => sum + c.logOdds, 0);
  const rows = [
    ...shown.map((c) => ({ key: c.feature, label: c.label, value: reading(c.value, c.unit), logOdds: c.logOdds })),
    { key: 'rest', label: `${contributions.length - SHOWN} smaller factors`, value: '', logOdds: rest }
  ];
  const scale = Math.max(1, ...rows.map((r) => Math.abs(r.logOdds)));

  return (
    <div className="contrib">
      <p className="contrib-end">
        Starting point, before looking at any reading <strong>{percent(baseProbability, 1)}</strong>
      </p>
      <table>
        <caption className="sr-only">Effect of each reading on the failure risk</caption>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row">
                {row.label} <span>{row.value}</span>
              </th>
              <td className="contrib-track" aria-hidden="true">
                <span
                  className={row.logOdds > 0 ? 'up' : 'down'}
                  style={{ width: `${(Math.abs(row.logOdds) / scale) * 50}%` }}
                />
              </td>
              <td className="contrib-effect">{oddsEffect(row.logOdds)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="contrib-end">
        Failure risk after all ten readings <strong>{percent(probability, 1)}</strong>
      </p>
      <p className="legend">
        <span><i className="swatch down" /> lowers risk</span>
        <span><i className="swatch up" /> raises risk</span>
      </p>
    </div>
  );
}
