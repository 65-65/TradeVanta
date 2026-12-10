import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  CreateMailboxInput,
  MailboxProvider,
  MailboxResult,
} from '../mailbox-provider.interface';

@Injectable()
export class DemoMailboxProvider implements MailboxProvider {
  readonly key = 'DEMO' as const;
  private readonly mailboxes = new Map<string, MailboxResult>();

  async createMailbox(input: CreateMailboxInput): Promise<MailboxResult> {
    const email = input.email.trim().toLowerCase();
    const result: MailboxResult = {
      provider: this.key,
      externalId: `demo_${randomUUID()}`,
      email,
      status: 'DEMO',
      isDemo: true,
    };

    // Deliberately do not persist or return the supplied password.
    this.mailboxes.set(result.externalId, result);
    return { ...result };
  }

  async getMailbox(externalId: string): Promise<MailboxResult | null> {
    const result = this.mailboxes.get(externalId);
    return result ? { ...result } : null;
  }

  async resetMailboxPassword(_externalId: string, _newPassword: string): Promise<void> {
    // Demo mode simulates the operation only; no mailbox credentials exist.
  }

  async suspendMailbox(externalId: string): Promise<void> {
    const mailbox = this.mailboxes.get(externalId);
    if (mailbox) this.mailboxes.set(externalId, { ...mailbox, status: 'SUSPENDED' });
  }

  async activateMailbox(externalId: string): Promise<void> {
    const mailbox = this.mailboxes.get(externalId);
    if (mailbox) this.mailboxes.set(externalId, { ...mailbox, status: 'DEMO' });
  }
}
