-- CreateTable
CREATE TABLE "StaffMailbox" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'DEMO',
    "externalId" TEXT,
    "accountId" TEXT,
    "email" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "isDemo" BOOLEAN NOT NULL DEFAULT true,
    "provisionedAt" TIMESTAMP(3),
    "lastSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffMailbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StaffMailbox_userId_key" ON "StaffMailbox"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "StaffMailbox_email_key" ON "StaffMailbox"("email");

-- CreateIndex
CREATE INDEX "StaffMailbox_provider_status_idx" ON "StaffMailbox"("provider", "status");

-- AddForeignKey
ALTER TABLE "StaffMailbox" ADD CONSTRAINT "StaffMailbox_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
