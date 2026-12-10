import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany({
    where: { roles: { some: { role: { key: 'SUPER_ADMIN' } } } },
    select: {
      mfaEnabled: true,
      mfaSecretEncrypted: true,
      emailVerifiedAt: true,
      status: true,
    },
  });

  console.log(users.map(user => ({
    mfaEnabled: user.mfaEnabled,
    hasStoredMfaSecret: Boolean(user.mfaSecretEncrypted),
    emailVerified: Boolean(user.emailVerifiedAt),
    status: user.status,
  })));
}

main()
  .catch(error => {
    console.error('Check failed:', error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
