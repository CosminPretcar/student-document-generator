import type {
  ApiErrorResponse,
  DocumentCreationResponse,
  DocumentDetailResponse,
  DocumentStatus,
  StudentInformation,
} from '../types/api';

const API_URL =
  import.meta.env.VITE_API_URL?.replace(/\/$/, '') ??
  'http://localhost:3000/api';

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

async function createApiError(response: Response): Promise<ApiError> {
  const contentType = response.headers.get('content-type') ?? '';
  const payload: unknown = contentType.includes('application/json')
    ? await response
        .clone()
        .json()
        .catch(() => undefined)
    : undefined;

  if (isRecord(payload) && typeof payload.message === 'string') {
    return new ApiError(payload.message, response.status);
  }
  if (
    isRecord(payload) &&
    Array.isArray(payload.message) &&
    payload.message.every((message) => typeof message === 'string')
  ) {
    return new ApiError(payload.message.join(', '), response.status);
  }
  return new ApiError(
    `Request failed with status ${response.status}`,
    response.status,
  );
}

function requestHeaders(options: RequestInit): Headers {
  const headers = new Headers(options.headers);
  const hasBody = options.body !== undefined && options.body !== null;
  const isFormData =
    typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (hasBody && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return headers;
}

async function request(path: string, options: RequestInit): Promise<Response> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: requestHeaders(options),
  });
  if (!response.ok) throw await createApiError(response);
  return response;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T | undefined> {
  const response = await request(path, options);
  if (response.status === 204) return undefined;

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    throw new ApiError(
      'The server returned an unexpected response format.',
      response.status,
    );
  }
  return (await response.json()) as T;
}

export async function apiBlob(
  path: string,
  options: RequestInit = {},
): Promise<Blob> {
  const response = await request(path, options);
  return response.blob();
}

export type {
  ApiErrorResponse,
  DocumentCreationResponse,
  DocumentDetailResponse,
  DocumentStatus,
  StudentInformation,
};
