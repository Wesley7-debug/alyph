CREATE TABLE "BillingSubscription" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "polarCustomerId" TEXT,
  "polarSubscriptionId" TEXT,
  "polarProductId" TEXT,
  "polarModifiedAt" TIMESTAMP(3),
  "plan" TEXT NOT NULL DEFAULT 'free',
  "status" TEXT NOT NULL DEFAULT 'free',
  "recurringInterval" TEXT,
  "currentPeriodStart" TIMESTAMP(3),
  "currentPeriodEnd" TIMESTAMP(3),
  "endedAt" TIMESTAMP(3),
  "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BillingSubscription_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PolarWebhookEvent" (
  "id" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "userId" TEXT,
  "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PolarWebhookEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BillingCheckoutAttempt" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "plan" TEXT NOT NULL,
  "checkoutId" TEXT,
  "checkoutUrl" TEXT,
  "lockedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BillingCheckoutAttempt_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BillingAuditEvent" (
  "id" TEXT NOT NULL,
  "userId" TEXT,
  "source" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "resourceId" TEXT,
  "details" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BillingAuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BillingSubscription_userId_key" ON "BillingSubscription"("userId");
CREATE UNIQUE INDEX "BillingSubscription_polarCustomerId_key" ON "BillingSubscription"("polarCustomerId");
CREATE UNIQUE INDEX "BillingSubscription_polarSubscriptionId_key" ON "BillingSubscription"("polarSubscriptionId");
CREATE INDEX "PolarWebhookEvent_userId_createdAt_idx" ON "PolarWebhookEvent"("userId", "createdAt");
CREATE UNIQUE INDEX "BillingCheckoutAttempt_checkoutId_key" ON "BillingCheckoutAttempt"("checkoutId");
CREATE UNIQUE INDEX "BillingCheckoutAttempt_userId_idempotencyKey_key" ON "BillingCheckoutAttempt"("userId", "idempotencyKey");
CREATE INDEX "BillingCheckoutAttempt_userId_createdAt_idx" ON "BillingCheckoutAttempt"("userId", "createdAt");
CREATE INDEX "BillingAuditEvent_userId_createdAt_idx" ON "BillingAuditEvent"("userId", "createdAt");

ALTER TABLE "BillingSubscription" ADD CONSTRAINT "BillingSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PolarWebhookEvent" ADD CONSTRAINT "PolarWebhookEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BillingCheckoutAttempt" ADD CONSTRAINT "BillingCheckoutAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BillingAuditEvent" ADD CONSTRAINT "BillingAuditEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
