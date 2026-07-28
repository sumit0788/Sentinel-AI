import { useCallback, useMemo } from 'react';
import { motion } from 'framer-motion';
import Particles from '@tsparticles/react';
import { loadFull } from 'tsparticles';

export default function AnimatedBackground() {
  const particlesInit = useCallback(async (engine) => {
    await loadFull(engine);
  }, []);

  const particlesOptions = useMemo(
    () => ({
      fullScreen: { enable: false },
      detectRetina: true,
      fpsLimit: 60,
      background: { color: { value: 'transparent' } },
      particles: {
        number: { value: 110, density: { enable: true, area: 900 } },
        color: { value: ['#22d3ee', '#38bdf8', '#8b5cf6', '#f472b6', '#fde68a'] },
        shape: { type: 'circle' },
        opacity: { value: 0.55, random: { enable: true, minimumValue: 0.22 } },
        size: { value: { min: 1, max: 3 }, random: true },
        move: {
          enable: true,
          speed: 1.4,
          direction: 'none',
          random: true,
          straight: false,
          outModes: { default: 'out' },
          attract: { enable: false }
        },
        links: {
          enable: true,
          distance: 90,
          color: '#67e8f9',
          opacity: 0.15,
          width: 1
        }
      },
      interactivity: {
        detectsOn: 'canvas',
        events: {
          onHover: { enable: true, mode: 'grab' },
          onClick: { enable: true, mode: 'repulse' },
          resize: true
        },
        modes: {
          grab: { distance: 180, links: { opacity: 0.45 } },
          repulse: { distance: 170, duration: 0.4 }
        }
      }
    }),
    []
  );

  const blobs = useMemo(
    () => [
      { id: 1, left: '8%', top: '14%', size: '28rem', color: 'from-cyan-400/35 via-sky-500/15 to-transparent' },
      { id: 2, left: '72%', top: '16%', size: '24rem', color: 'from-fuchsia-500/30 via-violet-500/12 to-transparent' },
      { id: 3, left: '18%', top: '68%', size: '20rem', color: 'from-indigo-500/28 via-sky-400/8 to-transparent' },
      { id: 4, left: '64%', top: '72%', size: '22rem', color: 'from-emerald-400/24 via-cyan-400/8 to-transparent' }
    ],
    []
  );

  const waves = useMemo(
    () => [
      { id: 1, left: '-10%', top: '10%', rotate: '12deg', width: '120%', height: '55%' },
      { id: 2, left: '-8%', top: '28%', rotate: '-14deg', width: '115%', height: '40%' },
      { id: 3, left: '-12%', top: '48%', rotate: '8deg', width: '125%', height: '35%' }
    ],
    []
  );

  const hexagons = useMemo(
    () => [
      { id: 1, left: '12%', top: '22%', size: '4.5rem', delay: 0 },
      { id: 2, left: '82%', top: '24%', size: '3.7rem', delay: 0.8 },
      { id: 3, left: '26%', top: '76%', size: '3.2rem', delay: 1.3 },
      { id: 4, left: '74%', top: '70%', size: '4rem', delay: 2.1 }
    ],
    []
  );

  const streams = useMemo(
    () => [
      { id: 1, from: { x: '16%', y: '25%' }, to: { x: '58%', y: '38%' }, color: 'rgba(34,211,238,0.85)' },
      { id: 2, from: { x: '80%', y: '18%' }, to: { x: '44%', y: '62%' }, color: 'rgba(167,139,250,0.8)' },
      { id: 3, from: { x: '22%', y: '78%' }, to: { x: '74%', y: '48%' }, color: 'rgba(96,165,250,0.8)' }
    ],
    []
  );

  const sparkles = useMemo(
    () => Array.from({ length: 40 }, (_, index) => ({
      id: index,
      left: `${Math.random() * 100}%`,
      top: `${Math.random() * 100}%`,
      size: `${0.4 + Math.random() * 1.8}px`,
      duration: `${1.8 + Math.random() * 2.8}s`,
      delay: `${Math.random() * 2.4}s`
    })),
    []
  );

  const driftingParticles = useMemo(
    () => Array.from({ length: 28 }, (_, index) => ({
      id: index,
      left: `${(index * 37) % 100}%`,
      top: `${(index * 61) % 100}%`,
      size: `${2 + (index % 4)}px`,
      duration: 8 + (index % 7) * 1.5,
      delay: -(index % 6)
    })),
    []
  );

  const globeDots = useMemo(
    () => Array.from({ length: 36 }, (_, index) => {
      const angle = (index / 36) * Math.PI * 2;
      const radiusX = 42 + (index % 6) * 4;
      const radiusY = 30 + (index % 4) * 3;
      return {
        x: Math.cos(angle) * radiusX,
        y: Math.sin(angle) * radiusY * 0.78,
        size: 1.6 + (index % 4) * 0.5,
        delay: index * 0.03
      };
    }),
    []
  );

  const holoRings = useMemo(() => [1, 2, 3, 4], []);

  const scanLines = useMemo(
    () => Array.from({ length: 4 }, (_, index) => ({
      id: index,
      left: `${12 + index * 18}%`,
      duration: 7 + index * 1.3,
      delay: index * 0.9
    })),
    []
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[radial-gradient(circle_at_top_left,_rgba(34,211,238,0.09),_transparent_20%),radial-gradient(circle_at_bottom_right,_rgba(167,139,250,0.12),_transparent_20%)]">
      <motion.div
        className="absolute inset-0"
        animate={{ opacity: [0.8, 1, 0.8] }}
        transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
      />

      <div className="absolute inset-0">
        <Particles id="animated-background" init={particlesInit} options={particlesOptions} />
      </div>

      {scanLines.map((line) => (
        <motion.div
          key={`scan-${line.id}`}
          className="absolute h-[1px] w-[30%] bg-cyan-300/15 blur-sm"
          style={{ left: line.left, top: '8%' }}
          animate={{ x: ['-30%', '130%'] }}
          transition={{ duration: line.duration, repeat: Infinity, ease: 'linear', delay: line.delay }}
        />
      ))}

      {driftingParticles.map((particle) => (
        <motion.span
          key={`drift-${particle.id}`}
          className="absolute rounded-full bg-cyan-200/80 shadow-[0_0_14px_rgba(34,211,238,0.85)]"
          style={{ left: particle.left, top: particle.top, width: particle.size, height: particle.size }}
          animate={{ x: [0, 70, -35, 0], y: [0, -90, -160, -240], opacity: [0, 0.85, 0.5, 0], scale: [0.7, 1.2, 0.9, 0.6] }}
          transition={{ duration: particle.duration, delay: particle.delay, repeat: Infinity, ease: 'linear' }}
        />
      ))}

      <motion.div
        className="absolute inset-0"
        animate={{ rotate: 360 }}
        transition={{ duration: 120, repeat: Infinity, ease: 'linear' }}
      >
        <div className="absolute inset-[-10%] rounded-full border border-cyan-300/10" />
        <div className="absolute inset-[8%] rounded-full border border-fuchsia-400/10" />
        <div className="absolute inset-[16%] rounded-full border border-sky-400/10" />
      </motion.div>

      {blobs.map((blob) => (
        <motion.div
          key={blob.id}
          className={`absolute ${blob.size} rounded-full bg-gradient-to-br ${blob.color} blur-3xl`}
          style={{ left: blob.left, top: blob.top }}
          animate={{ x: [0, 24, -16, 0], y: [0, -16, 12, 0], scale: [1, 1.04, 0.97, 1], opacity: [0.7, 0.95, 0.7] }}
          transition={{ duration: 16 + blob.id, repeat: Infinity, ease: 'easeInOut' }}
        />
      ))}

      <div className="absolute inset-0 overflow-hidden">
        {waves.map((wave) => (
          <motion.div
            key={wave.id}
            className="absolute rounded-full border border-cyan-300/20 bg-gradient-to-r from-cyan-400/10 via-sky-500/5 to-transparent blur-2xl"
            style={{ left: wave.left, top: wave.top, width: wave.width, height: wave.height, rotate: wave.rotate }}
            animate={{ x: [0, 24, -10, 0], y: [0, -12, 12, 0], opacity: [0.3, 0.62, 0.3] }}
            transition={{ duration: 20 + wave.id * 3, repeat: Infinity, ease: 'easeInOut' }}
          />
        ))}
      </div>

      <motion.div
        className="absolute inset-0"
        animate={{ rotateX: [16, 22, 16], rotateZ: [0, -2, 0], scale: [1, 1.02, 1] }}
        transition={{ duration: 24, repeat: Infinity, ease: 'easeInOut' }}
      >
        <div
          className="absolute inset-[-20%] opacity-35"
          style={{
            backgroundImage: 'linear-gradient(rgba(125,211,252,0.16) 1px, transparent 1px), linear-gradient(90deg, rgba(125,211,252,0.14) 1px, transparent 1px)',
            backgroundSize: '140px 140px',
            transform: 'perspective(900px) rotateX(60deg) translateY(30%) scale(1.2)',
            transformOrigin: 'top center'
          }}
        />
      </motion.div>

      <div className="absolute left-1/2 top-1/2 h-[30rem] w-[30rem] -translate-x-1/2 -translate-y-1/2">
        {holoRings.map((ring, index) => (
          <motion.div
            key={`holo-${ring}`}
            className="absolute inset-0 rounded-full border border-cyan-300/15"
            style={{ transform: `scale(${1 - index * 0.08})` }}
            animate={{ rotate: ring % 2 === 0 ? 360 : -360, opacity: [0.25, 0.6, 0.25] }}
            transition={{ duration: 24 + index * 8, repeat: Infinity, ease: 'linear' }}
          />
        ))}
        <motion.div
          className="absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-br from-cyan-300/70 via-sky-300/40 to-transparent shadow-[0_0_60px_rgba(34,211,238,0.45)]"
          animate={{ scale: [0.92, 1.12, 0.92], opacity: [0.75, 1, 0.75] }}
          transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
        />
        {globeDots.map((dot, index) => (
          <motion.div
            key={`${dot.x}-${dot.y}`}
            className="absolute h-1.5 w-1.5 rounded-full bg-cyan-200/80 shadow-[0_0_10px_rgba(34,211,238,0.8)]"
            style={{ left: `calc(50% + ${dot.x}px)`, top: `calc(50% + ${dot.y}px)`, width: `${dot.size}px`, height: `${dot.size}px` }}
            animate={{ scale: [1, 1.4, 1], opacity: [0.65, 1, 0.65] }}
            transition={{ duration: 3.2 + (index % 5), repeat: Infinity, ease: 'easeInOut', delay: dot.delay }}
          />
        ))}
      </div>

      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
        {streams.map((stream) => (
          <line
            key={stream.id}
            x1={stream.from.x}
            y1={stream.from.y}
            x2={stream.to.x}
            y2={stream.to.y}
            stroke={stream.color}
            strokeWidth="0.25"
            strokeDasharray="1.5 1.2"
            opacity="0.55"
          />
        ))}
      </svg>

      {streams.map((stream) => (
        <motion.div
          key={`packet-${stream.id}`}
          className="absolute h-1.5 w-1.5 rounded-full"
          style={{ left: stream.from.x, top: stream.from.y, backgroundColor: stream.color, boxShadow: `0 0 10px ${stream.color}` }}
          animate={{ left: [stream.from.x, stream.to.x, stream.from.x], top: [stream.from.y, stream.to.y, stream.from.y], opacity: [0.2, 1, 0.2] }}
          transition={{ duration: 6 + stream.id, repeat: Infinity, ease: 'easeInOut' }}
        />
      ))}

      <motion.div
        className="absolute inset-x-[-20%] top-[-25%] h-[35rem] w-[140%] rotate-12 bg-gradient-to-r from-transparent via-cyan-300/18 to-transparent blur-3xl"
        animate={{ x: [-300, 300], opacity: [0, 0.25, 0] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
      />

      {hexagons.map((hex) => (
        <motion.div
          key={hex.id}
          className="absolute border border-cyan-300/20 bg-cyan-400/8 backdrop-blur-xl"
          style={{ left: hex.left, top: hex.top, width: hex.size, height: hex.size, clipPath: 'polygon(25% 6%, 75% 6%, 100% 50%, 75% 94%, 25% 94%, 0% 50%)' }}
          animate={{ rotate: [0, 180, 360], y: [0, -10, 0], opacity: [0.5, 0.95, 0.5] }}
          transition={{ duration: 12 + hex.id, repeat: Infinity, ease: 'easeInOut', delay: hex.delay }}
        />
      ))}

      {sparkles.map((sparkle) => (
        <motion.div
          key={sparkle.id}
          className="absolute rounded-full bg-cyan-200/80"
          style={{ left: sparkle.left, top: sparkle.top, width: sparkle.size, height: sparkle.size, boxShadow: '0 0 10px rgba(34,211,238,0.85)' }}
          animate={{ opacity: [0, 1, 0] }}
          transition={{ duration: sparkle.duration, repeat: Infinity, delay: sparkle.delay, ease: 'easeInOut' }}
        />
      ))}
    </div>
  );
}
