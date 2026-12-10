ALTER TABLE "User" ADD COLUMN "emailMarketingConsent" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "emailUnsubscribedAt" TIMESTAMP(3);
CREATE TABLE "MailSender" (
 "id" TEXT NOT NULL, "fromName" TEXT NOT NULL, "fromEmail" TEXT NOT NULL, "domain" TEXT NOT NULL,
 "verificationToken" TEXT NOT NULL, "verifiedAt" TIMESTAMP(3), "provider" TEXT NOT NULL DEFAULT 'RESEND',
 "isDefault" BOOLEAN NOT NULL DEFAULT false, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "MailSender_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "MailSender_fromEmail_key" ON "MailSender"("fromEmail");
CREATE UNIQUE INDEX "MailSender_verificationToken_key" ON "MailSender"("verificationToken");
CREATE TABLE "MailTemplate" (
 "id" TEXT NOT NULL, "key" TEXT NOT NULL, "name" TEXT NOT NULL, "subject" TEXT NOT NULL,
 "htmlBody" TEXT NOT NULL, "textBody" TEXT, "category" TEXT NOT NULL DEFAULT 'MARKETING',
 "isActive" BOOLEAN NOT NULL DEFAULT true, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "MailTemplate_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "MailTemplate_key_key" ON "MailTemplate"("key");
CREATE TABLE "MailCampaign" (
 "id" TEXT NOT NULL, "name" TEXT NOT NULL, "subject" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'DRAFT',
 "senderId" TEXT NOT NULL, "templateId" TEXT, "scheduledAt" TIMESTAMP(3), "sentAt" TIMESTAMP(3),
 "audience" JSONB NOT NULL, "createdBy" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "MailCampaign_pkey" PRIMARY KEY ("id"));
CREATE INDEX "MailCampaign_status_scheduledAt_idx" ON "MailCampaign"("status","scheduledAt");
CREATE TABLE "MailCampaignRecipient" (
 "id" TEXT NOT NULL, "campaignId" TEXT NOT NULL, "userId" TEXT NOT NULL, "email" TEXT NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'QUEUED', "providerId" TEXT, "error" TEXT, "sentAt" TIMESTAMP(3),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "MailCampaignRecipient_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "MailCampaignRecipient_campaignId_userId_key" ON "MailCampaignRecipient"("campaignId","userId");
CREATE INDEX "MailCampaignRecipient_campaignId_status_idx" ON "MailCampaignRecipient"("campaignId","status");
CREATE TABLE "AutomationWorkflow" (
 "id" TEXT NOT NULL, "name" TEXT NOT NULL, "description" TEXT, "triggerType" TEXT NOT NULL,
 "triggerConfig" JSONB NOT NULL, "actionType" TEXT NOT NULL, "actionConfig" JSONB NOT NULL,
 "templateId" TEXT, "enabled" BOOLEAN NOT NULL DEFAULT false, "pausedAt" TIMESTAMP(3),
 "nextRunAt" TIMESTAMP(3), "lastRunAt" TIMESTAMP(3), "createdBy" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "AutomationWorkflow_pkey" PRIMARY KEY ("id"));
CREATE INDEX "AutomationWorkflow_enabled_triggerType_nextRunAt_idx" ON "AutomationWorkflow"("enabled","triggerType","nextRunAt");
CREATE TABLE "AutomationRun" (
 "id" TEXT NOT NULL, "workflowId" TEXT NOT NULL, "dedupeKey" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'QUEUED',
 "payload" JSONB, "attempts" INTEGER NOT NULL DEFAULT 0, "runAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "startedAt" TIMESTAMP(3), "finishedAt" TIMESTAMP(3), "error" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "AutomationRun_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "AutomationRun_dedupeKey_key" ON "AutomationRun"("dedupeKey");
CREATE INDEX "AutomationRun_status_runAt_idx" ON "AutomationRun"("status","runAt");
ALTER TABLE "MailCampaign" ADD CONSTRAINT "MailCampaign_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "MailSender"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MailCampaign" ADD CONSTRAINT "MailCampaign_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "MailTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "MailCampaignRecipient" ADD CONSTRAINT "MailCampaignRecipient_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "MailCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MailCampaignRecipient" ADD CONSTRAINT "MailCampaignRecipient_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AutomationWorkflow" ADD CONSTRAINT "AutomationWorkflow_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "MailTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AutomationRun" ADD CONSTRAINT "AutomationRun_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "AutomationWorkflow"("id") ON DELETE CASCADE ON UPDATE CASCADE;
