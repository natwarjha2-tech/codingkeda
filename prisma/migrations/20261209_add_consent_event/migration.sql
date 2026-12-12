-- Proof of consent (DPDP Act): one row each time someone accepts the Terms and
-- Privacy Policy, a parent confirms consent, or consent is withdrawn.
-- ADDITIVE ONLY: creates one new, empty table and two indexes. No existing table
-- or row is changed or deleted. Nothing here uses DROP, TRUNCATE, DELETE or ALTER.
CREATE TABLE "ConsentEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "docVersion" TEXT NOT NULL DEFAULT '',
    "channel" TEXT NOT NULL DEFAULT '',
    "parentEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ConsentEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ConsentEvent_userId_createdAt_idx" ON "ConsentEvent"("userId", "createdAt");
CREATE INDEX "ConsentEvent_type_createdAt_idx" ON "ConsentEvent"("type", "createdAt");
