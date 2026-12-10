import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { LegalController } from './legal.controller';
import { LegalAdminController } from './legal-admin.controller';
import { PermissionsGuard } from '../common/permissions.guard';
import { LegalService } from './legal.service';
import { LegalAcceptanceGuard, RiskDisclosureGuard } from './legal.guards';

@Module({
  imports: [JwtModule.register({})],
  controllers: [LegalController, LegalAdminController],
  providers: [
    LegalService,
    JwtAuthGuard,
    PermissionsGuard,
    LegalAcceptanceGuard,
    RiskDisclosureGuard,
  ],
  exports: [LegalService, LegalAcceptanceGuard, RiskDisclosureGuard],
})
export class LegalModule {}
