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
    if (this.provider.key !== 'ZOHO') {
      throw new ServiceUnavailableException(
        'Real company mailbox provisioning is unavailable. DEMO mode cannot create staff credentials or verify an inbox.',
      );
    }

    const email = input.email.trim().toLowerCase();
    const domain = email.split('@').at(-1) || '';

    if (!email || !domain || !email.includes('@')) {
      throw new ServiceUnavailableException(
        'A valid company email address is required.',
      );
    }

    const existing = await this.prisma.staffMailbox.findFirst({
      where: {
        OR: [{ userId }, { email }],
      },
    });

    if (existing) {
      if (
        existing.userId !== userId ||
        existing.email !== email ||
        existing.provider !== 'ZOHO' ||
        existing.isDemo ||
        !existing.externalId
      ) {
        throw new ServiceUnavailableException(
          'A mailbox provisioning record already exists and requires investigation before another provisioning attempt.',
        );
      }

      const existingMailbox = await this.provider.getMailbox(
        existing.externalId,
      );

      if (
        !existingMailbox ||
        existingMailbox.isDemo ||
        existingMailbox.provider !== 'ZOHO' ||
        existingMailbox.email.trim().toLowerCase() !== email
      ) {
        throw new ServiceUnavailableException(
          'The existing Zoho mailbox could not be safely confirmed. Manual investigation is required.',
        );
      }

      return existingMailbox;
    }

    // Reserve the unique staff and email records before calling Zoho.
    // If the provider request times out, this reservation prevents a
    // retry from accidentally creating a second external mailbox.
    const reservation = await this.prisma.staffMailbox.create({
      data: {
        userId,
        provider: 'ZOHO',
        email,
        domain,
        status: 'PROVISIONING',
        isDemo: false,
      },
    });

    let mailbox: MailboxResult;

    try {
      mailbox = await this.provider.createMailbox(input);
    } catch {
      // Keep the reservation. The provider may have created the mailbox
      // even if the response was lost or the request timed out.
      throw new ServiceUnavailableException(
        'Zoho mailbox provisioning could not be confirmed. The account remains pending and automatic retries are blocked to prevent duplicate mailboxes. Investigate the Zoho organization before retrying.',
      );
    }

    if (
      mailbox.provider !== 'ZOHO' ||
      mailbox.isDemo ||
      mailbox.status !== 'ACTIVE' ||
      mailbox.email.trim().toLowerCase() !== email ||
      !mailbox.externalId
    ) {
      if (mailbox.externalId) {
        try {
          await this.provider.suspendMailbox(mailbox.externalId);
        } catch {
          // Preserve the original validation failure.
        }
      }

      await this.prisma.staffMailbox.update({
        where: { id: reservation.id },
        data: {
          status: 'FAILED',
          externalId: mailbox.externalId || null,
          accountId: mailbox.accountId || null,
        },
      });

      throw new ServiceUnavailableException(
        'Zoho did not confirm the expected active company mailbox. Staff activation is blocked pending investigation.',
      );
    }

    await this.prisma.staffMailbox.update({
      where: { id: reservation.id },
      data: {
        externalId: mailbox.externalId,
        accountId: mailbox.accountId || null,
        status: mailbox.status,
        isDemo: false,
        provisionedAt: new Date(),
        lastSyncedAt: new Date(),
      },
    });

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
