-- Support can remove a reported chat message: the row stays (for the report record), the text is hidden.
-- ADDITIVE ONLY: one new nullable column on each chat table. Existing rows get NULL (= not removed),
-- so no data changes. Nothing here uses DROP, TRUNCATE or DELETE.
ALTER TABLE "LessonChatMessage" ADD COLUMN "removedAt" TIMESTAMP(3);
ALTER TABLE "LiveChatMessage" ADD COLUMN "removedAt" TIMESTAMP(3);
