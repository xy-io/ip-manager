#!/bin/bash
# Disposable app and fake update script. No production service or database.
set -euo pipefail
cd "$(dirname "$0")/.."
fixture=$(mktemp -d)
trap 'rm -rf "$fixture"' EXIT
mkdir -p "$fixture/server/lib" "$fixture/scripts"
cp server/lib/updateJob.js "$fixture/server/lib/"
cd "$fixture"
id=$(node -p "require('crypto').randomUUID()")
cat > server/.update-job.json <<JSON
{"id":"$id","installed":"2.21.5","target":"2.21.6","status":"running","step":1,"events":[]}
JSON
cat > scripts/update.sh <<'MOCK'
#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
test "$1" = --api-mode
test "$IPM_TARGET" = 2.21.6
test "$IPM_PREVIOUS" = 2.21.5
echo 'LOG:fake-sensitive-output'
for i in 2 3 4 5 6; do echo "STAGE:$i"; done
cat > server/.update-result.json <<JSON
{"runId":"$IPM_JOB_ID","status":"success","message":"API responding. Node v22.24.0. Checkout and shortcut verified. Installation 350M including private runtime 187M."}
JSON
MOCK
if [ "${1:-}" = --systemd ]; then
  # On the hosted Ubuntu VM, only the service manager command requires sudo.
  # The fixture itself runs as the unprivileged runner.
  sudo -n systemd-run --no-block --collect --unit="ip-manager-test-$id" \
    --uid="$(id -u)" --gid="$(id -g)" "$(command -v node)" "$PWD/server/lib/updateJob.js" "$id"
  for attempt in {1..60}; do
    if grep -q '"status":"success"' server/.update-job.json; then break; fi
    sleep 0.5
  done
else
  if [ ! -x /usr/bin/bash ]; then
    sed 's|/usr/bin/bash|/bin/bash|g' server/lib/updateJob.js > server/lib/local.js
    mv server/lib/local.js server/lib/updateJob.js
  fi
  node server/lib/updateJob.js "$id"
fi
node <<'JS'
const assert = require('node:assert/strict');
const job = require('./server/.update-job.json');
assert.equal(job.status, 'success');
assert.equal(job.step, 6);
assert.equal(job.events.length, 6);
assert.ok(!JSON.stringify(job).includes('fake-sensitive-output'));
console.log('PASS detached worker, target, persisted stages and safe log');
JS
