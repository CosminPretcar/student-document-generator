import 'dotenv/config';
import { DataSource } from 'typeorm';
import { Student } from '../students/entities/student.entity.js';
import { Document } from '../documents/entities/document.entity.js';
import { Admin } from '../admin/entities/admin.entity.js';

export default new DataSource({
  type: 'postgres',
  host: process.env.DATABASE_HOST ?? 'localhost',
  port: Number(process.env.DATABASE_PORT ?? 5432),
  username: process.env.DATABASE_USERNAME ?? 'postgres',
  password: process.env.DATABASE_PASSWORD ?? '',
  database: process.env.DATABASE_NAME ?? 'student_document_generator',
  entities: [Student, Document, Admin],
  migrations: [import.meta.dirname + '/migrations/*.js'],
  migrationsTableName: 'migrations',
  synchronize: false,
  migrationsRun: false,
});
