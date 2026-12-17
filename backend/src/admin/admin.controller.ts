import { Body, Controller, Get, Param, Patch, Post, Delete, Query, UseGuards, BadRequestException, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PermissionsGuard, RequirePermissions } from '../common/permissions.guard';
import { CurrentUser } from '../common/current-user.decorator';
import { PUBLIC_PAGE_DEFAULTS } from '../content/public-pages';
import { MailProviderRegistryService } from '../mail/mailbox/mail-provider-registry.service';
@Controller('admin') @UseGuards(JwtAuthGuard,PermissionsGuard)
export class AdminController {
 constructor(
  private prisma: PrismaService,
  private mailProviderRegistry: MailProviderRegistryService,
 ) {}

 @Get('me/access')
 async accessProfile(@CurrentUser() actor:any) {
  const assignments = await this.prisma.userRole.findMany({
   where: { userId: actor.sub },
   include: {
    role: {
     include: {
      permissions: {
       include: { permission: true }
      }
     }
    }
   }
  });

  const roles = assignments.map(item => ({
   key: item.role.key,
   name: item.role.name
  }));

  const permissions = [...new Set(
   assignments.flatMap(item =>
    item.role.permissions.map(item => item.permission.key)
   )
  )].sort();

  return {
   userId: actor.sub,
   roles,
   permissions
  };
 }
 @Get('overview') @RequirePermissions('admin.dashboard.read') async overview(){const [users,activeSubs,pendingPayments,courses,pendingRefunds]=await Promise.all([this.prisma.user.count(),this.prisma.subscription.count({where:{status:'ACTIVE'}}),this.prisma.payment.count({where:{status:{in:['CREATED','PENDING_PROVIDER']}}}),this.prisma.course.count(),this.prisma.refundRequest.count({where:{status:{in:['SUBMITTED','UNDER_REVIEW','APPROVED','PROCESSING']}}})]);return {users,activeSubscriptions:activeSubs,pendingPayments,pendingRefunds,courses};}
 @Get('subscribers') @RequirePermissions('admin.subscribers.read') subscribers(@Query('q') q?:string){return this.prisma.user.findMany({take:100,orderBy:{createdAt:'desc'},where:q?{OR:[{email:{contains:q,mode:'insensitive'}},{firstName:{contains:q,mode:'insensitive'}},{lastName:{contains:q,mode:'insensitive'}}]}:undefined,select:{id:true,email:true,firstName:true,lastName:true,status:true,emailVerifiedAt:true,createdAt:true,subscriptions:{select:{status:true,plan:{select:{code:true,name:true}}}}}});}
 @Post('subscribers/:id/verify') @RequirePermissions('admin.subscribers.manage') async verifySubscriber(@Param('id') id:string,@Body() b:any,@CurrentUser() actor:any){if(!b.reason||typeof b.reason!=='string'||!b.reason.trim())throw new BadRequestException('A manual verification reason is required');const user=await this.prisma.user.findUnique({where:{id}});if(!user)throw new NotFoundException('Subscriber not found');const updated=await this.prisma.user.update({where:{id},data:{emailVerifiedAt:user.emailVerifiedAt??new Date()}});await this.prisma.auditLog.create({data:{actorUserId:actor.sub,action:'SUBSCRIBER_VERIFICATION_OVERRIDDEN',resource:'USER',resourceId:id,metadata:{reason:b.reason??null}}});return {id:updated.id,emailVerifiedAt:updated.emailVerifiedAt};}
 @Patch('subscribers/:id/status') @RequirePermissions('admin.subscribers.suspend') async subscriberStatus(@Param('id') id:string,@Body() b:any,@CurrentUser() actor:any){if(!['ACTIVE','SUSPENDED'].includes(b.status))throw new BadRequestException('Status must be ACTIVE or SUSPENDED');const user=await this.prisma.user.update({where:{id},data:{status:b.status}});await this.prisma.auditLog.create({data:{actorUserId:actor.sub,action:'SUBSCRIBER_STATUS_CHANGED',resource:'USER',resourceId:id,metadata:{status:b.status,reason:b.reason??null}}});return {id:user.id,status:user.status};}
 @Get('plans') @RequirePermissions('admin.plans.manage') plans(){return this.prisma.plan.findMany({include:{entitlements:{include:{entitlement:true}}},orderBy:{createdAt:'asc'}});}
 @Patch('plans/:code') @RequirePermissions('admin.plans.manage') async updatePlan(@Param('code') code:string,@Body() b:any,@CurrentUser() actor:any){if(b.currency&&b.currency!=='USD')throw new BadRequestException('Canonical billing currency is USD in Release 0.2.2');if(b.priceMinor!==undefined&&(!Number.isInteger(b.priceMinor)||b.priceMinor<0))throw new BadRequestException('priceMinor must be a non-negative integer');const plan=await this.prisma.plan.update({where:{code},data:{...(b.name?{name:b.name}:{}),...(b.priceMinor!==undefined?{priceMinor:b.priceMinor}:{}),currency:'USD',...(b.isActive!==undefined?{isActive:!!b.isActive}:{}),...(b.trialDays!==undefined?{trialDays:b.trialDays}:{})}});await this.prisma.auditLog.create({data:{actorUserId:actor.sub,action:'PLAN_UPDATED',resource:'PLAN',resourceId:plan.id,metadata:{changes:b}}});return plan;}
 @Get('payments') @RequirePermissions('admin.payments.read') payments(){return this.prisma.payment.findMany({take:100,orderBy:{createdAt:'desc'},include:{user:{select:{id:true,email:true}},subscription:{include:{plan:true}},ledgerEntries:true,refunds:true}});}
 @Get('refunds') @RequirePermissions('admin.refunds.review') refunds(){return this.prisma.refundRequest.findMany({take:100,orderBy:{submittedAt:'desc'},include:{payment:true,requester:{select:{email:true,firstName:true,lastName:true}},subscription:true}});}
 @Post('refunds/:id/review') @RequirePermissions('admin.refunds.review') async review(@Param('id') id:string,@Body() b:any,@CurrentUser() actor:any){const r=await this.prisma.refundRequest.findUnique({where:{id},include:{payment:true,subscription:true}});if(!r)throw new NotFoundException('Refund request not found');if(!['APPROVED','REJECTED'].includes(b.decision))throw new BadRequestException('Decision must be APPROVED or REJECTED');if(!['SUBMITTED','UNDER_REVIEW'].includes(r.status))throw new BadRequestException('Refund is no longer reviewable');const full=r.type==='FULL'&&b.decision==='APPROVED';const updated=await this.prisma.$transaction(async tx=>{const result=await tx.refundRequest.update({where:{id},data:{status:b.decision,reviewerId:actor.sub,reviewedAt:new Date(),adminNote:b.note??null,entitlementDowngrade:full}});if(full&&r.subscriptionId)await tx.subscription.update({where:{id:r.subscriptionId},data:{status:'REFUND_PROCESSING'}});await tx.auditLog.create({data:{actorUserId:actor.sub,action:`REFUND_${b.decision}`,resource:'REFUND',resourceId:id,metadata:{fullRefundDowngrade:full,note:b.note??null}}});return result;});return updated;}
 @Post('refunds/:id/processing') @RequirePermissions('admin.refunds.review') async processing(@Param('id') id:string,@Body() b:any,@CurrentUser() actor:any){const r=await this.prisma.refundRequest.findUnique({where:{id}});if(!r||r.status!=='APPROVED')throw new BadRequestException('Only approved refunds can enter processing');const x=await this.prisma.refundRequest.update({where:{id},data:{status:'PROCESSING',providerReference:b.providerReference??null}});await this.prisma.auditLog.create({data:{actorUserId:actor.sub,action:'REFUND_PROCESSING_STARTED',resource:'REFUND',resourceId:id}});return x;}
 @Post('refunds/:id/settle') @RequirePermissions('admin.refunds.review') async settle(@Param('id') id:string,@Body() b:any,@CurrentUser() actor:any){if(!b.evidenceReference||!b.confirmed)throw new BadRequestException('Verified provider reference or manual settlement evidence and explicit confirmation are required');const r=await this.prisma.refundRequest.findUnique({where:{id},include:{payment:true}});if(!r||!['PROCESSING','APPROVED'].includes(r.status))throw new BadRequestException('Refund is not awaiting settlement');const prior=await this.prisma.ledgerEntry.aggregate({where:{paymentId:r.paymentId,entryType:'REFUND'},_sum:{amountMinor:true}});const refunded=prior._sum.amountMinor??0;if(refunded+r.amountMinor>r.payment.amountMinor)throw new BadRequestException('Cumulative refunds cannot exceed the original payment amount');const result=await this.prisma.$transaction(async tx=>{const x=await tx.refundRequest.update({where:{id},data:{status:'COMPLETED',completedAt:new Date(),providerReference:b.evidenceReference,adminNote:b.note??r.adminNote}});await tx.ledgerEntry.create({data:{paymentId:r.paymentId,entryType:'REFUND',amountMinor:-r.amountMinor,currency:r.currency,reference:`refund:${r.id}`}});await tx.auditLog.create({data:{actorUserId:actor.sub,action:'REFUND_SETTLEMENT_VERIFIED',resource:'REFUND',resourceId:id,metadata:{evidenceReference:b.evidenceReference,method:b.method??'PROVIDER'}}});return x;});return result;}
 @Post('refunds/:id/fail') @RequirePermissions('admin.refunds.review') async refundFailed(@Param('id') id:string,@Body() b:any,@CurrentUser() actor:any){if(!b.reason)throw new BadRequestException('Failure reason is required');const r=await this.prisma.refundRequest.findUnique({where:{id}});if(!r||!['APPROVED','PROCESSING'].includes(r.status))throw new BadRequestException('Refund is not in a processable state');const x=await this.prisma.refundRequest.update({where:{id},data:{status:'FAILED',adminNote:b.reason}});await this.prisma.auditLog.create({data:{actorUserId:actor.sub,action:'REFUND_FAILED',resource:'REFUND',resourceId:id,metadata:{reason:b.reason}}});return x;}
 @Post('refunds/:id/cancel') @RequirePermissions('admin.refunds.review') async refundCancelled(@Param('id') id:string,@Body() b:any,@CurrentUser() actor:any){if(!b.reason)throw new BadRequestException('Cancellation reason is required');const r=await this.prisma.refundRequest.findUnique({where:{id}});if(!r||!['APPROVED','PROCESSING'].includes(r.status))throw new BadRequestException('Refund is not cancellable');const x=await this.prisma.refundRequest.update({where:{id},data:{status:'CANCELLED',adminNote:b.reason}});await this.prisma.auditLog.create({data:{actorUserId:actor.sub,action:'REFUND_CANCELLED',resource:'REFUND',resourceId:id,metadata:{reason:b.reason}}});return x;}
 @Post('refunds/:id/restore-access') @RequirePermissions('admin.refunds.restore_access') async restoreRefundAccess(@Param('id') id:string,@Body() b:any,@CurrentUser() actor:any){if(!b.reason||typeof b.reason!=='string')throw new BadRequestException('An explicit restoration reason is required');const r=await this.prisma.refundRequest.findUnique({where:{id},include:{subscription:true}});if(!r||!['FAILED','CANCELLED'].includes(r.status)||!r.entitlementDowngrade||!r.subscription)throw new BadRequestException('Only a failed or cancelled full refund with a downgraded subscription can be restored');if(r.subscription.currentPeriodEnd&&r.subscription.currentPeriodEnd<=new Date())throw new BadRequestException('The original subscription period has expired; do not restore expired access');const result=await this.prisma.$transaction(async tx=>{const sub=await tx.subscription.update({where:{id:r.subscriptionId!},data:{status:'ACTIVE'}});await tx.auditLog.create({data:{actorUserId:actor.sub,action:'REFUND_ACCESS_RESTORED',resource:'SUBSCRIPTION',resourceId:sub.id,metadata:{refundId:id,reason:b.reason}}});return sub;});return {restored:true,subscriptionId:result.id,status:result.status};}
 @Post('billing/lifecycle-sweep') @RequirePermissions('admin.billing.manage') async billingLifecycleSweep(@CurrentUser() actor:any){const now=new Date(),graceCutoff=new Date(now.getTime()-7*24*60*60*1000);const [trialExpired,activeExpired,cancelledExpired,pastDueExpired]=await this.prisma.$transaction([this.prisma.subscription.updateMany({where:{status:'TRIALING',trialEndsAt:{not:null,lte:now}},data:{status:'EXPIRED'}}),this.prisma.subscription.updateMany({where:{status:'ACTIVE',currentPeriodEnd:{not:null,lte:now}},data:{status:'EXPIRED'}}),this.prisma.subscription.updateMany({where:{status:'CANCELLED',cancelAtPeriodEnd:true,currentPeriodEnd:{not:null,lte:now}},data:{status:'EXPIRED'}}),this.prisma.subscription.updateMany({where:{status:'PAST_DUE',currentPeriodEnd:{not:null,lte:graceCutoff}},data:{status:'EXPIRED'}})]);await this.prisma.auditLog.create({data:{actorUserId:actor.sub,action:'SUBSCRIPTION_LIFECYCLE_SWEEP',resource:'SUBSCRIPTION',metadata:{activeExpired:activeExpired.count,pastDueExpired:pastDueExpired.count,gracePeriodDays:7}}});return {trialExpired:trialExpired.count,activeExpired:activeExpired.count,cancelledExpired:cancelledExpired.count,pastDueExpired:pastDueExpired.count,gracePeriodDays:7,processedAt:now};}
 @Get('settings/currency') @RequirePermissions('admin.settings.manage') async currency(){return (await this.prisma.platformSetting.findUnique({where:{key:'display_currency'}}))?.value??{currency:'USD',rates:{USD:1},source:'manual',updatedAt:null};}
 @Patch('settings/currency') @RequirePermissions('admin.settings.manage') async setCurrency(@Body() b:any,@CurrentUser() actor:any){const allowed=['USD','KES','EUR','GBP'];if(!allowed.includes(b.currency)||!b.rates||typeof b.rates.USD!=='number'||b.rates.USD!==1)throw new BadRequestException('Provide supported display currency and rates with USD=1');for(const c of allowed)if(typeof b.rates[c]!=='number'||b.rates[c]<=0)throw new BadRequestException(`Missing positive USD conversion rate for ${c}`);const value={currency:b.currency,rates:b.rates,source:b.source??'manual'};const saved=await this.prisma.platformSetting.upsert({where:{key:'display_currency'},create:{key:'display_currency',value,updatedBy:actor.sub},update:{value,updatedBy:actor.sub}});await this.prisma.auditLog.create({data:{actorUserId:actor.sub,action:'DISPLAY_CURRENCY_UPDATED',resource:'PLATFORM_SETTING',resourceId:'display_currency',metadata:value}});return saved;}
 @Get('audit-logs') @RequirePermissions('admin.audit.read') auditLogs(){return this.prisma.auditLog.findMany({take:100,orderBy:{createdAt:'desc'}});}

 @Get('staff') @RequirePermissions('admin.staff.read') async staff(){return this.prisma.user.findMany({where:{roles:{some:{role:{key:{not:'SUBSCRIBER'}}}}},take:200,orderBy:{createdAt:'desc'},select:{id:true,email:true,firstName:true,lastName:true,status:true,mfaEnabled:true,mustChangePassword:true,createdAt:true,roles:{include:{role:true}}}});}

 @Post('staff/:id/require-password-change')
 @RequirePermissions('admin.staff.manage')
 async requireStaffPasswordChange(@Param('id') id:string,@Body() b:any,@CurrentUser() actor:any){
  if(id===actor.sub)throw new BadRequestException('You cannot require a password change on your own account');
  if(typeof b.reason!=='string'||!b.reason.trim())throw new BadRequestException('A reason is required');
  const result=await this.prisma.$transaction(async tx=>{
   const user=await tx.user.findUnique({where:{id},include:{roles:{include:{role:true}}}});
   if(!user)throw new NotFoundException('Staff user not found');
   if(!user.roles.some(x=>x.role.key!=='SUBSCRIBER'))throw new BadRequestException('Target account is not a staff account');
   if(user.roles.some(x=>x.role.key==='SUPER_ADMIN'))throw new BadRequestException('Protected Super Administrator cannot be modified here');
   if(user.status!=='ACTIVE')throw new BadRequestException('Only active staff accounts can be required to change their password');
   const updated=await tx.user.update({where:{id},data:{mustChangePassword:true}});
   const revoked=await tx.authSession.updateMany({where:{userId:id,revokedAt:null},data:{revokedAt:new Date()}});
   await tx.auditLog.create({data:{actorUserId:actor.sub,action:'STAFF_PASSWORD_CHANGE_REQUIRED',resource:'USER',resourceId:id,metadata:{reason:b.reason.trim(),revokedSessions:revoked.count}}});
   return {id:updated.id,mustChangePassword:updated.mustChangePassword,revokedSessions:revoked.count};
  },{isolationLevel:'Serializable'});
  return result;
 }
 @Get('roles') @RequirePermissions('admin.roles.read') async roles(){return this.prisma.role.findMany({include:{permissions:{include:{permission:true}},_count:{select:{users:true}}},orderBy:{name:'asc'}});}
 @Get('permissions') @RequirePermissions('admin.roles.read') async permissions(){return this.prisma.permission.findMany({orderBy:{key:'asc'}});}
 @Post('roles') @RequirePermissions('admin.roles.manage') async createRole(@Body() b:any,@CurrentUser() actor:any){if(!b.key||!b.name||!Array.isArray(b.permissions))throw new BadRequestException('key, name and permissions are required');const key=String(b.key).toUpperCase().replace(/[^A-Z0-9_]/g,'_');if(['SUPER_ADMIN','SUBSCRIBER'].includes(key))throw new BadRequestException('Protected role key');const perms=await this.prisma.permission.findMany({where:{key:{in:b.permissions}}});if(perms.length!==new Set(b.permissions).size)throw new BadRequestException('One or more permissions are invalid');const role=await this.prisma.$transaction(async tx=>{const r=await tx.role.create({data:{key,name:b.name,description:b.description??null}});if(perms.length)await tx.rolePermission.createMany({data:perms.map(p=>({roleId:r.id,permissionId:p.id}))});await tx.auditLog.create({data:{actorUserId:actor.sub,action:'ROLE_CREATED',resource:'ROLE',resourceId:r.id,metadata:{key,permissions:b.permissions}}});return r;});return role;}
 @Patch('roles/:id') @RequirePermissions('admin.roles.manage') async updateRole(@Param('id') id:string,@Body() b:any,@CurrentUser() actor:any){const role=await this.prisma.role.findUnique({where:{id}});if(!role)throw new NotFoundException('Role not found');if(role.key==='SUPER_ADMIN'||role.key==='SUBSCRIBER')throw new BadRequestException('Protected role cannot be edited');if(!Array.isArray(b.permissions))throw new BadRequestException('permissions array required');const perms=await this.prisma.permission.findMany({where:{key:{in:b.permissions}}});if(perms.length!==new Set(b.permissions).size)throw new BadRequestException('Invalid permissions');const updated=await this.prisma.$transaction(async tx=>{await tx.rolePermission.deleteMany({where:{roleId:id}});if(perms.length)await tx.rolePermission.createMany({data:perms.map(p=>({roleId:id,permissionId:p.id}))});const r=await tx.role.update({where:{id},data:{...(b.name?{name:b.name}:{}),...(b.description!==undefined?{description:b.description}:{})}});await tx.auditLog.create({data:{actorUserId:actor.sub,action:'ROLE_PERMISSIONS_UPDATED',resource:'ROLE',resourceId:id,metadata:{permissions:b.permissions}}});return r;});return updated;}
 @Post('staff/:id/roles')
 @RequirePermissions('admin.staff.manage_roles')
 async assignStaffRole(@Param('id') id:string,@Body() b:any,@CurrentUser() actor:any){
  if(id===actor.sub)throw new BadRequestException('You cannot change your own staff roles');
  if(typeof b.roleKey!=='string'||!b.roleKey.trim())throw new BadRequestException('A staff role key is required');

  const result=await this.prisma.$transaction(async tx=>{
   const user=await tx.user.findUnique({where:{id},include:{roles:{include:{role:true}}}});
   if(!user)throw new NotFoundException('Staff user not found');
   if(user.roles.some(x=>x.role.key==='SUPER_ADMIN'))throw new BadRequestException('Protected Super Administrator cannot be modified here');
   if(!user.roles.some(x=>x.role.key!=='SUBSCRIBER'))throw new BadRequestException('Target account must already be a staff account');

   const role=await tx.role.findUnique({where:{key:b.roleKey.trim().toUpperCase()}});
   if(!role||['SUBSCRIBER','SUPER_ADMIN'].includes(role.key))throw new BadRequestException('Valid non-protected staff role required');

   const existing=await tx.userRole.findUnique({where:{userId_roleId:{userId:id,roleId:role.id}}});
   if(existing)return {assigned:true,alreadyAssigned:true,userId:id,roleKey:role.key,revokedSessions:0};

   await tx.userRole.create({data:{userId:id,roleId:role.id,assignedBy:actor.sub}});
   const revoked=await tx.authSession.updateMany({where:{userId:id,revokedAt:null},data:{revokedAt:new Date()}});
   await tx.auditLog.create({data:{actorUserId:actor.sub,action:'STAFF_ROLE_ASSIGNED',resource:'USER',resourceId:id,metadata:{roleKey:role.key,revokedSessions:revoked.count}}});
   return {assigned:true,alreadyAssigned:false,userId:id,roleKey:role.key,revokedSessions:revoked.count};
  },{isolationLevel:'Serializable'});
  return result;
 }

 @Delete('staff/:id/roles/:roleKey')
 @RequirePermissions('admin.staff.manage_roles')
 async removeStaffRole(@Param('id') id:string,@Param('roleKey') roleKey:string,@Body() b:any,@CurrentUser() actor:any){
  if(id===actor.sub)throw new BadRequestException('You cannot change your own staff roles');
  if(!roleKey||['SUPER_ADMIN','SUBSCRIBER'].includes(roleKey.toUpperCase()))throw new BadRequestException('Protected or invalid role cannot be removed');
  if(typeof b.reason!=='string'||!b.reason.trim())throw new BadRequestException('A reason is required when removing a staff role');

  const result=await this.prisma.$transaction(async tx=>{
   const user=await tx.user.findUnique({where:{id},include:{roles:{include:{role:true}}}});
   if(!user)throw new NotFoundException('Staff user not found');
   if(user.roles.some(x=>x.role.key==='SUPER_ADMIN'))throw new BadRequestException('Protected Super Administrator cannot be modified here');
   const staffRoles=user.roles.filter(x=>x.role.key!=='SUBSCRIBER');
   if(!staffRoles.length)throw new BadRequestException('Target account is not a staff account');

   const assignment=staffRoles.find(x=>x.role.key===roleKey.toUpperCase());
   if(!assignment)throw new NotFoundException('The specified role is not assigned to this staff member');
   if(staffRoles.length<=1)throw new BadRequestException('A staff member must retain at least one staff role');

   await tx.userRole.delete({where:{userId_roleId:{userId:id,roleId:assignment.roleId}}});
   const revoked=await tx.authSession.updateMany({where:{userId:id,revokedAt:null},data:{revokedAt:new Date()}});
   await tx.auditLog.create({data:{actorUserId:actor.sub,action:'STAFF_ROLE_REMOVED',resource:'USER',resourceId:id,metadata:{roleKey:assignment.role.key,reason:b.reason.trim(),revokedSessions:revoked.count}}});
   return {removed:true,userId:id,roleKey:assignment.role.key,remainingStaffRoles:staffRoles.length-1,revokedSessions:revoked.count};
  },{isolationLevel:'Serializable'});
  return result;
 }
 @Post('staff/:id/deactivate') @RequirePermissions('admin.staff.deactivate') async deactivateStaff(@Param('id') id:string,@Body() b:any,@CurrentUser() actor:any){if(id===actor.sub)throw new BadRequestException('You cannot deactivate yourself');const user=await this.prisma.user.findUnique({where:{id},include:{roles:{include:{role:true}}}});if(!user)throw new NotFoundException('Staff user not found');if(user.roles.some(x=>x.role.key==='SUPER_ADMIN'))throw new BadRequestException('Protected Super Administrator cannot be deactivated');const result=await this.prisma.$transaction(async tx=>{const u=await tx.user.update({where:{id},data:{status:'SUSPENDED'}});await tx.authSession.updateMany({where:{userId:id,revokedAt:null},data:{revokedAt:new Date()}});await tx.auditLog.create({data:{actorUserId:actor.sub,action:'STAFF_DEACTIVATED',resource:'USER',resourceId:id,metadata:{reason:b.reason??null}}});return u;});return {id:result.id,status:result.status};}
 @Post('staff/:id/reactivate') @RequirePermissions('admin.staff.manage') async reactivateStaff(@Param('id') id:string,@Body() b:any,@CurrentUser() actor:any){
  const user=await this.prisma.user.findUnique({where:{id},include:{roles:{include:{role:true}}}});
  if(!user)throw new NotFoundException('Staff user not found');
  if(user.roles.some(x=>x.role.key==='SUPER_ADMIN'))throw new BadRequestException('Protected Super Administrator cannot be reactivated here');
  if(!user.roles.some(x=>x.role.key!=='SUBSCRIBER'))throw new BadRequestException('Target account is not a staff account');
  if(!user.emailVerifiedAt)throw new BadRequestException('Staff account email must be verified before reactivation');
  if(user.status!=='SUSPENDED')throw new BadRequestException('Only suspended staff accounts can be reactivated');
  const u=await this.prisma.user.update({where:{id},data:{status:'ACTIVE'}});
  await this.prisma.auditLog.create({data:{actorUserId:actor.sub,action:'STAFF_REACTIVATED',resource:'USER',resourceId:id,metadata:{reason:b.reason??null}}});
  return {id:u.id,status:u.status};
}
 @Post('plans') @RequirePermissions('admin.plans.manage') async createPlan(@Body() b:any,@CurrentUser() actor:any){if(!b.code||!b.name||!Number.isInteger(b.priceMinor)||b.priceMinor<0)throw new BadRequestException('code, name and non-negative USD priceMinor required');const p=await this.prisma.plan.create({data:{code:String(b.code).toUpperCase(),name:b.name,description:b.description??null,priceMinor:b.priceMinor,currency:'USD',interval:b.interval==='YEARLY'?'YEARLY':'MONTHLY',trialDays:Number.isInteger(b.trialDays)?b.trialDays:0,isActive:b.isActive!==false}});await this.prisma.auditLog.create({data:{actorUserId:actor.sub,action:'PLAN_CREATED',resource:'PLAN',resourceId:p.id}});return p;}
 @Get('subscriptions') @RequirePermissions('admin.subscriptions.manage') async adminSubscriptions(@Query('q') q?:string){return this.prisma.subscription.findMany({take:200,orderBy:{createdAt:'desc'},where:q?{user:{email:{contains:q,mode:'insensitive'}}}:undefined,include:{user:{select:{id:true,email:true,firstName:true,lastName:true}},plan:true,payments:{take:3,orderBy:{createdAt:'desc'}}}});}
 @Patch('subscriptions/:id/status') @RequirePermissions('admin.subscriptions.manage') async setSubscriptionStatus(@Param('id') id:string,@Body() b:any,@CurrentUser() actor:any){const allowed=['ACTIVE','CANCELLED','EXPIRED','PAST_DUE','TRIALING'];if(!allowed.includes(b.status))throw new BadRequestException('Unsupported subscription status');const sub=await this.prisma.subscription.update({where:{id},data:{status:b.status,...(b.status==='CANCELLED'?{cancelledAt:new Date()}:{})}});await this.prisma.auditLog.create({data:{actorUserId:actor.sub,action:'SUBSCRIPTION_STATUS_CHANGED',resource:'SUBSCRIPTION',resourceId:id,metadata:{status:b.status,reason:b.reason??null}}});return sub;}
 @Get('academy/courses') @RequirePermissions('admin.academy.manage') async adminCourses(){return this.prisma.course.findMany({include:{lessons:true},orderBy:{sortOrder:'asc'}});}
 @Post('academy/courses') @RequirePermissions('admin.academy.manage') async createCourse(@Body() b:any,@CurrentUser() actor:any){if(!b.slug||!b.title||!['STARTER','ADVANCED','EXPERT'].includes(b.level))throw new BadRequestException('slug, title and valid level required');const c=await this.prisma.course.create({data:{slug:b.slug,title:b.title,description:b.description??null,level:b.level,status:'DRAFT'}});await this.prisma.auditLog.create({data:{actorUserId:actor.sub,action:'ACADEMY_COURSE_CREATED',resource:'COURSE',resourceId:c.id}});return c;}
 @Get('reports/summary') @RequirePermissions('admin.reports.read') async reportSummary(){const [users,active,payments,refunds,courses]=await Promise.all([this.prisma.user.count(),this.prisma.subscription.count({where:{status:'ACTIVE'}}),this.prisma.payment.aggregate({_sum:{amountMinor:true},where:{status:'LEDGER_POSTED'}}),this.prisma.refundRequest.count({where:{status:'COMPLETED'}}),this.prisma.course.count()]);return {users,activeSubscriptions:active,verifiedGrossMinor:payments._sum.amountMinor??0,completedRefunds:refunds,courses,currency:'USD'};}
 @Get('settings') @RequirePermissions('admin.settings.manage') async platformSettings(){return this.prisma.platformSetting.findMany({orderBy:{key:'asc'}});}
 @Patch('settings/:key') @RequirePermissions('admin.settings.manage') async updatePlatformSetting(@Param('key') key:string,@Body() b:any,@CurrentUser() actor:any){if(!/^[a-z][a-z0-9_.-]{1,80}$/.test(key)||b.value===undefined)throw new BadRequestException('Valid setting key and value required');if(/secret|password|token|private.?key/i.test(key))throw new BadRequestException('Secrets must be managed through the server secret store, not platform settings');const saved=await this.prisma.platformSetting.upsert({where:{key},create:{key,value:b.value,updatedBy:actor.sub},update:{value:b.value,updatedBy:actor.sub}});await this.prisma.auditLog.create({data:{actorUserId:actor.sub,action:'PLATFORM_SETTING_UPDATED',resource:'PLATFORM_SETTING',resourceId:key,metadata:{value:b.value}}});return saved;}
 @Get('public-pages') @RequirePermissions('admin.settings.manage') async publicPages(){
   return Promise.all(Object.keys(PUBLIC_PAGE_DEFAULTS).map(async slug=>{const base=(PUBLIC_PAGE_DEFAULTS as any)[slug];const saved=await this.prisma.platformSetting.findUnique({where:{key:`public_page.${slug}`}});return {...base,...(saved?.value as object??{}),updatedAt:saved?.updatedAt??null};}));
 }
 @Patch('public-pages/:slug') @RequirePermissions('admin.settings.manage') async updatePublicPage(@Param('slug') slug:string,@Body() b:any,@CurrentUser() actor:any){
   if(!(PUBLIC_PAGE_DEFAULTS as any)[slug])throw new NotFoundException('Public page not found');
   for(const field of ['title','summary','body'])if(typeof b[field]!=='string'||!b[field].trim())throw new BadRequestException(`${field} is required`);
   if(b.title.length>120||b.summary.length>300||b.body.length>30000)throw new BadRequestException('Page content exceeds allowed length');
   const value={slug,title:b.title.trim(),summary:b.summary.trim(),body:b.body.trim()};
   const saved=await this.prisma.platformSetting.upsert({where:{key:`public_page.${slug}`},create:{key:`public_page.${slug}`,value,updatedBy:actor.sub},update:{value,updatedBy:actor.sub}});
   await this.prisma.auditLog.create({data:{actorUserId:actor.sub,action:'PUBLIC_PAGE_UPDATED',resource:'PUBLIC_PAGE',resourceId:slug,metadata:{title:value.title,bodyLength:value.body.length}}});
   return {...value,updatedAt:saved.updatedAt};
 }


 @Get('mail/providers')
 @RequirePermissions('admin.mail.providers.read')
 listMailProviders() {
  return this.mailProviderRegistry.listProviders();
 }
}
