#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Safe deploy for CodingKida on EC2 (run by .github/workflows/deploy.yml).
# Visitors never see a half-built site: the new version is built in a second
# folder, started and checked, and traffic moves to it only when it is healthy.
#
# Folders: the site runs from ~/codingkeda (A) or ~/codingkeda-b (B).
#          ~/codingkeda-live points at the one serving visitors.
#          .env and the server-only scripts/ folder (gitignored, e.g.
#          scripts/pronunciation-fixes.json) stay in ~/codingkeda as before;
#          ~/codingkeda-b/.env and ~/codingkeda-b/scripts link to them.
#
#  1. Build the new version in the OTHER folder (git, npm install, prisma, build).
#     The live site is not touched.
#  2. Start it on port 3001 and check /api/health + the home page (up to 2 min).
#     Not healthy → it is stopped, the deploy fails, visitors stay on the old version.
#  3. Nginx moves visitors to 3001 (graceful reload: no request is dropped).
#  4. The main PM2 app "codingkeda" restarts from the new folder on port 3000, is
#     checked the same way, and Nginx moves visitors back to 3000. Port 3000 and the
#     PM2 name stay the same, so the cron jobs, logs and monitoring keep working.
#  5. The temporary 3001 app is removed.
#
# First run only: Nginx's proxy_pass is pointed at an upstream file Nginx can switch
# (a backup of the site file is kept in /etc/nginx/), and ~/codingkeda-b is created.
#
# Roll back to the previous version (already built in the other folder, no build):
#   bash ~/codingkeda-live/deploy/safe-deploy.sh --rollback
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

A="$HOME/codingkeda"
B="$HOME/codingkeda-b"
LIVE="$HOME/codingkeda-live"
SITE="/etc/nginx/sites-enabled/codingkeda"
UPSTREAM_CONF="/etc/nginx/conf.d/codingkeda-upstream.conf"
MAIN="codingkeda"
TEMP="codingkeda-next"
MAIN_PORT=3000
TEMP_PORT=3001
DRAIN_SECONDS=15
ROLLBACK=0
[ "${1:-}" = "--rollback" ] && ROLLBACK=1

log() { echo "== $*"; }

# Healthy = /api/health answers AND the home page renders (needs the database).
healthy() {
  local port=$1
  for _ in $(seq 1 60); do
    if curl -fsS --max-time 5 "http://127.0.0.1:$port/api/health" >/dev/null 2>&1 &&
       curl -fsS --max-time 20 -o /dev/null "http://127.0.0.1:$port/" >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  return 1
}

point_nginx() {
  echo "upstream codingkeda_app { server 127.0.0.1:$1; }" | sudo tee "$UPSTREAM_CONF" >/dev/null
  sudo nginx -t -q
  sudo nginx -s reload
  log "Nginx now sends visitors to port $1"
}

# ── One-time: let Nginx switch between ports ────────────────────────────────
if ! sudo grep -q "proxy_pass http://codingkeda_app;" "$SITE"; then
  log "One-time setup: Nginx upstream"
  BACKUP="/etc/nginx/codingkeda-site.bak-$(date +%F-%H%M%S)"   # outside sites-enabled (never loaded)
  sudo cp -L "$SITE" "$BACKUP"
  echo "upstream codingkeda_app { server 127.0.0.1:$MAIN_PORT; }" | sudo tee "$UPSTREAM_CONF" >/dev/null
  sudo sed -i --follow-symlinks 's#proxy_pass http://localhost:3000;#proxy_pass http://codingkeda_app;#' "$SITE"
  if ! sudo grep -q "proxy_pass http://codingkeda_app;" "$SITE" || ! sudo nginx -t -q; then
    log "Nginx setup failed: restoring the original config. Nothing else changed."
    sudo cp "$BACKUP" "$(readlink -f "$SITE")"
    sudo rm -f "$UPSTREAM_CONF"
    exit 1
  fi
  sudo nginx -s reload
  log "Nginx setup done (backup: $BACKUP)"
fi

# ── Which folder is live, which gets the new version ────────────────────────
[ -L "$LIVE" ] || ln -sfn "$A" "$LIVE"
ACTIVE="$(readlink -f "$LIVE")"
if [ "$ACTIVE" = "$A" ]; then NEXT="$B"; else NEXT="$A"; fi
log "Live: $ACTIVE  →  new version goes to: $NEXT"

if [ ! -d "$NEXT/.git" ]; then
  [ "$ROLLBACK" = 1 ] && { log "No previous version to roll back to."; exit 1; }
  log "One-time setup: creating $NEXT"
  git clone --quiet "$A" "$NEXT"
  git -C "$NEXT" remote set-url origin "$(git -C "$A" remote get-url origin)"
fi
# Server-only files (gitignored) live in A; B shares them.
if [ "$NEXT" = "$B" ]; then
  [ -e "$B/.env" ] || ln -s "$A/.env" "$B/.env"
  [ -e "$B/scripts" ] || { [ -d "$A/scripts" ] && ln -s "$A/scripts" "$B/scripts"; } || true
fi

cd "$NEXT"
if [ "$ROLLBACK" = 0 ]; then
  # ── 1. Build (live site untouched) ─────────────────────────────────────────
  log "Getting the latest code"
  git fetch --quiet origin main
  git reset --hard --quiet origin/main
  log "Ensuring ffmpeg is installed (needed by video-processor)"
  if ! command -v ffmpeg >/dev/null 2>&1; then
    sudo apt-get update && sudo apt-get install -y ffmpeg
  fi
  log "Installing dependencies"
  npm install
  log "Generating Prisma client"
  npx prisma generate
  log "Applying DB migrations (no-op when none pending)"
  npx prisma migrate deploy
  log "Building Next.js"
  NODE_OPTIONS="--max-old-space-size=3072" npm run build
else
  log "Rollback: using the version already built in $NEXT"
  [ -d "$NEXT/.next" ] || { log "No build in $NEXT"; exit 1; }
fi

# ── 2. Start the new version on 3001 and check it ───────────────────────────
log "Starting the new version on port $TEMP_PORT"
pm2 delete "$TEMP" >/dev/null 2>&1 || true
PORT=$TEMP_PORT pm2 start npm --name "$TEMP" --cwd "$NEXT" -- start >/dev/null
if ! healthy $TEMP_PORT; then
  log "❌ The new version is NOT healthy. Visitors stay on the old version."
  pm2 logs "$TEMP" --lines 40 --nostream || true
  pm2 delete "$TEMP" >/dev/null 2>&1 || true
  exit 1
fi
log "New version is healthy"

# ── 3. Visitors → new version (3001) ─────────────────────────────────────────
point_nginx $TEMP_PORT
ln -sfn "$NEXT" "$LIVE"
sleep $DRAIN_SECONDS   # requests already on the old version finish

# ── 4. Main app (3000) restarts from the new folder, then visitors move back ─
log "Restarting $MAIN from $NEXT on port $MAIN_PORT"
pm2 delete "$MAIN" >/dev/null 2>&1 || true
PORT=$MAIN_PORT pm2 start npm --name "$MAIN" --cwd "$NEXT" -- start >/dev/null
if ! healthy $MAIN_PORT; then
  log "⚠️  Port $MAIN_PORT did not come up. Visitors stay on the new version at port $TEMP_PORT."
  pm2 logs "$MAIN" --lines 40 --nostream || true
  pm2 save >/dev/null
  exit 1
fi
point_nginx $MAIN_PORT
sleep $DRAIN_SECONDS

# ── 5. Remove the temporary app ─────────────────────────────────────────────
pm2 delete "$TEMP" >/dev/null 2>&1 || true
pm2 save >/dev/null
log "✅ Deploy complete: $(git -C "$NEXT" log --oneline -1)"
