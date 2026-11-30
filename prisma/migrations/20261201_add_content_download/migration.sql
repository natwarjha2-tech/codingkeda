-- Content protection: one row per offline video download, used to cap
-- downloads at 3 per student per day.
-- ADDITIVE ONLY: creates one new, empty table and one index. No existing table
-- or row is changed or deleted.
CREATE TABLE "ContentDownload" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT 'web',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ContentDownload_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ContentDownload_userId_createdAt_idx" ON "ContentDownload"("userId", "createdAt");
