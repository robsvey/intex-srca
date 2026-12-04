# SRCA CRM: Build vs Buy

_As of Dec 3, 2026_

## Recommendation

**Keep the CRM we built.** It costs SRCA nothing extra each month, because it runs inside the same app and database the public site already needs (US$60–115/month for everything). It's also the only option tied directly to the inquiry form, the field data and the public results without extra integration work.

The real cost of building is **maintenance**: SRCA has no developer on staff. If they ever need donation processing, fundraising campaigns or vendor support, the cheapest move is **Little Green Light (from US$45/month, unlimited users)**. **Salesforce Nonprofit Cloud** is worth applying for if SRCA qualifies for the 10 free Power of Us licenses.

## What SRCA needs from a CRM

These come from the INTEX requirements. Every option below is judged against them.

1. One record per person, matched by email, for partners, donors and anyone who submits the inquiry form
2. Notes, additional contacts and an assigned owner on each record
3. Statuses: New, Contacted, In conversation, Partner/Donor, Closed
4. Filters by type, status, pillar and owner; CSV export for admins only
5. Auto-reply to the submitter and an email to the assigned staff member
6. Spam protection, rate limiting, and a flag after 5 business days with no response
7. Staff login with MFA and admin/editor/viewer roles
8. Run by a small staff with no developer, on a small nonprofit budget

## Options compared

Year-1 costs assume 3 staff users and under 2,500 contacts, at published list prices.

| Option | Year-1 cost (USD) | Fit with SRCA's needs | Biggest catch |
| --- | --- | --- | --- |
| **Our build** (Node + Postgres on AWS) | $0 extra; shares the $720–1,380/yr hosting the site needs anyway | Meets all 8 requirements; tied directly to the inquiry form, field data, AI triage and audit log | No vendor support; every change needs a developer |
| **[Little Green Light](https://www.littlegreenlight.com/pricing/)** | $540 ($45/mo up to 2,500 records, unlimited users) | Strong donor database; web forms; no field-data link | Built around donations, not partner inquiries; the site form has to be wired to it |
| **[Bloomerang CRM](https://bloomerang.com/pricing/small/)** | About $1,500 (from $125/mo billed annually) | Good donor retention and reporting tools | US fundraising focus; more than SRCA needs today |
| **[Salesforce Nonprofit Cloud](https://www.salesforce.com/nonprofit/pricing/)** | $0 for 10 licenses through Power of Us if eligible; otherwise $70/user/mo (about $2,520) | Can do everything, including MFA and roles | Needs setup work or a consultant; heavy for a 3-person office |
| **[HubSpot for Nonprofits](https://www.hubspot.com/nonprofits)** | About $12,600 at list ($800/mo for 3 users + $3,000 onboarding) | Good email and marketing tools | The 40% discount only covers nonprofits in the US, Canada, Australia and New Zealand, so SRCA likely pays full price |

**What each bought tool still needs from us:** a way to get the website's inquiry form into the CRM, and the field app and public results would still run on our own app and database. Buying a CRM doesn't remove our hosting cost; it adds a subscription on top of it.

## Running cost of our build

The planning estimate in `docs/CLIENT_HANDOFF.md` is **US$60–115 per month** for the whole platform: public site, CRM, field app and database. The CRM adds nothing on top.

| Item | Monthly (USD) |
| --- | --- |
| Compute and storage (one small app instance) | $12–22 |
| Load balancer (two zones) | $18–26 |
| Public IPv4 addresses (3) | about $11 |
| Database (small, single-zone, about 20 GB) | $19–29 |
| Media, network, logs, secrets, DNS, domain renewal | $4–13 |
| Email (about 1,000/month) and light AI use | $0–12 |
| **Total** | **$60–115** |

Assumes 730 hours a month and up to 10 GB of media. Check real bills against SRCA's spending ceiling before handing over billing.

## Risks, and when to switch to buying

**Risks of keeping our build**

- **No developer after handoff.** If a bug shows up or SRCA wants a new field, someone has to change code. Mitigation: the handoff docs (admin guide, README, runbook) and a short list of who to call.
- **Security patches.** Node packages and the AWS platform need updates. Beanstalk applies managed platform updates weekly, but package updates still need a person.
- **Bus factor.** Four students know the code. A vendor CRM has a support team.

**Switch to buying if any of these become true**

- SRCA starts taking online donations and needs receipts, recurring gifts or payment processing → Little Green Light or Bloomerang
- Staff grows past about 5 people or needs fundraising campaigns and reporting dashboards → Salesforce through Power of Us, if eligible
- Nobody can maintain the code and the CRM breaks or falls behind on updates → Little Green Light (cheapest, simplest to move to)

If SRCA switches, contacts and inquiries already export as CSV, so moving off our build is straightforward (notes would need an export added).

## Sources

Prices are published list prices as of Dec 3, 2026 and change often; confirm with each vendor before quoting them to SRCA.

- [Salesforce Nonprofit Cloud pricing](https://www.salesforce.com/nonprofit/pricing/): 10 free licenses through Power of Us; Core edition $70/user/month
- [HubSpot nonprofit eligibility](https://hubspot.com/nonprofit-eligibility-criteria): discount limited to Australia, New Zealand, the US and Canada
- [Zeffy: HubSpot for nonprofits](https://www.zeffy.com/blog/hubspot-for-nonprofits): Marketing Hub Professional $800/month for 3 users, $3,000 onboarding
- [Bloomerang pricing](https://bloomerang.com/benevon/): CRM from $125/month billed annually
- [Little Green Light pricing (via Slashdot)](https://slashdot.org/software/p/Little-Green-Light): $45/month up to 2,500 records
- `docs/CLIENT_HANDOFF.md`: US$60–115/month hosting estimate
