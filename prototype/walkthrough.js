let guideQuery = "";
let guideProduct = "";
function applyGuideFilters() {
  const words = guideQuery
    .trim()
    .toLocaleLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  let visible = 0;
  for (const group of root.querySelectorAll(".guideGroup")) {
    const product = group.querySelector("h2").textContent;
    let matches = 0;
    for (const card of group.querySelectorAll(".flowitem")) {
      const text = (product + " " + card.textContent).toLocaleLowerCase();
      card.hidden =
        !!(guideProduct && guideProduct !== product) ||
        !words.every((word) => text.includes(word));
      if (!card.hidden) matches++;
    }
    group.hidden = !matches;
    visible += matches;
  }
  root.querySelector("#guideResults").textContent =
    visible === 0
      ? "No matching workflows. Try a different search or select all parts."
      : visible + " workflow" + (visible === 1 ? "" : "s");
  for (const b of root.querySelectorAll("[data-act=guideFilter]")) {
    const selected = b.dataset.value === guideProduct;
    b.setAttribute("aria-pressed", String(selected));
    b.className = selected ? "solid" : "secondary";
  }
}
actions.guideFilter = (value) => {
  guideProduct = value;
  applyGuideFilters();
};
actions.clearGuide = () => {
  guideQuery = "";
  guideProduct = "";
  const q = root.querySelector("#guideSearch");
  q.value = "";
  applyGuideFilters();
  q.focus();
};
function setupGuide() {
  const q = root.querySelector("#guideSearch");
  if (!q) return;
  q.value = guideQuery;
  q.addEventListener("input", () => {
    guideQuery = q.value;
    applyGuideFilters();
  });
  applyGuideFilters();
}
function flowIndex() {
  const groups = [
    [
      "Public site",
      "Start with a donor, partner or student’s question.",
      [
        [
          "home",
          "Meet SRCA",
          "Compare the founders’ snapshot with approved sample activity.",
        ],
        [
          "about",
          "Find the people behind the work",
          "Inspect the history, board, registration and current partners.",
        ],
        [
          "work",
          "Explore the three pillars",
          "Open a project, read field stories and see its approved results.",
        ],
        ["impact", "Read the impact report", "Compare reporting periods and follow the evidence behind a result."],
        [
          "map",
          "Find work on the map",
          "Open a province, follow a project, then try the low-data fallback.",
        ],
        [
          "businesses",
          "Compare community businesses",
          "Open each profile, switch reporting months and convert SBD to USD.",
        ],
        [
          "accountability",
          "Review a funder packet",
          "Inspect spending, open documents and print the board brief.",
        ],
        [
          "partner",
          "Make a partnership inquiry",
          "Choose an audience, complete its form and check the acknowledgment in Staff.",
        ],
        [
          "board",
          "Apply for a university project",
          "Read the problem brief, apply and follow the application through staff review.",
        ],
        [
          "milestone/demo-milestone",
          "Submit a milestone report",
          "Use a sample attachment and inspect the revision or release in Staff.",
        ],
        [
          "contact",
          "Find a named contact",
          "Follow the contact form or request a privacy correction.",
        ],
        [
          "brand-kit",
          "Review the identity",
          "Inspect both lockups, one-color proofs and downloadable assets.",
        ],
      ],
    ],
    [
      "Field app",
      "Use one browser to follow an entry from the phone to staff review.",
      [
        [
          "field/device",
          "Prepare a phone",
          "Try installation, offline startup, language, storage and session renewal.",
        ],
        [
          "field/new",
          "Record a field visit",
          "Try each of the six entry types, GPS outcomes, cached village, notes and figures.",
        ],
        [
          "field/example",
          "Capture a photo and consent",
          "Start a sample story and review intended use, signature, guardian and paper backup.",
        ],
        [
          "field/history",
          "Correct a returned entry",
          "Open the returned maintenance visit and read the reviewer’s instructions.",
        ],
        [
          "field/transfer",
          "Interrupt and resume a photo",
          "Trace bytes, simulated reconnection, office acknowledgment and local cleanup.",
        ],
        [
          "field/batch",
          "Reconcile ten visits",
          "Queue ten fictional visits with photo evidence, interrupt the upload and reconcile the office queue.",
        ],
        [
          "field/sync",
          "Send queued work",
          "Switch offline, save an entry, reconnect and find the same record in Staff.",
        ],
      ],
    ],
    [
      "Staff portal",
      "Choose a review role and use the sample authenticator code 246810.",
      [
        [
          "access",
          "Sign in and recover access",
          "Walk through the credential, MFA, invitation and recovery screens with sample values.",
        ],
        [
          "admin/review",
          "Approve, return or reject",
          "Check a receipt, link a duplicate, export results or compare conflicting monthly reports.",
        ],
        [
          "admin/crm",
          "Work an inquiry",
          "Filter the inbox, assign an owner, add a follow-up, review AI triage, edit a reply and export.",
        ],
        [
          "admin/contacts",
          "Manage contacts",
          "Create a contact, change details, archive, restore and inspect linked inquiries.",
        ],
        [
          "admin/content",
          "Publish a page or profile",
          "Create a draft, edit metadata or media, preview, publish and restore a version.",
        ],
        [
          "admin/media",
          "Check and withdraw consent",
          "Compare usable and restricted evidence, then inspect the public result.",
        ],
        [
          "admin/documents",
          "Maintain the document library",
          "Add, revise or archive governance and annual reporting material.",
        ],
        [
          "admin/grants",
          "Manage university awards",
          "Publish or close a problem, score teams, review evidence, return a report and record a release.",
        ],
        [
          "admin/reports",
          "Prepare a donor update",
          "Select dates, inspect each figure’s source and review the message before sending.",
        ],
        [
          "admin/mail",
          "Review communications",
          "Inspect an acknowledgment, applicant decision or delivery retry.",
        ],
        [
          "admin/staff",
          "Manage staff access",
          "Invite a colleague, change roles, simulate recovery and suspend access.",
        ],
        [
          "admin/health",
          "Practice operations and handoff",
          "Simulate service loss, review the operating assumptions and practice a restore drill.",
        ],
        [
          "admin/records",
          "Manage records and lookup lists",
          "Open each collection and create, archive or restore field localities.",
        ],
        [
          "admin/audit",
          "Trace a change",
          "Find the staff action behind a decision or export.",
        ],
      ],
    ],
  ];
  return (
    heading(
      "Team review",
      "Try the workflows",
      "Choose a task below. Use Feedback on any page, field step or dialog to tell the team what you would change. Practice with fictional details.",
    ) +
    '<div class="guideTools"><label for="guideSearch">Find a workflow<input id="guideSearch" type="search" placeholder="Search tasks, such as a receipt or milestone"></label><div class="seg" role="group" aria-label="Filter by product">' +
    [["", "All parts"], ...groups.map(([name]) => [name, name])]
      .map(([value, label]) => btn("guideFilter", h(label), "secondary", value))
      .join("") +
    '</div><div class="guideSummary"><span id="guideResults" role="status"></span>' +
    btn("clearGuide", "Reset filters", "plain") +
    "</div></div>" +
    groups
      .map(
        ([name, note, items], i) =>
          '<div class="guideGroup" id="review-section-' +
          i +
          '" tabindex="-1">' +
          box(
            name,
            "<p>" +
              h(note) +
              '</p><div class="flowgrid">' +
              items
                .map(([path, title, desc]) =>
                  link(
                    path,
                    "<strong>" +
                      h(title) +
                      "</strong><span>" +
                      h(desc) +
                      '</span><b aria-hidden="true">' +
                      icon("arrow") +
                      "</b>",
                    "flowitem",
                  ),
                )
                .join("") +
              "</div>",
          ) +
          "</div>",
      )
      .join("")
  );
}
function seedFlowExamples() {
  db.localities ||= [
    { name: "Honiara", province: "Guadalcanal" },
    { name: "Auki", province: "Malaita" },
    { name: "Gizo", province: "Western" },
  ];
  if (db.reviewExamples) return;
  db.reviewExamples = true;
  db.applications.push({
    id: "UN-32",
    team: "Sample water design team",
    opportunity: db.opportunities[0],
    email: "design@example.org",
    idea: "Test a maintenance checklist with the local team.",
    award: 750,
    token: "demo-milestone",
    status: "Awarded",
    milestoneTitle: "First checklist review",
  });
  const pic = entry("WA-PHOTO", "Story", "Shelter repairs", "Approved", {
    province: "Malaita",
    image: ASSETS.shelter,
    receipt: "Shelter repair.webp",
    note: "A local crew finished a household shelter repair.",
    purpose: "Public story/photo",
    featured: true,
    receiptKind: "photo",
    consents: [
      {
        giver: "Sample adult participant",
        subject: "Sample adult participant",
        date: today,
        verified: true,
        purpose: "Public story/photo",
      },
    ],
  });
  db.entries.push(
    pic,
    entry("WA-PRIVATE", "Story", "Water and sanitation", "Pending review", {
      province: "Malaita",
      purpose: "Public story/photo",
      receipt: "Sample photo awaiting guardian",
      consents: [
        {
          subject: "Sample child",
          giver: "Sample child",
          minor: true,
          date: today,
        },
      ],
    }),
  );
  db.mail.push({
    to: "partnerships@example.org",
    subject: "Sample notification awaiting delivery",
    body: "A new partnership inquiry is waiting for a staff owner.",
    delivery: "Delivery delayed",
  });
}
function devicePage() {
  const L = fj;
  return (
    heading(
      L("Field notebook", "Buk blong wok"),
      L("Prepare this device", "Setemap disfala fon"),
      L("Sample device setup for field review.", "Sampl setap fo fil wok."),
    ) +
    box(
      L("Install and open offline", "Instolem an openem taem no gat net"),
      "<ol><li>" +
        L("Open the field app while connected.", "Openem ap taem iu gat net.") +
        "</li><li>" +
        L(
          "Choose Add to Home Screen in the browser menu.",
          "Chusim Add to Home Screen long menu.",
        ) +
        "</li><li>" +
        L(
          "Open the shortcut and check that the notebook is ready offline.",
          "Openem ap an lukim sapos buk i redi taem no gat net.",
        ) +
        "</li></ol>" +
        row(
          L("Offline setup", "Setap fo taem no gat net"),
          h(
            db.deviceReady
              ? L("Ready on this sample phone", "Redi long sampl fon")
              : L("Awaiting first setup", "Wetit fo setap"),
          ),
          db.deviceReady
            ? ""
            : btn("deviceReady", L("Try installation", "Traem instolem")),
        ) +
        (db.deviceReady
          ? btn(
              "offlineLaunch",
              L("Preview offline launch", "Traem openem taem no gat net"),
            )
          : ""),
    ) +
    box(
      L("Access and storage", "Ofisa an spes long fon"),
      row(
        L("Officer", "Ofisa"),
        h(db.fieldUser),
        btn("fielduser", L("Change officer", "Chusim ofisa"), "plain"),
      ) +
        row(
          L("Session", "Saen in"),
          db.fieldLocked
            ? L("Renew before sync", "Saen in moa fastaem")
            : L("Cached session ready", "Saen in i redi"),
          btn(
            "expireField",
            db.fieldLocked
              ? L("Renew sample session", "Saen in moa")
              : L("Try expired session", "Traem taem i finis"),
            "plain",
          ),
        ) +
        row(
          L("Device space", "Spes long fon"),
          db.deviceFull
            ? L("Storage full", "Spes i fulap")
            : L("Space available", "Spes i stap"),
          btn(
            "storageScenario",
            db.deviceFull
              ? L("Recover space", "Mekem spes")
              : L("Try low storage", "Traem taem spes i fulap"),
            "plain",
          ),
        ) +
        row(
          L("Interface language", "Langus"),
          h(db.lang),
          btn(
            "language",
            L("Switch to Pijin", "Chenj go long English"),
            "plain",
          ),
        ),
    ) +
    link("field", L("Open notebook", "Openem buk blong wok"), "primary")
  );
}
actions.deviceReady = () => {
  if (!db.online)
    return toast(
      fj(
        "Connect once to prepare this device for offline use.",
        "Konek wanfala taem fastaem fo redim fon.",
      ),
    );
  modal(
    fj("Add to Home Screen", "Adem long Home Screen"),
    '<img src="' +
      ASSETS.mark +
      '" alt="" width="52" height="52"><h3>SRCA · ' +
      fj("Field notebook", "Buk blong wok") +
      "</h3><p>" +
      fj(
        "This previews the installation prompt. After setup, the notebook can be opened from the phone’s home screen.",
        "Diswan soem sampl instol. Bihain iu savve openem buk long Home Screen.",
      ) +
      "</p>" +
      btn(
        "installFieldShortcut",
        fj("Add sample shortcut", "Adem sampl shortcut"),
        "primary",
      ) +
      btn("close", fj("Cancel", "Kanselim"), "plain"),
  );
};
actions.installFieldShortcut = () => {
  if (!db.online) return;
  db.deviceReady = true;
  done(fj("Device setup preview complete.", "Sampl setap i finis."));
};
actions.offlineLaunch = () => {
  db.online = false;
  done(
    fj(
      "Offline preview opened. Drafts are available.",
      "Iu savve wok taem no gat net.",
    ),
    "field",
  );
};
actions.expireField = () => {
  if (db.fieldLocked && !db.online)
    return toast(
      fj(
        "Reconnect to renew the session. Drafts stay on this device.",
        "Konek moa fo saen in. Draft i stap long fon.",
      ),
    );
  if (db.fieldLocked)
    return modal(
      fj("Renew field access", "Saen in moa"),
      '<form data-form="renewField">' +
        row(fj("Officer", "Ofisa"), h(db.fieldUser)) +
        "<p>" +
        fj(
          "Enter the six-digit authenticator code. For this preview, use 246810.",
          "Raetem sikis namba blong saen in. Fo demo, iusim 246810.",
        ) +
        "</p>" +
        input(
          fj("Authenticator code", "Namba blong saen in"),
          "code",
          "",
          "text",
          true,
          'inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}"',
        ) +
        '<div role="status" id="renewError"></div>' +
        submit(fj("Renew access", "Saen in moa")) +
        "</form>",
    );
  db.fieldLocked = true;
  done(
    fj(
      "Current drafts are kept. Renew the session before sending.",
      "Draft i stap long fon. Saen in moa fo sendem.",
    ),
  );
};
forms.renewField = (d) => {
  if (!db.online || d.code !== "246810") {
    document.querySelector("#renewError").textContent = fj(
      "Reconnect and enter the sample code 246810.",
      "Konek moa an raetem sampl namba 246810.",
    );
    return;
  }
  db.fieldLocked = false;
  if (queues().length) return syncEntries();
  done(fj("Sample session renewed.", "Saen in i redi moa."));
};
actions.storageScenario = () => {
  db.deviceFull = !db.deviceFull;
  done(
    db.deviceFull
      ? fj("Low-storage preview enabled.", "Spes i fulap long demo.")
      : fj(
          "Space recovered. Drafts retained.",
          "Spes i stap nao. Draft i stap.",
        ),
  );
};
actions.fieldSetup = () => {
  if (route[1] === "new") collectField();
  go("field/device");
};
function photoExample() {
  return (
    heading(
      fj("Field notebook", "Buk blong wok"),
      fj("Photograph and story", "Foto an stori"),
    ) +
    box(
      fj("Sample station visit", "Sampl visit long stesen"),
      img("sink", "Completed station", "evidence") +
        "<p>" +
        fj(
          "Try selecting a public use, recording the people shown and reviewing consent.",
          "Chusim hao fo iusim, raetem nem an pamis.",
        ) +
        "</p>" +
        btn(
          "startPhoto",
          fj("Start sample photo entry", "Statem ripote wetem foto"),
          "primary",
        ),
    )
  );
}
actions.startPhoto = () => {
  if (db.forms[db.fieldUser])
    return modal(
      fj("Resume your draft", "Gohed wetem draft"),
      "<p>" +
        fj(
          "Finish your current entry before starting the photo example.",
          "Finisim draft blong iu fastaem.",
        ) +
        "</p>" +
        btn("newentry", fj("Open draft", "Openem draft")),
    );
  fieldDraft = {
    kind: "Story",
    project: programs[1],
    pillar: pillars[1],
    province: "Malaita",
    locality: "Auki",
    date: today,
    note: "The local team checked the station after installation.",
    purpose: "Public story/photo",
    receiptKind: "photo",
    image: ASSETS.sink,
    receipt: "Sample station.webp",
    bytes: 48000,
    consents: [],
  };
  step = 2;
  storeFieldDraft();
  go("field/new");
};
actions.locationChoices = () => {
  collectField();
  modal(
    fj("Location reading", "Ridim GPS"),
    ["Accurate fix", "Low accuracy", "Permission denied", "No GPS signal"]
      .map((x, i) =>
        row(
          fj(
            x,
            [
              "GPS i stret",
              "GPS i no stret tumas",
              "No gat pamis",
              "No gat signal",
            ][i],
          ),
          fj(
            [
              "±18 m · office evidence only",
              "±620 m · confirm village",
              "Select the cached locality",
              "Use the village list offline",
            ][i],
            [
              "±18 m · ofis nomoa",
              "±620 m · chusim ples",
              "Chusim ples",
              "Iusim nem blong ples",
            ][i],
          ),
          btn("locationResult", fj("Try", "Traem"), "secondary", i),
        ),
      )
      .join(""),
  );
};
actions.locationResult = (v) => {
  const i = Number(v);
  fieldDraft.gps = [
    "Sample GPS −9.43, 159.96 · ±18 m",
    "Low accuracy · ±620 m · confirm locality",
    "Location permission denied · cached locality",
    "GPS signal unavailable · cached locality",
  ][i];
  fieldDraft.fallback = i > 0;
  storeFieldDraft();
  render();
};
function transferPage() {
  const L = fj;
  const states = [
    L("Queued on device", "Sev long fon"),
    L("Sending evidence", "Sendem pruf"),
    L("Transfer interrupted", "Upload i stop"),
    L("Resumed from saved position", "Gohed long ples wea i stop"),
    L("Office receipt confirmed", "Ofis kasem finis"),
  ];
  const n = db.transferStep || 0,
    bytes = [0, 24, 24, 48, 64][n];
  return (
    heading(
      L("Field notebook", "Buk blong wok"),
      L("Photo transfer", "Sendem foto"),
      L(
        "Practice an interrupted transfer using a separate sample receipt.",
        "Traem sendem sampl risit.",
      ),
    ) +
    box(
      L("Visit record and attachments", "Ripote an pruf"),
      st(states[n]) +
        row(
          L("Visit details", "Ditels blong visit"),
          n
            ? L("Received · 1 KB", "Ofis kasem · 1 KB")
            : L("Queued · 1 KB", "Wet · 1 KB"),
        ) +
        row(
          L("Station photo", "Foto blong stesen"),
          h(Math.min(bytes, 48)) + " / 48 KB",
        ) +
        row(
          L("Paper backup", "Pepa bakap"),
          h(Math.max(0, bytes - 48)) + " / 16 KB",
        ) +
        '<progress aria-label="' +
        L("Photo transfer progress", "Hao mas foto i send finis") +
        '" max="64" value="' +
        bytes +
        '"></progress>' +
        row(
          L("Local copies", "Kopi long fon"),
          n === 4
            ? L(
                "Office acknowledged both files. Queue cleared, 64 KB released.",
                "Ofis kasem tufala fael. Spes i fri nao.",
              )
            : L(
                "Kept until the office confirms receipt.",
                "Kipim kasem taem ofis sei i kasem.",
              ),
        ) +
        btn(
          "nextTransfer",
          [
            L("Start sample transfer", "Statem upload"),
            L("Interrupt connection", "Stopem koneksen"),
            L("Reconnect and resume", "Konek moa"),
            L("Confirm office receipt", "Ofis kasem"),
            L("Try again", "Traem moa"),
          ][n],
          "primary",
        ),
    ) +
    link(
      "field/sync",
      L("Open your sync queue", "Lukim olketa ripote wea i wet"),
      "secondary",
    )
  );
}
actions.nextTransfer = () => {
  db.transferStep = ((db.transferStep || 0) + 1) % 5;
  done(fj("Transfer status updated.", "Upload i jenis."));
};
function accessPage() {
  const stage = route[1] || "signin",
    token = route[2],
    member = token ? db.team.find((m) => m.invitation === token) : null;
  if (
    token &&
    ["invite", "verify"].includes(stage) &&
    (!member || member.state === "Suspended")
  )
    return (
      heading(
        "Staff access",
        "Setup link unavailable",
        "Ask a staff administrator for a new invitation or recovery link.",
      ) + link("access", "Return to sign-in", "secondary")
    );
  if (stage === "recover")
    return (
      heading("Staff access", "Recover your account") +
      box(
        "Request recovery",
        '<p>The designated administrator verifies staff identity before replacing an authenticator.</p><form data-form="accessRecovery">' +
          input("Staff email", "email", "staff@example.org", "email", true) +
          submit("Request recovery instructions") +
          "</form>",
      )
    );
  if (stage === "sent")
    return (
      heading(
        "Staff access",
        "Check your recovery instructions",
        "For an active staff account, recovery instructions are available in the test mailbox.",
      ) + link("access", "Return to sign-in", "secondary")
    );
  if (stage === "invite")
    return (
      heading("Staff access", "Set up your authenticator") +
      box(
        "Pair your device",
        (member
          ? row("Staff account", h(member.name + " · " + member.role))
          : "") +
          row("Manual setup key", "SRCA DEMO · illustrative pairing key") +
          "<p>Enter the key in the authenticator on your phone, then verify one code. The phone can generate codes offline.</p>" +
          link(
            "access/verify" + (token ? "/" + token : ""),
            "Verify authenticator",
            "primary",
          ),
      )
    );
  if (stage === "verify")
    return (
      heading("Staff access", "Verify your sign-in") +
      box(
        "Authenticator",
        '<form data-form="login">' +
          row(
            "Staff account",
            h((member || currentDemoStaff())?.name || "Sample staff account"),
          ) +
          input(
            "Six-digit code",
            "code",
            "",
            "text",
            true,
            'inputmode="numeric" pattern="[0-9]{6}" placeholder="246810"',
          ) +
          "<p>Sample code · 246810</p>" +
          submit("Enter workspace") +
          "</form>" +
          link("access/recover", "I can’t use my authenticator", "textLink"),
      )
    );
  return (
    heading(
      "Staff access",
      "Sign in to SRCA",
      "Use the supplied example credentials to review this screen.",
    ) +
    box(
      "Staff account",
      '<form data-form="sampleCredentials">' +
        input("Staff email", "email", "staff@example.org", "email", true) +
        input("Sample password", "password", "review-only", "password", true) +
        submit("Continue to authenticator") +
        '</form><div class="buttons">' +
        link("access/recover", "Recover access", "textLink") +
        link("access/invite", "Open staff invitation", "textLink") +
        "</div>",
    )
  );
}
function currentDemoStaff() {
  const id = sessionStorage.getItem("srca-staff-challenge");
  return db.team.find((m) =>
    id ? m.id === id : m.email === "staff@example.org",
  );
}
forms.sampleCredentials = (d) => {
  const member = db.team.find(
    (m) => m.email?.toLowerCase() === d.email.trim().toLowerCase(),
  );
  if (!member || d.password !== "review-only")
    return toast("Use the sample password and a staff email from this review.");
  if (member.state === "Suspended")
    return toast("Access is suspended. Contact the staff administrator.");
  if (member.state === "Invited")
    return toast(
      "Open your invitation in the test mailbox to finish setting up your account.",
    );
  sessionStorage.setItem("srca-staff-challenge", member.id);
  go("access/verify");
};
forms.accessRecovery = (d) => {
  const member = db.team.find(
    (m) =>
      m.email?.toLowerCase() === d.email.trim().toLowerCase() &&
      m.state !== "Suspended",
  );
  if (member) {
    member.invitation = uid();
    db.mail.unshift({
      to: member.email,
      subject: "Sample recovery instructions",
      body: "Verify staff identity and pair the replacement authenticator.",
      path: "access/invite/" + member.invitation,
    });
  }
  done("Sample recovery requested.", "access/sent");
};
function batchPage() {
  const entries = mine().filter((e) => e.batchPreview),
    received = entries.filter(
      (e) => !["On device", "Upload paused"].includes(e.status),
    );
  return (
    heading(
      fj("Field notebook", "Buk blong wok"),
      fj("Ten-visit practice run", "Traem tenfala visit"),
      fj(
        "Follow ten fictional visits with photo receipts from one phone to the office.",
        "Lukim tenfala sampl ripote wetem foto go long ofis.",
      ),
    ) +
    box(
      fj("Practice batch", "Sampl ripote"),
      row(
        fj("Queued on this phone", "Wet long fon"),
        String(entries.length - received.length),
      ) +
        row(fj("Received by office", "Ofis kasem"), received.length + " / 10") +
        (!entries.length
          ? btn(
              "startBatch",
              fj(
                "Queue ten sample visits offline",
                "Sevem tenfala sampl ripote",
              ),
              "primary",
            )
          : link(
              "field/sync",
              fj("Inspect the sync queue", "Lukim olketa ripote wea i wet"),
              "primary",
            )),
    ) +
    (entries.length
      ? box(
          fj("Visit receipts", "Ol risit"),
          entries
            .map((e, i) =>
              row(
                link(
                  "field/entry/" + e.id,
                  h(fj("Visit ", "Visit ") + (i + 1)),
                ),
                h(e.id.slice(0, 8)) + " · " + h(fieldText(e.project)),
                fieldBadge(e.status),
              ),
            )
            .join(""),
        )
      : "") +
    (received.length
      ? link(
          "admin/review",
          fj("Open office review", "Openem ofis reviu"),
          "secondary",
        )
      : "")
  );
}
actions.startBatch = () => {
  if (mine().some((e) => e.batchPreview)) return;
  db.online = false;
  const records = Array.from({ length: 10 }, (_, i) =>
    entry(uid(), "Visit", "Water and sanitation", "On device", {
      batchPreview: true,
      officer: db.fieldUser,
      province: "Malaita",
      date: today,
      queuedBytes: 18000 + i * 200,
      bytes: 18000 + i * 200,
      receipt: "Visit " + (i + 1) + " · sample paper evidence",
      image: ASSETS.receipt,
      receiptKind: "paper",
      purpose: "Private evidence",
      consents: [
        {
          subject: "Practice evidence",
          giver: "Sample officer",
          date: today,
          purpose: "Private evidence",
          verified: true,
        },
      ],
      note: "Sample visit " + (i + 1) + " for batch reconciliation.",
    }),
  );
  db.entries.unshift(...records);
  done(
    fj(
      "Ten sample visits saved on this device.",
      "Tenfala ripote i sev long fon.",
    ),
  );
};
function queueTransfer(e) {
  const total = e.queuedBytes || e.bytes || 600,
    sent = e.transferred || 0;
  return row(
    link("field/entry/" + e.id, h(labelKind(e.kind))),
    h(fieldText(e.project)) +
      " · " +
      h(e.id.slice(0, 8)) +
      "<small>" +
      h(e.receipt || fj("Visit details", "Ditels blong visit")) +
      " · " +
      Math.round(sent / 1024) +
      " / " +
      Math.ceil(total / 1024) +
      " KB</small>",
    fieldBadge(e.status),
  );
}
