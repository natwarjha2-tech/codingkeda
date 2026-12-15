-- Chat moderation: report reasons + severity, a copy of the reported message, support review notes,
-- an escalation log (one email per escalation), personal "hide this user" and support chat mutes.
-- ADDITIVE ONLY. Every column added to "ChatReport" is nullable or has a default, so existing rows stay
-- valid and keep their data. Three new, empty tables. Nothing here uses DROP, TRUNCATE or DELETE.
ALTER TABLE "ChatReport" ADD COLUMN "reasonCode" TEXT;
ALTER TABLE "ChatReport" ADD COLUMN "severity" TEXT NOT NULL DEFAULT 'normal';
ALTER TABLE "ChatReport" ADD COLUMN "snapshotText" TEXT;
ALTER TABLE "ChatReport" ADD COLUMN "senderRole" TEXT;
ALTER TABLE "ChatReport" ADD COLUMN "contextId" TEXT;
ALTER TABLE "ChatReport" ADD COLUMN "courseId" TEXT;
ALTER TABLE "ChatReport" ADD COLUMN "reviewedBy" TEXT;
ALTER TABLE "ChatReport" ADD COLUMN "reviewedAt" TIMESTAMP(3);
ALTER TABLE "ChatReport" ADD COLUMN "action" TEXT;
ALTER TABLE "ChatReport" ADD COLUMN "actionNote" TEXT;
CREATE INDEX "ChatReport_kind_messageId_idx" ON "ChatReport"("kind", "messageId");

CREATE TABLE "ChatReportEscalation" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "reportCount" INTEGER NOT NULL DEFAULT 0,
    "emailSent" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChatReportEscalation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ChatReportEscalation_kind_messageId_level_key" ON "ChatReportEscalation"("kind", "messageId", "level");

CREATE TABLE "UserChatBlock" (
    "id" TEXT NOT NULL,
    "blockerId" TEXT NOT NULL,
    "blockedUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserChatBlock_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "UserChatBlock_blockerId_blockedUserId_key" ON "UserChatBlock"("blockerId", "blockedUserId");
CREATE INDEX "UserChatBlock_blockerId_idx" ON "UserChatBlock"("blockerId");

CREATE TABLE "ChatRestriction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "scope" TEXT NOT NULL DEFAULT 'all',
    "reason" TEXT NOT NULL DEFAULT '',
    "until" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT NOT NULL,
    "reportId" TEXT,
    "liftedAt" TIMESTAMP(3),
    "liftedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChatRestriction_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ChatRestriction_userId_until_idx" ON "ChatRestriction"("userId", "until");
