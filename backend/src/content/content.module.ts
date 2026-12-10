import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ContentController } from './content.controller';
import { PublicPagesController } from './public-pages.controller';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { LegalModule } from '../legal/legal.module';
@Module({ imports: [JwtModule.register({}), SubscriptionsModule, LegalModule], controllers: [ContentController, PublicPagesController], providers: [JwtAuthGuard] })
export class ContentModule {}
