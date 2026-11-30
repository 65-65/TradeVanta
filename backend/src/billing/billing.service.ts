import { BadRequestException, Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomUUID } from 'crypto';
import { Prisma, PaymentProvider } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { FlutterwaveProvider } from './providers/flutterwave.provider';
import { IntasendProvider } from './providers/intasend.provider';
import { MpesaProvider } from './providers/mpesa.provider';
@Injectable()
export class BillingService {
  constructor(private prisma:PrismaService,private config:ConfigService,private flw:FlutterwaveProvider,private inta:IntasendProvider,private mpesa:MpesaProvider){}
  private adapter(p:PaymentProvider){if(p==='FLUTTERWAVE')return this.flw;if(p==='INTASEND')return this.inta;if(p==='MPESA')return this.mpesa;throw new BadRequestException('Unsupported payment provider');}
  async quote(planCode:string,currency='USD'){
    const plan=await this.prisma.plan.findUnique({where:{code:planCode}}); if(!plan||!plan.isActive)throw new NotFoundException('Plan not found or inactive');
    if(!plan.priceMinor||plan.priceMinor<=0)throw new BadRequestException('This plan is not currently available for paid checkout');
    const display=currency.toUpperCase(); if(!['USD','KES','EUR','GBP'].includes(display))throw new BadRequestException('Unsupported display currency');
    const settings=await this.prisma.platformSetting.findUnique({where:{key:'display_currency'}});
    const settingValue=(settings?.value??{}) as any; const rates=(settingValue?.rates??{}) as Record<string,number>; const rate=display==='USD'?1:Number(rates[display]);
    if(!Number.isFinite(rate)||rate<=0)throw new BadRequestException(`A valid admin-configured ${display}/USD FX rate is required`);
    const displayMinor=Math.round(plan.priceMinor*rate);
    return {plan,canonical:{amountMinor:plan.priceMinor,currency:'USD'},charge:{amountMinor:displayMinor,currency:display},fxRateToUsd:1/rate};
  }
  async createCheckout(userId:string,b:{planCode:string;provider:PaymentProvider;currency?:string;phone?:string}){
    const user=await this.prisma.user.findUnique({where:{id:userId}}); if(!user)throw new NotFoundException('Subscriber not found');
    const q=await this.quote(b.planCode,b.currency??'USD');
    // Link same-plan checkouts to the existing subscription so a failed renewal can
    // enter grace without penalizing a trial or a separate plan-upgrade checkout.
    const renewal=await this.prisma.subscription.findFirst({where:{userId,status:{in:['ACTIVE','PAST_DUE']},planId:q.plan.id},orderBy:{createdAt:'desc'}});
    const ref=`TV-${Date.now()}-${randomUUID().replace(/-/g,'').slice(0,10).toUpperCase()}`;
    const idempotencyKey=createHash('sha256').update(`${userId}:${b.planCode}:${ref}`).digest('hex');
    const payment=await this.prisma.payment.create({data:{userId,provider:b.provider,status:'CREATED',...(renewal?{subscriptionId:renewal.id}:{}),amountMinor:q.charge.amountMinor,currency:q.charge.currency,planId:q.plan.id,merchantReference:ref,displayAmountMinor:q.charge.amountMinor,displayCurrency:q.charge.currency,fxRateToUsd:q.fxRateToUsd,idempotencyKey,providerReference:ref,expiresAt:new Date(Date.now()+30*60*1000)}});
    try{
      const web=this.config.get<string>('APP_WEB_URL','http://localhost:3000').split(',')[0];
      const checkout=await this.adapter(b.provider).createCheckout({reference:ref,amountMinor:q.charge.amountMinor,currency:q.charge.currency,email:user.email,firstName:user.firstName??undefined,lastName:user.lastName??undefined,phone:b.phone??user.phone??undefined,callbackUrl:`${this.config.get('API_PUBLIC_URL','http://localhost:4000/api/v1')}/billing/webhooks/${b.provider.toLowerCase()}${b.provider==='MPESA'?`?token=${encodeURIComponent(this.config.get<string>('MPESA_CALLBACK_TOKEN',''))}`:''}`,redirectUrl:`${web}/billing/return?reference=${encodeURIComponent(ref)}`});
      const updated=await this.prisma.payment.update({where:{id:payment.id},data:{status:'PENDING_PROVIDER',providerReference:checkout.providerReference,checkoutUrl:checkout.checkoutUrl}});
      // Preserve the TradeVanta reference in the idempotency key; provider IDs are stored separately where available.
      return {paymentId:updated.id,reference:ref,provider:b.provider,status:updated.status,checkoutUrl:updated.checkoutUrl,amount:q.charge,currency:q.charge.currency,expiresAt:updated.expiresAt};
    }catch(e:any){await this.prisma.payment.update({where:{id:payment.id},data:{status:'FAILED',failureReason:String(e?.message??'Provider checkout failed').slice(0,500)}});throw e;}
  }
  async paymentStatus(userId:string,id:string){const p=await this.prisma.payment.findFirst({where:{id,userId},include:{ledgerEntries:true,refunds:true}});if(!p)throw new NotFoundException('Payment not found');return p;}
  async refreshPaymentStatus(userId:string,id:string){
    const payment=await this.prisma.payment.findFirst({where:{id,userId}});
    if(!payment)throw new NotFoundException('Payment not found');
    if(!['PENDING_PROVIDER','PROVIDER_VERIFIED'].includes(payment.status))return this.paymentStatus(userId,id);
    if(!payment.providerReference)throw new ConflictException('Provider reference is not available for verification');
    const verification=await this.adapter(payment.provider).verify(payment.merchantReference,payment.providerReference);
    if(payment.provider==='MPESA'&&verification.successful)verification.amountMinor=payment.amountMinor;
    await this.processVerifiedPayment(payment.id,verification,payment.merchantReference);
    return this.paymentStatus(userId,id);
  }
  async processVerifiedPayment(paymentId:string,verified:{successful:boolean;pending?:boolean;reversed?:boolean;amountMinor:number;currency:string;providerTransactionId:string;reference?:string;reason?:string},expectedRef:string){
    const payment=await this.prisma.payment.findUnique({where:{id:paymentId},include:{subscription:true}});if(!payment)throw new NotFoundException('Payment not found');
    if(verified.reversed){
      await this.prisma.payment.update({where:{id:paymentId},data:{status:'REVERSED',failureReason:verified.reason??'Provider reversal'}});
      // A reversal on an existing paid account moves its current paid subscription into grace.
      if(payment.subscriptionId)await this.prisma.subscription.updateMany({where:{id:payment.subscriptionId,userId:payment.userId,status:{in:['ACTIVE','PAST_DUE']}},data:{status:'PAST_DUE'}});
      return;
    }
    if(!verified.successful){
      if(!verified.pending){
        await this.prisma.payment.update({where:{id:paymentId},data:{status:'FAILED',failureReason:verified.reason??'Provider verification failed'}});
        // Failed renewals are grace-eligible; an initial failed checkout must not create paid access.
        if(payment.subscriptionId)await this.prisma.subscription.updateMany({where:{id:payment.subscriptionId,userId:payment.userId,status:'ACTIVE'},data:{status:'PAST_DUE'}});
      }
      return;
    }
    if(payment.expiresAt && payment.expiresAt < new Date()){await this.prisma.payment.update({where:{id:paymentId},data:{status:'EXPIRED',failureReason:'Provider confirmed payment after the checkout expiry window; finance reconciliation required'}});return;}
    if(verified.currency!==payment.currency || verified.amountMinor!==payment.amountMinor || (verified.reference && verified.reference!==expectedRef))throw new ConflictException('Provider verification amount, currency or reference does not match the payment request');
    await this.prisma.$transaction(async tx=>{
      const current=await tx.payment.findUnique({where:{id:paymentId}});if(!current)throw new NotFoundException('Payment not found');
      if(['LEDGER_POSTED','REFUNDED'].includes(current.status))return;
      const duplicate=await tx.payment.findFirst({where:{provider:current.provider,providerTransactionId:verified.providerTransactionId,id:{not:paymentId}}});if(duplicate)throw new ConflictException('Provider transaction has already been recorded');
      await tx.payment.update({where:{id:paymentId},data:{status:'LEDGER_POSTED',providerTransactionId:verified.providerTransactionId,verifiedAt:new Date(),postedAt:new Date(),receiptNumber:`TVR-${current.id.toUpperCase()}`}});
      await tx.ledgerEntry.create({data:{paymentId,entryType:'PAYMENT_CAPTURE',amountMinor:current.amountMinor,currency:current.currency,reference:`PAY-${current.id}`}});
      const now=new Date(),periodEnd=new Date(now);
      if(!current.planId)throw new ConflictException('Payment has no linked plan and cannot activate access');
      const plan=await tx.plan.findUnique({where:{id:current.planId}});
      if(!plan)throw new NotFoundException('Purchased plan no longer exists');
      const active=await tx.subscription.findFirst({where:{userId:current.userId,status:{in:['ACTIVE','TRIALING','PAST_DUE']}}});
      if(active)await tx.subscription.update({where:{id:active.id},data:{status:'CANCELLED',cancelledAt:now}});
      if(plan.interval==='YEARLY')periodEnd.setFullYear(periodEnd.getFullYear()+1); else periodEnd.setMonth(periodEnd.getMonth()+1);
      const subscription=await tx.subscription.create({data:{userId:current.userId,planId:plan.id,status:'ACTIVE',startsAt:now,currentPeriodStart:now,currentPeriodEnd:periodEnd}});
      await tx.payment.update({where:{id:paymentId},data:{subscriptionId:subscription.id}});
    },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
  }
  async handleWebhook(provider:PaymentProvider,payload:any,signatureOk:boolean){
    if(!signatureOk)throw new ConflictException('Webhook authentication failed');
    const resourceKey=String(payload?.id??payload?.data?.id??payload?.invoice_id??payload?.CheckoutRequestID??payload?.Body?.stkCallback?.CheckoutRequestID??payload?.tx_ref??payload?.data?.tx_ref??'');
    if(!resourceKey)throw new BadRequestException('Webhook is missing a stable event identifier');
    const eventType=String(payload?.event??payload?.topic??'payment.update');
    // IntaSend emits multiple state changes for the same invoice. Include the state
    // in the event key so a PENDING event cannot suppress a later COMPLETE event.
    const eventState=String(payload?.state??payload?.status??payload?.data?.status??payload?.Body?.stkCallback?.ResultCode??'unknown');
    const eventKey=`${resourceKey}:${eventType}:${eventState}`;
    const event=await this.prisma.providerWebhookEvent.upsert({where:{provider_eventKey:{provider,eventKey}},create:{provider,eventKey,eventType,payload,signatureOk:true},update:{payload,eventType,signatureOk:true}});
    if(event.processedAt)return {received:true,duplicate:true};
    let reference=String(payload?.tx_ref??payload?.data?.tx_ref??payload?.api_ref??payload?.AccountReference??'');
    let providerTx=String(payload?.id??payload?.data?.id??payload?.invoice_id??payload?.CheckoutRequestID??payload?.Body?.stkCallback?.CheckoutRequestID??'');
    let payment=await this.prisma.payment.findFirst({where:{provider,OR:[{merchantReference:reference},{providerReference:providerTx},{merchantReference:providerTx}]}});
    if(!payment && provider==='MPESA')payment=await this.prisma.payment.findFirst({where:{provider,providerReference:providerTx}});
    if(!payment)throw new NotFoundException('No TradeVanta payment matches this provider event');
    const ref=payment.merchantReference;
    const verification=await this.adapter(provider).verify(ref,providerTx);
    if(provider==='MPESA' && verification.successful){const cb=payload?.Body?.stkCallback?.CallbackMetadata?.Item??[];const receipt=cb.find((x:any)=>x.Name==='MpesaReceiptNumber')?.Value;if(receipt)verification.providerTransactionId=String(receipt);verification.amountMinor=payment.amountMinor;}
    await this.processVerifiedPayment(payment.id,verification,ref??'');
    await this.prisma.providerWebhookEvent.update({where:{id:event.id},data:{processedAt:new Date()}});
    return {received:true,processed:true};
  }
}
