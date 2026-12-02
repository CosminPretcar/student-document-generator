import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../services/api';
import {
  getAdminDashboardStats,
  getAdminDocuments,
} from '../../services/admin-api';
import { AdminDashboardPage } from './AdminDashboardPage';

vi.mock('../../services/admin-api', () => ({
  getAdminDashboardStats: vi.fn(),
  getAdminDocuments: vi.fn(),
  getAdminDocument: vi.fn(),
  getAdminPdf: vi.fn(),
  getAdminSignature: vi.fn(),
}));

const getStatsMock = vi.mocked(getAdminDashboardStats);
const getDocumentsMock = vi.mocked(getAdminDocuments);

describe('AdminDashboardPage', () => {
  beforeEach(() => {
    getStatsMock.mockReset();
    getDocumentsMock.mockReset();
  });

  it('renders actual statistics and recent signed documents', async () => {
    getStatsMock.mockResolvedValue({
      totalStudents: 23,
      totalDocuments: 31,
      signedDocuments: 18,
      documentsThisMonth: 6,
    });
    getDocumentsMock.mockResolvedValue({
      data: [
        {
          id: 'document-1',
          status: 'SIGNED',
          generatedAt: '2026-03-15T12:00:00.000Z',
          signedAt: '2026-03-16T12:00:00.000Z',
          student: {
            fullName: 'Ștefan Țepeș',
            email: 'stefan@example.com',
            course: 'Computer Science',
          },
        },
      ],
      meta: { page: 1, limit: 5, total: 1, totalPages: 1 },
    });

    render(
      <MemoryRouter>
        <AdminDashboardPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Ștefan Țepeș')).toBeInTheDocument();
    expect(screen.getByText('23')).toBeInTheDocument();
    expect(screen.getByText('31')).toBeInTheDocument();
    expect(screen.getByText('18')).toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /browse documents/i })).toHaveAttribute(
      'href',
      '/admin/documents',
    );
    expect(getDocumentsMock).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, limit: 5, sortOrder: 'DESC' }),
    );
  });

  it('shows a useful empty state when there are no signed documents', async () => {
    getStatsMock.mockResolvedValue({
      totalStudents: 0,
      totalDocuments: 0,
      signedDocuments: 0,
      documentsThisMonth: 0,
    });
    getDocumentsMock.mockResolvedValue({
      data: [],
      meta: { page: 1, limit: 5, total: 0, totalPages: 0 },
    });

    render(
      <MemoryRouter>
        <AdminDashboardPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('No signed documents yet')).toBeInTheDocument();
  });

  it('explains when the local admin API is disabled', async () => {
    getStatsMock.mockRejectedValue(new ApiError('Admin API is disabled', 403));
    getDocumentsMock.mockRejectedValue(new ApiError('Admin API is disabled', 403));
    render(
      <MemoryRouter>
        <AdminDashboardPage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(/enable admin_api_enabled=true in local development/i),
    ).toBeInTheDocument();
  });
});
