import { useRef, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../../components/Button';
import { Feedback } from '../../components/Feedback';
import { AdminLoading } from '../../components/admin/AdminRequestState';
import { useAdminAuth } from '../../components/admin/AdminAuthContext';
import { ApiError } from '../../services/api';

interface LoginErrors {
  email?: string;
  password?: string;
}

function requestedAdminPath(state: unknown): string {
  if (!state || typeof state !== 'object' || !('from' in state)) return '/admin';
  const from = state.from;
  if (!from || typeof from !== 'object' || !('pathname' in from)) return '/admin';
  const pathname = from.pathname;
  if (
    typeof pathname !== 'string' ||
    !pathname.startsWith('/admin') ||
    pathname === '/admin/login'
  ) {
    return '/admin';
  }
  const search =
    'search' in from && typeof from.search === 'string' ? from.search : '';
  const hash = 'hash' in from && typeof from.hash === 'string' ? from.hash : '';
  return `${pathname}${search}${hash}`;
}

export function AdminLoginPage() {
  const { status, error: sessionError, login, retry } = useAdminAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<LoginErrors>({});
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const requestInProgress = useRef(false);
  const returnTo = requestedAdminPath(location.state);

  if (status === 'loading') {
    return <AdminLoading label="Checking administrator session…" />;
  }
  if (status === 'authenticated') {
    return <Navigate to={returnTo} replace />;
  }
  if (status === 'error') {
    return (
      <div className="admin-login-page">
        <section className="admin-login-card">
          <Feedback variant="error">
            We couldn’t verify the administrator session. Check the connection and try again.
          </Feedback>
          <Button type="button" variant="secondary" onClick={retry}>
            Try again
          </Button>
          {sessionError instanceof ApiError && (
            <p className="admin-login-hint">{sessionError.message}</p>
          )}
        </section>
      </div>
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestInProgress.current) return;

    const nextErrors: LoginErrors = {};
    const normalizedEmail = email.trim();
    if (!normalizedEmail) nextErrors.email = 'Enter your email address.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      nextErrors.email = 'Enter a valid email address.';
    }
    if (!password) nextErrors.password = 'Enter your password.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    requestInProgress.current = true;
    setIsSubmitting(true);
    setLoginError(null);
    try {
      await login(normalizedEmail, password);
      navigate(returnTo, { replace: true });
    } catch (requestError) {
      setLoginError(
        requestError instanceof ApiError
          ? requestError.message
          : 'Unable to sign in. Please try again.',
      );
    } finally {
      requestInProgress.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <div className="admin-login-page">
      <section className="admin-login-card" aria-labelledby="admin-login-title">
        <div className="admin-login-brand">
          <span className="admin-brand__mark" aria-hidden="true">SD</span>
          <span>Student Document Portal</span>
        </div>
        <span className="admin-eyebrow">Administrator access</span>
        <h1 id="admin-login-title">Sign in to your workspace</h1>
        <p className="admin-login-description">
          Use your administrator account to manage signed student documents.
        </p>

        {loginError && <Feedback variant="error">{loginError}</Feedback>}

        <form className="admin-login-form" noValidate onSubmit={submit}>
          <div className="admin-filter-field">
            <label htmlFor="admin-login-email">Email address</label>
            <input
              id="admin-login-email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => {
                setEmail(event.currentTarget.value);
                setErrors((current) => ({ ...current, email: undefined }));
                setLoginError(null);
              }}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'admin-login-email-error' : undefined}
            />
            {errors.email && (
              <span className="field-error" id="admin-login-email-error">
                {errors.email}
              </span>
            )}
          </div>
          <div className="admin-filter-field">
            <label htmlFor="admin-login-password">Password</label>
            <input
              id="admin-login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => {
                setPassword(event.currentTarget.value);
                setErrors((current) => ({ ...current, password: undefined }));
                setLoginError(null);
              }}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'admin-login-password-error' : undefined}
            />
            {errors.password && (
              <span className="field-error" id="admin-login-password-error">
                {errors.password}
              </span>
            )}
          </div>
          <Button type="submit" className="admin-login-submit" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <span className="button-spinner" aria-hidden="true" />
                Signing in…
              </>
            ) : (
              'Sign in'
            )}
          </Button>
        </form>
        <p className="admin-login-hint">
          Administrator access is restricted to authorized accounts.
        </p>
      </section>
    </div>
  );
}
