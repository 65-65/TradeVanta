import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AutomationController } from './automation.controller';
import { AutomationService } from './automation.service';
import { MailModule } from '../mail/mail.module';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PermissionsGuard } from '../common/permissions.guard';
@Module({imports:[JwtModule.register({}),MailModule],controllers:[AutomationController],providers:[AutomationService,JwtAuthGuard,PermissionsGuard]}) export class AutomationModule{}
