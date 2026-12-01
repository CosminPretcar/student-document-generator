import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpExceptionFilter } from '../common/http-exception.filter.js';
import { DocumentsController } from './documents.controller.js';
import { DocumentsService } from './documents.service.js';

describe('DocumentsController signature upload interceptor', () => {
  const documentId = '22222222-2222-4222-8222-222222222222';
  const documents = {
    create: vi.fn(),
    getById: vi.fn(),
    getPdf: vi.fn(),
    sign: vi.fn(),
  };
  let app: INestApplication;

  beforeEach(async () => {
    vi.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      controllers: [DocumentsController],
      providers: [{ provide: DocumentsService, useValue: documents }],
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
      .attach('signature', Buffer.from('small test payload'), 'signature.png');

    expect(response.status).toBe(201);
    expect(documents.sign).toHaveBeenCalledOnce();
    expect(documents.sign.mock.calls[0][0]).toBe(documentId);
    expect(documents.sign.mock.calls[0][1].originalname).toBe('signature.png');
  });

  it('rejects multipart fields and additional parts with consistent 400 responses', async () => {
    const fieldResponse = await request(app.getHttpServer())
      .post(`/api/documents/${documentId}/signature`)
      .field('unexpected', 'value');
    const partsResponse = await request(app.getHttpServer())
      .post(`/api/documents/${documentId}/signature`)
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
      .attach('signature', Buffer.alloc(5 * 1024 * 1024 + 1), 'large.png');

    expect(response.status).toBe(413);
    expect(response.body).toMatchObject({
      statusCode: 413,
      message: 'Uploaded file exceeds the 5 MB limit',
    });
    expect(documents.sign).not.toHaveBeenCalled();
  });
});
