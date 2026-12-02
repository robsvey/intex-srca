# SRCA INTEX — AWS & Deployment Handoff

> **For AI assistants reading this:** this is the source of truth for how the SRCA app is hosted and deployed. Follow the **Rules** section. Never invent resource names, IDs, or settings that aren't here — ask the human to check AWS instead. Never ask for or print passwords; all secrets live in AWS Secrets Manager.

Last updated: Dec 2, 2026 (auto-deploy, HTTPS, team access) · Owner: Robbie (AWS account owner) · Repo: `github.com/robsvey/intex-srca`

> **TL;DR for deploying:** merge a PR into `main` → GitHub Actions deploys it to `https://risesolomons.org` automatically in ~5 minutes. Don't upload zips by hand unless Actions is broken (§7).

---

## 1. What we built (one paragraph)

One Node.js/Express app (EJS views, PostgreSQL via `pg`) serves three parts: the **public site** (`/`), the **admin site** (`/admin`), and the **offline field app / PWA** (`/field`). It runs on **AWS Elastic Beanstalk** behind an **Application Load Balancer** across **two Availability Zones** in **Sydney (ap-southeast-2)**, chosen because it's closest to the Solomon Islands field staff. The database is **RDS PostgreSQL 18** in **private subnets**. Database credentials and the session secret live in **AWS Secrets Manager** and reach the app as Beanstalk environment properties.

## 2. Request flow (how traffic moves)

1. Visitor → `https://risesolomons.org` or `www.risesolomons.org` (domain registered and DNS hosted in Route 53)
2. → **Application Load Balancer** (public subnets, both AZs). Port 443 serves HTTPS with a free Amazon (ACM) certificate; port 80 **redirects to HTTPS** (301). The ALB checks `GET /health`.
3. → **EC2 instance** running the app (public subnet; security group only accepts traffic from the ALB)
4. → **RDS PostgreSQL** on port 5432 (private subnet; security group only accepts traffic from the app servers; not publicly accessible)
5. App reads `DB_USER`, `DB_PASSWORD`, `SESSION_SECRET` from Secrets Manager via Beanstalk environment secrets.

## 3. Accounts and access

| Account | ID | Use |
|---|---|---|
| **Ready Set Build** | 243530875466 | **All app resources live here. Work only in this account.** |
| Identity Delegated Admin | 099334489168 | IAM Identity Center (team users), region **us-east-1** |
| Management Account | 606169268018 | Organization policies & billing only. Don't use for app work. |

- Team members sign in through the **AWS access portal** (IAM Identity Center invite email) and choose **Ready Set Build**.
- Teammates (Joey, Nate) are in the IAM Identity Center group **`srca-developers`**, assigned the **`SRCA-Developer`** permission set on **Ready Set Build only**:
  - `ReadOnlyAccess` + `PowerUserAccess`: can view everything and create/change/deploy AWS resources (Beanstalk, RDS, S3, Route 53, ACM, SSM, CloudShell…)
  - Inline rule: may pass only the two Beanstalk roles (`aws-elasticbeanstalk-ec2-role`, `aws-elasticbeanstalk-service-role`)
  - **Cannot** create or change IAM users, roles, or permissions, or touch the management/identity accounts. Only Robbie changes access (least privilege).
  - After any access change, sign out of the AWS access portal and back in.
- New teammates: Robbie invites them in IAM Identity Center (Identity Delegated Admin account, **us-east-1**) and adds them to `srca-developers`.
- **Set up MFA on first sign-in.**
- Region is restricted by an organization policy to Sydney + three US regions. **Always use `ap-southeast-2` (Sydney)** for app resources.

## 4. Resource inventory (Sydney, ap-southeast-2)

### Network — CloudFormation stack `srca-network` (template: `infra/vpc.yaml`)
| Resource | ID / value |
|---|---|
| VPC | `vpc-0ad4bfecbb5824ce0` — `10.20.0.0/16` (does not overlap IS 404 lab range 10.10.0.0/16) |
| Public subnets (ALB + EC2) | `subnet-072cbe8cc0cef1275` (10.20.1.0/24, AZ a), `subnet-099c1433f5849e9f4` (10.20.2.0/24, AZ b) |
| Private subnets (RDS) | `subnet-05493a2629bce230b` (10.20.11.0/24), `subnet-0da1ea12a6dddf562` (10.20.12.0/24) — no internet route |
| ALB security group | `sg-0bd4d8d43b025879f` — 80/443 from internet |
| App security group | `sg-0e5e7483aba0bbb96` — port 80 from ALB SG only |
| DB security group | `sg-0b3779116c8f19a92` — 5432 from App SG only |
| DB subnet group | `srca-db-subnets` |
| NAT gateway | **None, on purpose** (saves ~$40/mo; EC2 sits in public subnets but its SG blocks direct access) |

### Elastic Beanstalk
| Setting | Value |
|---|---|
| Application / environment | `srca` / `srca-prod` |
| Live URL | **`https://risesolomons.org`** (also `https://www.risesolomons.org`) |
| Default AWS URL | `http://srca-intex.ap-southeast-2.elasticbeanstalk.com` (don't share; use the domain) |
| HTTPS | ACM certificate for `risesolomons.org` (Amazon-issued, auto-renews while its Route 53 validation record exists); HTTP→HTTPS 301 redirect |
| Deploy bucket | `elasticbeanstalk-ap-southeast-2-243530875466` (versions uploaded by GitHub Actions under `srca/`) |
| Platform | Node.js 22 on Amazon Linux 2023 |
| Type | Load balanced (ALB), min 1 / max 2 instances, `t3.micro`, both public subnets |
| Health check | `/health` (does **not** touch the database on purpose, so a DB blip doesn't make the ALB kill healthy servers) |
| Instance role | `aws-elasticbeanstalk-ec2-role` — AWS's standard Beanstalk web-tier policy (includes Beanstalk's own `elasticbeanstalk-*` buckets for logs/deploys); our additions: read **only** secrets named `srca/*`, read/write **only** the photo bucket, Systems Manager (SSM) for admin commands |
| Other | IMDSv2 required; managed platform updates Sundays |

### RDS
| Setting | Value |
|---|---|
| Identifier | `srca-db` |
| Endpoint | `srca-db.cnw60gwoarzd.ap-southeast-2.rds.amazonaws.com:5432` |
| Engine | PostgreSQL 18.3, `db.t4g.micro`, 20 GB gp3, single-AZ (Multi-AZ = future production upgrade) |
| Security | Private subnets, **not publicly accessible**, storage encrypted, SSL required by app (`DB_SSL=true`) |
| Backups | Automated daily, 7-day retention; deletion protection ON |
| Database | `srca` |

### Secrets Manager (names only — never copy values anywhere)
| Secret | Used for |
|---|---|
| `srca/db/master` | JSON `{username: srca_admin, password}` — admin/migrations only, **never used by the app** |
| `srca/db/app-username` | `DB_USER` for the app (value: `srca_app`) |
| `srca/db/app-password` | `DB_PASSWORD` for the app |
| `srca/app/session-secret` | `SESSION_SECRET` for signing session cookies |

### S3 — photo storage
| Setting | Value |
|---|---|
| Bucket | `srca-photos-243530875466` (Sydney) |
| Access | **Private**: all public access blocked, bucket-owner-only objects, HTTPS-only bucket policy |
| Protection | Encrypted (SSE-S3), **versioning on**; old/deleted versions permanently removed after **30 days**; unfinished uploads cleaned after 7 days |
| CORS | GET/PUT/HEAD from `https://risesolomons.org`, `https://www.risesolomons.org`, `http://localhost:3000` (for pre-signed direct uploads if used) |
| App permission | Inline policy `srca-photos-bucket` on `aws-elasticbeanstalk-ec2-role`: List/Get/Put/Delete on **this bucket only** |
| App settings | Beanstalk env `PHOTO_BUCKET=srca-photos-243530875466`, `AWS_REGION=ap-southeast-2` |

**How photos should flow:** phone resizes before upload and queues offline → app receives it, re-compresses with `sharp` (~1200px, WebP) → `PutObject` to S3 with a random key (e.g. `entries/<field_entry_id>/<uuid>.webp`) → save the key in `photo.file_key`. **Never store photos on the server disk** (instances are replaced on every deploy) **or in the database.** Public pages show photos only for **approved entries with consent**, via short-lived pre-signed GET URLs (or an app route that streams them); the bucket stays private. On consent withdrawal: set `withdrawn_at` and delete the S3 object (fully gone after 30 days).

### CI/CD (GitHub → AWS)
| Resource | Value |
|---|---|
| Workflow | `.github/workflows/deploy.yml` ("Deploy to AWS") |
| AWS login method | GitHub OIDC (`oidc-provider/token.actions.githubusercontent.com`) — temporary credentials, **no AWS keys stored in GitHub** |
| Deploy role | `arn:aws:iam::243530875466:role/srca-github-deploy` — trust limited to `repo:robsvey/intex-srca:ref:refs/heads/main`; policy `AdministratorAccess-AWSElasticBeanstalk` |

### Beanstalk environment properties
- Plain: `NODE_ENV=production`, `DB_HOST` (RDS endpoint), `DB_PORT=5432`, `DB_NAME=srca`, `DB_SSL=true`
- From Secrets Manager (`aws:elasticbeanstalk:application:environmentsecrets`): `DB_USER`, `DB_PASSWORD`, `SESSION_SECRET`
- Beanstalk sets `PORT` automatically (app uses `process.env.PORT || 3000`).

## 5. Database roles and permissions

| Role | Can | Cannot |
|---|---|---|
| `srca_admin` (RDS master) | Everything; runs migrations | — (not used by the app) |
| `srca_app` (the app) | `CONNECT`; `SELECT/INSERT/UPDATE/DELETE` on all tables; use sequences | Create/alter/drop tables. After 003: update/delete/truncate `audit_log` |

- Default privileges: any table `srca_admin` creates later automatically grants the same rights to `srca_app`. **So migrations must run as `srca_admin`.**
- `session` table holds login sessions (shared across both servers).

## 6. Migrations (database changes)

- Files: `db/migrations/NNN_name.sql`, run in order. **Skip `001` on RDS** (002 replaces it).
- **Never edit a migration after it has run on RDS.** Make the next number (`004_...`).
- Status: `002_schema.sql` (24 tables) ✅ applied on RDS. `003_fixes_and_seed.sql` ⏳ written and tested; apply after merge.
- **Locally:** run in pgAdmin Query Tool or `psql -U postgres -d srca -f db\migrations\00X_....sql`.
- **On RDS:** RDS is private, so migrations run *on the Beanstalk instance* via **SSM Run Command** (`AWS-RunShellScript`): the script reads `srca/db/master` from Secrets Manager, runs `psql` with `PGSSLMODE=require`, and prints a verification. Only Robbie runs RDS migrations unless agreed otherwise.

## 7. How to deploy (every change) — automatic

**Merging into `main` deploys to production automatically.** There is no manual upload step.

1. `git checkout main && git pull && git checkout -b feature/<card-name>`
2. Code, test locally (`npm run dev`, check `/health` and the pages you changed).
3. `git status` — **make sure `.env` is not listed** — then commit and `git push -u origin feature/<card-name>`.
4. Open a **pull request** on GitHub; **a different teammate reviews and merges**. Never push to `main` directly.
5. The merge starts **GitHub Actions → "Deploy to AWS"** (repo → **Actions** tab). It:
   1. checks out `main`, runs `npm ci`, and syntax-checks `index.js`, `routes/`, `db/`
   2. logs in to AWS with the temporary OIDC role (no stored keys)
   3. builds the bundle with `git archive` (Linux paths, no `.env`, no `node_modules`)
   4. uploads it and creates a Beanstalk version labeled `gh-<date>-<time>-<commit>`
   5. deploys to `srca-prod` and waits until it finishes
   6. verifies Beanstalk is running that version and `https://risesolomons.org/health` returns OK
6. **Green ✅** = live (~5 min). **Red ❌** = open the run to see which step failed. Beanstalk keeps the previous version running, so the site stays up.
7. Check the live site and the feature you changed.

**Because merges deploy immediately, `main` must always work.** Review every PR; don't merge half-finished features (hide them behind a route nobody links to, or keep them on the branch).

**Re-deploy without a code change:** Actions → Deploy to AWS → **Run workflow** (on `main`).

**Only one deploy runs at a time;** a second merge waits for the first deploy to finish.

### Manual fallback (only if GitHub Actions is down)
```powershell
git checkout main
git pull
git archive -o ..\srca-deploy.zip HEAD
```
Then AWS console → Sydney → **Elastic Beanstalk → srca-prod → Upload and deploy** → choose the zip → **new unique version label**.
⚠️ **Never use PowerShell `Compress-Archive`** — it writes backslash paths and Beanstalk rejects the bundle.

## 8. Local development setup

1. Install Node.js 20+ (LTS), Git, PostgreSQL (and/or pgAdmin).
2. `git clone https://github.com/robsvey/intex-srca.git && cd intex-srca && npm install`
3. `copy .env.example .env` and set `DB_PASSWORD=` to **your local** Postgres password (not the RDS one). `.env` is gitignored.
4. Create local database `srca`; run `002_schema.sql` then `003_fixes_and_seed.sql`.
5. `npm run dev` → `http://localhost:3000`

## 9. Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| GitHub Actions deploy is red at "npm ci" | `package-lock.json` out of sync — run `npm install` locally, commit the updated lock file. |
| Actions red at "Sanity check" | Syntax error in a JS file — the log names the file and line. |
| Actions red at "Log in to AWS" | OIDC role trust/permissions changed, or the workflow ran from a branch other than `main`. Ask Robbie. |
| Actions red at "Verify deploy" | New version failed health checks and Beanstalk rolled back, or `/health` isn't responding. Check Beanstalk **Events/Logs**; fix and merge again. |
| Manual deploy fails: "source bundle has issues" | Zip made with `Compress-Archive`. Rebuild with `git archive`. |
| Local `/db-check`: "client password must be a string" | `.env` password empty or `.env` not saved (compare file size to `.env.example`). |
| `psql` not recognized (Windows) | Use full path, e.g. `& "C:\Program Files\PostgreSQL\18\bin\psql.exe"` |
| Users get logged out / login doesn't stick on AWS | Needs `app.set("trust proxy", 1)` before session middleware and the Postgres session store (already in `index.js` — don't remove). |
| Environment Red/Degraded | Beanstalk → srca-prod → **Events** and **Logs** (request last 100 lines); check `/health`. |
| App can't reach DB on AWS | Check env properties exist; check DB SG allows App SG on 5432; never open RDS to the internet. |
| Need to see a server log | SSM Run Command on the instance, e.g. `tail -50 /var/log/eb-engine.log` or `/var/log/web.stdout.log`. |

## 10. Open items

- [x] **HTTPS + custom domain:** `risesolomons.org` (Route 53, auto-renew off) serves HTTPS with HTTP→HTTPS redirect for apex and `www`.
- [ ] Confirm the HTTPS listener is saved in **Beanstalk's configuration** (Configuration → Load balancer), not only on the ALB in EC2 — otherwise an environment rebuild can remove it.
- [x] **Auto-deploy from GitHub** (OIDC role + `deploy.yml`) — AWS side done; workflow file merged via PR `ci/auto-deploy`.
- [ ] Apply `003_fixes_and_seed.sql` to RDS after merge.
- [x] **S3 bucket for photos:** `srca-photos-243530875466` created and tested (app server can write/read/delete). Code for uploads still to be built (see §4 S3).
- [ ] **Amazon SES** for auto-reply/notification email from the domain, with SPF/DKIM/DMARC.
- [ ] Remove the `/db-check` route before the demo (it exposes DB error messages publicly).
- [ ] Budget alert ($50/mo) — spend limits were removed when advanced features were activated.
- [ ] Every team member: MFA enabled.

## 11. Rules (humans and AI)

1. **Never put secrets in code, `.env.example`, chats, or SQL files.** Secrets go in Secrets Manager; local passwords go in your own `.env`.
2. **Never make RDS publicly accessible** or open the DB security group to IP ranges.
3. **Ask Robbie before creating anything that costs money** (new instances, NAT gateways, larger DB sizes, extra environments). The team shares AWS costs.
4. **Don't touch** the Management Account, organization policies (SCPs), or IAM Identity Center settings.
5. Work in **Sydney (ap-southeast-2)** and the **Ready Set Build** account only.
6. All code changes go through **branch → PR → teammate merge**. No direct pushes to `main`. **Merging = deploying to the live site**, so only merge code that works.
7. Don't edit `.github/workflows/deploy.yml` or the `srca-github-deploy` role without Robbie.
8. Don't edit migrations that already ran on RDS; add a new numbered one.
9. Keep the `/health` route fast and database-free (the deploy check and the load balancer both use it).
10. Low-bandwidth rule from the client: pages used in the Solomon Islands stay **under 1 MB on first load** and readable within 5 s on slow 3G.

## 12. IS 404 deliverables (where each comes from)

| Requirement | Status / source |
|---|---|
| Beanstalk, load balanced, multi-AZ | ✅ `srca-prod` |
| VPC not overlapping 10.10.0.0/16 | ✅ `10.20.0.0/16` |
| Custom DNS + HTTPS with redirect | ✅ `https://risesolomons.org` (HTTP→HTTPS 301) |
| CI/CD (bonus talking point) | ✅ GitHub Actions + OIDC auto-deploy on merge to `main` |
| Merged PR from feature branch | ✅ `feature/aws-ready` (save the link) |
| PostgreSQL on RDS/Aurora | ✅ `srca-db` |
| DB creds as Beanstalk env props, values in Secrets Manager | ✅ §4 |
| Extra credit: CloudFormation VPC template | ✅ `infra/vpc.yaml` |
| Handoff PDF: URL, saved config, CloudShell VPC/subnet output (`VPC_ID=vpc-0ad4bfecbb5824ce0`), RDS screenshot, PR link, trust summary, security/reliability/scalability lists, labeled architecture diagram, traffic-flow explanation, health/troubleshooting instructions, DB roles + grants, monthly cost range + assumptions | ⏳ mostly sourced from this document |
