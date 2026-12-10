import { Module } from '@nestjs/common';
import { BrokersController, BrokerAdminController } from './brokers.controller';
import { PrismaModule } from '../common/prisma.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
@Module({imports:[PrismaModule,SubscriptionsModule],controllers:[BrokerAdminController,BrokersController]}) export class BrokersModule {}
