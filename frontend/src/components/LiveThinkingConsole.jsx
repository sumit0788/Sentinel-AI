import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';

export default function LiveThinkingConsole({ activeServer, threatScore = 0 }) {
  const steps = useMemo(
    () => [
      { label: 'analyzing telemetry', detail: `${activeServer?.name || 'Selected asset'} stream locked.` },
      { label: 'checking memory', detail: `RAM pressure ${activeServer?.ram ?? 0}% with CPU ${activeServer?.cpu ?? 0}%.` },
      { label: 'predicting failure', detail: `Threat pulse recalculated at ${threatScore}%.` },
      { label: 'mapping blast radius', detail: `${activeServer?.role || 'Service'} dependency graph under review.` },
      { label: 'recommendation generated', detail: activeServer?.recommendation || 'Reduce load and continue monitoring.' }
    ],
    [activeServer, threatScore]
  );

  const [index, setIndex] = useState(0);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setIndex((current) => (current + 1) % steps.length);
    }, 1800);

    return () => window.clearInterval(interval);
  }, [steps.length]);

  const visibleSteps = steps.map((step, stepIndex) => {
    const hasPassed = stepIndex < index;
    const isActive = stepIndex === index;

    return {
      ...step,
      state: isActive ? 'active' : hasPassed ? 'complete' : 'queued'
    };
  });

  return (
    <motion.section
      className="live-thinking-card relative overflow-hidden rounded-[2rem] border border-cyan-300/20 bg-slate-950/45 p-5 shadow-[0_26px_90px_rgba(8,30,79,0.38)] backdrop-blur-[26px]"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.9, ease: 'easeOut' }}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_left,_rgba(34,211,238,0.18),_transparent_22%),radial-gradient(circle_at_right,_rgba(168,85,247,0.18),_transparent_22%)] opacity-80" />
      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[0.68rem] uppercase tracking-[0.42em] text-cyan-300/70">AI live thinking</p>
          <h2 className="mt-2 text-xl font-semibold text-white sm:text-2xl">Predictive reasoning loop</h2>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 text-[0.68rem] uppercase tracking-[0.3em] text-emerald-200">
          <span className="h-2 w-2 rounded-full bg-emerald-300 shadow-[0_0_12px_rgba(74,222,128,0.9)]" />
          live
        </div>
      </div>

      <div className="relative mt-4 rounded-[1.4rem] border border-cyan-300/15 bg-slate-950/65 p-4 font-mono">
        <div className="mb-3 flex items-center gap-2 text-[0.62rem] uppercase tracking-[0.35em] text-slate-400">
          <span className="h-2 w-2 rounded-full bg-rose-400" />
          <span className="h-2 w-2 rounded-full bg-amber-400" />
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
        </div>
        <div className="live-thinking-stream">
          {visibleSteps.map((step, stepIndex) => (
            <div key={step.label} className={`live-thinking-row ${step.state}`}>
              <span className="live-thinking-caret">{step.state === 'complete' ? 'ok' : step.state === 'active' ? '>' : '--'}</span>
              <div>
                <motion.strong
                  animate={step.state === 'active' ? { opacity: [0.72, 1, 0.72] } : { opacity: 1 }}
                  transition={{ duration: 1.4, repeat: step.state === 'active' ? Infinity : 0, ease: 'easeInOut' }}
                >
                  {step.label}
                </motion.strong>
                <p>{step.detail}</p>
              </div>
              <span className="live-thinking-code">0{stepIndex + 1}</span>
            </div>
          ))}
        </div>
      </div>
    </motion.section>
  );
}
