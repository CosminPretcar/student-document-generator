import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

@Injectable()
export class OriginValidationGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method.toUpperCase())) return true;

    const origin = request.get('origin');
    const frontendOrigin = new URL(
      this.config.getOrThrow<string>('FRONTEND_URL'),
    ).origin;
    let requestOrigin: string;
    try {
      requestOrigin = origin ? new URL(origin).origin : '';
    } catch {
      requestOrigin = '';
    }

    if (requestOrigin !== frontendOrigin) {
      throw new ForbiddenException('Untrusted request origin');
    }
    return true;
  }
}
