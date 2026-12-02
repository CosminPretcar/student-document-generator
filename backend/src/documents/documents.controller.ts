import {
  Controller,
  Body,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { CreateDocumentDto } from './dto/create-document.dto.js';
import { DocumentsService } from './documents.service.js';
import { OriginValidationGuard } from '../auth/guards/origin-validation.guard.js';

@Controller('documents')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Post()
  create(@Body() dto: CreateDocumentDto) {
    return this.documents.create(dto);
  }

  @Get(':id')
  async getById(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Headers('x-document-access-token') accessToken?: string,
  ) {
    await this.documents.verifyAccessToken(id, accessToken);
    return this.documents.getById(id);
  }

  @Get(':id/pdf')
  async getPdf(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Headers('x-document-access-token') accessToken?: string,
  ): Promise<StreamableFile> {
    await this.documents.verifyAccessToken(id, accessToken);
    const pdf = await this.documents.getPdf(id);
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `inline; filename="${id}.pdf"`,
    });
  }

  @Post(':id/signature')
  @UseGuards(OriginValidationGuard)
  @UseInterceptors(
    FileInterceptor('signature', {
      storage: memoryStorage(),
      limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1,
        fields: 0,
        parts: 1,
        fieldNameSize: 100,
        fieldSize: 1024,
      },
    }),
  )
  async sign(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UploadedFile() file?: Express.Multer.File,
    @Headers('x-document-access-token') accessToken?: string,
  ) {
    await this.documents.verifyAccessToken(id, accessToken);
    return this.documents.sign(id, file);
  }
}
