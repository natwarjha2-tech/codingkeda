-- ============================================================================
-- CodingKida API monitoring: one small table + a write-only login for the collector
-- ============================================================================
-- RUN THIS YOURSELF in the Neon SQL Editor, AFTER file 01 has been run
-- (it needs the "monitoring" schema and the "grafana_ro" role from file 01).
--
-- WHAT IT DOES (all additive, nothing existing is changed or deleted):
--   1. Creates ONE new table, monitoring.api_stats, in the "monitoring" schema.
--      Each row = "in this 15-minute window, this API got N responses of this kind".
--      It stores counts only. No user ids, no IP addresses, no request bodies,
--      no query strings, no tokens.
--   2. Creates a NEW login role "monitoring_writer" that can ONLY insert rows into
--      that one table. It cannot read your real tables, change or delete rows.
--   3. Lets the existing read-only role "grafana_ro" read the new table.
--
-- DATA-LOSS RISK: none. This file only CREATEs new objects. It contains no
-- DROP, TRUNCATE, DELETE or ALTER on any existing table.
--
-- BEFORE YOU RUN: replace CHANGE_ME_WRITER_PASSWORD with a long random password
-- (30+ characters), different from the grafana_ro password. You will put it in
-- a private file on the server (see monitoring/README.md). Never commit it.
--
-- SIZE: a few thousand small rows per day at most (the collector merges junk
-- routes). There is no automatic cleanup. If you ever want one, the README shows
-- a one-line DELETE you can run yourself for rows older than 180 days.
-- ============================================================================

CREATE TABLE IF NOT EXISTS monitoring.api_stats (
  bucket       timestamptz NOT NULL,   -- start of the 15-minute window (UTC)
  route        text        NOT NULL,   -- e.g. 'GET /api/lessons/:id/play' (ids replaced by :id)
  status_class text        NOT NULL,   -- ok (2xx/3xx) | auth (401/403) | client (other 4xx) | server (5xx)
  hits         integer     NOT NULL,   -- number of responses
  PRIMARY KEY (bucket, route, status_class)
);

CREATE INDEX IF NOT EXISTS api_stats_route_bucket_idx ON monitoring.api_stats (route, bucket);

-- >>> CHANGE THE PASSWORD BEFORE RUNNING <<<
CREATE ROLE monitoring_writer LOGIN PASSWORD 'CHANGE_ME_WRITER_PASSWORD';

ALTER ROLE monitoring_writer SET statement_timeout = '30s';
ALTER ROLE monitoring_writer CONNECTION LIMIT 2;

GRANT USAGE ON SCHEMA monitoring TO monitoring_writer;
GRANT INSERT ON monitoring.api_stats TO monitoring_writer;      -- insert only
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM monitoring_writer;

-- Grafana (read-only) can read the new table.
GRANT SELECT ON monitoring.api_stats TO grafana_ro;

-- Check afterwards (should show the empty table):
--   SELECT count(*) FROM monitoring.api_stats;
