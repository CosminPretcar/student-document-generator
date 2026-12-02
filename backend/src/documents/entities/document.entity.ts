import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Student } from '../../students/entities/student.entity.js';

export enum DocumentStatus {
  DRAFT = 'DRAFT',
  SIGNED = 'SIGNED',
}

@Entity({ name: 'documents' })
@Index('IDX_documents_status', ['status'])
@Index('IDX_documents_generated_at', ['generatedAt'])
@Index('IDX_documents_student_id', ['studentId'])
export class Document {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({
    type: 'enum',
    enum: DocumentStatus,
    enumName: 'document_status_enum',
  })
  status!: DocumentStatus;

  @Column({ type: 'varchar', length: 500 })
  pdfPath!: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  signaturePath!: string | null;

  @Column({ type: 'varchar', length: 64, select: false })
  accessTokenHash!: string;

  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  generatedAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  signedAt!: Date | null;

  @Column({ name: 'studentId', type: 'uuid' })
  studentId!: string;

  @ManyToOne('Student', 'documents', {
    nullable: false,
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  })
  @JoinColumn({ name: 'studentId' })
  student!: Student;
}
