import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../Button';
import { Feedback } from '../Feedback';
import { useAdminAuth } from './AdminAuthContext';

const PAGE_TITLES: Array<[string, string]> = [
  ['/admin/documents/', 'Document details'],
  ['/admin/documents', 'Documents'],
  ['/admin', 'Dashboard'],
];

export function AdminHeader() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { admin, logout } = useAdminAuth();
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const title =
    PAGE_TITLES.find(([path]) =>
      path === '/admin' ? pathname === path : pathname.startsWith(path),
    )?.[1] ?? 'Administration';

  async function signOut() {
    setLogoutError(null);
    try {
      await logout();
      navigate('/admin/login', { replace: true });
    } catch {
      setLogoutError('We could not end the session. Please try again.');
    }
  }

  return (
    <>
      {logoutError && <Feedback variant="error">{logoutError}</Feedback>}
      <header className="admin-header">
        <div>
          <span className="admin-header__eyebrow">Administration</span>
          <h1>{title}</h1>
        </div>
        <div className="admin-header__actions">
          {admin && (
            <span className="admin-authenticated-email" title={admin.email}>
              {admin.email}
            </span>
          )}
          <Button
            type="button"
            variant="secondary"
            className="admin-logout-button"
            onClick={() => void signOut()}
          >
            Log out
          </Button>
          <Link className="admin-header__portal-link" to="/">
            Student portal <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </header>
    </>
  );
}
