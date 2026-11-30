import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { createHmac, randomBytes } from 'crypto';
import { resolveTxt } from 'dns/promises';
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class MailService {
  constructor(private prisma: PrismaService) {}
  async send(to: string, subject: string, html: string, textBody?: string, senderId?: string, marketing = false) {
    const sender = senderId ? await this.prisma.mailSender.findUnique({where:{id:senderId}}) : await this.prisma.mailSender.findFirst({where:{isDefault:true,verifiedAt:{not:null}}});
    if (!sender || !sender.verifiedAt) throw new BadRequestException('A verified VantaMail sender identity is required');
    const key = process.env.RESEND_API_KEY;
    if (!key) throw new ServiceUnavailableException('Email provider is not configured. Set RESEND_API_KEY on the server.');
    const body:any={from:`${sender.fromName} <${sender.fromEmail}>`,to:[to],subject,html};
    if(textBody) body.text=textBody;
    if(marketing){const base=process.env.PUBLIC_API_URL,secret=process.env.MAIL_UNSUBSCRIBE_SECRET;if(!base||!secret)throw new ServiceUnavailableException('PUBLIC_API_URL and MAIL_UNSUBSCRIBE_SECRET are required for compliant marketing unsubscribe links');const token=this.unsubscribeToken(to,secret);const url=`${base.replace(/\/$/,'')}/api/v1/mail/unsubscribe?token=${encodeURIComponent(token)}`;body.headers={'List-Unsubscribe':`<${url}>`,'List-Unsubscribe-Post':'List-Unsubscribe=One-Click'};body.html+=`<hr><p style="font-size:12px;color:#667085">You are receiving this email because you opted in to TradeVanta marketing updates. <a href="${url}">Unsubscribe</a></p>`;body.text=(body.text?body.text+'\n\n':'')+`Unsubscribe: ${url}`;}
    const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify(body)});
    const result:any=await response.json().catch(()=>({})); if(!response.ok)throw new Error(result.message||`Email provider rejected the message (${response.status})`);return result;
  }

  unsubscribeToken(email:string,secret=process.env.MAIL_UNSUBSCRIBE_SECRET||''){const value=Buffer.from(email.toLowerCase()).toString('base64url');const sig=createHmac('sha256',secret).update(value).digest('base64url');return `${value}.${sig}`}
  verifyUnsubscribeToken(token:string){const secret=process.env.MAIL_UNSUBSCRIBE_SECRET;if(!secret)throw new ServiceUnavailableException('Unsubscribe endpoint is not configured');const [value,sig]=String(token||'').split('.');if(!value||!sig)throw new BadRequestException('Invalid unsubscribe token');const expected=createHmac('sha256',secret).update(value).digest('base64url');if(sig!==expected)throw new BadRequestException('Invalid unsubscribe token');try{return Buffer.from(value,'base64url').toString('utf8').toLowerCase()}catch{throw new BadRequestException('Invalid unsubscribe token')}}
  async sendTemplate(userId:string, templateId:string, vars:Record<string,any>={}, senderId?:string){
    const [user,template]=await Promise.all([this.prisma.user.findUnique({where:{id:userId}}),this.prisma.mailTemplate.findUnique({where:{id:templateId}})]);
    if(!user||!template||!template.isActive)throw new NotFoundException('Recipient or active template not found');
    if(template.category==='MARKETING'&&(!user.emailMarketingConsent||user.emailUnsubscribedAt))throw new BadRequestException('Recipient has not consented to marketing email');
    const value=(k:string)=>String(vars[k]??(k==='firstName'?user.firstName??'':k==='email'?user.email:''));const render=(v:string,html=false)=>v.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g,(_m,k)=>html?value(k).replace(/[&<>\"']/g,c=>c==='&'?'&amp;':c==='<'?'&lt;':c==='>'?'&gt;':c==='\"'?'&quot;':'&#39;'):value(k));
    return this.send(user.email,render(template.subject),render(template.htmlBody,true),template.textBody?render(template.textBody):undefined,senderId,template.category==='MARKETING');
  }
  async verifyDomain(id:string){const sender=await this.prisma.mailSender.findUnique({where:{id}});if(!sender)throw new NotFoundException('Sender not found');const name=`_tradevanta.${sender.domain}`;try{const records=await resolveTxt(name);const expected=`tradevanta-verification=${sender.verificationToken}`;if(!records.flat().includes(expected))throw new BadRequestException(`DNS TXT record not found. Publish ${name} TXT ${expected}`);}catch(e:any){if(e instanceof BadRequestException)throw e;throw new BadRequestException(`Unable to verify DNS TXT record at ${name}: ${e.message}`)}return this.prisma.mailSender.update({where:{id},data:{verifiedAt:new Date()}})}
  async createSender(b:any){const fromEmail=String(b.fromEmail||'').trim().toLowerCase();const match=/^[^@\s]+@([^@\s]+)$/.exec(fromEmail);if(!match||!b.fromName)throw new BadRequestException('Valid fromEmail and fromName are required');const domain=match[1];return this.prisma.mailSender.create({data:{fromName:b.fromName,fromEmail,domain,verificationToken:randomBytes(24).toString('hex'),provider:'RESEND'}})}
}
