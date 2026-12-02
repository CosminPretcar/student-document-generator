import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../services/api';
import { SignatureUploader } from './SignatureUploader';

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

const apiRequestMock = vi.mocked(apiRequest);

function pngFile(): File {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  new DataView(bytes.buffer).setUint32(16, 100);
  new DataView(bytes.buffer).setUint32(20, 50);
  return new File([bytes], 'signature.png', { type: 'image/png' });
}

describe('SignatureUploader', () => {
  beforeEach(() => {
    apiRequestMock.mockReset();
  });

  it('previews and uploads the signature in the backend field format', async () => {
    const close = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 100, height: 50, close }),
    );
    apiRequestMock.mockResolvedValue({} as never);
    const onUploaded = vi.fn();
    const user = userEvent.setup();
    render(
      <SignatureUploader documentId="doc-123" onUploaded={onUploaded} />,
    );

    const file = pngFile();
    await user.upload(screen.getByLabelText('Choose signature image'), file);
    expect(await screen.findByAltText('Selected signature preview')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Confirm and sign' }));

    await waitFor(() => expect(onUploaded).toHaveBeenCalledOnce());
    expect(apiRequestMock).toHaveBeenCalledWith(
      '/documents/doc-123/signature',
      expect.objectContaining({ method: 'POST' }),
    );
    const options = apiRequestMock.mock.calls[0]?.[1];
    expect(options?.body).toBeInstanceOf(FormData);
    expect((options?.body as FormData).get('signature')).toBe(file);
    expect(close).toHaveBeenCalledOnce();
    expect(
      await screen.findByText('Your signature was added and the document is now signed.'),
    ).toBeInTheDocument();
  });

  it('rejects oversized dimensions before preview or upload', async () => {
    const decoder = vi.fn();
    vi.stubGlobal('createImageBitmap', decoder);
    const user = userEvent.setup();
    render(
      <SignatureUploader documentId="doc-123" onUploaded={vi.fn()} />,
    );

    const bytes = new Uint8Array(24);
    bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    bytes.set([0x49, 0x48, 0x44, 0x52], 12);
    const view = new DataView(bytes.buffer);
    view.setUint32(16, 3001);
    view.setUint32(20, 100);
    await user.upload(
      screen.getByLabelText('Choose signature image'),
      new File([bytes], 'oversized.png', { type: 'image/png' }),
    );

    expect(await screen.findByText(/dimensions must be at most/)).toBeInTheDocument();
    expect(decoder).not.toHaveBeenCalled();
    expect(apiRequestMock).not.toHaveBeenCalled();
  });
});
