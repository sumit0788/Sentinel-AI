// The ten readings the model takes, with the range the API accepts for each.
// Order and names match ml/features.py.
export const FEATURE_RANGES = {
  cpu: [0, 100],
  ram: [0, 100],
  disk: [0, 100],
  temperature: [0, 120],
  latency: [0, 5000],
  throughput: [0, 100000],
  error_rate: [0, 100],
  response_time: [0, 60000],
  active_processes: [0, 100000],
  uptime_hours: [0, 1000000]
};

export const FEATURES = Object.keys(FEATURE_RANGES);

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function roundMetrics(metrics) {
  return Object.fromEntries(
    FEATURES.map((name) => {
      const [min, max] = FEATURE_RANGES[name];
      const value = clamp(metrics[name], min, max);
      const digits = name === 'error_rate' ? 2 : name === 'active_processes' ? 0 : 1;
      return [name, Number(value.toFixed(digits))];
    })
  );
}

// Returns { metrics } or { error }. Never guesses a missing reading.
export function parseMetrics(input) {
  if (!input || typeof input !== 'object') return { error: 'Send a JSON object of readings.' };
  for (const name of FEATURES) {
    const value = input[name];
    const [min, max] = FEATURE_RANGES[name];
    if (typeof value !== 'number' || !Number.isFinite(value)) return { error: `"${name}" must be a number.` };
    if (value < min || value > max) return { error: `"${name}" must be between ${min} and ${max}.` };
  }
  return { metrics: roundMetrics(input) };
}
