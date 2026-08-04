import { memo } from 'react';
import { motion } from 'framer-motion';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const ThreatRadarPanel = memo(function ThreatRadarPanel({ telemetry, liveEvents }) {
  return (
    <motion.aside
      className="relative overflow-hidden rounded-[2rem] border border-cyan-300/20 bg-slate-950/40 p-6 shadow-[0_45px_120px_rgba(8,30,79,0.45)] ring-1 ring-cyan-400/10 backdrop-blur-[32px]"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, ease: 'easeOut' }}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(56,189,248,0.18),_transparent_30%),radial-gradient(circle_at_bottom_right,_rgba(168,85,247,0.18),_transparent_30%)] opacity-70" />
      <div className="relative space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.35em] text-cyan-300/70">Live command deck</p>
            <h2 className="mt-3 text-2xl font-semibold text-white">AI threat radar</h2>
          </div>
          <span className="rounded-full border border-cyan-300/25 bg-cyan-400/10 px-3 py-1 text-xs uppercase text-cyan-100">Real-time</span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-[1.5rem] border border-cyan-300/15 bg-slate-950/80 p-4 shadow-[inset_0_0_30px_rgba(34,211,238,0.08)]">
            <p className="text-[0.72rem] uppercase tracking-[0.35em] text-cyan-300/70">Threat index</p>
            <p className="mt-3 text-3xl font-semibold text-white">{telemetry.threatScore}%</p>
            <p className="mt-2 text-sm text-slate-400">Predictive security stress</p>
          </div>
          <div className="rounded-[1.5rem] border border-cyan-300/15 bg-slate-950/80 p-4 shadow-[inset_0_0_30px_rgba(168,85,247,0.08)]">
            <p className="text-[0.72rem] uppercase tracking-[0.35em] text-cyan-300/70">Active alerts</p>
            <p className="mt-3 text-3xl font-semibold text-white">{telemetry.alertCount}</p>
            <p className="mt-2 text-sm text-slate-400">Live intrusion signals</p>
          </div>
        </div>

        <div className="rounded-[1.75rem] border border-cyan-300/15 bg-slate-950/70 p-4 shadow-[inset_0_0_30px_rgba(34,211,238,0.08)]">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.35em] text-cyan-300/70">Threat pulse</p>
              <p className="mt-1 text-sm text-slate-400">Live AI prediction waveform</p>
            </div>
            <span className="text-xs uppercase text-slate-400">Now</span>
          </div>
          <div className="h-36">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={telemetry.lineData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="rainfall" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.8} />
                    <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.08} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(148,163,184,0.08)" vertical={false} horizontal={true} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} width={24} />
                <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid rgba(148,163,184,0.16)', borderRadius: 12 }} formatter={(value) => [`${value}%`, 'Signal']} />
                <Area type="monotone" dataKey="value" stroke="#22d3ee" strokeWidth={2} fill="url(#rainfall)" activeDot={{ r: 5, fill: '#38bdf8' }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-[1.75rem] border border-cyan-300/15 bg-slate-950/70 p-4 shadow-[inset_0_0_30px_rgba(34,211,238,0.08)]">
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-xs uppercase tracking-[0.35em] text-cyan-300/70">Compute load</p>
              <span className="text-xs text-slate-400">Live</span>
            </div>
            <div className="h-32">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={telemetry.barData} margin={{ top: 8, right: 0, left: -10, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="rgba(148,163,184,0.08)" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} width={18} />
                  <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid rgba(148,163,184,0.16)', borderRadius: 12 }} />
                  <Bar dataKey="value" fill="#8b5cf6" radius={[10, 10, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="rounded-[1.75rem] border border-cyan-300/15 bg-slate-950/80 p-4 shadow-[inset_0_0_30px_rgba(168,85,247,0.08)]">
            <p className="text-xs uppercase tracking-[0.35em] text-cyan-300/70">Command queue</p>
            <div className="mt-4 space-y-3 text-sm leading-6 text-slate-300">
              {liveEvents.map((event) => (
                <div key={`${event.time}-${event.label}`} className="rounded-2xl border border-white/5 bg-slate-950/55 px-3 py-2">
                  <p className="text-slate-100">{event.label}</p>
                  <p className="text-xs text-slate-500">{event.time}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </motion.aside>
  );
});

export default ThreatRadarPanel;
