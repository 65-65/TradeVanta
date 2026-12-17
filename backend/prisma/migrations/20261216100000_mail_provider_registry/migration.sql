CREATE TABLE "MailProviderRegistry" (
    "id" TEXT NOT NULL,
    "providerKey" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "integrationStatus" TEXT NOT NULL DEFAULT 'PLANNED',
    "lifecycleStatus" TEXT NOT NULL DEFAULT 'UNCONFIGURED',
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "isSelectable" BOOLEAN NOT NULL DEFAULT false,
    "capabilities" JSONB,
    "configurationMetadata" JSONB,
    "selectedAt" TIMESTAMP(3),
    "authorizedAt" TIMESTAMP(3),
    "validatedAt" TIMESTAMP(3),
    "activatedAt" TIMESTAMP(3),
    "suspendedAt" TIMESTAMP(3),
    "lastErrorCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "MailProviderRegistry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MailProviderRegistry_providerKey_key"
ON "MailProviderRegistry"("providerKey");

CREATE INDEX "MailProviderRegistry_lifecycleStatus_integrationStatus_idx"
ON "MailProviderRegistry"("lifecycleStatus", "integrationStatus");

CREATE UNIQUE INDEX "MailProviderRegistry_one_active_live_provider"
ON "MailProviderRegistry"("lifecycleStatus")
WHERE "lifecycleStatus" = 'ACTIVE' AND "providerKey" <> 'DEMO';
