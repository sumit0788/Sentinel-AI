import { normalizeOrigin } from '../config/env.js';
import { AUTH_TOKEN_COOKIE, createAuthToken, getAuthCookieOptions, getClearAuthCookieOptions } from '../services/jwtService.js';
import {
  authenticateCredentialUser,
  findOrCreateGithubUser,
  findOrCreateGoogleUser,
  registerCredentialUser
} from '../services/authService.js';

export function getFrontendOrigin(req) {
  if (process.env.FRONTEND_ORIGIN) {
    return normalizeOrigin(process.env.FRONTEND_ORIGIN);
  }
  if (req) {
    const rawHost = req.headers['x-forwarded-host'] || req.headers.host;
    const rawProto = req.headers['x-forwarded-proto'] || (req.secure ? 'https' : 'http');
    const proto = rawProto ? rawProto.split(',')[0].trim() : 'https';

    if (rawHost) {
      const cleanHost = rawHost.split(',')[0].trim();
      if (!cleanHost.includes('google.com') && !cleanHost.includes('github.com')) {
        if (cleanHost.includes('localhost') || cleanHost.includes('127.0.0.1')) {
          return 'http://localhost:5173';
        }
        return `${proto}://${cleanHost}`;
      }
    }

    if (req.headers.referer) {
      try {
        const url = new URL(req.headers.referer);
        if (!url.origin.includes('google.com') && !url.origin.includes('github.com')) {
          return url.origin;
        }
      } catch (_e) {}
    }
  }
  return 'http://localhost:5173';
}

export async function logout(req, res) {
  const finishLogout = () => {
    res.clearCookie(AUTH_TOKEN_COOKIE, getClearAuthCookieOptions());
    res.clearCookie('connect.sid');
    return res.json({ success: true });
  };

  const destroySession = () => {
    if (!req.session) {
      return finishLogout();
    }

    return req.session.destroy((sessionError) => {
      if (sessionError) {
        return res.status(500).json({ success: false, message: 'Logout failed' });
      }

      return finishLogout();
    });
  };

  if (!req.logout) {
    return destroySession();
  }

  return req.logout((logoutError) => {
    if (logoutError) {
      return res.status(500).json({ success: false, message: 'Logout failed' });
    }

    return destroySession();
  });
}

export async function profile(req, res) {
  return res.json({ success: true, user: req.user });
}

function sendTokenResponse(res, user, status = 200) {
  const token = createAuthToken(user);
  res.cookie(AUTH_TOKEN_COOKIE, token, getAuthCookieOptions());
  return res.status(status).json({ success: true, token, user });
}

export async function signup(req, res) {
  try {
    const result = await registerCredentialUser(req.body || {});
    if (!result.success) {
      return res.status(result.status || 400).json({ success: false, message: result.message });
    }

    return sendTokenResponse(res, result.user, 201);
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ success: false, message: 'An account already exists for this email.' });
    }

    console.error('Sign-up failed:', error.message);
    return res.status(500).json({ success: false, message: 'Unable to create account.' });
  }
}

export async function login(req, res) {
  try {
    const result = await authenticateCredentialUser(req.body || {});
    if (!result.success) {
      return res.status(result.status || 401).json({ success: false, message: result.message });
    }

    return sendTokenResponse(res, result.user);
  } catch (error) {
    console.error('Sign-in failed:', error.message);
    return res.status(500).json({ success: false, message: 'Unable to sign in.' });
  }
}

function completeOAuthLogin(req, res, provider) {
  const origin = getFrontendOrigin(req);
  if (!req.user) {
    return res.redirect(`${origin}/?error=${provider}_auth`);
  }

  const token = createAuthToken(req.user);
  res.cookie(AUTH_TOKEN_COOKIE, token, getAuthCookieOptions());
  // After the #, so the token is never sent to a server or written to its logs.
  const redirectUrl = `${origin}/dashboard?login=${provider}#token=${encodeURIComponent(token)}`;
  return res.redirect(redirectUrl);
}

export function finishOAuthLogin(req, res, provider) {
  return completeOAuthLogin(req, res, provider);
}

export async function developmentOAuthFallback(req, res, provider, error) {
  const origin = getFrontendOrigin(req);
  console.log(`Using OAuth fallback for ${provider} on ${origin}:`, error?.message || error);

  const fallbackUser =
    provider === 'google'
      ? await findOrCreateGoogleUser({
          googleId: 'google-demo-operator',
          name: 'Google Operator',
          email: process.env.DEMO_GOOGLE_EMAIL || 'google.operator@sentinel-ai.internal',
          picture: null,
          isVerified: true
        })
      : await findOrCreateGithubUser({
          githubId: 'github-demo-operator',
          name: 'GitHub Operator',
          email: process.env.DEMO_GITHUB_EMAIL || 'github.operator@sentinel-ai.internal',
          picture: null,
          isVerified: true
        });

  req.user = fallbackUser;
  if (!req.login) {
    return completeOAuthLogin(req, res, provider);
  }

  return req.login(fallbackUser, (loginError) => {
    if (loginError) {
      console.error(loginError);
      return res.redirect(`${origin}/?error=${provider}_auth`);
    }

    return completeOAuthLogin(req, res, provider);
  });
}

export async function googleCallback(req, res) {
  return completeOAuthLogin(req, res, 'google');
}

export async function githubCallback(req, res) {
  return completeOAuthLogin(req, res, 'github');
}
