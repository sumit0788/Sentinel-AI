import express from 'express';
import passport from 'passport';
import {
  finishOAuthLogin,
  getFrontendOrigin,
  githubCallback,
  googleCallback,
  login,
  logout,
  profile,
  signup
} from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = express.Router();

function oauthCallback(provider) {
  return (req, res, next) => {
    const origin = getFrontendOrigin(req);
    passport.authenticate(provider, { session: true }, (error, user) => {
      if (error || !user) {
        if (error) console.error(`${provider} sign-in failed:`, error.message);
        return res.redirect(`${origin}/?error=${provider}_auth`);
      }

      return req.login(user, (loginError) => {
        if (loginError) {
          return next(loginError);
        }

        return finishOAuthLogin(req, res, provider);
      });
    })(req, res, next);
  };
}

router.get('/me', authenticate, profile);
router.post('/signup', signup);
router.post('/login', login);
router.post('/logout', logout);

router.get('/google', (req, res, next) => {
  return passport.authenticate('google', { scope: ['profile', 'email'] })(req, res, next);
});

router.get('/github', (req, res, next) => {
  return passport.authenticate('github', { scope: ['user:email'] })(req, res, next);
});

router.get('/google/callback', oauthCallback('google'), googleCallback);
router.get('/github/callback', oauthCallback('github'), githubCallback);

export default router;
