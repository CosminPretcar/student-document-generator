import { Link } from 'react-router-dom';
import { Button } from '../Button';
import { Feedback } from '../Feedback';
import { LoadingSpinner } from '../LoadingSpinner';
import { ApiError } from '../../services/api';

export function AdminRequestError({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry?: () => void;
}) {
  const message =
    error instanceof ApiError
      ? error.status === 403
        ? 'The admin API is disabled. Enable ADMIN_API_ENABLED=true in local development to use this dashboard.'
        : error.message
      : error instanceof Error
        ? error.message
        : 'Something went wrong while loading admin data.';

  return (
    <section className="admin-state-card">
      <Feedback variant="error">{message}</Feedback>
      <div className="admin-state-card__actions">
        {onRetry && (
          <Button type="button" variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        )}
        {error instanceof ApiError && error.status === 404 && (
          <Link className="admin-inline-link" to="/admin/documents">
            Back to documents
          </Link>
        )}
      </div>
    </section>
  );
}

export function AdminLoading({ label = 'Loading administration data…' }: { label?: string }) {
  return (
    <div className="admin-loading">
      <LoadingSpinner label={label} />
    </div>
  );
}
