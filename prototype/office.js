function contactDirectory() {
  return (
    heading(
      "Partnerships",
      "Contact records",
      "Each primary email connects a person to their inquiry history.",
    ) +
    [false, true]
      .map((archived) =>
        staffPanel(
          archived ? "Archived contacts" : "Active contacts",
          !archived && canEdit()
            ? btn("personEdit", "Create contact", "primary")
            : "",
          Object.entries(db.contacts)
            .filter(([, c]) => !!c.archived === archived)
            .map(([email, c]) =>
              row(
                h(c.name),
                h(email),
                btn("contactRecord", "History", "plain", email) +
                  (canEdit()
                    ? btn("personEdit", "Manage", "secondary", email)
                    : ""),
              ),
            )
            .join("") || empty("No contacts here."),
        ),
      )
      .join("") +
    box(
      "Archived inquiries",
      db.inquiries
        .filter((q) => q.archived)
        .map((q) =>
          row(
            h(q.name),
            h(q.type),
            isAdmin()
              ? btn("restoreInquiry", "Restore inquiry", "secondary", q.id)
              : st("Archived"),
          ),
        )
        .join("") || empty("No archived inquiries."),
    )
  );
}
actions.personEdit = (email) => {
  if (!permit()) return;
  const c = db.contacts[email] || {};
  modal(
    email ? "Manage contact" : "Create contact",
    '<form data-form="personRecord"><input type="hidden" name="previous" value="' +
      h(email) +
      '">' +
      input("Full name", "name", c.name, "text", true) +
      input("Primary email", "email", email, "email", true) +
      input("Organization", "organization", c.organization) +
      input("Phone (optional)", "phone", c.phone) +
      (isAdmin()
        ? check(
            "Archive contact from active directory",
            "archived",
            false,
            c.archived,
          )
        : "") +
      submit("Save contact") +
      "</form>",
  );
};
forms.personRecord = (d) => {
  if (!permit()) return;
  const email = d.email.trim().toLowerCase(),
    old = db.contacts[d.previous];
  if (db.contacts[email] && email !== d.previous)
    return toast("This email already belongs to a contact. Open their record.");
  const c = old || { notes: [], others: [] };
  if (old && email !== d.previous) {
    delete db.contacts[d.previous];
    for (const q of db.inquiries)
      if (q.email === d.previous) {
        q.original ||= { type: q.type, pillar: q.pillar };
        q.original.email ||= q.email;
        q.email = email;
      }
  }
  Object.assign(c, {
    name: d.name,
    organization: d.organization,
    phone: d.phone,
    archived: isAdmin() ? !!d.archived : !!c.archived,
  });
  db.contacts[email] = c;
  log("Saved contact · " + d.name);
  done("Contact saved.");
};
actions.restoreInquiry = (id) => {
  if (!permit(true)) return;
  qBy(id).archived = false;
  log("Restored inquiry");
  done("Inquiry restored.");
};
function oppData(i) {
  return {
    title: db.opportunities[i],
    problem:
      i === 0
        ? "Local crews need a maintenance guide they can carry between water stations."
        : "A community enterprise needs a practical market plan.",
    deliverable:
      i === 0
        ? "A field-tested illustrated checklist and handoff session."
        : "An accessible plan with a budget and a handoff session.",
    reviewer: "Honiara program team",
    deadline: "2027-02-01",
    state: "Open",
    ...db.opportunityDetails?.[i],
  };
}
function oppCard(i) {
  const o = oppData(i);
  return box(
    "Project brief",
    row("Local problem", h(o.problem)) +
      row("Expected deliverable", h(o.deliverable)) +
      row("Local reviewer", h(o.reviewer)) +
      row("Apply by", h(o.deadline), st(o.state)),
  );
}
actions.manageOpp = (v) => {
  if (!permit()) return;
  const o = v === "" ? {} : oppData(Number(v));
  modal(
    v === "" ? "New project opportunity" : "Manage opportunity",
    '<form data-form="opp"><input type="hidden" name="idx" value="' +
      h(v) +
      '">' +
      input("Project title", "title", o.title, "text", true) +
      area("Community problem", "problem", o.problem, true) +
      area("Expected deliverable", "deliverable", o.deliverable, true) +
      input("Local reviewer", "reviewer", o.reviewer, "text", true) +
      input(
        "Application deadline",
        "deadline",
        o.deadline || "2027-02-01",
        "date",
        true,
      ) +
      select("Board status", "state", ["Open", "Draft", "Closed"], o.state) +
      submit("Save opportunity") +
      "</form>",
  );
};
function saveOpportunity(d) {
  if (!permit()) return;
  const i = d.idx === "" ? db.opportunities.length : Number(d.idx);
  db.opportunities[i] = d.title;
  if (!db.opportunityDetails) db.opportunityDetails = {};
  db.opportunityDetails[i] = { ...d };
  log("Saved university opportunity · " + d.state);
  done("Project board updated.");
}
actions.viewEvidence = (id) => {
  const a = aBy(id);
  if (!a || !canEdit()) return;
  modal(
    "Milestone attachment",
    row("File", h(a.evidence || "Text report")) +
      (a.evidenceImage
        ? '<img class="evidence" src="' +
          h(a.evidenceImage) +
          '" alt="Submitted milestone evidence">'
        : "") +
      box(
        a.sampleReport ? "Station maintenance checklist" : "Report narrative",
        a.sampleReport
          ? "<p>Trial visit · Sample report</p><ol><li>Inspect the tap and drainage.</li><li>Record the repair and agree on the next visit.</li></ol>"
          : "<p>" + h(a.progress) + "</p>",
      ) +
      (!a.sampleReport && !a.evidenceImage && a.evidence
        ? "<p>File name captured. Binary document preview is simulated in this review.</p>"
        : ""),
  );
};
actions.deliveryRetry = (v) => {
  if (!permit()) return;
  const m = db.mail[Number(v)];
  if (!m) return;
  m.delivery = "Sent to test inbox";
  log("Retried sample notification delivery");
  done("Test delivery confirmed.");
};
function scopePermission(e) {
  if (e.withdrawn) return "Permission withdrawn";
  if (e.receiptKind === "paper" || e.purpose !== "Public story/photo")
    return "Private office evidence";
  if (e.consents?.some((c) => c.minor && !c.guardian))
    return "Guardian consent required";
  if (e.status !== "Approved") return "Waiting for staff review";
  return safePublicStory(e)
    ? e.featured
      ? "Cleared for publication"
      : "Awaiting publication"
    : "Consent record required";
}
function assetPicker(d) {
  const choices = mediaChoices();
  return (
    '<label>Feature image<select name="asset">' +
    choices
      .map(
        (n) =>
          '<option value="' +
          h(n) +
          '" ' +
          (n === (d.asset || "Default") ? "selected" : "") +
          ">" +
          h(
            n.startsWith("field:")
              ? eBy(n.slice(6)).receipt || eBy(n.slice(6)).note
              : n,
          ) +
          "</option>",
      )
      .join("") +
    db.entries
      .filter(
        (e) =>
          receivedInOffice(e) &&
          e.receipt &&
          !choices.includes("field:" + e.id),
      )
      .map(
        (e) =>
          "<option disabled>" +
          h(e.receipt + " · " + scopePermission(e)) +
          "</option>",
      )
      .join("") +
    "</select></label>"
  );
}
function templateFields(c, d) {
  if (!c.template) return "";
  if (c.template === "Field story")
    return (
      '<label>Approved story and subject permission<select required name="source"><option value="">Choose a cleared story</option>' +
      approved()
        .filter((e) => e.featured && safePublicStory(e))
        .map(
          (e) =>
            '<option value="' +
            h(e.id) +
            '" ' +
            ((d.source || c.source) === e.id ? "selected" : "") +
            ">" +
            h(e.note || e.project) +
            "</option>",
        )
        .join("") +
      "</select></label>"
    );
  if (!["Business profile", "Project overview"].includes(c.template)) return "";
  return (
    select("Pillar", "pillar", pillars, d.pillar || c.pillar) +
    select("Province", "province", provinces, d.province || c.province) +
    input("Start date", "start", d.start || c.start, "date", true) +
    area("Program goal", "goal", d.goal || c.goal) +
    row("Field reporting key", h(projectKey(c)))
  );
}
function triageFields(q) {
  const prior = q.triageHistory || [];
  if (!canEdit() || q.archived)
    return (
      row("Classification", h(q.triage || "Pending")) +
      row("Type and pillars", h(q.type + " · " + q.pillar)) +
      row(
        "Owner and estimated value",
        h(q.owner + " · " + (q.value || "Needs review")),
      ) +
      (q.spam ? st("Possible spam") : "")
    );
  const selectedPillars = String(q.pillar || "").split(", ");
  return (
    (db.ai
      ? "<p>Review the suggested classification before confirming it.</p>"
      : st("Manual triage") +
        "<p>Suggestions are unavailable. Classify and assign the inquiry here.</p>") +
    '<form data-form="triage"><div class="pair">' +
    select("Type", "type", types, q.type) +
    "<fieldset><legend>Pillars</legend>" +
    pillars
      .map(
        (p) =>
          '<label class="check"><input type="checkbox" name="pillar" value="' +
          h(p) +
          '" ' +
          (selectedPillars.includes(p) ? "checked" : "") +
          ">" +
          h(p) +
          "</label>",
      )
      .join("") +
    "</fieldset>" +
    '</div><div class="pair">' +
    select(
      "Likely value",
      "value",
      ["Needs review", "High", "Medium", "Low"],
      q.value,
    ) +
    select("Suggested owner", "owner", partnershipOwners(q.owner), q.owner) +
    "</div>" +
    check("Possible spam", "spam", false, q.spam) +
    (canEdit()
      ? submit(db.ai ? "Confirm or override suggestion" : "Save manual triage")
      : "") +
    "</form>" +
    "<details><summary>Input privacy and decision history</summary><p>Sample classification uses inquiry categories and a redacted summary. Beneficiary identities, phone numbers, coordinates and attachments are excluded.</p>" +
    prior.map((x) => row(h(x.method), h(x.before + " → " + x.after))).join("") +
    "</details>"
  );
}
function opsPanel() {
  return (
    box(
      "Restore practice",
      row("Latest backup", h(db.backup || "No sample backup recorded")) +
        row(
          "Practice environment",
          h(db.restorePractice || "Waiting for drill"),
          isAdmin()
            ? btn("restorePractice", "Run a sample restore", "secondary")
            : "",
        ),
    ) +
    box(
      "Operating assumptions",
      row(
        "Services and budget",
        "Illustrative pilot allowance in USD per month. Application hosting $15–25, database and backups $25–45, files and transfer $5–10, domain and mail $5–10, AI $10–25.",
      ) +
        row(
          "AI and data",
          "Provider and monthly limit await selection. Manual classification, reply composition and report writing remain available during an outage.",
        ) +
        row(
          "Team handoff",
          "Staff practice publishing, field approval and admin export. Record client sign-off after an unassisted exercise.",
        ),
    )
  );
}
actions.restorePractice = () => {
  if (!permit(true)) return;
  modal(
    "Practice restoring from backup",
    "<p>Preview the checklist in an isolated sample environment. The drill leaves your current review work in place.</p>" +
      row("1. Select backup", h(db.backup || "Daily sample snapshot")) +
      row(
        "2. Reconcile",
        "Compare record counts, approved totals, protected evidence and audit entries.",
      ) +
      btn("finishRestore", "Confirm sample reconciliation", "primary"),
  );
};
actions.finishRestore = () => {
  if (!permit(true)) return;
  db.restorePractice = "Sample restored and reconciled · " + today;
  log("Completed sample restore drill");
  done("Restore practice complete.");
};
function recordRegister() {
  const collections = [
    [
      "Field entries and signed evidence",
      "admin/review",
      "Officers create records. Reviewers approve or return them. Admins archive approved entries. Corrections retain the previous submission.",
    ],
    [
      "Consent and media",
      "admin/media",
      "Record a subject’s permission, inspect its scope and withdraw public use.",
    ],
    [
      "Contacts and inquiries",
      "admin/contacts",
      "Create, edit, archive or restore a contact. Follow each linked inquiry to see its history.",
    ],
    [
      "Inquiry assignments",
      "admin/crm",
      "Update classification, owner, status and notes. View the original submission and staff decisions.",
    ],
    [
      "Pages, profiles and published stories",
      "admin/content",
      "Create, edit, preview, publish and restore versions. Archive directory items.",
    ],
    [
      "Governance documents",
      "admin/documents",
      "Create public documents and update, archive or restore existing records.",
    ],
    [
      "University opportunities and awards",
      "admin/grants",
      "Manage problems and applications, score decisions, revise evidence and record milestone releases.",
    ],
    [
      "Staff and role assignments",
      "admin/staff",
      "Invite, edit, suspend and reactivate staff.",
    ],
    [
      "Mail and activity history",
      "admin/audit",
      "Review historical actions. Corrections to protected evidence or finance records are recorded as new events.",
    ],
  ];
  return (
    heading(
      "Administration",
      "Record management",
      "Open the workspace that owns each record. Operations reflect the proposed role and retention policy.",
    ) +
    box(
      "Collections",
      collections
        .map(([name, path, detail]) => row(link(path, h(name)), h(detail)))
        .join(""),
    ) +
    box(
      "Field locality list",
      "<p>Field devices use these choices when a GPS fix is unavailable. Archive an old name to retain the place on previous entries.</p>" +
        db.localities
          .map((x, i) =>
            row(
              h(x.name),
              h(x.province) + (x.archived ? " · Archived" : ""),
              btn("editLocality", "Manage", "plain", i),
            ),
          )
          .join("") +
        btn("editLocality", "Add locality", "secondary"),
    )
  );
}
actions.editLocality = (v) => {
  if (!permit(true)) return;
  const x = v === "" ? {} : db.localities[Number(v)];
  modal(
    "Field locality",
    '<form data-form="locality"><input type="hidden" name="idx" value="' +
      h(v) +
      '">' +
      input("Locality name", "name", x.name, "text", true) +
      select("Province", "province", provinces, x.province) +
      check("Archive from field choices", "archived", false, x.archived) +
      submit() +
      "</form>",
  );
};
forms.locality = (d) => {
  if (!permit(true)) return;
  const i = d.idx === "" ? db.localities.length : Number(d.idx);
  db.localities[i] = {
    name: d.name.trim(),
    province: d.province,
    archived: !!d.archived,
  };
  log("Updated cached locality list");
  done("Locality list updated.");
};
actions.permissionDetails = (id) => {
  if (!permit()) return;
  const e = eBy(id);
  modal(
    "Item permissions",
    row("Evidence", h(e.receipt || e.note || e.kind)) +
      row(
        "Permitted use",
        h(e.purpose || "Private evidence"),
        st(scopePermission(e)),
      ) +
      (e.consents || [])
        .map((c, i) =>
          row(
            h(c.subject),
            h(
              "Given by " +
                c.giver +
                " · " +
                c.date +
                (c.guardian ? " · Guardian " + c.guardian : ""),
            ) +
              (c.signature
                ? '<details><summary>View recorded signature</summary><img class="evidence" alt="Recorded sample signature" src="' +
                  h(c.signature) +
                  '"></details>'
                : ""),
            c.withdrawn
              ? st("Withdrawn")
              : e.purpose === "Public story/photo"
                ? btn(
                    "revokeSubject",
                    "Withdraw permission",
                    "plain",
                    e.id + "|" + i,
                  )
                : "",
          ),
        )
        .join("") +
      link("asset/" + e.id, "Check public media address", "textLink"),
  );
};
actions.revokeSubject = (v) => {
  if (!permit()) return;
  const [id, index] = v.split("|"),
    e = eBy(id),
    c = e?.consents?.[Number(index)];
  if (!c) return;
  modal(
    "Withdraw subject permission",
    row("Subject", h(c.subject)) +
      row("Affected item", h(e.receipt || e.note)) +
      "<p>Remove this item from public profiles, map photographs, its media address and future donor drafts. Staff can still review the private record.</p>" +
      btn("confirmSubject", "Confirm takedown", "danger", v),
  );
};
actions.confirmSubject = (v) => {
  if (!permit()) return;
  const [id, index] = v.split("|"),
    e = eBy(id),
    c = e?.consents?.[Number(index)];
  if (!c) return;
  c.withdrawn = true;
  e.withdrawn = true;
  e.featured = false;
  db.report = null;
  log("Withdrew subject permission for " + id);
  done("Permission withdrawn from public use.");
};
function docReader(d) {
  const registered = {
    annual: [
      ["Reporting period", "November 2026 illustrative operating period."],
      [
        "Program results",
        "See the approved sample totals below. The founders’ figures are displayed separately on the home page.",
      ],
    ],
    governance: [
      [
        "Oversight",
        "Board oversight and the Honiara review process are proposed for confirmation.",
      ],
      [
        "Approval record",
        "The final document will identify the approving body, approval date and revision.",
      ],
    ],
    funds: [
      [
        "Programs",
        "School registration, water, household support and livelihood programs.",
      ],
      [
        "Financial notes",
        "The accountability page contains a sample funding allocation. Audited figures await client approval.",
      ],
    ],
  };
  return (
    '<p class="docCopy">' +
    h(d.body) +
    "</p>" +
    (registered[d.id] || []).map(([a, b]) => row(h(a), h(b))).join("") +
    (d.id === "annual" ? numbers() : "") +
    btn("downloadDoc", "Download review copy", "secondary", d.id)
  );
}
actions.downloadDoc = (id) => {
  const d = db.documents.find((x) => x.id === id && !x.archived);
  if (d)
    download(
      "SRCA-" + d.id + "-review.txt",
      [
        d.title,
        "Illustrative review copy · " + d.type,
        d.body,
        ...(d.id === "annual"
          ? metrics().map((n, i) => metricNames[i] + " · " + n)
          : []),
      ].join("\n\n"),
    );
};
function searchPreview(d) {
  return (
    "<details><summary>Search and sharing preview</summary>" +
    input("Search title (optional)", "searchTitle", d.searchTitle || "") +
    area(
      "Search description (optional)",
      "searchDescription",
      d.searchDescription || "",
    ) +
    '<div class="card"><small>Solomon Rise &amp; Care Association</small><h3>' +
    h(d.searchTitle || d.title) +
    "</h3><p>" +
    h(d.searchDescription || d.body) +
    "</p></div><small>Illustrative listing for public content. This team review is excluded from indexing.</small></details>"
  );
}
