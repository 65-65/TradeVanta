import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { CurrentUser } from '../common/current-user.decorator';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { AcceptLegalDocumentDto, RecordPrivacyConsentDto } from './dto';
import { LegalService } from './legal.service';

@Controller('legal')
export class LegalController {
  constructor(private readonly legal: LegalService) {}

  @Get('documents/current')
  currentDocuments() {
    return this.legal.currentDocuments();
  }

  @Get('acceptance/status')
  @UseGuards(JwtAuthGuard)
  acceptanceStatus(@CurrentUser() user: any) {
    return this.legal.acceptanceStatus(user.sub);
  }

  @Post('acceptances')
  @UseGuards(JwtAuthGuard)
  accept(
    @CurrentUser() user: any,
    @Body() dto: AcceptLegalDocumentDto,
    @Req() req: Request,
  ) {
    return this.legal.acceptDocument(user.sub, dto.documentId, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Get('privacy-consents')
  @UseGuards(JwtAuthGuard)
  privacyConsents(@CurrentUser() user: any) {
    return this.legal.privacyConsents(user.sub);
  }

  @Post('privacy-consents')
  @UseGuards(JwtAuthGuard)
  recordPrivacyConsent(
    @CurrentUser() user: any,
    @Body() dto: RecordPrivacyConsentDto,
    @Req() req: Request,
  ) {
    return this.legal.recordPrivacyConsent(user.sub, dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }
}
