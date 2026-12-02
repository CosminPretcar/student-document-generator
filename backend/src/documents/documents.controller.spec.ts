import { UnauthorizedException, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpExceptionFilter } from '../common/http-exception.filter.js';
import { ConfigService } from '@nestjs/config';
import { OriginValidationGuard } from '../auth/guards/origin-validation.guard.js';
import { DocumentsController } from './documents.controller.js';
import { DocumentsService } from './documents.service.js';

describe('DocumentsController signature upload interceptor', () => {
  const documentId = '22222222-2222-4222-8222-222222222222';
  const documents = {
    create: vi.fn(),
    getById: vi.fn(),
    getPdf: vi.fn(),
    sign: vi.fn(),
    verifyAccessToken: vi.fn(async (_id: string, token?: string) => {
      if (!token) {
        throw new UnauthorizedException('Invalid or missing document access token');
      }
    }),
  };
  let app: INestApplication;

  beforeEach(async () => {
    vi.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      controllers: [DocumentsController],
      providers: [
        { provide: DocumentsService, useValue: documents },
        OriginValidationGuard,
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: () => 'http://localhost:5173',
          },
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('passes a multipart signature file to the service', async () => {
    documents.sign.mockResolvedValue({ id: documentId, status: 'SIGNED' });

    const response = await request(app.getHttpServer())
      .post(`/api/documents/${documentId}/signature`)
      .set('Origin', 'http://localhost:5173')
      .set('X-Document-Access-Token', 'valid-document-token')
      .attach('signature', Buffer.from('small test payload'), 'signature.png');

    expect(response.status).toBe(201);
    expect(documents.sign).toHaveBeenCalledOnce();
    expect(documents.sign.mock.calls[0][0]).toBe(documentId);
    expect(documents.sign.mock.calls[0][1].originalname).toBe('signature.png');
  });

  it('rejects multipart fields and additional parts with consistent 400 responses', async () => {
    const fieldResponse = await request(app.getHttpServer())
      .post(`/api/documents/${documentId}/signature`)
      .set('Origin', 'http://localhost:5173')
      .field('unexpected', 'value');
    const partsResponse = await request(app.getHttpServer())
      .post(`/api/documents/${documentId}/signature`)
      .set('Origin', 'http://localhost:5173')
      .attach('signature', Buffer.from('first file'), 'first.png')
      .attach('extra', Buffer.from('second file'), 'second.png');

    expect(fieldResponse.status).toBe(400);
    expect(fieldResponse.body).toMatchObject({
      statusCode: 400,
      message: 'Invalid signature upload',
      path: `/api/documents/${documentId}/signature`,
    });
    expect(partsResponse.status).toBe(400);
    expect(partsResponse.body).toMatchObject({
      statusCode: 400,
      message: 'Invalid signature upload',
    });
    expect(documents.sign).not.toHaveBeenCalled();
  });

  it('rejects files larger than 5 MB through the actual Multer interceptor', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/documents/${documentId}/signature`)
      .set('Origin', 'http://localhost:5173')
      .set('X-Document-Access-Token', 'valid-document-token')
      .attach('signature', Buffer.alloc(5 * 1024 * 1024 + 1), 'large.png');

    expect(response.status).toBe(413);
    expect(response.body).toMatchObject({
      statusCode: 413,
      message: 'Uploaded file exceeds the 5 MB limit',
    });
    expect(documents.sign).not.toHaveBeenCalled();
  });

  it('requires the document access-token header on document detail requests', async () => {
    documents.getById.mockResolvedValue({ id: documentId });
    const missing = await request(app.getHttpServer())
      .get(`/api/documents/${documentId}`)
      .expect(401);
    const valid = await request(app.getHttpServer())
      .get(`/api/documents/${documentId}`)
      .set('X-Document-Access-Token', 'valid-document-token')
      .expect(200);

    expect(missing.body.message).toBe('Invalid or missing document access token');
    expect(documents.getById).toHaveBeenCalledWith(documentId);
    expect(valid.body).toEqual({ id: documentId });
  });

  it('rejects untrusted origins on state-changing authenticated requests', async () => {
    await request(app.getHttpServer())
      .post(`/api/documents/${documentId}/signature`)
      .set('Origin', 'https://untrusted.example')
      .set('X-Document-Access-Token', 'valid-document-token')
      .attach('signature', Buffer.from('small test payload'), 'signature.png')
      .expect(403);

    expect(documents.verifyAccessToken).not.toHaveBeenCalled();
    expect(documents.sign).not.toHaveBeenCalled();
  });
});
