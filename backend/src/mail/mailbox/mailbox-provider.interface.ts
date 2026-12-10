export type MailboxProviderKey = 'DEMO' | 'ZOHO' | 'GOOGLE_WORKSPACE' | 'MICROSOFT_365';

export type MailboxStatus = 'ACTIVE' | 'SUSPENDED' | 'PENDING' | 'DEMO';

export interface CreateMailboxInput {
  email: string;
  firstName: string;
  lastName: string;
  displayName: string;
  initialPassword: string;
}

export interface MailboxResult {
  provider: MailboxProviderKey;
  externalId: string;
  email: string;
  status: MailboxStatus;
  isDemo: boolean;
  accountId?: string;
}

export interface MailboxProvider {
  readonly key: MailboxProviderKey;
  createMailbox(input: CreateMailboxInput): Promise<MailboxResult>;
  getMailbox(externalId: string): Promise<MailboxResult | null>;
  resetMailboxPassword(externalId: string, newPassword: string): Promise<void>;
  suspendMailbox(externalId: string): Promise<void>;
  activateMailbox(externalId: string): Promise<void>;
}
