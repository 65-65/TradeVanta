import { Prisma, PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const prisma = new PrismaClient();

function promptHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
      reject(new Error('A private interactive terminal is required. Run this command directly in the Codespaces terminal.'));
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
      const text = chunk.toString();

      for (const char of text) {
        if (char === '\u0003') {
          cleanup();
          reject(new Error('Bootstrap cancelled.'));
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
    throw new Error('Run this bootstrap directly in an interactive terminal.');
  }

  const rl = createInterface({ input, output });

  let email = '';
  let firstName = '';
  let lastName = '';
  let confirmation = '';

  try {
    email = (await rl.question('Super Admin email: ')).trim().toLowerCase();
    firstName = (await rl.question('First name: ')).trim();
    lastName = (await rl.question('Last name: ')).trim();
    confirmation = (await rl.question('Type BOOTSTRAP FIRST SUPER ADMIN to continue: ')).trim();
  } finally {
    rl.close();
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('A valid email address is required.');
  }

  if (!firstName || !lastName) {
    throw new Error('First and last names are required.');
  }

  if (confirmation !== 'BOOTSTRAP FIRST SUPER ADMIN') {
    throw new Error('Confirmation phrase did not match. No account was created.');
  }

  const password = await promptHidden('New password (input hidden): ');
  const passwordConfirmation = await promptHidden('Confirm password (input hidden): ');

  if (password !== passwordConfirmation) {
    throw new Error('Passwords do not match.');
  }

  if (
    password.length < 16 ||
    !/[a-z]/.test(password) ||
    !/[A-Z]/.test(password) ||
    !/[0-9]/.test(password) ||
    !/[^A-Za-z0-9]/.test(password)
  ) {
    throw new Error('Password must be at least 16 characters and include lowercase, uppercase, number and symbol characters.');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const result = await prisma.$transaction(async (tx) => {
    // Serialize bootstrap attempts so two concurrent runs cannot create two first admins.
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(782341908)`;

    const role = await tx.role.findUnique({ where: { key: 'SUPER_ADMIN' } });
    if (!role) throw new Error('SUPER_ADMIN role not found. Do not run the full seed; inspect role provisioning first.');

    const existingAdmin = await tx.userRole.count({ where: { roleId: role.id } });
    if (existingAdmin !== 0) {
      throw new Error('A SUPER_ADMIN assignment already exists. One-time bootstrap is permanently closed.');
    }

    const existingUser = await tx.user.findUnique({ where: { email } });
    if (existingUser) throw new Error('That email already belongs to an account. No account was created.');

    // Ensure the first Super Admin receives every permission currently defined.
    const allPermissions = await tx.permission.findMany({ select: { id: true } });
    if (allPermissions.length === 0) throw new Error('No permissions exist. Bootstrap aborted.');

    await tx.rolePermission.createMany({
      data: allPermissions.map((permission) => ({
        roleId: role.id,
        permissionId: permission.id,
      })),
      skipDuplicates: true,
    });

    const now = new Date();
    const user = await tx.user.create({
      data: {
        email,
        firstName,
        lastName,
        passwordHash,
        status: 'ACTIVE',
        emailVerifiedAt: now,
        mfaEnabled: false,
      },
    });

    await tx.userRole.create({
      data: {
        userId: user.id,
        roleId: role.id,
        assignedBy: null,
      },
    });

    await tx.auditLog.create({
      data: {
        actorUserId: null,
        action: 'INITIAL_SUPER_ADMIN_BOOTSTRAPPED',
        resource: 'USER',
        resourceId: user.id,
        metadata: {
          method: 'one_time_local_cli',
          email,
          emailVerifiedBy: 'controlled_local_provisioning',
        },
      },
    });

    return { id: user.id, email: user.email };
  }, {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
  });

  console.log('\nInitial Super Admin account created successfully.');
  console.log(`Account: ${result.email}`);
  console.log(`User ID: ${result.id}`);
  console.log('MFA is not yet enabled. Sign in and complete authenticator setup before using admin features.');
}

main()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'Unknown bootstrap error';
    console.error(`\nBootstrap failed: ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
