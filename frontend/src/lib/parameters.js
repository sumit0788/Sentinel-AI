// What each reading means, how it leads to failure, and where to look first.
export const PARAMETERS = {
  cpu: { means: 'How busy the processor is.', harm: 'Near 100% there is no spare time. Requests queue, responses slow down and the machine heats up.', check: 'Which process is using it, and whether traffic has jumped.' },
  ram: { means: 'How much working memory is in use.', harm: 'When memory runs out the system swaps to disk, which is far slower, or kills processes.', check: 'Whether it climbs steadily without more traffic. That is the sign of a leak.' },
  disk: { means: 'How full the storage is.', harm: 'A full disk stops writes. Databases, logs and uploads fail together.', check: 'Log folders, old backups and temporary files.' },
  temperature: { means: 'How hot the machine is.', harm: 'A hot processor slows itself down, and very high heat shuts the machine off.', check: 'Fans, airflow and the temperature of the room.' },
  error_rate: { means: 'The share of requests that fail.', harm: 'It is usually a symptom. Something else has already begun to break.', check: 'The newest errors in the log, and the last deployment.' },
  latency: { means: 'How long data takes to cross the network.', harm: 'Every call takes longer, so connections pile up and time out.', check: 'Whether other servers on the same network are slow too.' },
  response_time: { means: 'How long the server takes to answer a request.', harm: 'It is a symptom of an overloaded processor, low memory or slow storage.', check: 'CPU, memory and disk first, then slow database queries.' },
  throughput: { means: 'How many requests are handled each second.', harm: 'A high number can be healthy, so the model is free to learn its effect either way.', check: 'Compare it with CPU. High traffic with a calm CPU is fine.' },
  active_processes: { means: 'How many programs are running.', harm: 'Too many compete for CPU and memory. The model is free to learn its effect either way.', check: 'Workers that never finish, or a job that started twice.' },
  uptime_hours: { means: 'How long since the last restart.', harm: 'In this data, servers that restarted recently fail more often, so long uptime lowers the risk.', check: 'Why it last restarted, and whether it keeps doing so.' }
};

// The nearest value of one reading that would change the verdict, with the other nine held still.
export function turningPoint(curve, now, line) {
  const here = curve.reduce((a, b) => (Math.abs(b.value - now) < Math.abs(a.value - now) ? b : a));
  const over = here.risk >= line;
  const flips = curve.filter((p) => p.risk >= line !== over);
  if (!flips.length) return { over, value: null };
  return { over, value: flips.reduce((a, b) => (Math.abs(b.value - now) < Math.abs(a.value - now) ? b : a)).value };
}
