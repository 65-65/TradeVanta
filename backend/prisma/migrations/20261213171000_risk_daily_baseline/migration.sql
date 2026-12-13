CREATE TABLE "RiskDailyBaseline" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "tradingDate" VARCHAR(10) NOT NULL,
    "balance" DECIMAL(20,8) NOT NULL,
    "currency" TEXT NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RiskDailyBaseline_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RiskDailyBaseline_accountId_tradingDate_key"
ON "RiskDailyBaseline"("accountId", "tradingDate");

ALTER TABLE "RiskDailyBaseline"
ADD CONSTRAINT "RiskDailyBaseline_accountId_fkey"
FOREIGN KEY ("accountId") REFERENCES "RiskAccount"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
