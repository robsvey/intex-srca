const staffNav = [
  ["admin", "Overview"],
  ["admin/review", "Field review"],
  ["admin/crm", "Contacts & inquiries"],
  ["admin/contacts", "Contact records"],
  ["admin/content", "Site content"],
  ["admin/documents", "Document library"],
  ["admin/media", "Consent & media"],
  ["admin/grants", "University projects"],
  ["admin/reports", "Donor updates"],
  ["admin/mail", "Test mailbox"],
  ["admin/health", "System & training"],
  ["admin/audit", "Activity log"],
  ["admin/staff", "Staff access"],
  ["admin/records", "Record management"],
];
const isAdmin = () => role === "Admin",
  canEdit = () => ["Admin", "Editor"].includes(role);
const permit = (admin = false) => {
  if (admin ? !isAdmin() : !canEdit()) {
    toast("Your review role has read-only access here.");
    return false;
  }
  return true;
};
const pending = () =>
  db.entries.filter((e) => ["Pending review", "Conflict"].includes(e.status));
const eBy = (id) => db.entries.find((e) => e.id === id),
  qBy = (id) => db.inquiries.find((q) => q.id === id),
  aBy = (id) => db.applications.find((a) => a.id === id);
function login() {
  sessionStorage.setItem("srca-staff-destination", routeId());
  return `<main class="login">${logo()}${heading("Staff workspace", "Staff sign-in", "Choose a sample role to review its permissions.")}<form class="box" data-form="login">${select("Review role", "role", ["Admin", "Editor", "Viewer", "Field Staff"])}${input("Authenticator code", "code", "", "text", true, 'pattern="[0-9]{6}" placeholder="246810"')}<p class="hint">Prototype MFA code · 246810</p>${submit("Enter workspace")}${btn("enrollment", "Set up authenticator", "plain")}</form><div class="buttons">${link("access", "Try staff sign-in", "textLink")}${link("access/recover", "Recover access", "textLink")}</div></main>`;
}
forms.login = (d) => {
  if (d.code !== "246810")
    return toast("Use the sample authenticator code 246810.");
  const full = route[0] === "access";
  const member = full
    ? route[2]
      ? db.team.find((m) => m.invitation === route[2])
      : currentDemoStaff()
    : null;
  if (
    full &&
    (!member ||
      member.state === "Suspended" ||
      (member.state === "Invited" && !route[2]))
  )
    return toast("This staff setup link is unavailable.");
  if (member && route[2]) {
    member.state = "Active";
    delete member.invitation;
  }
  role = member?.role || d.role;
  sessionStorage.removeItem("srca-staff-challenge");
  sessionStorage.setItem("srca-demo-role", role);
  const actor =
    member?.name ||
    db.team.find((m) => m.role === role && m.state === "Active")?.name ||
    "Sample " + role.toLowerCase();
  sessionStorage.setItem("srca-review-actor", actor);
  done(
    "Review session started.",
    role === "Field Staff"
      ? "field"
      : route[0] === "admin"
        ? routeId()
        : sessionStorage.getItem("srca-staff-destination") || "admin",
  );
};
actions.signout = () => {
  role = "";
  sessionStorage.removeItem("srca-demo-role");
  sessionStorage.removeItem("srca-review-actor");
  done("Review session closed.", route[0] === "admin" ? routeId() : "admin");
};
function stale(date, limit) {
  let days = 0;
  for (let d = new Date(date + "T12:00Z"); d < new Date(today + "T12:00Z");) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (![0, 6].includes(d.getUTCDay())) days++;
  }
  return days >= limit;
}
function queueRows(list) {
  return (
    list
      .map((e) =>
        row(
          link("admin/entry/" + e.id, h(e.kind)),
          h(
            e.project +
              " · " +
              e.officer +
              " · " +
              e.date +
              " · " +
              e.id.slice(0, 8),
          ),
          st(e.status) +
            (e.status === "Pending review" && stale(e.received || e.date, 3)
              ? "<small>Review overdue</small>"
              : ""),
        ),
      )
      .join("") || empty("No entries in this view.")
  );
}
function staffPanel(title, action, body) {
  return (
    '<section class="box staffPanel"><header class="staffPanelHead"><h2>' +
    h(title) +
    "</h2>" +
    action +
    "</header>" +
    body +
    "</section>"
  );
}
function adminHome() {
  const overdue = db.inquiries.filter(
    (q) => !q.replied && !q.archived && stale(q.date, 5),
  );
  return (
    heading("Staff workspace", "Office overview", "Tuesday, 1 December 2026") +
    `<div class="staffCounts">${[
      ["Field entries to review", pending().length, "admin/review"],
      [
        "Unanswered inquiries",
        db.inquiries.filter((q) => !q.replied && !q.archived).length,
        "admin/crm",
      ],
      ["University applications", db.applications.length, "admin/grants"],
    ]
      .map(([s, n, p]) =>
        link(
          p,
          `<span class="staffCountName">${s}</span><b class="staffCountNumber">${n}</b>`,
          "card",
        ),
      )
      .join("")}</div>` +
    box("Field review", queueRows(pending().slice(0, 4))) +
    box(
      "Follow-up due",
      overdue
        .map((q) =>
          row(
            link("admin/inquiry/" + q.id, h(q.name)),
            h(q.message),
            st("5 business days"),
          ),
        )
        .join("") || empty("No overdue inquiries."),
    )
  );
}
const receivedInOffice = (e) =>
  !["On device", "Upload paused"].includes(e.status);
function currentBusinessRecord(e) {
  return approved().find(
    (a) =>
      a.id !== e.id &&
      a.kind === "Monthly business metrics" &&
      a.project === e.project &&
      a.month === e.month,
  );
}
function reviews() {
  const subset = filters.queue || "All entries";
  return (
    heading(
      "Field operations",
      "Field review",
      "Resolve missing evidence and check each entry before it enters public reporting.",
    ) +
    staffPanel(
      "Office records",
      isAdmin() ? btn("fieldcsv", "Export approved CSV") : "",
      '<div class="staffFilters staffQueueFilter">' +
        select(
          "Review status",
          "queue",
          [
            "All entries",
            "Pending review",
            "Returned",
            "Approved",
            "Rejected",
            "Conflict",
            "Duplicate",
            "Archived",
          ],
          subset,
          'data-filter="queue"',
        ) +
        "</div>" +
        queueRows(
          db.entries.filter(
            (e) =>
              !["On device", "Upload paused"].includes(e.status) &&
              (subset === "Archived"
                ? e.archived
                : !e.archived &&
                  (subset === "All entries" || e.status === subset)),
          ),
        ),
    )
  );
}
function entryReview(e) {
  if (!e || ["On device", "Upload paused"].includes(e.status))
    return empty("Entry has not reached the office.");
  const viewPrivate = canEdit();
  const privateDetail =
    row("Recorded by", h(e.officer + " · " + e.date)) +
    row("Province", h(e.province)) +
    evidenceRows(e) +
    (e.incomingFigures
      ? row(
          "Submitted before reconciliation",
          h(
            "Revenue SBD " +
              e.incomingFigures.revenue +
              " · cost SBD " +
              e.incomingFigures.cost +
              " · " +
              e.incomingFigures.employees +
              " employees · " +
              e.incomingFigures.hours +
              " hours",
          ),
        )
      : "") +
    (e.base && eBy(e.base)
      ? row("Related monthly report", link("admin/entry/" + e.base, h(e.base)))
      : "") +
    (e.duplicateOf
      ? row(
          "Matched payment",
          link("admin/entry/" + e.duplicateOf, h(e.duplicateOf)),
        )
      : "") +
    (e.note ? row("Field note", h(e.note)) : "") +
    (e.paperImage
      ? row("Private paper backup", h(e.paperName)) +
        '<img class="evidence" alt="Paper backup document" src="' +
        h(e.paperImage) +
        '">'
      : "") +
    (e.receipt
      ? row(
          "Evidence",
          h(e.receipt) + " · " + h(e.purpose || "Private evidence"),
        )
      : "") +
    (e.image
      ? `<img class="evidence" src="${h(e.image)}" alt="Submitted sample evidence">`
      : "") +
    (e.consents || [])
      .map((c) =>
        row(
          "Consent recorded",
          h(
            c.subject +
              " · " +
              c.giver +
              " · " +
              c.date +
              (c.guardian ? " · Guardian: " + c.guardian : ""),
          ),
        ),
      )
      .join("");
  const pendingReview = canEdit() && e.status === "Pending review";
  let comparison = "";
  if (e.status === "Conflict" && canEdit()) {
    const current = currentBusinessRecord(e);
    const numbers = [
      ["Monthly revenue (SBD)", "revenue"],
      ["Operating costs (SBD)", "cost"],
      ["Employees", "employees"],
      ["Paid hours", "hours"],
    ];
    comparison = box(
      "Compare monthly versions",
      '<table class="staffComparison"><thead><tr><th scope="col">Metric</th><th scope="col">Currently approved</th><th scope="col">Incoming field entry</th></tr></thead><tbody>' +
        numbers
          .map(
            ([label, key]) =>
              '<tr><th scope="row">' +
              h(label) +
              "</th>" +
              [current, e]
                .map(
                  (v) =>
                    "<td>" +
                    h(
                      v?.[key] != null
                        ? Number(v[key]).toLocaleString("en")
                        : "—",
                    ) +
                    "</td>",
                )
                .join("") +
              "</tr>",
          )
          .join("") +
        '</tbody></table><p>Choose a version or save reconciled values. Both submissions stay in the review history.</p><div class="staffActions">' +
        btn("conflict", "Keep current", "secondary", "current") +
        btn("conflict", "Reconcile values", "primary", "merge") +
        "</div>",
    );
  }
  return (
    heading("Field review", e.kind, e.project + " · " + e.id.slice(0, 8)) +
    staffPanel(
      "Entry details",
      st(e.status),
      '<div class="staffFacts">' +
        (viewPrivate
          ? privateDetail
          : row("Summary", h(e.province + " · " + e.date))) +
        (e.reason ? row("Review note", h(e.reason)) : "") +
        (viewPrivate
          ? (e.revisions || [])
              .map((v) =>
                row(
                  "Earlier submission",
                  h(
                    [v.status, v.date, v.note, v.reason]
                      .filter(Boolean)
                      .join(" · "),
                  ),
                ),
              )
              .join("")
          : "") +
        "</div>" +
        (pendingReview && e.kind === "School payment"
          ? btn(
              "duplicate",
              "Check for duplicate",
              "plain staffEvidenceAction",
              e.id,
            )
          : "") +
        (pendingReview
          ? '<div class="staffActions staffDecision">' +
            btn("reviewAct", "Approve", "primary", "Approved") +
            btn("reviewAct", "Return for correction", "secondary", "Returned") +
            btn("reviewAct", "Reject", "plain", "Rejected") +
            "</div>"
          : ""),
    ) +
    comparison +
    (isAdmin() && e.status === "Approved"
      ? btn(
          "archiveField",
          e.archived ? "Restore to staff list" : "Archive from staff list",
          "plain",
          e.id,
        )
      : "")
  );
}
actions.duplicate = (id) => {
  if (!permit()) return;
  const e = eBy(id),
    matches = approved().filter((a) => a.kind === e.kind && a.id !== id);
  modal(
    "Compare payment receipts",
    matches.length
      ? `<form data-form="duplicate"><p>Two installments can belong to the same student. Link only a second record of the same payment.</p><label>Previously approved payment<select name="match">${matches.map((a) => `<option value="${h(a.id)}">${h(a.student + " · " + a.date + " · SBD " + a.amount)}</option>`).join("")}</select></label>${area("Reason for matching", "reason", "", true)}${submit("Link duplicate and retain both records")}</form>`
      : empty("No approved payment candidates."),
  );
};
forms.duplicate = (d) => {
  if (!permit()) return;
  const e = eBy(route[2]);
  if (e.status !== "Pending review" || !eBy(d.match)) return;
  e.status = "Duplicate";
  e.duplicateOf = d.match;
  e.reason = d.reason;
  log("Linked duplicate payment to " + d.match);
  done("Duplicate linked. Public count is unchanged.");
};
actions.reviewAct = (v) => {
  if (!permit()) return;
  modal(
    v === "Approved"
      ? "Approve entry"
      : v === "Rejected"
        ? "Reject entry"
        : "Return for correction",
    `<form data-form="reviewdecision"><input type="hidden" name="decision" value="${h(v)}">${area(v === "Approved" ? "Review note (optional)" : "Reason for officer", "reason", "", v !== "Approved")}${submit("Confirm decision")}</form>`,
  );
};
forms.reviewdecision = (d) => {
  if (!permit()) return;
  const e = eBy(route[2]);
  if (e.status !== "Pending review") return;
  const previous =
    e.kind === "Monthly business metrics" && d.decision === "Approved"
      ? currentBusinessRecord(e)
      : null;
  if (previous) {
    e.status = "Conflict";
    e.base = previous.id;
    log("Requested comparison for overlapping business reports · " + e.id);
    return done("An approved monthly report exists. Compare both submissions.");
  }
  e.status = d.decision;
  e.reviewedAt = new Date().toISOString();
  e.reviewerRole = role;
  e.reason = d.reason;
  log(e.kind + " · " + e.status);
  done("Review decision saved.");
};
actions.conflict = (v) => {
  if (!permit()) return;
  const e = eBy(route[2]);
  if (v === "current") {
    const base = currentBusinessRecord(e);
    if (!base)
      return toast(
        "No approved report is available. Reconcile the incoming values.",
      );
    e.status = "Superseded";
    e.base = base.id;
    e.reason = "Reviewer retained " + base.id + " for " + e.month + ".";
    log("Kept approved monthly report " + base.id + " over " + e.id);
    return done("Current figures retained.");
  }
  modal(
    "Reconcile monthly metrics",
    `<form data-form="merge">${["revenue", "cost", "employees", "hours"].map((n) => input(n, n, e[n], "number", true, 'min="0"')).join("")}${area("Reason for decision", "reason", "", true)}${submit("Approve reconciled values")}</form>`,
  );
};
forms.merge = (d) => {
  if (!permit()) return;
  const e = eBy(route[2]);
  if (e.status !== "Conflict") return;
  const base = currentBusinessRecord(e);
  if (base) {
    e.base = base.id;
    base.status = "Superseded";
  }
  e.incomingFigures = Object.fromEntries(
    ["revenue", "cost", "employees", "hours"].map((k) => [k, e[k]]),
  );
  Object.assign(e, d, { status: "Approved", reviewedAt: new Date().toISOString(), reviewerRole: role });
  log("Resolved competing business metrics");
  done("Public business profile updated.");
};
actions.archiveField = (id) => {
  if (!permit(true)) return;
  const e = eBy(id);
  e.archived = !e.archived;
  log("Updated field archive status");
  done("Staff archive updated. Approved reporting history is retained.");
};
actions.fieldcsv = () => {
  if (!permit(true)) return;
  csv(
    "approved-field-entries.csv",
    [
      "Record",
      "Date",
      "Type",
      "Project",
      "Pillar",
      "Province",
      "Locality",
      "Month",
      "People served",
      "Employees",
      "Paid hours",
      "Revenue SBD",
      "Operating cost SBD",
      "Payment SBD",
      "Station",
      "Recorded by",
    ],
    approved().map((e) => [
      e.id,
      e.date,
      e.kind,
      e.project,
      e.pillar,
      e.province,
      e.locality,
      e.month,
      e.kind === "People served" ? e.people : "",
      e.employees,
      e.hours,
      e.revenue,
      e.cost,
      e.kind === "School payment" ? e.amount : "",
      e.station,
      e.officer,
    ]),
  );
  log("Exported approved field CSV");
};
function partnershipOwners(existing) {
  return [
    ...new Set(
      [
        ...db.team
          .filter(
            (u) => u.state === "Active" && ["Admin", "Editor"].includes(u.role),
          )
          .map((u) => u.name),
        existing,
      ].filter(Boolean),
    ),
  ];
}
function filteredInquiries() {
  const all = db.inquiries.filter((q) => !q.archived);
  return all.filter((q) =>
    [
      ["qt", "type"],
      ["qs", "status"],
      ["qp", "pillar"],
      ["qo", "owner"],
    ].every(
      ([key, name]) =>
        !filters[key] ||
        filters[key] === "All" ||
        String(q[name]).split(", ").includes(filters[key]),
    ),
  );
}
function crm() {
  const list = filteredInquiries();
  return (
    heading(
      "Partnerships",
      "Contacts & inquiries",
      "Each inquiry belongs to one contact and keeps its own follow-up history.",
    ) +
    staffPanel(
      "Inquiries · " + list.length,
      isAdmin() ? btn("crmcsv", "Export CRM CSV") : "",
      `<div class="staffFilters">${[
        ["Type", "qt", types],
        ["Status", "qs", statusList],
        ["Pillar", "qp", pillars],
        [
          "Owner",
          "qo",
          [
            ...new Set([
              ...partnershipOwners(),
              ...db.inquiries.map((q) => q.owner),
            ]),
          ],
        ],
      ]
        .map(([n, k, a]) =>
          select(n, k, ["All", ...a], filters[k], `data-filter="${k}"`),
        )
        .join("")}</div>` +
        (list
          .map((q) =>
            row(
              link("admin/inquiry/" + q.id, h(q.name)),
              h(q.type + " · " + q.owner + " · " + q.date),
              st(q.status),
            ),
          )
          .join("") || empty("No matching inquiries.")),
    ) +
    staffPanel(
      "Contact directory",
      link("admin/contacts", "Manage contact records", "textLink"),

      Object.keys(db.contacts)
        .filter((email) => !db.contacts[email].archived)
        .map((email) =>
          row(
            h(db.contacts[email].name),
            h(email),
            btn("contactRecord", "View history", "plain", email),
          ),
        )
        .join(""),
    )
  );
}
actions.contactRecord = (v) => {
  const c = db.contacts[v];
  modal(
    c.name,
    row("Primary email", h(v)) +
      db.inquiries
        .filter((q) => q.email === v)
        .map((q) =>
          row(
            link("admin/inquiry/" + q.id, h(q.type)),
            h(q.message),
            st(q.status),
          ),
        )
        .join("") +
      (c.notes || []).map((n) => row("Contact note", h(n))).join("") +
      (c.others || []).map((n) => row("Additional contact", h(n))).join("") +
      (canEdit()
        ? `<form data-form="contactEdit"><input type="hidden" name="email" value="${h(v)}">${input("Contact note", "note")}${input("Additional contact", "other")}${submit("Save to contact")}</form>`
        : ""),
  );
};
forms.contactEdit = (d) => {
  if (!permit()) return;
  const c = db.contacts[d.email];
  if (d.note) c.notes.push(d.note);
  if (d.other) c.others.push(d.other);
  log("Updated contact details");
  done("Contact updated.");
};
function inquiryDetail(q) {
  if (!q) return empty("Inquiry unavailable.");
  const original = q.original || q;
  const editable = canEdit() && !q.archived;
  const mayReply = editable && q.contactConsent && !q.spam;
  return (
    heading("Partnerships", q.name, q.email) +
    (q.archived ? st("Archived") : "") +
    (q.spam
      ? '<p class="callout">Flagged for possible spam. Review the classification before replying.</p>'
      : "") +
    box(
      "Original inquiry",
      row("Message", h(q.message)) +
        (original.email && original.email !== q.email
          ? row("Submitted email", h(original.email))
          : "") +
        row(
          "Context",
          h(
            [original.type, q.org, q.country, original.pillar, q.support]
              .filter(Boolean)
              .join(" · "),
          ),
        ) +
        row(
          "Contact permissions",
          (q.contactConsent ? "Contact allowed" : "No consent") +
            (q.newsletter ? " · Newsletter opt-in" : ""),
        ) +
        [
          ["Giving range", q.giving],
          ["University and program", q.university],
          ["Phone", q.phone],
        ]
          .filter(([, v]) => v)
          .map(([n, v]) => row(n, h(v)))
          .join("") +
        row("Source", h(q.source || "Contact form")) +
        (db.contacts[q.email]
          ? btn("contactRecord", "Open contact history", "plain", q.email)
          : ""),
    ) +
    box(
      "Ownership and follow-up",
      editable
        ? `<form data-form="crmEdit"><div class="pair">${select("Owner", "owner", partnershipOwners(q.owner), q.owner)}${select("Status", "status", statusList, q.status)}</div>${area("Add internal note", "note")}${submit()}</form>` +
            q.notes.map((n) => row("Staff note", h(n))).join("")
        : row("Owner", h(q.owner)) + row("Status", st(q.status)),
    ) +
    box("AI triage", triageFields(q)) +
    box(
      "Reply",
      mayReply
        ? `<form data-form="reply">${area("Staff-reviewed message", "body", q.replyDraft || "", true)}<div class="staffActions staffFormActions">${db.ai ? btn("draftreply", "Generate draft") : ""}${submit("Approve & send to test inbox")}</div></form>${q.replied ? st("Sent") : ""}`
        : !q.contactConsent
          ? empty("No permission to contact this submitter.")
          : q.spam
            ? empty("Reply paused while this inquiry is flagged.")
            : row(
                "Reply history",
                q.replied ? "Reply sent to test inbox" : "No staff reply yet.",
              ),
    ) +
    (isAdmin()
      ? q.archived
        ? btn("restoreInquiry", "Restore inquiry", "plain", q.id)
        : btn("archiveQ", "Archive inquiry", "plain")
      : "")
  );
}
forms.crmEdit = (d) => {
  if (!permit()) return;
  const q = qBy(route[2]);
  q.owner = d.owner;
  q.status = d.status;
  if (d.note) q.notes.push(d.note);
  log("Updated inquiry ownership / status");
  done("Inquiry saved.");
};
forms.triage = (d, f, fd) => {
  if (!permit()) return;
  const q = qBy(route[2]);
  d.pillar = fd.getAll("pillar").join(", ");
  if (!d.pillar) return toast("Choose at least one pillar.");
  q.original ||= { type: q.type, pillar: q.pillar };
  const summary = (x) =>
    [
      x.type,
      x.pillar,
      x.value || "Needs review",
      x.owner,
      x.spam ? "Possible spam" : "Clear",
    ].join(" / ");
  const decision = {
    method: db.ai ? "Staff-reviewed suggestion" : "Manual triage",
    before: summary(q),
    after: summary(d),
  };
  (q.triageHistory ||= []).unshift(decision);
  log(decision.method + " · " + decision.before + " → " + decision.after);
  Object.assign(q, d, { spam: !!d.spam, triage: "Reviewed" });
  done("Triage decision recorded.");
};
actions.draftreply = () => {
  if (!permit()) return;
  const q = qBy(route[2]);
  const us =
    /^(us|usa|united states)(?:$|\s*·)/i.test(q.country || "") &&
    q.identity !== "Organization";
  const composer = document.querySelector('[data-form="reply"] [name="body"]');
  composer.value =
    "Thank you for your interest in " +
    q.pillar +
    ". Our partnerships team will follow up about your question." +
    (us && q.type === "Donor"
      ? " SRCA is based in the Solomon Islands. Our US team can discuss giving options and tax questions with you personally."
      : "");
  q.replyDraft = composer.value;
  save();
  composer.focus();
};
forms.reply = (d) => {
  if (!permit()) return;
  const q = qBy(route[2]);
  if (q.archived || q.spam || !q.contactConsent)
    return toast(
      "Check the inquiry status and contact permission before sending.",
    );
  if (q.lastReply === d.body.trim())
    return toast(
      "This reply has already been sent. Edit the message for a follow-up.",
    );
  q.lastReply = d.body.trim();
  q.replied = true;
  if (q.status === "New") q.status = "Contacted";
  q.replyDraft = d.body;
  db.mail.unshift({
    to: q.email,
    subject: "Reply to your SRCA inquiry",
    body: d.body,
  });
  log("Approved staff reply");
  done("Reply added to the test mailbox.");
};
actions.archiveQ = () => {
  if (!permit(true)) return;
  qBy(route[2]).archived = true;
  log("Archived inquiry");
  done("Inquiry archived.", "admin/crm");
};
actions.crmcsv = () => {
  if (!permit(true)) return;
  csv(
    "inquiries.csv",
    [
      "Name",
      "Email",
      "Type",
      "Status",
      "Owner",
      "Pillars",
      "Organization and role",
      "Country or state",
      "Source page",
      "Submitted",
    ],
    filteredInquiries().map((q) => [
      q.name,
      q.email,
      q.type,
      q.status,
      q.owner,
      q.pillar,
      q.org,
      q.country,
      q.source,
      q.date,
    ]),
  );
  log(
    "Exported CRM CSV · " + filteredInquiries().length + " matching inquiries",
  );
};
function cms() {
  return (
    heading(
      "Publishing",
      "Site content",
      "Edit page text and preview a revision before publishing.",
    ) +
    staffPanel(
      "Pages and stories",
      canEdit() ? btn("createContent", "Create content", "primary") : "",
      Object.entries(db.content)
        .map(([k, c]) =>
          row(
            link("admin/edit/" + k, h(c.title)),
            h(k + " · " + c.versions.length + " published version(s)"),
            st(c.archived ? "Archived" : c.draft ? "Draft" : "Published"),
          ),
        )
        .join(""),
    )
  );
}
function editPage(k) {
  const c = pg(k);
  if (!c) return empty("Unknown page.");
  const d = c.draft || c;
  if (!canEdit())
    return (
      heading("Site content", c.title) +
      box(
        "Page details",
        st(c.archived ? "Archived" : c.draft ? "Draft saved" : "Published") +
          row("Page copy", h(d.body)) +
          templateSummary(d) +
          renderAsset(d.asset),
      ) +
      box(
        "Version history",
        c.versions.map((v) => row(h(v.title), h(v.date))).join("") ||
          empty("No published versions."),
      )
    );
  return (
    heading("Site content", c.title) +
    staffPanel(
      "Page editor",
      publicContent(c)
        ? link(
            c.template && k !== "business" ? "profile/" + k : k,
            "Open published page",
            "textLink",
          )
        : "",
      `<form data-form="cms"><div class="callout">Headline results update from approved field records.</div>${input("Page title", "title", d.title, "text", true)}${area("Page copy", "body", d.body, true)}${templateFields(c, d)}${assetPicker(d)}${searchPreview(d)}<div class="staffActions staffFormActions"><button type="submit" class="${c.draft ? "secondary" : "primary"}">Save draft</button>${btn("previewEdit", "Preview draft", "plain")}${c.draft ? btn("publish", "Publish saved draft", "primary") : ""}</div></form>`,
    ) +
    (c.template && canEdit()
      ? btn(
          "archivePage",
          c.archived ? "Restore to directory" : "Archive from directory",
          "plain",
          k,
        )
      : "") +
    box(
      "Version history",
      c.versions
        .map((v, i) =>
          row(
            h(v.title),
            h(v.date),
            canEdit() ? btn("restoreV", "Restore as draft", "plain", i) : "",
          ),
        )
        .join("") || empty("No published versions."),
    )
  );
}
forms.cms = (d) => {
  if (!permit()) return;
  pg(route[2]).draft = d;
  log("Saved draft · " + route[2]);
  done("Draft saved.");
};
actions.previewEdit = () => {
  const d = Object.fromEntries(
    new FormData(document.querySelector("[data-form=cms]")),
  );
  modal(
    "Preview draft",
    heading("Unpublished", d.title, d.body) +
      templateSummary(d) +
      renderAsset(d.asset),
  );
};
actions.restoreV = (v) => {
  if (!permit()) return;
  const c = pg(route[2]);
  c.draft = { ...c.versions[Number(v)] };
  if (!db.storyConsent && c.draft.asset === "Approved handwashing station")
    c.draft.asset = "No image";
  log("Restored revision to draft");
  done("Version restored as draft.");
};
actions.publish = () => {
  if (!permit()) return;
  const c = pg(route[2]);
  if (!c.draft) return;
  const editor = document.querySelector('[data-form="cms"]');
  if (editor && editor.dataset.dirty === "yes")
    return toast("Save the current changes before publishing.");
  if (route[2] === "story" && !db.storyConsent)
    return toast("Consent withdrawn. Publishing is blocked.");
  if (c.draft.asset && !mediaChoices().includes(c.draft.asset))
    return toast("Selected media permission changed. Choose a cleared image.");
  if (
    c.template === "Field story" &&
    (!safePublicStory(eBy(c.draft.source)) || !eBy(c.draft.source).featured)
  )
    return toast("Choose a story with verified public permission.");
  Object.assign(c, c.draft);
  if (c.template === "Field story") c.project = eBy(c.source).project;
  delete c.draft;
  c.versions.unshift({
    title: c.title,
    body: c.body,
    asset: c.asset,
    source: c.source,
    start: c.start,
    province: c.province,
    pillar: c.pillar,
    goal: c.goal,
    searchTitle: c.searchTitle,
    searchDescription: c.searchDescription,
    date: today,
  });
  log("Published · " + route[2]);
  done("Changes published to the sample site.");
};
function consentView() {
  return (
    heading(
      "Safeguarding",
      "Consent & media",
      "Check the intended use before selecting any story or photo.",
    ) +
    box(
      "Public story and image",
      row(
        h(pg("story").title),
        "WASH station · sample consent given by adult subject · 20 November 2026",
        st(db.storyConsent ? "Approved" : "Withdrawn"),
      ) +
        (db.storyConsent && canEdit()
          ? btn("withdraw", "Withdraw consent", "danger")
          : "") +
        (db.storyConsent
          ? img("sink", "Sample station photo", "evidence")
          : "") +
        row(
          "Public media address",
          "Use this address to check a takedown.",
          link("asset/station", "Open public view", "textLink"),
        ),
    ) +
    box(
      "Media eligibility",
      db.entries
        .filter((e) => e.receipt || e.kind === "Story")
        .filter((e) => !["On device", "Upload paused"].includes(e.status))
        .map((e) =>
          row(
            h(e.receipt || e.note || e.kind),
            h(scopePermission(e)),
            btn("permissionDetails", "Permissions", "secondary", e.id) +
              link("admin/entry/" + e.id, "Inspect record", "textLink"),
          ),
        )
        .join(""),
    ) +
    box(
      "Private field evidence",
      db.entries
        .filter(
          (e) =>
            (e.paperName ||
              (e.receipt &&
                (e.receiptKind === "paper" ||
                  e.purpose !== "Public story/photo"))) &&
            receivedInOffice(e),
        )
        .map((e) =>
          row(
            h(e.paperName || e.receipt),
            "Internal evidence only",
            st("Private"),
          ),
        )
        .join("") || empty("No private attachments."),
    ) +
    box(
      "Submitted media and stories",
      db.entries
        .filter(
          (e) =>
            e.status === "Approved" &&
            e.receiptKind !== "paper" &&
            e.purpose === "Public story/photo" &&
            e.consents?.length,
        )
        .map((e) =>
          row(
            h(e.note || e.kind),
            h(e.consents.length + " consent record(s)"),
            e.withdrawn
              ? st("Withdrawn")
              : !safePublicStory(e)
                ? st(scopePermission(e))
                : canEdit()
                  ? btn(
                      "featureField",
                      e.featured ? "Withdraw" : "Publish to pillar",
                      "secondary",
                      e.id,
                    )
                  : "",
          ),
        )
        .join("") || empty("Approved field stories with consent appear here."),
    )
  );
}
actions.featureField = (id) => {
  if (!permit()) return;
  const e = eBy(id);
  if (!safePublicStory(e)) return toast("Public permission incomplete.");
  if (e.featured) {
    return modal(
      "Withdraw public permission?",
      "<p>" +
        h(e.note || e.receipt) +
        "</p><p>Remove this item from public pages, its media link and future donor drafts. Its private staff record stays available.</p>" +
        btn("confirmFeatureWithdrawal", "Confirm withdrawal", "danger", e.id),
    );
  } else e.featured = true;
  log("Changed field story publication");
  done("Public story status updated.");
};
actions.confirmFeatureWithdrawal = (id) => {
  if (!permit()) return;
  const e = eBy(id);
  if (!e?.featured) return;
  e.withdrawn = true;
  e.featured = false;
  db.report = null;
  log("Withdrew public permission · " + e.id);
  done("Public permission withdrawn.");
};
actions.withdraw = () =>
  modal(
    "Withdraw this permission?",
    `<p>The sample story and image will disappear from the public site and future donor drafts. The installation will still count.</p>${btn("confirmWithdraw", "Confirm withdrawal", "danger")}`,
  );
actions.confirmWithdraw = () => {
  if (!permit()) return;
  db.storyConsent = false;
  if (db.report) db.report = null;
  log("Withdrew public photo and story consent");
  done("Story and public photo withdrawn.");
};
function grants() {
  return (
    heading(
      "Partnerships",
      "University projects",
      "Manage opportunities, score applications and track funding at each milestone.",
    ) +
    staffPanel(
      "Project opportunities",
      canEdit() ? btn("addOpp", "Add opportunity", "primary") : "",
      db.opportunities
        .map((x, i) =>
          row(
            h(x),
            h(oppData(i).state),
            (oppData(i).state === "Draft"
              ? ""
              : link("opportunity/" + i, "Public view", "textLink")) +
              (canEdit() ? btn("manageOpp", "Manage", "plain", i) : ""),
          ),
        )
        .join(""),
    ) +
    box(
      "Applications and awards",
      db.applications
        .map((a) =>
          row(
            link("admin/award/" + a.id, h(a.team)),
            h(a.opportunity),
            st(a.status),
          ),
        )
        .join(""),
    )
  );
}
actions.addOpp = () => actions.manageOpp("");
forms.opp = saveOpportunity;
function award(a) {
  if (!a) return empty("Application unavailable.");
  let body = staffPanel(
    "Application",
    st(a.status),
    '<div class="staffFacts">' +
      row("Opportunity", h(a.opportunity)) +
      row("Proposed approach", h(a.idea)) +
      row("Team contact", h(a.email)) +
      "</div>",
  );
  if (a.status === "Submitted" && canEdit())
    body += box(
      "Score against rubric",
      `<form data-form="rubric"><fieldset class="staffScoreFields"><legend>Score each criterion from 1 to 5</legend><div class="staffScores">${["Local fit", "Feasibility", "Expected impact"].map((n, i) => input(n, "score" + i, a["score" + i] || 3, "number", true, 'min="1" max="5"')).join("")}</div></fieldset>${area("Reviewer rationale", "rationale", a.rationale, true)}<div class="pair">${select("Decision", "decision", ["Save scores", "Award milestone", "Decline"])}${input("Milestone amount (SBD)", "award", a.award || 1000, "number", true, 'min="1"')}</div>${submit("Record review")}</form>`,
    );
  if (a.rationale)
    body += box(
      "Review decision",
      row("Rubric score", h([a.score0, a.score1, a.score2].join(" / "))) +
        row("Rationale", h(a.rationale)),
    );
  if (a.status === "Awarded")
    body += box(
      "Milestone submission link",
      row("Funding approved", "SBD " + h(a.award)) +
        row(
          "Access",
          a.revoked
            ? "Revoked"
            : a.expires
              ? "Expires " + new Date(a.expires).toLocaleDateString()
              : "Sample submission link",
          canEdit() && !a.revoked && (!a.expires || Date.now() < a.expires)
            ? link(
                "milestone/" + a.token,
                "Open student view",
                "textLink",
              )
            : "",
        ) +
        (canEdit()
          ? btn(
              "token",
              a.revoked || (a.expires && Date.now() >= a.expires)
                ? "Issue replacement"
                : "Revoke link",
              "secondary",
              a.id,
            )
          : ""),
    );
  if (a.progress)
    body += box(
      "Milestone progress",
      row("Team report", h(a.progress)) +
        row(
          "Evidence",
          h(a.evidence || "Text report"),
          canEdit() ? btn("viewEvidence", "Open report", "plain", a.id) : "",
        ) +
        (a.status === "Report received" && canEdit()
          ? `<form data-form="release">${input("Payment reference", "reference", "", "text", true)}<div class="staffActions staffFormActions">${submit("Approve report & record external release")}${btn("returnProgress", "Request milestone revision", "secondary", a.id)}</div></form>`
          : a.reference
            ? row("Release recorded", h(a.reference) + " · SBD " + h(a.award))
            : ""),
    );
  if (a.status === "Released" && canEdit())
    body += btn("nextMilestone", "Set up next milestone", "primary", a.id);
  if (a.milestones?.length)
    body += box(
      "Previous milestones",
      a.milestones
        .map((m) =>
          row(
            h(m.title),
            h(m.reference + " · SBD " + m.award) +
              (m.report ? "<p>" + h(m.report) + "</p>" : "") +
              (m.evidence ? h(m.evidence) : ""),
            st("Released"),
          ),
        )
        .join(""),
    );
  return (
    heading(
      "University projects",
      a.team,
      a.milestoneTitle || "Initial milestone",
    ) + body
  );
}
actions.nextMilestone = (id) => {
  if (!permit()) return;
  modal(
    "Next milestone",
    `<form data-form="nextMilestone">${input("Milestone name", "title", "", "text", true)}${input("Approved amount (SBD)", "amount", "", "number", true, 'min="1"')}${submit("Issue submission link")}</form>`,
  );
};
forms.nextMilestone = (d) => {
  if (!permit()) return;
  const a = aBy(route[2]);
  if (a.status !== "Released") return;
  (a.milestones ||= []).push({
    title: a.milestoneTitle || "Initial milestone",
    award: a.award,
    reference: a.reference,
    report: a.progress,
    evidence: a.evidence,
  });
  Object.assign(a, {
    milestoneTitle: d.title,
    award: d.amount,
    reference: "",
    revisionNote: "",
    evidenceImage: "",
    sampleReport: false,
    progress: "",
    evidence: "",
    status: "Awarded",
  });
  issue(a);
  log("Issued next milestone");
  done("Next milestone link issued.");
};
actions.returnProgress = (id) => {
  if (!permit()) return;
  modal(
    "Request report revision",
    `<form data-form="returnProgress">${area("What should the team change?", "reason", "", true)}${submit("Return report to team")}</form>`,
  );
};
forms.returnProgress = (d) => {
  if (!permit()) return;
  const a = aBy(route[2]);
  a.status = "Awarded";
  a.revisionNote = d.reason;
  issue(a);
  log("Requested milestone report revision");
  done("Replacement link issued for revision.");
};
function issue(a) {
  a.token = uid();
  a.expires = Date.now() + 7 * 86400000;
  a.revoked = false;
  db.mail.unshift({
    to: a.email,
    subject: "Your milestone submission link",
    body: "Submit the agreed progress report within seven days.",
    path: "milestone/" + a.token,
  });
}
forms.rubric = (d) => {
  if (!permit()) return;
  const a = aBy(route[2]);
  Object.assign(a, d);
  if (d.decision === "Award milestone") {
    a.status = "Awarded";
    issue(a);
  }
  if (d.decision === "Decline") {
    a.status = "Declined";
    db.mail.unshift({
      to: a.email,
      subject: "University project decision",
      body: "Thank you for your proposal. The team will not proceed with this application in this round.",
    });
  }
  log("Recorded university review · " + a.team);
  done("Review recorded.");
};
actions.token = (id) => {
  if (!permit()) return;
  const a = aBy(id);
  if (a.revoked || (a.expires && Date.now() >= a.expires)) issue(a);
  else a.revoked = true;
  log("Updated milestone link");
  done("Link updated.");
};
forms.release = (d) => {
  if (!permit()) return;
  const a = aBy(route[2]);
  if (a.status !== "Report received") return;
  a.reference = d.reference;
  a.status = "Released";
  db.mail.unshift({
    to: a.email,
    subject: "Milestone release recorded",
    body:
      "Your report was approved. Staff recorded an external release of SBD " +
      a.award +
      ".",
  });
  a.revoked = true;
  log("Recorded external milestone release");
  done("Funding release recorded.");
};
function reports() {
  const r = db.report;
  const title = heading(
    "Communications",
    "Donor updates",
    "Draft a period update from approved entries. A staff member reviews every outgoing message.",
  );
  const range = canEdit()
    ? '<form data-form="genreport"><div class="pair">' +
      input("From", "from", r?.from || "2026-11-01", "date", true) +
      input("Through", "to", r?.to || today, "date", true) +
      "</div>" +
      submit(db.ai ? "Generate sample draft" : "Prepare manual draft") +
      "</form>"
    : row(
        "Selected period",
        r ? h(r.from + " – " + r.to) : "No draft has been prepared.",
      );
  if (!r) return title + box("Reporting period", range);
  const sources = row(
    "Source-linked figures",
    r.facts
      .map(
        (f) =>
          "<p>" +
          h(f.text) +
          " · " +
          f.ids
            .map((id) => link("admin/entry/" + id, h(id.slice(0, 8))))
            .join(", ") +
          "</p>",
      )
      .join("") || "No approved activity for this period.",
  );
  const stories = (r.stories || []).filter(
    (id) => eBy(id)?.featured && safePublicStory(eBy(id)),
  );
  const stationAvailable =
    db.storyConsent && r.from <= "2026-11-20" && r.to >= "2026-11-20";
  if (!canEdit() || r.sent)
    return (
      title +
      box("Reporting period", range) +
      box(
        r.sent ? "Sent update" : "Draft overview",
        row("Introduction", h(r.intro)) +
          sources +
          (r.sent && canEdit()
            ? link("admin/mail", "Open test mailbox", "textLink")
            : ""),
      )
    );
  return (
    title +
    box("Reporting period", range) +
    box(
      "Update draft",
      '<form data-form="sendreport">' +
        area("Introduction", "intro", r.intro, true) +
        sources +
        (stationAvailable
          ? check(
              "Include the approved station story",
              "story",
              false,
              r.includeStation,
            )
          : "") +
        stories
          .map((id) =>
            check(
              "Include story · " + eBy(id).note,
              "include-" + id,
              false,
              (r.selectedStories || []).includes(id),
            ),
          )
          .join("") +
        submit("Approve & send to test inbox") +
        "</form>",
    )
  );
}
function keepComposerEdits() {
  const report = document.querySelector('[data-form="sendreport"]');
  const reply = document.querySelector('[data-form="reply"]');
  function keep() {
    if (report && db.report) {
      const d = new FormData(report);
      db.report.intro = d.get("intro");
      db.report.includeStation = d.has("story");
      db.report.selectedStories = (db.report.stories || []).filter((id) =>
        d.has("include-" + id),
      );
    }
    if (reply) {
      const q = qBy(route[2]);
      if (q) q.replyDraft = reply.elements.body.value;
    }
  }
  // Persist once on focus exit. While typing, the in-memory copy survives other saves.
  for (const f of [report, reply].filter(Boolean)) {
    f.addEventListener("input", keep);
    f.addEventListener("change", () => {
      keep();
      save();
    });
    f.addEventListener("focusout", () => {
      keep();
      save();
    });
  }
}
forms.genreport = (d) => {
  if (!permit()) return;
  if (d.from > d.to) return toast("Choose a valid period.");
  const selected = approved().filter((e) => e.date >= d.from && e.date <= d.to);
  const fees = selected.filter((e) => e.kind === "School payment"),
    wash = selected.filter((e) => e.kind === "Installation");
  db.report = {
    ...d,
    intro: db.ai
      ? "Local teams documented the following verified activity during this period."
      : "Enter the staff introduction here.",
    stories: selected
      .filter((e) => e.featured && safePublicStory(e))
      .map((e) => e.id),
    facts: [
      ...(fees.length
        ? [
            {
              text:
                "School fees paid: SBD " +
                fees.reduce((n, e) => n + Number(e.amount), 0),
              ids: fees.map((e) => e.id),
            },
          ]
        : []),
      ...(wash.length
        ? [
            {
              text:
                "WASH installations: " +
                new Set(
                  wash.map((e) => (e.station || e.id).trim().toUpperCase()),
                ).size,
              ids: wash.map((e) => e.id),
            },
          ]
        : []),
    ],
  };
  for (const e of selected) {
    if (e.kind === "People served")
      db.report.facts.push({
        text: e.project + " · " + e.people + " people served",
        ids: [e.id],
      });
    if (e.kind === "Monthly business metrics")
      db.report.facts.push({
        text:
          e.project +
          " · " +
          e.month +
          " · " +
          e.employees +
          " employees, " +
          e.hours +
          " paid hours",
        ids: [e.id],
      });
  }
  done("Draft ready for review.");
};
forms.sendreport = (d) => {
  if (!permit()) return;
  const r = db.report;
  if (!r || r.sent) return;
  if (r.facts.some((f) => f.ids.some((id) => eBy(id)?.status !== "Approved")))
    return toast("Source approvals changed. Regenerate the draft.");
  db.mail.unshift({
    to: "Sample donor list",
    subject: "SRCA donor update",
    body: [
      d.intro,
      ...r.facts.map((f) => f.text),
      d.story && db.storyConsent ? pg("story").body : "",
      ...(r.stories || [])
        .filter(
          (id) =>
            d["include-" + id] && eBy(id)?.featured && safePublicStory(eBy(id)),
        )
        .map((id) => eBy(id).note),
    ].join("\n"),
  });
  r.intro = d.intro;
  r.sent = true;
  log("Approved donor update");
  done("Update added to the test inbox.", "admin/mail");
};
function health() {
  return (
    heading(
      "Operations",
      "System & training",
      "Review environment status and practice common staff tasks.",
    ) +
    box(
      "System health",
      row("Data storage", "Browser sample records", st("Available")) +
        row(
          "AI suggestions",
          "Deterministic sample responses",
          isAdmin()
            ? btn(
                "aiToggle",
                db.ai ? "Simulate outage" : "Restore sample service",
              )
            : st(db.ai ? "Available" : "Unavailable"),
        ) +
        row(
          "Last backup",
          h(db.backup || "No sample backup recorded"),
          isAdmin() ? btn("backup", "Simulate backup") : "",
        ) +
        row(
          "Estimated hosting cost",
          "Pilot planning allowance: US$60–115 per month. Prototype infrastructure spend: $0.",
        ),
    ) +
    box(
      "Staff quick-start",
      row(
        link("admin/content", "Publish a page"),
        "Save draft → preview → publish.",
      ) +
        row(
          link("admin/review", "Approve a field entry"),
          "Check evidence → approve or return with a reason.",
        ) +
        row(
          link("admin/crm", "Export the CRM"),
          "Choose a filter, then export the matching inquiries.",
        ),
    ) +
    opsPanel() +
    box(
      "Review controls",
      row("Current role", h(role), btn("signout", "Change role")) +
        (isAdmin()
          ? row(
              "Local sample data",
              "Only affects this browser’s review run.",
              btn("resetAsk", "Reset sample run", "plain"),
            )
          : ""),
    )
  );
}
actions.aiToggle = () => {
  if (!permit(true)) return;
  db.ai = !db.ai;
  done(db.ai ? "Sample AI available." : "AI outage simulated.");
};
actions.backup = () => {
  if (!permit(true)) return;
  db.backup = "Simulated · " + new Date().toLocaleString();
  log("Simulated backup");
  done("Sample health status updated.");
};
actions.resetAsk = () =>
  modal(
    "Reset sample records?",
    `<p>This clears this copy’s workflow changes. Your screen feedback is kept.</p>${btn("resetNow", "Reset this review run", "danger")}`,
  );
actions.resetNow = () => {
  if (!permit(true)) return;
  const comments = db.comments;
  db = seed();
  initReviewData();
  db.comments = comments;
  fieldDraft = {};
  done("Sample records reset.", "admin");
};
function restricted(name, reason) {
  return (
    heading("Staff permissions", name, reason) +
    link("admin", "Return to overview", "secondary")
  );
}
function adminView() {
  if (!role) return login();
  if (role === "Field Staff")
    return (
      '<main class="login">' +
      logo() +
      heading(
        "Staff access",
        "Your field workspace",
        "Field officers record visits in the field notebook.",
      ) +
      link("field", "Open field notebook", "primary") +
      btn("signout", "Switch role", "plain") +
      "</main>"
    );
  const p = route[1] || "";
  let body;
  switch (p) {
    case "review":
      body = reviews();
      break;
    case "entry":
      body = entryReview(eBy(route[2]));
      break;
    case "records":
      body = isAdmin()
        ? recordRegister()
        : restricted("Record management", "Administrator access required.");
      break;
    case "contacts":
      body = contactDirectory();
      break;
    case "crm":
      body = crm();
      break;
    case "inquiry":
      body = inquiryDetail(qBy(route[2]));
      break;
    case "content":
      body = cms();
      break;
    case "documents":
      body = adminRecords();
      break;
    case "staff":
      body = isAdmin()
        ? staffDirectory()
        : restricted("Staff access", "Administrator access required.");
      break;
    case "edit":
      body = editPage(route[2]);
      break;
    case "media":
      body = canEdit()
        ? consentView()
        : restricted(
            "Consent & media",
            "Private media is available to authorized reviewers.",
          );
      break;
    case "grants":
      body = grants();
      break;
    case "award":
      body = award(aBy(route[2]));
      break;
    case "reports":
      body = reports();
      break;
    case "health":
      body = health();
      break;
    case "mail":
      body =
        heading(
          "Communications",
          "Test mailbox",
          "Messages are captured on this device for workflow review.",
        ) +
        (canEdit()
          ? box(
              "Captured messages",
              db.mail
                .map((m, i) =>
                  row(
                    h(m.subject),
                    h(m.to) + "<p>" + h(m.body) + "</p>",
                    (m.path ? link(m.path, "Open link", "textLink") : "") +
                      (m.delivery ? st(m.delivery) : "") +
                      (m.delivery === "Delivery delayed"
                        ? btn("deliveryRetry", "Retry delivery", "secondary", i)
                        : ""),
                  ),
                )
                .join("") || empty("No messages yet. Send a sample inquiry."),
            )
          : empty("Staff permission required."));
      break;
    case "audit":
      body =
        heading("Operations", "Activity log") +
        box(
          "Recorded actions",
          db.audit
            .map((a) => row(h(a.action), h(a.actor + " · " + a.date)))
            .join("") || empty("No recorded actions yet."),
        );
      break;
    default:
      body = adminHome();
  }
  const sections = staffNav.filter(
    ([path]) =>
      (isAdmin() || !["admin/staff", "admin/records"].includes(path)) &&
      (canEdit() || !["admin/media", "admin/mail"].includes(path)),
  );
  const parent = {
    entry: "review",
    inquiry: "crm",
    edit: "content",
    award: "grants",
  }[p];
  const section = parent ? "admin/" + parent : routeId();
  const parentLabel = staffNav.find(([url]) => url === section)?.[1];
  const trail =
    parent && parentLabel
      ? link(section, "← " + h(parentLabel), "staffBack")
      : "";
  return `<header class="appHead staffHead"><div class="wrap">${link("admin", logo())}<span class="staffIdentity"><span>${h(role)}</span>${btn("signout", "Switch role", "plain")}</span></div></header><div class="adminlayout"><aside><small>Staff portal</small><label class="staffSection">Staff section<select id="staffSection">${sections.map(([url, name]) => `<option value="${h(url)}" ${url === section ? "selected" : ""}>${h(name)}</option>`).join("")}</select></label><nav aria-label="Staff sections">${sections.map(([url, name]) => `<a href="#${h(url)}" ${url === section ? 'class="active" aria-current="page"' : ""}>${h(name)}</a>`).join("")}</nav></aside><main class="adminmain">${trail}${body}</main></div>`;
}
function setupPage() {
  document
    .getElementById("staffSection")
    ?.addEventListener("change", (e) => go(e.target.value));
  keepComposerEdits();
  const cmsForm = document.querySelector('[data-form="cms"]');
  cmsForm?.addEventListener("input", () => {
    cmsForm.dataset.dirty = "yes";
    cmsForm.querySelector('button[type="submit"]').className = "primary";
    const publish = cmsForm.querySelector('[data-act="publish"]');
    if (publish) {
      publish.disabled = true;
      publish.className = "secondary";
      publish.textContent = "Save changes before publishing";
    }
  });
  setupCountry();
  translateFieldControls();
  document
    .querySelector("#paperUpload")
    ?.addEventListener("change", (e) => loadPicture(e.target.files[0], true));
  initReviewData();
  document
    .querySelector("#inquiryType")
    ?.addEventListener("change", inquiryCondition);
  inquiryCondition();
  document
    .querySelector("#identity")
    ?.addEventListener(
      "change",
      (e) =>
        (document.querySelector("#orgFields").innerHTML =
          e.target.value === "Organization"
            ? input("Organization and role", "org", "", "text", true)
            : ""),
    );
  document.querySelectorAll("[data-filter]").forEach((el) =>
    el.addEventListener("change", () => {
      filters[el.dataset.filter] = el.value;
      render();
    }),
  );
  document
    .querySelector("#upload")
    ?.addEventListener("change", (e) => loadPicture(e.target.files[0]));
  document.querySelector("#fieldKind")?.addEventListener("change", (e) => {
    const kind = e.target.value;
    const form = e.target.form;
    const idx =
      kind === "School payment"
        ? 0
        : kind === "Monthly business metrics"
          ? 2
          : kind === "People served"
            ? 3
            : 1;
    form.elements.project.value = programs[idx];
    form.elements.pillar.value = pillars[idx === 3 ? 1 : idx];
    document.querySelector("#kindFields").innerHTML = fieldExtras(kind);
  });
}
initReviewData();
render();
