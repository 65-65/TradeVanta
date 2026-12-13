import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from '../common/prisma.module';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PermissionsGuard } from '../common/permissions.guard';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { LegalModule } from '../legal/legal.module';
import { RiskController } from './risk.controller';
import { RiskAdminController } from './risk-admin.controller';
import { RiskService } from './risk.service';

@Module({
  imports: [
    JwtModule.register({}),
    PrismaModule,
    SubscriptionsModule,
    LegalModule,
  ],
  controllers: [RiskController, RiskAdminController],
  providers: [RiskService, JwtAuthGuard, PermissionsGuard],
  exports: [RiskService],
})
export class RiskModule {}
