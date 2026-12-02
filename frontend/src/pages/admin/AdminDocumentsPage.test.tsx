import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAdminDocuments } from '../../services/admin-api';
import { AdminDocumentsPage } from './AdminDocumentsPage';

vi.mock('../../services/admin-api', () => ({
  getAdminDashboardStats: vi.fn(),
  getAdminDocuments: vi.fn(),
  getAdminDocument: vi.fn(),
  getAdminPdf: vi.fn(),
  getAdminSignature: vi.fn(),
}));

const getDocumentsMock = vi.mocked(getAdminDocuments);

const documentItem = {
  id: 'document-1',
  status: 'SIGNED' as const,
  generatedAt: '2026-03-15T12:00:00.000Z',
  signedAt: '2026-03-16T12:00:00.000Z',
  student: {
    fullName: 'Mădălina Popescu',
    email: 'madalina@example.com',
    course: 'Computer Science',
  },
};

function LocationDisplay() {
  const location = useLocation();
  return <output aria-label="Current location">{location.search}</output>;
}

function renderList(initialEntry = '/admin/documents') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AdminDocumentsPage />
      <LocationDisplay />
    </MemoryRouter>,
  );
}

describe('AdminDocumentsPage', () => {
  beforeEach(() => {
    getDocumentsMock.mockReset();
    getDocumentsMock.mockResolvedValue({
      data: [documentItem],
      meta: { page: 1, limit: 10, total: 11, totalPages: 2 },
    });
  });

  it('renders signed documents and navigates to document details', async () => {
    renderList();

    expect(await screen.findByText('Mădălina Popescu')).toBeInTheDocument();
    expect(screen.getByText('madalina@example.com')).toBeInTheDocument();
    expect(screen.getByText('Computer Science')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View document for Mădălina Popescu' }))
      .toHaveAttribute('href', '/admin/documents/document-1');
  });

  it('submits search and date/course filters to the server and stores filters in URL', async () => {
    const user = userEvent.setup();
    renderList();

    await screen.findByText('Mădălina Popescu');
    await user.type(screen.getByLabelText('Search student'), 'madalina');
    await user.type(screen.getByLabelText('Course'), 'Computer Science');
    fireEvent.change(screen.getByLabelText('Generated from'), {
      target: { value: '2026-03-01' },
    });
    fireEvent.change(screen.getByLabelText('Generated to'), {
      target: { value: '2026-03-31' },
    });
    await user.click(screen.getByRole('button', { name: 'Apply filters' }));

    await waitFor(() => {
      expect(getDocumentsMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          page: 1,
          search: 'madalina',
          course: 'Computer Science',
          from: '2026-03-01',
          to: '2026-03-31',
        }),
      );
    });
    expect(screen.getByLabelText('Current location')).toHaveTextContent(
      'search=madalina',
    );
    expect(screen.getByLabelText('Current location')).toHaveTextContent(
      'course=Computer+Science',
    );
  });

  it('paginates and sorts using backend query parameters', async () => {
    const user = userEvent.setup();
    renderList();
    await screen.findByText('Mădălina Popescu');

    await user.click(screen.getByRole('button', { name: 'Next →' }));
    await waitFor(() => {
      expect(getDocumentsMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 2 }),
      );
    });
    expect(screen.getByLabelText('Current location')).toHaveTextContent('page=2');

    await user.click(screen.getByRole('button', { name: /sort by generated date/i }));
    await waitFor(() => {
      expect(getDocumentsMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1, sortOrder: 'ASC' }),
      );
    });
  });

  it('clears filters and displays a useful empty result state', async () => {
    getDocumentsMock.mockResolvedValue({
      data: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 0 },
    });
    const user = userEvent.setup();
    renderList('/admin/documents?search=missing&course=Unknown');

    expect(await screen.findByText('No documents found')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear' }));

    await waitFor(() => {
      expect(screen.getByLabelText('Current location')).toHaveTextContent('');
    });
  });
});
