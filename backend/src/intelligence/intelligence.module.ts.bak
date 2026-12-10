import { Module } from '@nestjs/common';
import { IntelligenceAdminController, IntelligenceSubscriberController } from './intelligence.controller';
import { PrismaModule } from '../common/prisma.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
@Module({imports:[PrismaModule,SubscriptionsModule],controllers:[IntelligenceAdminController,IntelligenceSubscriberController]}) export class IntelligenceModule {}
