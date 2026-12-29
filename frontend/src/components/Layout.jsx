import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { TelemetryProvider, useTelemetry } from '../context/TelemetryContext.jsx';
import { useAuth } from '../hooks/useAuth.js';
import Tour from './Tour.jsx';

const PAGES = [['/dashboard', 'Live'], ['/forecast', 'Forecast'], ['/decisions', 'Decisions'], ['/parameters', 'Parameters'], ['/lab', 'Lab'], ['/model', 'Model'], ['/how', 'How it works']];

function Status() {
  const { connected, data } = useTelemetry();
  if (!connected) return <span className="status warning"><i aria-hidden="true">▲</i> Reconnecting</span>;
  if (data?.engine.name === 'fallback') return <span className="status warning" title="The Python service is not answering"><i aria-hidden="true">▲</i> Backup model</span>;
  return <span className="status healthy"><i aria-hidden="true">●</i> Live</span>;
}

function Shell() {
  const { data, error } = useTelemetry();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [touring, setTouring] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('sentinel_theme') || 'dark');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('sentinel_theme', theme);
  }, [theme]);

  const signOut = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <div className={touring ? 'app touring' : 'app'}>
      <nav className="nav" aria-label="Main">
        <NavLink to="/dashboard" className="brand">Sentinel</NavLink>
        <div className="nav-pages">
          {PAGES.map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}
        </div>
        <Status />
        <button type="button" className="button primary" disabled={!data} onClick={() => setTouring(true)}>Present</button>
        <button type="button" className="button" title="Light colours suit a bright room or projector" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
          {theme === 'dark' ? 'Light' : 'Dark'}
        </button>
        <button type="button" className="button" title={user?.name} onClick={signOut}>Sign out</button>
      </nav>
      <main>
        {error && <p className="error" role="alert">{error}</p>}
        {data?.servers.length ? <Suspense fallback={<p className="lead">Loading…</p>}><Outlet /></Suspense> : !error && <p className="lead">Connecting to the fleet…</p>}
      </main>
      {touring && <Tour onClose={() => setTouring(false)} />}
    </div>
  );
}

export default function Layout() {
  return <TelemetryProvider><Shell /></TelemetryProvider>;
}
