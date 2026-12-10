import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { BillingController } from './billing.controller';
import { BillingWebhookController } from './billing-webhook.controller';
import { BillingService } from './billing.service';
import { FlutterwaveProvider } from './providers/flutterwave.provider';
import { IntasendProvider } from './providers/intasend.provider';
import { MpesaProvider } from './providers/mpesa.provider';
@Module({imports:[JwtModule.register({})],controllers:[BillingController,BillingWebhookController],providers:[BillingService,FlutterwaveProvider,IntasendProvider,MpesaProvider,JwtAuthGuard],exports:[BillingService]}) export class BillingModule {}
