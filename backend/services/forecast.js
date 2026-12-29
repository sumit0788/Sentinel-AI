// Looks one minute ahead.
//   1. Each reading is followed with a damped trend (Holt's method): a level, a
//      slope, and a slope that fades, because real climbs flatten out.
//   2. The usual size of its surprises gives the spread, which widens with time.
//   3. Many possible futures are drawn from that and scored by the SAME model.
// So the forecast is about readings, and the risk still comes from XGBoost.
import { clamp, FEATURES, FEATURE_RANGES } from './telemetry.js';

export const STEPS = [3, 6, 10, 15, 20, 30]; // checks ahead: 6 s to 60 s
export const SAMPLES = 32;
// Chosen by scripts/evaluate-forecast.mjs on separate simulated runs.
//   alpha, beta  how quickly the level and the slope follow new readings
//   phi          how quickly a slope fades
//   doubt        a slope this many usual surprises steep is half believed, a gentler one hardly at all
//   grow         how quickly the range widens with time
export const SETTINGS = { alpha: 0.7, beta: 0.35, phi: 0.9, doubt: 0.3, grow: 0.6 };

// The same random draws every time, so a forecast moves only when the readings do.
const DRAWS = (() => {
  let seed = 7;
  const next = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return (seed + 0.5) / 4294967296;
  };
  const normal = () => Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next());
  const half = Array.from({ length: SAMPLES / 2 }, () => FEATURES.map(normal));
  return [...half, ...half.map((row) => row.map((z) => -z))];
})();

export function startTracking(metrics) {
  return { level: FEATURES.map((f) => metrics[f]), trend: FEATURES.map(() => 0), variance: FEATURES.map(() => null) };
}

export function track(state, metrics, { alpha, beta, phi } = SETTINGS) {
  FEATURES.forEach((f, i) => {
    const expected = state.level[i] + phi * state.trend[i];
    const surprise = metrics[f] - expected;
    const level = expected + alpha * surprise;
    state.trend[i] = phi * state.trend[i] + alpha * beta * surprise;
    state.level[i] = level;
    state.variance[i] = state.variance[i] === null ? surprise ** 2 : 0.9 * state.variance[i] + 0.1 * surprise ** 2;
  });
}

// After a fix the readings jump on purpose. Forget the old slope, keep the usual spread.
export function restart(state, metrics) {
  state.level = FEATURES.map((f) => metrics[f]);
  state.trend = FEATURES.map(() => 0);
}

export function project(state, step, { alpha, beta, phi, doubt, grow } = SETTINGS) {
  let fade = 0;
  let spread = 1;
  for (let j = 1; j <= step; j += 1) {
    fade += phi ** j;
    if (j < step) spread += grow * (alpha * (1 + beta * fade)) ** 2;
  }
  return FEATURES.map((f, i) => {
    const usual = Math.sqrt(state.variance[i] || 0);
    const steep = (state.trend[i] / Math.max(1e-6, usual)) ** 2;
    const belief = steep / (steep + doubt ** 2);
    // The range widens with time only as far as there is a real slope to be wrong about.
    return { mean: state.level[i] + state.trend[i] * belief * fade, sd: usual * Math.sqrt(1 + (spread - 1) * belief) };
  });
}

const within = (value, f) => clamp(value, ...FEATURE_RANGES[f]);

export function futureRows(state) {
  return STEPS.flatMap((step) => {
    const ahead = project(state, step);
    return DRAWS.map((draw) => Object.fromEntries(FEATURES.map((f, i) => [f, within(ahead[i].mean + ahead[i].sd * draw[i], f)])));
  });
}

// Where each reading itself is heading at the end of the minute, with an 80% range.
export function readingsAhead(state) {
  const last = project(state, STEPS.at(-1));
  return Object.fromEntries(FEATURES.map((f, i) => {
    const tidy = (x) => Number(within(x, f).toFixed(f === 'error_rate' ? 2 : 1));
    return [f, { value: tidy(last[i].mean), low: tidy(last[i].mean - 1.28 * last[i].sd), high: tidy(last[i].mean + 1.28 * last[i].sd) }];
  }));
}

const quantile = (sorted, q) => {
  const at = (sorted.length - 1) * q;
  const low = Math.floor(at);
  return sorted[low] + ((sorted[low + 1] ?? sorted[low]) - sorted[low]) * (at - low);
};
const round = (x, d = 4) => Number(x.toFixed(d));

export function summarise(risks, line, tickMs) {
  return STEPS.map((step, i) => {
    const sorted = risks.slice(i * SAMPLES, (i + 1) * SAMPLES).sort((a, b) => a - b);
    return {
      seconds: (step * tickMs) / 1000,
      risk: round(quantile(sorted, 0.5)),
      low: round(quantile(sorted, 0.1)),
      high: round(quantile(sorted, 0.9)),
      chanceOver: round(sorted.filter((r) => r >= line).length / sorted.length, 2)
    };
  });
}

// When the middle forecast first reaches the line, in seconds. Null if it does not.
export function crossingTime(now, points, line) {
  if (now >= line) return null;
  let from = { seconds: 0, risk: now };
  for (const point of points) {
    if (point.risk >= line) {
      return Math.max(1, Math.round(from.seconds + ((line - from.risk) / (point.risk - from.risk)) * (point.seconds - from.seconds)));
    }
    from = point;
  }
  return null;
}

// Keeps score of its own forecasts: when the time comes, compare with what happened.
export function createScoreboard() {
  const due = [];
  const totals = STEPS.map(() => ({ count: 0, error: 0, still: 0, inside: 0 }));
  return {
    record(serverId, tick, now, points) {
      points.forEach((p, i) => due.push({ serverId, i, at: tick + STEPS[i], now, ...p }));
    },
    settle(tick, riskOf) {
      for (let k = due.length - 1; k >= 0; k -= 1) {
        if (due[k].at > tick) continue;
        const [f] = due.splice(k, 1);
        const actual = riskOf(f.serverId);
        if (actual === undefined || f.at < tick) continue;
        const t = totals[f.i];
        t.count += 1;
        t.error += Math.abs(actual - f.risk);
        t.still += Math.abs(actual - f.now);
        t.inside += actual >= f.low - 0.005 && actual <= f.high + 0.005 ? 1 : 0;
      }
    },
    // A fix changes the future on purpose, so forecasts made before it are not judged.
    forget(serverId) {
      for (let k = due.length - 1; k >= 0; k -= 1) if (due[k].serverId === serverId) due.splice(k, 1);
    },
    list: (tickMs) => totals.map((t, i) => ({
      seconds: (STEPS[i] * tickMs) / 1000,
      count: t.count,
      error: t.count ? round(t.error / t.count) : null,
      still: t.count ? round(t.still / t.count) : null,
      inside: t.count ? round(t.inside / t.count, 3) : null
    }))
  };
}
