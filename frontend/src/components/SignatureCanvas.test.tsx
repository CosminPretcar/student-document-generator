import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest } from '../services/api';
import { SignatureCanvas } from './SignatureCanvas';

const canvasOutput = vi.hoisted(() => ({
  width: 640,
  height: 240,
  blobType: 'image/png',
  blobSize: 128,
}));

interface PadMockHandle {
  clear: () => void;
  isEmpty: () => boolean;
  getTrimmedCanvas: () => HTMLCanvasElement;
}

interface PadMockProps {
  canvasProps?: React.CanvasHTMLAttributes<HTMLCanvasElement>;
  onBegin?: () => void;
}

vi.mock('react-signature-canvas', async () => {
  const React = await import('react');
  const MockSignaturePad = React.forwardRef<PadMockHandle, PadMockProps>(
    function MockSignaturePad(props, ref) {
      const [hasStroke, setHasStroke] = React.useState(false);

      React.useImperativeHandle(
        ref,
        () => ({
          clear: () => setHasStroke(false),
          isEmpty: () => !hasStroke,
          getTrimmedCanvas: () => {
            const canvas = document.createElement('canvas');
            canvas.width = canvasOutput.width;
            canvas.height = canvasOutput.height;
            Object.defineProperty(canvas, 'toBlob', {
              configurable: true,
              value: (callback: BlobCallback) => {
                const bytes = new Uint8Array(canvasOutput.blobSize);
                bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
                callback(new Blob([bytes], { type: canvasOutput.blobType }));
              },
            });
            return canvas;
          },
        }),
        [hasStroke],
      );

      return React.createElement('canvas', {
        ...props.canvasProps,
        onPointerDown: () => {
          setHasStroke(true);
          props.onBegin?.();
        },
      });
    },
  );
  return { default: { default: MockSignaturePad } };
});

vi.mock('../services/api', () => ({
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

function renderCanvas(onUploaded = vi.fn(), onSubmittingChange = vi.fn()) {
  return {
    onUploaded,
    onSubmittingChange,
    ...render(
      <SignatureCanvas
        documentId="doc-123"
        onUploaded={onUploaded}
        onSubmittingChange={onSubmittingChange}
      />,
    ),
  };
}

async function prepareForConfirmation(user: ReturnType<typeof userEvent.setup>) {
  const canvas = screen.getByRole('img', { name: 'Signature drawing area' });
  fireEvent.pointerDown(canvas, { pointerType: 'mouse' });
  await user.click(screen.getByRole('button', { name: 'Preview signature' }));
  expect(
    await screen.findByAltText('Preview of your drawn signature'),
  ).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Continue to confirmation' }));
}

describe('SignatureCanvas', () => {
  beforeEach(() => {
    apiRequestMock.mockReset();
    canvasOutput.width = 640;
    canvasOutput.height = 240;
    canvasOutput.blobType = 'image/png';
    canvasOutput.blobSize = 128;
  });

  it('renders accessible drawing instructions and rejects an empty signature', async () => {
    renderCanvas();

    expect(screen.getByRole('img', { name: 'Signature drawing area' }))
      .toBeInTheDocument();
    expect(
      screen.getByText(/mouse, touchscreen, or stylus/i),
    ).toBeInTheDocument();
    await userEvent.setup().click(
      screen.getByRole('button', { name: 'Preview signature' }),
    );

    expect(
      await screen.findByText('Draw your signature in the box before previewing it.'),
    ).toBeInTheDocument();
    expect(apiRequestMock).not.toHaveBeenCalled();
  });

  it('supports touch drawing and clearing before preview', async () => {
    const user = userEvent.setup();
    renderCanvas();
    const canvas = screen.getByRole('img', { name: 'Signature drawing area' });
    fireEvent.pointerDown(canvas, { pointerType: 'touch' });

    await user.click(screen.getByRole('button', { name: 'Clear signature' }));
    await user.click(screen.getByRole('button', { name: 'Preview signature' }));

    expect(
      await screen.findByText('Draw your signature in the box before previewing it.'),
    ).toBeInTheDocument();
    expect(apiRequestMock).not.toHaveBeenCalled();
  });

  it('previews the trimmed PNG and requires confirmation before uploading', async () => {
    const user = userEvent.setup();
    renderCanvas();

    await prepareForConfirmation(user);

    expect(screen.getByRole('status')).toHaveTextContent(
      'Confirm that this is the signature you want to add.',
    );
    expect(apiRequestMock).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(
      screen.getByAltText('Preview of your drawn signature'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Redraw' }));
    expect(screen.getByRole('img', { name: 'Signature drawing area' }))
      .toBeInTheDocument();
  });

  it('uploads a PNG Blob using the existing multipart field and endpoint', async () => {
    apiRequestMock.mockResolvedValue({ id: 'doc-123', status: 'SIGNED' } as never);
    const user = userEvent.setup();
    const onUploaded = vi.fn();
    const onSubmittingChange = vi.fn();
    renderCanvas(onUploaded, onSubmittingChange);
    await prepareForConfirmation(user);

    await user.click(
      screen.getByRole('button', { name: 'Confirm signature and sign' }),
    );

    await waitFor(() => expect(onUploaded).toHaveBeenCalledOnce());
    expect(apiRequestMock).toHaveBeenCalledWith(
      '/documents/doc-123/signature',
      expect.objectContaining({ method: 'POST' }),
    );
    const body = apiRequestMock.mock.calls[0]?.[1]?.body as FormData;
    const image = body.get('signature');
    expect(image).toBeInstanceOf(File);
    expect(image).toMatchObject({
      name: 'drawn-signature.png',
      type: 'image/png',
      size: canvasOutput.blobSize,
    });
    expect(
      Array.from(new Uint8Array(await (image as File).arrayBuffer()).slice(0, 8)),
    ).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(onSubmittingChange).toHaveBeenNthCalledWith(1, true);
    expect(onSubmittingChange).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Signature submitted. Updating your document',
    );
  });

  it('displays the missing or invalid document token error', async () => {
    apiRequestMock.mockRejectedValue(
      new ApiError('Unauthorized', 401),
    );
    const user = userEvent.setup();
    renderCanvas();
    await prepareForConfirmation(user);
    await user.click(
      screen.getByRole('button', { name: 'Confirm signature and sign' }),
    );

    expect(
      await screen.findByText(/document access token is missing or invalid/i),
    ).toBeInTheDocument();
  });

  it('displays other API errors and prevents repeated submissions', async () => {
    let rejectUpload: (error: Error) => void = () => undefined;
    apiRequestMock.mockReturnValue(
      new Promise((_, reject) => {
        rejectUpload = reject;
      }),
    );
    const user = userEvent.setup();
    renderCanvas();
    await prepareForConfirmation(user);

    const submit = screen.getByRole('button', {
      name: 'Confirm signature and sign',
    });
    await user.dblClick(submit);
    expect(apiRequestMock).toHaveBeenCalledOnce();
    expect(submit).toBeDisabled();

    rejectUpload(new ApiError('Signature service unavailable', 503));
    expect(
      await screen.findByText('Signature service unavailable'),
    ).toBeInTheDocument();
  });

  it('rejects invalid PNG output dimensions and oversized blobs', async () => {
    const user = userEvent.setup();
    canvasOutput.width = 3001;
    const firstRender = renderCanvas();
    fireEvent.pointerDown(screen.getByRole('img', { name: 'Signature drawing area' }));
    await user.click(screen.getByRole('button', { name: 'Preview signature' }));
    expect(
      await screen.findByText(/dimensions exceed the allowed limits/i),
    ).toBeInTheDocument();
    expect(apiRequestMock).not.toHaveBeenCalled();
    firstRender.unmount();

    canvasOutput.width = 640;
    canvasOutput.blobSize = 5 * 1024 * 1024 + 1;
    const { unmount } = renderCanvas();
    fireEvent.pointerDown(screen.getByRole('img', { name: 'Signature drawing area' }));
    await user.click(screen.getAllByRole('button', { name: 'Preview signature' }).at(-1)!);
    expect(
      await screen.findByText(/signature image must be 5 mb or smaller/i),
    ).toBeInTheDocument();
    unmount();
  });
});
