import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { AdminApiEnabledGuard } from './admin-api-enabled.guard.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { AdminService } from './admin.service.js';
import { AdminDocumentsQueryDto } from './dto/admin-documents-query.dto.js';

@Controller('admin')
@UseGuards(AdminApiEnabledGuard, JwtAuthGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('dashboard/stats')
  getDashboardStats() {
    return this.admin.getDashboardStats();
  }

  @Get('documents')
  listDocuments(@Query() query: AdminDocumentsQueryDto) {
    return this.admin.listSignedDocuments(query);
  }

  @Get('documents/:id')
  getDocumentDetails(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.admin.getDocumentDetails(id);
  }

  @Get('documents/:id/download')
  async downloadDocument(
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<StreamableFile> {
    const pdf = await this.admin.getSignedPdf(id);
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `attachment; filename="student-document-${id}.pdf"`,
    });
  }

  @Get('documents/:id/signature')
  async getSignature(
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<StreamableFile> {
    const signature = await this.admin.getSignature(id);
    return new StreamableFile(signature.bytes, {
      type: signature.contentType,
      disposition: `inline; filename="student-signature-${id}.${signature.extension}"`,
    });
  }
}
