import { Controller, Get, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/current-user.decorator';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { SubscriptionsService } from './subscriptions.service';
@Controller('subscriptions')
@UseGuards(JwtAuthGuard)
export class SubscriptionsController {
  constructor(private service: SubscriptionsService) {}
  @Get('me') mine(@CurrentUser() user: any) { return this.service.getCurrent(user.sub); }
  @Get('entitlements') entitlements(@CurrentUser() user: any) { return this.service.getEntitlements(user.sub); }
  @Get('lifecycle') lifecycle(@CurrentUser() user: any) { return this.service.getLifecycle(user.sub); }
}
