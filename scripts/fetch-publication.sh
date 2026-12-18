#!/bin/bash
# Fetch the exact external publication reviewed for this release. Never run its code.
set -euo pipefail
dest=${1:?Specify an empty directory for the publication}
revision=$(cat .github/publication.sha)
[[ "$revision" =~ ^[0-9a-f]{40}$ ]] || { echo 'Invalid publication revision' >&2; exit 1; }
mkdir "$dest"
git clone --quiet --no-checkout https://github.com/xy-io/ip-manager.wiki.git "$dest"
git -C "$dest" checkout --quiet --detach "$revision"
test -s "$dest/API.md" && test -s "$dest/site/index.html" || exit 1
