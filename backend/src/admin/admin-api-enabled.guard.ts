import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AdminApiEnabledGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(_context: ExecutionContext): boolean {
    const enabled = this.config.get<string>('ADMIN_API_ENABLED') === 'true';
    const isDevelopment = this.config.get<string>('NODE_ENV') === 'development';

    if (!enabled || !isDevelopment) {
      throw new ForbiddenException('Admin API is disabled');
    }
    return true;
  }
}
