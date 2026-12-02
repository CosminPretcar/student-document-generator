import { UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Admin } from '../admin/entities/admin.entity.js';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  const admin = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'admin@example.com',
  };
  const admins = {
    findOne: vi.fn(),
  };
  const jwt = { signAsync: vi.fn() };
  let service: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new AuthService(admins as never, jwt as never);
  });

  it('authenticates an administrator and returns only safe identity fields', async () => {
    const passwordHash = await bcrypt.hash('correct-password', 4);
    admins.findOne.mockResolvedValue({
      ...admin,
      passwordHash,
    } as Admin);
    jwt.signAsync.mockResolvedValue('signed-jwt');

    await expect(
      service.login(' ADMIN@example.com ', 'correct-password'),
    ).resolves.toEqual({
      admin,
      accessToken: 'signed-jwt',
    });
    expect(admins.findOne).toHaveBeenCalledWith({
      where: { email: 'admin@example.com' },
      select: { id: true, email: true, passwordHash: true },
    });
    expect(jwt.signAsync).toHaveBeenCalledWith({
      sub: admin.id,
      email: admin.email,
    });
  });

  it('rejects an incorrect password with the generic authentication error', async () => {
    admins.findOne.mockResolvedValue({
      ...admin,
      passwordHash: await bcrypt.hash('correct-password', 4),
    });

    await expect(service.login(admin.email, 'wrong-password')).rejects.toMatchObject({
      constructor: UnauthorizedException,
      message: 'Invalid email or password',
    });
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('rejects an unknown administrator with the same generic error', async () => {
    admins.findOne.mockResolvedValue(null);

    await expect(service.login(admin.email, 'wrong-password')).rejects.toMatchObject({
      constructor: UnauthorizedException,
      message: 'Invalid email or password',
    });
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('does not accept passwords exceeding bcrypt’s byte limit', async () => {
    admins.findOne.mockResolvedValue({
      ...admin,
      passwordHash: await bcrypt.hash('password', 4),
    });

    await expect(
      service.login(admin.email, 'é'.repeat(37)),
    ).rejects.toMatchObject({
      constructor: UnauthorizedException,
      message: 'Invalid email or password',
    });
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });
});
