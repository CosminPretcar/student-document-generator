import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../services/api';
import {
  getAdminDocument,
  getAdminPdf,
  getAdminSignature,
} from '../../services/admin-api';
import type { AdminDocumentDetails } from '../../types/admin';
import { AdminDocumentDetailsPage } from './AdminDocumentDetailsPage';

vi.mock('../../services/admin-api', () => ({
  getAdminDashboardStats: vi.fn(),
  getAdminDocuments: vi.fn(),
  getAdminDocument: vi.fn(),
  getAdminPdf: vi.fn(),
  getAdminSignature: vi.fn(),
}));

const getDocumentMock = vi.mocked(getAdminDocument);
const getPdfMock = vi.mocked(getAdminPdf);
const getSignatureMock = vi.mocked(getAdminSignature);

const signedDocument: AdminDocumentDetails = {
  id: 'document-1',
  status: 'SIGNED',
  generatedAt: '2026-03-15T12:00:00.000Z',
  signedAt: '2026-03-16T12:00:00.000Z',
  student: {
    fullName: 'Cătălin Șerbănescu',
    email: 'catalin@example.com',
    course: 'Computer Science',
    observations: 'Approved for review.',
  },
};

function renderDetails() {
  return render(
    <MemoryRouter initialEntries={['/admin/documents/document-1']}>
      <Routes>
        <Route path="/admin/documents/:id" element={<AdminDocumentDetailsPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('AdminDocumentDetailsPage', () => {
  beforeEach(() => {
    getDocumentMock.mockReset();
    getPdfMock.mockReset();
    getSignatureMock.mockReset();
    getDocumentMock.mockResolvedValue(signedDocument);
    getPdfMock.mockResolvedValue(new Blob(['%PDF'], { type: 'application/pdf' }));
    getSignatureMock.mockResolvedValue(
      new Blob(['signature'], { type: 'image/png' }),
    );
  });

  it('loads student details, PDF preview and signature preview', async () => {
    renderDetails();

    expect(
      await screen.findByRole('heading', { name: 'Cătălin Șerbănescu' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Approved for review.')).toBeInTheDocument();
    expect(
      screen.getByTitle('PDF preview for document document-1'),
    ).toHaveAttribute('src', 'blob:student-document-1');
    expect(
      await screen.findByAltText('Signature for Cătălin Șerbănescu'),
    ).toHaveAttribute('src', 'blob:student-document-2');
    expect(getDocumentMock).toHaveBeenCalledWith('document-1');
    expect(getPdfMock).toHaveBeenCalledWith('document-1');
    expect(getSignatureMock).toHaveBeenCalledWith('document-1');
  });

  it('downloads the signed PDF using a meaningful filename', async () => {
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        expect(this.download).toBe('student-document-document-1.pdf');
      });
    const user = userEvent.setup();
    renderDetails();
    await screen.findByRole('heading', { name: 'Cătălin Șerbănescu' });

    await user.click(screen.getByRole('button', { name: /download pdf/i }));

    await waitFor(() => expect(clickSpy).toHaveBeenCalledOnce());
    expect(getPdfMock).toHaveBeenCalledTimes(2);
  });

  it('shows details error state for a missing document', async () => {
    getDocumentMock.mockRejectedValue(new ApiError('Document not found', 404));
    renderDetails();

    expect(await screen.findByText('Document not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to documents' })).toHaveAttribute(
      'href',
      '/admin/documents',
    );
  });

  it('reports an unavailable signature without hiding document details', async () => {
    getSignatureMock.mockRejectedValue(new ApiError('Signature not found', 404));
    renderDetails();

    expect(
      await screen.findByRole('heading', { name: 'Cătălin Șerbănescu' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/signature preview is unavailable/i),
    ).toBeInTheDocument();
  });
});
