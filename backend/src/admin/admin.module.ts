import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocumentsModule } from '../documents/documents.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { Document } from '../documents/entities/document.entity.js';
import { Student } from '../students/entities/student.entity.js';
import { AdminApiEnabledGuard } from './admin-api-enabled.guard.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Document, Student]),
    AuthModule,
    DocumentsModule,
  ],
  controllers: [AdminController],
  providers: [AdminApiEnabledGuard, AdminService],
})
export class AdminModule {}
