export const percent = (p, digits = 0) => {
  const value = p * 100;
  if (digits === 0 && value > 0 && value < 1) return '<1%';
  return `${value.toFixed(digits)}%`;
};

export const reading = (value, unit) => {
  const text = value >= 1000 ? Math.round(value).toLocaleString('en-US') : String(value);
  return unit ? `${text}${unit === '%' || unit === '°C' ? '' : ' '}${unit}` : text;
};

// A log-odds contribution as a plain multiplier on the odds of failure.
export const oddsEffect = (logOdds) => {
  const factor = Math.exp(Math.abs(logOdds));
  if (factor < 1.05) return 'no real effect';
  return logOdds > 0 ? `odds ×${factor.toFixed(1)}` : `odds ÷${factor.toFixed(1)}`;
};

export const money = (value) => `₹${Math.round(value).toLocaleString('en-IN')}`;

export const clock = (iso) => new Date(iso).toLocaleTimeString('en-GB');

export const LEVEL_MARK = { Healthy: '●', Warning: '▲', Critical: '■' };

export const FEATURES = [
  { id: 'cpu', label: 'CPU', unit: '%', min: 0, max: 100, step: 1 },
  { id: 'ram', label: 'Memory', unit: '%', min: 0, max: 100, step: 1 },
  { id: 'disk', label: 'Disk', unit: '%', min: 0, max: 100, step: 1 },
  { id: 'temperature', label: 'Temperature', unit: '°C', min: 20, max: 110, step: 1 },
  { id: 'error_rate', label: 'Error rate', unit: '%', min: 0, max: 3, step: 0.05 },
  { id: 'latency', label: 'Network latency', unit: 'ms', min: 5, max: 400, step: 5 },
  { id: 'response_time', label: 'Response time', unit: 'ms', min: 5, max: 700, step: 5 },
  { id: 'throughput', label: 'Throughput', unit: 'req/s', min: 20, max: 520, step: 5 },
  { id: 'active_processes', label: 'Processes', unit: '', min: 30, max: 380, step: 1 },
  { id: 'uptime_hours', label: 'Uptime', unit: 'h', min: 0, max: 1300, step: 10 }
];
