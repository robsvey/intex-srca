# SRCA production release

The release runs the donor site, staff workspace and field notebook as one Node.js service. The review worker and portable file are excluded from the deployment bundle.

## Verify locally

Run `npm ci` on Node.js 22 or later. `npm test` creates an isolated PostgreSQL cluster using `initdb`, applies the schema and tests role access, MFA, contact deduplication, consent withdrawal, field retries, CMS publishing and annotations. PostgreSQL tools must be on PATH or installed with Postgres.app on macOS.

For a development database, apply 002 and 004 to an empty database. Use 003 only when the operator wants the course sample dataset. Existing entries remain private until staff explicitly verify real records for public reporting. Set the local database connection and session secret in a gitignored `.env`. Run `npm start`.

## Release to Ready Set Build

1. Use project 243530875466 in Sydney, ap-southeast-2. The existing Elastic Beanstalk application is srca, the environment is srca-prod and the private PostgreSQL database is srca-db.
2. Follow the teammate PR and migration-owner process in [the AWS handoff](AWS_HANDOFF.md). The database owner applies the additive `db/migrations/004_production.sql` once through SSM after checking the current schema and backup. Verify `SELECT version FROM srca_release`. Preserve the existing srca_app grants on new tables and sequences. The runtime requires no database-owner privileges.
3. Use a strong SESSION_SECRET of at least 32 characters supplied through the existing Beanstalk secret binding. Staff authenticator secrets are encrypted using a key derived from it, so plan an MFA re-enrollment or re-encryption before rotating it. DB_SSL must be true on RDS. The checked-in Sydney RDS trust bundle verifies the certificate.
4. Merging to main starts the team’s GitHub Actions deployment. The workflow runs the PostgreSQL tests and creates a runtime-only zip with `scripts/deployment-bundle.sh` before updating Beanstalk. Manual bundle upload is a fallback if Actions is unavailable. Record the previous version label for rollback. Wait for Ready and Green. Check HTTPS at /health, /, /impact, /contact, /field and /admin. The last two routes should prompt for staff credentials. A healthy load balancer alone does not verify the database.
5. A trusted operator creates each staff account with `npm run staff:create -- email first last role`, supplying a separate initial passphrase on standard input. Use an approved private channel for the passphrase. Roles are admin, editor, viewer and field. First sign-in enrolls an authenticator. Never provision public demo credentials. Create real project or business records before field recording.
6. Signed-in office staff can annotate any ordinary site screen. Choose **Annotate this page**, select an element, and save the note. The office workspace lists open and resolved notes. Codex side-browser annotations are also usable on the public pages.
7. The field notebook caches its small offline shell and project list. Conduct a first online sign-in before airplane mode. The queue keeps unsynced records in IndexedDB until individual confirmation. Images are compressed on device. Upload segments resume by officer and mutation identifier. Private evidence is stored transactionally in encrypted RDS. This release does not require a new public upload bucket.
8. To enable real email, verify the domain and sender in SES, check sandbox/production access, grant the environment role permission for that sender, and set MAIL_DELIVERY_ENABLED=true after the production sending quota is approved. The default release keeps delivery paused. Acknowledgments and approved staff replies queue durably in the meantime. When enabling SES, review the pending outbox first. Setting BEDROCK_MODEL_ID enables optional staff-assisted drafting with a model permitted in Sydney. The integration sends only structured categories. Without it, staff can still reply manually.

## Rollback

In Beanstalk, redeploy the recorded previous application version. Migration 004 is additive to the running starter application's data paths. Retain field records, uploads, consent and annotations. Investigate privately stored logs. The public health endpoint is independent of the database and there is no public database diagnostic route.
