-- ============================================================================
-- Set the sale terms of the live C and DSA courses (RUN BY YOU in the Neon SQL Editor)
-- ============================================================================
-- Run this AFTER the deploy that adds the new columns (migration
-- 20261208_add_course_sale_terms). Until you run it, C and DSA keep selling at the
-- standard plan (₹599 for 3 months) and the live-classes page shows the same.
--
-- WHAT IT CHANGES: three optional values on the courses titled "C" and "DSA":
--   salePrice  = 999    price after discount, in rupees
--   listPrice  = 1999   struck-out price, in rupees  (999 of 1999 shows "50% off")
--   accessDays = 365    how long a student keeps access after paying
-- Only those two rows are touched. No row is deleted and no other column changes.
-- Students who already bought C or DSA keep the access they already have.
--
-- UNDO: set the three values back to NULL:
--   UPDATE "Course" SET "salePrice" = NULL, "listPrice" = NULL, "accessDays" = NULL
--   WHERE lower(trim("title")) IN ('c', 'dsa');

-- STEP 1. Look first. This must list exactly your C course and your DSA course
-- (2 rows), both with "inZenAlpha" = false. If it lists anything else, stop.
SELECT "id", "title", "isActive", "inZenAlpha", "salePrice", "listPrice", "accessDays"
FROM "Course"
WHERE lower(trim("title")) IN ('c', 'dsa');

-- STEP 2. Only if STEP 1 showed exactly those 2 courses, run this.
UPDATE "Course"
SET "salePrice" = 999, "listPrice" = 1999, "accessDays" = 365
WHERE lower(trim("title")) IN ('c', 'dsa') AND "inZenAlpha" = false;

-- STEP 3. Check. Both rows should show 999 / 1999 / 365.
SELECT "id", "title", "salePrice", "listPrice", "accessDays"
FROM "Course"
WHERE lower(trim("title")) IN ('c', 'dsa');
