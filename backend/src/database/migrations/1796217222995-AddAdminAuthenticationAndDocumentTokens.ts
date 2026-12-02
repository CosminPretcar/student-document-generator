import { createHash, randomBytes } from 'node:crypto';
import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAdminAuthenticationAndDocumentTokens1796217222995
  implements MigrationInterface
{
  name = 'AddAdminAuthenticationAndDocumentTokens1796217222995';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "admins" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "email" character varying(255) NOT NULL,
        "passwordHash" character varying(255) NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_admins_id" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      'CREATE UNIQUE INDEX "IDX_admins_email_unique" ON "admins" ("email")',
    );
    await queryRunner.query(
      'CREATE UNIQUE INDEX "IDX_admins_singleton" ON "admins" ((true))',
    );
    await queryRunner.query(
      'ALTER TABLE "documents" ADD "accessTokenHash" character varying(64)',
    );

    const documents = (await queryRunner.query(
      'SELECT "id" FROM "documents"',
    )) as Array<{ id: string }>;
    for (const document of documents) {
      const inaccessibleToken = randomBytes(32).toString('base64url');
      const accessTokenHash = createHash('sha256')
        .update(inaccessibleToken, 'utf8')
        .digest('hex');
      await queryRunner.query(
        'UPDATE "documents" SET "accessTokenHash" = $1 WHERE "id" = $2',
        [accessTokenHash, document.id],
      );
    }

    await queryRunner.query(
      'ALTER TABLE "documents" ALTER COLUMN "accessTokenHash" SET NOT NULL',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "documents" DROP COLUMN IF EXISTS "accessTokenHash"',
    );
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_admins_singleton"');
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_admins_email_unique"');
    await queryRunner.query('DROP TABLE IF EXISTS "admins"');
  }
}
