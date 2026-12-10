import { Prisma, PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const prisma = new PrismaClient();

function promptHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
      reject(new Error('A private interactive terminal is required.'));
      return;
    }

    output.write(question);
    let value = '';

    const cleanup = () => {
      process.stdin.removeListener('data', onData);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      output.write('\n');
    };

    const onData = (chunk: Buffer | string) => {
      for (const char of chunk.toString()) {
        if (char === '\u0003') {
          cleanup();
          reject(new Error('Recovery cancelled.'));
          return;
        }
        if (char === '\r' || char === '\n') {
          cleanup();
          resolve(value);
          return;
        }
        if (char === '\u007f' || char === '\b') {
          value = value.slice(0, -1);
          continue;
        }
        if (char >= ' ') value += char;
      }
    };

    process.stdin.setRawMode(true);
    process.stdin.setEncoding('utf8');
    process.stdin.resume();
    process.stdin.on('data', onData);
  });
}

async function main() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error('Run this script directly in an interactive terminal.');
  }

  const rl = createInterface({ input, output });
  let email = '';

  try {
    email = (await rl.question('Existing Super Admin email: ')).trim().toLowerCase();
  } finally {
    rl.close();
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('A valid email address is required.');
  }

  const account = await prisma.user.findUnique({
    where: { email },
    include: { roles: { include: { role: true } } },
  });

  if (!account) throw new Error('Account not found.');
  if (account.status !== 'ACTIVE' || !account.emailVerifiedAt) {
    throw new Error('Account must be active and email-verified.');
  }

  const superAdminRole = account.roles.find(
    (assignment) => assignment.role.key === 'SUPER_ADMIN',
  )?.role;

  if (!superAdminRole) throw new Error('This account is not a Super Admin.');
  if (!account.mfaEnabled || !account.mfaSecretEncrypted) {
    throw new Error('Authenticator MFA is not currently configured. No reset is needed.');
  }

  const totalSuperAdmins = await prisma.userRole.count({
    where: { roleId: superAdminRole.id },
  });

  if (totalSuperAdmins !== 1) {
    throw new Error('Recovery requires exactly one assigned Super Admin. No changes made.');
  }

  const password = await promptHidden('Current account password (input hidden): ');
  if (!await bcrypt.compare(password, account.passwordHash)) {
    throw new Error('Password verification failed. No changes made.');
  }

  console.log('\nVerified: active, email-verified, sole Super Admin account.');
  console.log('This operation will reset authenticator enrollment and revoke all sessions.');
  console.log('It will NOT change the password, role, permissions, or account status.');

  const confirmation = await promptHidden(
    'Type RESET SUPER ADMIN AUTHENTICATOR to continue: ',
  );

  if (confirmation !== 'RESET SUPER ADMIN AUTHENTICATOR') {
    throw new Error('Confirmation did not match. No changes made.');
  }

  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(782341908)`;

    const current = await tx.user.findUnique({
      where: { id: account.id },
      include: { roles: { include: { role: true } } },
    });

    if (
      !current ||
      current.status !== 'ACTIVE' ||
      !current.emailVerifiedAt ||
      !current.mfaEnabled ||
      !current.mfaSecretEncrypted ||
      !current.roles.some((assignment) => assignment.role.key === 'SUPER_ADMIN')
    ) {
      throw new Error('Account state changed. Recovery aborted.');
    }

    const role = await tx.role.findUnique({ where: { key: 'SUPER_ADMIN' } });
    if (!role) throw new Error('SUPER_ADMIN role no longer exists.');

    const adminCount = await tx.userRole.count({ where: { roleId: role.id } });
    if (adminCount !== 1) {
      throw new Error('Super Admin assignment count changed. Recovery aborted.');
    }

    const now = new Date();

    const sessions = await tx.authSession.updateMany({
      where: { userId: current.id, revokedAt: null },
      data: { revokedAt: now },
    });

    const challenges = await tx.authToken.updateMany({
      where: {
        userId: current.id,
        purpose: { in: ['MFA_CHALLENGE', 'EMAIL_OTP_CHALLENGE'] },
        consumedAt: null,
      },
      data: { consumedAt: now },
    });

    await tx.user.update({
      where: { id: current.id },
      data: {
        mfaEnabled: false,
        mfaSecretEncrypted: null,
        mfaFailedCount: 0,
      },
    });

    await tx.auditLog.create({
      data: {
        actorUserId: null,
        action: 'SUPER_ADMIN_MFA_RECOVERY_RESET',
        resource: 'USER',
        resourceId: current.id,
        metadata: {
          method: 'local_cli_password_verified',
          sessionsRevoked: sessions.count,
          challengesInvalidated: challenges.count,
          passwordChanged: false,
          roleChanged: false,
        },
      },
    });

    return {
      sessionsRevoked: sessions.count,
      challengesInvalidated: challenges.count,
    };
  }, {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
  });

  console.log('\nAuthenticator recovery reset completed.');
  console.log(`Sessions revoked: ${result.sessionsRevoked}`);
  console.log(`Outstanding MFA challenges invalidated: ${result.challengesInvalidated}`);
  console.log('Sign in through the private Admin Portal and immediately enroll a new authenticator.');
}

main()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'Unknown recovery error';
    console.error(`\nRecovery stopped: ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
