import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpExceptionFilter } from '../common/http-exception.filter.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { AdminApiEnabledGuard } from './admin-api-enabled.guard.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';

describe('AdminController security and query validation', () => {
  const admin = {
    getDashboardStats: vi.fn(),
    listSignedDocuments: vi.fn(),
    getDocumentDetails: vi.fn(),
    getSignedPdf: vi.fn(),
    getSignature: vi.fn(),
  };
  let app: INestApplication | undefined;

  async function createApp(enabled: boolean, nodeEnv = 'development') {
    const moduleBuilder = Test.createTestingModule({
      controllers: [AdminController],
      providers: [
        AdminApiEnabledGuard,
        { provide: AdminService, useValue: admin },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) =>
              key === 'ADMIN_API_ENABLED'
                ? String(enabled)
                : key === 'NODE_ENV'
                  ? nodeEnv
                  : undefined,
          },
        },
      ],
    });
    const moduleRef = await moduleBuilder
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(async () => {
    if (app) await app.close();
  });

  it('denies access by default when ADMIN_API_ENABLED is false', async () => {
    await createApp(false);
    const response = await request(app!.getHttpServer())
      .get('/api/admin/dashboard/stats')
      .expect(403);

    expect(response.body).toMatchObject({
      statusCode: 403,
      message: 'Admin API is disabled',
    });
    expect(admin.getDashboardStats).not.toHaveBeenCalled();
  });

  it('keeps admin endpoints disabled outside development', async () => {
    await createApp(true, 'production');
    await request(app!.getHttpServer())
      .get('/api/admin/dashboard/stats')
      .expect(403);
  });

  it('rejects non-whitelisted sorting fields and malformed UUIDs', async () => {
    await createApp(true);
    await request(app!.getHttpServer())
      .get('/api/admin/documents?sortBy=pdfPath&sortOrder=DESC')
      .expect(400);
    await request(app!.getHttpServer())
      .get('/api/admin/documents/not-a-uuid')
      .expect(400);
    await request(app!.getHttpServer())
      .get('/api/admin/documents?page=0&limit=1000')
      .expect(400);

    expect(admin.listSignedDocuments).not.toHaveBeenCalled();
    expect(admin.getDocumentDetails).not.toHaveBeenCalled();
  });

  it('transforms and defaults valid pagination and sorting query parameters', async () => {
    admin.listSignedDocuments.mockResolvedValue({ data: [], meta: {} });
    await createApp(true);
    await request(app!.getHttpServer())
      .get('/api/admin/documents?page=2&limit=25&sortOrder=ASC')
      .expect(200);

    expect(admin.listSignedDocuments).toHaveBeenCalledWith(
      expect.objectContaining({
        page: 2,
        limit: 25,
        sortBy: 'generatedAt',
        sortOrder: 'ASC',
      }),
    );
  });

  it('serves PDF downloads and inline signature previews with safe headers', async () => {
    const documentId = '22222222-2222-4222-8222-222222222222';
    admin.getSignedPdf.mockResolvedValue(Buffer.from('%PDF'));
    admin.getSignature.mockResolvedValue({
      bytes: Buffer.from('png'),
      contentType: 'image/png',
      extension: 'png',
    });
    await createApp(true);

    await request(app!.getHttpServer())
      .get(`/api/admin/documents/${documentId}/download`)
      .expect(200)
      .expect('Content-Type', /application\/pdf/)
      .expect(
        'Content-Disposition',
        `attachment; filename="student-document-${documentId}.pdf"`,
      );
    await request(app!.getHttpServer())
      .get(`/api/admin/documents/${documentId}/signature`)
      .expect(200)
      .expect('Content-Type', /image\/png/)
      .expect(
        'Content-Disposition',
        `inline; filename="student-signature-${documentId}.png"`,
      );
  });
});
