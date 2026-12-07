-- ============================================================================
-- CodingKida monitoring: extra read-only views for quiz / exercise / Codo results
-- ============================================================================
-- RUN THIS YOURSELF in the Neon SQL Editor, AFTER files 01 and 02.
-- Needed by the "Tests, quizzes, exercises, live classes and Codo" section of the
-- business dashboard.
--
-- WHAT IT DOES (all inside the "monitoring" schema; no app table is touched):
--   1. Adds ONE column to three existing monitoring views:
--        monitoring.course_lessons       + lesson_title
--        monitoring.quiz_attempts        + quiz_id
--        monitoring.exercise_submissions + exercise_id
--      (CREATE OR REPLACE VIEW can add columns at the END of a view. The old
--       columns stay exactly as they were, so the other panels keep working.)
--   2. Creates three NEW views:
--        monitoring.quizzes        (quiz question id + its lesson)
--        monitoring.exercises      (exercise id + its lesson)
--        monitoring.codo_wallets   (how many free Codo questions each student used today)
--   3. Gives the read-only login "grafana_ro" permission to read them.
--
-- NO personal data is exposed: no names, emails, quiz questions, answers or code.
--
-- DATA-LOSS RISK: none. Views hold no data of their own. This file contains no
-- DROP, TRUNCATE, DELETE or ALTER on any table.
-- ============================================================================

CREATE OR REPLACE VIEW monitoring.course_lessons AS
SELECT l.id AS lesson_id, m."courseId" AS course_id, l.title AS lesson_title
FROM public."Lesson" l
JOIN public."Module" m ON m.id = l."moduleId";

CREATE OR REPLACE VIEW monitoring.quiz_attempts AS
SELECT "userId" AS user_id, "courseId" AS course_id, correct,
       ("createdAt" AT TIME ZONE 'UTC') AS created_at,
       "quizId" AS quiz_id
FROM public."QuizAttempt";

CREATE OR REPLACE VIEW monitoring.exercise_submissions AS
SELECT "userId" AS user_id, "courseId" AS course_id, passed,
       ("createdAt" AT TIME ZONE 'UTC') AS created_at,
       "exerciseId" AS exercise_id
FROM public."ExerciseSubmission";

CREATE OR REPLACE VIEW monitoring.quizzes AS
SELECT id, "lessonId" AS lesson_id
FROM public."Quiz";

CREATE OR REPLACE VIEW monitoring.exercises AS
SELECT id, "lessonId" AS lesson_id
FROM public."Exercise";

CREATE OR REPLACE VIEW monitoring.codo_wallets AS
SELECT "userId" AS user_id, "freeDay" AS free_day, "freeUsed" AS free_used
FROM public."CodoSparkWallet";

GRANT SELECT ON ALL TABLES IN SCHEMA monitoring TO grafana_ro;

-- Check afterwards (should list 22 views and 1 table, api_stats):
--   SELECT table_name, table_type FROM information_schema.tables WHERE table_schema = 'monitoring' ORDER BY 1;
