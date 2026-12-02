import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import {
  AUTH_COOKIE_NAME,
  JWT_AUDIENCE,
  JWT_ISSUER,
} from '../auth.constants.js';
import { AuthService } from '../auth.service.js';

interface JwtPayload {
  sub: string;
  email: string;
  iat: number;
  exp: number;
  iss: string;
  aud: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly auth: AuthService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (request: { cookies?: Record<string, unknown> } | undefined) => {
          const value = request?.cookies?.[AUTH_COOKIE_NAME];
          return typeof value === 'string' ? value : null;
        },
      ]),
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      ignoreExpiration: false,
    });
  }

  async validate(payload: JwtPayload) {
    const now = Math.floor(Date.now() / 1000);
    if (
      typeof payload.sub !== 'string' ||
      typeof payload.email !== 'string' ||
      typeof payload.iat !== 'number' ||
      typeof payload.exp !== 'number' ||
      payload.iat > now ||
      payload.exp <= now ||
      payload.exp <= payload.iat ||
      payload.exp - payload.iat > 30 * 60 ||
      payload.iss !== JWT_ISSUER ||
      payload.aud !== JWT_AUDIENCE
    ) {
      throw new UnauthorizedException('Invalid authentication');
    }
    return this.auth.findAuthenticatedAdmin(payload.sub);
  }
}
