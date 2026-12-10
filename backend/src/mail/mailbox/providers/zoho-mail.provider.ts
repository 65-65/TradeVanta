import {
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  CreateMailboxInput,
  MailboxProvider,
  MailboxResult,
} from '../mailbox-provider.interface';

interface ZohoTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
}

interface ZohoApiResponse {
  status?: { code?: number; description?: string };
  data?: Record<string, any>;
}

@Injectable()
export class ZohoMailProvider implements MailboxProvider {
  readonly key = 'ZOHO' as const;

  private accessToken: string | null = null;
  private accessTokenExpiresAt = 0;
  private tokenRefreshInFlight: Promise<string> | null = null;

  private readonly apiBase = this.validateBaseUrl(
    process.env.ZOHO_MAIL_API_BASE_URL || 'https://mail.zoho.com',
    ['mail.zoho.com', 'mail.zoho.eu', 'mail.zoho.in', 'mail.zoho.com.au',
     'mail.zoho.jp', 'mail.zoho.ca', 'mail.zoho.com.cn', 'mail.zoho.ae',
     'mail.zoho.sa'],
  );

  private readonly accountsBase = this.validateBaseUrl(
    process.env.ZOHO_ACCOUNTS_BASE_URL || 'https://accounts.zoho.com',
    ['accounts.zoho.com', 'accounts.zoho.eu', 'accounts.zoho.in',
     'accounts.zoho.com.au', 'accounts.zoho.jp', 'accounts.zoho.ca',
     'accounts.zoho.com.cn', 'accounts.zoho.ae', 'accounts.zoho.sa'],
  );

  private get organizationId(): string {
    return this.requiredEnv('ZOHO_MAIL_ORG_ID');
  }

  private requiredEnv(name: string): string {
    const value = process.env[name]?.trim();
    if (!value) {
      throw new ServiceUnavailableException(
        `Zoho mailbox configuration is incomplete (${name}).`,
      );
    }
    return value;
  }

  private validateBaseUrl(value: string, allowedHosts: string[]): string {
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      throw new Error('Invalid Zoho service URL configuration.');
    }
    if (
      parsed.protocol !== 'https:' ||
      !allowedHosts.includes(parsed.hostname) ||
      parsed.pathname !== '/' ||
      parsed.search ||
      parsed.hash
    ) {
      throw new Error('Zoho service URL must use an approved HTTPS data-centre host.');
    }
    return parsed.origin;
  }

  private async getAccessToken(): Promise<string> {
    if (this.accessToken && Date.now() < this.accessTokenExpiresAt - 60_000) {
      return this.accessToken;
    }
    if (this.tokenRefreshInFlight) return this.tokenRefreshInFlight;

    this.tokenRefreshInFlight = this.refreshAccessToken();
    try {
      return await this.tokenRefreshInFlight;
    } finally {
      this.tokenRefreshInFlight = null;
    }
  }

  private async refreshAccessToken(): Promise<string> {
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: this.requiredEnv('ZOHO_CLIENT_ID'),
      client_secret: this.requiredEnv('ZOHO_CLIENT_SECRET'),
      refresh_token: this.requiredEnv('ZOHO_REFRESH_TOKEN'),
    });

    const response = await fetch(`${this.accountsBase}/oauth/v2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });

    const result = await response.json() as ZohoTokenResponse;
    if (!response.ok || !result.access_token) {
      throw new ServiceUnavailableException('Zoho OAuth token refresh failed.');
    }

    this.accessToken = result.access_token;
    this.accessTokenExpiresAt =
      Date.now() + Math.max(60, result.expires_in || 3600) * 1000;
    return this.accessToken;
  }

  private async request(
    path: string,
    method: string,
    body?: Record<string, unknown>,
  ): Promise<ZohoApiResponse> {
    const token = await this.getAccessToken();
    const response = await fetch(`${this.apiBase}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Zoho-oauthtoken ${token}`,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

    const result = await response.json().catch(() => ({})) as ZohoApiResponse;
    if (!response.ok || (result.status?.code && result.status.code >= 400)) {
      throw new ServiceUnavailableException('Zoho Mail API operation failed.');
    }
    return result;
  }

  private accountPath(suffix = ''): string {
    return `/api/organization/${encodeURIComponent(this.organizationId)}/accounts${suffix}`;
  }

  private toMailbox(data: Record<string, any>): MailboxResult {
    const zuid = data.zuid;
    const accountId = data.accountId;
    const email =
      data.primaryEmailAddress ||
      data.mailboxAddress ||
      data.emailAddress?.find?.((entry: any) => entry.isPrimary)?.mailId;

    if (!zuid || !email) {
      throw new ServiceUnavailableException('Zoho returned incomplete mailbox details.');
    }

    const enabled = data.enabled !== false && data.mailboxStatus !== 'disabled';
    return {
      provider: this.key,
      externalId: String(zuid),
      accountId: accountId ? String(accountId) : undefined,
      email: String(email).toLowerCase(),
      status: enabled ? 'ACTIVE' : 'SUSPENDED',
      isDemo: false,
    };
  }

  async createMailbox(input: CreateMailboxInput): Promise<MailboxResult> {
    const email = input.email.trim().toLowerCase();
    const domain = this.requiredEnv('ZOHO_MAIL_DOMAIN').toLowerCase();
    if (!email.endsWith(`@${domain}`)) {
      throw new ServiceUnavailableException('Mailbox email does not match the configured Zoho domain.');
    }

    const result = await this.request(this.accountPath(), 'POST', {
      primaryEmailAddress: email,
      password: input.initialPassword,
      firstName: input.firstName,
      lastName: input.lastName,
      displayName: input.displayName,
      role: 'member',
      oneTimePassword: true,
    });

    if (!result.data) {
      throw new ServiceUnavailableException('Zoho did not return the created mailbox details.');
    }
    return this.toMailbox(result.data);
  }

  async getMailbox(externalId: string): Promise<MailboxResult | null> {
    const result = await this.request(
      this.accountPath(`/${encodeURIComponent(externalId)}`),
      'GET',
    );
    return result.data ? this.toMailbox(result.data) : null;
  }

  async resetMailboxPassword(externalId: string, newPassword: string): Promise<void> {
    await this.request(
      this.accountPath(`/${encodeURIComponent(externalId)}`),
      'PUT',
      {
        password: newPassword,
        resetAuthToken: true,
        oneTimePassword: true,
        zuid: externalId,
        mode: 'resetPassword',
      },
    );
  }

  async suspendMailbox(externalId: string): Promise<void> {
    const mailbox = await this.getMailbox(externalId);
    if (!mailbox?.accountId) {
      throw new ServiceUnavailableException('Zoho account identifier is unavailable.');
    }
    await this.request(
      this.accountPath(`/${encodeURIComponent(mailbox.accountId)}`),
      'PUT',
      {
        mode: 'disableUser',
        blockIncoming: true,
        removeMailforward: false,
        removeGroupMembership: false,
        removeAlias: false,
        zuid: externalId,
      },
    );
  }

  async activateMailbox(externalId: string): Promise<void> {
    const mailbox = await this.getMailbox(externalId);
    if (!mailbox?.accountId) {
      throw new ServiceUnavailableException('Zoho account identifier is unavailable.');
    }
    await this.request(
      this.accountPath(`/${encodeURIComponent(mailbox.accountId)}`),
      'PUT',
      {
        mode: 'enableUser',
        unblockIncoming: true,
        zuid: externalId,
      },
    );
  }
}
