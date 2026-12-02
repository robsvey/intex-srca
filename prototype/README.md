# SRCA UX review build

Share the [hosted team review guide](https://srca-intex-team-review-f26.nate882004.chatgpt.site/r/2fa95c703a1f4f78a891881c#flows) for shared comments. For an independent portable review, open **[SRCA-Review.html](SRCA-Review.html)** in Chrome, Edge, Firefox or Safari with JavaScript enabled. The file contains the UI, fonts, imagery and synthetic records. Reviewers can navigate all three entrances without an installation. Click **Feedback** to attach a comment to the current route and download the comments as Markdown. [Review tasks](../planning/teammate-demo-review.md)

Changes persist in this browser when local storage is available. Use one browser and file location to follow a record from field to office to public view. Staff sign-in uses sample code **246810**. The connection toggle, MFA, AI responses, provider health, mail delivery, funding release and backup screens model interactions. All roles and media restrictions are client-side demonstrations. Use fictional data only. The later implementation needs real authentication, device security, PWA sync, a server-enforced consent model, shared storage, external services, measurement on target devices and the course infrastructure.

The public homepage labels the founders’ November snapshot separately from the approved sample period. Switch periods to see an approved field entry reflected in live demo counts. Sample businesses, named staff, financials, governance documents and template copy need client review. The Pijin wording needs review by a local speaker.

## Editing this prototype

- Edit the shared fixtures, controls and feedback in [core.js](core.js), public pages in [public.js](public.js), field screens in [field.js](field.js), staff screens in [admin.js](admin.js), the task guide and device scenarios in [walkthrough.js](walkthrough.js), public profiles and media in [catalog.js](catalog.js), staff workflows in [office.js](office.js), supporting screens in [review-tools.js](review-tools.js), and visual tokens/layout in [style.css](style.css).
- Run `python3 prototype/build.py` from the project root to regenerate the portable HTML. No package install or service is required.
- The public site's **Photo credits** page lists the photographers, originals and licenses for the Malaita coast, Honiara school and market images. Tank, sink and other sample field photographs come from the SRCA student materials archive. Production release of the field collection needs SRCA’s approval. The island outline is derived from Natural Earth’s 1:50m country boundaries. Reviewed location markers are illustrative.
- Embedded Alegreya Sans and Fraunces font licenses are in the assets folder and the portable file. The prototype emblem is an editable draft.
