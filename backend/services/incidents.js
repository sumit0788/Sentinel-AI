// Incident rules. Two of them exist to stop noisy alerts:
//   debounce    risk must stay over the line for OPEN_AFTER checks in a row
//   hysteresis  it must fall to 80% of the line, for CLOSE_AFTER checks, to close
export const OPEN_AFTER = 2;
export const CLOSE_AFTER = 3;
export const CLOSE_RATIO = 0.8;
const KEEP = 40;

export function createIncidentLog(now = () => new Date().toISOString()) {
  let nextId = 1;
  let incidents = [];
  const streaks = new Map();

  const openFor = (serverId) => incidents.find((i) => i.serverId === serverId && i.status !== 'resolved');
  const addEvent = (incident, message, risk) => incident.events.push({ at: now(), message, risk });

  function observe(server, thresholds) {
    const risk = server.prediction.probability;
    const cause = server.prediction.contributions.find((c) => c.logOdds > 0);
    const streak = streaks.get(server.id) || { over: 0, under: 0 };
    streak.over = risk >= thresholds.threshold ? streak.over + 1 : 0;
    streak.under = risk < thresholds.threshold * CLOSE_RATIO ? streak.under + 1 : 0;
    streaks.set(server.id, streak);

    let incident = openFor(server.id);
    if (!incident) {
      if (streak.over < OPEN_AFTER) return;
      incident = {
        id: `INC-${String(nextId++).padStart(3, '0')}`,
        serverId: server.id,
        serverName: server.name,
        status: 'open',
        severity: 'Warning',
        openedAt: now(),
        resolvedAt: null,
        peakRisk: risk,
        events: []
      };
      incidents = [incident, ...incidents].slice(0, KEEP);
      addEvent(incident, `Risk crossed the alert line. Main cause: ${cause ? cause.label.toLowerCase() : 'unclear'}`, risk);
    }

    incident.peakRisk = Math.max(incident.peakRisk, risk);
    if (incident.severity !== 'Critical' && risk >= thresholds.criticalThreshold) {
      incident.severity = 'Critical';
      addEvent(incident, 'Escalated: failure is now more likely than not', risk);
    }
    if (streak.under >= CLOSE_AFTER) {
      incident.status = 'resolved';
      incident.resolvedAt = now();
      addEvent(incident, 'Resolved: risk is back to normal', risk);
    }
  }

  function acknowledge(id, person) {
    const incident = incidents.find((i) => i.id === id);
    if (!incident || incident.status !== 'open') return null;
    incident.status = 'acknowledged';
    addEvent(incident, `Acknowledged by ${person}`, null);
    return incident;
  }

  function note(serverId, message, risk = null) {
    const incident = openFor(serverId);
    if (incident) addEvent(incident, message, risk);
  }

  return { observe, acknowledge, note, list: () => incidents };
}
