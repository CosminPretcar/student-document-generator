import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { AddAdminAuthenticationAndDocumentTokens1796217222995 } from './1796217222995-AddAdminAuthenticationAndDocumentTokens.js';

describe('admin authentication and document-token migration', () => {
  it('creates the administrator constraints and securely backfills document hashes', async () => {
    const queries: Array<{ sql: string; parameters?: unknown[] }> = [];
    const queryRunner = {
      query: vi.fn(async (sql: string, parameters?: unknown[]) => {
        queries.push({ sql, parameters });
        if (sql.includes('SELECT "id" FROM "documents"')) {
          return [{ id: '22222222-2222-4222-8222-222222222222' }];
        }
        return [];
      }),
    };

    await new AddAdminAuthenticationAndDocumentTokens1796217222995().up(
      queryRunner as never,
    );

    expect(queries.some(({ sql }) => sql.includes('CREATE TABLE "admins"')))
      .toBe(true);
    expect(queries.some(({ sql }) => sql.includes('IDX_admins_singleton')))
      .toBe(true);
    expect(queries.some(({ sql }) => sql.includes('SET NOT NULL'))).toBe(true);
    const backfill = queries.find(({ sql }) =>
      sql.startsWith('UPDATE "documents"'),
    );
    expect(backfill?.parameters?.[0]).toMatch(/^[a-f0-9]{64}$/);
    expect(backfill?.parameters?.[0]).not.toBe(
      createHash('sha256')
        .update('22222222-2222-4222-8222-222222222222')
        .digest('hex'),
    );
    expect(backfill?.parameters?.[1]).toBe(
      '22222222-2222-4222-8222-222222222222',
    );
  });
});
