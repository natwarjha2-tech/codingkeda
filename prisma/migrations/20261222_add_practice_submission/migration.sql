-- Code Arena / weekly challenge solves for the "My Submissions" list.
-- ADDITIVE ONLY: one new table, one index and its link to "User" (rows are
-- removed when the account is deleted). No existing table, column or row is
-- changed or dropped.

CREATE TABLE IF NOT EXISTS "PracticeSubmission" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "exerciseId" TEXT,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "difficulty" TEXT,
    "language" TEXT,
    "passed" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PracticeSubmission_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "PracticeSubmission_userId_createdAt_idx" ON "PracticeSubmission"("userId", "createdAt");

DO $$ BEGIN
  ALTER TABLE "PracticeSubmission" ADD CONSTRAINT "PracticeSubmission_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
