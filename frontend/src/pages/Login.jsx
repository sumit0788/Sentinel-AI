import { useContext, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Hall from '../components/Hall.jsx';
import AuthContext from '../context/AuthContext';
import demo, { racksAt } from '../lib/demo.js';

const VIEW = { pos: [-3.6, 1.2, 8.2], look: [0.8, 1.45, 0], shiftX: -0.14 };

// The recorded failure on a loop, behind the form.
function Backdrop() {
  const [frame, setFrame] = useState(14);
  useEffect(() => {
    const timer = setInterval(() => setFrame((f) => (f + 1) % demo.frames.length), 1000);
    return () => clearInterval(timer);
  }, []);
  const racks = useMemo(() => racksAt(frame), [frame]);
  return <Hall racks={racks} view={VIEW} scenery />;
}

export default function Login() {
  const [mode, setMode] = useState('signin');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { googleLogin, githubLogin, loginWithJwt, signupWithJwt } = useContext(AuthContext);
  const navigate = useNavigate();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const error = params.get('error');
    if (!error) return;

    const messages = {
      google_not_configured: 'Google sign-in is not configured. Add GOOGLE_CLIENT_ID to environment variables.',
      github_not_configured: 'GitHub sign-in is not configured. Add GITHUB_CLIENT_ID to environment variables.',
      google_auth: 'Google sign-in could not finish. Please try again or use email sign-in.',
      github_auth: 'GitHub sign-in could not finish. Please try again or use email sign-in.'
    };

    setFormError(messages[error] || 'Sign-in could not finish. Please try again.');
    params.delete('error');
    const nextSearch = params.toString();
    window.history.replaceState({}, '', `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`);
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
      const message = String(error.message || '').toLowerCase();

      if (mode === 'signup' && message.includes('already') && message.includes('exist')) {
        setMode('signin');
        setFormError('This email is registered. Sign in using your email and password.');
        return;
      }

      setFormError(error.message || 'Unable to sign in. Please verify your email and password.');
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
      setFormError(error.message || 'Unable to start sign-in.');
    }
  };

  const signingUp = mode === 'signup';

  return (
    <main className="login dark">
      <Backdrop />
      <div className="login-intro">
        <Link to="/" className="brand">Sentinel</Link>
        <h1>Step into the hall.</h1>
        <p>Six servers are running. Break one and see if the model catches it.</p>
      </div>
      <div className="login-form">
        <h2>{signingUp ? 'Create your account' : 'Sign in'}</h2>
        <div className="login-providers">
          <button type="button" className="button" onClick={() => handleOAuthLogin(googleLogin)}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M23.2 12.1c0-.8-.1-1.6-.2-2.4H12v4.5h6.3c-.3 1.8-1.5 3.2-3.2 4v3.3h5.2c3-2.8 4.7-6.8 4.7-9.4z" fill="#4285F4" />
                  <path d="M12 24c3.2 0 5.8-1 7.7-2.7l-5.2-3.3c-1.4.9-3.2 1.4-5.1 1.4-3.9 0-7.2-2.6-8.4-6.2H.6v3.9C2.6 20.8 7 24 12 24z" fill="#34A853" />
                  <path d="M3.6 14.2c-.2-.6-.4-1.2-.4-1.8s.1-1.2.4-1.8V6.7H.6A12 12 0 0 0 0 12c0 1.9.5 3.8 1.6 5.3l3-3.1z" fill="#FBBC05" />
                  <path d="M12 4.8c2 0 3.7.7 4.9 2.1l3.7-3.7C17.8.9 15.2 0 12 0 7 0 2.6 3.2.6 8.3l3 3.1C4.8 7.5 8.1 4.8 12 4.8z" fill="#EA4335" />
                </svg>
            Google
          </button>
          <button type="button" className="button" onClick={() => handleOAuthLogin(githubLogin)}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
                  <path d="M12 .5C5.7.5.5 5.7.5 12c0 5.1 3.3 9.4 7.9 10.9.6.1.8-.3.8-.6v-2.2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.2-1.7-1.2-1.7-1-.7.1-.7.1-.7 1.1.1 1.7 1.1 1.7 1.1 1 .1 1.6.7 1.9 1.2.1-.8.4-1.3.7-1.6-2.7-.3-5.5-1.4-5.5-6.4 0-1.4.5-2.5 1.2-3.4-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.4 1.2.9-.2 1.9-.3 2.8-.3s1.9.1 2.8.3c2.4-1.5 3.4-1.2 3.4-1.2.6 1.6.2 2.8.1 3.1.8.9 1.2 2 1.2 3.4 0 5-2.8 6.1-5.5 6.4.4.3.8 1 .8 2.1v3.1c0 .3.2.7.8.6 4.6-1.5 7.9-5.8 7.9-10.9C23.5 5.7 18.3.5 12 .5z" />
                </svg>
            GitHub
          </button>
        </div>
        <p className="login-or">or use your email</p>
        <form onSubmit={handleSubmit}>
          {signingUp && (
            <label>
              Name
              <input type="text" value={form.name} onChange={updateField('name')} autoComplete="name" minLength={2} required />
            </label>
          )}
          <label>
            Email
            <input type="email" value={form.email} onChange={updateField('email')} autoComplete="email" required />
          </label>
          <label>
            Password
            <input type="password" value={form.password} onChange={updateField('password')} autoComplete={signingUp ? 'new-password' : 'current-password'} minLength={8} aria-describedby="password-hint" required />
            <small id="password-hint">At least 8 characters</small>
          </label>
          {formError && <p role="alert" className="error">{formError}</p>}
          <button type="submit" className="button primary" disabled={isSubmitting}>
            {isSubmitting ? 'One moment…' : signingUp ? 'Create account' : 'Sign in'}
          </button>
        </form>
        <p className="login-switch">
          {signingUp ? 'Already have an account?' : 'New here?'}{' '}
          <button type="button" onClick={() => switchMode(signingUp ? 'signin' : 'signup')}>
            {signingUp ? 'Sign in' : 'Create an account'}
          </button>
        </p>
      </div>
    </main>
  );
}
