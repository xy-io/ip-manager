#!/bin/bash
# Local Git integration tests. No network, root privileges or production files.
set -euo pipefail
cd "$(dirname "$0")/.."
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
export GIT_AUTHOR_NAME=Tester GIT_AUTHOR_EMAIL=test@example.invalid
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"
# On Linux exercise the real /proc executable comparison, including a
# mismatched process. Only the systemd PID query is substituted.
if [ -d /proc/self ] && [ "$(uname -s)" = Linux ]; then
  (
    NODE_DIR="$root/test-node"
    NODE_OVERRIDE="$root/test-override"
    SERVICE=fixture
    mkdir -p "$NODE_DIR/node_modules/.bin"
    touch "$NODE_OVERRIDE"
    ln -s "$(command -v node)" "$NODE_DIR/node_modules/.bin/node"
    sed -n '/^check_runtime() {/,/^}/p' scripts/update.sh > "$root/runtime"
    . "$root/runtime"
    node -e 'setTimeout(() => {}, 30000)' &
    child=$!
    trap 'kill "$child" 2>/dev/null || true' EXIT
    systemctl() { echo "$child"; }
    for attempt in {1..50}; do
      if check_runtime; then break; fi
      sleep 0.1
    done
    check_runtime
    systemctl() { echo "$$"; }
    if check_runtime; then echo "Accepted shell as Node"; exit 1; fi
    echo "PASS Linux process verification"
  )
fi
repo=$root/upstream
mkdir "$repo"
git checkout-index -a --prefix="$repo/"
git -C "$repo" init -q -b main
git -C "$repo" add .
git -C "$repo" commit -qm baseline
git -C "$repo" config uploadpack.allowFilter true
# Run the exact checkout fragment used in the installer.
REPO_URL="file://$repo"
APP_DIR=$root/new
ok() { echo "$1"; }
err() { echo "$1" >&2; exit 1; }
sed -n '/^git clone --quiet /,/^ok "Application checkout ready"/p' install.sh > "$root/checkout"
. "$root/checkout"
verify_tree() {
  for f in index.html package.json public/favicon.svg src/main.jsx server/index.js server/lib/releaseNotes.js server/release-notes.md CHANGELOG.md scripts/update.sh scripts/deployment.paths scripts/disable-totp.cjs scripts/smoke-test.cjs; do
    test -s "$APP_DIR/$f" || err "Missing $f"
  done
  for f in README.md ROADMAP.md wiki marketing .github server/test server/api-manifest.json IP_Manager_Roadmap.docx; do
    test ! -e "$APP_DIR/$f" || err "Unexpected $f"
  done
  cmp "$APP_DIR/scripts/deployment.paths" "$APP_DIR/.git/info/sparse-checkout"
  test -z "$(git -C "$APP_DIR" status --porcelain --untracked-files=no)"
}
verify_tree
test "$(git -C "$APP_DIR" config remote.origin.partialclonefilter)" = blob:none
echo "PASS filtered fresh checkout"
APP_DIR=$root/installed
git clone -q "$repo" "$APP_DIR"
mkdir -p "$root/bin" "$root/etc/systemd/system" "$root/run/lock" "$root/usr/local/bin"
echo 'ExecStart=/usr/bin/node index.js' > "$root/etc/systemd/system/ip-manager-api.service"
# Substitute only external paths and OS services. Git, artifact backups,
# sparse selection, rollback, wrapper extraction and result JSON are real.
python3 - "$root" <<'PY'
import sys,pathlib
base=pathlib.Path(sys.argv[1])
s=pathlib.Path('scripts/update.sh').read_text()
for value in ['/opt/ip-manager','/etc/','/run/lock/','/usr/local/bin/','/usr/bin/node']:
    s=s.replace(value,str(base)+('/installed' if value=='/opt/ip-manager' else value))
s=s.replace('exe="/proc/$pid/exe"', 'exe="$TEST_ROOT/bin/node"')
s=s.replace('ExecStart='+str(base)+'/usr/bin/node','ExecStart=/usr/bin/node')
s=s.replace('if [ "$EUID" -ne 0 ]','if false').replace('export PATH="/usr/bin:$PATH"','true')
assert '/opt/ip-manager' not in s and str(base)+'/installed' in s
(base/'update').write_text(s)
PY
cat > "$root/bin/npm" <<'MOCK'
#!/bin/bash
if [ "$1" = run ]; then
  [ "${FAIL:-}" != build ] || exit 2
  mkdir -p dist/assets
  echo built > dist/index.html
elif [ "${2:-}" = --prefix ]; then
  mkdir -p "$3/node_modules/.bin"
  ln -s "$TEST_ROOT/bin/node" "$3/node_modules/.bin/node"
  ln -s "$TEST_ROOT/bin/npm" "$3/node_modules/.bin/npm"
else
  mkdir -p node_modules
  echo installed > node_modules/dependency
fi
MOCK
cat > "$root/bin/systemctl" <<'MOCK'
#!/bin/bash
if [ "$1" = show ]; then echo 123; exit 0; fi
if [ "$1" = restart ] && [ -f "$TEST_ROOT/fail-restart" ]; then
  rm "$TEST_ROOT/fail-restart"
  exit 1
fi
MOCK
cat > "$root/bin/curl" <<'MOCK'
#!/bin/bash
if [[ "$*" == *"-D -"* ]] && [ "${FAIL:-}" = version ] && [ ! -e "$TEST_ROOT/version-once" ]; then touch "$TEST_ROOT/version-once"; echo 'X-IP-Manager-Version: 0.0.0'; else echo "X-IP-Manager-Version: $IPM_TARGET"; fi
echo '{"authenticated":false}'
MOCK
cat > "$root/bin/node" <<'MOCK'
#!/bin/bash
if [ "$1" = -v ]; then
  if [ "${FAIL:-}" = runtime ]; then echo v20.20.0; else echo v22.24.0; fi
fi
MOCK
for tool in flock rclone chown; do printf '#!/bin/bash\nexit 0\n' > "$root/bin/$tool"; done
chmod +x "$root"/bin/*
export TEST_ROOT="$root" PATH="$root/bin:$PATH"
mkdir -p "$APP_DIR/dist" "$APP_DIR/server/node_modules"
echo old > "$APP_DIR/dist/index.html"
echo old > "$APP_DIR/server/node_modules/binding"
for file in ip-manager.db ip-manager.db-wal ip-manager.db.registrar-key credentials.env rclone.conf; do
  echo "sentinel-$file" > "$APP_DIR/server/$file"
done
mkdir -p "$APP_DIR/marketing"
echo personal > "$APP_DIR/marketing/local.txt"
verify_data() {
  for file in ip-manager.db ip-manager.db-wal ip-manager.db.registrar-key credentials.env rclone.conf; do
    grep -qx "sentinel-$file" "$APP_DIR/server/$file"
  done
  grep -qx personal "$APP_DIR/marketing/local.txt"
}
old=$(git -C "$APP_DIR" rev-parse HEAD)
echo '// next version' >> "$repo/server/index.js"
git -C "$repo" commit -qam next
echo local >> "$APP_DIR/README.md"
if bash "$root/update" >"$root/log" 2>&1; then err "Modified file accepted"; fi
grep -qx local "$APP_DIR/README.md"
git -C "$APP_DIR" restore README.md
echo custom > "$APP_DIR/server/test/local-file"
if bash "$root/update" >"$root/log" 2>&1; then err "Untracked test file ignored"; fi
grep -qx custom "$APP_DIR/server/test/local-file"
mv "$APP_DIR/server/test/local-file" "$root/saved"
verify_data
echo "PASS local changes protected"
wrapper="$root/usr/local/bin/ip-manager-update"
printf '#!/bin/bash\nexit 42\n' > "$wrapper"
chmod +x "$wrapper"
if bash "$root/update" --check > "$root/log" 2>&1; then err "False success on legacy install"; fi
grep -q 'Legacy or missing shortcut' "$root/log"
grep -q 'exit 42' "$wrapper"
bash "$root/update" --repair-wrapper
grep -q 'scripts/update.sh' "$wrapper"
grep -q 'exit 42' "$wrapper".previous.*
bash "$root/update" --repair-wrapper
test "$(find "$root/usr/local/bin" -name '*.previous.*' | wc -l)" -eq 1
mv "$wrapper" "$root/saved-wrapper"
ln -s "$root/saved-wrapper" "$wrapper"
if bash "$root/update" --repair-wrapper; then err "Replaced symlink"; fi
test -L "$wrapper"
unlink "$wrapper"
echo "PASS read-only legacy detection, repair, backup and symlink protection"
export IPM_JOB_ID=00000000-0000-0000-0000-000000000001
export IPM_TARGET=$(python3 -c 'import json;print(json.load(open("package.json"))["version"])')
export IPM_PREVIOUS="$IPM_TARGET"
for failure in build restart runtime version; do
  if [ "$failure" = restart ]; then touch "$root/fail-restart"; fi
  if FAIL=$failure bash "$root/update" --api-mode >"$root/log" 2>&1; then err "Missed $failure failure"; fi
  grep -q 'Previous version restored' "$APP_DIR/server/.update-result.json" || { cat "$root/log"; exit 1; }
  test "$(git -C "$APP_DIR" rev-parse HEAD)" = "$old"
  grep -qx old "$APP_DIR/dist/index.html"
  grep -qx old "$APP_DIR/server/node_modules/binding"
  test ! -e "$root/etc/systemd/system/ip-manager-api.service.d/22-ip-manager-runtime.conf"
  verify_data
  echo "PASS rollback on $failure failure"
done
for mode in --api-mode --terminal; do
  args=()
  if [ "$mode" = --api-mode ]; then args+=(--api-mode); else unset IPM_TARGET IPM_JOB_ID; fi
  bash "$root/update" ${args[@]+"${args[@]}"} >"$root/log" 2>&1 || { cat "$root/log"; exit 1; }
  verify_data
  grep -q '"status":"success"' "$APP_DIR/server/.update-result.json"
  grep -q '^#!/bin/bash' "$root/usr/local/bin/ip-manager-update"
  grep -q 'runtime-node22' "$root/etc/systemd/system/ip-manager-api.service.d/22-ip-manager-runtime.conf"
  if [ "$mode" = --api-mode ]; then
    test "$(grep -c '^STEP:' "$root/log")" = 5
    test "$(grep '^STAGE:' "$root/log" | cut -d: -f2 | paste -sd, -)" = 2,3,4,5,6
    grep -q "$IPM_JOB_ID" "$APP_DIR/server/.update-result.json"
    grep -q '^RESTARTING:' "$root/log"
  fi
  mv "$APP_DIR/marketing" "$root/personal"
  verify_tree
  bash "$root/update" --check > "$root/status"
  grep -q 'Running Node v22' "$root/status"
  grep -q 'Installation .*including private runtime' "$root/status"
  grep -q 'Checkout and shortcut verified' "$APP_DIR/server/.update-result.json"
  echo local > "$APP_DIR/README.md"
  if bash "$root/update" --check > "$root/status"; then err "Accepted incomplete cleanup"; fi
  grep -q 'Checkout incomplete' "$root/status"
  grep -qx local "$APP_DIR/README.md"
  mv "$APP_DIR/README.md" "$root/retained"
  mv "$root/personal" "$APP_DIR/marketing"
  echo "PASS migration $mode and data preservation"
done
