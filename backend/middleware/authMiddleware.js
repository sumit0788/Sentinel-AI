import { findUserById } from '../services/authService.js';
import { AUTH_TOKEN_COOKIE, verifyAuthToken } from '../services/jwtService.js';

function getBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return null;
  }

  return header.slice('Bearer '.length).trim();
}

export async function authenticate(req, res, next) {
  if (req.isAuthenticated?.() && req.user) {
    return next();
  }

  const token = getBearerToken(req) || req.cookies?.[AUTH_TOKEN_COOKIE];

  if (!token) {
    return res.status(401).json({ success: false, message: 'Sign in with Google or GitHub to continue' });
  }

  let payload;
  try {
    payload = verifyAuthToken(token);
  } catch (_error) {
    return res.status(401).json({ success: false, message: 'Your session expired. Sign in again.' });
  }

  try {
    const user = await findUserById(payload.sub);

    if (!user) {
      return res.status(401).json({ success: false, message: 'Your session expired. Sign in again.' });
    }

    req.user = user;
    req.auth = { type: 'jwt', payload };
    return next();
  } catch (error) {
    console.error('Could not look up the signed-in user:', error.message);
    return res.status(503).json({ success: false, message: 'Accounts are not available right now. Try again shortly.' });
  }
}
