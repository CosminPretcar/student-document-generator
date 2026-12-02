export const MAX_SIGNATURE_FILE_SIZE = 5 * 1024 * 1024;
export const MAX_SIGNATURE_WIDTH = 3000;
export const MAX_SIGNATURE_HEIGHT = 1500;
export const MAX_SIGNATURE_PIXELS = 2_500_000;

interface ImageDimensions {
  width: number;
  height: number;
}

function readPngDimensions(bytes: Uint8Array): ImageDimensions | null {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (
    bytes.length < 24 ||
    !signature.every((byte, index) => bytes[index] === byte) ||
    String.fromCharCode(...bytes.slice(12, 16)) !== 'IHDR'
  ) {
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

function isJpegStartOfFrame(marker: number): boolean {
  return (
    (marker >= 0xc0 && marker <= 0xc3) ||
    (marker >= 0xc5 && marker <= 0xc7) ||
    (marker >= 0xc9 && marker <= 0xcb) ||
    (marker >= 0xcd && marker <= 0xcf)
  );
}

function readJpegDimensions(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;

  while (offset < bytes.length - 2) {
    if (bytes[offset] !== 0xff) return null;
    while (bytes[offset] === 0xff) offset += 1;
    const marker = bytes[offset];
    offset += 1;
    if (marker === 0xda || marker === 0xd9) return null;
    if (marker === 0x00 || marker === 0xd8) return null;
    if (marker >= 0xd0 && marker <= 0xd7) continue;

    if (offset + 2 > bytes.length) return null;
    const segmentLength = view.getUint16(offset);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) return null;

    if (isJpegStartOfFrame(marker)) {
      if (segmentLength < 8) return null;
      return {
        height: view.getUint16(offset + 3),
        width: view.getUint16(offset + 5),
      };
    }
    offset += segmentLength;
  }
  return null;
}

function readImageDimensions(
  bytes: Uint8Array,
  mimeType: string,
): ImageDimensions | null {
  return mimeType === 'image/png'
    ? readPngDimensions(bytes)
    : readJpegDimensions(bytes);
}

function dimensionsError({ width, height }: ImageDimensions): string | null {
  if (
    width < 1 ||
    height < 1 ||
    width > MAX_SIGNATURE_WIDTH ||
    height > MAX_SIGNATURE_HEIGHT ||
    width * height > MAX_SIGNATURE_PIXELS
  ) {
    return 'Image dimensions must be at most 3000 × 1500 pixels and 2.5 million pixels total.';
  }
  return null;
}

export async function validateSignatureFile(file: File): Promise<string | null> {
  if (file.type !== 'image/png' && file.type !== 'image/jpeg') {
    return 'Choose a PNG or JPEG image.';
  }
  if (file.size > MAX_SIGNATURE_FILE_SIZE) {
    return 'Signature images must be 5 MB or smaller.';
  }

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const dimensions = readImageDimensions(bytes, file.type);
    if (!dimensions) return 'This file is not a valid PNG or JPEG image.';
    const error = dimensionsError(dimensions);
    if (error) return error;

    const bitmap = await createImageBitmap(file);
    try {
      if (bitmap.width !== dimensions.width || bitmap.height !== dimensions.height) {
        return 'The image dimensions could not be verified.';
      }
    } finally {
      bitmap.close();
    }
  } catch {
    return 'This image could not be read. Choose a valid PNG or JPEG file.';
  }

  return null;
}
