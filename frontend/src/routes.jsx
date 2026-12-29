import { lazy, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';
import Layout from './components/Layout.jsx';
import Landing from './pages/Landing.jsx';
import Login from './pages/Login';
import { useAuth } from './hooks/useAuth';

const Live = lazy(() => import('./pages/Live.jsx'));
const Lab = lazy(() => import('./pages/Lab.jsx'));
const Forecast = lazy(() => import('./pages/Forecast.jsx'));
const Decisions = lazy(() => import('./pages/Decisions.jsx'));
const Parameters = lazy(() => import('./pages/Parameters.jsx'));
const Model = lazy(() => import('./pages/Model.jsx'));
const How = lazy(() => import('./pages/How.jsx'));

function LoginRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return <main className="loading">Loading Sentinel…</main>;
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Login />;
}

export default function AppRoutes() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<LoginRoute />} />
      <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
        <Route path="/dashboard" element={<Live />} />
        <Route path="/forecast" element={<Forecast />} />
        <Route path="/decisions" element={<Decisions />} />
        <Route path="/parameters" element={<Parameters />} />
        <Route path="/lab" element={<Lab />} />
        <Route path="/model" element={<Model />} />
        <Route path="/how" element={<How />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
