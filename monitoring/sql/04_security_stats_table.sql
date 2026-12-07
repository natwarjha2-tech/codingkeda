-- ============================================================================
-- CodingKida monitoring: one small table for the "Security watch" panels
-- ============================================================================
-- RUN THIS YOURSELF in the Neon SQL Editor, AFTER files 01, 02 and 03.
--
-- WHAT IT DOES (all additive, nothing existing is changed or deleted):
--   1. Creates ONE new table, monitoring.security_stats, in the "monitoring" schema.
--      Each row = "in this 15-minute window, this suspicious signal happened N times".
--      Examples: probe attempts for .env files, failed logins, hacking tools.
--      It stores counts only. NO IP addresses, NO user ids, NO request bodies,
--      NO tokens. IP addresses are only used in memory by the collector to count
--      "requests from the busiest single visitor"; they are never saved.
--   2. Lets the existing write-only login "monitoring_writer" INSERT into it
--      (insert only; it cannot read, change or delete anything).
--   3. Lets the existing read-only login "grafana_ro" read it.
--
-- It has no link to any app table, so the website, mobile and desktop apps are
-- not affected in any way.
--
-- DATA-LOSS RISK: none. This file only CREATEs a new table and GRANTs access.
-- It contains no DROP, TRUNCATE, DELETE or ALTER on any existing table.
-- ============================================================================

CREATE TABLE IF NOT EXISTS monitoring.security_stats (
  bucket  timestamptz NOT NULL,   -- start of the 15-minute window (UTC)
  signal  text        NOT NULL,   -- probe | tool | login_fail | admin_denied | rate_limited | busiest_visitor | suspicious_visitors
  detail  text        NOT NULL,   -- e.g. '.env / secret files', 'curl', 'POST /api/auth/login' ('' when not needed)
  hits    integer     NOT NULL,   -- count (for busiest_visitor: requests from the single busiest visitor)
  PRIMARY KEY (bucket, signal, detail)
);

CREATE INDEX IF NOT EXISTS security_stats_signal_bucket_idx ON monitoring.security_stats (signal, bucket);

GRANT INSERT ON monitoring.security_stats TO monitoring_writer;   -- insert only
GRANT SELECT ON monitoring.security_stats TO grafana_ro;          -- read only

-- Check afterwards (should show 0 until the collector runs):
--   SELECT count(*) FROM monitoring.security_stats;
