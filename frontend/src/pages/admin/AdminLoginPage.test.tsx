import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminAuthProvider } from '../../components/admin/AdminAuthProvider';
import { useAdminAuth } from '../../components/admin/AdminAuthContext';
import { RequireAdmin } from '../../components/admin/RequireAdmin';
import { ApiError, apiRequest } from '../../services/api';
import { AdminLoginPage } from './AdminLoginPage';

vi.mock('../../services/api', () => ({
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
    }
  },
  apiRequest: vi.fn(),
  apiBlob: vi.fn(),
}));

const apiRequestMock = vi.mocked(apiRequest);
const administrator = { id: 'admin-1', email: 'admin@example.com' };

function ProtectedPage() {
  const { logout } = useAdminAuth();
  const location = useLocation();
  return (
    <main>
      <h1>Administrator workspace</h1>
      <p data-testid="current-location">
        {location.pathname}{location.search}
      </p>
      <button type="button" onClick={() => void logout()}>
        Log out
      </button>
    </main>
  );
}

function renderAuthRoutes(initialEntry: string) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AdminAuthProvider>
        <Routes>
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route element={<RequireAdmin />}>
            <Route path="/admin/*" element={<ProtectedPage />} />
          </Route>
        </Routes>
      </AdminAuthProvider>
    </MemoryRouter>,
  );
}

describe('admin authentication routes', () => {
  beforeEach(() => {
    apiRequestMock.mockReset();
  });

  it('checks the cookie session after loading and renders the protected route', async () => {
    apiRequestMock.mockResolvedValue({ admin: administrator } as never);
    renderAuthRoutes('/admin/documents');

    expect(await screen.findByRole('heading', { name: 'Administrator workspace' }))
      .toBeInTheDocument();
    expect(apiRequestMock).toHaveBeenCalledWith('/auth/me');
  });

  it('preserves the requested route through successful login', async () => {
    const user = userEvent.setup();
    apiRequestMock.mockImplementation((path) => {
      if (path === '/auth/me') {
        return Promise.reject(new ApiError('Unauthorized', 401)) as never;
      }
      if (path === '/auth/login') {
        return Promise.resolve({ admin: administrator }) as never;
      }
      return Promise.resolve(undefined) as never;
    });

    renderAuthRoutes('/admin/documents?course=physics');
    await user.type(await screen.findByLabelText('Email address'), 'admin@example.com');
    await user.type(screen.getByLabelText('Password'), 'correct-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Administrator workspace' }))
      .toBeInTheDocument();
    expect(screen.getByTestId('current-location')).toHaveTextContent(
      '/admin/documents?course=physics',
    );
    expect(apiRequestMock).toHaveBeenCalledWith(
      '/auth/login',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          email: 'admin@example.com',
          password: 'correct-password',
        }),
      }),
    );
  });

  it('validates required login fields without making a login request', async () => {
    apiRequestMock.mockRejectedValue(new ApiError('Unauthorized', 401));
    const user = userEvent.setup();
    renderAuthRoutes('/admin/login');

    await screen.findByLabelText('Email address');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Enter your email address.')).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(apiRequestMock).toHaveBeenCalledTimes(1);
    expect(apiRequestMock).toHaveBeenCalledWith('/auth/me');
  });

  it('shows a generic credential error for failed login', async () => {
    const user = userEvent.setup();
    apiRequestMock.mockImplementation((path) => {
      if (path === '/auth/me') {
        return Promise.reject(new ApiError('Unauthorized', 401)) as never;
      }
      return Promise.reject(new ApiError('Invalid email or password', 401)) as never;
    });
    renderAuthRoutes('/admin/login');

    await user.type(await screen.findByLabelText('Email address'), 'admin@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Invalid email or password')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toHaveValue('wrong-password');
  });

  it('logs out through the API and clears the authenticated view', async () => {
    const user = userEvent.setup();
    apiRequestMock.mockImplementation((path) => {
      if (path === '/auth/me') {
        return Promise.resolve({ admin: administrator }) as never;
      }
      return Promise.resolve({ message: 'Logged out' }) as never;
    });
    renderAuthRoutes('/admin');

    await user.click(await screen.findByRole('button', { name: 'Log out' }));
    expect(await screen.findByRole('heading', { name: 'Sign in to your workspace' }))
      .toBeInTheDocument();
    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledWith(
        '/auth/logout',
        expect.objectContaining({ method: 'POST' }),
      );
    });
  });

  it('rejects unsafe login return paths and falls back to the dashboard', async () => {
    const user = userEvent.setup();
    apiRequestMock.mockImplementation((path) => {
      if (path === '/auth/me') {
        return Promise.reject(new ApiError('Unauthorized', 401)) as never;
      }
      return Promise.resolve({ admin: administrator }) as never;
    });
    render(
      <MemoryRouter
        initialEntries={[
          { pathname: '/admin/login', state: { from: { pathname: '/documents/private' } } },
        ]}
      >
        <AdminAuthProvider>
          <Routes>
            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route path="/admin/*" element={<p>Dashboard fallback</p>} />
          </Routes>
        </AdminAuthProvider>
      </MemoryRouter>,
    );

    await user.type(await screen.findByLabelText('Email address'), 'admin@example.com');
    await user.type(screen.getByLabelText('Password'), 'password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Dashboard fallback')).toBeInTheDocument();
  });
});
