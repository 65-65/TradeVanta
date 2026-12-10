import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import { MAILBOX_PROVIDER } from './mailbox.constants';
import {
  CreateMailboxInput,
  MailboxProvider,
  MailboxResult,
} from './mailbox-provider.interface';

@Injectable()
export class MailboxProvisioningService {
  constructor(
    @Inject(MAILBOX_PROVIDER)
    private readonly provider: MailboxProvider,
    private readonly prisma: PrismaService,
  ) {}

  get providerKey(): string {
    return this.provider.key;
  }

  async createMailbox(
    userId: string,
    input: CreateMailboxInput,
  ): Promise<MailboxResult> {
    let mailbox: MailboxResult;

    try {
      mailbox = await this.provider.createMailbox(input);
    } catch {
      throw new ServiceUnavailableException(
        'Mailbox provisioning is currently unavailable.',
      );
    }

    const email = mailbox.email.trim().toLowerCase();
    const domain = email.split('@').at(-1) || '';

    try {
      await this.prisma.staffMailbox.create({
        data: {
          userId,
          provider: mailbox.provider,
          externalId: mailbox.externalId,
          accountId: mailbox.accountId,
          email,
          domain,
          status: mailbox.status,
          isDemo: mailbox.isDemo,
          provisionedAt: new Date(),
          lastSyncedAt: new Date(),
        },
      });
    } catch {
      // Avoid leaving an externally provisioned account active without
      // its corresponding TradeVanta staff-mailbox record.
      try {
        await this.provider.suspendMailbox(mailbox.externalId);
      } catch {
        // The original persistence failure remains the reported error.
      }

      throw new ServiceUnavailableException(
        'The mailbox was created by its provider but could not be linked to the staff account. Please investigate before retrying.',
      );
    }

    return mailbox;
  }

  async getMailbox(externalId: string): Promise<MailboxResult | null> {
    const mailbox = await this.provider.getMailbox(externalId);

    if (!mailbox) return null;

    await this.prisma.staffMailbox.updateMany({
      where: {
        provider: mailbox.provider,
        externalId: mailbox.externalId,
      },
      data: {
        status: mailbox.status,
        accountId: mailbox.accountId,
        lastSyncedAt: new Date(),
      },
    });

    return mailbox;
  }

  async resetMailboxPassword(
    externalId: string,
    newPassword: string,
  ): Promise<void> {
    await this.provider.resetMailboxPassword(externalId, newPassword);
  }

  async suspendMailbox(externalId: string): Promise<void> {
    await this.provider.suspendMailbox(externalId);

    await this.prisma.staffMailbox.updateMany({
      where: {
        provider: this.provider.key,
        externalId,
      },
      data: {
        status: 'SUSPENDED',
        lastSyncedAt: new Date(),
      },
    });
  }

  async activateMailbox(externalId: string): Promise<void> {
    await this.provider.activateMailbox(externalId);

    await this.prisma.staffMailbox.updateMany({
      where: {
        provider: this.provider.key,
        externalId,
      },
      data: {
        status: this.provider.key === 'DEMO' ? 'DEMO' : 'ACTIVE',
        lastSyncedAt: new Date(),
      },
    });
  }
}
