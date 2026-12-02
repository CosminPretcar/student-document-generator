import { BadRequestException, ConflictException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InitialAdminService } from './initial-admin.service.js';

describe('InitialAdminService', () => {
  const admins = {
    count: vi.fn(),
    create: vi.fn((value: object) => value),
    save: vi.fn(),
  };
  let service: InitialAdminService;

  beforeEach(() => {
    vi.clearAllMocks();
    admins.count.mockResolvedValue(0);
    admins.save.mockImplementation(async (admin) => admin);
    service = new InitialAdminService(admins as never);
  });

  it('creates one administrator using a bcrypt hash only', async () => {
    await service.createInitialAdmin(' ADMIN@example.com ', 'a-secure-password');

    expect(admins.count).toHaveBeenCalledOnce();
    const stored = admins.save.mock.calls[0]?.[0] as {
      email: string;
      passwordHash: string;
    };
    expect(stored.email).toBe('admin@example.com');
    expect(stored.passwordHash).not.toBe('a-secure-password');
    expect(await bcrypt.compare('a-secure-password', stored.passwordHash)).toBe(true);
  });

  it('refuses to create another administrator', async () => {
    admins.count.mockResolvedValue(1);

    await expect(
      service.createInitialAdmin('admin@example.com', 'a-secure-password'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(admins.save).not.toHaveBeenCalled();
  });

  it('rejects invalid email addresses and weak passwords', async () => {
    await expect(
      service.createInitialAdmin('not-an-email', 'a-secure-password'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createInitialAdmin('admin@example.com', 'short'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(admins.count).not.toHaveBeenCalled();
  });
});
