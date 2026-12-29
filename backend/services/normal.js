// Learns what is normal for each server, separately from the model. 65% disk is
// ordinary for a database and strange for a cache, and the model cannot know that
// because it never sees which server a reading came from.
import { FEATURES } from './telemetry.js';

const MEMORY = 0.03;      // how quickly "normal" may move
const WARM_UP = 20;       // checks before it says anything
export const UNUSUAL = 5; // usual wobbles away from normal
// The smallest wobble worth talking about, so a very steady reading is not over-sensitive.
const FLOOR = { cpu: 1.5, ram: 1, disk: 0.5, temperature: 0.6, latency: 3, throughput: 5, error_rate: 0.02, response_time: 4, active_processes: 3, uptime_hours: 5 };

export function startNormal() {
  return { seen: 0, mean: {}, variance: {}, distance: {} };
}

export function learnNormal(state, metrics, calm) {
  for (const f of FEATURES) {
    const value = metrics[f];
    if (!state.seen) {
      state.mean[f] = value;
      state.variance[f] = 0;
    }
    const gap = value - state.mean[f];
    const wobble = Math.max(FLOOR[f], Math.sqrt(state.variance[f]));
    state.distance[f] = Number((gap / wobble).toFixed(1));
    const strange = state.seen >= WARM_UP && Math.abs(gap) / wobble >= UNUSUAL;
    // Never learn from trouble, or a slow fault would become the new normal.
    if (calm && !strange) {
      const rate = Math.max(MEMORY, 1 / (state.seen + 1));
      state.mean[f] += rate * gap;
      state.variance[f] = (1 - rate) * (state.variance[f] + rate * gap ** 2);
    }
  }
  state.seen += 1;
}

export function describeNormal(state) {
  return Object.fromEntries(FEATURES.map((f) => {
    const wobble = Math.max(FLOOR[f], Math.sqrt(state.variance[f]));
    const digits = f === 'error_rate' ? 2 : 1;
    return [f, {
      usual: Number(state.mean[f].toFixed(2)),
      low: Number(Math.max(0, state.mean[f] - 3 * wobble).toFixed(digits)),
      high: Number((state.mean[f] + 3 * wobble).toFixed(digits)),
      distance: state.distance[f],
      unusual: state.seen > WARM_UP && Math.abs(state.distance[f]) >= UNUSUAL
    }];
  }));
}
