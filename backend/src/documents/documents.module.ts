import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocumentFilesService } from './document-files.service.js';
import { DocumentsController } from './documents.controller.js';
import { DocumentsService } from './documents.service.js';
import { Document } from './entities/document.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Document])],
  controllers: [DocumentsController],
  providers: [
    DocumentsService,
    {
      provide: DocumentFilesService,
      useFactory: () => new DocumentFilesService(process.cwd()),
    },
  ],
  exports: [TypeOrmModule, DocumentFilesService],
})
export class DocumentsModule {}
