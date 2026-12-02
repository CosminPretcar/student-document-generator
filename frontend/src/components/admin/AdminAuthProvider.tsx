import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { ApiError, apiRequest } from '../../services/api';
import {
  AdminAuthContext,
  type AdminAuthStatus,
  type AdminAuthContextValue,
} from './AdminAuthContext';
import type {
  AdminLoginResponse,
  AdminMeResponse,
} from '../../types/auth';

export function AdminAuthProvider({ children }: PropsWithChildren) {
  const [admin, setAdmin] = useState<AdminAuthContextValue['admin']>(null);
  const [status, setStatus] = useState<AdminAuthStatus>('loading');
  const [error, setError] = useState<unknown>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    let active = true;
    apiRequest<AdminMeResponse>('/auth/me')
      .then((response) => {
        if (!active) return;
        if (!response?.admin?.id || !response.admin.email) {
          throw new Error('The server returned invalid administrator information.');
        }
        setAdmin(response.admin);
        setError(null);
        setStatus('authenticated');
      })
      .catch((requestError: unknown) => {
        if (!active) return;
        setAdmin(null);
        if (requestError instanceof ApiError && requestError.status === 401) {
          setError(null);
          setStatus('unauthenticated');
          return;
        }
        setError(requestError);
        setStatus('error');
      });

    return () => {
      active = false;
    };
  }, [refreshVersion]);

  const login = useCallback(async (email: string, password: string) => {
    const response = await apiRequest<AdminLoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (!response?.admin?.id || !response.admin.email) {
      throw new ApiError('The server returned invalid administrator information.', 502);
    }
    setAdmin(response.admin);
    setError(null);
    setStatus('authenticated');
  }, []);

  const logout = useCallback(async () => {
    await apiRequest('/auth/logout', { method: 'POST' });
    setAdmin(null);
    setError(null);
    setStatus('unauthenticated');
  }, []);

  const retry = useCallback(() => {
    setError(null);
    setStatus('loading');
    setRefreshVersion((version) => version + 1);
  }, []);

  const value = useMemo(
    () => ({ admin, status, error, login, logout, retry }),
    [admin, status, error, login, logout, retry],
  );
  return (
    <AdminAuthContext.Provider value={value}>
      {children}
    </AdminAuthContext.Provider>
  );
}
