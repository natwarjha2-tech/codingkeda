-- Weekly parent report by EMAIL. ADDITIVE ONLY: one new table and its indexes.
-- No existing table, column or row is changed or dropped.

CREATE TABLE IF NOT EXISTS "WeeklyReportEmailLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "weekStart" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "WeeklyReportEmailLog_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "WeeklyReportEmailLog_userId_weekStart_key" ON "WeeklyReportEmailLog"("userId", "weekStart");
CREATE INDEX IF NOT EXISTS "WeeklyReportEmailLog_updatedAt_idx" ON "WeeklyReportEmailLog"("updatedAt");
