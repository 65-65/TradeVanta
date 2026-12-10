import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { MailController, MailPublicController } from './mail.controller';
import { MailService } from './mail.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PermissionsGuard } from '../common/permissions.guard';
@Module({imports:[JwtModule.register({})],controllers:[MailController,MailPublicController],providers:[MailService,JwtAuthGuard,PermissionsGuard],exports:[MailService]}) export class MailModule{}
