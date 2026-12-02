import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BCRYPT_SALT_ROUNDS } from '../auth/auth.constants.js';
import { Admin } from './entities/admin.entity.js';

@Injectable()
export class InitialAdminService {
  constructor(
    @InjectRepository(Admin)
    private readonly admins: Repository<Admin>,
  ) {}

  async createInitialAdmin(email: string, password: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    if (
      normalizedEmail.length > 255 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
      password.length < 12 ||
      Buffer.byteLength(password, 'utf8') > 72
    ) {
      throw new BadRequestException(
        'Seed email or initial password does not meet the requirements',
      );
    }

    if ((await this.admins.count()) > 0) {
      throw new ConflictException(
        'An administrator already exists; refusing to create another',
      );
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    await this.admins.save(this.admins.create({ email: normalizedEmail, passwordHash }));
  }
}
