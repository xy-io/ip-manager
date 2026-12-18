#!/bin/bash
# ============================================================
#  IP Address Manager — LXC Install Script
#  Target: Ubuntu 24.04 LXC on Proxmox
#  - React frontend served by Nginx on port 80
#  - SQLite API server (Node/Express) on 127.0.0.1:3001
#  - Nginx proxies /api/ to the API server
# ============================================================

set -e  # Exit immediately if any command fails

# ── Config ───────────────────────────────────────────────────
REPO_URL="https://github.com/xy-io/ip-manager"
APP_DIR="/opt/ip-manager"
NGINX_SITE="ip-manager"
SERVICE_NAME="ip-manager-api"
NODE_VERSION="22"   # LTS

# ── Colours ──────────────────────────────────────────────────
GREEN="\033[0;32m"
BLUE="\033[0;34m"
YELLOW="\033[1;33m"
RED="\033[0;31m"
NC="\033[0m"

log()  { echo -e "${BLUE}[INFO]${NC}  $1"; }
ok()   { echo -e "${GREEN}[OK]${NC}    $1"; }
warn() { echo -e "${YELLOW}[WARN]${NC}  $1"; }
err()  { echo -e "${RED}[ERROR]${NC} $1"; exit 1; }

# ── Root check ───────────────────────────────────────────────
if [ "$EUID" -ne 0 ]; then
  err "Please run as root:  sudo bash install.sh"
fi

echo ""
echo -e "${GREEN}============================================${NC}"
echo -e "${GREEN}   IP Address Manager — Installer${NC}"
echo -e "${GREEN}============================================${NC}"
echo ""

# Re-running the installer must not replace an existing database, checkout or service.
if [ -d "$APP_DIR/.git" ] && [ -f "$APP_DIR/scripts/update.sh" ]; then
  log "Existing installation found. Using the updater."
  exec bash "$APP_DIR/scripts/update.sh"
fi
if [ -e "$APP_DIR" ] && [ -n "$(ls -A "$APP_DIR")" ]; then
  err "Existing directory is not an IP Manager installation. No files changed."
fi

# ── 1. System update ─────────────────────────────────────────
log "Updating package lists..."
apt-get update -qq
ok "Package lists updated"

# ── 2. Install dependencies ──────────────────────────────────
# build-essential is needed to compile better-sqlite3 native bindings
log "Installing dependencies (curl, git, nginx, build-essential, arp-scan, fping, rclone)..."
apt-get install -y -qq curl git nginx build-essential python3 arp-scan fping libcap2-bin rclone
ok "Dependencies installed"

# Grant arp-scan + fping the raw socket capability they need to send raw packets.
# The service runs as www-data (non-root); without setcap both tools fail silently.
log "Granting arp-scan raw socket capability (CAP_NET_RAW)..."
ARPSCAN_BIN=$(which arp-scan 2>/dev/null || echo "")
if [ -n "$ARPSCAN_BIN" ]; then
  setcap cap_net_raw+ep "$ARPSCAN_BIN"
  ok "arp-scan can now run without root (setcap cap_net_raw+ep $ARPSCAN_BIN)"
else
  warn "arp-scan not found in PATH — skipping setcap. ARP scan will fall back to kernel ARP cache."
fi

log "Granting fping raw socket capability (CAP_NET_RAW)..."
FPING_BIN=$(which fping 2>/dev/null || echo "")
if [ -n "$FPING_BIN" ]; then
  setcap cap_net_raw+ep "$FPING_BIN"
  ok "fping can now run without root (setcap cap_net_raw+ep $FPING_BIN)"
else
  warn "fping not found in PATH — ping/reachability checks will not work."
fi

# ── 3. Install Node.js ───────────────────────────────────────
if [ -x /usr/bin/node ] && /usr/bin/node -e "process.exit(+process.versions.node.split('.')[0] >= 22 ? 0 : 1)"; then
  CURRENT_NODE=$(node --version)
  ok "Node.js already installed ($CURRENT_NODE) — skipping"
else
  log "Installing Node.js $NODE_VERSION LTS..."
  (set -o pipefail; curl -fsSL https://deb.nodesource.com/setup_${NODE_VERSION}.x | bash - &>/dev/null)
  apt-get install -y -qq nodejs
  ok "Node.js $(node --version) installed"
fi

/usr/bin/node -e "process.exit(+process.versions.node.split('.')[0] >= 22 ? 0 : 1)" || err "Node 22 or newer is required"
export PATH="/usr/bin:$PATH"

# Fetch only the current branch and materialise the deployment files.
log "Fetching IP Manager..."
git clone --quiet --single-branch --filter=blob:none --no-checkout "$REPO_URL" "$APP_DIR"
git -C "$APP_DIR" show HEAD:scripts/deployment.paths | git -C "$APP_DIR" sparse-checkout set --no-cone --stdin
git -C "$APP_DIR" checkout --quiet
[ -s "$APP_DIR/server/index.js" ] && [ -s "$APP_DIR/scripts/update.sh" ] || err "Incomplete checkout"
ok "Application checkout ready"

# ── 5. Install frontend npm packages & build ─────────────────
log "Installing frontend npm packages..."
cd "$APP_DIR"
rm -rf node_modules package-lock.json
npm install --no-audit --no-fund
ok "Frontend packages installed"

log "Building React app (this may take a moment)..."
npm run build 2>&1 || err "React build failed — check output above"

# Verify the build actually produced output
[ -f "$APP_DIR/dist/index.html" ] || err "Build appeared to succeed but dist/index.html is missing"
[ -d "$APP_DIR/dist/assets" ]     || err "Build appeared to succeed but dist/assets/ is missing"
ok "App built — output in $APP_DIR/dist"

# ── 6. Install API server packages ───────────────────────────
log "Installing API server packages (Express + better-sqlite3)..."
cd "$APP_DIR/server"
npm install --no-audit --no-fund
node -e "require('better-sqlite3')(':memory:').close()" || err "SQLite startup check failed"
ok "API server packages installed"

# ── 6a. Set permissions so the service can write the database and credentials ─
log "Setting permissions on server directory..."
chown -R root:root "$APP_DIR/server"
# credentials.env is created automatically on first server start — no need to
# pre-create it here. The service runs as root so it can write anywhere.
# Pre-create rclone.conf so the service can write to it when users configure cloud backup
touch "$APP_DIR/server/rclone.conf"
chmod 600 "$APP_DIR/server/rclone.conf"
ok "Permissions set — server directory owned by root"

# ── 7. Create systemd service for the API ────────────────────
log "Creating systemd service for the API server..."

cat > /etc/systemd/system/${SERVICE_NAME}.service <<EOF
[Unit]
Description=IP Address Manager — SQLite API
Documentation=https://github.com/xy-io/ip-manager
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=$APP_DIR/server
ExecStart=/usr/bin/node index.js
Restart=always
RestartSec=5
StandardOutput=journal
StandardError=journal
SyslogIdentifier=$SERVICE_NAME

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable ${SERVICE_NAME} --quiet
systemctl restart ${SERVICE_NAME}

# ── Verify API started successfully ──────────────────────────
sleep 2
if systemctl is-active --quiet ${SERVICE_NAME}; then
  ok "API service created and started (${SERVICE_NAME})"
else
  err "API service failed to start — run: journalctl -u ${SERVICE_NAME} -n 30 --no-pager"
fi

# ── 8. Configure Nginx ───────────────────────────────────────
log "Configuring Nginx..."

HOST_IP=$(hostname -I | awk '{print $1}')

cat > /etc/nginx/sites-available/$NGINX_SITE <<EOF
server {
    listen 80;
    server_name _;

    root $APP_DIR/dist;
    index index.html;

    # Proxy /api/ requests to the Node API server
    location /api/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        # 300 s — in-browser updates stream SSE for the full duration of
        # npm install, which can take 60-120 s on slower hardware.
        proxy_read_timeout 300s;
    }

    # index.html — never cache so browsers always get the latest entry point
    location = /index.html {
        try_files \$uri =404;
        add_header Cache-Control "no-store, no-cache, must-revalidate";
        add_header Pragma "no-cache";
    }

    # Serve the React SPA — all other routes fall back to index.html
    location / {
        try_files \$uri \$uri/ /index.html;
    }

    # Hashed static assets (JS/CSS) — safe to cache forever
    location ~* \.(js|css|png|jpg|jpeg|gif|svg|ico|woff|woff2)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN";
    add_header X-Content-Type-Options "nosniff";

    access_log /var/log/nginx/ip-manager.access.log;
    error_log  /var/log/nginx/ip-manager.error.log;
}
EOF

ln -sf /etc/nginx/sites-available/$NGINX_SITE /etc/nginx/sites-enabled/$NGINX_SITE
rm -f /etc/nginx/sites-enabled/default

nginx -t -q 2>/dev/null || err "Nginx config invalid — check /etc/nginx/sites-available/$NGINX_SITE"
systemctl enable nginx --quiet
systemctl restart nginx
ok "Nginx configured and running"

# ── 9. Create update wrapper ──────────────────────────────────
# The wrapper lives outside the repo at /usr/local/bin so it survives
# git operations. It backs up credentials.env before delegating to the
# repo script, then restores them if git deleted or altered the file.
# update.sh re-writes this wrapper after every pull so it stays current.
log "Creating update wrapper at /usr/local/bin/ip-manager-update..."
cat > /usr/local/bin/ip-manager-update <<'WRAPPER'
#!/bin/bash
# ============================================================
#  IP Address Manager — update wrapper
#  Lives at /usr/local/bin/ip-manager-update (outside the repo).
#  Protects credentials.env before delegating to the repo script,
#  then restores them if git pull deleted or altered the file.
#  This wrapper is re-written by update.sh after every pull so it
#  is always one version ahead of whatever the repo script does.
# ============================================================
APP_DIR="/opt/ip-manager"
CREDS_FILE="$APP_DIR/server/credentials.env"

# Snapshot live credentials before anything touches the repo
CREDS_BACKUP=""
if [ -f "$CREDS_FILE" ]; then
  CREDS_BACKUP=$(cat "$CREDS_FILE")
fi

# Run the real update logic
bash "$APP_DIR/scripts/update.sh" "$@"
EXIT_CODE=$?

# Restore credentials ONLY if git pull deleted the file.
# Do NOT restore on content change — the bcrypt migration (v2.0.0+)
# intentionally rewrites the file; restoring the backup would undo it.
if [ -n "$CREDS_BACKUP" ] && [ ! -f "$CREDS_FILE" ]; then
  printf '%s' "$CREDS_BACKUP" > "$CREDS_FILE"
  chmod 600 "$CREDS_FILE"
fi

exit $EXIT_CODE
WRAPPER
chmod +x /usr/local/bin/ip-manager-update
ok "Update wrapper created — credentials protected across all future updates"

# ── 10. Clean up legacy sudoers entry (no longer needed) ───────
# The API service now runs as root inside the LXC container, so the
# www-data sudoers entry is no longer required. Remove it if present.
rm -f /etc/sudoers.d/ip-manager-update

# ── Done ─────────────────────────────────────────────────────
echo ""
echo -e "${GREEN}============================================${NC}"
echo -e "${GREEN}   Installation Complete!${NC}"
echo -e "${GREEN}============================================${NC}"
echo ""
echo -e "  ${BLUE}App URL:${NC}      http://$HOST_IP"
echo -e "  ${BLUE}App files:${NC}    $APP_DIR"
echo -e "  ${BLUE}Database:${NC}     $APP_DIR/server/ip-manager.db"
echo -e "  ${BLUE}API logs:${NC}     journalctl -u ip-manager-api -f"
echo -e "  ${BLUE}Nginx log:${NC}    /var/log/nginx/ip-manager.access.log"
echo ""
echo -e "  To update the app later, run:"
echo -e "  ${YELLOW}  ip-manager-update${NC}"
echo ""

# ── Echo the generated credentials ───────────────────────────────────────────
# The server generates a random password on first start and logs it to the
# journal. Pull those lines out now so they appear right in the installer
# output — one copy-paste and the user is in.
echo -e "${GREEN}============================================${NC}"
echo -e "${GREEN}   Initial Login Credentials${NC}"
echo -e "${GREEN}============================================${NC}"
echo ""
CRED_LINES=$(journalctl -u ${SERVICE_NAME} -n 50 --no-pager 2>/dev/null | grep -A5 "initial credentials" | grep -E "username|password" || true)
if [ -n "$CRED_LINES" ]; then
  echo -e "$CRED_LINES"
else
  echo -e "  ${YELLOW}Could not read credentials from journal yet.${NC}"
  echo -e "  Run this command to retrieve them:"
  echo -e "  ${YELLOW}  journalctl -u ${SERVICE_NAME} | grep -A5 'initial credentials'${NC}"
fi
echo ""
echo -e "  ${BLUE}You will be prompted to change this password on first login.${NC}"
echo ""