import { spawn } from 'node:child_process';

const ML_HEALTH_URL = process.env.ML_API_HEALTH_URL || 'http://localhost:8000/health';
const reuseExisting = !process.argv.includes('--no-reuse');

async function readHealth() {
  try {
    const response = await fetch(ML_HEALTH_URL);
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

const running = await readHealth();
if (running && running.threshold === undefined) {
  console.error('An older version of the ML service is still running. Close the terminal it runs in, then start again.');
  process.exit(1);
}

if (reuseExisting && running) {
  console.log(`Sentinel AI ML service already running on ${ML_HEALTH_URL.replace('/health', '')}`);
  process.exit(0);
}

const child = spawn(
  'python',
  ['-m', 'uvicorn', 'ml.api:app', '--host', '127.0.0.1', '--port', '8000'],
  {
    stdio: 'inherit',
    windowsHide: true
  }
);

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  process.exit(code ?? 0);
});
