import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  // Set by logoutAll for this page load only; RequireRole reads it to explain the redirect.
  const [signedOutEverywhere, setSignedOutEverywhere] = useState(() => {
    try { return sessionStorage.getItem('ghumo:signed-out-everywhere') === '1'; } catch { return false; }
  });

  const refresh = useCallback(async () => {
    try { setUser(await api.get('/auth/me')); } catch { setUser(null); } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    let ignore = false;
    api.get('/auth/me')
      .then((u) => { if (!ignore) setUser(u); })
      .catch(() => { if (!ignore) setUser(null); })
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, []);

  // The "signed out everywhere" explanation shows on one sign-in page load only.
  const clearSignedOutEverywhere = useCallback(() => {
    try { sessionStorage.removeItem('ghumo:signed-out-everywhere'); } catch { /* private mode */ }
    setSignedOutEverywhere(false);
  }, []);

  const value = useMemo(() => ({
    user,
    loading,
    signedOutEverywhere,
    clearSignedOutEverywhere,
    refresh,
    login: async (email, password) => { const u = await api.post('/auth/login', { email, password }); setUser(u); return u; },
    register: async (data) => { const u = await api.post('/auth/register', data); setUser(u); return u; },
    logout: async () => { try { await api.post('/auth/logout'); } finally { setUser(null); } },
    // Marks the next sign-in page load so RequireRole's redirect can explain what happened.
    logoutAll: async () => {
      await api.post('/auth/logout-all');
      try { sessionStorage.setItem('ghumo:signed-out-everywhere', '1'); } catch { /* private mode */ }
      setSignedOutEverywhere(true);
      setUser(null);
    },
  }), [user, loading, signedOutEverywhere, clearSignedOutEverywhere, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

// eslint-disable-next-line react-refresh/only-export-components
export { homeFor } from './authHelpers';
