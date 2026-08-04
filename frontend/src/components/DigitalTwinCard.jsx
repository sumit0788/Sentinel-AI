import { motion } from 'framer-motion';

function toneForServer(activeServer) {
  const risk = Number(activeServer?.probability || 0);
  const health = Number(activeServer?.healthScore || 100);

  if (health >= 80 && risk < 35) return { label: 'Optimal', color: 'from-emerald-400 via-cyan-300 to-sky-400', glow: 'shadow-[0_0_62px_rgba(52,211,153,0.5)]', pulse: 'bg-emerald-300' };
  if (health >= 60 && risk < 65) return { label: 'Watch', color: 'from-amber-300 via-orange-300 to-yellow-300', glow: 'shadow-[0_0_62px_rgba(250,204,21,0.45)]', pulse: 'bg-amber-300' };
  if (health >= 40) return { label: 'Elevated', color: 'from-orange-400 via-amber-400 to-rose-400', glow: 'shadow-[0_0_62px_rgba(251,146,60,0.48)]', pulse: 'bg-orange-300' };
  return { label: 'Critical', color: 'from-rose-500 via-red-400 to-orange-400', glow: 'shadow-[0_0_62px_rgba(248,113,113,0.58)]', pulse: 'bg-rose-300' };
}

export default function DigitalTwinCard({ activeServer, serverIntelligence }) {
  const theme = toneForServer(activeServer);

  return (
    <motion.article
      className="relative overflow-hidden rounded-[2rem] border border-cyan-300/20 bg-slate-950/45 p-5 shadow-[0_26px_90px_rgba(8,30,79,0.38)] backdrop-blur-[26px]"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, ease: 'easeOut' }}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(56,189,248,0.12),_transparent_20%),radial-gradient(circle_at_bottom_right,_rgba(168,85,247,0.16),_transparent_24%)]" />
      <div className="relative flex items-center justify-between gap-3">
        <div>
          <p className="text-[0.68rem] uppercase tracking-[0.42em] text-cyan-300/70">AI digital twin</p>
          <h2 className="mt-2 text-xl font-semibold text-white">Holographic asset model</h2>
        </div>
        <div className={`flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/60 px-3 py-1 text-[0.64rem] uppercase tracking-[0.3em] text-slate-100`}>
          <span className={`h-2 w-2 rounded-full ${theme.pulse}`} />
          {theme.label}
        </div>
      </div>

      <div className="relative mt-4 grid gap-4 lg:grid-cols-[1fr_1.04fr]">
        <div className="relative flex min-h-[320px] items-center justify-center overflow-hidden rounded-[1.5rem] border border-cyan-300/10 bg-slate-950/75">
          <motion.div
            className={`absolute h-56 w-56 rounded-full bg-gradient-to-br ${theme.color} blur-3xl ${theme.glow}`}
            animate={{ scale: [0.88, 1.06, 0.88], opacity: [0.5, 0.95, 0.58] }}
            transition={{ duration: 4.1, repeat: Infinity, ease: 'easeInOut' }}
          />

          <motion.div
            className="absolute h-56 w-56 rounded-full border border-cyan-300/35"
            animate={{ rotate: 360 }}
            transition={{ duration: 18, repeat: Infinity, ease: 'linear' }}
          />
          <motion.div
            className="absolute h-72 w-72 rounded-full border border-fuchsia-400/25"
            animate={{ rotate: -360 }}
            transition={{ duration: 14, repeat: Infinity, ease: 'linear' }}
          />
          <motion.div
            className="absolute h-40 w-40 rounded-full border border-sky-300/25"
            animate={{ rotate: 360 }}
            transition={{ duration: 8, repeat: Infinity, ease: 'linear' }}
          />

          <div className="absolute inset-0 bg-[repeating-linear-gradient(90deg,rgba(34,211,238,0.06),rgba(34,211,238,0.06)_1px,transparent_1px,transparent_12px)] opacity-30" />
          <motion.div className="absolute h-20 w-20 rounded-full border border-cyan-200/60 bg-cyan-200/10 shadow-[0_0_30px_rgba(34,211,238,0.5)]" animate={{ scale: [0.9, 1.15, 0.9], opacity: [0.8, 1, 0.8] }} transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }} />
          <motion.div className="absolute h-52 w-52 rounded-full border border-cyan-300/15" animate={{ rotate: 360 }} transition={{ duration: 9, repeat: Infinity, ease: 'linear' }} />

          {Array.from({ length: 16 }, (_, index) => {
            const angle = (index / 16) * Math.PI * 2;
            const radius = 95;
            const x = Math.cos(angle) * radius;
            const y = Math.sin(angle) * radius;
            return (
              <motion.span
                key={index}
                className="absolute h-1.5 w-1.5 rounded-full bg-cyan-200 shadow-[0_0_12px_rgba(34,211,238,0.85)]"
                style={{ left: `calc(50% + ${x}px)`, top: `calc(50% + ${y}px)` }}
                animate={{ scale: [0.2, 1.6, 0.2], opacity: [0.35, 1, 0.35] }}
                transition={{ duration: 2.1 + (index % 4) * 0.4, repeat: Infinity, ease: 'easeInOut', delay: index * 0.08 }}
              />
            );
          })}
        </div>

        <div className="grid gap-3">
          <div className="rounded-[1.35rem] border border-cyan-300/10 bg-slate-950/70 p-3">
            <p className="text-[0.64rem] uppercase tracking-[0.35em] text-cyan-300/70">AI confidence</p>
            <p className="mt-2 text-3xl font-semibold text-white">{serverIntelligence?.anomalyScore ?? 92}%</p>
          </div>
          <div className="rounded-[1.35rem] border border-cyan-300/10 bg-slate-950/70 p-3">
            <p className="text-[0.64rem] uppercase tracking-[0.35em] text-cyan-300/70">Current prediction</p>
            <p className="mt-2 text-lg font-semibold text-white">{activeServer?.dangerLabel || 'Stable'}</p>
          </div>
          <div className="rounded-[1.35rem] border border-cyan-300/10 bg-slate-950/70 p-3">
            <p className="text-[0.64rem] uppercase tracking-[0.35em] text-cyan-300/70">Failure probability</p>
            <p className="mt-2 text-lg font-semibold text-white">{activeServer?.probability ?? 14}%</p>
          </div>
          <div className="rounded-[1.35rem] border border-cyan-300/10 bg-slate-950/70 p-3">
            <p className="text-[0.64rem] uppercase tracking-[0.35em] text-cyan-300/70">Next maintenance</p>
            <p className="mt-2 text-lg font-semibold text-white">{serverIntelligence?.maintenanceWindow || 'Next window'}</p>
          </div>
        </div>
      </div>
    </motion.article>
  );
}
