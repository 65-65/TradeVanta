import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from './prisma.service';
@Injectable()
export class JwtAuthGuard implements CanActivate {
 constructor(private jwt:JwtService,private config:ConfigService,private prisma:PrismaService){}
 async canActivate(ctx:ExecutionContext){const req=ctx.switchToHttp().getRequest();const h=req.headers.authorization as string|undefined;if(!h?.startsWith('Bearer '))throw new UnauthorizedException();try{const payload:any=await this.jwt.verifyAsync(h.slice(7),{secret:this.config.getOrThrow('JWT_ACCESS_SECRET')});if(!payload.sid)throw new Error('Session missing');const session=await this.prisma.authSession.findUnique({where:{id:payload.sid},include:{user:true}});if(!session||session.revokedAt||session.expiresAt<=new Date()||session.user.status!=='ACTIVE')throw new Error('Session revoked');const privileged=(payload.roles??[]).some((r:string)=>['SUPER_ADMIN','PLATFORM_ADMIN','FINANCE_ADMIN','SUPPORT_MANAGER','EMAIL_ADMIN','INTELLIGENCE_ADMIN','TECHNICAL_ADMIN','BROKER_ADMIN'].includes(r));const route=String(req.route?.path??req.path??'');const mfaBootstrap=route.includes('mfa/setup')||route.includes('mfa/verify-setup');if(privileged&&!session.user.mfaEnabled&&!mfaBootstrap)throw new Error('Privileged administrators must enable MFA');req.user=payload;return true;}catch{throw new UnauthorizedException('Invalid, expired or revoked session');}}
}
