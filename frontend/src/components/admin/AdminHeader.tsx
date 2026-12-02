import { Link, useLocation } from 'react-router-dom';

const PAGE_TITLES: Array<[string, string]> = [
  ['/admin/documents/', 'Document details'],
  ['/admin/documents', 'Documents'],
  ['/admin', 'Dashboard'],
];

export function AdminHeader() {
  const { pathname } = useLocation();
  const title =
    PAGE_TITLES.find(([path]) =>
      path === '/admin' ? pathname === path : pathname.startsWith(path),
    )?.[1] ?? 'Administration';

  return (
    <header className="admin-header">
      <div>
        <span className="admin-header__eyebrow">Administration</span>
        <h1>{title}</h1>
      </div>
      <Link className="admin-header__portal-link" to="/">
        Student portal <span aria-hidden="true">↗</span>
      </Link>
    </header>
  );
}
