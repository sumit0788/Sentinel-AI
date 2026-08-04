import { useEffect, useMemo, useState } from 'react';

export default function IncidentReportGenerator({ activeServer, summary, intelligence, alerts = [] }) {
  const [typing, setTyping] = useState(false);
  const [lines, setLines] = useState([]);

  const reportLines = useMemo(() => {
    const server = activeServer || {};
    return [
      `INCIDENT REPORT: ${server.name || 'Selected asset'}`,
      `Status classified as ${server.status || 'Scanning'} with ${server.probability ?? 0}% predicted failure risk.`,
      `Primary driver: ${intelligence?.leadingFactor || server.rootCause || 'Telemetry drift'}.`,
      `Telemetry: CPU ${server.cpu ?? 0}%, RAM ${server.ram ?? 0}%, disk ${server.disk ?? 0}%, temperature ${server.temperature ?? 0} C.`,
      `Blast radius: ${intelligence?.blastRadius || 'Service reliability impact'}.`,
      `Maintenance window: ${intelligence?.maintenanceWindow || 'Next operator window'}.`,
      `Fleet state: ${summary?.healthy ?? 0} healthy, ${summary?.warning ?? 0} warning, ${summary?.critical ?? 0} critical.`,
      `Active alerts reviewed: ${alerts.length}.`,
      `Recommendation: ${intelligence?.operatorMove || server.recommendation || 'Continue monitoring and reduce pressure.'}`,
      'Report sealed for operator review.'
    ];
  }, [activeServer, alerts.length, intelligence, summary]);

  useEffect(() => {
    if (!typing) return undefined;

    setLines([]);
    let index = 0;
    const interval = window.setInterval(() => {
      setLines((current) => [...current, reportLines[index]]);
      index += 1;
      if (index >= reportLines.length) {
        window.clearInterval(interval);
        setTyping(false);
      }
    }, 420);

    return () => window.clearInterval(interval);
  }, [reportLines, typing]);

  return (
    <article className="surface incident-report-generator">
      <div className="section-title compact">
        <div>
          <p className="eyebrow">AI report generator</p>
          <h3>Incident report stream</h3>
        </div>
        <button type="button" onClick={() => setTyping(true)} disabled={typing || !activeServer}>
          {typing ? 'Generating...' : 'Generate Incident Report'}
        </button>
      </div>
      <div className="incident-terminal">
        {(lines.length ? lines : ['Awaiting report generation command.']).map((line, index) => (
          <p key={`${line}-${index}`}><span>&gt;</span>{line}</p>
        ))}
        {typing ? <p className="terminal-cursor"><span>&gt;</span>typing intelligence stream</p> : null}
      </div>
    </article>
  );
}
