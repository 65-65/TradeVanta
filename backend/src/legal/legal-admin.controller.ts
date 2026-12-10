import {
  BadRequestException,
  ConflictException,
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  UseGuards,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { LegalDocumentStatus, LegalDocumentType } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PermissionsGuard, RequirePermissions } from '../common/permissions.guard';
import { CurrentUser } from '../common/current-user.decorator';

@Controller('admin/legal')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions('admin.legal.manage')
export class LegalAdminController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('documents')
  listDocuments() {
    return this.prisma.legalDocument.findMany({
      orderBy: [{ type: 'asc' }, { createdAt: 'desc' }],
      include: {
        _count: { select: { acceptances: true } },
      },
    });
  }

  @Post('documents')
  async createDraft(@Body() body: any, @CurrentUser() actor: any) {
    if (!Object.values(LegalDocumentType).includes(body.type)) {
      throw new BadRequestException('A valid legal document type is required');
    }
    if (
      typeof body.version !== 'string' ||
      !body.version.trim() ||
      body.version.length > 40 ||
      typeof body.title !== 'string' ||
      !body.title.trim() ||
      body.title.length > 200 ||
      typeof body.content !== 'string' ||
      !body.content.trim()
    ) {
      throw new BadRequestException('Version, title and document content are required');
    }

    const document = await this.prisma.legalDocument.create({
      data: {
        type: body.type,
        version: body.version.trim(),
        title: body.title.trim(),
        content: body.content,
        status: LegalDocumentStatus.DRAFT,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId: actor.sub,
        action: 'LEGAL_DOCUMENT_DRAFT_CREATED',
        resource: 'LEGAL_DOCUMENT',
        resourceId: document.id,
        metadata: { type: document.type, version: document.version },
      },
    });

    return document;
  }

  @Patch('documents/:id')
  async updateDraft(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() actor: any,
  ) {
    const existing = await this.prisma.legalDocument.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Legal document not found');
    if (existing.status !== LegalDocumentStatus.DRAFT) {
      throw new ConflictException('Only draft legal documents can be edited');
    }

    const data: { title?: string; content?: string } = {};
    if (body.title !== undefined) {
      if (typeof body.title !== 'string' || !body.title.trim() || body.title.length > 200) {
        throw new BadRequestException('A valid document title is required');
      }
      data.title = body.title.trim();
    }
    if (body.content !== undefined) {
      if (typeof body.content !== 'string' || !body.content.trim()) {
        throw new BadRequestException('Document content cannot be empty');
      }
      data.content = body.content;
    }
    if (!Object.keys(data).length) {
      throw new BadRequestException('Provide a title or content to update');
    }

    const updated = await this.prisma.legalDocument.updateMany({
      where: { id, status: LegalDocumentStatus.DRAFT },
      data,
    });
    if (!updated.count) {
      throw new ConflictException('Document status changed; retrieve it before editing');
    }

    const document = await this.prisma.legalDocument.findUniqueOrThrow({ where: { id } });
    await this.prisma.auditLog.create({
      data: {
        actorUserId: actor.sub,
        action: 'LEGAL_DOCUMENT_DRAFT_UPDATED',
        resource: 'LEGAL_DOCUMENT',
        resourceId: id,
        metadata: { fields: Object.keys(data) },
      },
    });
    return document;
  }

  @Post('documents/:id/publish')
  async publishDraft(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() actor: any,
  ) {
    if (body.approved !== true) {
      throw new BadRequestException('Explicit legal review approval is required');
    }
    if (
      typeof body.reviewReference !== 'string' ||
      !body.reviewReference.trim() ||
      body.reviewReference.length > 200
    ) {
      throw new BadRequestException('A legal review or approval reference is required');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const draft = await tx.legalDocument.findUnique({ where: { id } });
      if (!draft) throw new NotFoundException('Legal document not found');
      if (draft.status !== LegalDocumentStatus.DRAFT) {
        throw new ConflictException('Only draft documents can be published');
      }

      const now = new Date();
      const contentHash = createHash('sha256').update(draft.content, 'utf8').digest('hex');

      await tx.legalDocument.updateMany({
        where: {
          type: draft.type,
          status: LegalDocumentStatus.PUBLISHED,
        },
        data: { status: LegalDocumentStatus.SUPERSEDED },
      });

      const published = await tx.legalDocument.updateMany({
        where: { id, status: LegalDocumentStatus.DRAFT },
        data: {
          status: LegalDocumentStatus.PUBLISHED,
          publishedAt: now,
          effectiveAt: now,
          contentHash,
        },
      });
      if (!published.count) {
        throw new ConflictException('Document status changed; retrieve it before publishing');
      }

      const document = await tx.legalDocument.findUniqueOrThrow({ where: { id } });
      await tx.auditLog.create({
        data: {
          actorUserId: actor.sub,
          action: 'LEGAL_DOCUMENT_PUBLISHED',
          resource: 'LEGAL_DOCUMENT',
          resourceId: id,
          metadata: {
            type: document.type,
            version: document.version,
            contentHash,
            reviewReference: body.reviewReference.trim(),
            approved: true,
          },
        },
      });
      return document;
    });

    return result;
  }

  @Post('documents/:id/withdraw')
  async withdrawDocument(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() actor: any,
  ) {
    if (typeof body.reason !== 'string' || !body.reason.trim()) {
      throw new BadRequestException('A withdrawal reason is required');
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.legalDocument.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('Legal document not found');
      if (existing.status !== LegalDocumentStatus.PUBLISHED) {
        throw new ConflictException('Only currently published documents can be withdrawn');
      }

      const changed = await tx.legalDocument.updateMany({
        where: { id, status: LegalDocumentStatus.PUBLISHED },
        data: { status: LegalDocumentStatus.WITHDRAWN },
      });
      if (!changed.count) {
        throw new ConflictException('Document status changed; retrieve it before withdrawing');
      }

      const document = await tx.legalDocument.findUniqueOrThrow({ where: { id } });
      await tx.auditLog.create({
        data: {
          actorUserId: actor.sub,
          action: 'LEGAL_DOCUMENT_WITHDRAWN',
          resource: 'LEGAL_DOCUMENT',
          resourceId: id,
          metadata: { type: document.type, version: document.version, reason: body.reason.trim() },
        },
      });
      return document;
    });
  }
}
