import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Admin } from '../admin/entities/admin.entity.js';
import {
  JWT_AUDIENCE,
  JWT_EXPIRES_IN,
  JWT_ISSUER,
} from './auth.constants.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { OriginValidationGuard } from './guards/origin-validation.guard.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Admin]),
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.getOrThrow<string>('JWT_SECRET');
        const expiresIn = config.getOrThrow<string>('JWT_EXPIRES_IN');
        if (
          Buffer.byteLength(secret, 'utf8') < 32 ||
          /replace|change.?me|example/i.test(secret)
        ) {
          throw new Error('JWT_SECRET must be a non-placeholder secret of at least 32 bytes');
        }
        if (expiresIn !== JWT_EXPIRES_IN) {
          throw new Error('JWT_EXPIRES_IN must be set to 30m');
        }
        return {
          secret,
          signOptions: {
            expiresIn: JWT_EXPIRES_IN,
            issuer: JWT_ISSUER,
            audience: JWT_AUDIENCE,
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, JwtAuthGuard, OriginValidationGuard],
  exports: [AuthService, JwtAuthGuard, OriginValidationGuard, JwtModule],
})
export class AuthModule {}
