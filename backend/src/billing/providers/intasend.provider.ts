import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ProviderCreateInput, ProviderCheckout, ProviderVerification } from './payment-provider.interface';
import { moneyToMinor, providerRequest } from './provider-http';
@Injectable()
export class IntasendProvider {
  constructor(private config: ConfigService) {}
  async createCheckout(i:ProviderCreateInput):Promise<ProviderCheckout>{
    const key=this.config.get<string>('INTASEND_PUBLISHABLE_KEY'); if(!key) throw new Error('IntaSend publishable key is not configured');
    const d=await providerRequest('https://api.intasend.com/api/v1/checkout/',{method:'POST',headers:{'X-IntaSend-Public-API-Key':key,'Content-Type':'application/json'},body:JSON.stringify({amount:(i.amountMinor/100).toFixed(2),currency:i.currency,email:i.email,first_name:i.firstName,last_name:i.lastName,phone_number:i.phone,api_ref:i.reference,unique_api_ref:true,redirect_url:i.redirectUrl})},'IntaSend');
    if(!d?.url||!d?.id) throw new Error('IntaSend did not return a checkout URL and invoice ID');
    return {providerReference:String(d.id),checkoutUrl:d.url,raw:d};
  }
  async verify(reference:string,invoiceId?:string):Promise<ProviderVerification>{
    const key=this.config.get<string>('INTASEND_SECRET_KEY'); if(!key) throw new Error('IntaSend secret key is not configured');
    if(!invoiceId) throw new Error('IntaSend invoice ID is required for independent verification');
    const d=await providerRequest('https://api.intasend.com/api/v1/payment/status/',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({invoice_id:invoiceId})},'IntaSend');
    const x=d?.invoice??d?.data??d; const state=String(x.state??x.status??'').toUpperCase();
    return {successful:state==='COMPLETE' && String(x.api_ref??'')===reference,pending:['PENDING','PROCESSING','RETRY'].includes(state),reversed:['REVERSED','REFUNDED'].includes(state),amountMinor:moneyToMinor(x.value??x.amount),currency:String(x.currency??''),providerTransactionId:String(x.provider_ref??x.invoice_id??invoiceId),reference:String(x.api_ref??''),reason:state==='FAILED'||state==='CANCELED'?String(x.failed_reason??state):undefined};
  }
}
