import { HttpStatus, Logger, type ArgumentsHost } from '@nestjs/common';
import { MulterError } from 'multer';
import { describe, expect, it, vi } from 'vitest';
import { HttpExceptionFilter } from './http-exception.filter.js';

describe('HttpExceptionFilter', () => {
  it('omits query parameters from error logs and response paths', () => {
    const response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
    const host = {
      switchToHttp: () => ({
        getResponse: () => response,
        getRequest: () => ({
          method: 'GET',
          url: '/api/admin/documents?search=synthetic-test@example.invalid',
        }),
      }),
    } as unknown as ArgumentsHost;
    const logError = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    new HttpExceptionFilter().catch(new Error('query failed'), host);

    expect(logError).toHaveBeenCalledWith(
      'GET /api/admin/documents',
      expect.any(String),
    );
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ path: '/api/admin/documents' }),
    );
    expect(JSON.stringify(response.json.mock.calls)).not.toContain('synthetic-test');
    logError.mockRestore();
  });

  it('maps Multer file size errors to HTTP 413', () => {
    const response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
    const host = {
      switchToHttp: () => ({
        getResponse: () => response,
        getRequest: () => ({ method: 'POST', url: '/api/documents/1/signature' }),
      }),
    } as unknown as ArgumentsHost;

    new HttpExceptionFilter().catch(new MulterError('LIMIT_FILE_SIZE'), host);

    expect(response.status).toHaveBeenCalledWith(
      HttpStatus.PAYLOAD_TOO_LARGE,
    );
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.PAYLOAD_TOO_LARGE,
        message: 'Uploaded file exceeds the 5 MB limit',
      }),
    );
  });
});
