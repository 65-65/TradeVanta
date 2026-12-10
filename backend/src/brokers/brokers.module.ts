import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PermissionsGuard } from '../common/permissions.guard';
import { BrokersController, BrokerAdminController } from './brokers.controller';
import { PrismaModule } from '../common/prisma.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { LegalModule } from '../legal/legal.module';
@Module({imports:[JwtModule.register({}),PrismaModule,SubscriptionsModule,LegalModule],controllers:[BrokerAdminController,BrokersController],providers:[JwtAuthGuard,PermissionsGuard]}) export class BrokersModule {}
