import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Patch,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../common/current-user.decorator';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { LegalAcceptanceGuard } from '../legal/legal.guards';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { RiskService } from './risk.service';
import { UpdateRiskProfileDto } from './dto/update-risk-profile.dto';
import { UpdateRiskAlertPreferencesDto } from './dto/update-risk-alert-preferences.dto';
import { CreateRiskAccountDto } from './dto/create-risk-account.dto';
import { UpdateRiskAccountDto } from './dto/update-risk-account.dto';
import { CreateRiskTradeDto } from './dto/create-risk-trade.dto';
import { UpdateRiskTradeDto } from './dto/update-risk-trade.dto';
import { CloseRiskTradeDto } from './dto/close-risk-trade.dto';
import { SetRiskSessionsDto } from './dto/set-risk-sessions.dto';
import { CreateRiskAccountSnapshotDto } from './dto/create-risk-account-snapshot.dto';
import { CreateRiskDailyBaselineDto } from './dto/create-risk-daily-baseline.dto';

@Controller('risk')
@UseGuards(JwtAuthGuard, LegalAcceptanceGuard)
export class RiskController {
  constructor(
    private readonly riskService: RiskService,
    private readonly subscriptions: SubscriptionsService,
  ) {}

  private async requireRiskEntitlement(userId: string) {
    const allowed = await this.subscriptions.hasEntitlement(
      userId,
      'risk_guard',
    );

    if (!allowed) {
      throw new ForbiddenException(
        'Your current plan does not include Risk Guard',
      );
    }
  }

  @Post('accounts')
  async createAccount(
    @CurrentUser() user: any,
    @Body() dto: CreateRiskAccountDto,
  ) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.createAccount(user.sub, dto);
  }

  @Get('accounts')
  async listAccounts(@CurrentUser() user: any) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.listAccounts(user.sub);
  }

  @Get('accounts/:id')
  async getAccount(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.getAccount(user.sub, id);
  }

  @Patch('accounts/:id')
  async updateAccount(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: UpdateRiskAccountDto,
  ) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.updateAccount(user.sub, id, dto);
  }



  @Post('accounts/:id/suspend')
  async suspendAccount(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.suspendAccount(user.sub, id);
  }

  @Post('accounts/:id/unsuspend')
  async unsuspendAccount(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.unsuspendAccount(user.sub, id);
  }

  @Post('accounts/:id/daily-baselines')
  async createDailyBaseline(
    @CurrentUser() user: any,
    @Param('id') accountId: string,
    @Body() dto: CreateRiskDailyBaselineDto,
  ) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.createDailyBaseline(
      user.sub,
      accountId,
      dto,
    );
  }

  @Post('accounts/:id/snapshots')
  async createAccountSnapshot(
    @CurrentUser() user: any,
    @Param('id') accountId: string,
    @Body() dto: CreateRiskAccountSnapshotDto,
  ) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.createAccountSnapshot(
      user.sub,
      accountId,
      dto,
    );
  }

  @Get('accounts/:id/snapshots')
  async listAccountSnapshots(
    @CurrentUser() user: any,
    @Param('id') accountId: string,
  ) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.listAccountSnapshots(user.sub, accountId);
  }

  @Post('accounts/:id/trades')
  async createTrade(
    @CurrentUser() user: any,
    @Param('id') accountId: string,
    @Body() dto: CreateRiskTradeDto,
  ) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.createTrade(user.sub, accountId, dto);
  }

  @Get('accounts/:id/trades')
  async listTrades(
    @CurrentUser() user: any,
    @Param('id') accountId: string,
  ) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.listTrades(user.sub, accountId);
  }

  @Get('accounts/:id/trades/:tradeId')
  async getTrade(
    @CurrentUser() user: any,
    @Param('id') accountId: string,
    @Param('tradeId') tradeId: string,
  ) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.getTrade(user.sub, accountId, tradeId);
  }

  @Patch('accounts/:id/trades/:tradeId')
  async updateTrade(
    @CurrentUser() user: any,
    @Param('id') accountId: string,
    @Param('tradeId') tradeId: string,
    @Body() dto: UpdateRiskTradeDto,
  ) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.updateTrade(
      user.sub,
      accountId,
      tradeId,
      dto,
    );
  }

  @Post('accounts/:id/trades/:tradeId/close')
  async closeTrade(
    @CurrentUser() user: any,
    @Param('id') accountId: string,
    @Param('tradeId') tradeId: string,
    @Body() dto: CloseRiskTradeDto,
  ) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.closeTrade(
      user.sub,
      accountId,
      tradeId,
      dto.exitPrice,
      dto.closedAt,
      dto.realizedPnl,
    );
  }

  @Get('profile')
  async getProfile(@CurrentUser() user: any) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.getProfile(user.sub);
  }

  @Patch('profile')
  async updateProfile(
    @CurrentUser() user: any,
    @Body() dto: UpdateRiskProfileDto,
  ) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.updateProfile(user.sub, dto);
  }


  @Get('alerts')
  async listAlerts(@CurrentUser() user: any) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.listAlerts(user.sub);
  }


  @Patch('alerts/:id/acknowledge')
  async acknowledgeAlert(
    @CurrentUser() user: any,
    @Param('id') alertId: string,
  ) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.acknowledgeAlert(user.sub, alertId);
  }

  @Get('alert-preferences')
  async getAlertPreferences(@CurrentUser() user: any) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.getAlertPreferences(user.sub);
  }

  @Patch('alert-preferences')
  async updateAlertPreferences(
    @CurrentUser() user: any,
    @Body() dto: UpdateRiskAlertPreferencesDto,
  ) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.updateAlertPreferences(user.sub, dto);
  }

  @Get('sessions')
  async getSessions(@CurrentUser() user: any) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.getAvailableSessions();
  }

  @Post('sessions')
  async setSessions(
    @CurrentUser() user: any,
    @Body() dto: SetRiskSessionsDto,
  ) {
    await this.requireRiskEntitlement(user.sub);
    return this.riskService.setProfileSessions(user.sub, dto.sessionIds);
  }
}
