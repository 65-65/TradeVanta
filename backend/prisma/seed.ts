import { PrismaClient } from '@prisma/client';
import { seedMailProviderRegistry } from './mail-provider-registry.seed';
const prisma = new PrismaClient();

async function main() {
  const permissions = [
    ['admin.dashboard.read','View the admin dashboard'],
    ['admin.subscribers.read','View subscriber records'],
    ['admin.audit.read','View audit events'],
    ['admin.legal.manage','Create, review, publish and withdraw legal documents'],
    ['admin.risk.manage','Manage Risk Guard session catalogue and configuration'],
    ['admin.subscribers.manage','Manage subscriber lifecycle'],
    ['admin.billing.manage','Manage plans and billing'],
    ['admin.academy.manage','Manage academy content'],
    ['admin.plans.manage','Configure plans and entitlements'],
    ['admin.payments.read','View payments and reconciliation'],
    ['admin.refunds.review','Review and process refund requests'],
    ['admin.refunds.restore_access','Explicitly restore access after a failed or cancelled refund'],
    ['admin.settings.manage','Manage platform settings'],
    ['admin.subscribers.suspend','Suspend and restore subscriber access'],
    ['admin.staff.read','View staff accounts'],['admin.staff.manage','Manage staff accounts'],['admin.staff.manage_roles','Assign staff roles'],['admin.staff.deactivate','Deactivate staff'],
    ['admin.roles.read','View roles and permissions'],['admin.roles.manage','Create roles and manage permissions'],
    ['admin.subscriptions.manage','Manage subscriptions and trials'],['admin.reports.read','View platform reports'],
    ['admin.mail.manage','Manage VantaMail senders and campaigns'],
    ['admin.mail.providers.read','View VantaMail provider registry and lifecycle'],
    ['admin.mail.providers.manage','Manage VantaMail provider selection and lifecycle'],
    ['admin.intelligence.manage','Manage news sources and AI models'],['admin.brokers.manage','Manage broker directory, approvals and integrations'],['admin.automation.manage','Manage automated workflows'],
    ['admin.settings.manage','Manage platform settings and integrations'],
  ];
  for (const [key, description] of permissions) await prisma.permission.upsert({ where: { key }, update: { description }, create: { key, description } });

  await seedMailProviderRegistry(prisma);
  const admin = await prisma.role.upsert({ where: { key: 'SUPER_ADMIN' }, update: {}, create: { key: 'SUPER_ADMIN', name: 'Super Administrator' } });
  const subscriber = await prisma.role.upsert({ where: { key: 'SUBSCRIBER' }, update: {}, create: { key: 'SUBSCRIBER', name: 'Subscriber' } });
  const staffRoles = [
    ['PLATFORM_ADMIN','Platform Administrator',['admin.dashboard.read','admin.subscribers.read','admin.subscribers.suspend','admin.subscriptions.manage','admin.academy.manage','admin.brokers.manage','admin.intelligence.manage','admin.automation.manage','admin.reports.read','admin.audit.read']],
    ['FINANCE_ADMIN','Finance Administrator',['admin.dashboard.read','admin.plans.manage','admin.payments.read','admin.refunds.review','admin.refunds.restore_access','admin.billing.manage','admin.reports.read']],
    ['SUPPORT_MANAGER','Support Manager',['admin.dashboard.read','admin.subscribers.read','admin.subscribers.suspend','admin.subscriptions.manage','admin.audit.read']],
    ['SUPPORT_AGENT','Support Agent',['admin.subscribers.read']],
    ['MARKETING_ADMIN','Marketing Administrator',['admin.mail.manage','admin.reports.read']],
    ['EMAIL_ADMIN','Email Administrator',['admin.mail.manage']],
    ['INTELLIGENCE_ADMIN','Intelligence Administrator',['admin.intelligence.manage','admin.automation.manage','admin.reports.read']],
    ['TECHNICAL_ADMIN','Technical Administrator',['admin.settings.manage','admin.audit.read']],
    ['READ_ONLY_ADMIN','Read-only Administrator',['admin.dashboard.read','admin.subscribers.read','admin.payments.read','admin.reports.read','admin.audit.read']]
  ];
  for (const [key,name,keys] of staffRoles as [string,string,string[]][]) {
    const role=await prisma.role.upsert({where:{key},update:{name},create:{key,name}});
    for (const permissionKey of keys) {
      const permission=await prisma.permission.findUniqueOrThrow({where:{key:permissionKey}});
      await prisma.rolePermission.upsert({where:{roleId_permissionId:{roleId:role.id,permissionId:permission.id}},update:{},create:{roleId:role.id,permissionId:permission.id}});
    }
  }
  const allPermissions = await prisma.permission.findMany();
  for (const permission of allPermissions) await prisma.rolePermission.upsert({ where: { roleId_permissionId: { roleId: admin.id, permissionId: permission.id } }, update: {}, create: { roleId: admin.id, permissionId: permission.id } });
  const entitlements = [
    ['dashboard','Dashboard'],['vanta_chart','VantaChart'],['risk_guard','Risk Guard'],['performance_analytics','Performance Analytics'],
    ['academy_starter','Academy Starter'],['academy_advanced','Academy Advanced'],['academy_expert','Academy Expert'],
    ['notebook','Notebook'],['journal','Journal'],['strategies','Strategies'],['news','News'],['sanctuary','Sanctuary'],['brokers','Broker Connections'],
  ];
  for (const [key, name] of entitlements) await prisma.entitlement.upsert({ where: { key }, update: { name }, create: { key, name } });
  const plans = [
    { code: 'FREE', name: 'Free Access', priceMinor: 0, trialDays: 0, keys: ['dashboard','academy_starter','notebook','journal'] },
    { code: 'TRIAL', name: 'Free Trial', priceMinor: 0, trialDays: 14, keys: ['dashboard','vanta_chart','risk_guard','performance_analytics','academy_starter','notebook','journal'] },
    { code: 'ESSENTIAL', name: 'Essential', priceMinor: null, trialDays: 0, keys: ['dashboard','vanta_chart','risk_guard','performance_analytics','academy_starter','notebook','journal','news'] },
    { code: 'ELITE', name: 'Elite', priceMinor: null, trialDays: 0, keys: entitlements.map(e => e[0]) },
  ];
  for (const item of plans) {
    const plan = await prisma.plan.upsert({ where: { code: item.code }, update: { name: item.name, currency: 'USD', trialDays: item.trialDays, priceMinor: item.priceMinor }, create: { code: item.code, name: item.name, priceMinor: item.priceMinor, currency: 'USD', trialDays: item.trialDays } });
    for (const key of item.keys) {
      const entitlement = await prisma.entitlement.findUniqueOrThrow({ where: { key } });
      await prisma.planEntitlement.upsert({ where: { planId_entitlementId: { planId: plan.id, entitlementId: entitlement.id } }, update: { enabled: true }, create: { planId: plan.id, entitlementId: entitlement.id, enabled: true } });
    }
    const allowedIds = await prisma.entitlement.findMany({ where: { key: { in: item.keys } }, select: { id: true } });
    await prisma.planEntitlement.updateMany({ where: { planId: plan.id, entitlementId: { notIn: allowedIds.map((e: { id: string }) => e.id) } }, data: { enabled: false } });
  }
  console.log(`Seeded roles (${admin.key}, ${subscriber.key}), permissions, plans and entitlements.`);
}
main().finally(() => prisma.$disconnect());
