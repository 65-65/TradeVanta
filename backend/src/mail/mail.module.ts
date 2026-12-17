import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { MailController, MailPublicController } from './mail.controller';
import { StaffMailboxController } from './staff-mailbox.controller';
import { StaffMailboxReadinessService } from './mailbox/staff-mailbox-readiness.service';
import { StaffMailboxClientAccessService } from './mailbox/staff-mailbox-client-access.service';
import { StaffMailboxClientService } from './mailbox/staff-mailbox-client.service';
import { MailboxCursorCryptoService } from './mailbox/mailbox-cursor-crypto.service';
import { MailProviderVaultCryptoService } from './mailbox/mail-provider-vault-crypto.service';
import { MailProviderCredentialStoreService } from './mailbox/mail-provider-credential-store.service';
import { MailProviderAuthorizationSessionService } from './mailbox/mail-provider-authorization-session.service';
import { StaffMailboxSyncStateService } from './mailbox/staff-mailbox-sync-state.service';
import { StaffMailboxConnectionService } from './mailbox/staff-mailbox-connection.service';
import { MailService } from './mail.service';
import { MailProviderRegistryService } from './mailbox/mail-provider-registry.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PermissionsGuard } from '../common/permissions.guard';
import {
  MAILBOX_PROVIDER,
  MAILBOX_CREDENTIAL_PROVIDER,
  MAIL_PROVIDER_CREDENTIAL_VAULT,
} from './mailbox/mailbox.constants';
import type { MailboxCredentialProvider } from './mailbox/mailbox-credential-provider.interface';
import { MailboxProvider } from './mailbox/mailbox-provider.interface';
import { MailboxProvisioningService } from './mailbox/mailbox-provisioning.service';
import { StaffMailboxPasswordService } from './mailbox/staff-mailbox-password.service';
import { DemoMailboxProvider } from './mailbox/providers/demo-mailbox.provider';
import { ZohoMailProvider } from './mailbox/providers/zoho-mail.provider';

@Module({
  imports: [JwtModule.register({})],
  controllers: [MailController, MailPublicController, StaffMailboxController],
  providers: [
    MailService,
    MailProviderRegistryService,
    JwtAuthGuard,
    PermissionsGuard,
    DemoMailboxProvider,
    ZohoMailProvider,
    {
      provide: MAILBOX_CREDENTIAL_PROVIDER,
      useFactory: (zoho: ZohoMailProvider): MailboxCredentialProvider | null => {
        const selected = (process.env.MAILBOX_PROVIDER || 'DEMO').trim().toUpperCase();
        return selected === 'ZOHO' ? zoho : null;
      },
      inject: [ZohoMailProvider],
    },
    {
      provide: MAILBOX_PROVIDER,
      useFactory: (
        demo: DemoMailboxProvider,
        zoho: ZohoMailProvider,
      ): MailboxProvider => {
        const selected = (process.env.MAILBOX_PROVIDER || 'DEMO').trim().toUpperCase();
        if (selected === 'DEMO') return demo;
        if (selected === 'ZOHO') return zoho;
        throw new Error(`Unsupported MAILBOX_PROVIDER=${selected}.`);
      },
      inject: [DemoMailboxProvider, ZohoMailProvider],
    },
    MailboxProvisioningService,
    StaffMailboxPasswordService,
    StaffMailboxReadinessService,
    StaffMailboxClientAccessService,
    StaffMailboxClientService,
    MailboxCursorCryptoService,
    MailProviderVaultCryptoService,
    MailProviderCredentialStoreService,
    MailProviderAuthorizationSessionService,
    {
      provide: MAIL_PROVIDER_CREDENTIAL_VAULT,
      useExisting: MailProviderVaultCryptoService,
    },
    StaffMailboxSyncStateService,
    StaffMailboxConnectionService,
  ],
  exports: [MailProviderRegistryService, MailService, MailboxProvisioningService, StaffMailboxPasswordService, StaffMailboxReadinessService, StaffMailboxClientAccessService, StaffMailboxClientService, MailboxCursorCryptoService, MailProviderVaultCryptoService, MailProviderCredentialStoreService, MAIL_PROVIDER_CREDENTIAL_VAULT, StaffMailboxSyncStateService, StaffMailboxConnectionService],
})
export class MailModule {}
