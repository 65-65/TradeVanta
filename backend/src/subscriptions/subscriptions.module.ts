import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { SubscriptionsController } from './subscriptions.controller';
import { SubscriptionsService } from './subscriptions.service';
import { SubscriptionLifecycleScheduler } from './subscription-lifecycle.scheduler';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
@Module({ imports: [JwtModule.register({})], controllers: [SubscriptionsController], providers: [SubscriptionsService, SubscriptionLifecycleScheduler, JwtAuthGuard], exports: [SubscriptionsService] })
export class SubscriptionsModule {}
