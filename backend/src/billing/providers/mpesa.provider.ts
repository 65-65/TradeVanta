import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ProviderCreateInput, ProviderCheckout, ProviderVerification } from './payment-provider.interface';
import { providerRequest } from './provider-http';
@Injectable()
export class MpesaProvider {
  constructor(private config:ConfigService){}
  private base(){return this.config.get<string>('MPESA_BASE_URL','https://sandbox.safaricom.co.ke').replace(/\/$/,'');}
  private async token(){
    const id=this.config.get<string>('MPESA_CONSUMER_KEY'), secret=this.config.get<string>('MPESA_CONSUMER_SECRET');
    if(!id||!secret) throw new Error('M-Pesa Daraja credentials are not configured');
    const auth=Buffer.from(`${id}:${secret}`).toString('base64');
    const d=await providerRequest(`${this.base()}/oauth/v1/generate?grant_type=client_credentials`,{headers:{Authorization:`Basic ${auth}`}},'M-Pesa');
    if(!d.access_token) throw new Error('M-Pesa OAuth token missing'); return d.access_token as string;
  }
  private timestamp(){const d=new Date(); return `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}${String(d.getHours()).padStart(2,'0')}${String(d.getMinutes()).padStart(2,'0')}${String(d.getSeconds()).padStart(2,'0')}`;}
  async createCheckout(i:ProviderCreateInput):Promise<ProviderCheckout>{
    if(i.currency!=='KES') throw new Error('Direct M-Pesa Daraja STK Push currently accepts KES only');
    if(!i.phone) throw new Error('A Kenyan mobile number is required for M-Pesa STK Push');
    const short=this.config.get<string>('MPESA_SHORTCODE'), pass=this.config.get<string>('MPESA_PASSKEY'); if(!short||!pass) throw new Error('M-Pesa shortcode/passkey are not configured');
    const ts=this.timestamp(), password=Buffer.from(`${short}${pass}${ts}`).toString('base64'), token=await this.token();
    const phone=i.phone.replace(/^\+/,'').replace(/^0/,'254');
    const d=await providerRequest(`${this.base()}/mpesa/stkpush/v1/processrequest`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({BusinessShortCode:short,Password:password,Timestamp:ts,TransactionType:this.config.get<string>('MPESA_TRANSACTION_TYPE','CustomerPayBillOnline'),Amount:Math.max(1,Math.round(i.amountMinor/100)),PartyA:phone,PartyB:short,PhoneNumber:phone,CallBackURL:i.callbackUrl,AccountReference:i.reference.slice(0,12),TransactionDesc:'TradeVanta subscription'})},'M-Pesa');
    if(!d.CheckoutRequestID) throw new Error(d.errorMessage??'M-Pesa STK Push was not accepted');
    return {providerReference:String(d.CheckoutRequestID),raw:d};
  }
  async verify(reference:string,checkoutId?:string):Promise<ProviderVerification>{
    if(!checkoutId) throw new Error('M-Pesa CheckoutRequestID is required for independent verification');
    const short=this.config.get<string>('MPESA_SHORTCODE'),pass=this.config.get<string>('MPESA_PASSKEY'); if(!short||!pass) throw new Error('M-Pesa shortcode/passkey are not configured');
    const ts=this.timestamp(),password=Buffer.from(`${short}${pass}${ts}`).toString('base64'),token=await this.token();
    const d=await providerRequest(`${this.base()}/mpesa/stkpushquery/v1/query`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({BusinessShortCode:short,Password:password,Timestamp:ts,CheckoutRequestID:checkoutId})},'M-Pesa');
    const code=String(d.ResultCode??''); const successful=code==='0';
    return {successful,pending:!successful && !code,reversed:false,amountMinor:0,currency:'KES',providerTransactionId:checkoutId,reference,reason:successful?undefined:String(d.ResultDesc??d.errorMessage??'M-Pesa transaction not confirmed')};
  }
}
