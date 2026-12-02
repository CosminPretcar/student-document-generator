import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppRoutes } from './App';
import App from './App';

vi.mock('./services/api', () => ({
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  },
  apiRequest: vi.fn().mockResolvedValue({
    admin: { id: 'admin-1', email: 'admin@example.com' },
  }),
  apiBlob: vi.fn(),
}));

vi.mock('./services/admin-api', () => ({
  getAdminDashboardStats: vi.fn().mockResolvedValue({
    totalStudents: 0,
    totalDocuments: 0,
    signedDocuments: 0,
    documentsThisMonth: 0,
  }),
  getAdminDocuments: vi.fn().mockResolvedValue({
    data: [],
    meta: { page: 1, limit: 5, total: 0, totalPages: 0 },
  }),
  getAdminDocument: vi.fn(),
  getAdminPdf: vi.fn(),
  getAdminSignature: vi.fn(),
}));

describe('application routes', () => {
  it('renders the student workflow in the existing portal layout', () => {
    render(<App />);

    expect(
      screen.getByRole('heading', { name: 'Your document, made simple.' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('banner')).toHaveLength(1);
  });

  it('renders the not-found page for unknown paths', () => {
    render(
      <MemoryRouter initialEntries={['/unknown-route']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { name: 'This page isn’t here.' }),
    ).toBeInTheDocument();
  });

  it('renders the admin dashboard without the student portal layout', async () => {
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Overview')).toBeInTheDocument();
    expect(
      screen.getByRole('navigation', { name: 'Administration navigation' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Student portal' }),
    ).toHaveAttribute('href', '/');
  });
});
