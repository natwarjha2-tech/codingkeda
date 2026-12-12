-- ============================================================================
-- Find test accounts and fake reviews before launch (READ ONLY)
-- ============================================================================
-- Run these in the Neon SQL Editor, one block at a time. Every statement is a SELECT.
-- Nothing here changes, deletes or adds any data, so there is no risk of data loss.
-- Do NOT paste any DELETE or UPDATE into this file or run one without asking first.
--
-- Goal: you decide which rows are test data. Then ask me to write the (separate, reviewed)
-- statements to mark or hide them. Hide, do not delete.

-- ── A. Which tables hold reviews or feedback? ────────────────────────────────
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (table_name ILIKE '%review%' OR table_name ILIKE '%feedback%' OR table_name ILIKE '%rating%'
       OR column_name ILIKE '%rating%' OR column_name ILIKE '%review%')
ORDER BY table_name, ordinal_position;

-- Send me the result of block A and I will write the exact review query for that table.

-- ── B. Accounts that look like tests ─────────────────────────────────────────
-- Newest first, with the numbers that help decide: did they buy, are they enrolled.
SELECT u."id", u."email", u."name", u."role", u."createdAt",
       (SELECT COUNT(*) FROM "Enrollment" e WHERE e."userId" = u."id")                       AS enrollments,
       (SELECT COUNT(*) FROM "Payment" p WHERE p."userId" = u."id" AND p."status" = 'success') AS paid_orders
FROM "User" u
WHERE u."email" ILIKE '%test%' OR u."email" ILIKE '%demo%' OR u."email" ILIKE '%example.%'
   OR u."email" ILIKE '%+%@%' OR u."name" ILIKE '%test%' OR u."name" ILIKE '%demo%'
   OR u."name" ILIKE '%dummy%' OR u."name" ILIKE '%abc%'
ORDER BY u."createdAt" DESC;

-- ── C. Accounts whose email is on a throwaway domain (extend this list as you find more) ──
SELECT split_part(u."email", '@', 2) AS domain, COUNT(*) AS accounts
FROM "User" u
GROUP BY 1
ORDER BY accounts DESC
LIMIT 40;

-- ── D. Your own team accounts (so they can be excluded from public counts) ───
SELECT "id", "email", "name", "role" FROM "User" WHERE "role" <> 'user' ORDER BY "createdAt";

-- ── E. Payments that were not real money (check before counting revenue) ─────
SELECT p."id", p."userId", p."plan", p."amount" / 100.0 AS rupees, p."status", p."createdAt"
FROM "Payment" p
WHERE p."status" = 'success'
ORDER BY p."createdAt" DESC
LIMIT 100;

-- ── F. Accounts with no parent details (these are blocked after the new consent rule) ──
-- Check that your own test and reviewer accounts are NOT in this list before you deploy.
SELECT s."email", s."studentName", s."parentEmail",
       (SELECT pc."verifiedEmail" FROM "ParentConsent" pc WHERE pc."userId" = s."userId") AS verified_parent_email
FROM "Student" s
ORDER BY s."createdAt" DESC
LIMIT 200;
