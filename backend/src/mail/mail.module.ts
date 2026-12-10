import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { MailController, MailPublicController } from './mail.controller';
import { MailService } from './mail.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PermissionsGuard } from '../common/permissions.guard';
import { MAILBOX_PROVIDER } from './mailbox/mailbox.constants';
import { MailboxProvider } from './mailbox/mailbox-provider.interface';
import { MailboxProvisioningService } from './mailbox/mailbox-provisioning.service';
import { DemoMailboxProvider } from './mailbox/providers/demo-mailbox.provider';
import { ZohoMailProvider } from './mailbox/providers/zoho-mail.provider';

@Module({
  imports: [JwtModule.register({})],
  controllers: [MailController, MailPublicController],
  providers: [
    MailService,
    JwtAuthGuard,
    PermissionsGuard,
    DemoMailboxProvider,
    ZohoMailProvider,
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
  ],
  exports: [MailService, MailboxProvisioningService],
})
export class MailModule {}
