import { clamp, FEATURES, FEATURE_RANGES, roundMetrics } from './telemetry.js';

const profile = (id, name, role, owner, values) => ({
  id,
  name,
  role,
  owner,
  source: 'simulated',
  baseline: Object.fromEntries(FEATURES.map((feature, i) => [feature, values[i]]))
});

// cpu, ram, disk, temperature, latency, throughput, error_rate, response_time, active_processes, uptime_hours
export const FLEET = [
  profile('app-01', 'App Server 01', 'Application', 'Platform team', [34, 50, 42, 54, 85, 230, 0.12, 165, 132, 920]),
  profile('compute-02', 'Compute Node 02', 'Compute', 'Compute team', [52, 56, 46, 59, 92, 200, 0.18, 175, 165, 740]),
  profile('gateway-04', 'API Gateway 04', 'API', 'Platform team', [43, 41, 44, 55, 80, 250, 0.16, 140, 125, 1020]),
  profile('database-05', 'Database Pool 05', 'Database', 'Data team', [46, 58, 66, 58, 102, 185, 0.2, 180, 175, 760]),
  profile('cache-07', 'Cache Cluster 07', 'Cache', 'Platform team', [30, 46, 30, 50, 58, 264, 0.08, 118, 108, 980]),
  profile('telemetry-09', 'Telemetry Hub 09', 'Telemetry', 'Security team', [48, 55, 50, 57, 96, 190, 0.2, 180, 150, 820])
];

// How much each reading wobbles between ticks.
const NOISE = {
  cpu: 5, ram: 3, disk: 1, temperature: 1.5, latency: 8, throughput: 14,
  error_rate: 0.05, response_time: 12, active_processes: 6, uptime_hours: 0
};

// Each fault drags some readings towards a bad value. The model is never told
// that a fault is running: it only sees the readings.
export const FAULTS = {
  memory_leak: {
    label: 'Memory leak',
    description: 'Memory climbs until the server starts swapping and slows down.',
    target: { ram: 97, response_time: 430, latency: 170, error_rate: 0.55 }
  },
  traffic_surge: {
    label: 'Traffic surge',
    description: 'Requests flood in, CPU saturates and responses back up.',
    target: { cpu: 96, temperature: 74, latency: 210, response_time: 420, active_processes: 290, throughput: 400, error_rate: 0.45 }
  },
  disk_fill: {
    label: 'Disk filling up',
    description: 'Logs eat the disk until writes begin to fail.',
    target: { disk: 99, latency: 200, response_time: 340, error_rate: 0.75 }
  },
  cooling_failure: {
    label: 'Cooling failure',
    description: 'A fan stops, the machine heats up and begins to throttle.',
    target: { temperature: 95, cpu: 62, response_time: 300, error_rate: 0.4 }
  }
};

const PULL_TO_BASELINE = 0.25;
const PULL_TO_FAULT = 0.1;

export function nextMetrics(server, random = Math.random) {
  const fault = server.fault ? FAULTS[server.fault.type] : null;
  const next = {};
  for (const feature of FEATURES) {
    const faultTarget = fault?.target[feature];
    const target = faultTarget ?? server.baseline[feature];
    const pull = faultTarget === undefined ? PULL_TO_BASELINE : PULL_TO_FAULT;
    const current = server.metrics[feature];
    const [min, max] = FEATURE_RANGES[feature];
    next[feature] = clamp(current + (target - current) * pull + (random() - 0.5) * NOISE[feature], min, max);
  }
  return roundMetrics(next);
}
