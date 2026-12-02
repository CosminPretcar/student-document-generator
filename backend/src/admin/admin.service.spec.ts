import {
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import type { Repository } from 'typeorm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentFilesService } from '../documents/document-files.service.js';
import {
  Document,
  DocumentStatus,
} from '../documents/entities/document.entity.js';
import { Student } from '../students/entities/student.entity.js';
import { AdminService } from './admin.service.js';
import { AdminDocumentsQueryDto } from './dto/admin-documents-query.dto.js';

const documentId = '22222222-2222-4222-8222-222222222222';
const generatedAt = new Date('2026-03-15T12:00:00.000Z');
const student = {
  fullName: 'Ștefan Țepeș',
  email: 'stefan@example.com',
  course: 'Computer Science',
  observations: 'Admin-only note',
} as Student;
const signedDocument = {
  id: documentId,
  status: DocumentStatus.SIGNED,
  generatedAt,
  signedAt: new Date('2026-03-16T12:00:00.000Z'),
  pdfPath: 'uploads/documents/signed.pdf',
  signaturePath: 'uploads/signatures/signature.png',
  student,
  studentId: '11111111-1111-4111-8111-111111111111',
} as Document;

function createQueryBuilder() {
  const builder = {
    leftJoinAndSelect: vi.fn(),
    select: vi.fn(),
    where: vi.fn(),
    andWhere: vi.fn(),
    orderBy: vi.fn(),
    skip: vi.fn(),
    take: vi.fn(),
    getManyAndCount: vi.fn(),
    getOne: vi.fn(),
  };
  for (const method of [
    'leftJoinAndSelect',
    'select',
    'where',
    'andWhere',
    'orderBy',
    'skip',
    'take',
  ] as const) {
    builder[method].mockReturnValue(builder);
  }
  return builder;
}

describe('AdminService', () => {
  let service: AdminService;
  let documents: {
    count: ReturnType<typeof vi.fn>;
    findOne: ReturnType<typeof vi.fn>;
    createQueryBuilder: ReturnType<typeof vi.fn>;
  };
  let students: { count: ReturnType<typeof vi.fn> };
  let files: { read: ReturnType<typeof vi.fn> };
  let builder: ReturnType<typeof createQueryBuilder>;

  beforeEach(() => {
    builder = createQueryBuilder();
    documents = {
      count: vi.fn(),
      findOne: vi.fn(),
      createQueryBuilder: vi.fn(() => builder),
    };
    students = { count: vi.fn() };
    files = { read: vi.fn() };
    service = new AdminService(
      documents as unknown as Repository<Document>,
      students as unknown as Repository<Student>,
      files as unknown as DocumentFilesService,
    );
  });

  it('returns actual dashboard counts', async () => {
    documents.count
      .mockResolvedValueOnce(12)
      .mockResolvedValueOnce(7)
      .mockResolvedValueOnce(4);
    students.count.mockResolvedValue(9);

    await expect(service.getDashboardStats()).resolves.toEqual({
      totalDocuments: 12,
      signedDocuments: 7,
      documentsThisMonth: 4,
      totalStudents: 9,
    });
    expect(documents.count).toHaveBeenCalledTimes(3);
    expect(students.count).toHaveBeenCalledOnce();
  });

  it('lists only signed documents and applies search, course, date, sort and pagination', async () => {
    builder.getManyAndCount.mockResolvedValue([[signedDocument], 1]);
    const query: AdminDocumentsQueryDto = {
      page: 2,
      limit: 5,
      search: 'stefan',
      course: 'Computer Science',
      from: '2026-03-01',
      to: '2026-03-31',
      sortBy: 'generatedAt',
      sortOrder: 'ASC',
    };

    const result = await service.listSignedDocuments(query);

    expect(builder.where).toHaveBeenCalledWith(
      'document.status = :status',
      { status: DocumentStatus.SIGNED },
    );
    expect(builder.andWhere).toHaveBeenCalledWith(
      '(student.fullName ILIKE :search OR student.email ILIKE :search)',
      { search: '%stefan%' },
    );
    expect(builder.andWhere).toHaveBeenCalledWith(
      'student.course = :course',
      { course: 'Computer Science' },
    );
    expect(builder.andWhere).toHaveBeenCalledWith(
      'document.generatedAt >= :from',
      { from: new Date('2026-03-01') },
    );
    expect(builder.andWhere).toHaveBeenCalledWith(
      'document.generatedAt < :to',
      { to: new Date('2026-04-01T00:00:00.000Z') },
    );
    expect(builder.orderBy).toHaveBeenCalledWith('document.generatedAt', 'ASC');
    expect(builder.skip).toHaveBeenCalledWith(5);
    expect(builder.take).toHaveBeenCalledWith(5);
    expect(result).toEqual({
      data: [
        {
          id: documentId,
          status: DocumentStatus.SIGNED,
          generatedAt,
          signedAt: signedDocument.signedAt,
          student: {
            fullName: 'Ștefan Țepeș',
            email: 'stefan@example.com',
            course: 'Computer Science',
          },
        },
      ],
      meta: { page: 2, limit: 5, total: 1, totalPages: 1 },
    });
    expect(JSON.stringify(result)).not.toContain('uploads/');
  });

  it('rejects an inverted date range', async () => {
    await expect(
      service.listSignedDocuments({
        page: 1,
        limit: 10,
        from: '2026-04-01',
        to: '2026-03-31',
        sortBy: 'generatedAt',
        sortOrder: 'DESC',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns document details without internal file paths', async () => {
    builder.getOne.mockResolvedValue(signedDocument);

    await expect(service.getDocumentDetails(documentId)).resolves.toEqual({
      id: documentId,
      status: DocumentStatus.SIGNED,
      generatedAt,
      signedAt: signedDocument.signedAt,
      student: {
        fullName: 'Ștefan Țepeș',
        email: 'stefan@example.com',
        course: 'Computer Science',
        observations: 'Admin-only note',
      },
    });
    expect(builder.where).toHaveBeenCalledWith('document.id = :id', {
      id: documentId,
    });
  });

  it('returns not found when document details are missing', async () => {
    builder.getOne.mockResolvedValue(null);
    await expect(service.getDocumentDetails(documentId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('allows downloading signed PDFs and refuses drafts', async () => {
    documents.findOne.mockResolvedValue(signedDocument);
    files.read.mockResolvedValue(Buffer.from('%PDF'));
    await expect(service.getSignedPdf(documentId)).resolves.toEqual(
      Buffer.from('%PDF'),
    );
    expect(files.read).toHaveBeenCalledWith(signedDocument.pdfPath);

    documents.findOne.mockResolvedValue(
      Object.assign(new Document(), signedDocument, {
        status: DocumentStatus.DRAFT,
      }),
    );
    await expect(service.getSignedPdf(documentId)).rejects.toBeInstanceOf(
      BadRequestException,
    );

    documents.findOne.mockResolvedValue(signedDocument);
    files.read.mockRejectedValue(Object.assign(new Error('missing'), { code: 'ENOENT' }));
    await expect(service.getSignedPdf(documentId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('returns correct signature content type and handles missing signatures', async () => {
    documents.findOne.mockResolvedValue(signedDocument);
    files.read.mockResolvedValue(Buffer.from('png'));
    await expect(service.getSignature(documentId)).resolves.toEqual({
      bytes: Buffer.from('png'),
      contentType: 'image/png',
      extension: 'png',
    });

    documents.findOne.mockResolvedValue(
      Object.assign(new Document(), signedDocument, { signaturePath: null }),
    );
    await expect(service.getSignature(documentId)).rejects.toBeInstanceOf(
      NotFoundException,
    );

    documents.findOne.mockResolvedValue(signedDocument);
    files.read.mockRejectedValue(Object.assign(new Error('missing'), { code: 'ENOENT' }));
    await expect(service.getSignature(documentId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
