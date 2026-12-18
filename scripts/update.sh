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

# The detached web worker receives milestones separately from CLI step labels.
stage() {
  if [ -n "${IPM_JOB_ID:-}" ]; then echo "STAGE:$1"; fi
}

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
  if [ -n "${IPM_JOB_ID:-}" ]; then log=""; fi
  log=$(printf '%s' "$log" | python3 -c "import sys,json; print(json.dumps(sys.stdin.read()))" 2>/dev/null || echo "\"\"")
  local job=""
  if [[ "${IPM_JOB_ID:-}" =~ ^[a-f0-9-]{36}$ ]]; then job="$IPM_JOB_ID"; fi
  printf '{"runId":"%s","status":"%s","message":%s,"log":%s,"timestamp":"%s"}\n' \
    "$job" "$status" "$msg" "$log" "$ts" > "$RESULT_FILE"
  chmod 600 "$RESULT_FILE" 2>/dev/null || true
}

# ── Root check ────────────────────────────────────────────────
if [ "$EUID" -ne 0 ]; then
  echo -e "${R}[ERROR]${N} Run as root: sudo bash $0"; exit 1
fi

WRAPPER=/usr/local/bin/ip-manager-update
NODE_DIR="$APP_DIR/.runtime-node22"
NODE_OVERRIDE="/etc/systemd/system/${SERVICE}.service.d/22-ip-manager-runtime.conf"

# Keep the installer as the single source of the launcher. Never run the old
# launcher to identify it, since legacy copies can perform a full update.
wrapper_source() {
  awk '/^cat > .*ip-manager-update <<.*WRAPPER/ {inside=1;next} /^WRAPPER$/ {exit} inside {print}' "$APP_DIR/install.sh"
}
wrapper_current() {
  [ -f "$WRAPPER" ] && [ ! -L "$WRAPPER" ] && [ -x "$WRAPPER" ] &&
    grep -q 'scripts/update.sh' "$WRAPPER" && wrapper_source | cmp -s - "$WRAPPER"
}
repair_wrapper() {
  wrapper_current && return 0
  local stage saved
  if [ -L "$WRAPPER" ] || { [ -e "$WRAPPER" ] && [ ! -f "$WRAPPER" ]; }; then
    fail_out "Custom wrapper path. Review $WRAPPER before repair."
    return 1
  fi
  stage=$(mktemp "$WRAPPER.tmp.XXXXXXXX") || return 1
  if ! wrapper_source > "$stage" || ! grep -q 'scripts/update.sh' "$stage" ||
     ! grep -qx 'exit $EXIT_CODE' "$stage" || ! bash -n "$stage" || ! chmod 755 "$stage"; then
    rm -f "$stage"
    return 1
  fi
  if [ -f "$WRAPPER" ]; then
    saved=$(mktemp "$WRAPPER.previous.XXXXXXXX") || { rm -f "$stage"; return 1; }
    cat "$WRAPPER" > "$saved" || { rm -f "$stage"; return 1; }
    log "Saved previous shortcut at $saved"
  fi
  mv -f "$stage" "$WRAPPER" || { rm -f "$stage"; return 1; }
  wrapper_current
}

# Verify the actual systemd process, independent of the interactive shell PATH.
check_runtime() {
  local pid expected=/usr/bin/node exe
  pid=$(systemctl show "$SERVICE" -p MainPID --value) || return 1
  [[ "$pid" =~ ^[1-9][0-9]*$ ]] || return 1
  exe="/proc/$pid/exe"
  if [ -f "$NODE_OVERRIDE" ]; then expected="$NODE_DIR/node_modules/.bin/node"; fi
  [ "$exe" -ef "$expected" ] || return 1
  RUNNING_NODE=$("$expected" -v) || return 1
  [[ "$RUNNING_NODE" =~ ^v([0-9]+)\. ]] && [ "${BASH_REMATCH[1]}" -ge 22 ]
}

check_checkout() {
  local f
  [ "$(git config --bool core.sparseCheckout)" = true ] &&
    cmp -s "$(git rev-parse --git-path info/sparse-checkout)" scripts/deployment.paths || return 1
  for f in scripts/update.sh server/index.js dist/index.html package.json; do
    [ -s "$f" ] || return 1
  done
  for f in .github server/test server/api-manifest.json README.md ROADMAP.md IP_Manager_Roadmap.docx preview.png; do
    if [ -e "$f" ] || [ -L "$f" ]; then log "Review retained path $f"; return 1; fi
  done
  # User-created files under the former publishing paths must survive.
  for f in marketing wiki design site; do
    if [ -e "$f" ]; then log "Local $f path retained. Review its contents before moving anything."; fi
  done
  [ -z "$(git ls-files -- wiki marketing design site)" ]
}

api_ready() {
  systemctl is-active --quiet "$SERVICE" &&
    curl -fsS --max-time 2 http://127.0.0.1:3001/api/auth/status 2>/dev/null | grep -q '"authenticated"'
}

report_health() {
  local failed=0 size runtime=none
  if api_ready; then log "API responding"; else fail_out "Check systemctl status $SERVICE"; failed=1; fi
  if check_runtime; then log "Running Node $RUNNING_NODE"; else fail_out "Running service does not match the expected Node 22+ executable. Check systemctl show $SERVICE -p ExecStart -p DropInPaths"; failed=1; fi
  if check_checkout; then log "Application checkout verified"; else fail_out "Checkout incomplete. Review git status and sparse checkout settings. Preserve local edits."; failed=1; fi
  if wrapper_current; then log "Update shortcut verified"; else fail_out "Legacy or missing shortcut. Run bash $APP_DIR/scripts/update.sh --repair-wrapper"; failed=1; fi
  size=$(du -sh "$APP_DIR" 2>/dev/null | awk '{print $1}')
  if [ -d "$NODE_DIR" ]; then runtime=$(du -sh "$NODE_DIR" 2>/dev/null | awk '{print $1}'); fi
  log "Installation ${size:-unknown} including private runtime ${runtime:-unknown}"
  SUMMARY="API responding. Node $RUNNING_NODE. Checkout and shortcut verified. Installation ${size:-unknown} including private runtime ${runtime:-unknown}."
  return "$failed"
}

case "$*" in
  --check) cd "$APP_DIR" && report_health; exit $? ;;
  --repair-wrapper|--api-mode|"") ;;
  *) fail_out "Expected --check, --repair-wrapper, --api-mode or no arguments"; exit 2 ;;
esac

exec 9>/run/lock/ip-manager-update.lock
flock -n 9 || { fail_out "An update is already running"; exit 75; }
cd "$APP_DIR" || exit 1
if [ "$1" = --repair-wrapper ]; then
  repair_wrapper || { fail_out "Shortcut repair failed. Check $WRAPPER and install.sh"; exit 1; }
  succeed "Update shortcut verified"
  exit 0
fi
# After systemd restarts the API, its original event pipe can disappear.
# Persist the result even when there is no longer a process reading stdout.
early_failure() {
  fail_out "$1"
  write_result "failed" "$1" ""
  exit 1
}
ROLLBACK_HASH=$(git rev-parse HEAD) || exit 1
# Do not discard staged, unstaged or hidden edits, even in excluded paths.
if ! git diff --quiet || ! git diff --cached --quiet || git ls-files --error-unmatch server/credentials.env >/dev/null 2>&1; then
  early_failure "Local changes detected. Preserve them before updating."
fi
# Leave custom sparse checkouts alone. The installation owns only its own patterns.
SPARSE=$(git rev-parse --git-path info/sparse-checkout)
if [ "$(git config --bool core.sparseCheckout)" = true ] && ! cmp -s "$SPARSE" scripts/deployment.paths; then
  early_failure "Custom sparse checkout detected. No files changed."
fi
# Git can remove ignored files in directories it stops tracking. Refuse to
# sparsify if those directories contain anything outside the tracked release.
if [ -n "$(git ls-files --others -- .github server/test | head -1)" ]; then
  early_failure "Local files under .github or server/test. Move them to safety before updating."
fi
# Require room for a recovery copy and build workspace before any migration.
if [ -n "${IPM_JOB_ID:-}" ]; then
  free=$(df -Pk "$APP_DIR" | awk 'END {print $4}')
  required=$(du -sk dist node_modules server/node_modules 2>/dev/null | awk '{n+=$1} END {print n+524288}')
  [[ "$free" =~ ^[0-9]+$ ]] && [ "$free" -ge "$required" ] || early_failure "Insufficient disk space for recovery files and build"
  [[ "$IPM_TARGET" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || early_failure "Release mismatch"
fi
CREDS_FILE="$APP_DIR/server/credentials.env"
CREDS_BACKUP=""
if [ -f "$CREDS_FILE" ]; then CREDS_BACKUP=$(cat "$CREDS_FILE") || exit 1; fi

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

stage 2
BACKUP=$(mktemp -d "$APP_DIR/.rollback.XXXXXXXX") || exit 1
ERROR_LOG=""
ADDED_OVERRIDE=false
PRIVATE_NODE=false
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
  if [ "$API_MODE" = true ] && [ -z "${IPM_JOB_ID:-}" ]; then exec >>"$BACKUP/restart.log" 2>&1; fi
  systemctl restart "$SERVICE" || return 1
  for attempt in {1..20}; do
    if api_ready; then
      return 0
    fi
    sleep 1
  done
  return 1
}

verify_running_version() {
  local running
  running=$(curl -fsS --max-time 4 -D - -o /dev/null http://127.0.0.1:3001/api/auth/status | awk 'tolower($1)=="x-ip-manager-version:" {gsub(/\r/,"",$2); print $2}')
  [ -n "$1" ] && [ "$running" = "$1" ]
}

restore_release() {
  if [ "$ADDED_OVERRIDE" = true ]; then
    rm -f "$NODE_OVERRIDE" || return 1
    systemctl daemon-reload || return 1
  fi
  git -C "$APP_DIR" reset --keep "$ROLLBACK_HASH" || return 1
  for artifact in "${artifacts[@]}"; do
    rm -rf "$APP_DIR/$artifact" || return 1
    if [ -e "$BACKUP/$artifact" ]; then
      cp -a "$BACKUP/$artifact" "$APP_DIR/$artifact" || return 1
    fi
  done
  restart_and_check || return 1
  if [ -n "${IPM_JOB_ID:-}" ]; then
    verify_running_version "$IPM_PREVIOUS" || return 1
  fi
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
stage 3
step "Fetching latest code"
PULL_OUT=$(git -C "$APP_DIR" pull --quiet --ff-only 2>&1); PULL_EXIT=$?
[ $PULL_EXIT -eq 0 ] || log "$PULL_OUT"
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
log "Revision ${ROLLBACK_HASH:0:8} → $(git rev-parse --short=8 HEAD)"
succeed "Code updated"

# ── Step 2: npm install (frontend) ────────────────────────────
if [ -n "${IPM_JOB_ID:-}" ]; then
  downloaded=$(python3 -c 'import json; print(json.load(open("package.json"))["version"])')
  [ "$downloaded" = "$IPM_TARGET" ] || rollback "Release mismatch"
fi
stage 4
step "Preparing runtime and dependencies"
# Keep the original system Node and its service intact until the new build
# and native modules have passed. The private runtime is reusable on retry.
if [ -f "$NODE_OVERRIDE" ] || ! /usr/bin/node -e "process.exit(+process.versions.node.split('.')[0] >= 22 ? 0 : 1)"; then
  PRIVATE_NODE=true
  if ! grep -qx 'ExecStart=/usr/bin/node index.js' "$SERVICE_FILE"; then
    rollback "Custom service detected. Check the Node runtime before updating."
  fi
  if [ ! -e "$NODE_DIR" ]; then
    log "Installing a private Node 22 runtime for IP Manager"
    STAGE=$(mktemp -d "$APP_DIR/.node-stage.XXXXXXXX") || rollback "Cannot stage Node 22"
    if ! npm install --prefix "$STAGE" --no-audit --no-fund node@22.24.0 npm@10.9.11 >"$BACKUP/node-install.log" 2>&1; then
      ERROR_LOG=$(tail -20 "$BACKUP/node-install.log")
      rm -rf "$STAGE"
      rollback "Node 22 installation failed"
    fi
    mv "$STAGE" "$NODE_DIR" || rollback "Cannot activate Node 22"
  fi
  export PATH="$NODE_DIR/node_modules/.bin:$PATH"
  [ -x "$NODE_DIR/node_modules/.bin/node" ] && [ -x "$NODE_DIR/node_modules/.bin/npm" ] || rollback "Incomplete private runtime"
else
  export PATH="/usr/bin:$PATH"
fi
node -e "process.exit(+process.versions.node.split('.')[0] >= 22 ? 0 : 1)" || rollback "Node 22 or newer required"
log "Runtime $(node -v)"
cd "$APP_DIR" || rollback "Missing installation directory"
# Remove node_modules and package-lock.json before installing.
# This ensures platform-specific optional packages (e.g. rollup native
# binaries) are resolved for the current OS/arch rather than whatever
# platform generated the committed lockfile.
rm -rf node_modules package-lock.json || rollback "Cannot prepare frontend dependencies"
NPM_OUT=$(npm install --no-audit --no-fund 2>&1); NPM_EXIT=$?
[ $NPM_EXIT -eq 0 ] || log "$(echo "$NPM_OUT" | tail -8)"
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
[ -s "$APP_DIR/dist/index.html" ] && [ -d "$APP_DIR/dist/assets" ] || rollback "Incomplete frontend build"
succeed "App built"

# ── Step 4: npm install (server) ──────────────────────────────
step "Updating server packages"
cd "$APP_DIR/server" || rollback "Missing server directory"
# The old native binding may be compiled for a different Node ABI.
rm -rf node_modules package-lock.json || rollback "Could not prepare server dependencies"
SRV_OUT=$(npm install --no-audit --no-fund 2>&1); SRV_EXIT=$?
[ $SRV_EXIT -eq 0 ] || log "$(echo "$SRV_OUT" | tail -8)"
if [ $SRV_EXIT -ne 0 ]; then
  fail_out "Server npm install failed"; ERROR_LOG="Server npm install failed:\n$SRV_OUT\n"
  rollback "Server npm install failed"
fi
node -e "require('better-sqlite3')(':memory:').close()" || rollback "SQLite startup check failed"
cd "$APP_DIR" || rollback "Missing installation directory"
if [ "$PRIVATE_NODE" = true ]; then
  printf '[Service]\nExecStart=\nExecStart=%s/node_modules/.bin/node index.js\n' "$NODE_DIR" > "$BACKUP/runtime.conf" || rollback "Cannot stage service runtime"
  if [ -e "$NODE_OVERRIDE" ]; then
    cmp -s "$BACKUP/runtime.conf" "$NODE_OVERRIDE" || rollback "Custom service override detected"
  else
    mkdir -p "$(dirname "$NODE_OVERRIDE")" || rollback "Cannot create service override directory"
    ADDED_OVERRIDE=true
    install -m 644 "$BACKUP/runtime.conf" "$NODE_OVERRIDE" || rollback "Cannot activate service runtime"
    systemctl daemon-reload || rollback "Cannot reload service definition"
  fi
fi
succeed "Server packages ready"

# ── Step 5: restart ───────────────────────────────────────────
stage 5
step "Restarting service"
[ "$API_MODE" = true ] && echo "RESTARTING:Service restarting — reconnecting shortly…" \
                       || echo -e "${B}Restarting ${SERVICE}…${N}"
restart_and_check || rollback "Updated service did not respond. Check journalctl -u $SERVICE"
stage 6
if [ -n "${IPM_JOB_ID:-}" ]; then
  verify_running_version "$IPM_TARGET" || rollback "Version check failed"
fi
check_runtime || rollback "Running Node differs from the expected Node 22+ executable. Check systemctl show $SERVICE -p ExecStart -p DropInPaths"
# Only trim a verified release. Never delete directories by name.
if ! git sparse-checkout set --no-cone --stdin < scripts/deployment.paths; then
  fail_out "Application is running but checkout cleanup failed. Check local files."
  write_result "failed" "Application updated. Checkout cleanup needs attention." ""
  rm -rf "$BACKUP"
  exit 1
fi
if ! repair_wrapper; then
  rm -rf "$BACKUP"
  early_failure "Application updated. Shortcut repair failed. Review $WRAPPER and run bash $APP_DIR/scripts/update.sh --repair-wrapper"
fi
rm -rf "$BACKUP"
if ! report_health; then
  early_failure "Post-update verification failed. Run bash $APP_DIR/scripts/update.sh --check for details."
fi
write_result "success" "$SUMMARY" ""
succeed "Update complete"
exit 0
