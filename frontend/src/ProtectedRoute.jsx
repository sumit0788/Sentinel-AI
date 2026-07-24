import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './hooks/useAuth';

export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <main className="auth-shell">
        <div className="auth-panel">
          <h1>Sentinel AI</h1>
          <p>Loading dashboard...</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}
