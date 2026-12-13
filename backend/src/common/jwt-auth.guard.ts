import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from './prisma.service';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private jwt: JwtService,
    private config: ConfigService,
    private prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const header = req.headers.authorization as string | undefined;

    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException();
    }

    try {
      const payload: any = await this.jwt.verifyAsync(header.slice(7), {
        secret: this.config.getOrThrow('JWT_ACCESS_SECRET'),
      });

      if (!payload.sid) throw new Error('Session missing');

      const session = await this.prisma.authSession.findUnique({
        where: { id: payload.sid },
        include: {
          user: {
            include: { roles: { include: { role: true } } },
          },
        },
      });

      if (
        !session ||
        session.revokedAt ||
        session.expiresAt <= new Date() ||
        session.user.status !== 'ACTIVE'
      ) {
        throw new Error('Session revoked');
      }

      const roleKeys = session.user.roles.map(
        (membership: any) => membership.role.key,
      );
      const superAdmin = roleKeys.includes('SUPER_ADMIN');
      const privileged = roleKeys.some(
        (role: string) => role !== 'SUBSCRIBER',
      );

      const route = String(req.route?.path ?? req.path ?? '');
      const mfaBootstrap =
        superAdmin &&
        (route.endsWith('mfa/setup') ||
          route.endsWith('mfa/verify-setup'));

      if (
        privileged &&
        superAdmin &&
        (!session.user.mfaEnabled || payload.mfaMethod !== 'authenticator') &&
        !mfaBootstrap
      ) {
        throw new Error('Super Admin authenticator MFA is required');
      }

      if (
        privileged &&
        !superAdmin &&
        !['email', 'authenticator'].includes(payload.mfaMethod) &&
        !mfaBootstrap
      ) {
        throw new Error('Staff email verification is required');
      }

      if (session.user.mustChangePassword) {
        const requestPath = String(req.originalUrl ?? '').split('?')[0];
        const isPasswordChange =
          req.method === 'POST' &&
          requestPath.endsWith('/auth/change-password');

        if (!isPasswordChange) {
          throw new ForbiddenException(
            'You must change your password before accessing the administrator workspace.',
          );
        }
      }

      req.user = payload;
      return true;
    } catch (error) {
      if (error instanceof ForbiddenException) throw error;
      throw new UnauthorizedException('Invalid, expired or revoked session');
    }
  }
}
