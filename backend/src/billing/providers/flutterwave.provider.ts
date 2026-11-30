import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ProviderCreateInput, ProviderCheckout, ProviderVerification } from './payment-provider.interface';
import { moneyToMinor, providerRequest } from './provider-http';
@Injectable()
export class FlutterwaveProvider {
  constructor(private config: ConfigService) {}
  async createCheckout(i: ProviderCreateInput): Promise<ProviderCheckout> {
    const key = this.config.get<string>('FLW_SECRET_KEY'); if (!key) throw new Error('Flutterwave secret key is not configured');
    const d = await providerRequest('https://api.flutterwave.com/v3/payments', { method:'POST', headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'}, body:JSON.stringify({tx_ref:i.reference,amount:(i.amountMinor/100).toFixed(2),currency:i.currency,redirect_url:i.redirectUrl,customer:{email:i.email,name:[i.firstName,i.lastName].filter(Boolean).join(' ')},meta:{tradevanta_reference:i.reference}}) }, 'Flutterwave');
    if (!d?.data?.link) throw new Error('Flutterwave did not return a checkout URL');
    return { providerReference:i.reference, checkoutUrl:d.data.link, raw:d };
  }
  async verify(reference:string, transactionId?:string):Promise<ProviderVerification> {
    const key=this.config.get<string>('FLW_SECRET_KEY'); if(!key) throw new Error('Flutterwave secret key is not configured');
    if(!transactionId) throw new Error('Flutterwave transaction ID is required for independent verification');
    const d=await providerRequest(`https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId)}/verify`,{headers:{Authorization:`Bearer ${key}`}},'Flutterwave');
    const x=d?.data??{}; const good=x.status==='successful' && x.tx_ref===reference;
    return {successful:good,pending:x.status==='pending',amountMinor:moneyToMinor(x.amount),currency:String(x.currency??''),providerTransactionId:String(x.id??transactionId),reference:String(x.tx_ref??''),reason:good?undefined:String(x.processor_response??x.status??'Verification mismatch')};
  }
}
