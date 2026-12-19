import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { UNAUTHORIZED_EVENT, tokenStore } from '../api/client.js';
import { auth } from '../api/endpoints.js';

const AuthContext = createContext(null);

/**
 * Holds the signed-in user. On load, an existing token is checked with /me; an expired
 * token (any 401) clears the session through the UNAUTHORIZED_EVENT from the API client.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(tokenStore.get()));

  useEffect(() => {
    if (!tokenStore.get()) return;
    auth
      .me()
      .then((res) => setUser(res.user))
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const signIn = useCallback(async (request) => {
    const { token, user: signedIn } = await request;
    tokenStore.set(token);
    setUser(signedIn);
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      login: (body) => signIn(auth.login(body)),
      register: (body) => signIn(auth.register(body)),
      logout: () => {
        tokenStore.clear();
        setUser(null);
      },
    }),
    [user, loading, signIn],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** @returns {{ user: object | null, loading: boolean, login: Function, register: Function, logout: Function }} */
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
