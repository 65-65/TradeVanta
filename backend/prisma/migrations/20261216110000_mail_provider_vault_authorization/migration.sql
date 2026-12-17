-- CreateTable
CREATE TABLE "MailProviderCredential" (
    "id" TEXT NOT NULL,
    "providerKey" TEXT NOT NULL,
    "credentialPurpose" TEXT NOT NULL,
    "keyVersion" TEXT NOT NULL,
    "algorithm" TEXT NOT NULL DEFAULT 'AES-256-GCM',
    "ciphertext" TEXT NOT NULL,
    "iv" TEXT NOT NULL,
    "authTag" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MailProviderCredential_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MailProviderAuthorizationSession" (
    "id" TEXT NOT NULL,
    "providerKey" TEXT NOT NULL,
    "stateHash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "redirectUri" TEXT,
    "pkceChallenge" TEXT,
    "pkceMethod" TEXT,
    "requestedScopes" JSONB,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "failureCode" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MailProviderAuthorizationSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MailProviderCredential_providerKey_credentialPurpose_status_idx" ON "MailProviderCredential"("providerKey", "credentialPurpose", "status");

-- CreateIndex
CREATE INDEX "MailProviderCredential_createdBy_createdAt_idx" ON "MailProviderCredential"("createdBy", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "MailProviderAuthorizationSession_stateHash_key" ON "MailProviderAuthorizationSession"("stateHash");

-- CreateIndex
CREATE INDEX "MailProviderAuthorizationSession_providerKey_status_expires_idx" ON "MailProviderAuthorizationSession"("providerKey", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "MailProviderAuthorizationSession_createdBy_createdAt_idx" ON "MailProviderAuthorizationSession"("createdBy", "createdAt");

-- AddForeignKey
ALTER TABLE "MailProviderCredential" ADD CONSTRAINT "MailProviderCredential_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MailProviderAuthorizationSession" ADD CONSTRAINT "MailProviderAuthorizationSession_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
