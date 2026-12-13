import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../common/current-user.decorator';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PermissionsGuard, RequirePermissions } from '../common/permissions.guard';
import { PrismaService } from '../common/prisma.service';
import { CreateTradingSessionDto } from './dto/create-trading-session.dto';
import { UpdateTradingSessionDto } from './dto/update-trading-session.dto';

@Controller('admin/risk/sessions')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions('admin.risk.manage')
export class RiskAdminController {
  constructor(private readonly prisma: PrismaService) {}

  private validateTimezone(timezone: string) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: timezone });
    } catch {
      throw new BadRequestException('A valid IANA timezone is required');
    }
  }

  @Get()
  async listSessions() {
    return this.prisma.tradingSession.findMany({
      orderBy: { sessionKey: 'asc' },
    });
  }

  @Post()
  async createSession(
    @Body() dto: CreateTradingSessionDto,
    @CurrentUser() actor: any,
  ) {
    if (dto.openMinute === dto.closeMinute) {
      throw new BadRequestException(
        'Opening and closing times must be different',
      );
    }

    if (!dto.name.trim()) {
      throw new BadRequestException('Session name cannot be blank');
    }

    if (!dto.timezone.trim()) {
      throw new BadRequestException('Session timezone cannot be blank');
    }

    this.validateTimezone(dto.timezone);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const session = await tx.tradingSession.create({
          data: {
            ...dto,
            weekdays: dto.weekdays ?? [1, 2, 3, 4, 5],
            isActive: dto.isActive ?? true,
          },
        });

        await tx.auditLog.create({
          data: {
            actorUserId: actor.sub,
            action: 'RISK_TRADING_SESSION_CREATED',
            resource: 'TRADING_SESSION',
            resourceId: session.id,
            metadata: {
              sessionKey: session.sessionKey,
              timezone: session.timezone,
            },
          },
        });

        return session;
      });
    } catch (error: any) {
      if (error?.code === 'P2002') {
        throw new ConflictException('A session with this key already exists');
      }
      throw error;
    }
  }

  @Patch(':id')
  async updateSession(
    @Param('id') id: string,
    @Body() dto: UpdateTradingSessionDto,
    @CurrentUser() actor: any,
  ) {
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('At least one field must be provided');
    }

    if (dto.name !== undefined && !dto.name.trim()) {
      throw new BadRequestException('Session name cannot be blank');
    }

    if (dto.timezone !== undefined && !dto.timezone.trim()) {
      throw new BadRequestException('Session timezone cannot be blank');
    }

    const existing = await this.prisma.tradingSession.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException('Trading session not found');
    }

    const nextOpenMinute = dto.openMinute ?? existing.openMinute;
    const nextCloseMinute = dto.closeMinute ?? existing.closeMinute;

    if (nextOpenMinute === nextCloseMinute) {
      throw new BadRequestException(
        'Opening and closing times must be different',
      );
    }

    if (dto.timezone !== undefined) {
      this.validateTimezone(dto.timezone);
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const session = await tx.tradingSession.update({
          where: { id },
          data: dto,
        });

        await tx.auditLog.create({
          data: {
            actorUserId: actor.sub,
            action: 'RISK_TRADING_SESSION_UPDATED',
            resource: 'TRADING_SESSION',
            resourceId: id,
            metadata: { changes: { ...dto } },
          },
        });

        return session;
      });
    } catch (error: any) {
      if (error?.code === 'P2002') {
        throw new ConflictException('A session with this key already exists');
      }
      throw error;
    }
  }
}
