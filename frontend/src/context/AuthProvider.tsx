import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { api, SESSION_EXPIRED_EVENT } from '../lib/api';
import {
  AuthContext,
  describeError,
  isSessionInitialized,
  markSessionInitialized,
} from './authStore';
import type {
  AuthResult,
  AuthStatus,
  AuthUser,
  LoginInput,
  RegisterInput,
} from './authStore';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    await Promise.resolve();
    setError(null);
    try {
      const data = await api.get<{ user: AuthUser }>('/api/v1/auth/me');
      setUser((data as any).user);
      setStatus('authenticated');
    } catch (err) {
      setUser(null);
      if (err && typeof err === 'object' && 'status' in err && err.status === 401) {
        setStatus('unauthenticated');
      } else {
        setStatus('error');
        setError(describeError(err));
      }
    }
  }, []);

  useEffect(() => {
    if (isSessionInitialized()) return;
    markSessionInitialized();
    void refresh();
  }, [refresh]);

  // A rejected refresh during background API calls ends the session. Reset auth
  // state so ProtectedRoute redirects to /login instead of leaving a stale shell.
  useEffect(() => {
    const onSessionExpired = () => {
      setUser(null);
      setStatus('unauthenticated');
      setError(null);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
  }, []);

  const register = useCallback(
    async (input: RegisterInput): Promise<AuthResult> => {
      try {
        await api.post('/api/v1/auth/register', input);
        await refresh();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: describeError(err) };
      }
    },
    [refresh],
  );

  const login = useCallback(
    async (input: LoginInput): Promise<AuthResult> => {
      try {
        // A successful login is authoritative. A subsequent /me failure is
        // surfaced through `status`/`error`, not reported as a login failure.
        await api.post('/api/v1/auth/login', input);
      } catch (err) {
        return { ok: false, error: describeError(err) };
      }
      await refresh();
      return { ok: true };
    },
    [refresh],
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/api/v1/auth/logout');
    } catch {
      // Clear local state even if the server call fails.
    } finally {
      setUser(null);
      setStatus('unauthenticated');
      setError(null);
    }
  }, []);

  const value = useMemo(
    () => ({ status, user, error, refresh, register, login, logout }),
    [status, user, error, refresh, register, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
