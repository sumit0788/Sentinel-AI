import { useContext, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import AnimatedBackground from '../components/AnimatedBackground';
import AuthContext from '../context/AuthContext';

export default function Login() {
  const [mode, setMode] = useState('signin');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { googleLogin, githubLogin, loginWithJwt, signupWithJwt } = useContext(AuthContext);
  const navigate = useNavigate();
  const [telemetry, setTelemetry] = useState({
    threatScore: 74,
    cpu: 55,
    ram: 63,
    network: 28,
    alertCount: 11,
    anomalyRate: 9,
    lineData: [
      { name: '00:00', value: 58 },
      { name: '00:15', value: 64 },
      { name: '00:30', value: 52 },
      { name: '00:45', value: 68 },
      { name: '01:00', value: 72 }
    ],
    barData: [
      { name: 'CPU', value: 55 },
      { name: 'RAM', value: 63 },
      { name: 'Net', value: 28 }
    ]
  });

  const liveEvents = useMemo(
    () => [
      { label: 'AI core stabilized', timestamp: '00:01' },
      { label: 'Threat vector analyzed', timestamp: '00:04' },
      { label: 'Adaptive shield boosted', timestamp: '00:09' },
      { label: 'Predictive model engaged', timestamp: '00:16' }
    ],
    []
  );

  useEffect(() => {
    const interval = window.setInterval(() => {
      setTelemetry((current) => {
        const nextValue = (value, min, max) => Math.round(Math.min(max, Math.max(min, value + (Math.random() * 12 - 6))));
        const nextLine = Math.round(Math.min(100, Math.max(18, current.lineData[current.lineData.length - 1].value + (Math.random() * 18 - 9))));
        return {
          threatScore: nextValue(current.threatScore, 42, 98),
          cpu: nextValue(current.cpu, 22, 94),
          ram: nextValue(current.ram, 20, 92),
          network: nextValue(current.network, 10, 84),
          alertCount: nextValue(current.alertCount, 4, 18),
          anomalyRate: nextValue(current.anomalyRate, 2, 22),
          lineData: [...current.lineData.slice(1), { name: `${new Date().getSeconds()}`, value: nextLine }],
          barData: [
            { name: 'CPU', value: nextValue(current.cpu, 22, 94) },
            { name: 'RAM', value: nextValue(current.ram, 20, 92) },
            { name: 'Net', value: nextValue(current.network, 10, 84) }
          ]
        };
      });
    }, 2200);

    return () => window.clearInterval(interval);
  }, []);

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');
    setIsSubmitting(true);

    try {
      if (mode === 'signup') {
        await signupWithJwt(form);
      } else {
        await loginWithJwt(form);
      }
      navigate('/dashboard', { replace: true });
    } catch (error) {
      setFormError(error.message || 'Unable to sign in. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setFormError('');
  };

  const handleOAuthLogin = async (providerLogin) => {
    setFormError('');
    try {
      await providerLogin();
    } catch (error) {
      setFormError(error.message || 'Unable to start sign-in. Please try again.');
    }
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#0B1120] text-slate-100">
      <AnimatedBackground />

      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(56,189,248,0.18),_transparent_25%),radial-gradient(circle_at_bottom_right,_rgba(168,85,247,0.18),_transparent_20%),linear-gradient(180deg,_#060a18_0%,_#0B1120_100%)]" />

      <div className="absolute left-16 top-20 h-72 w-72 rounded-full bg-cyan-500/20 blur-3xl opacity-70 animate-blob-1" />
      <div className="absolute right-20 top-32 h-72 w-72 rounded-full bg-fuchsia-500/20 blur-3xl opacity-70 animate-blob-2" />
      <div className="absolute left-1/2 bottom-12 h-72 w-72 -translate-x-1/2 rounded-full bg-indigo-500/20 blur-3xl opacity-70 animate-blob-3" />

      <div className="relative z-20 flex min-h-screen items-center justify-center px-6 py-10">
        <div className="grid w-full max-w-7xl gap-8 xl:grid-cols-[1.4fr_0.9fr]">
          <motion.div
            className="relative w-full overflow-hidden rounded-[2rem] border border-cyan-300/20 bg-white/5 p-8 shadow-[0_45px_120px_rgba(8,30,79,0.45)] ring-1 ring-cyan-400/10 backdrop-blur-[32px]"
            animate={{ y: [0, -8, 0] }}
            transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
          >
          <div className="pointer-events-none absolute inset-0 rounded-[2rem] border border-cyan-400/30 shadow-[0_0_60px_rgba(34,211,238,0.22)]" />
          <motion.div
            className="pointer-events-none absolute inset-x-10 top-6 h-14 rounded-full bg-cyan-400/10 blur-3xl opacity-90"
            animate={{ opacity: [0.75, 0.92, 0.75], scale: [1, 1.05, 1] }}
            transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
          />
          <div className="pointer-events-none absolute inset-x-8 top-0 h-1 rounded-full bg-gradient-to-r from-cyan-300 via-sky-400 to-violet-400 blur-xl opacity-70" />
          <div className="pointer-events-none absolute inset-x-10 inset-y-10 bg-white/5 blur-xl" />
          <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(0deg,rgba(56,189,248,0.08),rgba(56,189,248,0.08)_1px,transparent_1px,transparent_22px),repeating-linear-gradient(90deg,rgba(255,255,255,0.06),rgba(255,255,255,0.06)_1px,transparent_1px,transparent_22px)] opacity-30 animate-pulse" />
          <div className="pointer-events-none absolute left-0 top-0 h-24 w-1/2 rounded-br-[3rem] bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute right-0 bottom-0 h-14 w-2/3 rounded-tl-[3rem] bg-cyan-200/5 blur-2xl opacity-90" />
          <div className="relative space-y-6">
            <div className="space-y-3 rounded-[1.75rem] border border-cyan-400/20 bg-slate-950/15 p-5 shadow-[inset_0_0_40px_rgba(14,165,233,0.08)]">
              <div className="flex items-center justify-between rounded-2xl border border-cyan-300/20 bg-slate-950/30 px-4 py-3 text-xs uppercase tracking-[0.35em] text-cyan-200 shadow-[0_0_24px_rgba(56,189,248,0.12)]">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_16px_rgba(34,197,94,0.5)]" />
                  Sentinel AI
                </div>
                <span className="text-slate-400">Secure access</span>
              </div>
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-white">{mode === 'signup' ? 'Create your account' : 'Welcome back'}</h1>
                <p className="mt-1 text-sm leading-6 text-slate-400">{mode === 'signup' ? 'Set up your secure workspace access in a few seconds.' : 'Sign in to view your workspace and security insights.'}</p>
              </div>
            </div>
            <button onClick={() => handleOAuthLogin(googleLogin)} type="button" className="group flex w-full items-center justify-between gap-4 rounded-[1.75rem] border border-cyan-300/25 bg-slate-950/35 px-5 py-4 text-left text-slate-100 shadow-[0_18px_90px_rgba(56,189,248,0.12)] transition duration-300 hover:-translate-y-0.5 hover:border-cyan-300/60 hover:bg-slate-900/45 hover:shadow-[0_24px_120px_rgba(56,189,248,0.24)] focus:outline-none focus:ring-2 focus:ring-cyan-300/40">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-950 shadow-sm">
                  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M23.2 12.1c0-.8-.1-1.6-.2-2.4H12v4.5h6.3c-.3 1.8-1.5 3.2-3.2 4v3.3h5.2c3-2.8 4.7-6.8 4.7-9.4z" fill="#4285F4" />
                    <path d="M12 24c3.2 0 5.8-1 7.7-2.7l-5.2-3.3c-1.4.9-3.2 1.4-5.1 1.4-3.9 0-7.2-2.6-8.4-6.2H.6v3.9C2.6 20.8 7 24 12 24z" fill="#34A853" />
                    <path d="M3.6 14.2c-.2-.6-.4-1.2-.4-1.8s.1-1.2.4-1.8V6.7H.6A12 12 0 0 0 0 12c0 1.9.5 3.8 1.6 5.3l3-3.1z" fill="#FBBC05" />
                    <path d="M12 4.8c2 0 3.7.7 4.9 2.1l3.7-3.7C17.8.9 15.2 0 12 0 7 0 2.6 3.2.6 8.3l3 3.1C4.8 7.5 8.1 4.8 12 4.8z" fill="#EA4335" />
                  </svg>
                </span>
              <span className="flex-1">
                  <span className="block text-sm font-semibold leading-6">Continue with Google</span>
                  <span className="block text-xs text-slate-400">Sign in securely with Google</span>
                </span>
              </button>

              <button onClick={() => handleOAuthLogin(githubLogin)} type="button" className="group flex w-full items-center justify-between gap-4 rounded-[1.75rem] border border-cyan-300/25 bg-slate-950/35 px-5 py-4 text-left text-slate-100 shadow-[0_18px_90px_rgba(56,189,248,0.12)] transition duration-300 hover:-translate-y-0.5 hover:border-cyan-300/60 hover:bg-slate-950/35 hover:shadow-[0_24px_120px_rgba(56,189,248,0.24)] focus:outline-none focus:ring-2 focus:ring-cyan-300/40">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-950 text-white shadow-[0_12px_50px_rgba(15,23,42,0.65)]">
                  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                    <path d="M12 .5C5.7.5.5 5.7.5 12c0 5.1 3.3 9.4 7.9 10.9.6.1.8-.3.8-.6v-2.2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.2-1.7-1.2-1.7-1-.7.1-.7.1-.7 1.1.1 1.7 1.1 1.7 1.1 1 .1 1.6.7 1.9 1.2.1-.8.4-1.3.7-1.6-2.7-.3-5.5-1.4-5.5-6.4 0-1.4.5-2.5 1.2-3.4-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.4 1.2.9-.2 1.9-.3 2.8-.3s1.9.1 2.8.3c2.4-1.5 3.4-1.2 3.4-1.2.6 1.6.2 2.8.1 3.1.8.9 1.2 2 1.2 3.4 0 5-2.8 6.1-5.5 6.4.4.3.8 1 .8 2.1v3.1c0 .3.2.7.8.6 4.6-1.5 7.9-5.8 7.9-10.9C23.5 5.7 18.3.5 12 .5z" />
                  </svg>
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-semibold leading-6">Continue with GitHub</span>
                  <span className="block text-xs text-slate-400">Sign in securely with GitHub</span>
                </span>
              </button>
            <div className="flex items-center justify-center gap-3 text-xs uppercase tracking-[0.35em] text-slate-500">
              <span className="h-px w-14 bg-white/10" />
              or
              <span className="h-px w-14 bg-white/10" />
            </div>

            <form className="space-y-4" onSubmit={handleSubmit}>
              <div className="grid grid-cols-2 rounded-2xl border border-white/10 bg-slate-950/35 p-1 text-sm font-medium">
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className={`rounded-xl px-3 py-2 transition ${mode === 'signin' ? 'bg-cyan-400/20 text-cyan-100 shadow-sm' : 'text-slate-400 hover:text-slate-200'}`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`rounded-xl px-3 py-2 transition ${mode === 'signup' ? 'bg-cyan-400/20 text-cyan-100 shadow-sm' : 'text-slate-400 hover:text-slate-200'}`}
                >
                  Create account
                </button>
              </div>

              {mode === 'signup' && (
                <label className="block text-sm font-medium text-slate-300">
                  Name
                  <input
                    type="text"
                    value={form.name}
                    onChange={updateField('name')}
                    className="mt-3 w-full rounded-[1.5rem] border border-white/10 bg-slate-950/70 px-4 py-4 text-sm text-slate-100 outline-none transition duration-300 placeholder:text-slate-500 focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
                    placeholder="Your name"
                    autoComplete="name"
                    minLength={2}
                    required
                  />
                </label>
              )}

              <label className="block text-sm font-medium text-slate-300">
                Email
                <input
                  type="email"
                  value={form.email}
                  onChange={updateField('email')}
                  className="mt-3 w-full rounded-[1.5rem] border border-white/10 bg-slate-950/70 px-4 py-4 text-sm text-slate-100 outline-none transition duration-300 placeholder:text-slate-500 focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
                  placeholder="operator@company.com"
                  autoComplete="email"
                  required
                />
              </label>

              <label className="block text-sm font-medium text-slate-300">
                Password
                <input
                  type="password"
                  value={form.password}
                  onChange={updateField('password')}
                  className="mt-3 w-full rounded-[1.5rem] border border-white/10 bg-slate-950/70 px-4 py-4 text-sm text-slate-100 outline-none transition duration-300 placeholder:text-slate-500 focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
                  placeholder="Minimum 8 characters"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  minLength={8}
                  required
                />
              </label>

              {formError && (
                <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
                  {formError}
                </p>
              )}

              <motion.button
                type="submit"
                disabled={isSubmitting}
                whileHover={{ y: -2, scale: 1.01 }}
                className="inline-flex w-full items-center justify-center rounded-[1.5rem] bg-gradient-to-r from-cyan-400 via-slate-200 to-fuchsia-500 px-6 py-4 text-sm font-semibold text-slate-950 transition duration-300 hover:shadow-[0_25px_80px_rgba(56,189,248,0.34)] focus:outline-none focus:ring-2 focus:ring-cyan-400/30 disabled:cursor-not-allowed disabled:opacity-70"
                animate={{ boxShadow: ['0_20px_60px_rgba(56,189,248,0.22)', '0_28px_80px_rgba(56,189,248,0.34)', '0_20px_60px_rgba(56,189,248,0.22)'] }}
                transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
              >
                {isSubmitting ? (mode === 'signup' ? 'Creating account...' : 'Signing in...') : (mode === 'signup' ? 'Create account' : 'Sign in')}
              </motion.button>
              <p className="text-center text-xs text-slate-500">
                {mode === 'signup' ? 'Already have an account? ' : 'New to Sentinel AI? '}
                <button type="button" onClick={() => switchMode(mode === 'signup' ? 'signin' : 'signup')} className="font-medium text-cyan-300 transition hover:text-cyan-100">
                  {mode === 'signup' ? 'Sign in' : 'Create an account'}
                </button>
              </p>
            </form>
          </div>
          </motion.div>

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
                      <div key={event.timestamp} className="rounded-2xl border border-white/5 bg-slate-950/55 px-3 py-2">
                        <p className="text-slate-100">{event.label}</p>
                        <p className="text-xs text-slate-500">{event.timestamp}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </motion.aside>
        </div>
      </div>
    </main>
  );
}
