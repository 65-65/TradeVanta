import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import * as Joi from 'joi';
import { PrismaModule } from './common/prisma.module';
import { AuthModule } from './auth/auth.module';
import { AdminModule } from './admin/admin.module';
import { SubscriptionsModule } from './subscriptions/subscriptions.module';
import { ContentModule } from './content/content.module';
import { BillingModule } from './billing/billing.module';
import { HealthController } from './health/health.controller';
import { MailModule } from './mail/mail.module';
import { AutomationModule } from './automation/automation.module';
import { IntelligenceModule } from './intelligence/intelligence.module';
import { BrokersModule } from './brokers/brokers.module';
import { LegalModule } from './legal/legal.module';
import { RiskModule } from './risk/risk.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validationSchema: Joi.object({
      NODE_ENV: Joi.string().valid('development','test','production').default('development'),
      PORT: Joi.number().default(4000), DATABASE_URL: Joi.string().required(),
      JWT_ACCESS_SECRET: Joi.string().min(32).required(), JWT_ACCESS_TTL: Joi.string().default('15m'),
      MFA_ENCRYPTION_KEY: Joi.string().pattern(/^[a-fA-F0-9]{64}$/).required(),
      RESEND_API_KEY: Joi.string().optional(),
      MAILBOX_PROVIDER: Joi.string().valid('DEMO', 'ZOHO').default('DEMO'),
      ZOHO_MAIL_ORG_ID: Joi.string().optional(),
      ZOHO_MAIL_DOMAIN: Joi.string().optional(),
      ZOHO_CLIENT_ID: Joi.string().optional(),
      ZOHO_CLIENT_SECRET: Joi.string().optional(),
      ZOHO_REFRESH_TOKEN: Joi.string().optional(),
      ZOHO_MAIL_API_BASE_URL: Joi.string().uri().optional(),
      ZOHO_ACCOUNTS_BASE_URL: Joi.string().uri().optional(), PUBLIC_APP_URL: Joi.string().uri().optional(), PUBLIC_API_URL: Joi.string().uri().optional(), MAIL_UNSUBSCRIBE_SECRET: Joi.string().min(32).optional(), BROKER_CREDENTIALS_KEY: Joi.string().pattern(/^[a-fA-F0-9]{64}$/).optional(), AUTOMATION_POLL_MS: Joi.number().integer().min(5000).default(15000),
      REFRESH_TOKEN_TTL_DAYS: Joi.number().integer().min(1).max(90).default(30),
    }) }),
    PrismaModule, AuthModule, AdminModule, SubscriptionsModule, ContentModule, BillingModule, MailModule, AutomationModule, IntelligenceModule, BrokersModule, LegalModule, RiskModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
