import type { DocumentStatus } from './api';

export interface AdminDashboardStats {
  totalDocuments: number;
  signedDocuments: number;
  documentsThisMonth: number;
  totalStudents: number;
}

export interface AdminDocumentListItem {
  id: string;
  status: DocumentStatus;
  generatedAt: string;
  signedAt: string | null;
  student: {
    fullName: string;
    email: string;
    course: string;
  };
}

export interface AdminDocumentsResponse {
  data: AdminDocumentListItem[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AdminDocumentDetails {
  id: string;
  status: DocumentStatus;
  generatedAt: string;
  signedAt: string | null;
  student: {
    fullName: string;
    email: string;
    course: string;
    observations: string | null;
  };
}

export interface AdminDocumentQuery {
  page: number;
  limit: number;
  search?: string;
  course?: string;
  from?: string;
  to?: string;
  sortBy: 'generatedAt';
  sortOrder: 'ASC' | 'DESC';
}
