# Try the SRCA demo

**[Open the team demo](https://srca-intex-team-review-f26.nate882004.chatgpt.site/r/2fa95c703a1f4f78a891881c#flows).** Find a task by keyword or filter by Public site, Field app or Staff portal. Use the top bar to switch between the public site, field app and staff portal. Use sample data only. Each reviewer has their own browser-local workflow records. To follow one record across roles, stay in one browser.

**Staff access.** Choose a role and enter the displayed review code **246810**. In Field app, select Online to simulate disconnecting and Offline to reconnect.

**Feedback.** On any screen select **Feedback**, optionally select the field or section, write a comment and choose **Share comment**. Use **This screen** to see feedback on the current workflow. Anyone with the review link can see team comments, including their originating screen, field step or dialog. Close Feedback to return to the unfinished form. Download team feedback as Markdown when useful. The original [portable HTML](../prototype/SRCA-Review.html) remains available for independent offline walkthroughs and keeps its own comments locally.

## Main walkthrough

| Who | Task |
| --- | --- |
| Field officer | You paid SBD 100 toward a school fee. At the school, switch the prototype connection to Offline and attach the marked sample receipt. Complete its sample consent record. Record the visit and put the phone away. Reopen the app. **What tells you it is safe to leave? Who else can see the receipt yet?** |
| Staff reviewer | Look for the receipt by switching to the Staff portal while the prototype is offline. Then switch back to the field app, reconnect and follow the upload status. Find the matching mark. Return it with a specific correction request. Have the officer respond, then approve the corrected entry. **Which version did you approve, and what will the public figure mean?** |
| Public visitor | You’re a potential funder. Select Approved sample on the homepage. Find the dated result, explain what the payment supports, locate governance information and print the funder brief. Ask the named contact about giving from the US. **What do you expect to happen to your inquiry?** |
| CRM owner | Find the inquiry, check its owner and acknowledgment in the test mailbox, edit a draft reply and approve it. Ask the visitor to submit a second question using the same sample address. **Where can you see both questions and tell which still needs a human reply?** |

## Additional scenarios

Choose one scenario per teammate, then swap roles. Record feedback separately for each.

| Scenario | Assignment | Facilitator checks |
| --- | --- | --- |
| Business reporting | Two field staff edit the same fictional business/month offline. One changes costs and one changes revenue. Sync both. Resolve the changes and inspect the public business detail in both currencies. | Reviewer can see both proposals. Both currencies use the same approved reporting period and historical rate. At SBD 8,000 revenue and SBD 10,000 cost the ratio is 80%. A later FX edit for a different month leaves this month unchanged. |
| Public privacy and permissions | Publish the sample WASH story/photo to a pillar page and map. Withdraw its consent. Reopen both pages and the old photo URL in a signed-out session. Try to reuse the asset in a restored draft. | Withdrawal removes both public uses and blocks the media URL and republication. A future donor draft excludes it. A verified installation still counts if only the image permission was withdrawn. A receipt or signature cannot be picked for publication. |
| University milestone | As a university visitor, apply to a posted problem. As a reviewer, score the application, approve an award and issue a milestone link. Use the mailbox link to submit a progress report, then review and record a release. Try the revoked link. | A student can submit only to the assigned milestone. Review status and funding status are visible. A rejected link cannot upload. Retrying the release does not duplicate it. |
| Field exceptions | Switch a partly filled entry to Pijin, deny GPS and use the cached locality option. Add a paper attachment and sample signature. Interrupt upload, close and reopen, then switch officer accounts with work pending. | Form values survive the language switch. A reviewer sees location source and missing precision. Pending bytes survive interruption. Photos leave local storage after server confirmation. Another officer cannot open the first officer’s evidence. Collect wording feedback for a local speaker. |
| Staff operations | Find an overdue inquiry and an overdue review. Disable the AI provider in the test setup and submit an inquiry. Try exporting CRM and approved entries as viewer and as admin. Open the status panel and inspect one donor-update figure’s sources. | Inquiry persists during outage. Fixed acknowledgment and manual handling still work for a legitimate request. Viewers cannot export. Admin CSV opens in a spreadsheet and the audit log identifies the export. Backup time and AI mode match observed system state. |
| Public accessibility and business discovery | Start from the mobile homepage, find a business, switch to the province list with tiles disabled, and reach the appropriate inquiry. Repeat by keyboard. | Project details stay available, sensitive pins are generalized and only approved public businesses can have exact locations. Navigation, focus and error messages are usable. Record the route where anyone got stuck. |

**Send one comment per observation.** Include the role and screen, what you were trying to do, what you expected, what happened, and whether it blocked the task. Add a screenshot of synthetic content if it makes the issue clearer. A useful comment reads, “Field app, after reopening offline: I could see the receipt thumbnail, but I couldn’t tell whether the office had it.”

**Facilitator closeout.** Record the exact device, browser, build and scenario, plus successful unassisted tasks, prompts and unresolved issues. Save the main run’s results before resetting its data. Use a separate run for the [ten-photo airplane-mode acceptance test](case-rehearsal.md).
