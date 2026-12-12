-- Chat reports: a student can report a chat message that worried them.
-- ADDITIVE ONLY: creates one new, empty table, one unique index and two indexes. No existing
-- table or row is changed or deleted. Nothing here uses DROP, TRUNCATE, DELETE or ALTER.
CREATE TABLE "ChatReport" (
    "id" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "reportedUserId" TEXT,
    "reason" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'open',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChatReport_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ChatReport_reporterId_kind_messageId_key" ON "ChatReport"("reporterId", "kind", "messageId");
CREATE INDEX "ChatReport_status_createdAt_idx" ON "ChatReport"("status", "createdAt");
CREATE INDEX "ChatReport_reportedUserId_idx" ON "ChatReport"("reportedUserId");
