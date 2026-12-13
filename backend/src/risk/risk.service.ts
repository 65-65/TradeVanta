import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { UpdateRiskProfileDto } from './dto/update-risk-profile.dto';
import { UpdateRiskAlertPreferencesDto } from './dto/update-risk-alert-preferences.dto';
import { CreateRiskAccountDto } from './dto/create-risk-account.dto';
import { UpdateRiskAccountDto } from './dto/update-risk-account.dto';
import { CreateRiskTradeDto } from './dto/create-risk-trade.dto';
import { UpdateRiskTradeDto } from './dto/update-risk-trade.dto';
import { CreateRiskAccountSnapshotDto } from './dto/create-risk-account-snapshot.dto';

@Injectable()
export class RiskService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(userId: string) {
    const profile = await this.prisma.riskProfile.findUnique({
      where: { userId },
      include: {
        sessions: {
          include: { session: true },
        },
      },
    });

    return profile ?? null;
  }

  async updateProfile(userId: string, dto: UpdateRiskProfileDto) {
    if (dto.timezone !== undefined) {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: dto.timezone });
      } catch {
        throw new BadRequestException(
          'A valid IANA timezone is required',
        );
      }
    }

    const existing = await this.prisma.riskProfile.findUnique({
      where: { userId },
    });

    const next = {
      maxDailyLossPercent:
        dto.maxDailyLossPercent !== undefined
          ? dto.maxDailyLossPercent
          : existing?.maxDailyLossPercent,
      maxDailyLossAmount:
        dto.maxDailyLossAmount !== undefined
          ? dto.maxDailyLossAmount
          : existing?.maxDailyLossAmount,
    };

    if (
      next.maxDailyLossPercent == null &&
      next.maxDailyLossAmount == null
    ) {
      throw new BadRequestException(
        'Configure at least one daily loss threshold before saving a Risk Guard profile',
      );
    }

    return this.prisma.riskProfile.upsert({
      where: { userId },
      create: {
        userId,
        ...dto,
      },
      update: {
        ...dto,
      },
    });
  }

  async getAlertPreferences(userId: string) {
    return this.prisma.riskAlertPreference.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
  }

  async updateAlertPreferences(
    userId: string,
    dto: UpdateRiskAlertPreferencesDto,
  ) {
    return this.prisma.riskAlertPreference.upsert({
      where: { userId },
      create: {
        userId,
        ...dto,
      },
      update: {
        ...dto,
      },
    });
  }

  async getAvailableSessions() {
    return this.prisma.tradingSession.findMany({
      where: { isActive: true },
      orderBy: { sessionKey: 'asc' },
    });
  }

  async setProfileSessions(userId: string, sessionIds: string[]) {
    const profile = await this.prisma.riskProfile.findUnique({
      where: { userId },
    });

    if (!profile) {
      throw new NotFoundException(
        'Configure your Risk Guard profile before selecting trading sessions',
      );
    }

    const uniqueIds = [...new Set(sessionIds)];

    const sessions = await this.prisma.tradingSession.findMany({
      where: {
        id: { in: uniqueIds },
        isActive: true,
      },
      select: { id: true },
    });

    if (sessions.length !== uniqueIds.length) {
      throw new BadRequestException(
        'One or more selected trading sessions are unavailable',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.riskProfileSession.deleteMany({
        where: { profileId: profile.id },
      });

      if (uniqueIds.length) {
        await tx.riskProfileSession.createMany({
          data: uniqueIds.map((sessionId) => ({
            profileId: profile.id,
            sessionId,
          })),
        });
      }

      return tx.riskProfile.findUnique({
        where: { id: profile.id },
        include: {
          sessions: {
            include: { session: true },
          },
        },
      });
    });
  }


  async createAccount(userId: string, dto: CreateRiskAccountDto) {
    const profile = await this.prisma.riskProfile.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });

    return this.prisma.riskAccount.create({
      data: {
        profileId: profile.id,
        name: dto.name.trim(),
        accountType: dto.accountType ?? 'MANUAL',
        currency: dto.currency,
        initialBalance: dto.initialBalance,
      },
    });
  }

  async listAccounts(userId: string) {
    const profile = await this.prisma.riskProfile.findUnique({
      where: { userId },
    });

    if (!profile) return [];

    return this.prisma.riskAccount.findMany({
      where: { profileId: profile.id },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: { trades: true, snapshots: true },
        },
      },
    });
  }

  async getAccount(userId: string, accountId: string) {
    const account = await this.prisma.riskAccount.findFirst({
      where: {
        id: accountId,
        profile: { userId },
      },
    });

    if (!account) {
      throw new NotFoundException('Risk Guard account not found');
    }

    return account;
  }

  async updateAccount(
    userId: string,
    accountId: string,
    dto: UpdateRiskAccountDto,
  ) {
    const account = await this.getAccount(userId, accountId);

    if (dto.currency && dto.currency !== account.currency) {
      const [tradeCount, snapshotCount] = await Promise.all([
        this.prisma.riskTrade.count({ where: { accountId } }),
        this.prisma.riskAccountSnapshot.count({ where: { accountId } }),
      ]);

      if (
        account.initialBalance !== null ||
        tradeCount > 0 ||
        snapshotCount > 0
      ) {
        throw new BadRequestException(
          'Account currency cannot be changed after an initial balance, trades, or snapshots have been recorded',
        );
      }
    }

    return this.prisma.riskAccount.update({
      where: { id: accountId },
      data: {
        ...dto,
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      },
    });
  }



  async createTrade(
    userId: string,
    accountId: string,
    dto: CreateRiskTradeDto,
  ) {
    const account = await this.getAccount(userId, accountId);

    if (!account.isActive) {
      throw new BadRequestException('This Risk Guard account is inactive');
    }

    const status = dto.status ?? 'OPEN';
    const closedAt = dto.closedAt ? new Date(dto.closedAt) : null;

    if (status === 'OPEN' && (
      dto.exitPrice !== undefined ||
      dto.realizedPnl !== undefined ||
      closedAt !== null
    )) {
      throw new BadRequestException(
        'Open trades cannot contain exit details or realized P&L',
      );
    }

    if (status === 'CLOSED' && (
      dto.exitPrice === undefined || !closedAt
    )) {
      throw new BadRequestException(
        'Closed trades require an exit price and closing timestamp',
      );
    }

    const openedAt = new Date(dto.openedAt);

    if (Number.isNaN(openedAt.getTime())) {
      throw new BadRequestException('Invalid opening timestamp');
    }

    if (closedAt && Number.isNaN(closedAt.getTime())) {
      throw new BadRequestException('Invalid closing timestamp');
    }

    if (
      dto.stopLoss !== undefined &&
      (
        (dto.direction === 'LONG' && dto.stopLoss >= dto.entryPrice) ||
        (dto.direction === 'SHORT' && dto.stopLoss <= dto.entryPrice)
      )
    ) {
      throw new BadRequestException(
        'Stop-loss must be below entry price for LONG trades and above entry price for SHORT trades',
      );
    }

    if (closedAt && closedAt <= openedAt) {
      throw new BadRequestException(
        'Closing timestamp must be later than opening timestamp',
      );
    }

    const createdTrade = await this.prisma.riskTrade.create({
      data: {
        accountId,
        instrument: dto.instrument.trim().toUpperCase(),
        direction: dto.direction,
        quantity: dto.quantity,
        entryPrice: dto.entryPrice,
        stopLoss: dto.stopLoss,
        exitPrice: dto.exitPrice,
        realizedPnl: dto.realizedPnl,
        currency: account.currency,
        status,
        openedAt,
        closedAt,
        notes: dto.notes?.trim(),
      },
    });

    await this.evaluateAccountTradeAlerts(userId, accountId);

    return createdTrade;
  }

  async listTrades(userId: string, accountId: string) {
    await this.getAccount(userId, accountId);

    return this.prisma.riskTrade.findMany({
      where: { accountId },
      orderBy: { openedAt: 'desc' },
    });
  }

  async getTrade(userId: string, accountId: string, tradeId: string) {
    const trade = await this.prisma.riskTrade.findFirst({
      where: {
        id: tradeId,
        accountId,
        account: { profile: { userId } },
      },
    });

    if (!trade) {
      throw new NotFoundException('Risk Guard trade not found');
    }

    return trade;
  }

  async updateTrade(
    userId: string,
    accountId: string,
    tradeId: string,
    dto: UpdateRiskTradeDto,
  ) {
    const existing = await this.getTrade(userId, accountId, tradeId);

    if (existing.status !== 'OPEN') {
      throw new BadRequestException(
        'Only open trades can be edited',
      );
    }

    if (
      dto.status === 'CLOSED' ||
      dto.exitPrice !== undefined ||
      dto.realizedPnl !== undefined ||
      dto.closedAt !== undefined
    ) {
      throw new BadRequestException(
        'Use the trade close operation to provide exit details',
      );
    }

    const nextOpenedAt = dto.openedAt
      ? new Date(dto.openedAt)
      : existing.openedAt;

    const nextDirection = dto.direction ?? existing.direction;
    const nextEntryPrice =
      dto.entryPrice ?? Number(existing.entryPrice);
    const nextStopLoss =
      dto.stopLoss !== undefined
        ? dto.stopLoss
        : existing.stopLoss === null
          ? null
          : Number(existing.stopLoss);

    if (
      nextStopLoss !== null &&
      (
        (nextDirection === 'LONG' && nextStopLoss >= nextEntryPrice) ||
        (nextDirection === 'SHORT' && nextStopLoss <= nextEntryPrice)
      )
    ) {
      throw new BadRequestException(
        'Stop-loss must be below entry price for LONG trades and above entry price for SHORT trades',
      );
    }

    if (Number.isNaN(nextOpenedAt.getTime())) {
      throw new BadRequestException('Invalid opening timestamp');
    }

    const result = await this.prisma.riskTrade.updateMany({
      where: {
        id: tradeId,
        accountId,
        status: 'OPEN',
        account: { is: { profile: { is: { userId } } } },
      },
      data: {
        ...(dto.instrument !== undefined
          ? { instrument: dto.instrument.trim().toUpperCase() }
          : {}),
        ...(dto.direction !== undefined ? { direction: dto.direction } : {}),
        ...(dto.quantity !== undefined ? { quantity: dto.quantity } : {}),
        ...(dto.entryPrice !== undefined ? { entryPrice: dto.entryPrice } : {}),
        ...(dto.stopLoss !== undefined ? { stopLoss: dto.stopLoss } : {}),
        ...(dto.openedAt !== undefined ? { openedAt: nextOpenedAt } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes.trim() } : {}),
      },
    });

    if (result.count !== 1) {
      throw new BadRequestException(
        'Trade is no longer open or could not be updated',
      );
    }

    await this.evaluateAccountTradeAlerts(userId, accountId);

    return this.getTrade(userId, accountId, tradeId);
  }

  async closeTrade(
    userId: string,
    accountId: string,
    tradeId: string,
    exitPrice: number,
    closedAtValue: string,
    realizedPnl?: number,
  ) {
    const existing = await this.getTrade(userId, accountId, tradeId);

    if (existing.status !== 'OPEN') {
      throw new BadRequestException('Only open trades can be closed');
    }

    if (!Number.isFinite(exitPrice) || exitPrice <= 0) {
      throw new BadRequestException(
        'Exit price must be a finite positive number',
      );
    }

    if (
      realizedPnl !== undefined &&
      !Number.isFinite(realizedPnl)
    ) {
      throw new BadRequestException(
        'Realized P&L must be a finite number',
      );
    }

    const closedAt = new Date(closedAtValue);
    if (
      Number.isNaN(closedAt.getTime()) ||
      closedAt <= existing.openedAt
    ) {
      throw new BadRequestException(
        'Closing timestamp must be later than opening timestamp',
      );
    }

    const result = await this.prisma.riskTrade.updateMany({
      where: {
        id: tradeId,
        accountId,
        status: 'OPEN',
        account: { is: { profile: { is: { userId } } } },
      },
      data: {
        exitPrice,
        closedAt,
        ...(realizedPnl !== undefined ? { realizedPnl } : {}),
        status: 'CLOSED',
      },
    });

    if (result.count !== 1) {
      throw new BadRequestException(
        'Trade has already been closed or is no longer available',
      );
    }

    await this.evaluateAccountTradeAlerts(userId, accountId);

    return this.getTrade(userId, accountId, tradeId);
  }


  async createAccountSnapshot(
    userId: string,
    accountId: string,
    dto: CreateRiskAccountSnapshotDto,
  ) {
    const account = await this.prisma.riskAccount.findFirst({
      where: {
        id: accountId,
        profile: { is: { userId } },
      },
    });

    if (!account) {
      throw new NotFoundException('Risk Guard account not found');
    }

    if (!account.isActive) {
      throw new BadRequestException(
        'Cannot record a snapshot for an inactive Risk Guard account',
      );
    }

    const capturedAt = dto.capturedAt
      ? new Date(dto.capturedAt)
      : new Date();

    if (Number.isNaN(capturedAt.getTime())) {
      throw new BadRequestException('Invalid snapshot timestamp');
    }

    if (capturedAt > new Date()) {
      throw new BadRequestException(
        'Snapshot timestamp cannot be in the future',
      );
    }

    return this.prisma.riskAccountSnapshot.create({
      data: {
        accountId: account.id,
        balance: dto.balance,
        equity: dto.equity,
        currency: account.currency,
        source: 'MANUAL',
        capturedAt,
      },
    });
  }

  async listAccountSnapshots(userId: string, accountId: string) {
    const account = await this.prisma.riskAccount.findFirst({
      where: {
        id: accountId,
        profile: { is: { userId } },
      },
      select: { id: true },
    });

    if (!account) {
      throw new NotFoundException('Risk Guard account not found');
    }

    return this.prisma.riskAccountSnapshot.findMany({
      where: { accountId: account.id },
      orderBy: [
        { capturedAt: 'asc' },
        { createdAt: 'asc' },
      ],
    });
  }


  async listAlerts(userId: string) {
    const profile = await this.prisma.riskProfile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!profile) {
      return [];
    }

    return this.prisma.riskAlert.findMany({
      where: { profileId: profile.id },
      orderBy: [
        { triggeredAt: 'desc' },
        { createdAt: 'desc' },
      ],
    });
  }



  async acknowledgeAlert(userId: string, alertId: string) {
    const alert = await this.prisma.riskAlert.findFirst({
      where: {
        id: alertId,
        profile: { is: { userId } },
      },
    });

    if (!alert) {
      throw new NotFoundException('Risk Guard alert not found');
    }

    if (alert.status === 'ACKNOWLEDGED') {
      return alert;
    }

    if (alert.status !== 'ACTIVE') {
      throw new ConflictException(
        'Only active Risk Guard alerts can be acknowledged',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const acknowledgedAt = new Date();

      const result = await tx.riskAlert.updateMany({
        where: {
          id: alert.id,
          profileId: alert.profileId,
          status: 'ACTIVE',
        },
        data: {
          status: 'ACKNOWLEDGED',
          acknowledgedAt,
        },
      });

      if (result.count !== 1) {
        throw new ConflictException(
          'The alert changed before it could be acknowledged',
        );
      }

      const updatedAlert = await tx.riskAlert.findUniqueOrThrow({
        where: { id: alert.id },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          action: 'RISK_ALERT_ACKNOWLEDGED',
          resource: 'RISK_ALERT',
          resourceId: alert.id,
          metadata: {
            alertType: alert.type,
            previousStatus: alert.status,
            newStatus: 'ACKNOWLEDGED',
          },
        },
      });

      return updatedAlert;
    });
  }



  private async syncRiskAlertEpisode(params: {
    profileId: string;
    type: 'CONCURRENT_TRADES' | 'MISSING_STOP_LOSS';
    fingerprintPrefix: string;
    breached: boolean;
    observedValue: number;
    thresholdValue: number | null;
    message: string;
    severity: 'WARNING' | 'CRITICAL';
  }) {
    const {
      profileId,
      type,
      fingerprintPrefix,
      breached,
      observedValue,
      thresholdValue,
      message,
      severity,
    } = params;

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await this.prisma.$transaction(
          async (tx) => {
            const matchingAlerts: Prisma.RiskAlertWhereInput = {
              profileId,
              type,
              fingerprint: { startsWith: fingerprintPrefix },
              status: { in: ['ACTIVE', 'ACKNOWLEDGED'] },
            };

            const existing = await tx.riskAlert.findFirst({
              where: matchingAlerts,
              orderBy: { triggeredAt: 'desc' },
            });

            if (!breached) {
              await tx.riskAlert.updateMany({
                where: matchingAlerts,
                data: {
                  status: 'RESOLVED',
                  resolvedAt: new Date(),
                },
              });
              return;
            }

            if (existing) {
              await tx.riskAlert.updateMany({
                where: matchingAlerts,
                data: {
                  observedValue,
                  thresholdValue,
                  message,
                  severity,
                },
              });
              return;
            }

            await tx.riskAlert.create({
              data: {
                profileId,
                type,
                severity,
                status: 'ACTIVE',
                observedValue,
                thresholdValue,
                message,
                fingerprint: `${fingerprintPrefix}${randomUUID()}`,
              },
            });
          },
          { isolationLevel: 'Serializable' },
        );

        return;
      } catch (error) {
        const code = (error as { code?: string })?.code;

        if (code !== 'P2034' || attempt === 3) {
          throw error;
        }
      }
    }
  }

  async evaluateAccountTradeAlerts(userId: string, accountId: string) {
    const account = await this.prisma.riskAccount.findFirst({
      where: {
        id: accountId,
        profile: { is: { userId } },
      },
      include: {
        profile: true,
      },
    });

    if (!account) {
      throw new NotFoundException('Risk Guard account not found');
    }

    const [preferences, openTrades] = await Promise.all([
      this.prisma.riskAlertPreference.findUnique({
        where: { userId },
      }),
      this.prisma.riskTrade.findMany({
        where: {
          accountId: account.id,
          status: 'OPEN',
        },
        select: {
          id: true,
          stopLoss: true,
        },
      }),
    ]);

    const concurrentTradesEnabled =
      preferences?.concurrentTradesEnabled ?? true;
    const missingStopLossEnabled =
      preferences?.missingStopLossEnabled ?? true;

    const profile = account.profile;
    const openCount = openTrades.length;
    const accountPrefix = `${account.id}:`;

    const concurrentEnabled =
      concurrentTradesEnabled &&
      profile.maxConcurrentTrades !== null;

    await this.syncRiskAlertEpisode({
      profileId: profile.id,
      type: 'CONCURRENT_TRADES',
      fingerprintPrefix: `CONCURRENT_TRADES:${accountPrefix}`,
      breached: concurrentEnabled &&
        openCount > profile.maxConcurrentTrades!,
      observedValue: openCount,
      thresholdValue: profile.maxConcurrentTrades,
      message: `Account ${account.name} has ${openCount} open trades; the configured maximum is ${profile.maxConcurrentTrades ?? 'not configured'}.`,
      severity: 'WARNING',
    });

    const missingStopLossCount = openTrades.filter(
      (trade) => trade.stopLoss === null,
    ).length;

    const missingStopLossRequired =
      missingStopLossEnabled &&
      profile.stopLossRequired;

    await this.syncRiskAlertEpisode({
      profileId: profile.id,
      type: 'MISSING_STOP_LOSS',
      fingerprintPrefix: `MISSING_STOP_LOSS:${accountPrefix}`,
      breached: missingStopLossRequired && missingStopLossCount > 0,
      observedValue: missingStopLossCount,
      thresholdValue: 0,
      message: `Account ${account.name} has ${missingStopLossCount} open trade(s) without a stop-loss.`,
      severity: 'CRITICAL',
    });

    return {
      accountId: account.id,
      openTradeCount: openCount,
      missingStopLossCount,
      evaluatedAt: new Date(),
    };
  }


}
