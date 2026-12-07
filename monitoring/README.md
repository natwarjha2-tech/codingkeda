# CodingKida monitoring (Grafana business dashboard)

Everything here is **separate from the app**. No file in `app/`, `components/`, `prisma/` or the mobile and desktop apps was changed. Deleting this whole folder changes nothing for students.

```
monitoring/
  README.md                                   <- this guide
  sql/01_create_monitoring_views_and_readonly_user.sql   <- you run this once in Neon
  sql/02_api_stats_table_and_writer.sql       <- API monitoring: one small table (run after 01)
  sql/03_learning_results_views.sql           <- extra views for quiz / exercise / Codo results (run after 02)
  sql/99_rollback_monitoring.sql              <- removes everything above
  grafana/codingkida-business-dashboard.json  <- import into Grafana (business metrics)
  grafana/codingkida-api-dashboard.json       <- import into Grafana (API monitoring)
  scripts/collect_api_stats.py                <- runs on the main server every 15 minutes
  scripts/collector.env.example               <- template for the collector's private settings
```

## How it works

```
Neon Postgres (real tables, unchanged)
   |  read-only views in a separate "monitoring" schema (no emails, passwords, phones)
   v
Grafana Cloud (free) -- logs in as "grafana_ro" (can only read those views)
   v
Dashboard: 21 business metrics, refreshed on demand (click the refresh button)
```

Why views and a separate user:
- Grafana does not check what SQL it is given, so it must never hold a login that can write or read private data.
- The views expose only ids, dates, statuses and amounts.
- Prisma only manages the `public` schema, so it does not see or change the `monitoring` schema.

## Setup (about 20 minutes)

### 1. Create the read-only user and views in Neon
1. Open `sql/01_create_monitoring_views_and_readonly_user.sql` and read the header.
2. Replace `CHANGE_ME_STRONG_PASSWORD` with a long random password. Save it in your password manager.
3. Neon console -> your project -> **SQL Editor** -> paste the whole file -> **Run**.
4. Check it worked:
   ```sql
   SELECT table_name FROM information_schema.views WHERE table_schema = 'monitoring' ORDER BY 1;
   ```
   You should see 16 views.

This only creates new things. It does not drop, alter or delete anything that exists.

### 2. Check Neon allows Grafana to connect
Neon console -> **Settings** -> **IP Allow**. If it is off (default), skip this. If it is on, add the Grafana Cloud IP ranges (Grafana Cloud docs, "allow list").

### 3. Create a free Grafana Cloud account
1. Go to grafana.com -> Sign up (free plan, no card).
2. Open your Grafana stack (`https://<name>.grafana.net`).

### 4. Add the database as a data source
Grafana -> **Connections** -> **Add new connection** -> **PostgreSQL**:

| Field | Value |
|---|---|
| Host URL | Your Neon **direct** host, with `:5432`. Neon console -> Connection Details. Turn **Pooled connection** off |
| Database | Your Neon database name |
| Username | `grafana_ro` |
| Password | the password from step 1 |
| TLS/SSL Mode | `require` |
| Version | 14 or higher (Neon runs 15/16/17) |
| Min time interval | `1m` |

Click **Save & test**. It must say "Database Connection OK".

### 5. Import the dashboard
Grafana -> **Dashboards** -> **New** -> **Import** -> upload `grafana/codingkida-business-dashboard.json`.
When asked for **CodingKida DB**, pick the PostgreSQL data source from step 4. Click **Import**.

If a panel says "datasource not found", open the dashboard settings -> JSON model and make sure the data source type matches yours (`grafana-postgresql-datasource` on current Grafana, `postgres` on older). Or edit one panel, re-pick the data source, and repeat for the rest.

### 6. Share it
- Make the dashboard a **TV / kiosk** view: open it and press `d` then `k`, or add `?kiosk` to the URL.
- Invite the team: Administration -> Users (check the free plan's user limit on grafana.com/pricing before inviting many people).

## The 21 metrics

| # | Panel | What it tells you |
|---|---|---|
| 1 | Registered students | Total student accounts (guests and admins excluded) |
| 2 | New sign-ups | Today / last 7 days / last 30 days |
| 3 | Enrolled students | Students with a course that has not expired |
| 4 | New enrollments | Today / last 7 days / last 30 days |
| 5 | Sign-up to paid conversion | % of students who paid for at least one course |
| 6 | Revenue per day | Bar chart of the last 30 days, courses only; days with no payments show 0 |
| 7 | Revenue by course | Which subject earns most |
| 9 | Payments success vs failed | Checkout health over 30 days |
| 11 | Enrollments by course | Which subject is most popular |
| 12 | Completion rate by course | Enrolled vs finished (completed every lesson) |
| 15 | Final tests and certificates | Tests taken, passed, certificates issued |
| 16 | Active students today | Learned at least 1 minute today, vs same weekday last week |
| 17 | DAU / WAU / MAU | Active students today, 7 days, 30 days |
| 18 | Learning minutes per active student | Today and last 7 days |
| 19 | Where active students learn | Desktop / Android / iOS / Web (estimate) |
| 22 | Quiz and exercise results | Quiz accuracy and exercise pass rate (30 days) |
| 23 | Average lesson rating | Stars and number of ratings |
| 24 | Live classes | Classes held and attendance % (30 days) |
| 25 | Codo AI and Spark sales | Paid questions, packs sold, Spark revenue (30 days) |

All dates use **India time**. Revenue is shown in rupees (stored as paise in the app, divided by 100).

Left out on purpose: top drop-off lessons, average progress by course, repeat purchases and expiring access, and revenue per paying student.

## The time box on the business dashboard does nothing

Every business panel uses a fixed window (today, last 7 days, last 30 days, or "right now"). Panels show **Today, Last 7 days and Last 30 days side by side**. Grafana only shows the refresh button together with the time box, so the time box is visible, but changing it does not change any number. Use only the refresh button next to it. Empty results show **0**, not "No data". (The API dashboard does use the time range, because it is a history of requests over time.)

## If some panels randomly show "No data" or a red triangle

Different panels failing on different refreshes is almost always the database connection limit. The read-only login allows 5 connections at once and the dashboard runs about 20 queries at the same moment. Fix it in Grafana (no database change):
Connections -> Data sources -> CodingKida DB -> **Connection limits** -> set **Max open** to `4` and **Max lifetime** to `300` -> Save & test. Queries then wait their turn instead of failing.

Also: Neon puts an idle database to sleep and wakes it on the first query, so the very first refresh after a quiet spell can fail. Click refresh again. Hover over a red triangle to read the exact error.

## Things to know (honest limits)

- **Platform split is an estimate.** The database records devices only for the mobile and desktop apps. Web visits are not recorded, so anyone without a registered app device shows as "Web or unknown". A student with both an app and the website is counted under the app.
- **Codo free questions are not logged**, only paid ones. Total Codo usage is higher than the panel shows.
- **Exercise pass rate counts every submission**, not every student. A student who tries five times and passes once counts as 1 pass and 4 fails.
- **Completion rate** counts a student as finished only when every lesson of the course is marked complete.
- **Ratings** are read from JSON inside the `SurveyResponse` table. Only lesson ratings with 1 to 5 stars are counted.
- **Freshness:** the dashboard does NOT auto-refresh. Data loads when you open it and updates when you click the refresh button (top right). This keeps load on the production database to zero while nobody is looking. Do not turn auto-refresh on; every refresh runs these queries on your production database (Neon compute time).
- **Later Prisma migrations:** a view depends on the columns it reads. If a future migration drops or changes the type of such a column, Postgres blocks it. Run `sql/99_rollback_monitoring.sql`, run your migration, then run `sql/01_...` again. The views only use stable columns, so this should be rare.

## API monitoring (success and failure per API)

Shows, for every API of the backend, how many responses were successful and how many failed, so you can see which API is breaking. Mobile, desktop and website all call the same APIs, so one view covers all three.

### How it works
```
nginx already logs every request (path + status code)  <- no app change
   |  every 15 minutes a small script counts them by API and result
   v
monitoring.api_stats table in Neon (counts only: no users, IPs, tokens)
   v
Grafana "CodingKida - API Monitoring" dashboard (same data source as before)
```
- The app code is not touched. The script only reads the nginx log file.
- IDs in paths are replaced, so `/api/lessons/8f3c.../play` becomes `/api/lessons/:id/play`. A hundred lessons count as one API instead of a hundred.
- Results are grouped as: **Success** (2xx/3xx), **401/403** (login or permission), **Other 4xx**, **5xx** (real server errors).
- Scanner and bot traffic to made-up URLs is merged into one row, `(unmatched path)`, so it does not flood the table.
- Data is at most about 15 to 30 minutes behind. Only completed 15-minute windows are saved.

### How 100 APIs fit on one dashboard
- One stacked chart for all APIs together (success vs failure over time).
- One sortable, filterable table with a row for every API (requests, success, 401/403, other 4xx, 5xx, 5xx %).
- Top 10 by errors and top 10 by traffic.
- An "APIs needing attention" table: 5% or more server errors with at least 20 requests. Empty means all good.
- An **API dropdown** at the top: pick one or several APIs and the bottom chart shows only those.

### Updating the API numbers (on demand, no schedule)

The API numbers come from the nginx log file, so there are two steps whenever you want a fresh report:

1. On the main server, as `ubuntu`:
   ```bash
   bash ~/codingkeda/monitoring/scripts/refresh-api-stats.sh
   ```
   It reads the nginx logs (up to the last 14 days, including the compressed older ones) and saves the new counts. It is safe to run as often as you like, and it never saves the same data twice.
2. In Grafana, click the **refresh** button.

Nothing runs in the background and there is no cron job. If you do not run step 1, the dashboard shows data only up to the last time you ran it ("Last data collected" tile). Nginx keeps about 14 days of logs, so run step 1 at least once every two weeks or older days are lost for good.

(If you ever want it automatic, a cron line that runs the same script every 15 minutes is all that is needed. Not required.)

### Setup (about 25 minutes)

**1. Create the table and the write-only login (Neon).**
Run `sql/01_...` first if you have not. Then open `sql/02_api_stats_table_and_writer.sql`, read the header, replace `CHANGE_ME_WRITER_PASSWORD` with a long random password, and run it in the Neon SQL Editor. It only creates new things.

**2. Prepare the main server** (SSH in as `ubuntu`):
```bash
# a. The collector uses the psql client and python3 (python3 is already on Ubuntu)
sudo apt install -y postgresql-client
python3 --version
psql --version

# b. The user must be able to read the nginx log
ls -l /var/log/nginx/access.log
groups          # should include "adm"; if not: sudo usermod -aG adm ubuntu  (then log out and in)

# c. Get the script (it is in the repo, so a normal git pull brings it)
cd ~/codingkeda && git pull origin main
```

**3. Test WITHOUT touching the database (dry run):**
```bash
python3 ~/codingkeda/monitoring/scripts/collect_api_stats.py --dry-run
```
It prints the window, how many log lines it read and a list of routes with counts. Check that routes look right (`GET /api/lessons/:id/play`, not raw ids). If it reads 0 lines, check the log path (`NGINX_LOG_FILES`) and permissions.

**4. Save the private database settings:**
```bash
cp ~/codingkeda/monitoring/scripts/collector.env.example ~/.codingkida-monitor.env
nano ~/.codingkida-monitor.env       # put the real writer password and your Neon direct host/db name
chmod 600 ~/.codingkida-monitor.env
```
This file lives in your home folder, outside the repo, and is never committed.

**5. One real run:**
```bash
. ~/.codingkida-monitor.env && python3 ~/codingkeda/monitoring/scripts/collect_api_stats.py
```
It should print `inserted (duplicates ignored)`. Running it again is safe (duplicates are ignored).

**6. Schedule it hourly, 9 am to 9 pm India time.** Cron uses the server clock. Run `date` first.
- If it shows UTC, `crontab -e` and add (03:30 to 15:30 UTC = 9:00 am to 9:00 pm IST):
  ```
  30 3-15 * * * . /home/ubuntu/.codingkida-monitor.env && /usr/bin/python3 /home/ubuntu/codingkeda/monitoring/scripts/collect_api_stats.py >> /home/ubuntu/codingkida-monitor.log 2>&1
  ```
- If it shows IST, use `0 9-21 * * *` in place of `30 3-15 * * *`.

Nothing is lost overnight: each run catches up on everything since the last run. You can also run `bash ~/codingkeda/monitoring/scripts/refresh-api-stats.sh` by hand at any time (see "Updating the API numbers" above). Grafana itself stays on manual refresh.

**7. Import the dashboard.** Grafana -> Dashboards -> New -> Import -> `grafana/codingkida-api-dashboard.json`, choose the same PostgreSQL data source as the business dashboard. The API dropdown stays empty until the first data arrives, so import it after step 5.

The dashboard is on-demand like the other one: it shows the last 24 hours and updates when you click refresh. Change the time range at the top right to look at a week.

### Limits to know
- It counts **responses** (what nginx saw). If nginx itself or the whole server is down, nothing is logged. Add an uptime check (separate step) for that.
- No response times yet. That needs one extra field in the nginx log format.
- Only paths starting with `/api/` are counted. The video playlists and pages are not.
- Everything is counted per nginx log, so requests answered by CloudFront or S3 directly (video segments) are not included.
- "Last data collected" on the dashboard shows when the collector last saved. If it is more than about 30 minutes old, the cron job has stopped.
- The table has no automatic cleanup. It grows slowly. To remove old rows yourself (after reviewing), in the Neon SQL Editor as the owner: `DELETE FROM monitoring.api_stats WHERE bucket < now() - interval '180 days';`

## Security watch (outsiders trying to break in)

A section at the bottom of the API dashboard. The same collector reads the same nginx log and counts suspicious requests into `monitoring.security_stats` (needs `sql/04_security_stats_table.sql`, run once in Neon). It is a warning light only: it does not block anyone, and it stores no IP addresses (they are counted in memory and dropped).

| Signal | What it counts |
|---|---|
| Hacking attempts (probes) | Requests for .env / secret files, .git, WordPress, phpMyAdmin, PHP/ASP scripts, `../` path tricks, backup files, code injection |
| Hacking tools / scripts | Requests from sqlmap, nikto, nmap, zgrab, curl, python-requests and similar, or with no browser name. Our website, desktop and mobile apps are not counted. The server's own local cron calls are ignored. |
| Failed logins and OTP attempts | 4xx answers on login, admin login, sign-up, OTP and password-reset APIs |
| Admin access denied | 401/403 on `/api/admin/...` |
| Rate limit hits | Any 429 answer |
| Fake API addresses | `/api/...` addresses that do not exist (the `(unmatched path)` row) |
| Busiest single visitor | Most requests from one address in one 15-minute slot, and most suspicious addresses at once |

If `sql/04` has not been run yet, the collector still saves API stats and prints a note that the security rows were not saved.

## Remove monitoring completely
1. Grafana: delete the dashboard and the data source.
2. Main server: `crontab -e` and delete the collector line; `rm ~/.codingkida-monitor.env`.
3. Neon SQL Editor: run `sql/99_rollback_monitoring.sql`. It only removes the `monitoring` schema (including the API counts table) and the `grafana_ro` and `monitoring_writer` users.
3. Delete this folder if you like. Nothing else references it.

## Later ideas (not built)
- Grafana alerts, for example "revenue is 0 today" or "payment failures above 10%".
- A second dashboard for servers, video playback and mobile crashes (needs new data collection, so it is a separate project).
