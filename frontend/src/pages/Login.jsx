import { useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import githubLogo from '../assets/github-logo.png';
import googleLogo from '../assets/google-logo.jpg';

const errorMessages = {
  google_not_configured: 'Google OAuth is not configured in backend/.env.',
  github_not_configured: 'GitHub OAuth is not configured in backend/.env.',
  google_auth: 'Google sign-in failed. Try again.',
  github_auth: 'GitHub sign-in failed. Try again.'
};

export default function Login() {
  const { user, googleLogin, githubLogin, loginWithJwt, signupWithJwt } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState('signin');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [jwtError, setJwtError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const from = location.state?.from?.pathname || '/dashboard';
  const error = searchParams.get('error');

  if (user) {
    return <Navigate to={from} replace />;
  }

  const updateForm = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleJwtSubmit = async (event) => {
    event.preventDefault();
    setJwtError('');
    setSubmitting(true);

    try {
      if (mode === 'signup') {
        await signupWithJwt(form);
      } else {
        await loginWithJwt(form);
      }

      navigate(from, { replace: true });
    } catch (err) {
      setJwtError(err.message || 'JWT authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-shell provider-shell command-login">
      <div className="login-backdrop" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>

      <section className="provider-panel command-panel">
        <div className="provider-copy command-copy">
          <div>
            <p className="eyebrow">Sentinel AI Reliability Command</p>
            <h1>Predict failures before they hit production.</h1>
            <p>
              Sign in with OAuth or your JWT operator account to open live fleet intelligence, Python ML risk signals,
              anomaly drivers, and incident-ready recommendations.
            </p>
          </div>

          <div className="command-stats">
            <div><span>Auth modes</span><strong>3</strong></div>
            <div><span>JWT session</span><strong>7d</strong></div>
            <div><span>ML factors</span><strong>5</strong></div>
            <div><span>Live telemetry</span><strong>24h</strong></div>
          </div>

          <div className="auth-preview-grid command-preview">
            <div>
              <strong>JWT access</strong>
              <span>Email/password accounts issue signed dashboard tokens.</span>
            </div>
            <div>
              <strong>Python ML intelligence</strong>
              <span>CPU, RAM, disk, thermal drift, and errors explain risk.</span>
            </div>
            <div>
              <strong>Incident decisions</strong>
              <span>Prioritize alerts with ETA, root cause, and next action.</span>
            </div>
          </div>
        </div>

        <div className="provider-card command-auth-card">
          <div className="auth-card-head">
            <div>
              <p className="eyebrow">Secure access</p>
              <h2>{mode === 'signup' ? 'Create JWT account' : 'Sign in to command center'}</h2>
            </div>
            <span className="secure-chip">JWT ready</span>
          </div>

          {error ? <div className="error-banner">{errorMessages[error] || 'Sign-in failed. Try again.'}</div> : null}
          {jwtError ? <div className="error-banner">{jwtError}</div> : null}

          <form className="jwt-form" onSubmit={handleJwtSubmit}>
            <div className="mode-toggle" aria-label="JWT authentication mode">
              <button type="button" className={mode === 'signin' ? 'active' : ''} onClick={() => setMode('signin')}>
                Sign in
              </button>
              <button type="button" className={mode === 'signup' ? 'active' : ''} onClick={() => setMode('signup')}>
                Create account
              </button>
            </div>

            {mode === 'signup' ? (
              <label>
                Operator name
                <input
                  type="text"
                  value={form.name}
                  onChange={(event) => updateForm('name', event.target.value)}
                  placeholder="Platform operator"
                  autoComplete="name"
                  required
                />
              </label>
            ) : null}

            <label>
              Email
              <input
                type="email"
                value={form.email}
                onChange={(event) => updateForm('email', event.target.value)}
                placeholder="operator@company.com"
                autoComplete="email"
                required
              />
            </label>

            <label>
              Password
              <input
                type="password"
                value={form.password}
                onChange={(event) => updateForm('password', event.target.value)}
                placeholder="Minimum 8 characters"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                minLength={8}
                required
              />
            </label>

            <button type="submit" className="jwt-submit" disabled={submitting}>
              {submitting ? 'Securing session...' : mode === 'signup' ? 'Create account with JWT' : 'Sign in with JWT'}
            </button>
          </form>

          <div className="auth-divider"><span>or continue with</span></div>

          <div className="provider-actions">
            <button type="button" className="provider-button google" onClick={googleLogin}>
              <span className="provider-mark image-mark">
                <img src={googleLogo} alt="" />
              </span>
              <span>
                <strong>Continue with Google</strong>
                <small>OAuth identity plus JWT dashboard cookie</small>
              </span>
            </button>

            <button type="button" className="provider-button github" onClick={githubLogin}>
              <span className="provider-mark image-mark">
                <img src={githubLogo} alt="" />
              </span>
              <span>
                <strong>Continue with GitHub</strong>
                <small>Repository operator identity</small>
              </span>
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
