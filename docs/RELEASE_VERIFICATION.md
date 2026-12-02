# Production verification, December 2, 2026

The [public website](https://risesolomons.org/), [staff workspace](https://risesolomons.org/admin) and [field notebook](https://risesolomons.org/field) share the Sydney production service. Staff can leave an annotation on a page and review it in [Annotations](https://risesolomons.org/admin/annotations). Staff sign-in requires an authenticator.

| Check | Observation |
| --- | --- |
| Production deployment | The [GitHub Actions deployment of PR 12](https://github.com/robsvey/intex-srca/actions/runs/46957704678) passed. Elastic Beanstalk reported Ready and Green for its merge commit. HTTPS served the donor and inquiry pages. Both private workspaces redirected anonymous visitors to sign-in. |
| Offline capture | In a local Chrome mobile test with PostgreSQL, an officer saved ten visits with ten photos offline. The test reopened the notebook, checked that queued records were encrypted and reconnected. Exactly ten visits and ten photos reached the database. |
| Field performance | On a fresh local browser context with a signed-in session, the notebook transferred 67,605 bytes and first content appeared after 1.23 seconds with 400 ms simulated latency, 400 kbit/s download and 4× CPU throttling. A trial on an actual officer's phone in the islands remains open. |
| Private evidence | The deployed application and instance role wrote synthetic image segments to private S3, retried a segment, verified its checksum, retrieved the converted WebP and deleted the test objects. S3 reported AES-256 encryption. |
| Publishing and consent | PostgreSQL integration tests covered staff approval, separate story consent, first publication, immediate removal on withdrawal and denied media access after withdrawal. The same suite covered CRM deduplication, shared annotations, report conflicts and duplicate milestone funding requests. |
| Database recovery | RDS reported seven days of automated backup retention. A separate recovery drill took a consistent logical backup of the production application schema, restored all 34 tables into a temporary database on the existing private RDS instance and verified the release, staff, field and annotation tables. The temporary database was removed. Restoring an AWS-managed snapshot into a replacement instance is a separate recovery procedure. |
| Outbound email | SES verified the sending domain and DKIM. SES also verified the dedicated bounce subdomain. Route 53 contains the SPF record for that subdomain and a monitoring DMARC policy. SES production sending access is still pending. Acknowledgments and staff notifications remain queued. |

## Inquiry triage evaluation

The [evaluation script](../scripts/evaluate-triage.js) contains 30 fictional inquiries covering six applicant roles, three programs, information requests, partnership offers and three promotional messages. Ten omit an explicit pillar. The runner uses the deployed application's signal extraction and classifier with Amazon Nova Micro in Sydney. Only categories and boolean signals reach the model. No contact details, raw messages, field records or photos are supplied.

| Outcome | Result |
| --- | --- |
| Suggestions delivered to a reviewer | 30 of 30. Bedrock supplied 21 and the local form-based fallback supplied 9. |
| Applicant role | 30 of 30 matched the declared role. Most examples supplied the role directly. |
| Program pillar | 28 of 30 matched the expected pillar. |
| Priority | 22 of 30 matched the evaluation labels. Staff should check priority before acting. |
| Spam review | All three promotional examples were flagged, with zero flags on the other 27. |

These figures describe the combined workflow on this synthetic evaluation set. They do not measure performance on real inquiries. Staff see the suggestion source, can edit the inquiry, and approve replies before delivery.

## Client handoff

Public field results, business profiles and university calls depend on the office publishing real records. The office can create the first project or business in Site content. Confirm the designated public contact and supply approved financial or governance documents before treating the site as a complete institutional-funder resource. Staff acceptance on an officer's own phone and an unaided publish, approve and export exercise remain open.
