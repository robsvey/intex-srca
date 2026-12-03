# SRCA production release

The release runs the donor site, staff workspace and field notebook as one Node.js service. The review worker and portable file are excluded from the deployment bundle. See [release verification](RELEASE_VERIFICATION.md) for the checks run against AWS and the mobile workflow.

## Verify locally

Run `npm ci` on Node.js 22 or later. `npm test` creates an isolated PostgreSQL cluster using `initdb`, applies the schema and tests role access, MFA, contact deduplication, consent withdrawal, field retries, CMS publishing and donor reporting. PostgreSQL tools must be on PATH or installed with Postgres.app on macOS.

For a development database, apply 002, 004, 005, 007 and 008 to an empty database in sequence. Insert 003 immediately after 002 only when the operator wants the course sample dataset. Existing entries remain private until staff explicitly verify real records for public reporting. Set the local database connection and session secret in a gitignored `.env`. Run `npm start`.

## Release to Ready Set Build

1. Use project 243530875466 in Sydney, ap-southeast-2. The existing Elastic Beanstalk application is srca, the environment is srca-prod and the private PostgreSQL database is srca-db.
2. Follow the teammate PR and migration-owner process in [the AWS handoff](AWS_HANDOFF.md). The database owner applies the additive `db/migrations/004_production.sql` once through SSM after checking the current schema and backup. Verify `SELECT version FROM srca_release`. Preserve the existing srca_app grants on new tables and sequences. The runtime requires no database-owner privileges.
3. Use a strong SESSION_SECRET of at least 32 characters supplied through the existing Beanstalk secret binding. Staff authenticator secrets are encrypted using a key derived from it, so plan an MFA re-enrollment or re-encryption before rotating it. DB_SSL must be true on RDS. The checked-in Sydney RDS trust bundle verifies the certificate.
4. Merging to main starts the team’s GitHub Actions deployment. The workflow runs the PostgreSQL tests and creates a runtime-only zip with `scripts/deployment-bundle.sh` before updating Beanstalk. Manual bundle upload is a fallback if Actions is unavailable. Record the previous version label for rollback. Wait for Ready and Green. Check HTTPS at /health, /, /impact, /contact, /field and /admin. Visitors need the shared site password before opening pages, assets, or either workspace. Staff credentials are also required for the last two routes. A healthy load balancer alone does not verify the database.
5. A trusted operator creates each staff account with `npm run staff:create -- email first last role`, supplying a separate initial passphrase on standard input. Use an approved private channel for the passphrase. Roles are admin, editor, viewer and field. The December 3 candidate selects STAFF_VERIFICATION_METHOD=email. Staff enter their password and a short-lived email code, or use an already-enrolled authenticator. Password-only sessions must authenticate again. Previously enrolled authenticator secrets remain valid. Never provision public demo credentials. Field officers can add a project during their first visit. Office staff maintain the official business directory.
6. In Operations, an admin can open **Give a teammate access** to issue an individual sign-in for a viewer, editor or field officer. Share the displayed password privately. Editors can try both workspaces.
7. The field notebook caches its small offline shell and project list. Conduct a first online sign-in before airplane mode. A device passphrase encrypts unsynced records and images in IndexedDB. The queue retains them until confirmation. Images are compressed on device. Upload segments resume by officer and mutation identifier. On AWS, compressed evidence is written to the team’s existing private PHOTO_BUCKET in Sydney. PostgreSQL stores the object key, authorization state and segment checksums. Access and withdrawal checks run on every media request. Local integration tests use private database bytes as a test substitute.
8. To enable real email, verify the domain and sender in SES, check sandbox/production access, grant the environment role permission for that sender, and set MAIL_DELIVERY_ENABLED=true after the production sending quota is approved. The December 3 candidate enables the verified sender. Acknowledgments and approved staff replies queue durably in the meantime. When enabling SES, review the pending outbox first. Setting BEDROCK_MODEL_ID enables optional staff-assisted drafting with a model permitted in Sydney. The integration sends only structured categories. Without it, staff can still reply manually.

## Field capture rollout

Apply [migration 005](../db/migrations/005_field_capture.sql) **before merging the field-capture application release**. The migration owner uses the existing private database access procedure and checks `SELECT version FROM srca_release WHERE version='005_field_capture'`. The earlier release helper applies 004 only. New tables and sequences inherit the existing schema-owner grants. The migration preserves existing visits, photos and queued upload segments. Previously cleared legacy fee and installation records retain their existing counting rules. New school receipts require classification and a unique payment reference per school. New installations count once per project and station label.

After release, an officer can create a project offline and send incomplete visits. In **Field review**, review **Needs details**, return a report with one question, or verify a receipt and clear its public result. Regular private visits are filed in project history. Similar field-created sites can be kept separate or combined. Keep distinct station labels when one project has multiple installations. The field notebook’s **Sent** view reopens returned entries.

## Rollback

In Beanstalk, redeploy the recorded previous application version. Migration 004 is additive to the running starter application's data paths. Retain field records, uploads, consent and annotations. Investigate privately stored logs. The public health endpoint is independent of the database and there is no public database diagnostic route.

The [service policy](../infra/application-mail-ai-policy.json) specifies permissions for the production sender and regional model. The domain DKIM setup is independent of SES production sending access.

The GitHub deploy role must use the immutable subject for this repository and main branch. The scoped [role trust document](../infra/github-deploy-trust.json) preserves the existing AWS audience and provider. Production updates can also use the team’s authenticated manual deployment path.


## Shared site password

Production reads the bcrypt verifier from the Beanstalk environment property `SITE_PASSWORD_HASH`. Rotate it by replacing it with a newly generated verifier. The change invalidates existing online site-access cookies. The status-only `/health` endpoint stays available to the load balancer. Browser grants expire after 12 hours. The field notebook uses the same expiry for its offline shell and keeps encrypted drafts when access expires. Development can run without a verifier.

## Sources for the donor site

The November 2026 results download reproduces page 3 of the founders’ BYU presentation. Its counts cover the whole association. The registration number, committee oversight, monthly financial reporting and office contacts come from SRCA’s original company profile, included in full. The founders’ November 30 remarks describe the share of family funding going to education and WASH. These sources are indexed in the INTEX project guide under `context/`.

The map counts reports cleared for publication. New field captures use the program’s province unless staff select a different province during review. Entries without a known province appear in the national list. The national results sheet stays available as new reports arrive. The three suggested USD budgets start a conversation with the office. Site editors can use the Work page to publish dated, confirmed project costs and funding needs when available. The December 1 client clarification directs donors through the inquiry form so the office can confirm payment arrangements for each gift.

## December 3 office workflows

The production history already includes the team’s separate 006 demo seed. The office release uses 007 and does not replay that seed. Before merging the new app, use `python3 scripts/aws-database.py apply-007` with the migration-owner profile, then `python3 scripts/aws-database.py apply-008` to remove historical runtime edit privileges on the audit log. Verify with `python3 scripts/aws-database.py check`. Check the public directory, sign-in challenges and editorial-history tables as the runtime role. Keep PUBLIC_PRESENTATION_ENABLED unset or false until the owner requests public access. Email two-step verification is selected with STAFF_VERIFICATION_METHOD=email. Verify staff mailbox ownership and mail delivery before enabling it.

Ask SR&C uses the existing regional Bedrock model to select relevant public guide entries. The application sends the visitor’s question and topic catalog, then renders the verified text and live public totals locally. It keeps the conversation in the open browser tab. If the model is unavailable, keyword matching serves the same guide. The endpoint limits requests per visitor and per application process. The HTML export uses the donor page renderer and omits forms, private workspaces and scripts.
