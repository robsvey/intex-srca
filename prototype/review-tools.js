// Review-only controls make waiting, failure and recovery states reachable without a server.
function initReviewData() {
  const home = db.content.home;
  if (home?.title === "Opportunity begins close to home." && home.versions?.length === 1 &&
      home.body === "Across the Solomon Islands, local teams help families keep children in school, improve access to clean water and build livelihoods.") {
    [home.title, home.body] = pages.home;
    Object.assign(home.versions[0], {title:home.title, body:home.body});
  }
  if (home?.versions?.length === 1 && home.body === "Every gold dot is a place where our field staff recorded results this year. Tap one.") {
    home.body = pages.home[1];
    home.versions[0].body = home.body;
  }
  const [title, body] = pages.impact;
  db.content.impact ||= {title, body, versions: [{title, body, date: "2026-12-01"}]};
  initWalkthrough();
  seedFlowExamples();
  const legal = db.content.legal;
  if (legal?.versions?.length === 1 && legal.body === "SRCA is a Solomon Islands–registered NGO. The registration number and governing documents will appear here after client verification.") {
    legal.body = "Solomon Rise & Care Association is registered in the Solomon Islands under the Charitable Trust Act, CT 134 of 2026.";
    legal.versions[0].body = legal.body;
  }
  // Keep existing review sessions on the object-only demo photographs.
  for (const [id, legacy, current] of [["ST-fees-update","classroom","classroom-detail"],["ST-garden-update","carpentry","workshop"]]) {
    const record = db.entries.find(entry => entry.id === id);
    if (record?.image && (record.image === ASSETS[legacy] || record.image.split("&v=")[0] === "?asset=" + legacy + ".webp")) record.image = ASSETS[current];
  }
  db.documents ||= [
    {
      id: "governance",
      title: "Governance summary",
      type: "Governance",
      body: "The Honiara office records program activity. Authorized reviewers verify evidence before results are published. The board oversees program reporting and financial accountability.",
    },
    {
      id: "annual",
      title: "Annual program report",
      type: "Annual report",
      body: "The November 2026 program snapshot covers school fees, WASH installations, local employment and food support. The separate demo period illustrates how newly approved field entries would appear.",
    },
    {
      id: "funds",
      title: "Use of funds",
      type: "Financial summary",
      body: "School fees, water and shelter materials, and community business operating costs are recorded against their programs. The partnerships desk can answer requests for supporting information.",
    },
  ];
  db.team ||= [
    { name: "Mara", role: "Field Staff", state: "Active" },
    { name: "Joel", role: "Editor", state: "Active" },
    { name: "Ruth", role: "Admin", state: "Active" },
  ];
  if (!db.reviewStaffSetup) {
    const emails = {
      Mara: "mara@example.org",
      Joel: "joel@example.org",
      Ruth: "staff@example.org",
    };
    db.team.forEach((u) => {
      u.id ||= uid();
      if (!u.email && emails[u.name]) u.email = emails[u.name];
    });
    db.reviewStaffSetup = true;
  }
}
function adminRecords() {
  return (
    heading(
      "Publishing",
      "Documents & reports",
      "Manage public governance documents and their publication status.",
    ) +
    box(
      "Document library",
      db.documents
        .map((d) =>
          row(
            h(d.title),
            h(d.type),
            btn("editDoc", d.archived ? "Archived" : "Open", "secondary", d.id),
          ),
        )
        .join("") +
        (canEdit() ? btn("editDoc", "Add document", "primary") : ""),
    )
  );
}
actions.editDoc = (id) => {
  const d = db.documents.find((x) => x.id === id) || {};
  if (!canEdit() && id)
    return modal(
      d.title,
      st(d.archived ? "Archived" : "Published") +
        row("Category", h(d.type)) +
        "<p>" +
        h(d.body) +
        "</p>",
    );
  modal(
    d.title || "New document",
    `<form data-form="document"><input type="hidden" name="id" value="${h(d.id)}">${input("Title", "title", d.title, "text", true)}${select("Category", "type", ["Governance", "Annual report", "Financial summary"], d.type)}${area("Document summary", "body", d.body, true)}${check("Archive from public library", "archived", false, d.archived)}${canEdit() ? submit("Save document") : ""}</form>`,
  );
};
forms.document = (d) => {
  if (!permit()) return;
  const doc = db.documents.find((x) => x.id === d.id);
  if (doc) Object.assign(doc, d, { archived: !!d.archived });
  else db.documents.push({ ...d, id: uid() });
  log("Updated governance library");
  done("Public library updated.");
};
actions.readDoc = (id) => {
  const d = db.documents.find((x) => x.id === id && !x.archived);
  if (d)
    modal(
      d.title,
      `<small>${h(d.type)} · Sample document</small>${docReader(d)}`,
    );
};
function staffDirectory() {
  return (
    heading(
      "Administration",
      "Staff access",
      "Review invitation, role assignment and account recovery screens.",
    ) +
    box(
      "Staff members",
      db.team
        .map((u, i) =>
          row(
            h(u.name),
            h(u.role + " · " + u.state),
            btn("editStaff", "Manage", "plain", i),
          ),
        )
        .join("") + btn("editStaff", "Invite staff", "primary"),
    )
  );
}
actions.editStaff = (index) => {
  if (!permit(true)) return;
  const u = index !== "" ? db.team[Number(index)] : {};
  modal(
    u.name || "Invite staff",
    `<form data-form="staff"><input type="hidden" name="idx" value="${h(index)}">${input("Staff name", "name", u.name, "text", true)}${input("Email", "email", u.email || "", "email", !u.name)}${select("Role", "role", ["Field Staff", "Viewer", "Editor", "Admin"], u.role)}${u.name ? select("Access", "state", ["Invited", "Active", "Suspended"], u.state) : row("Access after invitation", "Invited")}${submit(u.name ? "Save access" : "Create invitation")}</form>${u.name ? btn("recover", "Send recovery instructions", "plain", index) : ""}`,
  );
};
forms.staff = (d) => {
  if (!permit(true)) return;
  const email = d.email?.trim().toLowerCase();
  if (
    email &&
    db.team.some(
      (u, i) => String(i) !== d.idx && u.email?.toLowerCase() === email,
    )
  )
    return toast("This email already has a staff record.");
  d.email = email;
  if (d.idx === "") {
    d.state = "Invited";
    d.id = uid();
    d.invitation = uid();
    db.team.push(d);
    db.mail.unshift({
      to: d.email,
      subject: "Staff invitation",
      body: "Sample invitation to set up an authenticator and accept a staff role.",
      path: "access/invite/" + d.invitation,
    });
  } else Object.assign(db.team[Number(d.idx)], d);
  log("Updated sample staff access for " + d.name);
  done("Staff access saved.");
};
actions.recover = (v) => {
  if (!permit(true)) return;
  const u = db.team[Number(v)];
  if (!u) return;
  if (!u.email)
    return toast(
      "Add a staff email and save access before requesting recovery.",
    );
  if (u.state === "Suspended")
    return toast(
      "Restore this staff member’s access before sending recovery instructions.",
    );
  u.invitation = uid();
  db.mail.unshift({
    to: u.email,
    subject: "Account recovery",
    path: "access/invite/" + u.invitation,
    body: "Sample recovery request. The designated admin verifies identity before resetting MFA.",
  });
  log("Requested sample account recovery");
  done("Recovery message added to the test inbox.");
};
actions.enrollment = () =>
  modal(
    "Enroll an authenticator",
    `<ol><li>Open the authenticator app on the enrolled device.</li><li>Enter the sample pairing key <b>SRCA DEMO</b>.</li><li>Use the preview code <b>246810</b> on the sign-in screen.</li></ol>${btn("close", "Return to sign-in", "primary")}`,
  );
actions.fieldSetup = () => {
  if (route[1] === "new") collectField();
  modal(
    fj("Device setup", "Setemap fon"),
    row("Officer", h(db.fieldUser)) +
      row("Language", h(db.lang)) +
      row("Offline availability", "Prototype file available locally") +
      row(
        "Sample session",
        db.fieldLocked ? "Sign-in expired" : "Enrolled on this browser",
      ) +
      `<div class="buttons">${btn("expireField", db.fieldLocked ? "Renew sample session" : "Try expired session", "secondary")}${btn("switchFieldSetup", "Change officer", "plain")}</div>`,
  );
};
actions.switchFieldSetup = () => actions.fielduser();
actions.expireField = () => {
  if (db.fieldLocked && !db.online)
    return toast(
      fj(
        "Reconnect to renew the session. Drafts stay on this device.",
        "Konek moa fo saen in. Draft i stap long fon.",
      ),
    );
  db.fieldLocked = !db.fieldLocked;
  done(
    db.fieldLocked
      ? "Current drafts are kept. Renew the session before sending."
      : "Sample session renewed.",
  );
};
function homeLower() {
  return '<div class="wrap donorHome">' + localTeamBand() + publicStories() + donorInvitation() + '</div>';
}
function pillarDetail(p, i) {
  const current = proofTotals()[p];
  const btnPath = p === "jobs" ? "businesses" : "map";
  const photo = publicPhoto(p, "detail");
  return (
    (photo ? `<div class="programIntro">${ph(p, "Our work")}${photo}</div>` : ph(p, "Our work")) +
    `<div class="pillarLayout"><section>${box(
      "Current projects",
      profiles()
        .filter(([, c]) => c.pillar === pillars[i])
        .map(([id, c]) =>
          row(
            h(c.title),
            h(c.province),
            link(
              id === "business" ? "business" : "profile/" + id,
              "Explore",
              "textLink",
            ),
          ),
        )
        .join(""),
    )}${box("Program goal", h(["Reduce cost barriers to school registration by verifying fee payments and recording the students supported.", "Help households access water, safe shelter and food through locally documented work.", "Support paid local employment and track progress toward sustainable operating costs."][i]))}</section><section class="resultCard"><small>Approved sample period</small><div class="big">${current}</div><h3>${metricNames[i]}</h3><p>As of ${h(proofAsOf(p))}</p>${proofStamp(p)}${link("accountability", "See reporting context", "textLink")}</section></div>` +
    (p === "water" ? '<section class="shelterPhotos"><h2>Home repairs</h2><p>Alongside its water projects, SRCA helps repair homes for widows and elderly families. These photographs come from its home repair collection.</p><div>' +
      [["repair-before","Before repair"],["repair-after","After repair"]].map(([key,label]) =>
        '<figure>' + brandImage(key) + '<figcaption>' + h(label) + '</figcaption></figure>').join("") +
      '</div></section>' + publicStories() : "") +
    profiles()
      .filter(([, c]) => c.pillar === pillars[i])
      .map(([, c]) => directoryRows("Field story", projectKey(c)))
      .join("") +
    publishedFieldStories(p) +
    `<div class="buttons">${link("partner", "Partner with this program", "primary")}${link("work", "All focus areas", "secondary")}</div>`
  );
}

function additionalContent(type) {
  return Object.entries(db.content)
    .filter(
      ([, page]) =>
        page.template === type && page.versions.length && !page.archived,
    )
    .map(([id, page]) =>
      link(
        id === "business" ? "business" : "profile/" + id,
        "<small>" +
          h(page.province || page.template) +
          "</small><h3>" +
          h(page.title) +
          "</h3><p>" +
          h(page.body) +
          '</p><span class="textLink">Read more</span>',
        "card",
      ),
    )
    .join("");
}
actions.createContent = () => {
  if (!permit()) return;
  modal(
    "Create content",
    `<form data-form="createContent">${select("Page template", "template", ["Business profile", "Project overview", "Field story", "Leadership", "Partner", "Contact person", "Governance note"])}${input("Title", "title", "", "text", true)}<div class="profileSetup">${select("Province", "province", provinces)}${input("Start date", "start", today, "date", true)}</div>${area("Description", "body", "", true)}${submit("Create draft")}</form>`,
  );
  const form = dialog.querySelector('[data-form="createContent"]');
  form.elements.template.addEventListener("change", () => {
    const profile = ["Project overview", "Business profile"].includes(
      form.elements.template.value,
    );
    const group = form.querySelector(".profileSetup");
    group.hidden = !profile;
    group
      .querySelectorAll("input,select")
      .forEach((el) => (el.disabled = !profile));
  });
};
forms.createContent = (d) => {
  if (!permit()) return;
  if (
    ["Project overview", "Business profile"].includes(d.template) &&
    Object.values(db.content).some(
      (c) =>
        ["Project overview", "Business profile"].includes(c.template) &&
        projectKey(c).toLowerCase() === d.title.trim().toLowerCase(),
    )
  )
    return toast("A profile already uses this field reporting name.");
  const id = "page-" + uid();
  db.content[id] = { ...d, project: d.title, draft: { ...d }, versions: [] };
  log("Created " + d.template + " draft");
  done("New draft created.", "admin/edit/" + id);
};
actions.archivePage = (id) => {
  if (!permit()) return;
  const c = pg(id);
  c.archived = !c.archived;
  log("Changed content archive status");
  done("Public directory updated.");
};
function profileDetail(id) {
  const c = pg(id);
  if (!c?.template || !c.versions.length || c.archived)
    return heading("Site content", "Page unavailable");
  return (
    ph(id, c.template) +
    box(
      "Profile details",
      row("Province", h(c.province)) +
        row("Start date", h(c.start)) +
        (c.template === "Business profile"
          ? row("Operating cost coverage", "Awaiting approved monthly figures.")
          : row("Progress", "Awaiting an approved field entry.")),
    ) +
    (canEdit() ? link("admin/edit/" + id, "Edit this page", "secondary") : "")
  );
}
