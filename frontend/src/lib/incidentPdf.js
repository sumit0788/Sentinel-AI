import { clock, oddsEffect, percent, reading } from './format.js';

// Writes a one-page PDF by hand: a PDF is a list of numbered objects followed
// by a table of their byte offsets.
const latin1 = (text) => Uint8Array.from(text, (c) => (c.charCodeAt(0) < 256 ? c.charCodeAt(0) : 63));
const escape = (text) => String(text).replace(/[\\()]/g, '\\$&');

export function buildIncidentPdf({ server, incidents, engine }) {
  const ops = [];
  let y = 790;
  const line = (text, { size = 10, bold = false, x = 48, gap = 6 } = {}) => {
    y -= size + gap;
    if (y < 40) return;
    ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x} ${y} Td (${escape(text)}) Tj ET`);
  };
  const heading = (text) => {
    y -= 12;
    line(text, { size: 13, bold: true });
  };
  const { prediction, metrics, actions } = server;

  line(`${server.name}: reliability report`, { size: 20, bold: true });
  line(`Generated ${new Date().toLocaleString('en-GB')} by Sentinel AI, model ${engine.version}`);
  heading('Prediction');
  line(`Failure risk ${percent(prediction.probability, 1)} (${prediction.riskLevel}). Alert line ${percent(engine.threshold)}.`);
  heading('Why the model gave this score');
  prediction.contributions.slice(0, 6).forEach((c) => line(`${c.label} at ${reading(c.value, c.unit)}: ${oddsEffect(c.logOdds)}`));
  heading('Fixes, ranked by the risk the model expects afterwards');
  actions.forEach((a) => line(`${a.label}: ${percent(prediction.probability)} to ${percent(a.riskAfter)}`));
  heading('Readings');
  prediction.contributions.forEach((c) => line(`${c.label}: ${reading(metrics[c.feature], c.unit)}`, { gap: 4 }));
  heading('Incidents');
  const own = incidents.filter((i) => i.serverId === server.id);
  if (!own.length) line('None recorded.');
  own.slice(0, 3).forEach((incident) => {
    line(`${incident.id}, ${incident.severity}, ${incident.status}, peak risk ${percent(incident.peakRisk)}`, { bold: true });
    incident.events.forEach((e) => line(`${clock(e.at)}  ${e.message}`, { x: 60, gap: 4 }));
  });
  if (server.source === 'simulated') {
    y = Math.min(y, 60);
    line('This server is simulated.', { size: 9 });
  }

  const stream = ops.join('\n');
  const font = (name) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    font('Helvetica'),
    font('Helvetica-Bold'),
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([latin1(pdf)], { type: 'application/pdf' });
}

export function downloadIncidentPdf(input) {
  const url = URL.createObjectURL(buildIncidentPdf(input));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${input.server.id}-report.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
