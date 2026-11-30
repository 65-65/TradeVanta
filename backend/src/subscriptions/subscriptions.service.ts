import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class SubscriptionsService {
  constructor(private prisma: PrismaService) {}

  async getCurrent(userId: string) {
    const now = new Date();
    return this.prisma.subscription.findFirst({
      where: { userId, OR: [
        { status: 'ACTIVE', OR: [{ currentPeriodEnd: null }, { currentPeriodEnd: { gt: now } }] },
        { status: 'PAST_DUE', currentPeriodEnd: { gt: new Date(now.getTime() - 7 * 86400000) } },
        { status: 'TRIALING', trialEndsAt: { gt: now } },
        { status: 'CANCELLED', cancelAtPeriodEnd: true, currentPeriodEnd: { gt: now } },
      ] }, orderBy: { createdAt: 'desc' }, include: { plan: true },
    });
  }

  async getEntitlements(userId: string) {
    const now = new Date();
    const subscription = await this.prisma.subscription.findFirst({
      where: { userId, OR: [
        { status: 'ACTIVE', OR: [{ currentPeriodEnd: null }, { currentPeriodEnd: { gt: now } }] },
        { status: 'PAST_DUE', currentPeriodEnd: { gt: new Date(now.getTime() - 7 * 86400000) } },
        { status: 'TRIALING', trialEndsAt: { gt: now } },
        { status: 'CANCELLED', cancelAtPeriodEnd: true, currentPeriodEnd: { gt: now } },
      ] }, orderBy: { createdAt: 'desc' }, include: { plan: { include: { entitlements: { include: { entitlement: true } } } } },
    });
    if (!subscription) {
      // Expired/no subscription accounts receive only the centrally configured FREE plan.
      // If the FREE plan has not been seeded, fail closed rather than inheriting expired paid access.
      const freePlan = await this.prisma.plan.findUnique({ where: { code: 'FREE' }, include: { entitlements: { include: { entitlement: true } } } });
      return { plan: freePlan ? { code: freePlan.code, name: freePlan.name } : null, entitlements: (freePlan?.entitlements ?? []).filter(e => e.enabled).map(e => ({ key: e.entitlement.key, name: e.entitlement.name, limit: e.limitValue })) };
    }
    return { plan: { code: subscription.plan.code, name: subscription.plan.name }, entitlements: subscription.plan.entitlements.filter(e => e.enabled).map(e => ({ key: e.entitlement.key, name: e.entitlement.name, limit: e.limitValue })) };
  }

  async getLifecycle(userId: string) {
    const now = new Date();
    const subscription = await this.prisma.subscription.findFirst({
      where: { userId }, orderBy: { createdAt: 'desc' }, include: { plan: true },
    });
    const access = await this.getEntitlements(userId);
    if (!subscription) return { notice: null, subscription: null, access, checkedAt: now, accessMode: 'FREE_ACCESS' };
    const end = subscription.status === 'TRIALING' ? subscription.trialEndsAt : subscription.currentPeriodEnd;
    let notice: null | { type: string; title: string; message: string; actionLabel: string; accessMode: string; endsAt: Date | null; graceEndsAt?: Date } = null;
    if (subscription.status === 'TRIALING' && subscription.trialEndsAt && subscription.trialEndsAt <= now) {
      notice = { type: 'TRIAL_EXPIRED', title: 'Your free trial has ended', message: 'Your TradeVanta free trial has ended. You can continue using the platform with features available on free access, or choose a subscription to unlock more tools.', actionLabel: 'View subscription plans', accessMode: 'FREE_ACCESS', endsAt: subscription.trialEndsAt };
    } else if (subscription.status === 'PAST_DUE') {
      const graceEndsAt = subscription.currentPeriodEnd ? new Date(subscription.currentPeriodEnd.getTime() + 7 * 86400000) : now;
      notice = { type: 'PAYMENT_ACTION_REQUIRED', title: 'Action required: subscription payment pending', message: 'We could not confirm your latest subscription payment. Update your payment method or retry payment to keep your paid features. You can dismiss this reminder and continue with features available on free access when the grace period ends.', actionLabel: 'Review payment', accessMode: graceEndsAt > now ? 'GRACE_PERIOD' : 'FREE_ACCESS', endsAt: subscription.currentPeriodEnd, graceEndsAt };
    } else if (subscription.status === 'EXPIRED' || (subscription.status === 'ACTIVE' && subscription.currentPeriodEnd && subscription.currentPeriodEnd <= now) || (subscription.status === 'CANCELLED' && (!subscription.cancelAtPeriodEnd || !subscription.currentPeriodEnd || subscription.currentPeriodEnd <= now))) {
      const trial = subscription.plan.code === 'TRIAL' || !!subscription.trialEndsAt;
      notice = { type: trial ? 'TRIAL_EXPIRED' : 'SUBSCRIPTION_EXPIRED', title: trial ? 'Your free trial has ended' : 'Your subscription has ended', message: trial ? 'Your free trial has ended. You can continue using TradeVanta with features available on free access, or choose a paid plan whenever you are ready.' : 'Your subscription period has ended and has not been renewed. You can continue using TradeVanta with features available on free access, or subscribe again to restore paid features.', actionLabel: 'View subscription plans', accessMode: 'FREE_ACCESS', endsAt: end };
    }
    return { notice, subscription: { id: subscription.id, status: subscription.status, plan: { code: subscription.plan.code, name: subscription.plan.name }, currentPeriodEnd: subscription.currentPeriodEnd, trialEndsAt: subscription.trialEndsAt, cancelAtPeriodEnd: subscription.cancelAtPeriodEnd }, access, accessMode: access.plan?.code === 'FREE' ? 'FREE_ACCESS' : notice?.accessMode ?? 'PAID_ACCESS', checkedAt: now };
  }

  async hasEntitlement(userId: string, key: string) {
    const access = await this.getEntitlements(userId);
    return access.entitlements.some((item: any) => item.key === key);
  }
}
