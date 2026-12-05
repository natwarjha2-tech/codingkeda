-- ============================================================================
-- Rollback: removes ONLY the monitoring objects created by
-- 01_create_monitoring_views_and_readonly_user.sql
-- ============================================================================
-- This is the only file in the monitoring folder that contains DROP statements.
-- It touches nothing but the "monitoring" schema (views) and the "grafana_ro"
-- role. No application table or row is affected. The views hold no data of
-- their own, so dropping them loses nothing.
--
-- Use it to:
--   * remove monitoring completely, or
--   * temporarily clear the views before a Prisma migration that changes a
--     column the views read (then re-run file 01 afterwards).
-- Run it yourself in the Neon SQL Editor.
-- ============================================================================

-- NOTE: this also removes monitoring.api_stats (the API monitoring counts) if
-- file 02 was run. That table only holds monitoring counts, never app data.
DROP SCHEMA IF EXISTS monitoring CASCADE;

-- The roles own nothing, so these are safe.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM grafana_ro;
DROP ROLE IF EXISTS grafana_ro;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM monitoring_writer;
DROP ROLE IF EXISTS monitoring_writer;
