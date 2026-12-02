import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_SIGNATURE_FILE_SIZE,
  validateSignatureFile,
} from './signature-validation';

function pngFile(width: number, height: number, type = 'image/png'): File {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return new File([bytes], 'signature.png', { type });
}

function jpegFile(width: number, height: number): File {
  const bytes = Uint8Array.from([
    0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08,
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x01, 0x01, 0x11, 0x00,
    0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00,
    0x3f, 0x00, 0x00, 0xff, 0xd9,
  ]);
  return new File([bytes], 'signature.jpg', { type: 'image/jpeg' });
}

describe('validateSignatureFile', () => {
  let decoder: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    decoder = vi.fn().mockResolvedValue({
      width: 100,
      height: 50,
      close: vi.fn(),
    });
    vi.stubGlobal('createImageBitmap', decoder);
  });

  it('accepts structurally valid PNG and JPEG files', async () => {
    expect(await validateSignatureFile(pngFile(100, 50))).toBeNull();
    expect(await validateSignatureFile(jpegFile(100, 50))).toBeNull();
    expect(decoder).toHaveBeenCalledTimes(2);
  });

  it('rejects invalid image content and oversized files before decoding', async () => {
    const invalid = new File(['not an image'], 'signature.png', {
      type: 'image/png',
    });
    const oversized = new File(
      [new Uint8Array(MAX_SIGNATURE_FILE_SIZE + 1)],
      'large.png',
      { type: 'image/png' },
    );

    await expect(validateSignatureFile(invalid)).resolves.toMatch(/valid PNG or JPEG/);
    await expect(validateSignatureFile(oversized)).resolves.toMatch(/5 MB or smaller/);
    expect(decoder).not.toHaveBeenCalled();
  });

  it('rejects excessive PNG/JPEG dimensions and total pixel counts before decoding', async () => {
    await expect(validateSignatureFile(pngFile(3001, 100))).resolves.toMatch(
      /dimensions must be at most/,
    );
    await expect(validateSignatureFile(jpegFile(3000, 1000))).resolves.toMatch(
      /dimensions must be at most/,
    );
    await expect(validateSignatureFile(pngFile(2000, 1300))).resolves.toMatch(
      /dimensions must be at most/,
    );
    expect(decoder).not.toHaveBeenCalled();
  });

  it('rejects an image when decoded dimensions disagree with its header', async () => {
    const close = vi.fn();
    decoder.mockResolvedValue({
      width: 101,
      height: 50,
      close,
    });

    await expect(validateSignatureFile(pngFile(100, 50))).resolves.toMatch(
      /could not be verified/,
    );
    expect(close).toHaveBeenCalledOnce();
  });
});
