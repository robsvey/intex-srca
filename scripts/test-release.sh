#!/bin/sh
set -eu
if ! command -v initdb >/dev/null 2>&1 && test -d /Applications/Postgres.app/Contents/Versions/latest/bin; then
  PATH="/Applications/Postgres.app/Contents/Versions/latest/bin:$PATH"; export PATH
fi
scratch=$(mktemp -d "${TMPDIR:-/tmp}/srca-test.XXXXXXXX")
export PGHOST="$scratch" PGPORT=54983 PGDATABASE=srca_test
trap 'pg_ctl -D "$scratch/cluster" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$scratch"' EXIT
initdb -D "$scratch/cluster" -U srca_test_owner -A trust --no-locale --encoding=UTF8 >/dev/null
pg_ctl -D "$scratch/cluster" -l "$scratch/postgres.log" -o "-h '' -p $PGPORT -k $PGHOST" start >/dev/null
export PGUSER=srca_test_owner
createdb "$PGDATABASE"
for migration in db/migrations/002_*.sql db/migrations/003_*.sql db/migrations/004_*.sql db/migrations/005_*.sql db/migrations/007_office_workflows.sql db/migrations/008_audit_permissions.sql db/migrations/009_teammate_access.sql db/migrations/010_milestone_feedback.sql db/migrations/011_receipt_evidence.sql; do
  psql -X -v ON_ERROR_STOP=1 -f "$migration" >/dev/null
done
export DB_HOST="$PGHOST" DB_PORT="$PGPORT" DB_NAME="$PGDATABASE" DB_USER="$PGUSER" DB_SSL=false NODE_ENV=test
export SESSION_SECRET="$(node -p 'require("node:crypto").randomBytes(48).toString("hex")')"
export MAIL_FROM='' BEDROCK_MODEL_ID=''
node --test --test-concurrency=1 tests/production.test.js tests/site-access.test.js tests/field-practice.test.js
