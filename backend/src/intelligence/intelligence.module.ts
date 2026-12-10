import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PermissionsGuard } from '../common/permissions.guard';
import { IntelligenceAdminController, IntelligenceSubscriberController } from './intelligence.controller';
import { PrismaModule } from '../common/prisma.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { LegalModule } from '../legal/legal.module';
@Module({imports:[JwtModule.register({}),PrismaModule,SubscriptionsModule,LegalModule],controllers:[IntelligenceAdminController,IntelligenceSubscriberController],providers:[JwtAuthGuard,PermissionsGuard]}) export class IntelligenceModule {}
