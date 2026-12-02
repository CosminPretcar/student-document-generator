import { createContext, useContext } from 'react';
import type { AdminIdentity } from '../../types/auth';

export type AdminAuthStatus =
  | 'loading'
  | 'authenticated'
  | 'unauthenticated'
  | 'error';

export interface AdminAuthContextValue {
  admin: AdminIdentity | null;
  status: AdminAuthStatus;
  error: unknown;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  retry: () => void;
}

export const AdminAuthContext = createContext<AdminAuthContextValue | undefined>(
  undefined,
);

export function useAdminAuth(): AdminAuthContextValue {
  const context = useContext(AdminAuthContext);
  if (!context) {
    throw new Error('useAdminAuth must be used inside AdminAuthProvider');
  }
  return context;
}
