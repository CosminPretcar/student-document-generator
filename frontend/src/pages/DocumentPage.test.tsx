import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiBlob, apiRequest } from '../services/api';
import type { DocumentDetailResponse } from '../types/api';
import { DocumentPage } from './DocumentPage';

vi.mock('../services/api', () => ({
  ApiError: class ApiError extends Error {
    status: number;

    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  },
  apiBlob: vi.fn(),
  apiRequest: vi.fn(),
}));

vi.mock('../components/SignatureCanvas', async () => {
  const React = await import('react');
  return {
    SignatureCanvas: ({ onUploaded }: { onUploaded: () => void }) =>
      React.createElement(
        'button',
        { type: 'button', onClick: onUploaded },
        'Mock canvas signature success',
      ),
  };
});

const apiRequestMock = vi.mocked(apiRequest);
const apiBlobMock = vi.mocked(apiBlob);

function documentResponse(status: 'DRAFT' | 'SIGNED'): DocumentDetailResponse {
  return {
    id: 'doc-123',
    status,
    generatedAt: '2025-01-01T10:00:00.000Z',
    signedAt: status === 'SIGNED' ? '2025-01-02T10:00:00.000Z' : null,
    student: {
      fullName: 'Ștefan Țepeș',
      email: 'stefan@example.com',
      course: 'Computer Science',
      observations: 'Please include this note.',
    },
  };
}

function renderDocumentPage() {
  return render(
    <MemoryRouter initialEntries={['/documents/doc-123']}>
      <Routes>
        <Route path="/documents/:id" element={<DocumentPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

function pngFile(): File {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, 100);
  view.setUint32(20, 50);
  return new File([bytes], 'signature.png', { type: 'image/png' });
}

describe('DocumentPage', () => {
  beforeEach(() => {
    apiRequestMock.mockReset();
    apiBlobMock.mockReset();
    apiRequestMock.mockResolvedValue(documentResponse('DRAFT') as never);
    apiBlobMock.mockResolvedValue(
      new Blob(['%PDF-1.7'], { type: 'application/pdf' }),
    );
  });

  it('loads student details and displays the PDF preview', async () => {
    renderDocumentPage();

    expect(await screen.findByText('Review your document.')).toBeInTheDocument();
    expect(screen.getByText('Ștefan Țepeș')).toBeInTheDocument();
    expect(screen.getByText('Please include this note.')).toBeInTheDocument();
    expect(screen.getByTitle('PDF preview for document doc-123')).toHaveAttribute(
      'src',
      'blob:student-document-1',
    );
    expect(apiRequestMock).toHaveBeenCalledWith('/documents/doc-123');
    expect(apiBlobMock).toHaveBeenCalledWith('/documents/doc-123/pdf');
  });

  it('shows an error when the document cannot be loaded', async () => {
    apiRequestMock.mockRejectedValue(new ApiError('Document not found', 404));
    renderDocumentPage();

    expect(
      await screen.findByText('We couldn’t open this document.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Document not found')).toBeInTheDocument();
  });

  it('uploads a signature, reloads the PDF, and reflects the signed status', async () => {
    let status: 'DRAFT' | 'SIGNED' = 'DRAFT';
    apiRequestMock.mockImplementation(async (path) => {
      if (path.endsWith('/signature')) {
        status = 'SIGNED';
        return { id: 'doc-123', status } as never;
      }
      return documentResponse(status) as never;
    });
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({
        width: 100,
        height: 50,
        close: vi.fn(),
      }),
    );
    const user = userEvent.setup();
    renderDocumentPage();
    await screen.findByText('Review your document.');
    await user.upload(screen.getByLabelText('Choose signature image'), pngFile());
    await user.click(await screen.findByRole('button', { name: 'Confirm and sign' }));

    expect(
      await screen.findByText('Your signed document is ready to download.'),
    ).toBeInTheDocument();
    expect(screen.getByText('SIGNED')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm and sign' })).not.toBeInTheDocument();
    expect(await screen.findByTitle('PDF preview for document doc-123')).toBeInTheDocument();
    await waitFor(() =>
      expect(apiBlobMock).toHaveBeenCalledTimes(2),
    );
    const signatureCall = apiRequestMock.mock.calls.find(([path]) =>
      path.endsWith('/signature'),
    );
    expect(signatureCall?.[0]).toBe('/documents/doc-123/signature');
    expect(signatureCall?.[1]?.method).toBe('POST');
    expect(signatureCall?.[1]?.body).toBeInstanceOf(FormData);
  });

  it('switches to canvas signing and refreshes the signed document state', async () => {
    let status: 'DRAFT' | 'SIGNED' = 'DRAFT';
    apiRequestMock.mockImplementation(async (path) => {
      return documentResponse(path.endsWith('/signature') ? 'SIGNED' : status) as never;
    });
    const user = userEvent.setup();
    renderDocumentPage();
    await screen.findByText('Review your document.');

    await user.click(screen.getByRole('tab', { name: 'Draw on screen' }));
    expect(screen.queryByLabelText('Choose signature image')).not.toBeInTheDocument();

    status = 'SIGNED';
    await user.click(screen.getByRole('button', { name: 'Mock canvas signature success' }));

    expect(
      await screen.findByText('Your signed document is ready to download.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Signature uploaded successfully. Your signed document is ready.'))
      .toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Draw on screen' })).toBeDisabled();
    expect(screen.getByRole('tab', { name: 'Upload image' })).toBeDisabled();
    await waitFor(() => expect(apiBlobMock).toHaveBeenCalledTimes(2));
  });

  it('downloads the PDF using a document-specific filename', async () => {
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        expect(this.download).toBe('student-document-doc-123.pdf');
        expect(this.href).toMatch(/^blob:/);
      });
    const user = userEvent.setup();
    renderDocumentPage();
    await screen.findByText('Review your document.');

    await user.click(screen.getByRole('button', { name: /download pdf/i }));

    await waitFor(() => expect(clickSpy).toHaveBeenCalledOnce());
    expect(apiBlobMock).toHaveBeenCalledTimes(2);
  });
});
