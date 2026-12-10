import { Body, Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Request, Response } from 'express';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { CurrentUser } from '../common/current-user.decorator';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { EmailDto, LoginDto, RegisterDto, ResetPasswordDto, TokenDto, MfaCodeDto, MfaLoginDto } from './dto';
@Controller('auth')
export class AuthController {
 constructor(private auth:AuthService,private config:ConfigService){}
 private cookie(res:Response,token:string){res.cookie('tv_refresh',token,{httpOnly:true,secure:this.config.get('COOKIE_SECURE')==='true'||this.config.get('NODE_ENV')==='production',sameSite:'lax',path:'/api/v1/auth',maxAge:Number(this.config.get('REFRESH_TOKEN_TTL_DAYS')??30)*86400000});}
 private meta(req:Request){return {userAgent:req.headers['user-agent'],ipAddress:req.ip};}
 @Post('register') register(@Body() d:RegisterDto){return this.auth.register(d);}
 @Post('login') async login(@Body() d:LoginDto,@Req() req:Request,@Res({passthrough:true}) res:Response){const out:any=await this.auth.login(d,this.meta(req)); if(out.refreshToken){this.cookie(res,out.refreshToken);delete out.refreshToken;} return out;}
 @Post('mfa/challenge') async mfa(@Body() d:MfaLoginDto,@Req() req:Request,@Res({passthrough:true}) res:Response){const out:any=await this.auth.completeMfa(d.challengeToken,d.code,this.meta(req));this.cookie(res,out.refreshToken);delete out.refreshToken;return out;}
 @Post('refresh') async refresh(@Req() req:Request,@Res({passthrough:true}) res:Response){const out:any=await this.auth.refresh((req as any).cookies?.tv_refresh,this.meta(req));this.cookie(res,out.refreshToken);delete out.refreshToken;return out;}
 @Post('logout') async logout(@Req() req:Request,@Res({passthrough:true}) res:Response){const out=await this.auth.logout((req as any).cookies?.tv_refresh);res.clearCookie('tv_refresh',{path:'/api/v1/auth'});return out;}
 @Post('verify-email') verify(@Body() d:TokenDto){return this.auth.verifyEmail(d.token);}
 @Post('resend-verification') resend(@Body() d:EmailDto){return this.auth.resendVerification(d.email);}
 @Post('forgot-password') forgot(@Body() d:EmailDto){return this.auth.forgotPassword(d.email);}
 @Post('reset-password') reset(@Body() d:ResetPasswordDto){return this.auth.resetPassword(d.token,d.password);}
 @UseGuards(JwtAuthGuard) @Post('logout-all') logoutAll(@CurrentUser() u:any){return this.auth.logoutAll(u.sub);}
 @UseGuards(JwtAuthGuard) @Post('mfa/setup') setup(@CurrentUser() u:any){return this.auth.setupMfa(u.sub);}
 @UseGuards(JwtAuthGuard) @Post('mfa/verify-setup') verifySetup(@CurrentUser() u:any,@Body() d:MfaCodeDto){return this.auth.verifyMfaSetup(u.sub,d.code);}
 @UseGuards(JwtAuthGuard) @Post('mfa/disable') disable(@CurrentUser() u:any,@Body() d:MfaCodeDto){return this.auth.disableMfa(u.sub,d.code);}
 @UseGuards(JwtAuthGuard) @Get('me') me(@CurrentUser() u:any){return this.auth.me(u.sub);}
}
