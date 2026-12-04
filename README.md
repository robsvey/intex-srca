# SRCA Platform: INTEX Fall 2026

Web platform for **Solomon Rise and Care (SRCA)**, a nonprofit working in the Solomon Islands.

It's one Node/Express app with three parts:

| Part | Who uses it | What it does |
|---|---|---|
| **Public site** | NGO partners and donors | Verified results, impact map, accountability page, partner inquiry form |
| **Admin** (`/admin`) | SRCA staff (US) | Login with roles, inquiry CRM, field-entry review queue, page editing |
| **Field app** (`/field`) | Field officers (Solomon Islands) | Installable PWA that records visits and photos offline and syncs later |

## UI design references

Use Mobbin MCP as the primary reference library for UI work on the donor site, staff workspace and field notebook. Search for the particular task or component, inspect the screens, and note which patterns informed the change in the pull request. Adapt them to SRCA’s photography, language, accessibility and connectivity needs.

## Production application

Open the [public site](https://risesolomons.org/), [staff workspace](https://risesolomons.org/admin), or [field notebook](https://risesolomons.org/field). Staff can sign in and select **Annotate this page** to leave feedback for the team. See the [production release and verification instructions](docs/PRODUCTION_RELEASE.md).

Office staff and the receiving maintainer can use the [client handoff](docs/CLIENT_HANDOFF.md) for daily work, publishing, brand files, recovery and transfer.

## Archived design review

[Open the donor site](https://srca-intex-team-review-f26.nate882004.chatgpt.site/r/2fa95c703a1f4f78a891881c#home) or [try the field and staff walkthroughs](planning/teammate-demo-review.md). The hosted demo shares screen comments through **Feedback**. Workflow records use fictional data and stay in each reviewer’s browser.

The editable [prototype](prototype/README.md) includes a self-contained HTML build. The [hosted review source](review-site/README.md) includes the shared feedback service.

## Tech stack

- **Node.js + Express** for the server
- **EJS** for page templates
- **PostgreSQL** for the database (`pg` package)
- **AWS** for hosting: Elastic Beanstalk (app), RDS PostgreSQL (database), Secrets Manager (credentials)

## Run it locally

1. Install [Node.js](https://nodejs.org) 22 or newer and PostgreSQL.
2. Clone the repo and install packages:
   ```bash
   git clone <repo-url>
   cd intex-srca
   npm install
   ```
3. Copy the env file and fill in your local database info:
   ```bash
   cp .env.example .env
   ```
4. Create an empty local database called `srca`. Apply `002_schema.sql` then `004_production.sql` then `005_field_capture.sql` then `007_office_workflows.sql`, `008_audit_permissions.sql`, `009_teammate_access.sql`, `010_milestone_feedback.sql` and `011_receipt_evidence.sql`. Add `003_seed.sql` only to a disposable local database when you want the classroom examples.
5. Start the app:
   ```bash
   npm run dev
   ```
6. Open http://localhost:3000. Test the field and staff sign-in paths separately from the load balancer health check.

## Folder structure

```
index.js              App entry point (middleware, routes, server)
routes/               One file per area: public.js, later admin.js and field.js
views/                EJS templates
  partials/           Shared header and footer
public/               Static files: css/, js/, images
db/
  db.js               PostgreSQL connection pool
  migrations/         Numbered SQL files, run in order
.env.example          Template for local environment variables
```

## How we work (team rules)

1. **Never push straight to `main`.** `main` deploys to AWS.
2. Make a branch for each Trello card:
   ```bash
   git checkout main
   git pull
   git checkout -b feature/inquiry-form
   ```
3. Commit, push your branch, and open a **pull request**. Another teammate reviews and merges it.
4. **Database changes go in a new numbered SQL file** (`002_add_consent.sql`). Never edit a file that has already been run on RDS.
5. **Never commit secrets.** No passwords or API keys in code. `.env` is gitignored for this reason.
6. After a merge, open the live site and check that it still works.

## Deployment (AWS)

- **App:** Elastic Beanstalk, Node.js platform, load-balanced across 2 Availability Zones
- **Database:** RDS PostgreSQL in private subnets, with credentials in Secrets Manager
- **Environment variables** (set in Elastic Beanstalk → Configuration → Environment properties): `NODE_ENV=production`, `SESSION_SECRET`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL=true`
- Beanstalk runs `npm start` and sets `PORT` automatically.
- The load balancer health check uses `/health`.

Live HTTPS site: [risesolomons.org](https://risesolomons.org/).

## Team

| Name | Role |
|---|---|
| | Product Owner |
| | Scrum Master |
| | Developer |
| | Developer |
