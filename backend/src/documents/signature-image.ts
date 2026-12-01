import { BadRequestException } from '@nestjs/common';

export const MAX_SIGNATURE_WIDTH = 3000;
export const MAX_SIGNATURE_HEIGHT = 1500;
export const MAX_SIGNATURE_PIXELS = 2_500_000;

export type SignatureImageType = 'png' | 'jpg';

export interface SignatureImageInfo {
  type: SignatureImageType;
  width: number;
  height: number;
}

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CRC_TABLE = new Uint32Array(256);

for (let index = 0; index < CRC_TABLE.length; index += 1) {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  }
  CRC_TABLE[index] = value >>> 0;
}

function invalidImage(): never {
  throw new BadRequestException('Signature image is invalid');
}

function validateDimensions(width: number, height: number): void {
  if (
    width < 1 ||
    height < 1 ||
    width > MAX_SIGNATURE_WIDTH ||
    height > MAX_SIGNATURE_HEIGHT ||
    width * height > MAX_SIGNATURE_PIXELS
  ) {
    throw new BadRequestException(
      'Signature image dimensions exceed the allowed limits',
    );
  }
}

function crc32(bytes: Buffer, start: number, end: number): number {
  let crc = 0xffffffff;
  for (let index = start; index < end; index += 1) {
    crc = CRC_TABLE[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function inspectPng(bytes: Buffer): SignatureImageInfo {
  if (bytes.length < 33 || !bytes.subarray(0, 8).equals(PNG_MAGIC)) {
    return invalidImage();
  }

  let offset = 8;
  let sawHeader = false;
  let sawData = false;
  let endedData = false;

  while (offset < bytes.length) {
    if (offset + 12 > bytes.length) return invalidImage();
    const length = bytes.readUInt32BE(offset);
    const typeStart = offset + 4;
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    const chunkEnd = dataEnd + 4;
    if (chunkEnd > bytes.length) return invalidImage();

    const type = bytes.toString('ascii', typeStart, dataStart);
    if (!/^[A-Za-z]{4}$/.test(type)) return invalidImage();
    if (!sawHeader && (type !== 'IHDR' || length !== 13)) {
      return invalidImage();
    }

    if (type === 'IHDR') {
      if (sawHeader || offset !== 8 || length !== 13) return invalidImage();
      const width = bytes.readUInt32BE(dataStart);
      const height = bytes.readUInt32BE(dataStart + 4);
      validateDimensions(width, height);
      const bitDepth = bytes[dataStart + 8];
      const colorType = bytes[dataStart + 9];
      const validDepths: Record<number, number[]> = {
        0: [1, 2, 4, 8, 16],
        2: [8, 16],
        3: [1, 2, 4, 8],
        4: [8, 16],
        6: [8, 16],
      };
      if (
        !validDepths[colorType]?.includes(bitDepth) ||
        bytes[dataStart + 10] !== 0 ||
        bytes[dataStart + 11] !== 0 ||
        bytes[dataStart + 12] > 1
      ) {
        return invalidImage();
      }
      sawHeader = true;
    } else if (type === 'acTL') {
      return invalidImage();
    } else if (type === 'IDAT') {
      if (endedData || length === 0) return invalidImage();
      sawData = true;
    } else if (type === 'IEND') {
      const expectedCrc = bytes.readUInt32BE(dataEnd);
      if (
        !sawData ||
        length !== 0 ||
        chunkEnd !== bytes.length ||
        crc32(bytes, typeStart, dataEnd) !== expectedCrc
      ) {
        return invalidImage();
      }
      return {
        type: 'png',
        width: bytes.readUInt32BE(16),
        height: bytes.readUInt32BE(20),
      };
    } else if (type === 'PLTE') {
      if (sawData || length === 0 || length % 3 !== 0 || length > 768) {
        return invalidImage();
      }
    } else if (type !== 'IHDR' && sawData) {
      endedData = true;
    }

    if (
      type !== 'IHDR' &&
      type !== 'PLTE' &&
      type !== 'IDAT' &&
      type !== 'IEND' &&
      (type.charCodeAt(0) & 0x20) === 0
    ) {
      return invalidImage();
    }

    const expectedCrc = bytes.readUInt32BE(dataEnd);
    if (crc32(bytes, typeStart, dataEnd) !== expectedCrc) return invalidImage();
    offset = chunkEnd;
  }

  return invalidImage();
}

function isStartOfFrame(marker: number): boolean {
  return (
    (marker >= 0xc0 && marker <= 0xc3) ||
    (marker >= 0xc5 && marker <= 0xc7) ||
    (marker >= 0xc9 && marker <= 0xcb) ||
    (marker >= 0xcd && marker <= 0xcf)
  );
}

function inspectJpeg(bytes: Buffer): SignatureImageInfo {
  if (
    bytes.length < 4 ||
    bytes[0] !== 0xff ||
    bytes[1] !== 0xd8 ||
    bytes[bytes.length - 2] !== 0xff ||
    bytes[bytes.length - 1] !== 0xd9
  ) {
    return invalidImage();
  }

  let offset = 2;
  let dimensions: { width: number; height: number } | undefined;

  while (offset < bytes.length - 2) {
    if (bytes[offset] !== 0xff) return invalidImage();
    while (bytes[offset] === 0xff) offset += 1;
    const marker = bytes[offset];
    offset += 1;

    if (marker === 0x00 || marker === 0xd8 || marker === 0xd9) {
      return invalidImage();
    }
    if (marker >= 0xd0 && marker <= 0xd7) continue;

    if (offset + 2 > bytes.length - 2) return invalidImage();
    const segmentLength = bytes.readUInt16BE(offset);
    const segmentStart = offset + 2;
    const segmentEnd = offset + segmentLength;
    if (segmentLength < 2 || segmentEnd > bytes.length - 2) {
      return invalidImage();
    }

    if (isStartOfFrame(marker)) {
      if (dimensions || segmentLength < 8) return invalidImage();
      const componentCount = bytes[segmentStart + 5];
      if (componentCount < 1 || segmentLength !== 8 + componentCount * 3) {
        return invalidImage();
      }
      dimensions = {
        height: bytes.readUInt16BE(segmentStart + 1),
        width: bytes.readUInt16BE(segmentStart + 3),
      };
      validateDimensions(dimensions.width, dimensions.height);
    }

    offset = segmentEnd;
    if (marker === 0xda) {
      const componentCount = bytes[segmentStart];
      if (
        !dimensions ||
        componentCount < 1 ||
        segmentLength !== 6 + componentCount * 2
      ) {
        return invalidImage();
      }
      return { type: 'jpg', ...dimensions };
    }
  }

  return invalidImage();
}

export function inspectSignatureImage(bytes: Buffer): SignatureImageInfo {
  if (bytes.subarray(0, 8).equals(PNG_MAGIC)) return inspectPng(bytes);
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return inspectJpeg(bytes);
  return invalidImage();
}

export function detectSignatureType(bytes: Buffer): SignatureImageType {
  return inspectSignatureImage(bytes).type;
}
