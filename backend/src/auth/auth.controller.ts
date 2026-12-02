import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ConfigService } from '@nestjs/config';
import {
  AUTH_COOKIE_NAME,
  AUTH_COOKIE_PATH,
  AUTH_TOKEN_TTL_MS,
} from './auth.constants.js';
import { AuthService, type AdminIdentity } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { OriginValidationGuard } from './guards/origin-validation.guard.js';

function cookieOptions(isProduction: boolean, includeMaxAge = true) {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict' as const,
    path: AUTH_COOKIE_PATH,
    ...(includeMaxAge ? { maxAge: AUTH_TOKEN_TTL_MS } : {}),
  };
}

@Controller('auth')
@UseGuards(OriginValidationGuard)
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.login(dto.email, dto.password);
    response.cookie(
      AUTH_COOKIE_NAME,
      result.accessToken,
      cookieOptions(this.config.get<string>('NODE_ENV') === 'production'),
    );
    return { admin: result.admin };
  }

  @Post('logout')
  logout(@Res({ passthrough: true }) response: Response) {
    const clearOptions = cookieOptions(
      this.config.get<string>('NODE_ENV') === 'production',
      false,
    );
    response.clearCookie(AUTH_COOKIE_NAME, clearOptions);
    return { message: 'Logged out' };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@Req() request: Request & { user: AdminIdentity }) {
    return { admin: request.user };
  }
}
