import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { PDFDocument } from 'pdf-lib';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { DataSource } from 'typeorm';
import { Document, DocumentStatus } from './entities/document.entity.js';
import { Student } from '../students/entities/student.entity.js';
import { CreateDocumentDto } from './dto/create-document.dto.js';
import { DocumentFilesService } from './document-files.service.js';
import { embedSignature, generateStudentDocumentPdf } from './pdf-generator.js';
import { inspectSignatureImage } from './signature-image.js';

const MAX_SIGNATURE_SIZE = 5 * 1024 * 1024;

export interface DocumentSummary {
  id: string;
  status: DocumentStatus;
  generatedAt: Date;
  student: {
    id: string;
    fullName: string;
    email: string;
    course: string;
    observations: string | null;
  };
}

function isMissingFile(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'ENOENT'
  );
}

export { detectSignatureType } from './signature-image.js';

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly files: DocumentFilesService,
  ) {}

  async create(
    dto: CreateDocumentDto,
  ): Promise<DocumentSummary & { accessToken: string }> {
    let pdfPath: string | undefined;
    const accessToken = randomBytes(32).toString('base64url');
    const accessTokenHash = createHash('sha256')
      .update(accessToken, 'utf8')
      .digest('hex');

    try {
      const result = await this.dataSource.transaction(async (manager) => {
        const studentRepository = manager.getRepository(Student);
        const documentRepository = manager.getRepository(Document);
        const student = studentRepository.create({
          fullName: dto.fullName,
          email: dto.email,
          course: dto.course,
          observations: dto.observations?.trim() || null,
        });
        await studentRepository.save(student);

        const generatedAt = new Date();
        const pdfBytes = await generateStudentDocumentPdf(student, generatedAt);
        pdfPath = this.files.createDocumentPath();
        await this.files.writeNew(pdfPath, pdfBytes);

        const document = documentRepository.create({
          status: DocumentStatus.DRAFT,
          pdfPath,
          signaturePath: null,
          accessTokenHash,
          generatedAt,
          signedAt: null,
          studentId: student.id,
          student,
        });
        await documentRepository.save(document);

        return { ...this.toSummary(document, student), accessToken };
      });

      return result;
    } catch (error) {
      if (pdfPath) {
        await this.removeAfterFailure(pdfPath, error);
      }
      throw error;
    }
  }

  async verifyAccessToken(id: string, accessToken?: string): Promise<void> {
    if (!accessToken || accessToken.length > 128) {
      throw new UnauthorizedException('Invalid or missing document access token');
    }

    const document = await this.dataSource.getRepository(Document).findOne({
      where: { id },
      select: { id: true, accessTokenHash: true },
    });
    if (!document) {
      throw new UnauthorizedException('Invalid or missing document access token');
    }

    const providedHash = createHash('sha256')
      .update(accessToken, 'utf8')
      .digest();
    const storedHash = Buffer.from(document.accessTokenHash, 'hex');
    if (
      storedHash.length !== providedHash.length ||
      !timingSafeEqual(storedHash, providedHash)
    ) {
      throw new UnauthorizedException('Invalid or missing document access token');
    }
  }

  async getById(id: string) {
    const document = await this.dataSource.getRepository(Document).findOne({
      where: { id },
      relations: { student: true },
    });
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

  async getPdf(id: string): Promise<Buffer> {
    const document = await this.dataSource.getRepository(Document).findOne({
      where: { id },
      select: { id: true, pdfPath: true },
    });
    if (!document) throw new NotFoundException('Document not found');

    try {
      return await this.files.read(document.pdfPath);
    } catch (error) {
      if (isMissingFile(error)) {
        throw new NotFoundException('Document PDF is unavailable');
      }
      throw new InternalServerErrorException('Unable to read document PDF');
    }
  }

  async sign(id: string, file?: Express.Multer.File): Promise<DocumentSummary> {
    if (!file?.buffer?.length) {
      throw new BadRequestException('A PNG or JPEG signature file is required');
    }
    if (
      file.size > MAX_SIGNATURE_SIZE ||
      file.buffer.length > MAX_SIGNATURE_SIZE
    ) {
      throw new BadRequestException('Signature image must not exceed 5 MB');
    }

    const { type: imageType } = inspectSignatureImage(file.buffer);
    const imageBytes = Uint8Array.from(file.buffer);
    try {
      const probe = await PDFDocument.create();
      if (imageType === 'png') await probe.embedPng(imageBytes);
      else await probe.embedJpg(imageBytes);
    } catch (error) {
      this.logger.warn(
        `Uploaded signature failed image decoding: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new BadRequestException('Signature image contents are invalid');
    }

    let pdfPath: string | undefined;
    let backupPath: string | undefined;
    let temporaryPdfPath: string | undefined;
    let signaturePath: string | undefined;
    let originalMoved = false;
    let signedPdfMoved = false;

    try {
      const result = await this.dataSource.transaction(async (manager) => {
        const documentRepository = manager.getRepository(Document);
        const document = await documentRepository.findOne({
          where: { id },
          lock: { mode: 'pessimistic_write' },
        });
        if (!document) throw new NotFoundException('Document not found');
        if (document.status === DocumentStatus.SIGNED) {
          throw new ConflictException('Document has already been signed');
        }
        const student = await manager.getRepository(Student).findOne({
          where: { id: document.studentId },
        });
        if (!student) {
          throw new NotFoundException(
            'Student for this document was not found',
          );
        }

        pdfPath = document.pdfPath;
        const originalPdf = await this.readDocumentPdf(document.pdfPath);
        let signedPdf: Uint8Array;
        try {
          signedPdf = await embedSignature(originalPdf, imageBytes, imageType);
        } catch {
          throw new InternalServerErrorException(
            'Unable to embed the signature into the document',
          );
        }

        signaturePath = this.files.createSignaturePath(imageType);
        await this.files.writeNew(signaturePath, imageBytes);
        temporaryPdfPath = this.files.createTemporaryPath('documents');
        backupPath = this.files.createTemporaryPath('documents');
        await this.files.writeNew(temporaryPdfPath, signedPdf);
        await this.files.move(document.pdfPath, backupPath);
        originalMoved = true;
        await this.files.move(temporaryPdfPath, document.pdfPath);
        signedPdfMoved = true;

        document.signaturePath = signaturePath;
        document.signedAt = new Date();
        document.status = DocumentStatus.SIGNED;
        await documentRepository.save(document);

        return this.toSummary(document, student);
      });

      if (backupPath) await this.removeAfterSuccess(backupPath);
      return result;
    } catch (error) {
      await this.restoreSignatureFiles({
        pdfPath,
        backupPath,
        temporaryPdfPath,
        signaturePath,
        originalMoved,
        signedPdfMoved,
      });
      throw error;
    }
  }

  private async readDocumentPdf(relativePath: string): Promise<Buffer> {
    try {
      return await this.files.read(relativePath);
    } catch (error) {
      if (isMissingFile(error)) {
        throw new NotFoundException('Document PDF is unavailable');
      }
      throw new InternalServerErrorException('Unable to read document PDF');
    }
  }

  private toSummary(document: Document, student: Student): DocumentSummary {
    return {
      id: document.id,
      status: document.status,
      generatedAt: document.generatedAt,
      student: {
        id: student.id,
        fullName: student.fullName,
        email: student.email,
        course: student.course,
        observations: student.observations,
      },
    };
  }

  private async removeAfterFailure(
    path: string,
    originalError: unknown,
  ): Promise<void> {
    try {
      await this.files.remove(path);
    } catch (cleanupError) {
      this.logger.error(
        `Unable to remove a file after a failed transaction (${path})`,
        cleanupError instanceof Error
          ? cleanupError.stack
          : String(cleanupError),
      );
      if (originalError instanceof Error) {
        Object.defineProperty(originalError, 'cleanupError', {
          value: cleanupError,
        });
      }
    }
  }

  private async removeAfterSuccess(path: string): Promise<void> {
    try {
      await this.files.remove(path);
    } catch (error) {
      this.logger.error(
        `Unable to remove temporary backup file (${path})`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  private async restoreSignatureFiles(paths: {
    pdfPath?: string;
    backupPath?: string;
    temporaryPdfPath?: string;
    signaturePath?: string;
    originalMoved: boolean;
    signedPdfMoved: boolean;
  }): Promise<void> {
    const cleanupErrors: unknown[] = [];
    let originalRestored = !paths.originalMoved;

    if (paths.signedPdfMoved && paths.pdfPath) {
      try {
        await this.files.remove(paths.pdfPath);
      } catch (error) {
        cleanupErrors.push(error);
      }
    }

    if (paths.originalMoved && paths.backupPath && paths.pdfPath) {
      try {
        await this.files.move(paths.backupPath, paths.pdfPath);
        originalRestored = true;
      } catch (error) {
        cleanupErrors.push(error);
      }
    }

    const filesToRemove = [
      paths.temporaryPdfPath,
      originalRestored ? paths.backupPath : undefined,
      paths.signaturePath,
    ];
    for (const path of filesToRemove) {
      if (!path) continue;
      try {
        await this.files.remove(path);
      } catch (error) {
        cleanupErrors.push(error);
      }
    }

    if (cleanupErrors.length) {
      this.logger.error(
        `Failed to restore files after signing error: ${cleanupErrors
          .map((error) =>
            error instanceof Error ? error.message : String(error),
          )
          .join('; ')}`,
      );
    }
  }
}
