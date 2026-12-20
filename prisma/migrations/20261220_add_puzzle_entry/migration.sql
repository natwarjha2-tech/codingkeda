-- Laptop contest puzzle (/puzzle). ADDITIVE ONLY: one new table, its indexes and
-- its link to "User" (rows are removed when the account is deleted).
-- No existing table, column or row is changed or dropped.

CREATE TABLE IF NOT EXISTS "PuzzleEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "studentName" TEXT NOT NULL DEFAULT '',
    "studentClass" TEXT NOT NULL DEFAULT '',
    "parentName" TEXT NOT NULL DEFAULT '',
    "parentPhone" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "score" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "timeTakenMs" INTEGER NOT NULL DEFAULT 0,
    "questionIds" TEXT NOT NULL DEFAULT '',
    "answers" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PuzzleEntry_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PuzzleEntry_userId_key" ON "PuzzleEntry"("userId");
CREATE INDEX IF NOT EXISTS "PuzzleEntry_score_timeTakenMs_idx" ON "PuzzleEntry"("score", "timeTakenMs");
CREATE INDEX IF NOT EXISTS "PuzzleEntry_createdAt_idx" ON "PuzzleEntry"("createdAt");

DO $$ BEGIN
  ALTER TABLE "PuzzleEntry" ADD CONSTRAINT "PuzzleEntry_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
