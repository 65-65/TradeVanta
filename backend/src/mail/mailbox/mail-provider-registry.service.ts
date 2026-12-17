import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';

@Injectable()
export class MailProviderRegistryService {
  constructor(private readonly prisma: PrismaService) {}

  listProviders() {
    return this.prisma.mailProviderRegistry.findMany({
      orderBy: { providerKey: 'asc' },
      select: {
        id: true,
        providerKey: true,
        displayName: true,
        integrationStatus: true,
        lifecycleStatus: true,
        isDemo: true,
        isSelectable: true,
        capabilities: true,
        selectedAt: true,
        authorizedAt: true,
        validatedAt: true,
        activatedAt: true,
        suspendedAt: true,
        lastErrorCode: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }
}
