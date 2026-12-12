-- Two optional settings. ADDITIVE ONLY: adds two new columns. No existing row loses any data.
--  1. Course."batchEndsAt": the day a course batch ends (empty for every existing course).
--     Live-class recordings are deleted 30 days after it, as the Privacy Policy says.
--  2. ParentConsent."chatDisabled": a parent switched chat off for their child.
--     Every existing row gets false (chat stays on), so nothing changes for anyone.
-- Nothing here uses DROP, TRUNCATE, DELETE, or changes a column type.
ALTER TABLE "Course" ADD COLUMN IF NOT EXISTS "batchEndsAt" TIMESTAMP(3);
ALTER TABLE "ParentConsent" ADD COLUMN IF NOT EXISTS "chatDisabled" BOOLEAN NOT NULL DEFAULT false;
