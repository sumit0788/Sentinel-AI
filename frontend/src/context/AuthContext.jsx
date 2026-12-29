import { createContext, useEffect, useMemo, useState } from 'react';
import * as authService from '../services/authService.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = async () => {
    try {
      const profile = await authService.fetchCurrentUser();
      setUser(profile.user || null);
      return profile.user || null;
    } catch (_err) {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Google and GitHub sign-in come back with the token after the #.
    const token = new URLSearchParams(window.location.hash.slice(1)).get('token');
    if (token) {
      authService.setStoredToken(token);
      window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}`);
    }

    refreshUser();
  }, []);

  const logout = async () => {
    await authService.logout().catch(() => {});
    authService.clearStoredToken();
    setUser(null);
    setLoading(false);
  };

  const googleLogin = () => authService.googleLogin();
  const githubLogin = () => authService.githubLogin();
  const loginWithJwt = async (credentials) => {
    const data = await authService.loginWithJwt(credentials);
    setUser(data.user);
    setLoading(false);
    return data.user;
  };
  const signupWithJwt = async (credentials) => {
    const data = await authService.signupWithJwt(credentials);
    setUser(data.user);
    setLoading(false);
    return data.user;
  };

  const contextValue = useMemo(
    () => ({ user, loading, refreshUser, logout, googleLogin, githubLogin, loginWithJwt, signupWithJwt }),
    [user, loading]
  );

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}

export default AuthContext;
