import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  decodePDFRawStream,
} from 'pdf-lib';
import type { DataSource, EntityManager } from 'typeorm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentFilesService } from './document-files.service.js';
import { detectSignatureType, DocumentsService } from './documents.service.js';
import { Document, DocumentStatus } from './entities/document.entity.js';
import { fitSignature, generateStudentDocumentPdf } from './pdf-generator.js';
import {
  MAX_SIGNATURE_HEIGHT,
  MAX_SIGNATURE_PIXELS,
  MAX_SIGNATURE_WIDTH,
} from './signature-image.js';
import { Student } from '../students/entities/student.entity.js';

const jpegSignature = Buffer.from(
  '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0dFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD8qqKKKAP/2Q==',
  'base64',
);
function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBytes = Buffer.from(type, 'ascii');
  const size = Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])));
  return Buffer.concat([size, typeBytes, data, checksum]);
}

function makePng(width = 1, height = 1, alpha = 255): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(Buffer.from([0, 0, 0, 0, alpha]))),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function makeJpeg(width: number, height: number): Buffer {
  const image = Buffer.from(jpegSignature);
  let offset = 2;
  while (offset < image.length - 2) {
    if (image[offset] !== 0xff) throw new Error('Invalid JPEG fixture');
    while (image[offset] === 0xff) offset += 1;
    const marker = image[offset];
    offset += 1;
    if (marker === 0xda || marker === 0xd9) break;
    if (marker >= 0xd0 && marker <= 0xd7) continue;

    const segmentLength = image.readUInt16BE(offset);
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc
    ) {
      image.writeUInt16BE(height, offset + 3);
      image.writeUInt16BE(width, offset + 5);
      return image;
    }
    offset += segmentLength;
  }
  throw new Error('JPEG fixture has no frame dimensions');
}

function extractToUnicodeMaps(pdf: PDFDocument): string[] {
  const maps: string[] = [];
  for (const page of pdf.getPages()) {
    const resources = page.node.Resources();
    const fonts = resources?.lookup(PDFName.of('Font'), PDFDict);
    if (!fonts) continue;
    for (const key of fonts.keys()) {
      const font = fonts.lookup(key, PDFDict);
      const unicodeMapRef = font.get(PDFName.of('ToUnicode'));
      if (unicodeMapRef) {
        const unicodeMap = pdf.context.lookup(unicodeMapRef, PDFRawStream);
        maps.push(
          Buffer.from(decodePDFRawStream(unicodeMap).decode()).toString(
            'ascii',
          ),
        );
      }
    }
  }
  return maps;
}

function decodeUtf16Be(hex: string): string {
  const units: number[] = [];
  for (let index = 0; index + 3 < hex.length; index += 4) {
    units.push(Number.parseInt(hex.slice(index, index + 4), 16));
  }
  return String.fromCharCode(...units);
}

function readUnicodeMap(pdf: PDFDocument, font: PDFDict): Map<string, string> {
  const mapping = new Map<string, string>();
  const unicodeMapRef = font.get(PDFName.of('ToUnicode'));
  if (!unicodeMapRef) return mapping;
  const unicodeMap = pdf.context.lookup(unicodeMapRef, PDFRawStream);
  const cmap = Buffer.from(decodePDFRawStream(unicodeMap).decode()).toString(
    'ascii',
  );

  for (const [, block] of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const [, source, target] of block.matchAll(
      /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g,
    )) {
      mapping.set(source.toUpperCase(), decodeUtf16Be(target));
    }
  }
  for (const [, block] of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const [, first, last, target] of block.matchAll(
      /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g,
    )) {
      const start = Number.parseInt(first, 16);
      const end = Number.parseInt(last, 16);
      const base = Number.parseInt(target, 16);
      for (let code = start; code <= end; code += 1) {
        const source = code
          .toString(16)
          .padStart(first.length, '0')
          .toUpperCase();
        const destination = (base + code - start)
          .toString(16)
          .padStart(target.length, '0');
        mapping.set(source, decodeUtf16Be(destination));
      }
    }
  }
  return mapping;
}

function extractText(pdf: PDFDocument): string {
  const parts: string[] = [];
  for (const page of pdf.getPages()) {
    const resources = page.node.Resources();
    const fonts = resources?.lookup(PDFName.of('Font'), PDFDict);
    const mappings = new Map<string, Map<string, string>>();
    if (fonts) {
      for (const key of fonts.keys()) {
        mappings.set(
          key.toString().slice(1),
          readUnicodeMap(pdf, fonts.lookup(key, PDFDict)),
        );
      }
    }
    const contents = page.node.Contents();
    const streams =
      contents instanceof PDFArray
        ? Array.from({ length: contents.size() }, (_, index) =>
            pdf.context.lookup(contents.get(index), PDFRawStream),
          )
        : contents
          ? [pdf.context.lookup(contents, PDFRawStream)]
          : [];

    for (const stream of streams) {
      const source = Buffer.from(decodePDFRawStream(stream).decode()).toString(
        'latin1',
      );
      let activeFont = '';
      for (const match of source.matchAll(
        /\/([A-Za-z0-9_-]+)\s+[\d.]+\s+Tf|<([0-9A-Fa-f]+)>\s*Tj/g,
      )) {
        if (match[1]) {
          activeFont = match[1];
          continue;
        }
        const hex = match[2].toUpperCase();
        const mapping = mappings.get(activeFont);
        const sourceWidth = mapping?.keys().next().value?.length ?? 2;
        let decoded = '';
        for (let index = 0; index < hex.length; index += sourceWidth) {
          const code = hex.slice(index, index + sourceWidth);
          decoded +=
            mapping?.get(code) ??
            String.fromCharCode(Number.parseInt(code, 16));
        }
        parts.push(decoded);
      }
    }
  }
  return parts.join(' ');
}

describe('DocumentsService', () => {
  let projectRoot: string;
  let service: DocumentsService;
  let files: DocumentFilesService;
  let studentRepository: {
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    findOne: ReturnType<typeof vi.fn>;
  };
  let documentRepository: {
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    findOne: ReturnType<typeof vi.fn>;
  };
  let transactionManager: EntityManager;
  let dataSource: {
    transaction: ReturnType<typeof vi.fn>;
    getRepository: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    projectRoot = await mkdtemp(resolve(tmpdir(), 'student-documents-'));
    files = new DocumentFilesService(projectRoot);

    studentRepository = {
      create: vi.fn((student: Partial<Student>) => ({
        ...student,
        id: '11111111-1111-4111-8111-111111111111',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      })),
      save: vi.fn(async (student: Student) => student),
      findOne: vi.fn(async () => ({
        id: '11111111-1111-4111-8111-111111111111',
        fullName: 'John Smith',
        email: 'john@example.com',
        course: 'Computer Science',
        observations: 'Optional information',
      })),
    };
    documentRepository = {
      create: vi.fn((document: Partial<Document>) => ({
        ...document,
        id: '22222222-2222-4222-8222-222222222222',
      })),
      save: vi.fn(async (document: Document) => document),
      findOne: vi.fn(),
    };

    const manager = {
      getRepository: vi.fn((entity: typeof Student | typeof Document) =>
        entity === Student ? studentRepository : documentRepository,
      ),
    };
    transactionManager = manager as unknown as EntityManager;
    dataSource = {
      transaction: vi.fn(
        async (callback: (manager: EntityManager) => Promise<unknown>) =>
          callback(transactionManager),
      ),
      getRepository: vi.fn(() => documentRepository),
    };
    service = new DocumentsService(dataSource as unknown as DataSource, files);
  });

  afterEach(async () => {
    await rm(projectRoot, { recursive: true, force: true });
  });

  async function createDraft() {
    return service.create({
      fullName: 'John Smith',
      email: 'john@example.com',
      course: 'Computer Science',
      observations: 'Optional information',
    });
  }

  it('creates a student and a readable PDF containing submitted information', async () => {
    const result = await createDraft();
    const savedDocument = (await documentRepository.save.mock.results[0]
      .value) as Document;
    const pdfBytes = await files.read(savedDocument.pdfPath);
    const pdf = await PDFDocument.load(pdfBytes);
    const text = extractText(pdf);

    expect(studentRepository.save).toHaveBeenCalledOnce();
    expect(savedDocument.status).toBe(DocumentStatus.DRAFT);
    expect(result.id).toBe(savedDocument.id);
    expect(result.student.fullName).toBe('John Smith');
    expect(pdf.getPageCount()).toBe(1);
    expect(text).toContain('John Smith');
    expect(text).toContain('john@example.com');
    expect(text).toContain('Computer Science');
    expect(text).toContain('Optional information');
    expect(text).toContain('Lorem ipsum');
    expect(text).toContain('Student signature');
  });

  it('returns a one-time random access token and stores only its SHA-256 hash', async () => {
    const result = await createDraft();
    const savedDocument = (await documentRepository.save.mock.results[0]
      .value) as Document;

    expect(result.accessToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(savedDocument.accessTokenHash).toBe(
      createHash('sha256').update(result.accessToken).digest('hex'),
    );
    expect(savedDocument.accessTokenHash).not.toBe(result.accessToken);

    documentRepository.findOne.mockResolvedValue(savedDocument);
    await expect(
      service.verifyAccessToken(result.id, result.accessToken),
    ).resolves.toBeUndefined();
    await expect(
      service.verifyAccessToken(result.id, 'incorrect-token'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(service.verifyAccessToken(result.id)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('embeds Romanian student characters in the generated PDF font map', async () => {
    const romanianStudent = {
      id: '11111111-1111-4111-8111-111111111111',
      fullName: 'Ștefan Țepeș',
      email: 'stefan@example.com',
      course: 'Mădălina Popescu',
      observations: 'Cătălin Șerbănescu: ă â î ș ț Ă Â Î Ș Ț',
    } as Student;
    const bytes = await generateStudentDocumentPdf(
      romanianStudent,
      new Date('2026-01-01T00:00:00.000Z'),
    );
    const pdf = await PDFDocument.load(bytes);
    const maps = extractToUnicodeMaps(pdf).join('\n');
    const text = extractText(pdf);

    expect(text).toContain('Ștefan Țepeș');
    expect(text).toContain('Mădălina Popescu');
    expect(text).toContain('Cătălin Șerbănescu');
    expect(text).toContain('ă â î ș ț Ă Â Î Ș Ț');
    for (const codePoint of [
      '0218',
      '021B',
      '0103',
      '00E2',
      '00EE',
      '0102',
      '00C2',
      '00CE',
    ]) {
      expect(maps).toContain(`<${codePoint}>`);
    }
    expect(maps).toContain('beginbfchar');
  });

  it('serves the generated PDF for preview and returns not found for missing files', async () => {
    await createDraft();
    const savedDocument = (await documentRepository.save.mock.results[0]
      .value) as Document;
    documentRepository.findOne.mockResolvedValue(savedDocument);

    const preview = await service.getPdf(savedDocument.id);
    expect(preview.subarray(0, 4).toString()).toBe('%PDF');

    savedDocument.pdfPath = 'uploads/documents/missing.pdf';
    documentRepository.findOne.mockResolvedValue(savedDocument);
    await expect(service.getPdf(savedDocument.id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('embeds a PNG signature, updates status, and prevents signing twice', async () => {
    await createDraft();
    const savedDocument = (await documentRepository.save.mock.results[0]
      .value) as Document;
    documentRepository.findOne.mockResolvedValue(savedDocument);

    const result = await service.sign(savedDocument.id, {
      buffer: makePng(),
      size: makePng().length,
      mimetype: 'image/png',
    } as Express.Multer.File);

    expect(savedDocument.status).toBe(DocumentStatus.SIGNED);
    expect(savedDocument.signedAt).toBeInstanceOf(Date);
    expect(savedDocument.signaturePath).toMatch(
      /^uploads\/signatures\/.+\.png$/,
    );
    expect(result.status).toBe(DocumentStatus.SIGNED);

    const signedPdf = await PDFDocument.load(
      await files.read(savedDocument.pdfPath),
    );
    const xObjects = signedPdf
      .getPages()[0]
      .node.Resources()
      ?.lookup(PDFName.of('XObject'), PDFDict);
    expect(xObjects?.keys().length).toBeGreaterThan(0);

    await expect(
      service.sign(savedDocument.id, {
        buffer: makePng(),
        size: makePng().length,
        mimetype: 'image/png',
      } as Express.Multer.File),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('validates and embeds JPEG data from its content regardless of client MIME claim', async () => {
    expect(detectSignatureType(makeJpeg(2, 2))).toBe('jpg');
    await createDraft();
    const savedDocument = (await documentRepository.save.mock.results[0]
      .value) as Document;
    documentRepository.findOne.mockResolvedValue(savedDocument);

    const result = await service.sign(savedDocument.id, {
      buffer: jpegSignature,
      size: jpegSignature.length,
      mimetype: 'application/octet-stream',
    } as Express.Multer.File);

    expect(result.status).toBe(DocumentStatus.SIGNED);
    expect(savedDocument.signaturePath).toMatch(/\.jpg$/);
    const signedPdf = await PDFDocument.load(
      await files.read(savedDocument.pdfPath),
    );
    expect(
      signedPdf
        .getPages()[0]
        .node.Resources()
        ?.lookup(PDFName.of('XObject'), PDFDict)
        ?.keys().length,
    ).toBeGreaterThan(0);
  });

  it('embeds a transparent PNG signature into a valid signed PDF', async () => {
    await createDraft();
    const savedDocument = (await documentRepository.save.mock.results[0]
      .value) as Document;
    documentRepository.findOne.mockResolvedValue(savedDocument);
    const transparentPng = makePng(2, 2, 0);

    await service.sign(savedDocument.id, {
      buffer: transparentPng,
      size: transparentPng.length,
      mimetype: 'image/png',
    } as Express.Multer.File);

    const signedPdf = await PDFDocument.load(
      await files.read(savedDocument.pdfPath),
    );
    const xObjects = signedPdf
      .getPages()
      .at(-1)
      ?.node.Resources()
      ?.lookup(PDFName.of('XObject'), PDFDict);
    expect(xObjects?.keys().length).toBeGreaterThan(0);
    expect(savedDocument.status).toBe(DocumentStatus.SIGNED);
  });

  it('rejects invalid images and oversized signature buffers', async () => {
    await createDraft();
    const savedDocument = (await documentRepository.save.mock.results[0]
      .value) as Document;
    documentRepository.findOne.mockResolvedValue(savedDocument);

    await expect(
      service.sign(savedDocument.id, {
        buffer: Buffer.from('not an image'),
        size: 12,
        mimetype: 'image/png',
      } as Express.Multer.File),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.sign(savedDocument.id, {
        buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
        size: 5 * 1024 * 1024 + 1,
        mimetype: 'image/png',
      } as Express.Multer.File),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects PNG and JPEG dimensions before image decoding', async () => {
    const invalidDimensions = [
      makePng(MAX_SIGNATURE_WIDTH + 1, 1),
      makeJpeg(MAX_SIGNATURE_WIDTH + 1, 1),
      makePng(2000, Math.floor(MAX_SIGNATURE_PIXELS / 2000) + 1),
      makeJpeg(1, MAX_SIGNATURE_HEIGHT + 1),
    ];

    for (const buffer of invalidDimensions) {
      await expect(
        service.sign('22222222-2222-4222-8222-222222222222', {
          buffer,
          size: buffer.length,
          mimetype: 'application/octet-stream',
        } as Express.Multer.File),
      ).rejects.toMatchObject({
        status: 400,
        message: 'Signature image dimensions exceed the allowed limits',
      });
    }
  });

  it('returns not found when attempting to sign a nonexistent document', async () => {
    documentRepository.findOne.mockResolvedValue(null);

    await expect(
      service.sign('33333333-3333-4333-8333-333333333333', {
        buffer: makePng(),
        size: makePng().length,
        mimetype: 'image/png',
      } as Express.Multer.File),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects file paths that escape the uploads directory', () => {
    expect(() => files.resolvePath('uploads/../../.env')).toThrow(
      'Stored file path is outside the uploads directory',
    );
  });

  it('removes the generated PDF when document persistence fails', async () => {
    documentRepository.save.mockRejectedValueOnce(
      new Error('database failure'),
    );

    await expect(createDraft()).rejects.toThrow('database failure');
    const { readdir } = await import('node:fs/promises');
    expect(
      await readdir(resolve(projectRoot, 'uploads/documents')),
    ).toHaveLength(0);
  });

  it('paginates maximum-length observations and keeps the signature area on the final page', async () => {
    const mediumBytes = await generateStudentDocumentPdf(
      {
        id: '11111111-1111-4111-8111-111111111111',
        fullName: 'Mădălina Popescu',
        email: 'madalina@example.com',
        course: 'Computer Science',
        observations: 'A medium observation. '.repeat(20),
      } as Student,
      new Date('2026-01-01T00:00:00.000Z'),
    );
    expect((await PDFDocument.load(mediumBytes)).getPageCount()).toBe(1);

    const maxObservation = `${'Ștefan Țepeș '.repeat(153)}${'x'.repeat(11)}`;
    expect(maxObservation.length).toBe(2000);
    const bytes = await generateStudentDocumentPdf(
      {
        id: '11111111-1111-4111-8111-111111111111',
        fullName: 'Mădălina Popescu',
        email: 'madalina@example.com',
        course: 'Computer Science',
        observations: maxObservation,
      } as Student,
      new Date('2026-01-01T00:00:00.000Z'),
    );
    const pdf = await PDFDocument.load(bytes);

    expect(pdf.getPageCount()).toBeGreaterThan(1);
    for (const page of pdf.getPages()) {
      const { width, height } = page.getSize();
      expect(width).toBe(612);
      expect(height).toBe(792);
    }
    expect(extractToUnicodeMaps(pdf).join('\n')).toContain('<0218>');
  });

  it('fits wide, tall, and small signatures inside a separate image area', async () => {
    const imageArea = { x: 78, y: 68, width: 456, height: 82 };
    const cases = [
      { width: 3000, height: 200 },
      { width: 200, height: 1500 },
      { width: 20, height: 10 },
    ];

    for (const dimensions of cases) {
      const placement = fitSignature(
        dimensions.width,
        dimensions.height,
        imageArea,
      );
      expect(placement.x).toBeGreaterThanOrEqual(imageArea.x);
      expect(placement.y).toBeGreaterThanOrEqual(imageArea.y);
      expect(placement.x + placement.width).toBeLessThanOrEqual(
        imageArea.x + imageArea.width,
      );
      expect(placement.y + placement.height).toBeLessThanOrEqual(
        imageArea.y + imageArea.height,
      );
      expect(placement.width / placement.height).toBeCloseTo(
        dimensions.width / dimensions.height,
      );
    }
  });

  it('allows only one concurrent signing transaction to succeed', async () => {
    await createDraft();
    const savedDocument = (await documentRepository.save.mock.results[0]
      .value) as Document;
    documentRepository.findOne.mockResolvedValue(savedDocument);
    let tail: Promise<void> = Promise.resolve();
    dataSource.transaction.mockImplementation(async (callback) => {
      const previous = tail;
      let release!: () => void;
      tail = new Promise<void>((resolve) => {
        release = resolve;
      });
      await previous;
      try {
        return await callback(transactionManager);
      } finally {
        release();
      }
    });

    const file = {
      buffer: makePng(1, 1, 0),
      size: makePng(1, 1, 0).length,
      mimetype: 'image/png',
    } as Express.Multer.File;
    const results = await Promise.allSettled([
      service.sign(savedDocument.id, file),
      service.sign(savedDocument.id, file),
    ]);

    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(
      results.filter(
        (result) =>
          result.status === 'rejected' &&
          result.reason instanceof ConflictException,
      ),
    ).toHaveLength(1);
  });

  it('restores the original PDF when a filesystem move fails during signing', async () => {
    await createDraft();
    const savedDocument = (await documentRepository.save.mock.results[0]
      .value) as Document;
    documentRepository.findOne.mockResolvedValue(savedDocument);
    const originalPdf = await files.read(savedDocument.pdfPath);
    const move = files.move.bind(files);
    vi.spyOn(files, 'move')
      .mockImplementationOnce((source, destination) =>
        move(source, destination),
      )
      .mockRejectedValueOnce(new Error('simulated file move failure'));

    await expect(
      service.sign(savedDocument.id, {
        buffer: makePng(),
        size: makePng().length,
        mimetype: 'image/png',
      } as Express.Multer.File),
    ).rejects.toThrow('simulated file move failure');

    expect(await files.read(savedDocument.pdfPath)).toEqual(originalPdf);
    const { readdir } = await import('node:fs/promises');
    expect(
      await readdir(resolve(projectRoot, 'uploads/signatures')),
    ).toHaveLength(0);
    expect(
      (await readdir(resolve(projectRoot, 'uploads/documents'))).filter(
        (name) => name.endsWith('.tmp'),
      ),
    ).toHaveLength(0);
  });

  it('restores files when document persistence fails during signing', async () => {
    await createDraft();
    const savedDocument = (await documentRepository.save.mock.results[0]
      .value) as Document;
    documentRepository.findOne.mockResolvedValue(savedDocument);
    const originalPdf = await files.read(savedDocument.pdfPath);
    documentRepository.save.mockRejectedValueOnce(
      new Error('database failure'),
    );

    await expect(
      service.sign(savedDocument.id, {
        buffer: makePng(),
        size: makePng().length,
        mimetype: 'image/png',
      } as Express.Multer.File),
    ).rejects.toThrow('database failure');

    expect(await files.read(savedDocument.pdfPath)).toEqual(originalPdf);
    const { readdir } = await import('node:fs/promises');
    expect(
      await readdir(resolve(projectRoot, 'uploads/signatures')),
    ).toHaveLength(0);
  });
});
