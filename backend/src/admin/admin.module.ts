import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AdminController } from './admin.controller';
import { StaffInvitationsController } from './staff-invitations.controller';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PermissionsGuard } from '../common/permissions.guard';
import { MailModule } from '../mail/mail.module';
@Module({ imports: [JwtModule.register({}), MailModule], controllers: [AdminController, StaffInvitationsController], providers: [JwtAuthGuard, PermissionsGuard] })
export class AdminModule {}
