import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <section className="not-found surface-card">
      <span className="eyebrow">404 · Page not found</span>
      <h1>This page isn’t here.</h1>
      <p>The link may be incorrect, or the page may have moved.</p>
      <Link className="button button--primary" to="/">
        Return to student portal
      </Link>
    </section>
  );
}
