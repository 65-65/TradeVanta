import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!email) throw new Error('Set ADMIN_EMAIL to an existing verified account.');
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.status !== 'ACTIVE' || !user.emailVerifiedAt) throw new Error('Target must be an existing email-verified ACTIVE user.');
  const role = await prisma.role.findUnique({ where: { key: 'SUPER_ADMIN' } });
  if (!role) throw new Error('Run prisma:seed before promoting an administrator.');
  await prisma.userRole.upsert({ where: { userId_roleId: { userId: user.id, roleId: role.id } }, update: {}, create: { userId: user.id, roleId: role.id } });
  await prisma.auditLog.create({ data: { actorUserId: user.id, action: 'BOOTSTRAP_SUPER_ADMIN', resource: 'USER', resourceId: user.id, metadata: { method: 'controlled_cli_bootstrap' } } });
  console.log(`Granted SUPER_ADMIN to ${email}.`);
}
main().finally(() => prisma.$disconnect());
