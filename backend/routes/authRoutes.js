import express from 'express';
import passport from 'passport';
import { isGithubOAuthConfigured, isGoogleOAuthConfigured } from '../config/passport.js';
import { githubCallback, googleCallback, login, logout, profile, signup } from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = express.Router();
const frontendOrigin = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';

router.get('/me', authenticate, profile);
router.post('/signup', signup);
router.post('/login', login);
router.post('/logout', logout);

router.get('/google', (req, res, next) => {
  if (!isGoogleOAuthConfigured) {
    return res.status(503).json({
      success: false,
      message: 'Google OAuth is not configured. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env.'
    });
  }

  return passport.authenticate('google', { scope: ['profile', 'email'] })(req, res, next);
});

router.get('/github', (req, res, next) => {
  if (!isGithubOAuthConfigured) {
    return res.status(503).json({
      success: false,
      message: 'GitHub OAuth is not configured. Add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in backend/.env.'
    });
  }

  return passport.authenticate('github', { scope: ['user:email'] })(req, res, next);
});

router.get(
  '/google/callback',
  (req, res, next) => {
    if (!isGoogleOAuthConfigured) {
      return res.redirect(`${frontendOrigin}/login?error=google_not_configured`);
    }

    return passport.authenticate('google', {
      failureRedirect: `${frontendOrigin}/login?error=google_auth`,
      session: true
    })(req, res, next);
  },
  googleCallback
);

router.get(
  '/github/callback',
  (req, res, next) => {
    if (!isGithubOAuthConfigured) {
      return res.redirect(`${frontendOrigin}/login?error=github_not_configured`);
    }

    return passport.authenticate('github', {
      failureRedirect: `${frontendOrigin}/login?error=github_auth`,
      session: true
    })(req, res, next);
  },
  githubCallback
);

export default router;
