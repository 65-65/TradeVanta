import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { LegalDocumentType, LegalDocumentStatus } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class LegalAcceptanceGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const userId = request.user?.sub;

    if (!userId) {
      throw new ForbiddenException('Authenticated subscriber context is required');
    }

    const now = new Date();
    const document = await this.prisma.legalDocument.findFirst({
      where: {
        type: LegalDocumentType.TERMS_OF_SERVICE,
        status: LegalDocumentStatus.PUBLISHED,
        OR: [{ effectiveAt: null }, { effectiveAt: { lte: now } }],
      },
      orderBy: [{ effectiveAt: 'desc' }, { publishedAt: 'desc' }, { createdAt: 'desc' }],
      select: { id: true, type: true, version: true, title: true },
    });

    if (!document) {
      throw new ServiceUnavailableException({
        code: 'LEGAL_DOCUMENT_UNAVAILABLE',
        message: 'Subscriber access is unavailable until the current Terms of Service are published.',
      });
    }

    const acceptance = await this.prisma.legalAcceptance.findUnique({
      where: {
        userId_documentId: {
          userId,
          documentId: document.id,
        },
      },
      select: { id: true },
    });

    if (!acceptance) {
      throw new ForbiddenException({
        code: 'TERMS_ACCEPTANCE_REQUIRED',
        message: 'Review and accept the current Terms of Service to continue.',
        document,
      });
    }

    return true;
  }
}

@Injectable()
export class RiskDisclosureGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const userId = request.user?.sub;

    if (!userId) {
      throw new ForbiddenException('Authenticated subscriber context is required');
    }

    const now = new Date();
    const document = await this.prisma.legalDocument.findFirst({
      where: {
        type: LegalDocumentType.RISK_DISCLOSURE,
        status: LegalDocumentStatus.PUBLISHED,
        OR: [{ effectiveAt: null }, { effectiveAt: { lte: now } }],
      },
      orderBy: [{ effectiveAt: 'desc' }, { publishedAt: 'desc' }, { createdAt: 'desc' }],
      select: { id: true, type: true, version: true, title: true },
    });

    if (!document) {
      throw new ServiceUnavailableException({
        code: 'RISK_DISCLOSURE_UNAVAILABLE',
        message: 'This feature is unavailable until the current Risk Disclosure is published.',
      });
    }

    const acceptance = await this.prisma.legalAcceptance.findUnique({
      where: {
        userId_documentId: {
          userId,
          documentId: document.id,
        },
      },
      select: { id: true },
    });

    if (!acceptance) {
      throw new ForbiddenException({
        code: 'RISK_DISCLOSURE_REQUIRED',
        message: 'Review and acknowledge the current Risk Disclosure before using this feature.',
        document,
      });
    }

    return true;
  }
}
