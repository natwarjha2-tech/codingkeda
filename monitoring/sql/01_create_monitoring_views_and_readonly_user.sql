-- ============================================================================
-- CodingKida monitoring: read-only views + a read-only database user for Grafana
-- ============================================================================
-- RUN THIS YOURSELF in the Neon SQL Editor (Neon console -> your project ->
-- SQL Editor), connected as your normal owner user. The app never runs this file.
--
-- WHAT IT DOES (all additive, nothing existing is changed or deleted):
--   1. Creates a NEW schema called "monitoring" (separate from "public", which
--      is the only schema Prisma manages).
--   2. Creates read-only VIEWS inside it. Each view exposes only the columns the
--      dashboard needs. It does NOT expose emails, passwords, phone numbers,
--      parent details, tokens or any other personal data.
--   3. Creates a NEW login role "grafana_ro" that can ONLY read those views.
--      It cannot read the real tables, and it cannot insert, update or delete.
--
-- DATA-LOSS RISK: none. This file only CREATEs new objects. It contains no
-- DROP, TRUNCATE, DELETE or ALTER on any existing table.
--
-- BEFORE YOU RUN: replace CHANGE_ME_STRONG_PASSWORD below with a long random
-- password (30+ characters). Save it in your password manager; you will paste
-- it into Grafana. Never commit the real password to git.
--
-- ONE THING TO KNOW: a view depends on the columns it reads. If a future Prisma
-- migration drops or changes the type of one of those columns, Postgres will
-- refuse the migration until the view is dropped. If that ever happens, run
-- 99_rollback_monitoring.sql, run your migration, then run this file again.
-- The views only use stable columns (ids, dates, status, amounts, flags).
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS monitoring;

-- ---------- Views (no personal data) ----------

CREATE OR REPLACE VIEW monitoring.users AS
SELECT
  id,
  role,                                                            -- 'user' = student, 'guest' = try-before-signup
  ("createdAt" AT TIME ZONE 'UTC')                                  AS created_at,
  ((("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata')::date) AS created_day
FROM public."User";

CREATE OR REPLACE VIEW monitoring.courses AS
SELECT id, title, category, "isActive" AS is_active
FROM public."Course";

CREATE OR REPLACE VIEW monitoring.course_lessons AS
SELECT l.id AS lesson_id, m."courseId" AS course_id
FROM public."Lesson" l
JOIN public."Module" m ON m.id = l."moduleId";

CREATE OR REPLACE VIEW monitoring.enrollments AS
SELECT
  id,
  "userId"   AS user_id,
  "courseId" AS course_id,
  ("createdAt" AT TIME ZONE 'UTC')                                  AS created_at,
  ((("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata')::date) AS created_day,
  ("expiresAt" AT TIME ZONE 'UTC')                                  AS expires_at,
  source
FROM public."Enrollment";

CREATE OR REPLACE VIEW monitoring.payments AS
SELECT
  id,
  "userId"   AS user_id,
  "courseId" AS course_id,
  plan,                                                            -- 'course' / 'zenalpha' / 'sparks_<pack>' / null (older course payments)
  status,                                                          -- pending / success / failed / refunded
  (amount / 100.0)                                                  AS amount_rupees,
  ("createdAt" AT TIME ZONE 'UTC')                                  AS created_at,
  ((("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata')::date) AS created_day
FROM public."Payment";

CREATE OR REPLACE VIEW monitoring.progress AS
SELECT "userId" AS user_id, "lessonId" AS lesson_id, completed,
       ("completedAt" AT TIME ZONE 'UTC') AS completed_at
FROM public."Progress";

CREATE OR REPLACE VIEW monitoring.daily_activity AS
SELECT "userId" AS user_id, date, to_date(date, 'YYYY-MM-DD') AS day, minutes, sessions
FROM public."DailyActivity";

CREATE OR REPLACE VIEW monitoring.quiz_attempts AS
SELECT "userId" AS user_id, "courseId" AS course_id, correct,
       ("createdAt" AT TIME ZONE 'UTC') AS created_at
FROM public."QuizAttempt";

CREATE OR REPLACE VIEW monitoring.exercise_submissions AS
SELECT "userId" AS user_id, "courseId" AS course_id, passed,
       ("createdAt" AT TIME ZONE 'UTC') AS created_at
FROM public."ExerciseSubmission";

CREATE OR REPLACE VIEW monitoring.final_test_attempts AS
SELECT "userId" AS user_id, "courseId" AS course_id, passed,
       ("startedAt" AT TIME ZONE 'UTC')   AS started_at,
       ("submittedAt" AT TIME ZONE 'UTC') AS submitted_at
FROM public."FinalTestAttempt";

CREATE OR REPLACE VIEW monitoring.certificates AS
SELECT "userId" AS user_id, "courseId" AS course_id,
       ("issuedAt" AT TIME ZONE 'UTC') AS issued_at
FROM public."Certificate";

CREATE OR REPLACE VIEW monitoring.live_classes AS
SELECT id, "courseId" AS course_id, status,
       ("scheduledAt" AT TIME ZONE 'UTC') AS scheduled_at,
       ("startedAt"   AT TIME ZONE 'UTC') AS started_at,
       ("endedAt"     AT TIME ZONE 'UTC') AS ended_at
FROM public."LiveClass";

CREATE OR REPLACE VIEW monitoring.live_participants AS
SELECT "liveClassId" AS live_class_id, "userId" AS user_id, role,
       ("joinedAt" AT TIME ZONE 'UTC') AS joined_at,
       ("leftAt"   AT TIME ZONE 'UTC') AS left_at
FROM public."LiveParticipant";

CREATE OR REPLACE VIEW monitoring.codo_transactions AS
SELECT "userId" AS user_id, type, sparks,
       ("createdAt" AT TIME ZONE 'UTC') AS created_at
FROM public."CodoSparkTransaction";

CREATE OR REPLACE VIEW monitoring.user_devices AS
SELECT "userId" AS user_id, platform, active,
       ("lastSeenAt" AT TIME ZONE 'UTC') AS last_seen_at
FROM public."UserDevice";

-- Lesson star ratings. The app stores them as JSON inside "SurveyResponse".
-- Only the lesson id, the star count and the date are exposed (no email, no text).
CREATE OR REPLACE VIEW monitoring.lesson_ratings AS
SELECT
  (answers ->> 'lessonId')                  AS lesson_id,
  (answers ->> 'rating')::int               AS rating,
  ("createdAt" AT TIME ZONE 'UTC')          AS created_at
FROM public."SurveyResponse"
WHERE answers ->> 'lessonId' IS NOT NULL
  AND answers ->> 'rating' ~ '^[1-5]$';

-- ---------- Read-only login for Grafana ----------

-- >>> CHANGE THE PASSWORD BEFORE RUNNING <<<
CREATE ROLE grafana_ro LOGIN PASSWORD 'CHANGE_ME_STRONG_PASSWORD';

-- Guard rails: read-only sessions, short queries, few connections.
ALTER ROLE grafana_ro SET default_transaction_read_only = on;
ALTER ROLE grafana_ro SET statement_timeout = '20s';
ALTER ROLE grafana_ro CONNECTION LIMIT 5;

-- It may look inside "monitoring" and read the views, nothing else.
GRANT USAGE ON SCHEMA monitoring TO grafana_ro;
GRANT SELECT ON ALL TABLES IN SCHEMA monitoring TO grafana_ro;

-- Make sure it has no access to the real tables.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM grafana_ro;

-- Quick check you can run afterwards (should list 16 views):
--   SELECT table_name FROM information_schema.views WHERE table_schema = 'monitoring' ORDER BY 1;
