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
import { CreateRiskDailyBaselineDto } from './dto/create-risk-daily-baseline.dto';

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
        new Intl.DateTimeFormat('en-US', {
          timeZone: dto.timezone,
        });
      } catch {
        throw new BadRequestException(
          'A valid IANA timezone is required',
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.riskProfile.upsert({
        where: { userId },
        create: { userId },
        update: {},
      });

      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "RiskProfile"
        WHERE "userId" = ${userId}
        FOR UPDATE
      `;

      const existing = await tx.riskProfile.findUnique({
        where: { userId },
      });

      if (!existing) {
        throw new NotFoundException('Risk Guard profile not found');
      }

      if (
        dto.timezone !== undefined &&
        dto.timezone !== existing.timezone
      ) {
        const accountCount = await tx.riskAccount.count({
          where: { profileId: existing.id },
        });

        if (accountCount > 0) {
          throw new BadRequestException(
            'The Risk Guard timezone cannot be changed after an account has been created.',
          );
        }
      }

      const nextDailyLossPercent =
        dto.maxDailyLossPercent !== undefined
          ? dto.maxDailyLossPercent
          : existing.maxDailyLossPercent;

      const nextDailyLossAmount =
        dto.maxDailyLossAmount !== undefined
          ? dto.maxDailyLossAmount
          : existing.maxDailyLossAmount;

      if (
        nextDailyLossPercent == null &&
        nextDailyLossAmount == null
      ) {
        throw new BadRequestException(
          'Configure at least one daily loss threshold before saving a Risk Guard profile',
        );
      }

      return tx.riskProfile.update({
        where: { id: existing.id },
        data: { ...dto },
      });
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
    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.riskProfile.upsert({
        where: { userId },
        create: { userId },
        update: {},
      });

      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "RiskProfile"
        WHERE "id" = ${profile.id}
        FOR UPDATE
      `;

      return tx.riskAccount.create({
        data: {
          profileId: profile.id,
          name: dto.name.trim(),
          accountType: dto.accountType ?? 'MANUAL',
          currency: dto.currency,
          initialBalance: dto.initialBalance,
        },
      });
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
    return this.prisma.$transaction(async (tx) => {
      const lockedAccounts = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT ra."id"
        FROM "RiskAccount" AS ra
        INNER JOIN "RiskProfile" AS rp
          ON rp."id" = ra."profileId"
        WHERE ra."id" = ${accountId}
          AND rp."userId" = ${userId}
        FOR UPDATE OF ra
      `;

      if (lockedAccounts.length !== 1) {
        throw new NotFoundException('Risk Guard account not found');
      }

      const account = await tx.riskAccount.findFirst({
        where: {
          id: accountId,
          profile: { is: { userId } },
        },
      });

      if (!account) {
        throw new NotFoundException('Risk Guard account not found');
      }

      if (dto.currency && dto.currency !== account.currency) {
        const [tradeCount, snapshotCount, baselineCount] =
          await Promise.all([
            tx.riskTrade.count({ where: { accountId } }),
            tx.riskAccountSnapshot.count({ where: { accountId } }),
            tx.riskDailyBaseline.count({ where: { accountId } }),
          ]);

        if (
          account.initialBalance !== null ||
          tradeCount > 0 ||
          snapshotCount > 0 ||
          baselineCount > 0
        ) {
          throw new BadRequestException(
            'Account currency cannot be changed after an initial balance, trades, snapshots, or daily baselines have been recorded',
          );
        }
      }

      return tx.riskAccount.update({
        where: { id: accountId },
        data: {
          ...dto,
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        },
      });
    });
  }


  async suspendAccount(userId: string, accountId: string) {
    return this.prisma.$transaction(async (tx) => {
      const lockedAccounts = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT ra."id"
        FROM "RiskAccount" AS ra
        INNER JOIN "RiskProfile" AS rp
          ON rp."id" = ra."profileId"
        WHERE ra."id" = ${accountId}
          AND rp."userId" = ${userId}
        FOR UPDATE OF ra
      `;

      if (lockedAccounts.length !== 1) {
        throw new NotFoundException('Risk Guard account not found');
      }

      const account = await tx.riskAccount.findFirst({
        where: {
          id: accountId,
          profile: { is: { userId } },
        },
      });

      if (!account) {
        throw new NotFoundException('Risk Guard account not found');
      }

      if (!account.isActive) {
        throw new ConflictException('Risk Guard account is already suspended');
      }

      const openTradeCount = await tx.riskTrade.count({
        where: { accountId, status: 'OPEN' },
      });

      if (openTradeCount > 0) {
        throw new BadRequestException(
          'Close all open trades before suspending this Risk Guard account',
        );
      }

      return tx.riskAccount.update({
        where: { id: accountId },
        data: { isActive: false },
      });
    });
  }

  async unsuspendAccount(userId: string, accountId: string) {
    return this.prisma.$transaction(async (tx) => {
      const lockedAccounts = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT ra."id"
        FROM "RiskAccount" AS ra
        INNER JOIN "RiskProfile" AS rp
          ON rp."id" = ra."profileId"
        WHERE ra."id" = ${accountId}
          AND rp."userId" = ${userId}
        FOR UPDATE OF ra
      `;

      if (lockedAccounts.length !== 1) {
        throw new NotFoundException('Risk Guard account not found');
      }

      const account = await tx.riskAccount.findFirst({
        where: {
          id: accountId,
          profile: { is: { userId } },
        },
      });

      if (!account) {
        throw new NotFoundException('Risk Guard account not found');
      }

      if (account.isActive) {
        throw new ConflictException('Risk Guard account is already active');
      }

      return tx.riskAccount.update({
        where: { id: accountId },
        data: { isActive: true },
      });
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

    const createdTrade = await this.prisma.$transaction(async (tx) => {
      const lockedAccounts = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT ra."id"
        FROM "RiskAccount" AS ra
        INNER JOIN "RiskProfile" AS rp
          ON rp."id" = ra."profileId"
        WHERE ra."id" = ${accountId}
          AND rp."userId" = ${userId}
        FOR UPDATE OF ra
      `;

      if (lockedAccounts.length !== 1) {
        throw new NotFoundException('Risk Guard account not found');
      }

      const lockedAccount = await tx.riskAccount.findFirst({
        where: {
          id: accountId,
          profile: { is: { userId } },
        },
        include: {
          profile: {
            select: { timezone: true },
          },
        },
      });

      if (!lockedAccount) {
        throw new NotFoundException('Risk Guard account not found');
      }

      if (!lockedAccount.isActive) {
        throw new BadRequestException(
          'This Risk Guard account is inactive',
        );
      }

      return tx.riskTrade.create({
        data: {
          accountId,
          instrument: dto.instrument.trim().toUpperCase(),
          direction: dto.direction,
          quantity: dto.quantity,
          entryPrice: dto.entryPrice,
          stopLoss: dto.stopLoss,
          exitPrice: dto.exitPrice,
          realizedPnl: dto.realizedPnl,
          currency: lockedAccount.currency,
          status,
          openedAt,
          closedAt,
          notes: dto.notes?.trim(),
        },
      });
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

    const result = await this.prisma.$transaction(async (tx) => {
      const lockedAccounts = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT ra."id"
        FROM "RiskAccount" AS ra
        INNER JOIN "RiskProfile" AS rp
          ON rp."id" = ra."profileId"
        WHERE ra."id" = ${accountId}
          AND rp."userId" = ${userId}
        FOR UPDATE OF ra
      `;

      if (lockedAccounts.length !== 1) {
        throw new NotFoundException('Risk Guard account not found');
      }

      const lockedAccount = await tx.riskAccount.findFirst({
        where: {
          id: accountId,
          profile: { is: { userId } },
        },
        include: {
          profile: {
            select: { timezone: true },
          },
        },
      });

      if (!lockedAccount) {
        throw new NotFoundException('Risk Guard account not found');
      }

      if (!lockedAccount.isActive) {
        throw new BadRequestException(
          'This Risk Guard account is inactive',
        );
      }

      return tx.riskTrade.updateMany({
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

    if (Number.isNaN(closedAt.getTime())) {
      throw new BadRequestException('Invalid closing timestamp');
    }

    await this.prisma.$transaction(async (tx) => {
      const lockedAccounts = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT ra."id"
        FROM "RiskAccount" AS ra
        INNER JOIN "RiskProfile" AS rp
          ON rp."id" = ra."profileId"
        WHERE ra."id" = ${accountId}
          AND rp."userId" = ${userId}
        FOR UPDATE OF ra
      `;

      if (lockedAccounts.length !== 1) {
        throw new NotFoundException('Risk Guard account not found');
      }

      const existing = await tx.riskTrade.findFirst({
        where: {
          id: tradeId,
          accountId,
          account: { is: { profile: { is: { userId } } } },
        },
      });

      if (!existing) {
        throw new NotFoundException('Risk Guard trade not found');
      }

      if (existing.status !== 'OPEN') {
        throw new BadRequestException('Only open trades can be closed');
      }

      if (closedAt <= existing.openedAt) {
        throw new BadRequestException(
          'Closing timestamp must be later than opening timestamp',
        );
      }

      const result = await tx.riskTrade.updateMany({
        where: {
          id: tradeId,
          accountId,
          status: 'OPEN',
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
    });

    await this.evaluateAccountTradeAlerts(userId, accountId);

    return this.getTrade(userId, accountId, tradeId);
  }

  async createDailyBaseline(
    userId: string,
    accountId: string,
    dto: CreateRiskDailyBaselineDto,
  ) {
    const capturedAt = dto.capturedAt
      ? new Date(dto.capturedAt)
      : new Date();

    if (
      Number.isNaN(capturedAt.getTime()) ||
      capturedAt > new Date()
    ) {
      throw new BadRequestException(
        'A valid baseline capture timestamp no later than the present is required',
      );
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const lockedAccounts = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT ra."id"
          FROM "RiskAccount" AS ra
          INNER JOIN "RiskProfile" AS rp
            ON rp."id" = ra."profileId"
          WHERE ra."id" = ${accountId}
            AND rp."userId" = ${userId}
          FOR UPDATE OF ra
        `;

        if (lockedAccounts.length !== 1) {
          throw new NotFoundException(
            'Risk Guard account not found',
          );
        }

        const account = await tx.riskAccount.findFirst({
          where: {
            id: accountId,
            profile: { is: { userId } },
          },
          include: {
            profile: {
              select: { timezone: true },
            },
          },
        });

        if (!account) {
          throw new NotFoundException(
            'Risk Guard account not found',
          );
        }

        if (!account.isActive) {
          throw new BadRequestException(
            'This Risk Guard account is inactive',
          );
        }

        const dateParts = new Intl.DateTimeFormat('en-US', {
          timeZone: account.profile.timezone,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).formatToParts(capturedAt);

        const dateValues = Object.fromEntries(
          dateParts.map((part) => [part.type, part.value]),
        );

        const tradingDate =
          `${dateValues.year}-${dateValues.month}-${dateValues.day}`;

        const tradeChecks = await tx.$queryRaw<
          Array<{ hasTrades: boolean }>
        >`
          SELECT EXISTS (
            SELECT 1
            FROM "RiskTrade"
            WHERE "accountId" = ${accountId}
              AND (
                (
                  ("openedAt" AT TIME ZONE 'UTC')
                  AT TIME ZONE ${account.profile.timezone}
                )::date = ${tradingDate}::date
                OR (
                  "closedAt" IS NOT NULL
                  AND (
                    ("closedAt" AT TIME ZONE 'UTC')
                    AT TIME ZONE ${account.profile.timezone}
                  )::date = ${tradingDate}::date
                )
              )
          ) AS "hasTrades"
        `;

        if (tradeChecks[0]?.hasTrades) {
          throw new ConflictException(
            'A daily baseline cannot be recorded for a trading date that already contains trades',
          );
        }

        return tx.riskDailyBaseline.create({
          data: {
            accountId: account.id,
            tradingDate,
            balance: dto.balance,
            currency: account.currency,
            capturedAt,
          },
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A daily baseline already exists for this account and trading date',
        );
      }

      throw error;
    }
  }

  async createAccountSnapshot(
    userId: string,
    accountId: string,
    dto: CreateRiskAccountSnapshotDto,
  ) {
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

    const snapshot = await this.prisma.$transaction(async (tx) => {
      const lockedAccounts = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT ra."id"
        FROM "RiskAccount" AS ra
        INNER JOIN "RiskProfile" AS rp
          ON rp."id" = ra."profileId"
        WHERE ra."id" = ${accountId}
          AND rp."userId" = ${userId}
        FOR UPDATE OF ra
      `;

      if (lockedAccounts.length !== 1) {
        throw new NotFoundException('Risk Guard account not found');
      }

      const account = await tx.riskAccount.findFirst({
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

      const duplicateSnapshot = await tx.riskAccountSnapshot.findFirst({
        where: {
          accountId: account.id,
          capturedAt,
        },
        select: { id: true },
      });

      if (duplicateSnapshot) {
        throw new ConflictException(
          'A snapshot already exists for this account at the specified timestamp',
        );
      }

      return tx.riskAccountSnapshot.create({
        data: {
          accountId: account.id,
          balance: dto.balance,
          equity: dto.equity,
          currency: account.currency,
          source: 'MANUAL',
          capturedAt,
        },
      });
    });

    await this.evaluateAccountTradeAlerts(userId, accountId);

    return snapshot;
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



  private async syncRiskAlertEpisode(
    tx: Prisma.TransactionClient,
    params: {
      profileId: string;
      type:
        | 'CONCURRENT_TRADES'
        | 'MISSING_STOP_LOSS'
        | 'DAILY_LOSS_PERCENT'
        | 'DAILY_LOSS_AMOUNT'
        | 'DRAWDOWN';
      fingerprintPrefix: string;
      breached: boolean;
      observedValue: number;
      thresholdValue: number | null;
      message: string;
      severity: 'WARNING' | 'CRITICAL';
      currency?: string | null;
    },
  ) {
    const {
      profileId,
      type,
      fingerprintPrefix,
      breached,
      observedValue,
      thresholdValue,
      message,
      severity,
      currency,
    } = params;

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
          currency: currency ?? null,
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
        currency: currency ?? null,
        message,
        fingerprint: `${fingerprintPrefix}${randomUUID()}`,
      },
    });
  }

  async evaluateAccountTradeAlerts(userId: string, accountId: string) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        return await this.prisma.$transaction(
          async (tx) => {
            const lockedAccounts = await tx.$queryRaw<Array<{ id: string }>>`
              SELECT ra."id"
              FROM "RiskAccount" AS ra
              INNER JOIN "RiskProfile" AS rp
                ON rp."id" = ra."profileId"
              WHERE ra."id" = ${accountId}
                AND rp."userId" = ${userId}
              FOR UPDATE OF ra
            `;

            if (lockedAccounts.length !== 1) {
              throw new NotFoundException('Risk Guard account not found');
            }

      const account = await tx.riskAccount.findFirst({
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

      const [
        preferences,
        openTrades,
        baselines,
        closedTrades,
        snapshots,
      ] = await Promise.all([
        tx.riskAlertPreference.findUnique({
          where: { userId },
        }),
        tx.riskTrade.findMany({
          where: {
            accountId: account.id,
            status: 'OPEN',
          },
          select: {
            id: true,
            stopLoss: true,
          },
        }),
        tx.riskDailyBaseline.findMany({
          where: { accountId: account.id },
          orderBy: { tradingDate: 'asc' },
        }),
        tx.riskTrade.findMany({
          where: {
            accountId: account.id,
            status: 'CLOSED',
            closedAt: { not: null },
          },
          select: {
            closedAt: true,
            realizedPnl: true,
            currency: true,
          },
        }),
        tx.riskAccountSnapshot.findMany({
          where: { accountId: account.id },
          orderBy: [
            { capturedAt: 'asc' },
            { createdAt: 'asc' },
          ],
          select: {
            equity: true,
            currency: true,
            capturedAt: true,
            createdAt: true,
          },
        }),
      ]);

      const concurrentTradesEnabled =
        preferences?.concurrentTradesEnabled ?? true;
      const missingStopLossEnabled =
        preferences?.missingStopLossEnabled ?? true;
      const dailyLossEnabled =
        preferences?.dailyLossEnabled ?? true;

      const profile = account.profile;
      const openCount = openTrades.length;
      const accountPrefix = `${account.id}:`;

      const concurrentEnabled =
        concurrentTradesEnabled &&
        profile.maxConcurrentTrades !== null;

      await this.syncRiskAlertEpisode(tx, {
        profileId: profile.id,
        type: 'CONCURRENT_TRADES',
        fingerprintPrefix: `CONCURRENT_TRADES:${accountPrefix}`,
        breached:
          concurrentEnabled &&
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

      await this.syncRiskAlertEpisode(tx, {
        profileId: profile.id,
        type: 'MISSING_STOP_LOSS',
        fingerprintPrefix: `MISSING_STOP_LOSS:${accountPrefix}`,
        breached:
          missingStopLossRequired && missingStopLossCount > 0,
        observedValue: missingStopLossCount,
        thresholdValue: 0,
        message: `Account ${account.name} has ${missingStopLossCount} open trade(s) without a stop-loss.`,
        severity: 'CRITICAL',
      });

      const getLocalTradingDate = (date: Date): string => {
        const parts = new Intl.DateTimeFormat('en-US', {
          timeZone: profile.timezone,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).formatToParts(date);

        const values = Object.fromEntries(
          parts.map((part) => [part.type, part.value]),
        );

        return `${values.year}-${values.month}-${values.day}`;
      };

      const tradesByDate = new Map<
        string,
        typeof closedTrades
      >();

      for (const trade of closedTrades) {
        if (!trade.closedAt) {
          continue;
        }

        const tradingDate = getLocalTradingDate(trade.closedAt);
        const existing = tradesByDate.get(tradingDate) ?? [];
        existing.push(trade);
        tradesByDate.set(tradingDate, existing);
      }

      const dailyLossEvaluations: Array<{
        tradingDate: string;
        status: 'EVALUATED' | 'INCOMPLETE';
        realizedNetPnl?: number;
        lossAmount?: number;
        lossPercent?: number;
        currency?: string;
      }> = [];

      for (const baseline of baselines) {
        const dayTrades = tradesByDate.get(baseline.tradingDate) ?? [];

        const incomplete =
          baseline.currency !== account.currency ||
          dayTrades.some(
            (trade) =>
              trade.realizedPnl === null ||
              trade.currency !== baseline.currency,
          );

        if (incomplete) {
          // Resolve obsolete episodes when monitoring is disabled or
          // the corresponding threshold has been removed. Otherwise,
          // preserve existing episodes because the data is incomplete.
          if (
            !dailyLossEnabled ||
            profile.maxDailyLossPercent === null
          ) {
            await this.syncRiskAlertEpisode(tx, {
              profileId: profile.id,
              type: 'DAILY_LOSS_PERCENT',
              fingerprintPrefix:
                `DAILY_LOSS_PERCENT:${account.id}:${baseline.tradingDate}:`,
              breached: false,
              observedValue: 0,
              thresholdValue: null,
              message:
                `Daily-loss percentage monitoring is disabled or its threshold is not configured for ${baseline.tradingDate}.`,
              severity: 'CRITICAL',
            });
          }

          if (
            !dailyLossEnabled ||
            profile.maxDailyLossAmount === null
          ) {
            await this.syncRiskAlertEpisode(tx, {
              profileId: profile.id,
              type: 'DAILY_LOSS_AMOUNT',
              fingerprintPrefix:
                `DAILY_LOSS_AMOUNT:${account.id}:${baseline.tradingDate}:`,
              breached: false,
              observedValue: 0,
              thresholdValue: null,
              message:
                `Daily-loss amount monitoring is disabled or its threshold is not configured for ${baseline.tradingDate}.`,
              severity: 'CRITICAL',
              currency: baseline.currency,
            });
          }

          dailyLossEvaluations.push({
            tradingDate: baseline.tradingDate,
            status: 'INCOMPLETE',
            currency: baseline.currency,
          });
          continue;
        }

        let netPnl = new Prisma.Decimal(0);

        for (const trade of dayTrades) {
          netPnl = netPnl.plus(trade.realizedPnl!);
        }

        const lossAmount = netPnl.isNegative()
          ? netPnl.negated()
          : new Prisma.Decimal(0);

        const lossPercent = lossAmount
          .div(baseline.balance)
          .mul(100);

        const percentThreshold =
          profile.maxDailyLossPercent === null
            ? null
            : new Prisma.Decimal(
                profile.maxDailyLossPercent.toString(),
              );

        const amountThreshold =
          profile.maxDailyLossAmount === null
            ? null
            : new Prisma.Decimal(
                profile.maxDailyLossAmount.toString(),
              );

        const percentBreached =
          dailyLossEnabled &&
          percentThreshold !== null &&
          lossPercent.greaterThanOrEqualTo(percentThreshold);

        await this.syncRiskAlertEpisode(tx, {
          profileId: profile.id,
          type: 'DAILY_LOSS_PERCENT',
          fingerprintPrefix:
            `DAILY_LOSS_PERCENT:${account.id}:${baseline.tradingDate}:`,
          breached: percentBreached,
          observedValue: lossPercent.toNumber(),
          thresholdValue: percentThreshold?.toNumber() ?? null,
          message:
            `Account ${account.name} recorded a net daily loss of ${lossPercent.toFixed(4)}% on ${baseline.tradingDate}; the configured limit is ${percentThreshold?.toString() ?? 'not configured'}%.`,
          severity: 'CRITICAL',
        });

        const amountCurrencyMatches =
          account.currency === profile.currency &&
          baseline.currency === profile.currency;

        if (
          !amountCurrencyMatches &&
          dailyLossEnabled &&
          amountThreshold !== null
        ) {
          // Currency mismatch makes the amount comparison incomplete.
          // Preserve any existing active or acknowledged alert.
        } else {
          const amountBreached =
            dailyLossEnabled &&
            amountCurrencyMatches &&
            amountThreshold !== null &&
            lossAmount.greaterThanOrEqualTo(amountThreshold);

          await this.syncRiskAlertEpisode(tx, {
            profileId: profile.id,
            type: 'DAILY_LOSS_AMOUNT',
            fingerprintPrefix:
              `DAILY_LOSS_AMOUNT:${account.id}:${baseline.tradingDate}:`,
            breached: amountBreached,
            observedValue: lossAmount.toNumber(),
            thresholdValue: amountCurrencyMatches
              ? amountThreshold?.toNumber() ?? null
              : null,
            message: amountCurrencyMatches
              ? `Account ${account.name} recorded a net daily loss of ${baseline.currency} ${lossAmount.toFixed(2)} on ${baseline.tradingDate}; the configured limit is ${amountThreshold?.toString() ?? 'not configured'} ${profile.currency}.`
              : `Daily loss amount for account ${account.name} on ${baseline.tradingDate} was not compared because the account currency does not match the profile currency.`,
            severity: 'CRITICAL',
            currency: baseline.currency,
          });
        }

        dailyLossEvaluations.push({
          tradingDate: baseline.tradingDate,
          status: 'EVALUATED',
          realizedNetPnl: netPnl.toNumber(),
          lossAmount: lossAmount.toNumber(),
          lossPercent: lossPercent.toNumber(),
          currency: baseline.currency,
        });
      }

      const drawdownEnabled =
        preferences?.drawdownEnabled ?? true;

      const drawdownThreshold =
        profile.maxDrawdownPercent === null
          ? null
          : new Prisma.Decimal(
              profile.maxDrawdownPercent.toString(),
            );

      let drawdownEvaluation: {
        status: 'EVALUATED' | 'NOT_EVALUATED' | 'INCOMPLETE';
        currentDrawdownPercent: number | null;
        maxHistoricalDrawdownPercent: number | null;
        currentEquity: number | null;
        peakEquity: number | null;
        thresholdPercent: number | null;
        currency: string;
        snapshotCount: number;
      };

      const snapshotsHaveMatchingCurrency = snapshots.every(
        (snapshot) => snapshot.currency === account.currency,
      );

      if (!snapshotsHaveMatchingCurrency) {
        // Do not clear a potentially genuine breach merely because
        // snapshot data is incomplete. Resolve only when monitoring
        // is disabled or its threshold has been removed.
        if (!drawdownEnabled || drawdownThreshold === null) {
          await this.syncRiskAlertEpisode(tx, {
            profileId: profile.id,
            type: 'DRAWDOWN',
            fingerprintPrefix: `DRAWDOWN:${accountPrefix}`,
            breached: false,
            observedValue: 0,
            thresholdValue: drawdownThreshold?.toNumber() ?? null,
            message:
              `Drawdown monitoring for account ${account.name} is disabled or its threshold is not configured.`,
            severity: 'CRITICAL',
            currency: account.currency,
          });
        }

        drawdownEvaluation = {
          status: 'INCOMPLETE',
          currentDrawdownPercent: null,
          maxHistoricalDrawdownPercent: null,
          currentEquity: null,
          peakEquity: null,
          thresholdPercent: drawdownThreshold?.toNumber() ?? null,
          currency: account.currency,
          snapshotCount: snapshots.length,
        };
      } else {
        let peakEquity: Prisma.Decimal | null =
          account.initialBalance !== null &&
          new Prisma.Decimal(account.initialBalance.toString()).greaterThan(0)
            ? new Prisma.Decimal(account.initialBalance.toString())
            : null;

        let currentDrawdown: Prisma.Decimal | null = null;
        let maximumDrawdown = new Prisma.Decimal(0);
        let currentEquity: Prisma.Decimal | null = null;

        for (const snapshot of snapshots) {
          const equity = new Prisma.Decimal(snapshot.equity.toString());
          currentEquity = equity;

          if (peakEquity === null) {
            if (equity.greaterThan(0)) {
              peakEquity = equity;
              currentDrawdown = new Prisma.Decimal(0);
            }

            continue;
          }

          if (equity.greaterThan(peakEquity)) {
            peakEquity = equity;
          }

          const drawdown = peakEquity
            .minus(equity)
            .div(peakEquity)
            .mul(100);

          currentDrawdown = drawdown;

          if (drawdown.greaterThan(maximumDrawdown)) {
            maximumDrawdown = drawdown;
          }
        }

        const drawdownEvaluated =
          snapshots.length > 0 &&
          currentEquity !== null &&
          currentDrawdown !== null &&
          peakEquity !== null;

        drawdownEvaluation = {
          status: drawdownEvaluated ? 'EVALUATED' : 'NOT_EVALUATED',
          currentDrawdownPercent:
            currentDrawdown?.toNumber() ?? null,
          maxHistoricalDrawdownPercent:
            drawdownEvaluated ? maximumDrawdown.toNumber() : null,
          currentEquity: currentEquity?.toNumber() ?? null,
          peakEquity: peakEquity?.toNumber() ?? null,
          thresholdPercent: drawdownThreshold?.toNumber() ?? null,
          currency: account.currency,
          snapshotCount: snapshots.length,
        };

        const drawdownBreached =
          drawdownEvaluated &&
          drawdownEnabled &&
          drawdownThreshold !== null &&
          currentDrawdown!.greaterThanOrEqualTo(drawdownThreshold);

        if (drawdownEvaluated || !drawdownEnabled || drawdownThreshold === null) {
          await this.syncRiskAlertEpisode(tx, {
            profileId: profile.id,
            type: 'DRAWDOWN',
            fingerprintPrefix: `DRAWDOWN:${accountPrefix}`,
            breached: drawdownBreached,
            observedValue: currentDrawdown?.toNumber() ?? 0,
            thresholdValue: drawdownThreshold?.toNumber() ?? null,
            message: drawdownEvaluated
              ? `Account ${account.name} has a current equity drawdown of ${currentDrawdown!.toFixed(4)}%; the configured limit is ${drawdownThreshold?.toString() ?? 'not configured'}%. Maximum historical drawdown is ${maximumDrawdown.toFixed(4)}%.`
              : `Drawdown monitoring for account ${account.name} is not currently evaluated because no usable equity history is available.`,
            severity: 'CRITICAL',
            currency: account.currency,
          });
        }
      }

      return {
        accountId: account.id,
        openTradeCount: openCount,
        missingStopLossCount,
        dailyLossEvaluations,
        drawdownEvaluation,
        evaluatedAt: new Date(),
      };
          },
          { isolationLevel: 'Serializable' },
        );
      } catch (error) {
        const isSerializationConflict =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2034';

        if (isSerializationConflict && attempt < 3) {
          continue;
        }

        throw error;
      }
    }

    throw new Error('Risk alert evaluation could not be completed.');

  }
}
