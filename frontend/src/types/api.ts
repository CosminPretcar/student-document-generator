export interface StudentFormData {
  fullName: string;
  email: string;
  course: string;
  observations: string;
}

export interface StudentInformation {
  fullName: string;
  email: string;
  course: string;
  observations: string | null;
}

export interface CreatedStudentInformation extends StudentInformation {
  id: string;
}

export type DocumentStatus = 'DRAFT' | 'SIGNED';

export interface DocumentCreationResponse {
  id: string;
  accessToken: string;
  status: DocumentStatus;
  generatedAt: string;
  student: CreatedStudentInformation;
}

export interface DocumentDetailResponse {
  id: string;
  status: DocumentStatus;
  generatedAt: string;
  signedAt: string | null;
  student: StudentInformation;
}

export interface SignatureUploadResponse {
  id: string;
  status: DocumentStatus;
  generatedAt: string;
  student: CreatedStudentInformation;
}

export interface ApiErrorResponse {
  statusCode: number;
  message: string | string[];
  error: string;
  timestamp: string;
  path: string;
}
