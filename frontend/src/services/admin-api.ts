import { ApiError, apiBlob, apiRequest } from './api';
import type {
  AdminDashboardStats,
  AdminDocumentDetails,
  AdminDocumentQuery,
  AdminDocumentsResponse,
} from '../types/admin';

async function requiredJson<T>(path: string): Promise<T> {
  const result = await apiRequest<T>(path);
  if (result === undefined) {
    throw new ApiError('The server returned an empty response.', 502);
  }
  return result;
}

export function getAdminDashboardStats(): Promise<AdminDashboardStats> {
  return requiredJson('/admin/dashboard/stats');
}

export function getAdminDocuments(
  query: AdminDocumentQuery,
): Promise<AdminDocumentsResponse> {
  const params = new URLSearchParams();
  params.set('page', String(query.page));
  params.set('limit', String(query.limit));
  params.set('sortBy', query.sortBy);
  params.set('sortOrder', query.sortOrder);
  for (const [key, value] of Object.entries(query)) {
    if (
      key !== 'page' &&
      key !== 'limit' &&
      key !== 'sortBy' &&
      key !== 'sortOrder' &&
      value
    ) {
      params.set(key, String(value));
    }
  }
  return requiredJson(`/admin/documents?${params.toString()}`);
}

export function getAdminDocument(id: string): Promise<AdminDocumentDetails> {
  return requiredJson(`/admin/documents/${encodeURIComponent(id)}`);
}

export function getAdminPdf(id: string): Promise<Blob> {
  return apiBlob(`/admin/documents/${encodeURIComponent(id)}/download`);
}

export function getAdminSignature(id: string): Promise<Blob> {
  return apiBlob(`/admin/documents/${encodeURIComponent(id)}/signature`);
}
