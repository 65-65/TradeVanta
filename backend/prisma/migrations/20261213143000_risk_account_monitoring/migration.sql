-- AlterTable
ALTER TABLE "RiskAlert" ADD COLUMN     "fingerprint" TEXT;

-- CreateTable
CREATE TABLE "RiskAccount" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "accountType" TEXT NOT NULL DEFAULT 'MANUAL',
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "initialBalance" DECIMAL(20,8),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RiskAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RiskTrade" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "instrument" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "quantity" DECIMAL(24,8) NOT NULL,
    "entryPrice" DECIMAL(24,10) NOT NULL,
    "stopLoss" DECIMAL(24,10),
    "exitPrice" DECIMAL(24,10),
    "realizedPnl" DECIMAL(20,8),
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "openedAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RiskTrade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RiskAccountSnapshot" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "balance" DECIMAL(20,8) NOT NULL,
    "equity" DECIMAL(20,8) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RiskAccountSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RiskAccount_profileId_isActive_idx" ON "RiskAccount"("profileId", "isActive");

-- CreateIndex
CREATE INDEX "RiskAccount_currency_idx" ON "RiskAccount"("currency");

-- CreateIndex
CREATE INDEX "RiskTrade_accountId_status_openedAt_idx" ON "RiskTrade"("accountId", "status", "openedAt");

-- CreateIndex
CREATE INDEX "RiskTrade_accountId_closedAt_idx" ON "RiskTrade"("accountId", "closedAt");

-- CreateIndex
CREATE INDEX "RiskTrade_instrument_openedAt_idx" ON "RiskTrade"("instrument", "openedAt");

-- CreateIndex
CREATE INDEX "RiskAccountSnapshot_accountId_capturedAt_idx" ON "RiskAccountSnapshot"("accountId", "capturedAt");

-- CreateIndex
CREATE INDEX "RiskAccountSnapshot_accountId_source_capturedAt_idx" ON "RiskAccountSnapshot"("accountId", "source", "capturedAt");

-- CreateIndex
CREATE UNIQUE INDEX "RiskAlert_profileId_fingerprint_key" ON "RiskAlert"("profileId", "fingerprint");

-- AddForeignKey
ALTER TABLE "RiskAccount" ADD CONSTRAINT "RiskAccount_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "RiskProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiskTrade" ADD CONSTRAINT "RiskTrade_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "RiskAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiskAccountSnapshot" ADD CONSTRAINT "RiskAccountSnapshot_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "RiskAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
