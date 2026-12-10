import { Controller, Get, Post, Body, UseGuards, ForbiddenException } from '@nestjs/common';
import { IsArray, IsOptional, IsString, MaxLength } from 'class-validator';
import { PrismaService } from '../common/prisma.service';
import { CurrentUser } from '../common/current-user.decorator';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { LegalAcceptanceGuard } from '../legal/legal.guards';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';

class CreateNotebookDto { @IsString() @MaxLength(160) title!: string; @IsString() body!: string; @IsOptional() @IsArray() tags?: string[]; }
class CreateJournalDto { @IsString() @MaxLength(160) title!: string; @IsString() body!: string; @IsOptional() @IsString() instrument?: string; @IsOptional() @IsString() direction?: string; }
@Controller('workspace')
@UseGuards(JwtAuthGuard, LegalAcceptanceGuard)
export class ContentController {
  constructor(private prisma: PrismaService, private entitlements: SubscriptionsService) {}
  @Get('academy/courses') async courses(@CurrentUser() user: any) {
    const access = await this.entitlements.getEntitlements(user.sub);
    const allowed = new Set(access.entitlements.map((e: any) => e.key));
    const levels = (['STARTER','ADVANCED','EXPERT'] as const).filter(level => allowed.has(`academy_${level.toLowerCase()}`));
    return this.prisma.course.findMany({ where: { status: 'PUBLISHED', level: { in: levels } }, orderBy: { sortOrder: 'asc' }, include: { lessons: { where: { status: 'PUBLISHED' }, orderBy: { sortOrder: 'asc' } } } });
  }
  @Get('notebook') async notebook(@CurrentUser() user: any) { if (!(await this.entitlements.hasEntitlement(user.sub, 'notebook'))) throw new ForbiddenException('Your plan does not include Notebook access'); return this.prisma.notebookEntry.findMany({ where: { userId: user.sub }, orderBy: { updatedAt: 'desc' } }); }
  @Post('notebook') async createNotebook(@CurrentUser() user: any, @Body() dto: CreateNotebookDto) {
    if (!(await this.entitlements.hasEntitlement(user.sub, 'notebook'))) throw new ForbiddenException('Your plan does not include Notebook access');
    return this.prisma.notebookEntry.create({ data: { userId: user.sub, title: dto.title, body: dto.body, tags: dto.tags ?? [] } });
  }
  @Get('journal') async journal(@CurrentUser() user: any) { if (!(await this.entitlements.hasEntitlement(user.sub, 'journal'))) throw new ForbiddenException('Your plan does not include Journal access'); return this.prisma.journalEntry.findMany({ where: { userId: user.sub }, orderBy: { tradeDate: 'desc' } }); }
  @Post('journal') async createJournal(@CurrentUser() user: any, @Body() dto: CreateJournalDto) {
    if (!(await this.entitlements.hasEntitlement(user.sub, 'journal'))) throw new ForbiddenException('Your plan does not include Journal access');
    return this.prisma.journalEntry.create({ data: { userId: user.sub, title: dto.title, body: dto.body, instrument: dto.instrument, direction: dto.direction } });
  }
}
