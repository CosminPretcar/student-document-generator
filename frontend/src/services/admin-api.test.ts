import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiBlob, apiRequest } from './api';
import {
  getAdminDocument,
  getAdminDocuments,
  getAdminPdf,
  getAdminSignature,
} from './admin-api';

vi.mock('./api', () => ({
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  },
  apiBlob: vi.fn(),
  apiRequest: vi.fn(),
}));

const requestMock = vi.mocked(apiRequest);
const blobMock = vi.mocked(apiBlob);

describe('admin API services', () => {
  beforeEach(() => {
    requestMock.mockReset();
    blobMock.mockReset();
  });

  it('serializes filters, pagination and sorting for the backend', async () => {
    requestMock.mockResolvedValue({ data: [], meta: {} } as never);

    await getAdminDocuments({
      page: 3,
      limit: 25,
      search: 'Ada Lovelace',
      course: 'Mathematics',
      from: '2026-03-01',
      to: '2026-03-31',
      sortBy: 'generatedAt',
      sortOrder: 'ASC',
    });

    expect(requestMock).toHaveBeenCalledWith(
      '/admin/documents?page=3&limit=25&sortBy=generatedAt&sortOrder=ASC&search=Ada+Lovelace&course=Mathematics&from=2026-03-01&to=2026-03-31',
    );
  });

  it('uses the document detail, PDF and signature endpoints with encoded IDs', async () => {
    requestMock.mockResolvedValue({ id: 'doc/id' } as never);
    blobMock.mockResolvedValue(new Blob());

    await getAdminDocument('doc/id');
    await getAdminPdf('doc/id');
    await getAdminSignature('doc/id');

    expect(requestMock).toHaveBeenCalledWith('/admin/documents/doc%2Fid');
    expect(blobMock).toHaveBeenNthCalledWith(
      1,
      '/admin/documents/doc%2Fid/download',
    );
    expect(blobMock).toHaveBeenNthCalledWith(
      2,
      '/admin/documents/doc%2Fid/signature',
    );
  });

  it('reports an empty JSON response rather than pretending it is valid data', async () => {
    requestMock.mockResolvedValue(undefined);

    await expect(
      getAdminDocument('22222222-2222-4222-8222-222222222222'),
    ).rejects.toMatchObject({
      message: 'The server returned an empty response.',
      status: 502,
    });
  });
});
