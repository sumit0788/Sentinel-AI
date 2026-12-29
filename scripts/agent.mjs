// Sends this computer's real readings to Sentinel AI:  npm run agent
//
// Measured: CPU, memory, disk, processes, uptime, round trip to the API.
// Not available to an ordinary program: temperature, request throughput, error
// rate. Those are sent as typical values and marked "estimated" on screen.
import { execFile } from 'node:child_process';
import { statfs } from 'node:fs/promises';
import os from 'node:os';
import { parse } from 'node:path';
import { promisify } from 'node:util';

const API = process.env.SENTINEL_API || 'http://localhost:5001';
const EVERY_MS = 2000;
const run = promisify(execFile);

const cpuTimes = () =>
  os.cpus().reduce(
    (sum, { times }) => ({
      idle: sum.idle + times.idle,
      total: sum.total + Object.values(times).reduce((a, b) => a + b, 0)
    }),
    { idle: 0, total: 0 }
  );

async function countProcesses() {
  const [command, args] = process.platform === 'win32' ? ['tasklist', ['/nh', '/fo', 'csv']] : ['ps', ['-e']];
  const { stdout } = await run(command, args, { windowsHide: true, maxBuffer: 1e7 });
  return stdout.trim().split('\n').length;
}

let previous = cpuTimes();
let roundTripMs = 5;
let processes = await countProcesses();
let connected = false;
setInterval(async () => { processes = await countProcesses().catch(() => processes); }, 15000);

async function report() {
  const now = cpuTimes();
  const cpu = 100 * (1 - (now.idle - previous.idle) / Math.max(1, now.total - previous.total));
  previous = now;
  const disk = await statfs(parse(process.cwd()).root);

  const body = {
    id: 'this-computer',
    name: 'This computer',
    estimated: ['temperature', 'throughput', 'error_rate'],
    metrics: {
      cpu,
      ram: 100 * (1 - os.freemem() / os.totalmem()),
      disk: 100 * (1 - disk.bavail / disk.blocks),
      latency: roundTripMs,
      response_time: roundTripMs,
      active_processes: processes,
      uptime_hours: os.uptime() / 3600,
      temperature: 54,
      throughput: 220,
      error_rate: 0.1
    }
  };

  const started = performance.now();
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.AGENT_KEY) headers['X-Agent-Key'] = process.env.AGENT_KEY;
  try {
    const response = await fetch(`${API}/api/telemetry`, { method: 'POST', headers, body: JSON.stringify(body) });
    if (!response.ok) throw new Error((await response.json()).message);
    roundTripMs = performance.now() - started;
    if (!connected) console.log(`Sending this computer's readings to ${API}. Press Ctrl+C to stop.`);
    connected = true;
  } catch (error) {
    if (connected !== null) console.log(`Cannot reach ${API}: ${error.message}. Retrying.`);
    connected = null;
  }
  setTimeout(report, EVERY_MS);
}

setTimeout(report, 500);
