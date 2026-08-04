import { motion } from 'framer-motion';

const pingCoords = [
  { x: 20, y: 35, delay: 0 },
  { x: 52, y: 40, delay: 0.8 },
  { x: 78, y: 28, delay: 1.4 },
  { x: 42, y: 60, delay: 2.1 },
  { x: 68, y: 70, delay: 2.7 }
];

export default function WorldMapCard({ activeServer, summary, serverCount = 0 }) {
  const meshHealth = summary?.averageHealth ?? activeServer?.healthScore ?? 0;
  const liveNodes = Math.max(serverCount, 0);
  const riskLabel = activeServer?.status || 'Scanning';

  return (
    <motion.article
      className="relative flex min-h-full flex-col overflow-hidden rounded-[2rem] border border-cyan-300/20 bg-slate-950/45 p-5 shadow-[0_26px_90px_rgba(8,30,79,0.38)] backdrop-blur-[26px]"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.9, ease: 'easeOut' }}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(56,189,248,0.14),_transparent_20%),radial-gradient(circle_at_bottom_right,_rgba(168,85,247,0.16),_transparent_20%)]" />
      <div className="relative flex items-center justify-between gap-3">
        <div>
          <p className="text-[0.68rem] uppercase tracking-[0.42em] text-cyan-300/70">Live map</p>
          <h2 className="mt-2 text-xl font-semibold text-white">Global telemetry mesh</h2>
        </div>
        <div className="rounded-full border border-cyan-300/20 bg-cyan-400/10 px-3 py-1 text-[0.68rem] uppercase tracking-[0.3em] text-cyan-100">Mesh</div>
      </div>

      <div className="relative mt-4 h-[235px] overflow-hidden rounded-[1.5rem] border border-cyan-300/10 bg-slate-950/70">
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full opacity-80">
          <defs>
            <linearGradient id="map-line" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.5" />
            </linearGradient>
          </defs>
          <path d="M21 30l8 5 10-2 8 8 5 9-6 8-1 11-9 8-11-3-10-7-3-12 6-8 4-10z" fill="rgba(34,211,238,0.12)" stroke="rgba(34,211,238,0.4)" strokeWidth="0.5" />
          <path d="M53 15l11 2 7 9-2 8-7 4-8-2-5-8 1-8z" fill="rgba(96,165,250,0.14)" stroke="rgba(96,165,250,0.4)" strokeWidth="0.5" />
          <path d="M52 47l10 4 6 7-4 8-8 2-6-4-5-9 4-5z" fill="rgba(168,85,247,0.13)" stroke="rgba(168,85,247,0.4)" strokeWidth="0.5" />
          <path d="M76 50l7 2 5 7-2 8-8 3-6-3-4-9 3-4z" fill="rgba(56,189,248,0.14)" stroke="rgba(56,189,248,0.4)" strokeWidth="0.5" />
          <path d="M24 34C42 30 48 24 62 21 70 23 73 35 80 45" stroke="url(#map-line)" strokeWidth="0.4" fill="none" strokeLinecap="round" />
          <path d="M34 62C44 54 60 52 67 63C70 70 66 78 56 79" stroke="url(#map-line)" strokeWidth="0.4" fill="none" strokeLinecap="round" />
        </svg>

        {pingCoords.map((ping) => (
          <motion.div
            key={`${ping.x}-${ping.y}`}
            className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-300 shadow-[0_0_18px_rgba(34,211,238,0.9)]"
            style={{ left: `${ping.x}%`, top: `${ping.y}%` }}
            animate={{ scale: [0.6, 1.8, 0.6], opacity: [0.3, 0.9, 0.3] }}
            transition={{ duration: 2.8, repeat: Infinity, delay: ping.delay, ease: 'easeInOut' }}
          />
        ))}

        <motion.div className="absolute inset-0 bg-[linear-gradient(120deg,transparent,rgba(56,189,248,0.1),transparent)]" animate={{ x: ['-110%', '110%'] }} transition={{ duration: 5.6, repeat: Infinity, ease: 'linear' }} />
      </div>

      <div className="relative mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-cyan-300/10 bg-slate-950/55 p-3">
          <span className="text-[0.65rem] uppercase tracking-[0.22em] text-cyan-300/70">Nodes</span>
          <strong className="mt-1 block text-lg text-white">{liveNodes}</strong>
        </div>
        <div className="rounded-2xl border border-cyan-300/10 bg-slate-950/55 p-3">
          <span className="text-[0.65rem] uppercase tracking-[0.22em] text-cyan-300/70">Mesh health</span>
          <strong className="mt-1 block text-lg text-white">{meshHealth}%</strong>
        </div>
        <div className="rounded-2xl border border-cyan-300/10 bg-slate-950/55 p-3">
          <span className="text-[0.65rem] uppercase tracking-[0.22em] text-cyan-300/70">Focus</span>
          <strong className="mt-1 block text-lg text-white">{riskLabel}</strong>
        </div>
      </div>

      <div className="relative mt-3 rounded-2xl border border-cyan-300/10 bg-cyan-400/5 p-3 text-sm leading-6 text-slate-300">
        <span className="font-semibold text-cyan-100">{activeServer?.name || 'Fleet mesh'}</span>
        <span className="text-slate-400"> is linked to the live telemetry stream and updates with selected asset state.</span>
      </div>
    </motion.article>
  );
}
