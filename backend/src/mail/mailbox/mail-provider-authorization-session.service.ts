import {
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { PrismaService } from '../../common/prisma.service';

const IDENTIFIER_PATTERN = /^[A-Za-z0-9._-]{1,100}$/;
const STATE_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const PKCE_CHALLENGE_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const SCOPE_PATTERN = /^[A-Za-z0-9._:-]{1,100}$/;
const DEFAULT_TTL_SECONDS = 600;
const MAX_TTL_SECONDS = 900;

export interface CreateMailProviderAuthorizationSessionOptions {
  pkceChallenge?: string;
  pkceMethod?: 'S256';
  requestedScopes?: string[];
  ttlSeconds?: number;
}

export interface CreatedMailProviderAuthorizationSession {
  id: string;
  providerKey: string;
  state: string;
  status: string;
  expiresAt: Date;
  pkceEnabled: boolean;
  requestedScopes: string[];
}

@Injectable()
export class MailProviderAuthorizationSessionService {
  constructor(private readonly prisma: PrismaService) {}

  private validateIdentifier(value: string, label: string): void {
    if (typeof value !== 'string' || !IDENTIFIER_PATTERN.test(value)) {
      throw new BadRequestException(`${label} is invalid.`);
    }
  }

  private hashState(state: string): string {
    return createHash('sha256').update(state, 'utf8').digest('hex');
  }

  private validStateHash(storedHash: string, suppliedHash: string): boolean {
    if (
      typeof storedHash !== 'string' ||
      !/^[a-f0-9]{64}$/i.test(storedHash) ||
      !/^[a-f0-9]{64}$/i.test(suppliedHash)
    ) {
      return false;
    }

    const stored = Buffer.from(storedHash, 'hex');
    const supplied = Buffer.from(suppliedHash, 'hex');
    return timingSafeEqual(stored, supplied);
  }

  async createSession(
    providerKey: string,
    actorUserId: string,
    options: CreateMailProviderAuthorizationSessionOptions = {},
  ): Promise<CreatedMailProviderAuthorizationSession> {
    this.validateIdentifier(providerKey, 'Provider key');
    this.validateIdentifier(actorUserId, 'Actor');

    const ttlSeconds = options.ttlSeconds ?? DEFAULT_TTL_SECONDS;
    if (
      !Number.isInteger(ttlSeconds) ||
      ttlSeconds < 60 ||
      ttlSeconds > MAX_TTL_SECONDS
    ) {
      throw new BadRequestException(
        'Authorization session lifetime must be between 60 and 900 seconds.',
      );
    }

    if (
      options.pkceChallenge !== undefined &&
      (!PKCE_CHALLENGE_PATTERN.test(options.pkceChallenge) ||
        options.pkceMethod !== 'S256')
    ) {
      throw new BadRequestException('A valid S256 PKCE challenge is required.');
    }

    if (
      options.pkceMethod !== undefined &&
      (options.pkceMethod !== 'S256' || options.pkceChallenge === undefined)
    ) {
      throw new BadRequestException(
        'A valid S256 PKCE challenge is required when a PKCE method is supplied.',
      );
    }

    if (
      options.requestedScopes !== undefined &&
      (!Array.isArray(options.requestedScopes) ||
        options.requestedScopes.length > 50 ||
        options.requestedScopes.some(
          (scope) =>
            typeof scope !== 'string' || !SCOPE_PATTERN.test(scope),
        ) ||
        new Set(options.requestedScopes).size !== options.requestedScopes.length)
    ) {
      throw new BadRequestException('Requested authorization scopes are invalid.');
    }

    const state = randomBytes(32).toString('base64url');
    const stateHash = this.hashState(state);
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    const requestedScopes = options.requestedScopes ?? [];

    return this.prisma.$transaction(async (tx) => {
      const record = await tx.mailProviderAuthorizationSession.create({
        data: {
          providerKey,
          stateHash,
          status: 'PENDING',
          pkceChallenge: options.pkceChallenge ?? null,
          pkceMethod: options.pkceChallenge ? 'S256' : null,
          requestedScopes,
          expiresAt,
          createdBy: actorUserId,
        },
        select: {
          id: true,
          providerKey: true,
          status: true,
          expiresAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId,
          action: 'MAIL_PROVIDER_AUTHORIZATION_SESSION_CREATED',
          resource: 'MAIL_PROVIDER_AUTHORIZATION_SESSION',
          resourceId: record.id,
          outcome: 'SUCCESS',
          metadata: {
            providerKey,
            expiresAt: record.expiresAt.toISOString(),
            pkceEnabled: Boolean(options.pkceChallenge),
            scopeCount: requestedScopes.length,
          },
        },
      });

      return {
        ...record,
        state,
        pkceEnabled: Boolean(options.pkceChallenge),
        requestedScopes,
      };
    });
  }

  async consumeSession(
    state: string,
    providerKey: string,
    actorUserId: string,
  ): Promise<{ id: string; providerKey: string; consumedAt: Date }> {
    this.validateIdentifier(providerKey, 'Provider key');
    this.validateIdentifier(actorUserId, 'Actor');

    if (typeof state !== 'string' || !STATE_PATTERN.test(state)) {
      throw new BadRequestException(
        'Authorization session is invalid, expired or already used.',
      );
    }

    const suppliedHash = this.hashState(state);
    const session = await this.prisma.mailProviderAuthorizationSession.findUnique({
      where: { stateHash: suppliedHash },
      select: {
        id: true,
        providerKey: true,
        stateHash: true,
        status: true,
        createdBy: true,
        expiresAt: true,
        consumedAt: true,
        revokedAt: true,
      },
    });

    const now = new Date();
    if (
      !session ||
      !this.validStateHash(session.stateHash, suppliedHash) ||
      session.providerKey !== providerKey ||
      session.createdBy !== actorUserId ||
      session.status !== 'PENDING' ||
      session.consumedAt !== null ||
      session.revokedAt !== null ||
      session.expiresAt <= now
    ) {
      throw new BadRequestException(
        'Authorization session is invalid, expired or already used.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const consumedAt = new Date();
      const updated = await tx.mailProviderAuthorizationSession.updateMany({
        where: {
          id: session.id,
          providerKey,
          createdBy: actorUserId,
          status: 'PENDING',
          consumedAt: null,
          revokedAt: null,
          expiresAt: { gt: consumedAt },
        },
        data: {
          status: 'CONSUMED',
          consumedAt,
        },
      });

      if (updated.count !== 1) {
        throw new BadRequestException(
          'Authorization session is invalid, expired or already used.',
        );
      }

      await tx.auditLog.create({
        data: {
          actorUserId,
          action: 'MAIL_PROVIDER_AUTHORIZATION_SESSION_CONSUMED',
          resource: 'MAIL_PROVIDER_AUTHORIZATION_SESSION',
          resourceId: session.id,
          outcome: 'SUCCESS',
          metadata: { providerKey },
        },
      });

      return { id: session.id, providerKey, consumedAt };
    });
  }

  async revokeSession(
    sessionId: string,
    providerKey: string,
    actorUserId: string,
  ): Promise<{ revoked: boolean }> {
    this.validateIdentifier(sessionId, 'Session');
    this.validateIdentifier(providerKey, 'Provider key');
    this.validateIdentifier(actorUserId, 'Actor');

    return this.prisma.$transaction(async (tx) => {
      const revokedAt = new Date();
      const result = await tx.mailProviderAuthorizationSession.updateMany({
        where: {
          id: sessionId,
          providerKey,
          createdBy: actorUserId,
          status: 'PENDING',
          consumedAt: null,
          revokedAt: null,
          expiresAt: { gt: revokedAt },
        },
        data: {
          status: 'REVOKED',
          revokedAt,
        },
      });

      if (result.count === 1) {
        await tx.auditLog.create({
          data: {
            actorUserId,
            action: 'MAIL_PROVIDER_AUTHORIZATION_SESSION_REVOKED',
            resource: 'MAIL_PROVIDER_AUTHORIZATION_SESSION',
            resourceId: sessionId,
            outcome: 'SUCCESS',
            metadata: { providerKey },
          },
        });
      }

      return { revoked: result.count === 1 };
    });
  }
}
