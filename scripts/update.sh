#!/bin/bash
# ============================================================
#  IP Address Manager — Update Script
#  Usage:
#    Terminal:  sudo bash /opt/ip-manager/scripts/update.sh
#    Alias:     ip-manager-update
#    In-app:    triggered via Settings → Updates (runs as root via sudoers)
#
#  With --api-mode stdout emits structured events the browser parses
#  for a live progress bar.  Without it, normal coloured output.
# ============================================================

APP_DIR="/opt/ip-manager"
SERVICE="ip-manager-api"
RESULT_FILE="$APP_DIR/server/.update-result.json"
API_MODE=false

for arg in "$@"; do [ "$arg" = "--api-mode" ] && API_MODE=true; done

# ── Colours (terminal only) ───────────────────────────────────
if [ "$API_MODE" = false ]; then
  G="\033[0;32m" B="\033[0;34m" Y="\033[1;33m" R="\033[0;31m" N="\033[0m"
else
  G="" B="" Y="" R="" N=""
fi

STEP_N=0; STEP_TOTAL=5

step()    { STEP_N=$((STEP_N+1))
            [ "$API_MODE" = true ] && echo "STEP:${STEP_N}:${STEP_TOTAL}:$1" \
                                   || echo -e "${B}[$STEP_N/$STEP_TOTAL]${N} $1"; }
log()     { [ "$API_MODE" = true ] && echo "LOG:$1"           || echo "  $1"; }
succeed() { [ "$API_MODE" = true ] && echo "OK:$1"            || echo -e "${G}✓ $1${N}"; }
fail_out(){ [ "$API_MODE" = true ] && echo "FAIL:$1"          || echo -e "${R}✗ $1${N}"; }

# ── Write persistent result so UI can read it after restart ──
write_result() {
  local status="$1" msg="$2" log="$3" ts
  ts=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
  msg=$(printf '%s' "$msg" | python3 -c "import sys,json; print(json.dumps(sys.stdin.read()))" 2>/dev/null || echo "\"$msg\"")
  log=$(printf '%s' "$log" | python3 -c "import sys,json; print(json.dumps(sys.stdin.read()))" 2>/dev/null || echo "\"\"")
  printf '{"status":"%s","message":%s,"log":%s,"timestamp":"%s"}\n' \
    "$status" "$msg" "$log" "$ts" > "$RESULT_FILE"
  chown www-data:www-data "$RESULT_FILE" 2>/dev/null || true
}

# ── Root check ────────────────────────────────────────────────
if [ "$EUID" -ne 0 ]; then
  echo -e "${R}[ERROR]${N} Run as root: sudo bash $0"; exit 1
fi

# ── Ensure rclone is installed (silent — new dependency as of v1.26) ──────────
if ! command -v rclone &>/dev/null; then
  [ "$API_MODE" = true ] && echo "LOG:Installing rclone (new dependency)…" \
                         || log "Installing rclone…"
  apt-get install -y -qq rclone 2>/dev/null || true
  # Pre-create rclone.conf if it doesn't exist yet
  if [ ! -f "$APP_DIR/server/rclone.conf" ]; then
    touch "$APP_DIR/server/rclone.conf"
    chown www-data:www-data "$APP_DIR/server/rclone.conf"
    chmod 600 "$APP_DIR/server/rclone.conf"
  fi
fi

# ── Migrate: ensure service runs as root, not www-data (changed in v1.27.5) ───
# The service previously ran as www-data and used a sudoers entry to escalate
# for in-browser updates. LXC containers don't need this — root inside the
# container is the appropriate user. Migrate existing installs automatically.
SERVICE_FILE="/etc/systemd/system/${SERVICE}.service"
if [ -f "$SERVICE_FILE" ] && grep -q "^User=www-data" "$SERVICE_FILE" 2>/dev/null; then
  [ "$API_MODE" = true ] && echo "LOG:Migrating service to run as root (removing www-data user)…" \
                         || log "Migrating service to run as root…"
  sed -i 's/^User=www-data/User=root/' "$SERVICE_FILE"
  systemctl daemon-reload
fi
# Remove legacy sudoers entry if present
rm -f /etc/sudoers.d/ip-manager-update

# ── Migrate: bump Nginx proxy_read_timeout to 300s (changed in v1.29.1) ───────
# The old default of 30s caused in-browser updates to appear hung because
# npm install can take 60-120s with no output, triggering a Nginx timeout
# that cut the SSE stream mid-update.
NGINX_CONF="/etc/nginx/sites-available/ip-manager"
if [ -f "$NGINX_CONF" ] && grep -q "proxy_read_timeout 30s" "$NGINX_CONF" 2>/dev/null; then
  [ "$API_MODE" = true ] && echo "LOG:Patching Nginx proxy_read_timeout 30s → 300s…" \
                         || log "Patching Nginx proxy_read_timeout…"
  sed -i 's/proxy_read_timeout 30s/proxy_read_timeout 300s/' "$NGINX_CONF"
  nginx -t -q 2>/dev/null && systemctl reload nginx || true
fi

# ── Protect credentials.env across git pull ───────────────────────────────────
# credentials.env must never be lost during an update:
#  - v1.29.0 removed it from git tracking; older installs still have it tracked
#    so git pull would abort ("local changes would be overwritten").
#  - Even on up-to-date installs, git pull can delete the file if an ancestor
#    commit had it tracked and a later commit removed it — wiping live creds.
# Fix: stash a copy before pulling, restore it afterwards if missing/changed.
CREDS_FILE="$APP_DIR/server/credentials.env"
CREDS_BACKUP=""
if [ -f "$CREDS_FILE" ]; then
  CREDS_BACKUP=$(cat "$CREDS_FILE")
fi
# Untrack if still in git index (one-time migration for pre-v1.29.0 installs)
if git -C "$APP_DIR" ls-files --error-unmatch server/credentials.env &>/dev/null 2>&1; then
  [ "$API_MODE" = true ] && echo "LOG:Untracking credentials.env from git (one-time migration)…" \
                         || log "Untracking credentials.env from git…"
  git -C "$APP_DIR" rm --cached server/credentials.env 2>/dev/null || true
  grep -qxF 'server/credentials.env' "$APP_DIR/.gitignore" 2>/dev/null || \
    echo 'server/credentials.env' >> "$APP_DIR/.gitignore"
fi

# ── Save rollback point ───────────────────────────────────────
exec 9>/run/lock/ip-manager-update.lock
flock -n 9 || { fail_out "An update is already running"; exit 1; }
ROLLBACK_HASH=$(git -C "$APP_DIR" rev-parse HEAD) || exit 1
# The installer removes marketing assets from existing deployments.
if ! git -C "$APP_DIR" diff --quiet HEAD -- . ':(exclude)marketing/**'; then
  fail_out "Local changes detected. Preserve them before updating."
  exit 1
fi
BACKUP=$(mktemp -d "$APP_DIR/.rollback.XXXXXXXX") || exit 1
ERROR_LOG=""
artifacts=(dist node_modules package-lock.json server/node_modules server/package-lock.json)
mkdir -p "$BACKUP/server" || exit 1
for artifact in "${artifacts[@]}"; do
  if [ -e "$APP_DIR/$artifact" ]; then
    cp -a "$APP_DIR/$artifact" "$BACKUP/$artifact" || {
      fail_out "Could not preserve previous installation"
      exit 1
    }
  fi
done

restart_and_check() {
  systemctl restart "$SERVICE" || return 1
  for attempt in {1..20}; do
    if systemctl is-active --quiet "$SERVICE" &&
       curl -fsS --max-time 2 http://127.0.0.1:3001/api/auth/status 2>/dev/null | grep -q '"authenticated"'; then
      return 0
    fi
    sleep 1
  done
  return 1
}

restore_release() {
  git -C "$APP_DIR" reset --keep "$ROLLBACK_HASH" || return 1
  for artifact in "${artifacts[@]}"; do
    rm -rf "$APP_DIR/$artifact" || return 1
    if [ -e "$BACKUP/$artifact" ]; then
      cp -a "$BACKUP/$artifact" "$APP_DIR/$artifact" || return 1
    fi
  done
  restart_and_check
}

rollback() {
  local reason="$1"
  log "Restoring previous installation"
  if restore_release; then
    write_result "failed" "$reason. Previous version restored." "$ERROR_LOG"
    log "Previous version restored and responding"
    rm -rf "$BACKUP"
  else
    write_result "failed" "$reason. Recovery failed. Check $BACKUP" "$ERROR_LOG"
    fail_out "Recovery failed. Previous artifacts retained at $BACKUP"
  fi
  exit 1
}

# ── Step 1: git pull ──────────────────────────────────────────
step "Fetching latest code"
PULL_OUT=$(git -C "$APP_DIR" pull --ff-only 2>&1); PULL_EXIT=$?
log "$PULL_OUT"
if [ $PULL_EXIT -ne 0 ]; then
  fail_out "git pull failed"; ERROR_LOG="git pull failed:\n$PULL_OUT\n"
  write_result "failed" "git pull failed" "$ERROR_LOG"
  rm -rf "$BACKUP"
  exit 1
fi
# Restore credentials.env ONLY if git pull deleted it.
# Do NOT restore if the content merely changed — the bcrypt migration
# (v2.0.0+) intentionally rewrites the file to replace plaintext with a
# hash. Blindly restoring the plaintext backup would undo that migration.
if [ -n "$CREDS_BACKUP" ] && [ ! -f "$CREDS_FILE" ]; then
  [ "$API_MODE" = true ] && echo "LOG:Restoring credentials.env (deleted by git pull)…" \
                         || log "Restoring credentials.env (deleted by git pull)…"
  printf '%s' "$CREDS_BACKUP" > "$CREDS_FILE"
  chmod 600 "$CREDS_FILE"
fi
succeed "Code updated"

# ── Refresh system wrapper (/usr/local/bin/ip-manager-update) ─────────────────
# Re-write the wrapper from install.sh so it stays current on every update.
# This is what protects credentials.env for all future updates — including on
# installs that predate this mechanism and have only the old thin wrapper.
WRAPPER_SRC=$(grep -A50 "cat > /usr/local/bin/ip-manager-update <<'WRAPPER'" \
  "$APP_DIR/install.sh" 2>/dev/null | tail -n +2 | sed "/^WRAPPER$/q" | head -n -1)
if [ -n "$WRAPPER_SRC" ]; then
  printf '#!/bin/bash\n%s\n' "$WRAPPER_SRC" > /usr/local/bin/ip-manager-update
  chmod +x /usr/local/bin/ip-manager-update
  [ "$API_MODE" = true ] && echo "LOG:System wrapper updated." \
                         || log "System wrapper updated"
fi

# ── Step 2: npm install (frontend) ────────────────────────────
step "Installing frontend dependencies"
cd "$APP_DIR"
# Remove node_modules and package-lock.json before installing.
# This ensures platform-specific optional packages (e.g. rollup native
# binaries) are resolved for the current OS/arch rather than whatever
# platform generated the committed lockfile.
rm -rf node_modules package-lock.json
NPM_OUT=$(npm install 2>&1); NPM_EXIT=$?
log "$(echo "$NPM_OUT" | tail -3)"
if [ $NPM_EXIT -ne 0 ]; then
  fail_out "npm install failed"; ERROR_LOG="npm install failed:\n$NPM_OUT\n"
  rollback "npm install failed"
fi
succeed "Frontend dependencies ready"

# ── Step 3: build ─────────────────────────────────────────────
step "Building app"
BUILD_OUT=$(npm run build 2>&1); BUILD_EXIT=$?
log "$(echo "$BUILD_OUT" | grep -E 'built in|error' | head -3)"
if [ $BUILD_EXIT -ne 0 ]; then
  fail_out "Build failed"; ERROR_LOG="Build failed:\n$BUILD_OUT\n"
  rollback "Build failed"
fi
succeed "App built"

# ── Step 4: npm install (server) ──────────────────────────────
step "Updating server packages"
cd "$APP_DIR/server"
SRV_OUT=$(npm install 2>&1); SRV_EXIT=$?
log "$(echo "$SRV_OUT" | tail -3)"
if [ $SRV_EXIT -ne 0 ]; then
  fail_out "Server npm install failed"; ERROR_LOG="Server npm install failed:\n$SRV_OUT\n"
  rollback "Server npm install failed"
fi
succeed "Server packages ready"

# ── Step 5: restart ───────────────────────────────────────────
step "Restarting service"
[ "$API_MODE" = true ] && echo "RESTARTING:Service restarting — reconnecting shortly…" \
                       || echo -e "${B}Restarting ${SERVICE}…${N}"
restart_and_check || rollback "Updated service did not start"
write_result "success" "Update complete" ""
rm -rf "$BACKUP"
succeed "Service restarted"

[ "$API_MODE" = false ] && echo -e "\n${G}Update complete!${N}\n"
