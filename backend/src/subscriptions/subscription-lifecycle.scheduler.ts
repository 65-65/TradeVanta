import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';

/** Runs lifecycle transitions in-process. updateMany predicates are idempotent, so
 * overlapping replicas cannot extend access or transition the same row twice. */
@Injectable()
export class SubscriptionLifecycleScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SubscriptionLifecycleScheduler.name);
  private timer?: NodeJS.Timeout;
  private running = false;
  private readonly configuredIntervalMs = Number(process.env.SUBSCRIPTION_SWEEP_INTERVAL_MS ?? 300_000);
  private readonly intervalMs = Number.isFinite(this.configuredIntervalMs) ? Math.max(60_000, this.configuredIntervalMs) : 300_000;
  constructor(private readonly prisma: PrismaService) {}
  onModuleInit() {
    if (process.env.SUBSCRIPTION_SWEEP_ENABLED === 'false') return;
    void this.sweep();
    this.timer = setInterval(() => void this.sweep(), this.intervalMs);
    this.timer.unref?.();
    this.logger.log(`Subscription lifecycle sweep enabled (${this.intervalMs}ms interval)`);
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }
  async sweep() {
    if (this.running) return;
    this.running = true;
    try {
      const now = new Date();
      const graceCutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const [trialExpired, activeExpired, scheduledCancelled, pastDueExpired] = await this.prisma.$transaction([
        this.prisma.subscription.updateMany({ where: { status: 'TRIALING', trialEndsAt: { not: null, lte: now } }, data: { status: 'EXPIRED' } }),
        this.prisma.subscription.updateMany({ where: { status: 'ACTIVE', currentPeriodEnd: { not: null, lte: now } }, data: { status: 'EXPIRED' } }),
        this.prisma.subscription.updateMany({ where: { status: 'CANCELLED', cancelAtPeriodEnd: true, currentPeriodEnd: { not: null, lte: now } }, data: { status: 'EXPIRED' } }),
        this.prisma.subscription.updateMany({ where: { status: 'PAST_DUE', currentPeriodEnd: { not: null, lte: graceCutoff } }, data: { status: 'EXPIRED' } }),
      ]);
      const counts = { trialExpired: trialExpired.count, activeExpired: activeExpired.count, scheduledCancelled: scheduledCancelled.count, pastDueExpired: pastDueExpired.count };
      if (Object.values(counts).some(Boolean)) {
        await this.prisma.auditLog.create({ data: { action: 'AUTOMATED_SUBSCRIPTION_LIFECYCLE_SWEEP', resource: 'SUBSCRIPTION', metadata: { ...counts, gracePeriodDays: 7, processedAt: now.toISOString() } } });
        this.logger.log(`Lifecycle sweep: ${JSON.stringify(counts)}`);
      }
      return { ...counts, gracePeriodDays: 7, processedAt: now };
    } catch (error) {
      this.logger.error('Subscription lifecycle sweep failed', error instanceof Error ? error.stack : String(error));
      return null;
    } finally { this.running = false; }
  }
}
