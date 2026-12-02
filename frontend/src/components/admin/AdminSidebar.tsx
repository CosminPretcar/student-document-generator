import { NavLink } from 'react-router-dom';

export function AdminSidebar() {
  return (
    <aside className="admin-sidebar">
      <NavLink className="admin-brand" to="/admin" end>
        <span className="admin-brand__mark" aria-hidden="true">
          SD
        </span>
        <span>
          <strong>Student Document</strong>
          <small>Administration</small>
        </span>
      </NavLink>

      <nav className="admin-nav" aria-label="Administration navigation">
        <NavLink
          to="/admin"
          end
          className={({ isActive }) =>
            `admin-nav__link${isActive ? ' admin-nav__link--active' : ''}`
          }
        >
          <span aria-hidden="true">▦</span>
          Dashboard
        </NavLink>
        <NavLink
          to="/admin/documents"
          className={({ isActive }) =>
            `admin-nav__link${isActive ? ' admin-nav__link--active' : ''}`
          }
        >
          <span aria-hidden="true">▤</span>
          Documents
        </NavLink>
      </nav>

      <div className="admin-sidebar__footer">
        <span className="admin-sidebar__footer-mark" aria-hidden="true">
          SD
        </span>
        <span>
          <strong>Student Document Portal</strong>
          <small>Admin workspace</small>
        </span>
      </div>
    </aside>
  );
}
