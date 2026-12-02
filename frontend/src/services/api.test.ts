import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiBlob, apiRequest } from './api';
import { storeDocumentAccessToken } from '../utils/document-access-token';

const fetchMock = vi.fn<typeof fetch>();

describe('central API client', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    window.sessionStorage.clear();
  });

  it('sends JSON requests to the configured API URL', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ id: 'doc-1' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(
      apiRequest<{ id: string }>('/documents', {
        method: 'POST',
        body: JSON.stringify({ fullName: 'Ada Lovelace' }),
      }),
    ).resolves.toEqual({ id: 'doc-1' });

    const [url, options] = fetchMock.mock.calls[0] ?? [];
    expect(url).toMatch(/\/api\/documents$/);
    expect(new Headers(options?.headers).get('Content-Type')).toBe('application/json');
  });

  it('does not set multipart Content-Type for FormData uploads', async () => {
    storeDocumentAccessToken('doc-1', 'doc-token');
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    const body = new FormData();
    body.append('signature', new Blob(['image']), 'signature.png');

    await apiRequest('/documents/doc-1/signature', { method: 'POST', body });

    const options = fetchMock.mock.calls[0]?.[1];
    expect(options?.body).toBe(body);
    expect(new Headers(options?.headers).has('Content-Type')).toBe(false);
    expect(new Headers(options?.headers).get('X-Document-Access-Token')).toBe(
      'doc-token',
    );
  });

  it('returns PDF responses as blobs', async () => {
    storeDocumentAccessToken('doc-1', 'doc-token');
    const pdf = new Blob(['%PDF'], { type: 'application/pdf' });
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'Content-Type': 'application/pdf' }),
      blob: vi.fn().mockResolvedValue(pdf),
    } as unknown as Response);

    const result = await apiBlob('/documents/doc-1/pdf');
    expect(result).toBeInstanceOf(Blob);
    expect(await result.text()).toBe('%PDF');
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(
      new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get(
        'X-Document-Access-Token',
      ),
    ).toBe('doc-token');
    expect(fetchMock.mock.calls[0]?.[1]?.credentials).toBe('include');
  });

  it('does not send a student document request without its access token', async () => {
    await expect(apiRequest('/documents/doc-1')).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      message: expect.stringContaining('access token'),
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('normalizes backend error messages into ApiError', async () => {
    storeDocumentAccessToken('doc-1', 'doc-token');
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ message: ['Invalid image', 'Try again'] }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(apiRequest('/documents/doc-1/signature')).rejects.toMatchObject({
      name: 'ApiError',
      message: 'Invalid image, Try again',
      status: 400,
    } satisfies Partial<ApiError>);
  });

  it('rejects successful responses that do not contain the expected JSON payload', async () => {
    fetchMock.mockResolvedValue(
      new Response('created', {
        status: 200,
        headers: { 'Content-Type': 'text/plain' },
      }),
    );

    await expect(apiRequest('/documents')).rejects.toMatchObject({
      name: 'ApiError',
      message: 'The server returned an unexpected response format.',
      status: 200,
    });
  });
});
