import {
  BadRequestException,
  ConflictException,
  Controller,
  Post,
  Body,
  Param,
  UseGuards,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'crypto';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../common/prisma.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PermissionsGuard } from '../common/permissions.guard';
import { RequirePermissions } from '../common/permissions.guard';
import { CurrentUser } from '../common/current-user.decorator';
import { MailService } from '../mail/mail.service';
import { CreateStaffInvitationDto } from './staff-invitation.dto';

const STAFF_ROLES = [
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


@Controller('admin/staff/invitations')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions('admin.staff.manage')
export class StaffInvitationsController {
  constructor(
    private prisma: PrismaService,
    private mail: MailService,
    private config: ConfigService,
  ) {}

  @Post()
  async createInvitation(
    @Body() dto: CreateStaffInvitationDto,
    @CurrentUser() actor: any,
  ) {
    const personalEmail = dto.personalEmail.trim().toLowerCase();
    const roleKey = dto.roleKey.trim().toUpperCase();
    const domain = this.config.get<string>('ZOHO_MAIL_DOMAIN')?.trim().toLowerCase();

    if (!domain || !/^[a-z0-9.-]+$/.test(domain)) {
      throw new ServiceUnavailableException(
        'The company email domain is not configured correctly.',
      );
    }

    const namePart = [dto.firstName, dto.lastName]
      .filter(Boolean)
      .join('.')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '') || 'staff';

    let email = `${namePart}@${domain}`;
    let suffix = 1;

    while (await this.prisma.user.findUnique({ where: { email } })) {
      suffix += 1;
      email = `${namePart}${suffix}@${domain}`;
    }

    if (!STAFF_ROLES.includes(roleKey)) {
      throw new BadRequestException('Select an approved staff role. Subscriber and Super Administrator roles cannot be assigned through invitations.');
    }

    const role = await this.prisma.role.findUnique({ where: { key: roleKey } });
    if (!role) {
      throw new BadRequestException('The selected staff role does not exist.');
    }

    if (await this.prisma.user.findFirst({
      where: { personalEmail },
      select: { id: true },
    })) {
      throw new ConflictException(
        'This personal email address is already associated with an account.',
      );
    }

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const placeholderPassword = await bcrypt.hash(randomBytes(48).toString('hex'), 12);
    const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email,
          personalEmail,
          passwordHash: placeholderPassword,
          firstName: dto.firstName?.trim() || null,
          lastName: dto.lastName?.trim() || null,
          status: 'PENDING_VERIFICATION',
          roles: {
            create: {
              roleId: role.id,
              assignedBy: actor.sub,
            },
          },
        },
      });

      await tx.authToken.create({
        data: {
          userId: created.id,
          purpose: 'STAFF_INVITATION',
          tokenHash,
          expiresAt,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: actor.sub,
          action: 'STAFF_INVITATION_ISSUED',
          resource: 'USER',
          resourceId: created.id,
          outcome: 'SUCCESS',
          metadata: {
            companyEmail: email,
            personalEmail,
            roleKey,
            expiresAt: expiresAt.toISOString(),
          },
        },
      });

      return created;
    });

    const appUrl = this.config.get<string>('APP_WEB_URL');
    if (!appUrl) {
      await this.prisma.authToken.updateMany({
        where: { tokenHash, consumedAt: null },
        data: { consumedAt: new Date() },
      });
      throw new ServiceUnavailableException('The administrator portal URL is not configured.');
    }

    const invitationUrl =
      `${appUrl.replace(/\/$/, '')}/admin-portal/accept-invitation?token=${encodeURIComponent(rawToken)}`;

    const safeName = (dto.firstName || 'there')
      .replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
      })[c] || '');

    try {
      if (
        this.config.get('NODE_ENV') !== 'production' &&
        this.config.get('MAIL_MODE') === 'console'
      ) {
        console.info(
          `[DEV EMAIL: STAFF_INVITATION] to=${personalEmail} url=${invitationUrl} expiresIn=72h`,
        );
      } else {
        await this.mail.send(
        personalEmail,
        'Your TradeVanta staff invitation',
        `<p>Hello ${safeName},</p>
         <p>You have been invited to join the TradeVanta administrator team as <strong>${role.name}</strong>.</p>
         <p>Your assigned company email address will be <strong>${email}</strong>.</p>
         <p><a href="${invitationUrl}">Accept your staff invitation</a></p>
         <p>This link expires in 72 hours and can only be used once. If you were not expecting this invitation, you can ignore this email.</p>`,
        `Hello ${dto.firstName || 'there'},\n\nYou have been invited to join TradeVanta as ${role.name}.\n\nAccept your invitation: ${invitationUrl}\n\nThis link expires in 72 hours and can only be used once.`,
        );
      }
    } catch {
      await this.prisma.$transaction([
        this.prisma.authToken.updateMany({
          where: { tokenHash, consumedAt: null },
          data: { consumedAt: new Date() },
        }),
        this.prisma.auditLog.create({
          data: {
            actorUserId: actor.sub,
            action: 'STAFF_INVITATION_DELIVERY_FAILED',
            resource: 'USER',
            resourceId: user.id,
            outcome: 'FAILURE',
            metadata: { email, roleKey },
          },
        }),
      ]);
      throw new ServiceUnavailableException(
        'The staff account was created, but invitation email delivery failed. Configure VantaMail and resend the invitation.',
      );
    }

    return {
      invited: true,
      staffUserId: user.id,
      email,
      personalEmail,
      role: roleKey,
      expiresAt,
      message:
        this.config.get('NODE_ENV') !== 'production' &&
        this.config.get('MAIL_MODE') === 'console'
          ? 'Development invitation link written to the backend console.'
          : 'Staff invitation email sent.',
    };
  }

  @Post(':userId/resend')
  async resendInvitation(
    @Param('userId') userId: string,
    @CurrentUser() actor: any,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { roles: { include: { role: true } } },
    });

    if (!user) {
      throw new ConflictException('Staff account not found.');
    }

    if (!user.personalEmail) {
      throw new BadRequestException(
        'This staff account has no personal email address for invitation delivery.',
      );
    }

    const roleKeys = user.roles.map((item) => item.role.key);
    if (
      user.status !== 'PENDING_VERIFICATION' ||
      user.emailVerifiedAt ||
      roleKeys.length === 0 ||
      roleKeys.some((key) => !STAFF_ROLES.includes(key))
    ) {
      throw new BadRequestException(
        'Only pending, unverified staff accounts with approved staff roles can receive a new invitation.',
      );
    }

    const appUrl = this.config.get<string>('APP_WEB_URL');
    if (!appUrl) {
      throw new ServiceUnavailableException(
        'The administrator portal URL is not configured.',
      );
    }

    const devConsoleMail =
      this.config.get('NODE_ENV') !== 'production' &&
      this.config.get('MAIL_MODE') === 'console';

    if (!devConsoleMail) {
      const sender = await this.prisma.mailSender.findFirst({
        where: { isDefault: true, verifiedAt: { not: null } },
        select: { id: true },
      });
      if (!sender || !process.env.RESEND_API_KEY) {
        throw new ServiceUnavailableException(
          'A verified default VantaMail sender and email provider configuration are required.',
        );
      }
    }

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);

    const token = await this.prisma.$transaction(async (tx) => {
      await tx.authToken.updateMany({
        where: {
          userId,
          purpose: 'STAFF_INVITATION',
          consumedAt: null,
        },
        data: { consumedAt: new Date() },
      });

      const created = await tx.authToken.create({
        data: {
          userId,
          purpose: 'STAFF_INVITATION',
          tokenHash,
          expiresAt,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: actor.sub,
          action: 'STAFF_INVITATION_RESENT',
          resource: 'USER',
          resourceId: userId,
          outcome: 'SUCCESS',
          metadata: {
            companyEmail: user.email,
            personalEmail: user.personalEmail,
            roleKeys,
            expiresAt: expiresAt.toISOString(),
          },
        },
      });

      return created;
    });

    const invitationUrl =
      `${appUrl.replace(/\/+$/, '')}/admin-portal/accept-invitation?token=${encodeURIComponent(rawToken)}`;

    const firstName = user.firstName || 'there';
    const safeName = firstName.replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[c] || '');

    try {
      if (devConsoleMail) {
        console.info(
          `[DEV EMAIL: STAFF_INVITATION_RESENT] to=${user.personalEmail} url=${invitationUrl} expiresIn=72h`,
        );
      } else {
        await this.mail.send(
        user.personalEmail,
        'Your new TradeVanta staff invitation',
        `<p>Hello ${safeName},</p>
         <p>Your TradeVanta staff invitation has been renewed.</p>
         <p>Your assigned company email address is <strong>${user.email}</strong>.</p>
         <p><a href="${invitationUrl}">Accept your staff invitation</a></p>
         <p>This single-use link expires in 72 hours. Any previous invitation link is no longer valid.</p>`,
        `Hello ${firstName},\n\nYour TradeVanta staff invitation has been renewed.\nAccept it here: ${invitationUrl}\n\nThis single-use link expires in 72 hours.`,
        );
      }
    } catch {
      await this.prisma.$transaction([
        this.prisma.authToken.updateMany({
          where: { id: token.id, consumedAt: null },
          data: { consumedAt: new Date() },
        }),
        this.prisma.auditLog.create({
          data: {
            actorUserId: actor.sub,
            action: 'STAFF_INVITATION_RESEND_FAILED',
            resource: 'USER',
            resourceId: userId,
            outcome: 'FAILURE',
            metadata: {
              companyEmail: user.email,
              personalEmail: user.personalEmail,
              roleKeys,
            },
          },
        }),
      ]);

      throw new ServiceUnavailableException(
        'The renewed invitation could not be delivered. Check VantaMail before trying again.',
      );
    }

    return {
      resent: true,
      staffUserId: userId,
      email: user.email,
      personalEmail: user.personalEmail,
      expiresAt,
      message: 'A new staff invitation email was sent. Previous invitation links are invalid.',
    };
  }


}
