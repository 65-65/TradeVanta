import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  LegalDocumentType,
  LegalDocumentStatus,
  PrivacyConsentPurpose,
} from '@prisma/client';
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class LegalService {
  constructor(private readonly prisma: PrismaService) {}

  async currentDocument(type: LegalDocumentType) {
    return this.prisma.legalDocument.findFirst({
      where: {
        type,
        status: LegalDocumentStatus.PUBLISHED,
        OR: [{ effectiveAt: null }, { effectiveAt: { lte: new Date() } }],
      },
      orderBy: [{ effectiveAt: 'desc' }, { publishedAt: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async currentDocuments() {
    const types = [
      LegalDocumentType.TERMS_OF_SERVICE,
      LegalDocumentType.PRIVACY_POLICY,
      LegalDocumentType.RISK_DISCLOSURE,
    ];

    return Promise.all(
      types.map(async (type) => ({
        type,
        document: await this.currentDocument(type),
      })),
    );
  }

  async acceptanceStatus(userId: string) {
    const [terms, privacy, risk] = await Promise.all([
      this.currentDocument(LegalDocumentType.TERMS_OF_SERVICE),
      this.currentDocument(LegalDocumentType.PRIVACY_POLICY),
      this.currentDocument(LegalDocumentType.RISK_DISCLOSURE),
    ]);

    const documentIds = [terms?.id, risk?.id].filter(Boolean) as string[];
    const acceptances = documentIds.length
      ? await this.prisma.legalAcceptance.findMany({
          where: { userId, documentId: { in: documentIds } },
          select: { documentId: true, acceptedAt: true },
        })
      : [];

    const acceptedIds = new Map(
      acceptances.map((item) => [item.documentId, item.acceptedAt]),
    );

    return {
      terms: {
        document: terms,
        accepted: terms ? acceptedIds.has(terms.id) : false,
        acceptedAt: terms ? acceptedIds.get(terms.id) ?? null : null,
      },
      privacyPolicy: privacy,
      riskDisclosure: {
        document: risk,
        accepted: risk ? acceptedIds.has(risk.id) : false,
        acceptedAt: risk ? acceptedIds.get(risk.id) ?? null : null,
      },
    };
  }

  async acceptDocument(
    userId: string,
    documentId: string,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const document = await this.prisma.legalDocument.findUnique({
      where: { id: documentId },
    });

    if (!document) throw new NotFoundException('Legal document not found');

    if (
      document.type !== LegalDocumentType.TERMS_OF_SERVICE &&
      document.type !== LegalDocumentType.RISK_DISCLOSURE
    ) {
      throw new BadRequestException(
        'Privacy Policy access is recorded separately from legal acknowledgements',
      );
    }

    const current = await this.currentDocument(document.type);
    if (!current) {
      throw new ServiceUnavailableException({
        code: 'LEGAL_DOCUMENT_UNAVAILABLE',
        message: 'The required legal document has not been published.',
      });
    }

    if (current.id !== documentId) {
      throw new ConflictException({
        code: 'LEGAL_DOCUMENT_VERSION_CHANGED',
        message: 'This is no longer the current document. Retrieve and review the latest version.',
        currentDocument: {
          id: current.id,
          type: current.type,
          version: current.version,
          title: current.title,
        },
      });
    }

    return this.prisma.legalAcceptance.upsert({
      where: { userId_documentId: { userId, documentId } },
      create: {
        userId,
        documentId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      update: {},
      select: {
        id: true,
        documentId: true,
        acceptedAt: true,
      },
    });
  }

  async privacyConsents(userId: string) {
    const records = await this.prisma.privacyConsent.findMany({
      where: { userId },
      orderBy: { capturedAt: 'desc' },
    });

    const latest = new Map<PrivacyConsentPurpose, (typeof records)[number]>();
    for (const record of records) {
      if (!latest.has(record.purpose)) latest.set(record.purpose, record);
    }

    return {
      current: [...latest.values()],
      history: records,
    };
  }

  async recordPrivacyConsent(
    userId: string,
    input: {
      purpose: PrivacyConsentPurpose;
      policyVersion: string;
      granted: boolean;
    },
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const policy = await this.currentDocument(LegalDocumentType.PRIVACY_POLICY);

    if (!policy) {
      throw new ServiceUnavailableException({
        code: 'PRIVACY_POLICY_UNAVAILABLE',
        message: 'The current Privacy Policy has not been published.',
      });
    }

    if (policy.version !== input.policyVersion) {
      throw new ConflictException({
        code: 'PRIVACY_POLICY_VERSION_CHANGED',
        message: 'Retrieve the current Privacy Policy before changing privacy preferences.',
        currentVersion: policy.version,
      });
    }

    return this.prisma.privacyConsent.create({
      data: {
        userId,
        purpose: input.purpose,
        policyVersion: input.policyVersion,
        granted: input.granted,
        withdrawnAt: input.granted ? null : new Date(),
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    });
  }
}
