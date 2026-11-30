import { Controller, Headers, Post, Body, Query, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentProvider } from '@prisma/client';
import { BillingService } from './billing.service';
@Controller('billing/webhooks')
export class BillingWebhookController {
  constructor(private billing:BillingService,private config:ConfigService){}
  @Post('flutterwave') flutterwave(@Headers('verif-hash') signature:string,@Body() body:any){const expected=this.config.get<string>('FLW_WEBHOOK_SECRET');if(!expected||!signature||signature!==expected)throw new UnauthorizedException('Invalid Flutterwave webhook signature');return this.billing.handleWebhook(PaymentProvider.FLUTTERWAVE,body,true);}
  @Post('intasend') intasend(@Body() body:any){const expected=this.config.get<string>('INTASEND_WEBHOOK_CHALLENGE');if(!expected||!body?.challenge||body.challenge!==expected)throw new UnauthorizedException('Invalid IntaSend webhook challenge');return this.billing.handleWebhook(PaymentProvider.INTASEND,body,true);}
  @Post('mpesa') mpesa(@Body() body:any,@Query('token') token:string){const expected=this.config.get<string>('MPESA_CALLBACK_TOKEN');if(!expected||!token||token!==expected)throw new UnauthorizedException('Invalid M-Pesa callback token');return this.billing.handleWebhook(PaymentProvider.MPESA,body,true);}
}
