import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { AdminLoading, AdminRequestError } from './AdminRequestState';
import { useAdminAuth } from './AdminAuthContext';

export function RequireAdmin() {
  const { status, error, retry } = useAdminAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <AdminLoading label="Checking administrator session…" />;
  }
  if (status === 'error') {
    return <AdminRequestError error={error} onRetry={retry} />;
  }
  if (status === 'unauthenticated') {
    return (
      <Navigate
        to="/admin/login"
        replace
        state={{ from: location }}
      />
    );
  }
  return <Outlet />;
}
