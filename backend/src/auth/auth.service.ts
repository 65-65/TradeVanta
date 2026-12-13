import { ConflictException, Injectable, UnauthorizedException, BadRequestException, ForbiddenException, ServiceUnavailableException, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual, createCipheriv, createDecipheriv } from 'crypto';
import * as bcrypt from 'bcryptjs';
import { authenticator } from 'otplib';
import { PrismaService } from '../common/prisma.service';
import { LoginDto, RegisterDto } from './dto';
import { MailService } from '../mail/mail.service';
import { MailboxProvisioningService } from '../mail/mailbox/mailbox-provisioning.service';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private config: ConfigService,
    private mail: MailService,
    private mailboxes: MailboxProvisioningService,
  ) {}
  private hashToken(token: string) { return createHash('sha256').update(token).digest('hex'); }
  private hashEmailCode(code:string) { return createHmac('sha256',this.config.getOrThrow<string>('JWT_ACCESS_SECRET')).update('tradevanta-staff-email-otp:'+code).digest('hex'); }
  private hashStaffContactEmailCode(code:string) {
    return createHmac('sha256',this.config.getOrThrow<string>('JWT_ACCESS_SECRET'))
      .update('tradevanta-staff-contact-email-verification:'+code).digest('hex');
  }

  private hashStaffCompanyEmailCode(code: string) {
    return createHmac('sha256', this.config.getOrThrow<string>('JWT_ACCESS_SECRET'))
      .update('tradevanta-staff-company-email-verification:' + code)
      .digest('hex');
  }

  private encryptionKey() { const key=this.config.getOrThrow<string>('MFA_ENCRYPTION_KEY'); if(!/^[a-f0-9]{64}$/i.test(key)) throw new Error('MFA_ENCRYPTION_KEY must be 32 bytes encoded as 64 hex characters'); return Buffer.from(key,'hex'); }
  private encrypt(value:string) { const iv=randomBytes(12); const cipher=createCipheriv('aes-256-gcm',this.encryptionKey(),iv); const data=Buffer.concat([cipher.update(value,'utf8'),cipher.final()]); return [iv.toString('hex'),cipher.getAuthTag().toString('hex'),data.toString('hex')].join(':'); }
  private decrypt(value:string) { const [iv,tag,data]=value.split(':'); const decipher=createDecipheriv('aes-256-gcm',this.encryptionKey(),Buffer.from(iv,'hex')); decipher.setAuthTag(Buffer.from(tag,'hex')); return Buffer.concat([decipher.update(Buffer.from(data,'hex')),decipher.final()]).toString('utf8'); }
  private async issueToken(userId: string, purpose: 'EMAIL_VERIFICATION'|'PASSWORD_RESET') {
    const raw = randomBytes(32).toString('hex');
    await this.prisma.authToken.create({
      data: {
        userId,
        purpose,
        tokenHash: this.hashToken(raw),
        expiresAt: new Date(Date.now() + (purpose === 'EMAIL_VERIFICATION' ? 24 : 1) * 3600000),
      },
    });
    const url = `${this.config.get('APP_WEB_URL') ?? 'http://localhost:3000'}/auth/${purpose === 'EMAIL_VERIFICATION' ? 'verify' : 'reset-password'}?token=${raw}`;
    if (this.config.get('NODE_ENV') !== 'production' && this.config.get('MAIL_MODE') === 'console') {
      console.info(`[DEV EMAIL: ${purpose}] ${url}`);
    }
    return { delivery: 'queued', message: 'If the address is eligible, an email will be sent.' };
  }

  async register(dto:RegisterDto, meta:any={}) {
    const now = new Date();
    const currentTerms = await this.prisma.legalDocument.findFirst({
      where: {
        type: 'TERMS_OF_SERVICE',
        status: 'PUBLISHED',
        OR: [{ effectiveAt: null }, { effectiveAt: { lte: now } }],
      },
      orderBy: [{ effectiveAt: 'desc' }, { publishedAt: 'desc' }, { createdAt: 'desc' }],
    });

    if (!currentTerms) {
      throw new ServiceUnavailableException({
        code: 'LEGAL_DOCUMENT_UNAVAILABLE',
        message: 'Registration is temporarily unavailable because the current Terms of Service have not been published.',
      });
    }

    if (dto.termsDocumentId !== currentTerms.id) {
      throw new ConflictException({
        code: 'TERMS_VERSION_MISMATCH',
        message: 'Please review and accept the current Terms of Service before registering.',
        currentTerms: {
          id: currentTerms.id,
          version: currentTerms.version,
          title: currentTerms.title,
        },
      });
    }

    const email = dto.email.trim().toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email } })) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const role = await this.prisma.role.upsert({
      where: { key: 'SUBSCRIBER' },
      update: {},
      create: { key: 'SUBSCRIBER', name: 'Subscriber' },
    });
    const plan = await this.prisma.plan.findUnique({ where: { code: 'TRIAL' } });
    const end = plan?.trialDays ? new Date(Date.now() + plan.trialDays * 86400000) : null;

    const user = await this.prisma.$transaction(async (tx) => tx.user.create({
      data: {
        email,
        passwordHash,
        firstName: dto.firstName,
        lastName: dto.lastName,
        roles: { create: { roleId: role.id } },
        legalAcceptances: {
          create: {
            documentId: currentTerms.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          },
        },
        ...(plan ? {
          subscriptions: {
            create: {
              planId: plan.id,
              status: 'TRIALING',
              trialEndsAt: end,
              currentPeriodStart: new Date(),
              currentPeriodEnd: end,
            },
          },
        } : {}),
      },
    }));

    await this.issueToken(user.id, 'EMAIL_VERIFICATION');
    await this.audit(user.id, 'AUTH_REGISTER', 'USER', user.id);
    return {
      id: user.id,
      email: user.email,
      status: user.status,
      message: 'Registration received. Verify your email to activate the account.',
    };
  }

  async verifyEmail(raw:string) { const t=await this.prisma.authToken.findFirst({where:{tokenHash:this.hashToken(raw),purpose:'EMAIL_VERIFICATION',consumedAt:null,expiresAt:{gt:new Date()}}}); if(!t) throw new BadRequestException('Verification link is invalid or expired'); await this.prisma.$transaction([this.prisma.authToken.update({where:{id:t.id},data:{consumedAt:new Date()}}),this.prisma.user.update({where:{id:t.userId},data:{status:'ACTIVE',emailVerifiedAt:new Date()}})]); return {verified:true,message:'Email verified. You can now sign in.'}; }
  async resendVerification(email:string) { const u=await this.prisma.user.findUnique({where:{email:email.trim().toLowerCase()}}); if(u&&!u.emailVerifiedAt&&u.status==='PENDING_VERIFICATION') await this.issueToken(u.id,'EMAIL_VERIFICATION'); return {message:'If the account requires verification, a new link will be sent.'}; }
  private async issueSession(user:any, meta:any={}, mfaMethod?:'authenticator'|'email') {
    const raw=randomBytes(48).toString('base64url');
    const days=Number(this.config.get('REFRESH_TOKEN_TTL_DAYS')??30);
    const session=await this.prisma.authSession.create({data:{
      userId:user.id,tokenHash:this.hashToken(raw),mfaMethod:mfaMethod??null,
      expiresAt:new Date(Date.now()+days*86400000),
      userAgent:meta.userAgent,ipAddress:meta.ipAddress
    }});
    const roles=user.roles.map((r:any)=>r.role.key);
    const accessToken=await this.jwt.signAsync({
      sub:user.id,email:user.email,roles,sid:session.id,
      ...(mfaMethod ? {mfaVerified:true,mfaMethod} : {})
    },{
      secret:this.config.getOrThrow('JWT_ACCESS_SECRET'),
      expiresIn:this.config.get('JWT_ACCESS_TTL')??'15m'
    });
    return {accessToken,refreshToken:raw,sessionId:session.id,roles};
  }
  private maskedEmail(email:string) {
    const [local,domain] = email.split('@');
    if (!local || !domain) return 'your registered email';
    return `${local.slice(0,1)}${'*'.repeat(Math.max(2,Math.min(8,local.length-1)))}@${domain}`;
  }

  private async issueStaffEmailCode(user:any, meta:any={}) {
    const now = new Date();
    const windowStart = new Date(now.getTime() - 15*60000);
    const recent = await this.prisma.authToken.count({
      where:{userId:user.id,purpose:'EMAIL_OTP_CHALLENGE',createdAt:{gte:windowStart}}
    });
    if (recent >= 3) {
      throw new HttpException('Too many email-code requests. Please wait before requesting another code.', HttpStatus.TOO_MANY_REQUESTS);
    }

    await this.prisma.authToken.updateMany({
      where:{userId:user.id,purpose:'EMAIL_OTP_CHALLENGE',consumedAt:null},
      data:{consumedAt:now}
    });

    const code = randomInt(0,1000000).toString().padStart(6,'0');
    const challenge = await this.prisma.authToken.create({
      data:{
        userId:user.id,
        purpose:'EMAIL_OTP_CHALLENGE',
        tokenHash:this.hashEmailCode(code),
        expiresAt:new Date(now.getTime()+5*60000)
      }
    });

    try {
      await this.mail.send(
        user.email,
        'Your TradeVanta staff sign-in code',
        `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172033">
          <h2>TradeVanta administrator sign-in</h2>
          <p>Use this one-time code to complete your staff sign-in:</p>
          <p style="font-size:30px;font-weight:700;letter-spacing:8px">${code}</p>
          <p>This code expires in five minutes and can only be used once.</p>
          <p>If you did not attempt to sign in, you can ignore this email.</p>
        </div>`,
        `Your TradeVanta staff sign-in code is ${code}. It expires in five minutes and can only be used once.`
      );
    } catch (error) {
      await this.prisma.authToken.update({
        where:{id:challenge.id},data:{consumedAt:new Date()}
      });
      await this.audit(user.id,'AUTH_STAFF_EMAIL_CODE_DELIVERY_FAILED','USER',user.id,'FAILURE');
      throw new ServiceUnavailableException('The sign-in code could not be delivered. Please try again later.');
    }

    await this.audit(user.id,'AUTH_STAFF_EMAIL_CODE_SENT','USER',user.id);
    return {
      emailCodeRequired:true,
      challengeId:challenge.id,
      maskedEmail:this.maskedEmail(user.email),
      expiresIn:300,
      user:{
        id:user.id,email:user.email,
        roles:user.roles.map((r:any)=>r.role.key)
      }
    };
  }

  async login(dto:LoginDto,meta:any={}) {
    const u=await this.prisma.user.findUnique({
      where:{email:dto.email.trim().toLowerCase()},
      include:{roles:{include:{role:true}}}
    });
    if(!u) throw new UnauthorizedException('Invalid email or password');
    if(u.lockedUntil&&u.lockedUntil>new Date()) {
      throw new ForbiddenException('Account temporarily locked. Try again later.');
    }
    if(!(await bcrypt.compare(dto.password,u.passwordHash))) {
      const count=u.failedLoginCount+1;
      await this.prisma.user.update({
        where:{id:u.id},
        data:{failedLoginCount:count,lockedUntil:count>=5?new Date(Date.now()+15*60000):null}
      });
      await this.audit(u.id,'AUTH_LOGIN_FAILED','USER',u.id,'FAILURE');
      throw new UnauthorizedException('Invalid email or password');
    }
    if(u.status!=='ACTIVE'||!u.emailVerifiedAt) {
      throw new UnauthorizedException('Verify your email before signing in');
    }

    const roleKeys=u.roles.map((r:any)=>r.role.key);
    const isStaff=roleKeys.some((key:string)=>key!=='SUBSCRIBER');
    const isSuperAdmin=roleKeys.includes('SUPER_ADMIN');

    // Super Admin keeps authenticator-app MFA. Other staff use email OTP.
    if(isStaff&&!isSuperAdmin) {
      return this.issueStaffEmailCode(u,meta);
    }

    if(u.mfaEnabled) {
      const challenge=randomBytes(32).toString('hex');
      await this.prisma.authToken.create({
        data:{
          userId:u.id,purpose:'MFA_CHALLENGE',
          tokenHash:this.hashToken(challenge),
          expiresAt:new Date(Date.now()+5*60000)
        }
      });
      return {mfaRequired:true,challengeToken:challenge};
    }

    const issued=await this.issueSession(u,meta);
    await this.prisma.user.update({
      where:{id:u.id},
      data:{lastLoginAt:new Date(),failedLoginCount:0,lockedUntil:null}
    });
    return {
      mfaRequired:false,accessToken:issued.accessToken,
      refreshToken:issued.refreshToken,tokenType:'Bearer',
      expiresIn:this.config.get('JWT_ACCESS_TTL')??'15m',
      user:{id:u.id,email:u.email,firstName:u.firstName,lastName:u.lastName,roles:issued.roles,mustChangePassword:u.mustChangePassword}
    };
  }

  async verifyStaffEmailCode(challengeId:string,code:string,meta:any={}) {
    if(!/^\d{6}$/.test(code)) {
      throw new UnauthorizedException('Invalid or expired email code.');
    }

    const now = new Date();
    const challenge = await this.prisma.authToken.findFirst({
      where: {
        id: challengeId,
        purpose: 'EMAIL_OTP_CHALLENGE',
        consumedAt: null,
        expiresAt: { gt: now },
      },
      include: { user: { include: { roles: { include: { role: true } } } } },
    });

    if(!challenge) {
      throw new UnauthorizedException('Invalid or expired email code.');
    }

    const user = challenge.user;
    if(user.status !== 'ACTIVE' || !user.emailVerifiedAt) {
      throw new UnauthorizedException('This staff account is not active.');
    }

    const roleKeys = user.roles.map((membership:any) => membership.role.key);
    if(!roleKeys.some((key:string) => key !== 'SUBSCRIBER') ||
       roleKeys.includes('SUPER_ADMIN')) {
      throw new UnauthorizedException('This staff email-code challenge is no longer valid. Please sign in again.');
    }

    if(user.lockedUntil && user.lockedUntil > now) {
      throw new ForbiddenException('Account temporarily locked. Try again later.');
    }

    const expected = Buffer.from(challenge.tokenHash, 'hex');
    const supplied = Buffer.from(this.hashEmailCode(code), 'hex');
    const valid = expected.length === supplied.length &&
      timingSafeEqual(expected, supplied);

    if(!valid) {
      const failures = user.mfaFailedCount + 1;
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          mfaFailedCount: failures,
          ...(failures >= 5 ? { lockedUntil: new Date(Date.now() + 15 * 60000) } : {}),
        },
      });
      await this.audit(user.id, 'AUTH_STAFF_EMAIL_CODE_FAILED', 'USER', user.id, 'FAILURE');
      throw new UnauthorizedException('Invalid or expired email code.');
    }

    const consumed = await this.prisma.authToken.updateMany({
      where: {
        id: challenge.id,
        purpose: 'EMAIL_OTP_CHALLENGE',
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: { consumedAt: now },
    });

    if(consumed.count !== 1) {
      throw new UnauthorizedException('Invalid or expired email code.');
    }

    const issued = await this.issueSession(user, meta, 'email');
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        lastLoginAt: now,
        failedLoginCount: 0,
        lockedUntil: null,
        mfaFailedCount: 0,
      },
    });
    await this.audit(user.id, 'AUTH_STAFF_EMAIL_CODE_VERIFIED', 'USER', user.id);

    return {
      mfaRequired: false,
      accessToken: issued.accessToken,
      refreshToken: issued.refreshToken,
      tokenType: 'Bearer',
      expiresIn: this.config.get('JWT_ACCESS_TTL') ?? '15m',
      user: {
        id: user.id,
        email: user.email,
        roles: issued.roles,
        mustChangePassword: user.mustChangePassword,
      },
    };
  }

  async resendStaffEmailCode(challengeId:string) {
    const cutoff=new Date(Date.now()-15*60000);
    const prior=await this.prisma.authToken.findFirst({
      where:{
        id:challengeId,purpose:'EMAIL_OTP_CHALLENGE',
        consumedAt:null,createdAt:{gte:cutoff}
      },
      include:{user:{include:{roles:{include:{role:true}}}}}
    });
    if(!prior||prior.user.status!=='ACTIVE'||!prior.user.emailVerifiedAt) {
      throw new BadRequestException('This email-code request cannot be resent. Please sign in again.');
    }
    const roles=prior.user.roles.map((r:any)=>r.role.key);
    if(!roles.some((key:string)=>key!=='SUBSCRIBER')||roles.includes('SUPER_ADMIN')) {
      throw new ForbiddenException('Email-code verification is not available for this account.');
    }
    return this.issueStaffEmailCode(prior.user);
  }

  async completeMfa(challenge:string,code:string,meta:any={}) {
    const now = new Date();
    const t = await this.prisma.authToken.findFirst({
      where: {
        tokenHash: this.hashToken(challenge),
        purpose: 'MFA_CHALLENGE',
        consumedAt: null,
        expiresAt: { gt: now },
      },
      include: { user: { include: { roles: { include: { role: true } } } } },
    });

    if(!t || !t.user.mfaEnabled || !t.user.mfaSecretEncrypted) {
      throw new UnauthorizedException('MFA challenge invalid or expired');
    }

    const user = t.user;
    const encryptedMfaSecret = user.mfaSecretEncrypted;

    if (!encryptedMfaSecret) {
      throw new UnauthorizedException('MFA secret is not configured.');
    }

    if(user.status !== 'ACTIVE' || !user.emailVerifiedAt) {
      throw new UnauthorizedException('This account is not active or verified.');
    }

    const roleKeys = user.roles.map((membership:any) => membership.role.key);
    const isStaff = roleKeys.some((key:string) => key !== 'SUBSCRIBER');
    const isSuperAdmin = roleKeys.includes('SUPER_ADMIN');

    if(isStaff && !isSuperAdmin) {
      throw new UnauthorizedException('Staff must complete email verification. Please sign in again.');
    }

    if(user.lockedUntil && user.lockedUntil > now) {
      throw new ForbiddenException('MFA temporarily locked. Try again later.');
    }

    const secret = this.decrypt(encryptedMfaSecret);
    if(!authenticator.verify({ token: code, secret })) {
      const failures = user.mfaFailedCount + 1;
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          mfaFailedCount: failures,
          ...(failures >= 5 ? { lockedUntil: new Date(Date.now() + 15 * 60000) } : {}),
        },
      });
      await this.audit(user.id, 'AUTH_MFA_FAILED', 'USER', user.id, 'FAILURE');
      throw new UnauthorizedException('Invalid authenticator code');
    }

    const consumed = await this.prisma.authToken.updateMany({
      where: {
        id: t.id,
        purpose: 'MFA_CHALLENGE',
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: { consumedAt: now },
    });

    if(consumed.count !== 1) {
      throw new UnauthorizedException('MFA challenge invalid or expired');
    }

    const issued = await this.issueSession(user, meta, 'authenticator');
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        lastLoginAt: now,
        failedLoginCount: 0,
        lockedUntil: null,
        mfaFailedCount: 0,
      },
    });

    return {
      mfaRequired: false,
      accessToken: issued.accessToken,
      refreshToken: issued.refreshToken,
      tokenType: 'Bearer',
      expiresIn: this.config.get('JWT_ACCESS_TTL') ?? '15m',
      user: {
        id: user.id,
        email: user.email,
        roles: issued.roles,
        mustChangePassword: user.mustChangePassword,
      },
    };
  }

  async refresh(raw:string,meta:any={}) { if(!raw) throw new UnauthorizedException('Refresh session required'); const old=await this.prisma.authSession.findUnique({where:{tokenHash:this.hashToken(raw)},include:{user:{include:{roles:{include:{role:true}}}}}}); if(!old||old.revokedAt||old.expiresAt<=new Date()||old.user.status!=='ACTIVE') throw new UnauthorizedException('Session expired or revoked'); const next=randomBytes(48).toString('base64url'); const expiresAt=new Date(Date.now()+Number(this.config.get('REFRESH_TOKEN_TTL_DAYS')??30)*86400000); const updated=await this.prisma.authSession.updateMany({where:{id:old.id,revokedAt:null},data:{revokedAt:new Date()}}); if(!updated.count) throw new UnauthorizedException('Session already rotated'); const session=await this.prisma.authSession.create({data:{userId:old.userId,tokenHash:this.hashToken(next),mfaMethod:old.mfaMethod,expiresAt,userAgent:meta.userAgent,ipAddress:meta.ipAddress}}); const roles=old.user.roles.map((r:any)=>r.role.key); const accessToken=await this.jwt.signAsync({sub:old.userId,email:old.user.email,roles,sid:session.id,...(old.mfaMethod?{mfaVerified:true,mfaMethod:old.mfaMethod}:{})},{secret:this.config.getOrThrow('JWT_ACCESS_SECRET'),expiresIn:this.config.get('JWT_ACCESS_TTL')??'15m'}); return {accessToken,refreshToken:next,expiresIn:this.config.get('JWT_ACCESS_TTL')??'15m'}; }
  async logout(raw:string) { if(raw) await this.prisma.authSession.updateMany({where:{tokenHash:this.hashToken(raw),revokedAt:null},data:{revokedAt:new Date()}}); return {loggedOut:true}; }
  async logoutAll(userId:string) { await this.prisma.authSession.updateMany({where:{userId,revokedAt:null},data:{revokedAt:new Date()}}); await this.audit(userId,'AUTH_LOGOUT_ALL','SESSION',userId); return {revoked:true}; }
  async setupMfa(userId: string) {
  const user = await this.prisma.user.findUniqueOrThrow({
    where: { id: userId },
  });

  if (user.mfaEnabled) {
    throw new BadRequestException(
      'MFA is already enabled. Use the authenticated MFA recovery process if you need to change devices.',
    );
  }

  // Generate a fresh secret to invalidate any previously exposed setup secret.
  const secret = authenticator.generateSecret();

  await this.prisma.user.update({
    where: { id: userId },
    data: { mfaSecretEncrypted: this.encrypt(secret) },
  });

  return {
    secret,
    otpauthUrl: authenticator.keyuri(
      user.email,
      'TradeVanta',
      secret,
    ),
    message: 'Store the secret securely, then verify a code to enable MFA.',
  };
}
  async verifyMfaSetup(userId:string,code:string) { const u=await this.prisma.user.findUniqueOrThrow({where:{id:userId}}); if(!u.mfaSecretEncrypted||!authenticator.verify({token:code,secret:this.decrypt(u.mfaSecretEncrypted)})) throw new BadRequestException('Invalid authenticator code'); await this.prisma.user.update({where:{id:userId},data:{mfaEnabled:true}}); await this.audit(userId,'MFA_ENABLED','USER',userId); return {enabled:true}; }
  async disableMfa(userId:string,code:string) { const u=await this.prisma.user.findUniqueOrThrow({where:{id:userId}}); if(!u.mfaEnabled||!u.mfaSecretEncrypted||!authenticator.verify({token:code,secret:this.decrypt(u.mfaSecretEncrypted)})) throw new BadRequestException('MFA verification failed'); await this.prisma.user.update({where:{id:userId},data:{mfaEnabled:false,mfaSecretEncrypted:null}}); await this.prisma.authSession.updateMany({where:{userId,revokedAt:null},data:{revokedAt:new Date()}}); await this.audit(userId,'MFA_DISABLED','USER',userId); return {enabled:false,sessionsRevoked:true}; }
  async forgotPassword(emailInput:string) { const u=await this.prisma.user.findUnique({where:{email:emailInput.trim().toLowerCase()}}); if(u&&u.status==='ACTIVE') await this.issueToken(u.id,'PASSWORD_RESET'); return {message:'If an active account exists for that email, password reset instructions will be sent.'}; }
  async resetPassword(raw:string,password:string) { const t=await this.prisma.authToken.findFirst({where:{tokenHash:this.hashToken(raw),purpose:'PASSWORD_RESET',consumedAt:null,expiresAt:{gt:new Date()}}}); if(!t) throw new BadRequestException('Reset link is invalid or expired'); await this.prisma.$transaction([this.prisma.authToken.update({where:{id:t.id},data:{consumedAt:new Date()}}),this.prisma.user.update({where:{id:t.userId},data:{passwordHash:await bcrypt.hash(password,12),mustChangePassword:false}}),this.prisma.authSession.updateMany({where:{userId:t.userId,revokedAt:null},data:{revokedAt:new Date()}})]); return {reset:true,sessionsRevoked:true,message:'Password updated. Sign in with your new password.'}; }
  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      throw new UnauthorizedException('Current password is incorrect.');
    }
    if (await bcrypt.compare(newPassword, user.passwordHash)) {
      throw new BadRequestException('Choose a password different from your current password.');
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash, mustChangePassword: false },
      });
      await tx.authSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          action: 'AUTH_PASSWORD_CHANGED',
          resource: 'USER',
          resourceId: userId,
          outcome: 'SUCCESS',
          metadata: { sessionsRevoked: true, forcedChange: user.mustChangePassword },
        },
      });
    });

    return {
      passwordChanged: true,
      sessionsRevoked: true,
      mustSignInAgain: true,
      message: 'Password updated. All sessions have been revoked. Sign in again.',
    };
  }

  private async issueStaffContactEmailCode(userId:string,email:string) {
    const now = new Date();
    const recent = await this.prisma.authToken.count({
      where:{userId,purpose:'STAFF_CONTACT_EMAIL_VERIFICATION',createdAt:{gte:new Date(now.getTime()-15*60000)}}
    });
    if(recent>=3) {
      throw new HttpException('Too many verification-code requests. Please wait before requesting another code.',HttpStatus.TOO_MANY_REQUESTS);
    }

    await this.prisma.authToken.updateMany({
      where:{userId,purpose:'STAFF_CONTACT_EMAIL_VERIFICATION',consumedAt:null},
      data:{consumedAt:now}
    });

    const code = randomInt(0,1000000).toString().padStart(6,'0');
    const challenge = await this.prisma.authToken.create({
      data:{
        userId,purpose:'STAFF_CONTACT_EMAIL_VERIFICATION',
        tokenHash:this.hashStaffContactEmailCode(code),
        expiresAt:new Date(now.getTime()+5*60000)
      }
    });

    try {
      if (
        this.config.get('NODE_ENV') !== 'production' &&
        this.config.get('MAIL_MODE') === 'console'
      ) {
        console.info(
          `[DEV EMAIL: STAFF_CONTACT_EMAIL_VERIFICATION] to=${email} code=${code} expiresIn=300s`,
        );
      } else {
        await this.mail.send(
        email,
        'Verify your personal email for TradeVanta staff access',
        `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172033">
          <h2>Verify your personal email</h2>
          <p>Use this one-time code to complete your TradeVanta staff onboarding:</p>
          <p style="font-size:30px;font-weight:700;letter-spacing:8px">${code}</p>
          <p>This code expires in five minutes and can only be used once.</p>
          <p>If you did not initiate this request, ignore this email.</p>
        </div>`,
        `Your TradeVanta staff onboarding verification code is ${code}. It expires in five minutes and can only be used once.`
        );
      }
    } catch {
      await this.prisma.authToken.updateMany({
        where:{id:challenge.id,consumedAt:null},data:{consumedAt:new Date()}
      });
      await this.audit(userId,'STAFF_CONTACT_EMAIL_CODE_DELIVERY_FAILED','USER',userId,'FAILURE');
      throw new ServiceUnavailableException({
        code:'STAFF_CONTACT_EMAIL_DELIVERY_FAILED',
        message:'The verification email could not be delivered. Use resend to try again.',
        challengeId:challenge.id,
        maskedEmail:this.maskedEmail(email)
      });
    }

    await this.audit(userId,'STAFF_CONTACT_EMAIL_CODE_SENT','USER',userId);
    return {
      accepted:true,verificationRequired:true,challengeId:challenge.id,
      maskedEmail:this.maskedEmail(email),expiresIn:300,
      message:'Check your personal email for the six-digit code. After verification, you must also verify access to your company email inbox before your account can be activated.'
    };
  }

  async acceptStaffInvitation(rawToken:string,password:string,personalEmailInput:string) {
    const personalEmail = personalEmailInput.trim().toLowerCase();
    if(!/^\S+@\S+\.\S+$/.test(personalEmail)) {
      throw new BadRequestException('A valid personal email address is required.');
    }

    const now = new Date();
    const passwordHash = await bcrypt.hash(password,12);

    const accepted = await this.prisma.$transaction(async tx => {
      const invitation = await tx.authToken.findFirst({
        where:{
          tokenHash:this.hashToken(rawToken),purpose:'STAFF_INVITATION',
          consumedAt:null,expiresAt:{gt:now}
        },
        include:{user:{include:{roles:{include:{role:true}}}}}
      });
      if(!invitation) throw new BadRequestException('Staff invitation is invalid, expired, or already used.');

      const user = invitation.user;
      const roleKeys = user.roles.map((item:any)=>item.role.key);
      const allowed = [
        'PLATFORM_ADMIN','FINANCE_ADMIN','SUPPORT_MANAGER','SUPPORT_AGENT',
        'MARKETING_ADMIN','EMAIL_ADMIN','INTELLIGENCE_ADMIN','TECHNICAL_ADMIN','READ_ONLY_ADMIN'
      ];
      if(user.status!=='PENDING_VERIFICATION'||user.emailVerifiedAt||!roleKeys.length||roleKeys.some((key:string)=>!allowed.includes(key))) {
        throw new BadRequestException('This account is not eligible for staff invitation activation.');
      }
      if(personalEmail===user.email.toLowerCase()) {
        throw new BadRequestException('Use a personal email address different from your TradeVanta work email.');
      }
      const duplicate = await tx.user.findFirst({where:{personalEmail,id:{not:user.id}}});
      if(duplicate) throw new ConflictException('This personal email address is already associated with another account.');

      const consumed = await tx.authToken.updateMany({
        where:{id:invitation.id,purpose:'STAFF_INVITATION',consumedAt:null,expiresAt:{gt:now}},
        data:{consumedAt:now}
      });
      if(consumed.count!==1) throw new BadRequestException('Staff invitation is invalid, expired, or already used.');

      await tx.user.update({
        where:{id:user.id},
        data:{
          passwordHash,personalEmail,personalEmailVerifiedAt:null,
          status:'PENDING_VERIFICATION',emailVerifiedAt:null
        }
      });
      await tx.auditLog.create({
        data:{
          actorUserId:user.id,action:'STAFF_INVITATION_ACCEPTANCE_STARTED',
          resource:'USER',resourceId:user.id,outcome:'SUCCESS',
          metadata:{assignedRoles:roleKeys,personalEmailVerificationRequired:true}
        }
      });
      return {userId:user.id,personalEmail};
    });

    return this.issueStaffContactEmailCode(accepted.userId,accepted.personalEmail);
  }

  async verifyStaffContactEmail(challengeId:string,code:string) {
    if(!/^\d{6}$/.test(code)) throw new UnauthorizedException('Invalid or expired verification code.');

    const now = new Date();
    const challenge = await this.prisma.authToken.findFirst({
      where:{
        id:challengeId,purpose:'STAFF_CONTACT_EMAIL_VERIFICATION',
        consumedAt:null,expiresAt:{gt:now}
      },
      include:{user:{include:{roles:{include:{role:true}}}}}
    });
    if(!challenge) throw new UnauthorizedException('Invalid or expired verification code.');

    const user = challenge.user;
    const roleKeys = user.roles.map((item:any)=>item.role.key);
    const allowed = [
      'PLATFORM_ADMIN','FINANCE_ADMIN','SUPPORT_MANAGER','SUPPORT_AGENT',
      'MARKETING_ADMIN','EMAIL_ADMIN','INTELLIGENCE_ADMIN','TECHNICAL_ADMIN','READ_ONLY_ADMIN'
    ];
    if(user.status!=='PENDING_VERIFICATION'||user.emailVerifiedAt||!user.personalEmail||user.personalEmailVerifiedAt||!roleKeys.length||roleKeys.some((key:string)=>!allowed.includes(key))) {
      throw new UnauthorizedException('This staff verification request is no longer valid.');
    }
    if(user.lockedUntil&&user.lockedUntil>now) throw new ForbiddenException('Account temporarily locked. Try again later.');

    const expected = Buffer.from(challenge.tokenHash,'hex');
    const supplied = Buffer.from(this.hashStaffContactEmailCode(code),'hex');
    if(expected.length!==supplied.length||!timingSafeEqual(expected,supplied)) {
      const failures = user.mfaFailedCount+1;
      await this.prisma.user.update({
        where:{id:user.id},
        data:{mfaFailedCount:failures,...(failures>=5?{lockedUntil:new Date(Date.now()+15*60000)}:{})}
      });
      await this.audit(user.id,'STAFF_CONTACT_EMAIL_CODE_FAILED','USER',user.id,'FAILURE');
      throw new UnauthorizedException('Invalid or expired verification code.');
    }

    const continuationToken = randomBytes(32).toString('base64url');
    const continuationExpiresAt = new Date(now.getTime() + 30 * 60000);

    await this.prisma.$transaction(async tx=>{
      const consumed = await tx.authToken.updateMany({
        where:{id:challenge.id,purpose:'STAFF_CONTACT_EMAIL_VERIFICATION',consumedAt:null,expiresAt:{gt:now}},
        data:{consumedAt:now}
      });
      if(consumed.count!==1) throw new UnauthorizedException('Invalid or expired verification code.');

      await tx.user.update({
        where:{id:user.id},
        data:{
          personalEmailVerifiedAt:now,
          emailVerifiedAt:null,
          status:'PENDING_VERIFICATION',
          mfaFailedCount:0,
          lockedUntil:null
        }
      });
      await tx.auditLog.create({
        data:{
          actorUserId:user.id,action:'STAFF_CONTACT_EMAIL_VERIFIED',
          resource:'USER',resourceId:user.id,outcome:'SUCCESS',
          metadata:{assignedRoles:roleKeys}
        }
      });
      await tx.auditLog.create({
        data:{
          actorUserId:user.id,action:'STAFF_INVITATION_ACCEPTED',
          resource:'USER',resourceId:user.id,outcome:'SUCCESS',
          metadata:{assignedRoles:roleKeys,personalEmailVerified:true}
        }
      });

      await tx.authToken.create({
        data:{
          userId:user.id,
          purpose:'STAFF_PERSONAL_EMAIL_VERIFICATION',
          tokenHash:this.hashToken(continuationToken),
          expiresAt:continuationExpiresAt
        }
      });
    });

    return {
      verified:true,
      activated:false,
      continuationToken,
      continuationExpiresAt:continuationExpiresAt.toISOString(),
      companyEmailVerificationRequired:true,
      message:'Personal email verified. Your staff account remains pending until your company email inbox is verified.'
    };
  }

  async resendStaffContactEmail(challengeId:string) {
    const prior = await this.prisma.authToken.findFirst({
      where:{
        id:challengeId,purpose:'STAFF_CONTACT_EMAIL_VERIFICATION',
        createdAt:{gte:new Date(Date.now()-15*60000)}
      },
      include:{user:{include:{roles:{include:{role:true}}}}}
    });
    if(!prior) throw new BadRequestException('This verification request cannot be resent. Please contact an administrator for a new invitation.');

    const user = prior.user;
    const roleKeys = user.roles.map((item:any)=>item.role.key);
    const allowed = [
      'PLATFORM_ADMIN','FINANCE_ADMIN','SUPPORT_MANAGER','SUPPORT_AGENT',
      'MARKETING_ADMIN','EMAIL_ADMIN','INTELLIGENCE_ADMIN','TECHNICAL_ADMIN','READ_ONLY_ADMIN'
    ];
    if(user.status!=='PENDING_VERIFICATION'||user.emailVerifiedAt||!user.personalEmail||user.personalEmailVerifiedAt||!roleKeys.length||roleKeys.some((key:string)=>!allowed.includes(key))) {
      throw new BadRequestException('This staff verification request cannot be resent.');
    }
    return this.issueStaffContactEmailCode(user.id,user.personalEmail);
  }


  private escapeStaffEmailHtml(value: string): string {
    return value.replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[char] || char);
  }

  async startStaffCompanyEmailVerification(continuationToken: string) {
    if (!continuationToken || continuationToken.length < 32) {
      throw new UnauthorizedException('The staff verification session is invalid or expired.');
    }

    // DEMO must fail before credentials, mailbox operations, or codes are issued.
    if (this.mailboxes.providerKey !== 'ZOHO') {
      throw new ServiceUnavailableException({
        code: 'STAFF_MAILBOX_PROVIDER_UNAVAILABLE',
        message: 'Real staff mailbox provisioning is unavailable. Your account remains pending until the company mailbox provider is configured.',
      });
    }

    const now = new Date();
    const continuation = await this.prisma.authToken.findFirst({
      where: {
        purpose: 'STAFF_PERSONAL_EMAIL_VERIFICATION',
        tokenHash: this.hashToken(continuationToken),
        consumedAt: null,
        expiresAt: { gt: now },
      },
      include: {
        user: { include: { roles: { include: { role: true } } } },
      },
    });

    if (!continuation) {
      throw new UnauthorizedException('The staff verification session is invalid or expired.');
    }

    const user = continuation.user;
    const roleKeys = user.roles.map((item: any) => item.role.key);
    const allowed = [
      'PLATFORM_ADMIN',
      'FINANCE_ADMIN',
      'SUPPORT_MANAGER',
      'SUPPORT_AGENT',
      'MARKETING_ADMIN',
      'EMAIL_ADMIN',
      'INTELLIGENCE_ADMIN',
      'TECHNICAL_ADMIN',
      'READ_ONLY_ADMIN',
    ];

    if (
      user.status !== 'PENDING_VERIFICATION' ||
      user.emailVerifiedAt ||
      !user.personalEmail ||
      !user.personalEmailVerifiedAt ||
      !roleKeys.length ||
      roleKeys.some((key: string) => !allowed.includes(key))
    ) {
      throw new UnauthorizedException('This staff mailbox verification request is no longer valid.');
    }

    const recentChallenges = await this.prisma.authToken.count({
      where: {
        userId: user.id,
        purpose: 'STAFF_COMPANY_EMAIL_VERIFICATION',
        createdAt: { gte: new Date(now.getTime() - 15 * 60000) },
      },
    });

    if (recentChallenges >= 3) {
      throw new HttpException(
        'Too many company-email verification attempts. Please wait before trying again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const firstName = user.firstName?.trim() || 'TradeVanta';
    const lastName = user.lastName?.trim() || 'Staff';
    const displayName = `${firstName} ${lastName}`.trim();
    const temporaryPassword = randomBytes(24).toString('base64url');
    const mailboxLoginUrl =
      this.config.get<string>('STAFF_MAILBOX_LOGIN_URL') ||
      'https://mail.zoho.com/';

    // The provisioning service protects existing reservations and prevents
    // accidental duplicate mailbox creation after uncertain provider responses.
    const mailbox = await this.mailboxes.createMailbox(user.id, {
      email: user.email,
      firstName,
      lastName,
      displayName,
      initialPassword: temporaryPassword,
    });

    if (
      mailbox.provider !== 'ZOHO' ||
      mailbox.isDemo ||
      mailbox.email.trim().toLowerCase() !== user.email.toLowerCase() ||
      !mailbox.externalId ||
      !['ACTIVE', 'SUSPENDED'].includes(mailbox.status)
    ) {
      throw new ServiceUnavailableException(
        'The company mailbox could not be safely confirmed. Your staff account remains pending.',
      );
    }

    // Keep the mailbox inaccessible while rotating and handing over credentials.
    if (mailbox.status === 'ACTIVE') {
      await this.mailboxes.suspendMailbox(mailbox.externalId);
    }

    await this.mailboxes.resetMailboxPassword(
      mailbox.externalId,
      temporaryPassword,
    );

    const safeName = this.escapeStaffEmailHtml(displayName);
    const safeEmail = this.escapeStaffEmailHtml(user.email);
    const safeLoginUrl = this.escapeStaffEmailHtml(mailboxLoginUrl);

    // Credentials are sent only to the verified personal address.
    // They are never returned by this endpoint or written to the audit log.
    await this.mail.send(
      user.personalEmail,
      'Your TradeVanta company mailbox access',
      `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172033">
        <h2>Your company mailbox is ready</h2>
        <p>Hello ${safeName},</p>
        <p>Your TradeVanta company mailbox has been provisioned.</p>
        <p><strong>Company email:</strong> ${safeEmail}</p>
        <p><strong>Temporary password:</strong> ${this.escapeStaffEmailHtml(temporaryPassword)}</p>
        <p><strong>Mailbox sign-in:</strong> <a href="${safeLoginUrl}">${safeLoginUrl}</a></p>
        <p>This is a temporary password. You must change it when you first sign in.</p>
        <p>A separate verification code will be sent to your company mailbox. Your TradeVanta staff account will remain pending until that code is verified.</p>
        <p>If you did not initiate this process, contact your TradeVanta administrator.</p>
      </div>`,
      `Your TradeVanta company mailbox is ${user.email}. Temporary password: ${temporaryPassword}. Sign in at ${mailboxLoginUrl}. You must change this password at first login. A separate company-email verification code is required before your TradeVanta staff account can be activated.`,
    );

    // Only activate after successful delivery of the temporary credentials.
    await this.mailboxes.activateMailbox(mailbox.externalId);

    const confirmedMailbox = await this.mailboxes.getMailbox(
      mailbox.externalId,
    );

    if (
      !confirmedMailbox ||
      confirmedMailbox.provider !== 'ZOHO' ||
      confirmedMailbox.isDemo ||
      confirmedMailbox.status !== 'ACTIVE' ||
      confirmedMailbox.email.trim().toLowerCase() !== user.email.toLowerCase()
    ) {
      throw new ServiceUnavailableException(
        'The company mailbox activation could not be confirmed. Your TradeVanta staff account remains pending.',
      );
    }

    // A new company code invalidates all earlier unused company codes.
    await this.prisma.authToken.updateMany({
      where: {
        userId: user.id,
        purpose: 'STAFF_COMPANY_EMAIL_VERIFICATION',
        consumedAt: null,
      },
      data: { consumedAt: now },
    });

    const code = randomInt(0, 1000000).toString().padStart(6, '0');
    const challenge = await this.prisma.authToken.create({
      data: {
        userId: user.id,
        purpose: 'STAFF_COMPANY_EMAIL_VERIFICATION',
        tokenHash: this.hashStaffCompanyEmailCode(code),
        expiresAt: new Date(Date.now() + 5 * 60000),
      },
    });

    try {
      await this.mail.send(
        user.email,
        'Verify your TradeVanta company mailbox',
        `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172033">
          <h2>Verify your company mailbox</h2>
          <p>Enter this one-time code in your TradeVanta staff invitation page:</p>
          <p style="font-size:30px;font-weight:700;letter-spacing:8px">${code}</p>
          <p>This code expires in five minutes and can only be used once.</p>
          <p>Your TradeVanta staff account will remain pending until verification succeeds.</p>
        </div>`,
        `Your TradeVanta company mailbox verification code is ${code}. It expires in five minutes and can only be used once.`,
      );
    } catch {
      await this.prisma.authToken.updateMany({
        where: { id: challenge.id, consumedAt: null },
        data: { consumedAt: new Date() },
      });

      await this.audit(
        user.id,
        'STAFF_COMPANY_EMAIL_CODE_DELIVERY_FAILED',
        'USER',
        user.id,
        'FAILURE',
      );

      throw new ServiceUnavailableException({
        code: 'STAFF_COMPANY_EMAIL_DELIVERY_FAILED',
        message: 'The company verification code could not be delivered. Your staff account remains pending. Retry the mailbox verification process.',
      });
    }

    await this.audit(
      user.id,
      'STAFF_COMPANY_EMAIL_CODE_SENT',
      'USER',
      user.id,
      'SUCCESS',
      { provider: 'ZOHO', companyEmailVerificationRequired: true },
    );

    return {
      accepted: true,
      verificationRequired: true,
      challengeId: challenge.id,
      maskedEmail: this.maskedEmail(user.email),
      expiresIn: 300,
      message: 'Your company mailbox has been provisioned. Check your personal email for mailbox access details, then check your company inbox for the six-digit verification code.',
    };
  }


  async verifyStaffCompanyEmail(
    continuationToken: string,
    challengeId: string,
    code: string,
  ) {
    if (
      !continuationToken ||
      continuationToken.length < 32 ||
      !challengeId ||
      !/^\d{6}$/.test(code)
    ) {
      throw new UnauthorizedException('Invalid or expired company-email verification request.');
    }

    const now = new Date();

    const continuation = await this.prisma.authToken.findFirst({
      where: {
        purpose: 'STAFF_PERSONAL_EMAIL_VERIFICATION',
        tokenHash: this.hashToken(continuationToken),
        consumedAt: null,
        expiresAt: { gt: now },
      },
      include: {
        user: { include: { roles: { include: { role: true } } } },
      },
    });

    if (!continuation) {
      throw new UnauthorizedException('The staff verification session is invalid or expired.');
    }

    const user = continuation.user;

    const challenge = await this.prisma.authToken.findFirst({
      where: {
        id: challengeId,
        userId: user.id,
        purpose: 'STAFF_COMPANY_EMAIL_VERIFICATION',
        consumedAt: null,
        expiresAt: { gt: now },
      },
    });

    if (!challenge) {
      throw new UnauthorizedException('Invalid or expired company-email verification code.');
    }

    const roleKeys = user.roles.map((item: any) => item.role.key);
    const allowed = [
      'PLATFORM_ADMIN',
      'FINANCE_ADMIN',
      'SUPPORT_MANAGER',
      'SUPPORT_AGENT',
      'MARKETING_ADMIN',
      'EMAIL_ADMIN',
      'INTELLIGENCE_ADMIN',
      'TECHNICAL_ADMIN',
      'READ_ONLY_ADMIN',
    ];

    if (
      user.status !== 'PENDING_VERIFICATION' ||
      user.emailVerifiedAt ||
      !user.personalEmail ||
      !user.personalEmailVerifiedAt ||
      !roleKeys.length ||
      roleKeys.some((key: string) => !allowed.includes(key))
    ) {
      throw new UnauthorizedException('This staff verification request is no longer valid.');
    }

    if (user.lockedUntil && user.lockedUntil > now) {
      throw new ForbiddenException('Account temporarily locked. Try again later.');
    }

    const expected = Buffer.from(challenge.tokenHash, 'hex');
    const supplied = Buffer.from(this.hashStaffCompanyEmailCode(code), 'hex');

    if (
      expected.length !== supplied.length ||
      !timingSafeEqual(expected, supplied)
    ) {
      const failures = user.mfaFailedCount + 1;

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          mfaFailedCount: { increment: 1 },
          ...(failures >= 5
            ? { lockedUntil: new Date(Date.now() + 15 * 60000) }
            : {}),
        },
      });

      await this.audit(
        user.id,
        'STAFF_COMPANY_EMAIL_CODE_FAILED',
        'USER',
        user.id,
        'FAILURE',
      );

      throw new UnauthorizedException('Invalid or expired company-email verification code.');
    }

    const mailbox = await this.prisma.staffMailbox.findUnique({
      where: { userId: user.id },
    });

    if (
      !mailbox ||
      mailbox.provider !== 'ZOHO' ||
      mailbox.isDemo ||
      mailbox.status !== 'ACTIVE' ||
      !mailbox.externalId ||
      mailbox.email.trim().toLowerCase() !== user.email.toLowerCase() ||
      mailbox.emailVerifiedAt
    ) {
      throw new ServiceUnavailableException(
        'The company mailbox is not in a verifiable state. Your staff account remains pending.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      const consumedChallenge = await tx.authToken.updateMany({
        where: {
          id: challenge.id,
          userId: user.id,
          purpose: 'STAFF_COMPANY_EMAIL_VERIFICATION',
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });

      const consumedContinuation = await tx.authToken.updateMany({
        where: {
          id: continuation.id,
          userId: user.id,
          purpose: 'STAFF_PERSONAL_EMAIL_VERIFICATION',
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });

      if (
        consumedChallenge.count !== 1 ||
        consumedContinuation.count !== 1
      ) {
        throw new UnauthorizedException(
          'The staff verification session has already been used or expired.',
        );
      }

      const verifiedMailbox = await tx.staffMailbox.updateMany({
        where: {
          id: mailbox.id,
          userId: user.id,
          provider: 'ZOHO',
          isDemo: false,
          status: 'ACTIVE',
          email: user.email,
          emailVerifiedAt: null,
          externalId: { not: null },
        },
        data: { emailVerifiedAt: now },
      });

      if (verifiedMailbox.count !== 1) {
        throw new UnauthorizedException(
          'The company mailbox verification state has changed. Please retry.',
        );
      }

      const activatedUser = await tx.user.updateMany({
        where: {
          id: user.id,
          status: 'PENDING_VERIFICATION',
          emailVerifiedAt: null,
          personalEmailVerifiedAt: { not: null },
        },
        data: {
          emailVerifiedAt: now,
          status: 'ACTIVE',
          mfaFailedCount: 0,
          lockedUntil: null,
        },
      });

      if (activatedUser.count !== 1) {
        throw new UnauthorizedException(
          'The staff account state has changed. Please contact an administrator.',
        );
      }

      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: 'STAFF_COMPANY_EMAIL_VERIFIED',
          resource: 'USER',
          resourceId: user.id,
          outcome: 'SUCCESS',
          metadata: {
            provider: 'ZOHO',
            personalEmailVerified: true,
            companyEmailVerified: true,
            assignedRoles: roleKeys,
          },
        },
      });
    });

    return {
      verified: true,
      activated: true,
      message: 'Your company email has been verified and your staff account is now active. You can sign in to the TradeVanta Admin Portal.',
    };
  }

  async audit(actorUserId:string,action:string,resource:string,resourceId:string,outcome:any='SUCCESS',metadata:any={}) { await this.prisma.auditLog.create({data:{actorUserId,action,resource,resourceId,outcome,metadata}}); }
  me(userId:string) { return this.prisma.user.findUnique({where:{id:userId},select:{id:true,email:true,firstName:true,lastName:true,status:true,emailVerifiedAt:true,mfaEnabled:true,mustChangePassword:true,roles:{include:{role:{select:{key:true,name:true}}}}}}); }
}
