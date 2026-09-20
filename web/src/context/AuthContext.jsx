// Auth context — Phase 5. Holds the JWT + current user, persists the token to
// localStorage, exposes login()/register()/logout(), and restores the session on
// load via GET /auth/me. Registers a 401 handler so an expired token logs out.
import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, tokenStore, setUnauthorizedHandler } from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => tokenStore.get());
  const [loading, setLoading] = useState(true); // true until session restore settles

  const logout = useCallback(() => {
    tokenStore.clear();
    setToken(null);
    setUser(null);
  }, []);

  // Any 401 from the API => drop the session.
  useEffect(() => {
    setUnauthorizedHandler(() => logout());
  }, [logout]);

  // On mount: if we have a token, ask the backend who we are.
  useEffect(() => {
    let alive = true;
    (async () => {
      if (!tokenStore.get()) {
        setLoading(false);
        return;
      }
      try {
        const { user } = await api.me();
        if (alive) setUser(user);
      } catch {
        if (alive) logout();
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [logout]);

  function persist({ token, user }) {
    tokenStore.set(token);
    setToken(token);
    setUser(user);
  }

  const login = useCallback(async (email, password) => {
    persist(await api.login({ email, password }));
  }, []);

  const register = useCallback(async (displayName, email, password) => {
    persist(await api.register({ displayName, email, password }));
  }, []);

  const value = { user, token, loading, isAuthed: !!user, login, register, logout };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>');
  return ctx;
}
