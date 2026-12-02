import {
  ValidationPipe,
  type INestApplication,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { createHmac } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminApiEnabledGuard } from '../admin/admin-api-enabled.guard.js';
import { AdminController } from '../admin/admin.controller.js';
import { AdminService } from '../admin/admin.service.js';
import { HttpExceptionFilter } from '../common/http-exception.filter.js';
import { AuthController } from './auth.controller.js';
import {
  AUTH_COOKIE_NAME,
  JWT_AUDIENCE,
  JWT_ISSUER,
} from './auth.constants.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { OriginValidationGuard } from './guards/origin-validation.guard.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';

const JWT_SECRET = 'test-only-secret-that-is-at-least-32-bytes';
const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const adminIdentity = { id: ADMIN_ID, email: 'admin@example.com' };

describe('Authentication and admin HTTP routes', () => {
  const auth = {
    login: vi.fn(),
    findAuthenticatedAdmin: vi.fn(),
  };
  const adminService = {
    getDashboardStats: vi.fn(),
    listSignedDocuments: vi.fn(),
    getDocumentDetails: vi.fn(),
    getSignedPdf: vi.fn(),
    getSignature: vi.fn(),
  };
  let app: INestApplication;
  let jwt: JwtService;
  let enabled = true;
  let nodeEnv = 'development';

  async function createApp() {
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: JWT_SECRET,
          signOptions: {
            expiresIn: '30m',
            issuer: JWT_ISSUER,
            audience: JWT_AUDIENCE,
          },
        }),
      ],
      controllers: [AuthController, AdminController],
      providers: [
        JwtStrategy,
        JwtAuthGuard,
        OriginValidationGuard,
        AdminApiEnabledGuard,
        { provide: AuthService, useValue: auth },
        { provide: AdminService, useValue: adminService },
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: (key: string) =>
              key === 'FRONTEND_URL' ? 'http://localhost:5173' : JWT_SECRET,
            get: (key: string) =>
              key === 'NODE_ENV'
                ? nodeEnv
                : key === 'ADMIN_API_ENABLED'
                  ? String(enabled)
                  : undefined,
          },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    jwt = app.get(JwtService);
  }

  async function validToken(): Promise<string> {
    return jwt.signAsync({ sub: ADMIN_ID, email: adminIdentity.email });
  }

  function tokenWithoutExpiry(): string {
    const header = Buffer.from(
      JSON.stringify({ alg: 'HS256', typ: 'JWT' }),
    ).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({
        sub: ADMIN_ID,
        email: adminIdentity.email,
        iat: Math.floor(Date.now() / 1000),
        iss: JWT_ISSUER,
        aud: JWT_AUDIENCE,
      }),
    ).toString('base64url');
    const signature = createHmac('sha256', JWT_SECRET)
      .update(`${header}.${payload}`)
      .digest('base64url');
    return `${header}.${payload}.${signature}`;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    enabled = true;
    nodeEnv = 'development';
    auth.findAuthenticatedAdmin.mockResolvedValue(adminIdentity);
    adminService.getDashboardStats.mockResolvedValue({
      totalDocuments: 2,
      signedDocuments: 1,
      documentsThisMonth: 1,
      totalStudents: 2,
    });
  });

  afterEach(async () => {
    await app?.close();
  });

  it('sets an HttpOnly, SameSite=Strict cookie without returning the JWT', async () => {
    auth.login.mockResolvedValue({
      admin: adminIdentity,
      accessToken: 'issued.jwt.value',
    });
    await createApp();

    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', 'http://localhost:5173')
      .send({ email: adminIdentity.email, password: 'a-secure-password' })
      .expect(201);

    expect(response.body).toEqual({ admin: adminIdentity });
    expect(JSON.stringify(response.body)).not.toContain('issued.jwt.value');
    expect(response.headers['set-cookie'][0]).toContain(`${AUTH_COOKIE_NAME}=`);
    expect(response.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
    expect(response.headers['set-cookie'][0]).toMatch(/SameSite=Strict/i);
    expect(response.headers['set-cookie'][0]).toContain('Path=/api');
    expect(auth.login).toHaveBeenCalledWith(
      adminIdentity.email,
      'a-secure-password',
    );
  });

  it('sets Secure on the authentication cookie in production', async () => {
    nodeEnv = 'production';
    auth.login.mockResolvedValue({
      admin: adminIdentity,
      accessToken: 'issued.jwt.value',
    });
    await createApp();

    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', 'http://localhost:5173')
      .send({ email: adminIdentity.email, password: 'a-secure-password' })
      .expect(201);

    expect(response.headers['set-cookie'][0]).toMatch(/Secure/i);
  });

  it('validates missing credentials and rejects an untrusted login origin', async () => {
    await createApp();

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', 'http://localhost:5173')
      .send({ email: adminIdentity.email })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', 'https://untrusted.example')
      .send({ email: adminIdentity.email, password: 'password' })
      .expect(403);
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('clears the authentication cookie on logout', async () => {
    await createApp();

    const response = await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Origin', 'http://localhost:5173')
      .expect(201);

    expect(response.body).toEqual({ message: 'Logged out' });
    expect(response.headers['set-cookie'][0]).toContain(`${AUTH_COOKIE_NAME}=`);
    expect(response.headers['set-cookie'][0]).toMatch(/Expires=/i);
    expect(response.headers['set-cookie'][0]).toContain('Path=/api');
  });

  it('rejects missing, invalid, and expired JWT cookies for /auth/me', async () => {
    await createApp();
    const expiredToken = await jwt.signAsync(
      { sub: ADMIN_ID, email: adminIdentity.email },
      { expiresIn: '-1s' },
    );
    const wrongIssuerToken = await jwt.signAsync(
      { sub: ADMIN_ID, email: adminIdentity.email },
      { issuer: 'untrusted-issuer', audience: JWT_AUDIENCE },
    );
    const missingExpiryToken = tokenWithoutExpiry();

    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', `${AUTH_COOKIE_NAME}=not-a-jwt`)
      .expect(401);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', `${AUTH_COOKIE_NAME}=${expiredToken}`)
      .expect(401);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', `${AUTH_COOKIE_NAME}=${wrongIssuerToken}`)
      .expect(401);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', `${AUTH_COOKIE_NAME}=${missingExpiryToken}`)
      .expect(401);
    expect(auth.findAuthenticatedAdmin).not.toHaveBeenCalled();
  });

  it('returns only safe administrator information for a valid JWT cookie', async () => {
    await createApp();
    const token = await validToken();

    const response = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', `${AUTH_COOKIE_NAME}=${token}`)
      .expect(200);

    expect(response.body).toEqual({ admin: adminIdentity });
    expect(response.body.admin).not.toHaveProperty('passwordHash');
    expect(auth.findAuthenticatedAdmin).toHaveBeenCalledWith(ADMIN_ID);
  });

  it('requires JWT authentication in addition to the enabled admin feature switch', async () => {
    await createApp();
    await request(app.getHttpServer())
      .get('/api/admin/dashboard/stats')
      .expect(401);

    const token = await validToken();
    const response = await request(app.getHttpServer())
      .get('/api/admin/dashboard/stats')
      .set('Cookie', `${AUTH_COOKIE_NAME}=${token}`)
      .expect(200);
    expect(response.body).toMatchObject({ signedDocuments: 1 });
    expect(adminService.getDashboardStats).toHaveBeenCalledOnce();
  });

  it('keeps admin endpoints disabled when the feature switch is false', async () => {
    enabled = false;
    await createApp();

    await request(app.getHttpServer())
      .get('/api/admin/dashboard/stats')
      .expect(403);
    expect(adminService.getDashboardStats).not.toHaveBeenCalled();
  });
});
