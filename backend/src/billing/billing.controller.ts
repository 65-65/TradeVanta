import { BadRequestException, Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { PaymentProvider } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { CurrentUser } from '../common/current-user.decorator';
import { BillingService } from './billing.service';
@Controller('billing') @UseGuards(JwtAuthGuard)
export class BillingController {
  constructor(private prisma:PrismaService,private billing:BillingService){}
  @Get('plans') plans(){return this.prisma.plan.findMany({where:{isActive:true},select:{code:true,name:true,description:true,priceMinor:true,currency:true,interval:true,trialDays:true,entitlements:{where:{enabled:true},include:{entitlement:true}}}});}
  @Post('quote') quote(@Body() b:any){return this.billing.quote(String(b.planCode??''),String(b.currency??'USD'));}
  @Post('checkout') checkout(@CurrentUser() u:any,@Body() b:any){if(!['FLUTTERWAVE','INTASEND','MPESA'].includes(b.provider))throw new BadRequestException('Select Flutterwave, IntaSend or M-Pesa');return this.billing.createCheckout(u.sub,{planCode:String(b.planCode??''),provider:b.provider as PaymentProvider,currency:b.currency,phone:b.phone});}
  @Get('payments') payments(@CurrentUser() u:any){return this.prisma.payment.findMany({where:{userId:u.sub},orderBy:{createdAt:'desc'},include:{ledgerEntries:true,refunds:true,plan:{select:{code:true,name:true}}}});}
  @Get('payments/:id') payment(@CurrentUser() u:any,@Param('id') id:string){return this.billing.paymentStatus(u.sub,id);}
  @Post('payments/:id/verify') verifyPayment(@CurrentUser() u:any,@Param('id') id:string){return this.billing.refreshPaymentStatus(u.sub,id);}
  @Get('receipts/:id') async receipt(@CurrentUser() u:any,@Param('id') id:string){const p=await this.prisma.payment.findFirst({where:{id,userId:u.sub,status:'LEDGER_POSTED'},include:{plan:true,user:true}});if(!p)throw new BadRequestException('Receipt is not available until payment is verified and posted');if(!p.plan)throw new BadRequestException('Receipt plan is unavailable');return {receiptNumber:p.receiptNumber,issuedAt:p.postedAt,subscriber:{name:[p.user.firstName,p.user.lastName].filter(Boolean).join(' '),email:p.user.email},plan:p.plan.name,amountMinor:p.amountMinor,currency:p.currency,reference:p.merchantReference,provider:p.provider,providerTransactionId:p.providerTransactionId};}
  @Get('refunds') refunds(@CurrentUser() u:any){return this.prisma.refundRequest.findMany({where:{requesterId:u.sub},orderBy:{submittedAt:'desc'},include:{payment:true}});}
  @Post('refunds') async request(@CurrentUser() u:any,@Body() b:any){if(!b.paymentId||!['FULL','PARTIAL'].includes(b.type)||!b.reason||typeof b.reason!=='string')throw new BadRequestException('Payment, refund type and reason are required');const payment=await this.prisma.payment.findFirst({where:{id:b.paymentId,userId:u.sub},include:{refunds:true}});if(!payment||!['LEDGER_POSTED','REFUNDED'].includes(payment.status))throw new BadRequestException('Payment is not eligible for a refund request');const refunded=payment.refunds.filter(r=>!['REJECTED','FAILED','CANCELLED'].includes(r.status)).reduce((a,r)=>a+r.amountMinor,0);const amount=b.type==='FULL'?payment.amountMinor:(b.amountMinor??0);if(!Number.isInteger(amount)||amount<=0||refunded+amount>payment.amountMinor)throw new BadRequestException('Refund amount exceeds remaining refundable balance');return this.prisma.refundRequest.create({data:{paymentId:payment.id,subscriptionId:payment.subscriptionId,requesterId:u.sub,type:b.type,amountMinor:amount,currency:payment.currency,reason:b.reason,explanation:b.explanation,reference:`TVR-${Date.now()}-${Math.random().toString(36).slice(2,8).toUpperCase()}`}});}
}
