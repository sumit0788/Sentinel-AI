import recording from '../data/demo.json';
import { FEATURES } from './format.js';

// A recording of the real model watching a disk fill up. Made by scripts/record-demo.mjs.
// The model and the page list the ten readings in different orders, so line them up by name once.
const column = FEATURES.map((f) => recording.features.indexOf(f.id));
const demo = {
  ...recording,
  frames: recording.frames.map((frame) => ({
    ...frame,
    servers: frame.servers.map((s) => ({ risk: s.risk, values: column.map((i) => s.values[i]), push: column.map((i) => s.push[i]) }))
  }))
};
export default demo;

export const levelOf = (risk) => (risk >= demo.criticalThreshold ? 'Critical' : risk >= demo.threshold ? 'Warning' : 'Healthy');

export const racksAt = (frame) => demo.frames[frame].servers.map((s, i) => ({ ...demo.servers[i], ...s }));
