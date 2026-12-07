#!/usr/bin/env python3
"""
CodingKida API monitoring collector.

Reads the nginx access log, counts API responses per route and status class in
15-minute windows, and inserts the counts into monitoring.api_stats (Neon).
It also counts suspicious traffic ("Security watch": probes for .env/.git/WordPress,
hacking tools, failed logins, admin access denied, rate limits) into
monitoring.security_stats. IP addresses are only counted in memory, never saved.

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
LINE = re.compile(r'^(?P<ip>\S+) \S+ \S+ \[(?P<ts>[^\]]+)\] "(?P<method>[A-Z]+) (?P<path>\S+)[^"]*" (?P<status>\d{3}) \S+(?: "[^"]*" "(?P<ua>[^"]*)")?')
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


# ── Security watch ──────────────────────────────────────────────────────────
# Each pattern family is one "probe" signal. Checked on the lower-cased path
# INCLUDING the query string (attack tricks often hide there).
PROBES = [
    (".env / secret files", re.compile(r'/\.env|/\.aws/|/credentials|/secrets?\.(json|ya?ml)|id_rsa')),
    (".git / source code", re.compile(r'/\.(git|svn|hg)(/|$)|/\.ds_store')),
    ("WordPress", re.compile(r'wp-(admin|login|content|includes|json|config)|xmlrpc\.php|/wordpress')),
    ("phpMyAdmin / database tools", re.compile(r'phpmyadmin|/pma(/|$)|adminer')),
    ("PHP / ASP / CGI scripts", re.compile(r'\.(php\d?|asp|aspx|jsp|cgi)($|[/?&])|/cgi-bin/')),
    ("Path tricks (../, /etc/passwd)", re.compile(r'\.\./|%2e%2e|/etc/passwd|/proc/self|win\.ini')),
    ("Backup / config files", re.compile(r'\.(sql|bak|old|backup|swp)($|\?)|/(config|settings|database)\.(json|ya?ml|ini|xml)|web\.config|docker-compose|/server-status|/actuator')),
    ("Code injection attempts", re.compile(r'<script|%3cscript|union(\s|%20|\+)+select|\$\{jndi|%24%7bjndi|base64_decode|eval\(')),
]
# Scripts and hacking tools (normal browsers and our own apps are NOT in this list;
# the mobile app uses okhttp / CFNetwork, the desktop app is Electron = Chrome).
TOOLS = re.compile(r'(sqlmap|nikto|nmap|masscan|zgrab|nuclei|wpscan|dirbuster|gobuster|ffuf|feroxbuster|'
                   r'acunetix|nessus|openvas|curl|wget|python-requests|python-urllib|aiohttp|httpx|'
                   r'go-http-client|libwww-perl|java/|apache-httpclient|scrapy|postmanruntime|insomnia)', re.I)
AUTH_ROUTES = {"/api/auth/" + r for r in ("login", "admin-login", "send-otp", "verify-otp", "forgot-password",
                                          "reset-password", "signup", "google", "change-password")}
LOCAL_IPS = {"127.0.0.1", "::1"}


def security_signals(ip, method, raw_path, code, ua, route_path):
    """Return the list of (signal, detail) a request triggers. No IP is ever returned."""
    out = []
    low = raw_path.lower()
    for name, rx in PROBES:
        if rx.search(low):
            out.append(("probe", name))
            break
    path_only = low.split("?", 1)[0]
    if ip not in LOCAL_IPS and not (path_only.startswith("/api/cron/") and code < 400):
        if ua is None or ua.strip() in ("", "-"):
            out.append(("tool", "(no browser name)"))
        else:
            m = TOOLS.search(ua)
            if m:
                out.append(("tool", m.group(1).lower().rstrip("/")))
    if route_path is not None:
        if method == "POST" and route_path in AUTH_ROUTES and 400 <= code < 500 and code != 404:
            out.append(("login_fail", method + " " + route_path))
        if route_path.startswith("/api/admin") and code in (401, 403):
            out.append(("admin_denied", method + " " + route_path))
    if code == 429:
        out.append(("rate_limited", (method + " " + route_path) if route_path else "(website page)"))
    return out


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
    sec = defaultdict(int)             # (bucket, signal, detail) -> hits
    per_ip = defaultdict(int)          # (bucket, ip) -> requests   (memory only, never saved)
    sus_ips = defaultdict(set)         # bucket -> ips that probed / used tools (memory only)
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
                if not m:
                    continue
                try:
                    t = datetime.strptime(m.group("ts"), "%d/%b/%Y:%H:%M:%S %z").astimezone(timezone.utc)
                except ValueError:
                    continue
                if not (start <= t < end):
                    continue
                code = int(m.group("status"))
                method, ip = m.group("method"), m.group("ip")
                route_path = normalise(m.group("path"))
                bucket = t.replace(minute=(t.minute // BUCKET_MIN) * BUCKET_MIN, second=0, microsecond=0)
                # Security watch: every request (website pages too), not only APIs.
                if ip not in LOCAL_IPS:
                    per_ip[(bucket, ip)] += 1
                for signal, detail in security_signals(ip, method, m.group("path"), code, m.group("ua"), route_path):
                    sec[(bucket, signal, detail)] += 1
                    if signal in ("probe", "tool"):
                        sus_ips[bucket].add(ip)
                # API stats (unchanged rules).
                if route_path is None or method in SKIP_METHODS:
                    continue
                route = method + " " + route_path
                counts[(bucket, route, status_class(code))] += 1
                if code != 404:
                    non404.add(route)
                matched += 1
    # Turn the in-memory IP counts into plain numbers; the IPs themselves are dropped here.
    busiest = defaultdict(int)
    for (bucket, _ip), n in per_ip.items():
        busiest[bucket] = max(busiest[bucket], n)
    for bucket, n in busiest.items():
        sec[(bucket, "busiest_visitor", "")] = n
    for bucket, ips in sus_ips.items():
        sec[(bucket, "suspicious_visitors", "")] = len(ips)
    return counts, non404, lines, matched, sec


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


def security_sql(sec):
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    for (b, s, d), n in sorted(sec.items()):
        w.writerow([b.isoformat(), s, d[:200], n])
    return (
        "BEGIN;\n"
        "CREATE TEMP TABLE _sec (bucket timestamptz, signal text, detail text, hits integer) ON COMMIT DROP;\n"
        "\\copy _sec FROM STDIN WITH (FORMAT csv)\n"
        + buf.getvalue()
        + "\\.\n"
        "INSERT INTO monitoring.security_stats (bucket, signal, detail, hits)\n"
        "SELECT bucket, signal, detail, max(hits) FROM _sec GROUP BY 1, 2, 3\n"
        "ON CONFLICT DO NOTHING;\n"
        "COMMIT;\n"
    )


def main():
    dry = "--dry-run" in sys.argv
    start, end = window()
    counts, non404, lines, matched, sec = collect(start, end)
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
        tot = defaultdict(int)
        peak = 0
        for (b, s, d), n in sec.items():
            if s == "busiest_visitor":
                peak = max(peak, n)
            elif s != "suspicious_visitors":
                tot[(s, d)] += n
        print("Security watch (signal, detail, count) - no IP addresses are stored:")
        for (s, d), n in sorted(tot.items(), key=lambda kv: -kv[1])[:30]:
            print("  %-14s %-45s %d" % (s, d, n))
        print("  busiest single visitor in one 15-minute window: %d requests" % peak)
        return 0
    url = os.environ.get("MONITOR_DB_URL")
    if not url:
        print("MONITOR_DB_URL is not set", file=sys.stderr)
        return 2
    subprocess.run(["psql", url, "-X", "-q", "-v", "ON_ERROR_STOP=1"],
                   input=to_sql(data), text=True, check=True, timeout=60)
    print("inserted (duplicates ignored)")
    # Security watch is saved separately, so API stats keep working even if the
    # security table (sql/04) has not been created yet.
    if sec:
        try:
            subprocess.run(["psql", url, "-X", "-q", "-v", "ON_ERROR_STOP=1"],
                           input=security_sql(sec), text=True, check=True, timeout=60)
            print("security watch: %d rows inserted (duplicates ignored)" % len(sec))
        except subprocess.CalledProcessError:
            print("security watch: NOT saved - run monitoring/sql/04_security_stats_table.sql in Neon first",
                  file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
