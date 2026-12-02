import { getMetadataArgsStorage } from 'typeorm';
import dataSource from './data-source.js';
import { Student } from '../students/entities/student.entity.js';
import {
  Document,
  DocumentStatus,
} from '../documents/entities/document.entity.js';
import { Admin } from '../admin/entities/admin.entity.js';

describe('Phase 2 database metadata', () => {
  it('defines the administrator and document access-token schema securely', () => {
    const adminTable = getMetadataArgsStorage().tables.find(
      (entry) => entry.target === Admin,
    );
    const adminColumns = getMetadataArgsStorage().columns.filter(
      (entry) => entry.target === Admin,
    );
    const tokenHashColumn = getMetadataArgsStorage().columns.find(
      (entry) =>
        entry.target === Document && entry.propertyName === 'accessTokenHash',
    );
    const passwordHashColumn = adminColumns.find(
      (entry) => entry.propertyName === 'passwordHash',
    );

    expect(adminTable?.name).toBe('admins');
    expect(adminColumns.map((entry) => entry.propertyName)).toEqual(
      expect.arrayContaining([
        'id',
        'email',
        'passwordHash',
        'createdAt',
        'updatedAt',
      ]),
    );
    expect(tokenHashColumn?.options.select).toBe(false);
    expect(passwordHashColumn?.options.select).toBe(false);
  });

  it('defines the student entity columns', () => {
    const table = getMetadataArgsStorage().tables.find(
      (entry) => entry.target === Student,
    );
    const columns = getMetadataArgsStorage().columns.filter(
      (entry) => entry.target === Student,
    );

    expect(table?.name).toBe('students');
    expect(columns.map((entry) => entry.propertyName)).toEqual(
      expect.arrayContaining([
        'id',
        'fullName',
        'email',
        'course',
        'observations',
        'createdAt',
      ]),
    );
  });

  it('defines the document entity, enum and indexes', () => {
    const table = getMetadataArgsStorage().tables.find(
      (entry) => entry.target === Document,
    );
    const indexes = getMetadataArgsStorage().indices.filter(
      (entry) => entry.target === Document,
    );
    const statusColumn = getMetadataArgsStorage().columns.find(
      (entry) =>
        entry.target === Document && entry.propertyName === 'status',
    );

    expect(table?.name).toBe('documents');
    expect(DocumentStatus.DRAFT).toBe('DRAFT');
    expect(DocumentStatus.SIGNED).toBe('SIGNED');
    expect(statusColumn?.options.enumName).toBe('document_status_enum');
    expect(indexes.map((entry) => entry.name)).toEqual(
      expect.arrayContaining([
        'IDX_documents_status',
        'IDX_documents_generated_at',
        'IDX_documents_student_id',
      ]),
    );
  });

  it('defines the Student to Document relationship', () => {
    const documentRelation = getMetadataArgsStorage().relations.find(
      (entry) =>
        entry.target === Document && entry.propertyName === 'student',
    );
    const studentRelation = getMetadataArgsStorage().relations.find(
      (entry) =>
        entry.target === Student && entry.propertyName === 'documents',
    );

    expect(documentRelation?.relationType).toBe('many-to-one');
    expect(documentRelation?.options.nullable).toBe(false);
    expect(documentRelation?.options.onDelete).toBe('RESTRICT');
    expect(studentRelation?.relationType).toBe('one-to-many');
  });

  it('configures the TypeORM data source without synchronization', () => {
    expect(dataSource.options.type).toBe('postgres');
    expect(dataSource.options.synchronize).toBe(false);
    expect(dataSource.options.migrationsTableName).toBe('migrations');
  });
});
