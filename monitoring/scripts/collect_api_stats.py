#!/usr/bin/env python3
"""
CodingKida API monitoring collector.

Reads the nginx access log, counts API responses per route and status class in
15-minute windows, and inserts the counts into monitoring.api_stats (Neon).

Safe by design:
  * It only READS the nginx log file. It never touches the app or its database.
  * It only writes counts (route, status class, number) - no IPs, users, tokens.
  * It uses a database login that can only INSERT into monitoring.api_stats.
  * It only processes COMPLETE 15-minute windows and ignores duplicates, so it is
    safe to run more than once and safe if a run is missed (it looks back 3 hours).

Usage:
  python3 collect_api_stats.py --dry-run     # print what it would insert, no database
  python3 collect_api_stats.py               # real run (needs MONITOR_DB_URL and psql)

Run it by hand whenever you want fresh API numbers (see monitoring/README.md), then
refresh the Grafana dashboard. No schedule is needed.

Environment:
  MONITOR_DB_URL      postgresql://monitoring_writer:PASSWORD@HOST/DB?sslmode=require
  NGINX_LOG_FILES     comma list; default = every /var/log/nginx/access.log* file (.gz is read too)
  LOOKBACK_HOURS      default 336 (14 days, about how long nginx keeps logs)
"""
import csv
import glob
import gzip
import io
import os
import re
import subprocess
import sys
from collections import defaultdict
from datetime import datetime, timedelta, timezone

BUCKET_MIN = 15
# Each run catches up on everything still in the nginx logs (nginx keeps about 14 days),
# so you can run it by hand whenever you want a report. Duplicates are ignored.
LOOKBACK_HOURS = int(os.environ.get("LOOKBACK_HOURS", "336"))
MAX_ROUTES = 300                      # keep at most this many distinct routes per run
MAX_DEPTH = 8                         # path segments kept
_env_files = os.environ.get("NGINX_LOG_FILES", "").strip()
if _env_files:
    LOG_FILES = [p.strip() for p in _env_files.split(",") if p.strip()]
else:
    # access.log, access.log.1, access.log.2.gz, ... (rotated and compressed by logrotate)
    LOG_FILES = sorted(glob.glob("/var/log/nginx/access.log*"))

# nginx "combined" format: ip - user [time] "METHOD /path HTTP/1.1" status bytes "ref" "ua"
LINE = re.compile(r'^\S+ \S+ \S+ \[(?P<ts>[^\]]+)\] "(?P<method>[A-Z]+) (?P<path>\S+)[^"]*" (?P<status>\d{3}) ')
UUID = re.compile(r'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$')
HEXID = re.compile(r'^[0-9a-fA-F]{16,}$')
CUID = re.compile(r'^c[a-z0-9]{24}$')
SAFE = re.compile(r'^[A-Za-z0-9_\-.~]+$')
SKIP_METHODS = {"OPTIONS", "HEAD"}


def normalise(path):
    """'/api/lessons/<uuid>/play?x=1' -> '/api/lessons/:id/play'. None if not an API path."""
    path = path.split("?", 1)[0]
    if path != "/api" and not path.startswith("/api/"):
        return None
    out = []
    for seg in [s for s in path.split("/") if s][:MAX_DEPTH]:
        if UUID.match(seg) or HEXID.match(seg) or CUID.match(seg):
            out.append(":id")
        elif seg.isdigit():
            out.append(":n")
        elif len(seg) > 40:
            out.append(":token")
        elif not SAFE.match(seg):
            out.append(":x")
        else:
            out.append(seg)
    return "/" + "/".join(out)


def status_class(code):
    if code >= 500:
        return "server"
    if code in (401, 403):
        return "auth"
    if code >= 400:
        return "client"
    return "ok"


def window():
    now = datetime.now(timezone.utc)
    end = now.replace(minute=(now.minute // BUCKET_MIN) * BUCKET_MIN, second=0, microsecond=0)
    return end - timedelta(hours=LOOKBACK_HOURS), end


def collect(start, end):
    counts = defaultdict(int)          # (bucket, route, class) -> hits
    non404 = set()                     # routes that returned something other than 404
    lines = matched = 0
    for path in LOG_FILES:
        try:
            if os.path.getmtime(path) < start.timestamp():
                continue
            if path.endswith(".gz"):
                fh = gzip.open(path, "rt", encoding="utf-8", errors="replace")
            else:
                fh = open(path, "r", encoding="utf-8", errors="replace")
        except OSError:
            continue
        with fh:
            for line in fh:
                lines += 1
                m = LINE.match(line)
                if not m or m.group("method") in SKIP_METHODS:
                    continue
                route_path = normalise(m.group("path"))
                if route_path is None:
                    continue
                try:
                    t = datetime.strptime(m.group("ts"), "%d/%b/%Y:%H:%M:%S %z").astimezone(timezone.utc)
                except ValueError:
                    continue
                if not (start <= t < end):
                    continue
                code = int(m.group("status"))
                route = m.group("method") + " " + route_path
                bucket = t.replace(minute=(t.minute // BUCKET_MIN) * BUCKET_MIN, second=0, microsecond=0)
                counts[(bucket, route, status_class(code))] += 1
                if code != 404:
                    non404.add(route)
                matched += 1
    return counts, non404, lines, matched


def tidy(counts, non404):
    """Merge scanner junk: routes that only ever returned 404, and routes beyond MAX_ROUTES."""
    merged = defaultdict(int)
    totals = defaultdict(int)
    for (_b, route, _c), n in counts.items():
        totals[route] += n
    keep = set(sorted((r for r in totals if r in non404), key=lambda r: -totals[r])[:MAX_ROUTES])
    for (bucket, route, cls), n in counts.items():
        if route not in non404:
            route = "(unmatched path)"
        elif route not in keep:
            route = "(other routes)"
        merged[(bucket, route, cls)] += n
    return merged


def rows(start, end, merged):
    out = [(b, r, c, n) for (b, r, c), n in merged.items()]
    # Heartbeat: one zero row per complete window, so quiet periods show as zero
    # (not as missing data) and the dashboard can tell the collector is alive.
    b = start
    while b < end:
        out.append((b, "(heartbeat)", "ok", 0))
        b += timedelta(minutes=BUCKET_MIN)
    return sorted(out)


def to_sql(data):
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    for b, r, c, n in data:
        w.writerow([b.isoformat(), r[:200], c, n])
    return (
        "BEGIN;\n"
        "CREATE TEMP TABLE _in (bucket timestamptz, route text, status_class text, hits integer) ON COMMIT DROP;\n"
        "\\copy _in FROM STDIN WITH (FORMAT csv)\n"
        + buf.getvalue()
        + "\\.\n"
        "INSERT INTO monitoring.api_stats (bucket, route, status_class, hits)\n"
        "SELECT bucket, route, status_class, sum(hits) FROM _in GROUP BY 1, 2, 3\n"
        "ON CONFLICT DO NOTHING;\n"
        "COMMIT;\n"
    )


def main():
    dry = "--dry-run" in sys.argv
    start, end = window()
    counts, non404, lines, matched = collect(start, end)
    data = rows(start, end, tidy(counts, non404))
    print("%s window %s -> %s | log lines read: %d | API requests counted: %d | rows: %d"
          % (datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%SZ"), start.isoformat(), end.isoformat(),
             lines, matched, len(data)))
    if dry:
        # Summary per route and result (busiest first), so you can check the routes look right.
        per = defaultdict(int)
        for b, r, c, n in data:
            if r != "(heartbeat)":
                per[(r, c)] += n
        print("Busiest APIs in this window (route, result, responses):")
        for (r, c), n in sorted(per.items(), key=lambda kv: -kv[1])[:40]:
            print("  %-60s %-7s %d" % (r, c, n))
        if len(per) > 40:
            print("  ... %d more route/result combinations" % (len(per) - 40))
        print("(plus %d empty heartbeat rows that mark quiet 15-minute windows)"
              % sum(1 for row in data if row[1] == "(heartbeat)"))
        return 0
    url = os.environ.get("MONITOR_DB_URL")
    if not url:
        print("MONITOR_DB_URL is not set", file=sys.stderr)
        return 2
    subprocess.run(["psql", url, "-X", "-q", "-v", "ON_ERROR_STOP=1"],
                   input=to_sql(data), text=True, check=True, timeout=60)
    print("inserted (duplicates ignored)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
