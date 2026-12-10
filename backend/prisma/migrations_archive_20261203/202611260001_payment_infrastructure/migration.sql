-- TradeVanta Release 0.2.4 payment infrastructure extension.
ALTER TABLE "Payment" ADD COLUMN "displayAmountMinor" INTEGER;
ALTER TABLE "Payment" ADD COLUMN "displayCurrency" TEXT;
ALTER TABLE "Payment" ADD COLUMN "fxRateToUsd" DECIMAL(20,10);
ALTER TABLE "Payment" ADD COLUMN "failureReason" TEXT;
ALTER TABLE "Payment" ADD COLUMN "expiresAt" TIMESTAMP(3);
ALTER TABLE "Payment" ADD COLUMN "receiptNumber" TEXT;
ALTER TABLE "Payment" ADD COLUMN "planId" TEXT;
ALTER TABLE "Payment" ADD COLUMN "merchantReference" TEXT;

UPDATE "Payment" SET "merchantReference" = 'TV-LEGACY-' || "id" WHERE "merchantReference" IS NULL;
CREATE UNIQUE INDEX "Payment_receiptNumber_key" ON "Payment"("receiptNumber");
CREATE UNIQUE INDEX "Payment_merchantReference_key" ON "Payment"("merchantReference");
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "ProviderWebhookEvent" (
  "id" TEXT NOT NULL,
  "provider" "PaymentProvider" NOT NULL,
  "eventKey" TEXT NOT NULL,
  "eventType" TEXT,
  "payload" JSONB NOT NULL,
  "signatureOk" BOOLEAN NOT NULL DEFAULT false,
  "processedAt" TIMESTAMP(3),
  "processingError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProviderWebhookEvent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProviderWebhookEvent_provider_eventKey_key" ON "ProviderWebhookEvent"("provider", "eventKey");
CREATE INDEX "ProviderWebhookEvent_provider_createdAt_idx" ON "ProviderWebhookEvent"("provider", "createdAt");
CREATE INDEX "ProviderWebhookEvent_processedAt_idx" ON "ProviderWebhookEvent"("processedAt");
