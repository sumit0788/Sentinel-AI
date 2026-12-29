import { roundMetrics } from './telemetry.js';

// What each fix is assumed to do to the readings. These effects are written by
// hand; how much risk a fix removes is not - the model scores the result.
export const ACTIONS = {
  restart_workers: {
    label: 'Restart memory-heavy workers',
    assumption: 'Memory falls 40%, response time and errors halve.',
    fixes: 'memory_leak',
    apply: (m) => ({ ...m, ram: m.ram * 0.6, error_rate: m.error_rate * 0.5, response_time: m.response_time * 0.5 })
  },
  add_capacity: {
    label: 'Add capacity and spread traffic',
    assumption: 'CPU falls 45%, latency, response time and errors fall by a third.',
    fixes: 'traffic_surge',
    apply: (m) => ({
      ...m,
      cpu: m.cpu * 0.55,
      temperature: Math.max(50, m.temperature - 10),
      throughput: m.throughput * 0.6,
      latency: m.latency * 0.67,
      response_time: m.response_time * 0.67,
      error_rate: m.error_rate * 0.67,
      active_processes: m.active_processes * 0.7
    })
  },
  clear_disk: {
    label: 'Clear logs and archive old data',
    assumption: 'Disk use falls 40%, write errors halve.',
    fixes: 'disk_fill',
    apply: (m) => ({ ...m, disk: m.disk * 0.6, error_rate: m.error_rate * 0.5 })
  },
  restore_cooling: {
    label: 'Restore cooling',
    assumption: 'Temperature returns to 56 °C or below, errors fall by a third.',
    fixes: 'cooling_failure',
    apply: (m) => ({ ...m, temperature: Math.min(m.temperature, 56), error_rate: m.error_rate * 0.67 })
  }
};

export const ACTION_IDS = Object.keys(ACTIONS);

export function simulateActions(metrics) {
  return ACTION_IDS.map((id) => roundMetrics(ACTIONS[id].apply(metrics)));
}

export function rankActions(currentRisk, predictions) {
  return ACTION_IDS.map((id, i) => ({
    id,
    label: ACTIONS[id].label,
    assumption: ACTIONS[id].assumption,
    riskAfter: predictions[i].probability,
    riskRemoved: Number((currentRisk - predictions[i].probability).toFixed(4))
  })).sort((a, b) => a.riskAfter - b.riskAfter);
}
