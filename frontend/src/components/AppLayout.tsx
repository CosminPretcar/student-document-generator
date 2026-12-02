import type { PropsWithChildren } from 'react';
import { Link } from 'react-router-dom';

export function AppLayout({ children }: PropsWithChildren) {
  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="site-header__inner">
          <Link className="brand" to="/" aria-label="Student Document Portal home">
            <span className="brand__mark" aria-hidden="true">
              SD
            </span>
            <span className="brand__copy">
              <span className="brand__name">Student Document Portal</span>
              <span className="brand__tagline">Your documents, made simple</span>
            </span>
          </Link>
          <nav aria-label="Main navigation">
            <Link className="header-link" to="/">
              New document
            </Link>
          </nav>
        </div>
      </header>

      <main className="app-main">
        <div className="page-container">{children}</div>
      </main>

      <footer className="site-footer">
        <div className="site-footer__inner">
          <span>Student Document Portal</span>
          <span>Secure, straightforward student documents</span>
        </div>
      </footer>
    </div>
  );
}
