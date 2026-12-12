-- ============================================================================
-- Set the batch end date of the live C and DSA courses (RUN BY YOU in the Neon SQL Editor)
-- ============================================================================
-- Run AFTER the deploy that adds the column (migration 20261211_add_batch_end_and_parent_chat_switch).
-- Live-class recordings of a course are deleted 30 days after this date by /api/cron/retention
-- (only once RETENTION_ENABLED=true on the server). Until a date is set, recordings are kept.
--
-- Dates come from the public timetable on /live-classes (start Monday 1 March 2027):
--   C   : 40 classes, Mon/Wed/Fri  -> last class Monday 31 May 2027
--   DSA : 60 classes, Tue/Thu/Sat  -> last class Saturday 17 July 2027
-- If the real timetable changes, change the dates here before running.
--
-- WHAT IT CHANGES: only the new "batchEndsAt" column on the 2 rows. Nothing is deleted.
-- UNDO: UPDATE "Course" SET "batchEndsAt" = NULL WHERE lower(trim("title")) IN ('c', 'dsa');

-- STEP 1. Look first: must list exactly your C and DSA courses (2 rows).
SELECT "id", "title", "batchEndsAt" FROM "Course" WHERE lower(trim("title")) IN ('c', 'dsa');

-- STEP 2. Only if STEP 1 showed exactly those 2 rows.
UPDATE "Course" SET "batchEndsAt" = '2027-05-31 23:59:59' WHERE lower(trim("title")) = 'c';
UPDATE "Course" SET "batchEndsAt" = '2027-07-17 23:59:59' WHERE lower(trim("title")) = 'dsa';

-- STEP 3. Check.
SELECT "id", "title", "batchEndsAt" FROM "Course" WHERE lower(trim("title")) IN ('c', 'dsa');
