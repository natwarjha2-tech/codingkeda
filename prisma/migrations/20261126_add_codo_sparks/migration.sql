-- Codo Sparks: credits for asking Codo (the AI mentor).
-- ADDITIVE ONLY: creates two new, empty tables. No existing table or row is
-- changed or deleted.
CREATE TABLE "CodoSparkWallet" (
    "userId" TEXT NOT NULL,
    "balance" INTEGER NOT NULL DEFAULT 0,
    "freeDay" TEXT NOT NULL DEFAULT '',
    "freeUsed" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CodoSparkWallet_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE "CodoSparkTransaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "sparks" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "paymentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CodoSparkTransaction_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CodoSparkTransaction_paymentId_key" ON "CodoSparkTransaction"("paymentId");
CREATE INDEX "CodoSparkTransaction_userId_createdAt_idx" ON "CodoSparkTransaction"("userId", "createdAt");
