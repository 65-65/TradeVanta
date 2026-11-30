import { Module } from '@nestjs/common';
import { BillingController } from './billing.controller';
import { BillingWebhookController } from './billing-webhook.controller';
import { BillingService } from './billing.service';
import { FlutterwaveProvider } from './providers/flutterwave.provider';
import { IntasendProvider } from './providers/intasend.provider';
import { MpesaProvider } from './providers/mpesa.provider';
@Module({controllers:[BillingController,BillingWebhookController],providers:[BillingService,FlutterwaveProvider,IntasendProvider,MpesaProvider],exports:[BillingService]}) export class BillingModule {}
