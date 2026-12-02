#!/bin/sh
# Bundle only runtime files. Keep course documents, private notes, test data and
# the portable review artifact outside the web service and deployment bucket.
set -eu
out=${1:?"Usage: deployment-bundle.sh /absolute/path/srca.zip [git-ref]"}
ref=${2:-HEAD}
git archive --format=zip -o "$out" "$ref" -- .ebextensions index.js package.json package-lock.json db/db.js lib routes views public prototype/assets infra/sydney-rds-ca.pem scripts/provision-staff.js
unzip -tq "$out" >/dev/null
