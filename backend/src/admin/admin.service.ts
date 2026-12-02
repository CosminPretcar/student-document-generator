import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { And, LessThan, MoreThanOrEqual, Repository } from 'typeorm';
import { Document, DocumentStatus } from '../documents/entities/document.entity.js';
import { DocumentFilesService } from '../documents/document-files.service.js';
import { Student } from '../students/entities/student.entity.js';
import { AdminDocumentsQueryDto } from './dto/admin-documents-query.dto.js';

function isMissingFile(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'ENOENT'
  );
}

function upperDateBoundary(value: string): Date {
  const date = new Date(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return date;
}

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    @InjectRepository(Document)
    private readonly documents: Repository<Document>,
    @InjectRepository(Student)
    private readonly students: Repository<Student>,
    private readonly files: DocumentFilesService,
  ) {}

  async getDashboardStats() {
    const now = new Date();
    const monthStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
    );
    const nextMonthStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
    );

    const [totalDocuments, signedDocuments, documentsThisMonth, totalStudents] =
      await Promise.all([
        this.documents.count(),
        this.documents.count({ where: { status: DocumentStatus.SIGNED } }),
        this.documents.count({
          where: {
            generatedAt: And(
              MoreThanOrEqual(monthStart),
              LessThan(nextMonthStart),
            ),
          },
        }),
        this.students.count(),
      ]);

    return {
      totalDocuments,
      signedDocuments,
      documentsThisMonth,
      totalStudents,
    };
  }

  async listSignedDocuments(query: AdminDocumentsQueryDto) {
    const toIsDateOnly = query.to
      ? /^\d{4}-\d{2}-\d{2}$/.test(query.to)
      : false;
    if (
      query.from &&
      query.to &&
      (toIsDateOnly
        ? new Date(query.from) >= upperDateBoundary(query.to)
        : new Date(query.from) > upperDateBoundary(query.to))
    ) {
      throw new BadRequestException('The from date must not be after the to date');
    }

    const queryBuilder = this.documents
      .createQueryBuilder('document')
      .leftJoinAndSelect('document.student', 'student')
      .select([
        'document.id',
        'document.status',
        'document.generatedAt',
        'document.signedAt',
        'student.fullName',
        'student.email',
        'student.course',
      ])
      .where('document.status = :status', { status: DocumentStatus.SIGNED });

    const search = query.search?.trim();
    if (search) {
      queryBuilder.andWhere(
        '(student.fullName ILIKE :search OR student.email ILIKE :search)',
        { search: `%${search}%` },
      );
    }
    if (query.course?.trim()) {
      queryBuilder.andWhere('student.course = :course', {
        course: query.course.trim(),
      });
    }
    if (query.from) {
      queryBuilder.andWhere('document.generatedAt >= :from', {
        from: new Date(query.from),
      });
    }
    if (query.to) {
      const end = upperDateBoundary(query.to);
      queryBuilder.andWhere(
        /^\d{4}-\d{2}-\d{2}$/.test(query.to)
          ? 'document.generatedAt < :to'
          : 'document.generatedAt <= :to',
        { to: end },
      );
    }

    const [documents, total] = await queryBuilder
      .orderBy('document.generatedAt', query.sortOrder)
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();

    return {
      data: documents.map((document) => ({
        id: document.id,
        status: document.status,
        generatedAt: document.generatedAt,
        signedAt: document.signedAt,
        student: {
          fullName: document.student.fullName,
          email: document.student.email,
          course: document.student.course,
        },
      })),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async getDocumentDetails(id: string) {
    const document = await this.documents
      .createQueryBuilder('document')
      .leftJoinAndSelect('document.student', 'student')
      .select([
        'document.id',
        'document.status',
        'document.generatedAt',
        'document.signedAt',
        'student.fullName',
        'student.email',
        'student.course',
        'student.observations',
      ])
      .where('document.id = :id', { id })
      .getOne();

    if (!document) throw new NotFoundException('Document not found');
    return {
      id: document.id,
      status: document.status,
      generatedAt: document.generatedAt,
      signedAt: document.signedAt,
      student: {
        fullName: document.student.fullName,
        email: document.student.email,
        course: document.student.course,
        observations: document.student.observations,
      },
    };
  }

  async getSignedPdf(id: string): Promise<Buffer> {
    const document = await this.documents.findOne({
      where: { id },
      select: { id: true, status: true, pdfPath: true },
    });
    if (!document) throw new NotFoundException('Document not found');
    if (document.status !== DocumentStatus.SIGNED) {
      throw new BadRequestException('Only signed documents can be downloaded');
    }
    try {
      return await this.files.read(document.pdfPath);
    } catch (error) {
      if (isMissingFile(error)) {
        throw new NotFoundException('Signed document PDF is unavailable');
      }
      this.logger.error(
        `Unable to read signed document PDF ${id}`,
        error instanceof Error ? error.stack : String(error),
      );
      throw new InternalServerErrorException('Unable to read signed document PDF');
    }
  }

  async getSignature(id: string): Promise<{ bytes: Buffer; contentType: string; extension: string }> {
    const document = await this.documents.findOne({
      where: { id },
      select: { id: true, status: true, signaturePath: true },
    });
    if (!document) throw new NotFoundException('Document not found');
    if (document.status !== DocumentStatus.SIGNED) {
      throw new BadRequestException('Only signed documents have a signature');
    }
    if (!document.signaturePath) {
      throw new NotFoundException('Document signature is unavailable');
    }

    const extension = document.signaturePath.endsWith('.png')
      ? 'png'
      : document.signaturePath.endsWith('.jpg')
        ? 'jpg'
        : undefined;
    if (!extension) {
      throw new InternalServerErrorException('Stored signature format is invalid');
    }

    try {
      return {
        bytes: await this.files.read(document.signaturePath),
        contentType: extension === 'png' ? 'image/png' : 'image/jpeg',
        extension,
      };
    } catch (error) {
      if (isMissingFile(error)) {
        throw new NotFoundException('Document signature is unavailable');
      }
      this.logger.error(
        `Unable to read signature for document ${id}`,
        error instanceof Error ? error.stack : String(error),
      );
      throw new InternalServerErrorException('Unable to read document signature');
    }
  }
}
