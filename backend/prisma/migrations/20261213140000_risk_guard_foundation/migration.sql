-- CreateEnum
CREATE TYPE "RiskAlertType" AS ENUM ('DAILY_LOSS_PERCENT', 'DAILY_LOSS_AMOUNT', 'TRADE_RISK', 'OPEN_RISK', 'CONCURRENT_TRADES', 'DRAWDOWN', 'MISSING_STOP_LOSS');

-- CreateEnum
CREATE TYPE "RiskAlertSeverity" AS ENUM ('INFO', 'WARNING', 'CRITICAL');

-- CreateEnum
CREATE TYPE "RiskAlertStatus" AS ENUM ('ACTIVE', 'ACKNOWLEDGED', 'RESOLVED');

-- CreateTable
CREATE TABLE "RiskProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "maxRiskPerTrade" DECIMAL(10,4),
    "maxDailyLossPercent" DECIMAL(10,4),
    "maxDailyLossAmount" DECIMAL(20,8),
    "maxOpenRiskPercent" DECIMAL(10,4),
    "maxConcurrentTrades" INTEGER,
    "maxDrawdownPercent" DECIMAL(10,4),
    "stopLossRequired" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RiskProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RiskAlertPreference" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dailyLossEnabled" BOOLEAN NOT NULL DEFAULT true,
    "tradeRiskEnabled" BOOLEAN NOT NULL DEFAULT true,
    "openRiskEnabled" BOOLEAN NOT NULL DEFAULT true,
    "concurrentTradesEnabled" BOOLEAN NOT NULL DEFAULT true,
    "drawdownEnabled" BOOLEAN NOT NULL DEFAULT true,
    "missingStopLossEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RiskAlertPreference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TradingSession" (
    "id" TEXT NOT NULL,
    "sessionKey" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "openMinute" INTEGER NOT NULL,
    "closeMinute" INTEGER NOT NULL,
    "weekdays" INTEGER[] NOT NULL DEFAULT ARRAY[1, 2, 3, 4, 5]::INTEGER[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TradingSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RiskProfileSession" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RiskProfileSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RiskAlert" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "type" "RiskAlertType" NOT NULL,
    "severity" "RiskAlertSeverity" NOT NULL DEFAULT 'WARNING',
    "status" "RiskAlertStatus" NOT NULL DEFAULT 'ACTIVE',
    "observedValue" DECIMAL(20,8),
    "thresholdValue" DECIMAL(20,8),
    "currency" TEXT,
    "message" TEXT NOT NULL,
    "triggeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acknowledgedAt" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RiskAlert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RiskProfile_userId_key" ON "RiskProfile"("userId");

-- CreateIndex
CREATE INDEX "RiskProfile_currency_idx" ON "RiskProfile"("currency");

-- CreateIndex
CREATE UNIQUE INDEX "RiskAlertPreference_userId_key" ON "RiskAlertPreference"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "TradingSession_sessionKey_key" ON "TradingSession"("sessionKey");

-- CreateIndex
CREATE INDEX "TradingSession_isActive_sessionKey_idx" ON "TradingSession"("isActive", "sessionKey");

-- CreateIndex
CREATE INDEX "RiskProfileSession_sessionId_idx" ON "RiskProfileSession"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "RiskProfileSession_profileId_sessionId_key" ON "RiskProfileSession"("profileId", "sessionId");

-- CreateIndex
CREATE INDEX "RiskAlert_profileId_status_triggeredAt_idx" ON "RiskAlert"("profileId", "status", "triggeredAt");

-- CreateIndex
CREATE INDEX "RiskAlert_type_triggeredAt_idx" ON "RiskAlert"("type", "triggeredAt");

-- AddForeignKey
ALTER TABLE "RiskProfile" ADD CONSTRAINT "RiskProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiskAlertPreference" ADD CONSTRAINT "RiskAlertPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiskProfileSession" ADD CONSTRAINT "RiskProfileSession_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "RiskProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiskProfileSession" ADD CONSTRAINT "RiskProfileSession_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "TradingSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiskAlert" ADD CONSTRAINT "RiskAlert_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "RiskProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
