import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateStudentsAndDocuments1764447600000
  implements MigrationInterface
{
  name = 'CreateStudentsAndDocuments1764447600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE EXTENSION IF NOT EXISTS "pgcrypto"',
    );
    await queryRunner.query(`
      CREATE TABLE "students" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "fullName" character varying(150) NOT NULL,
        "email" character varying(255) NOT NULL,
        "course" character varying(150) NOT NULL,
        "observations" text,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_students_id" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      "CREATE TYPE \"document_status_enum\" AS ENUM('DRAFT', 'SIGNED')",
    );
    await queryRunner.query(`
      CREATE TABLE "documents" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "status" "document_status_enum" NOT NULL,
        "pdfPath" character varying(500) NOT NULL,
        "signaturePath" character varying(500),
        "generatedAt" timestamptz NOT NULL DEFAULT now(),
        "signedAt" timestamptz,
        "studentId" uuid NOT NULL,
        CONSTRAINT "PK_documents_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_documents_student" FOREIGN KEY ("studentId")
          REFERENCES "students"("id")
          ON DELETE RESTRICT ON UPDATE CASCADE
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "IDX_documents_status" ON "documents" ("status")',
    );
    await queryRunner.query(
      'CREATE INDEX "IDX_documents_generated_at" ON "documents" ("generatedAt")',
    );
    await queryRunner.query(
      'CREATE INDEX "IDX_documents_student_id" ON "documents" ("studentId")',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "documents" DROP CONSTRAINT IF EXISTS "FK_documents_student"',
    );
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_documents_status"');
    await queryRunner.query(
      'DROP INDEX IF EXISTS "IDX_documents_generated_at"',
    );
    await queryRunner.query(
      'DROP INDEX IF EXISTS "IDX_documents_student_id"',
    );
    await queryRunner.query('DROP TABLE IF EXISTS "documents"');
    await queryRunner.query('DROP TYPE IF EXISTS "document_status_enum"');
    await queryRunner.query('DROP TABLE IF EXISTS "students"');
  }
}
