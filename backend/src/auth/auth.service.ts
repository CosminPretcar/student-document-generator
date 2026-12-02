import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { Admin } from '../admin/entities/admin.entity.js';
import { BCRYPT_SALT_ROUNDS } from './auth.constants.js';

export interface AdminIdentity {
  id: string;
  email: string;
}

export interface LoginResult {
  admin: AdminIdentity;
  accessToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(Admin)
    private readonly admins: Repository<Admin>,
    private readonly jwt: JwtService,
  ) {}

  async login(email: string, password: string): Promise<LoginResult> {
    const normalizedEmail = email.trim().toLowerCase();
    const admin = await this.admins.findOne({
      where: { email: normalizedEmail },
      select: { id: true, email: true, passwordHash: true },
    });

    if (!admin) {
      await bcrypt.hash(password.slice(0, 72), BCRYPT_SALT_ROUNDS);
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordMatches = await bcrypt.compare(password, admin.passwordHash);
    if (!passwordMatches || Buffer.byteLength(password, 'utf8') > 72) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const safeAdmin = { id: admin.id, email: admin.email };
    const accessToken = await this.jwt.signAsync({
      sub: admin.id,
      email: admin.email,
    });
    return { admin: safeAdmin, accessToken };
  }

  async findAuthenticatedAdmin(id: string): Promise<AdminIdentity> {
    const admin = await this.admins.findOne({
      where: { id },
      select: { id: true, email: true },
    });
    if (!admin) throw new UnauthorizedException('Invalid authentication');
    return { id: admin.id, email: admin.email };
  }
}
