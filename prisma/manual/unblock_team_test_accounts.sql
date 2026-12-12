-- ============================================================================
-- Keep YOUR OWN team / test / reviewer accounts working after the parent-consent rule
-- (RUN BY YOU in the Neon SQL Editor)
-- ============================================================================
-- ONLY for accounts that belong to the CodingKida team (your test logins, the Google Play
-- reviewer account). NEVER use this for a real student. Marking a real child as allowed
-- without a real parent's consent breaks the DPDP Act and our own Privacy Policy.
--
-- How it works: the parent check applies to students under 18 or with no date of birth.
-- A team test account is not a child, so we give it an adult date of birth (1 Jan 2000).
-- It then needs no parent at all. No fake parent email or fake "verified" record is created.
--
-- WHAT IT CHANGES: only "studentDob" on the Student rows of the emails you list (or adds a
-- Student row if one is missing). Nothing is deleted.
-- UNDO for one account: UPDATE "Student" SET "studentDob" = NULL WHERE "email" = 'that@email';

-- STEP 0. Put your team accounts in the list below (in all three places). Example:
--   ('test1@codingkida.com'), ('reviewer@codingkida.com')

-- STEP 1. Look first. Check every row is one of YOUR accounts, not a real student.
SELECT u."id", u."email", u."name", u."role", s."studentDob", s."parentEmail"
FROM "User" u
LEFT JOIN "Student" s ON s."userId" = u."id"
WHERE lower(u."email") IN (SELECT lower(e) FROM (VALUES ('PUT-EMAIL-1'), ('PUT-EMAIL-2')) AS t(e));

-- STEP 2. Only if STEP 1 shows only your accounts.
INSERT INTO "Student" ("id", "userId", "name", "email", "studentDob", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, u."id", COALESCE(NULLIF(u."name", ''), 'Team account'), u."email", '2000-01-01', NOW(), NOW()
FROM "User" u
WHERE lower(u."email") IN (SELECT lower(e) FROM (VALUES ('PUT-EMAIL-1'), ('PUT-EMAIL-2')) AS t(e))
ON CONFLICT ("userId") DO UPDATE SET "studentDob" = '2000-01-01', "updatedAt" = NOW();

-- STEP 3. Check: every row should now show studentDob = 2000-01-01.
SELECT u."email", s."studentDob"
FROM "User" u
JOIN "Student" s ON s."userId" = u."id"
WHERE lower(u."email") IN (SELECT lower(e) FROM (VALUES ('PUT-EMAIL-1'), ('PUT-EMAIL-2')) AS t(e));
