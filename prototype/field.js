const fj = (en, pi) => (db.lang === "Pijin" ? pi : en);
const fieldTypes = [
  "School payment",
  "Installation",
  "Visit",
  "People served",
  "Monthly business metrics",
  "Story",
];
const kindPi = [
  "Peim skul fi",
  "Wok wea finis",
  "Visit",
  "Pipol wea kasem help",
  "Ripote blong bisnis",
  "Stori",
];
const labelKind = (k) =>
  db.lang === "Pijin" ? kindPi[fieldTypes.indexOf(k)] || k : k;
const fieldWords = {
  "School fees": "Skul fi",
  "Water and sanitation": "Wata an klin ples",
  "Food support": "Help long kaikai",
  "Community gardens": "Gaden blong komuniti",
  "Shelter repairs": "Stretem haos",
  Education: "Skul",
  "Basic Human Needs": "Wata, haos an kaikai",
  "Job Creation": "Wok fo pipol",
  "Private evidence": "Pruf fo ofis nomoa",
  "Public story/photo": "Stori o foto fo pablik",
  "Paper consent form": "Pepa blong pamis",
  "Province only": "Provins nomoa",
  "Other locality": "Nara ples",
  "Low accuracy · ±620 m · confirm locality":
    "GPS i no stret tumas · ±620 m · chusim ples",
  "Location permission denied · cached locality":
    "No gat pamis fo GPS · iusim ples long fon",
  "GPS signal unavailable · cached locality":
    "No gat GPS signal · iusim ples long fon",
  "Sample GPS −9.43, 159.96 · ±18 m": "Sampl GPS −9.43, 159.96 · ±18 m",
  "Sample GPS fix · −9.43, 159.96 · ±18 m": "Sampl GPS −9.43, 159.96 · ±18 m",
};
const fieldText = (value) => fj(value, fieldWords[value] || value);
function fieldVillageOptions(v) {
  const cached = db.localities
    .filter((x) => !x.archived && x.province === v.province)
    .map((x) => x.name);
  return [
    ...new Set(
      ["Province only", ...cached, "Other locality", v.locality].filter(
        Boolean,
      ),
    ),
  ];
}
let fieldSaveTimer,
  readingImage = false;
function storeFieldDraft() {
  clearTimeout(fieldSaveTimer);
  if (fieldDraft.kind)
    db.forms[db.fieldUser] = {
      ...structuredClone(fieldDraft),
      draftStep: step,
    };
  return save();
}
const mine = () => db.entries.filter((e) => e.officer === db.fieldUser);
const queues = () =>
  mine().filter((e) => ["On device", "Upload paused"].includes(e.status));
function collectField() {
  const f = document.querySelector('form[data-form="fieldstep"]');
  if (f) {
    const d = Object.fromEntries(new FormData(f));
    delete d.photo;
    delete d.paper;
    if (d.kind && fieldDraft.kind !== d.kind) {
      for (const name of [
        "amount",
        "student",
        "station",
        "people",
        "month",
        "revenue",
        "cost",
        "employees",
        "hours",
      ]) {
        if (!(name in d)) delete fieldDraft[name];
      }
    }
    if (
      (d.purpose && fieldDraft.purpose !== d.purpose) ||
      (d.kind && d.kind !== fieldDraft.kind) ||
      (d.kind === "Story" && (fieldDraft.note || "") !== d.note)
    )
      fieldDraft.consents = [];
    Object.assign(fieldDraft, d);
  }
  return storeFieldDraft();
}
document.addEventListener("input", (event) => {
  if (
    !event.target.closest('form[data-form="fieldstep"]') ||
    event.target.type === "file"
  )
    return;
  clearTimeout(fieldSaveTimer);
  fieldSaveTimer = setTimeout(() => {
    if (routeId() === "field/new") collectField();
  }, 300);
});
document.addEventListener("change", (event) => {
  const f = event.target.closest('form[data-form="fieldstep"]');
  if (!f || event.target.type === "file") return;
  const name = event.target.name;
  if (name === "province") {
    f.elements.locality.value = "Province only";
    fieldDraft.customLocality = "";
    fieldDraft.gps = "";
    fieldDraft.fallback = true;
  }
  const changedUse =
    name === "purpose" &&
    fieldDraft.purpose !== event.target.value &&
    fieldDraft.consents?.length;
  collectField();
  if (["province", "locality", "purpose", "kind"].includes(name)) {
    render();
    document
      .querySelector('form[data-form="fieldstep"] [name="' + name + '"]')
      ?.focus({ preventScroll: true });
    if (changedUse)
      toast(
        fj(
          "Record fresh permission for the new use.",
          "Adem niu pamis fo disfala ius.",
        ),
      );
  }
});
window.addEventListener("pagehide", () => {
  if (routeId() === "field/new" && fieldDraft.kind) collectField();
});
window.addEventListener(
  "hashchange",
  () => {
    if (
      routeId() === "field/new" &&
      fieldDraft.kind &&
      document.querySelector('form[data-form="fieldstep"]')
    )
      collectField();
  },
  true,
);
document.addEventListener(
  "click",
  (event) => {
    if (
      routeId() === "field/new" &&
      event.target.closest('a[href^="#"]') &&
      fieldDraft.kind
    )
      collectField();
  },
  true,
);
function fieldBadge(s) {
  return st(
    db.lang === "Pijin"
      ? {
          "On device": "Sev long fon",
          "Pending review": "Wetim ofis",
          Returned: "Stretem moa",
          Approved: "Ofis apruvim",
          "Upload paused": "Upload i stop",
          Rejected: "Ofis i no apruvim",
          Conflict: "Tufala ripote i difren",
          Duplicate: "Sem ripote",
          Superseded: "Niu ripote i tekem ples",
        }[s] || s
      : s,
  );
}
function initEntry(id = "") {
  const old = id && mine().find((e) => e.id === id);
  const saved = db.forms[db.fieldUser];
  if (old && saved && saved.id !== old.id) {
    return modal(
      fj("An entry is in progress", "Iu gat wanfala draft"),
      "<p>" +
        fj(
          "Finish your saved draft or discard it from the notebook before correcting this entry.",
          "Finisim o aotem draft blong iu fastaem.",
        ) +
        "</p>" +
        btn("newentry", fj("Resume draft", "Gohed wetem draft"), "primary"),
    );
  }
  fieldDraft = structuredClone(
    saved ||
      old || {
        kind: "School payment",
        project: programs[0],
        province: provinces[0],
        gps: "Sample GPS −9.43, 159.96 · ±18 m",
        date: today,
        purpose: "Private evidence",
        consents: [],
      },
  );
  step = fieldDraft.draftStep || 1;
  go("field/new");
}
actions.newentry = (v) => initEntry(v);
actions.language = () => {
  if (route[1] === "new") collectField();
  db.lang = db.lang === "English" ? "Pijin" : "English";
  save();
  render();
};
actions.fielduser = () =>
  modal(
    fj("Choose sample officer", "Chusim fil ofisa"),
    people
      .slice(0, 2)
      .map((p) =>
        row(
          p,
          fj("Assigned sample field records", "Olketa ripote blong ofisa"),
          btn("switchOfficer", fj("Open", "Openem"), "secondary", p),
        ),
      )
      .join(""),
  );
actions.switchOfficer = (v) => {
  if (route[1] === "new") collectField();
  db.fieldUser = v;
  fieldDraft = {};
  done(fj("Officer workspace changed.", "Wok blong ofisa i jenis."), "field");
};
actions.connection = () => {
  if (route[1] === "new") collectField();
  db.online = !db.online;
  save();
  render();
  if (db.online && queues().length) syncEntries();
};
function syncEntries() {
  if (db.fieldLocked)
    return toast(
      fj(
        "Session expired. Open Device setup to renew before sync.",
        "Saen in i finis. Go long setap fo saen in moa.",
      ),
    );
  if (!db.online)
    return toast(fj("Reconnect to send queued work.", "Konek moa fastaem."));
  for (const e of queues()) {
    const base = approved().find(
      (a) =>
        a.project === e.project && a.month === e.month && a.kind === e.kind,
    );
    e.status =
      base && e.kind === "Monthly business metrics"
        ? "Conflict"
        : "Pending review";
    if (e.status === "Conflict") e.base = base.id;
    e.syncedAt = new Date().toISOString();
    e.received = e.syncedAt.slice(0,10);
    e.localCleanup = "Office receipt confirmed · device transfer copy cleared";
    e.queuedBytes = 0;
    delete e.transferred;
  }
  done(
    fj(
      "Office receipt confirmed in this preview.",
      "Ofis kasem ripote long demo.",
    ),
  );
}
actions.sync = () => {
  if (!db.online && !db.fieldLocked && queues().length)
    return actions.connection();
  if (db.online && !db.fieldLocked && !queues().length)
    return toast(
      fj("No entries are waiting to send.", "No eni ripote i wet fo sendem."),
    );
  syncEntries();
};
actions.pauseUpload = () => {
  if (!queues().length)
    return toast(
      fj(
        "Queue an entry before trying an interruption.",
        "Sevem wanfala ripote fastaem.",
      ),
    );
  for (const e of queues()) {
    e.status = "Upload paused";
    e.transferred = Math.floor((e.queuedBytes || 600) / 2);
  }
  db.online = false;
  done(
    fj(
      "Transfer interrupted. Queued evidence is retained.",
      "Upload i stop. Pruf i stap long fon.",
    ),
  );
};
actions.discardDraft = () =>
  modal(
    fj("Discard this draft?", "Aotem disfala draft?"),
    "<p>" +
      fj(
        "This removes the unfinished edits on this device.",
        "Diswan bae aotem draft long disfala fon.",
      ) +
      "</p>" +
      btn("confirmDiscardDraft", fj("Discard draft", "Aotem draft"), "danger"),
  );
actions.confirmDiscardDraft = () => {
  clearTimeout(fieldSaveTimer);
  delete db.forms[db.fieldUser];
  fieldDraft = {};
  step = 1;
  done(fj("Draft discarded.", "Draft i aot."), "field");
};
function fieldHome() {
  const draft = db.forms[db.fieldUser];
  return (
    heading(
      fj("Assigned workspace", "Wok blong iu"),
      fj("Field notebook", "Buk blong wok"),
      fj(
        "Record a visit, keep the evidence and send it to the office.",
        "Raetem visit, sevem pruf, an sendem go long ofis.",
      ),
    ) +
    `<section class="fieldBanner"><div><small>${h(db.fieldUser)} · ${fj("Field officer", "Fil ofisa")}</small><h2>${draft ? h(labelKind(draft.kind)) : fj("Record a visit", "Raetem wanfala visit")}</h2></div>${btn("newentry", draft ? fj("Resume draft", "Gohed wetem draft") : fj("New entry", "Niu ripote") + " +", "primary")}</section><div class="grid2 fieldSummary">${link("field/sync", "<small>" + fj("Sync status", "Sendem ripote") + '</small><div class="big">' + queues().length + "</div>" + fj("Waiting on this device", "Wet long disfala fon"), "card")}${link("field/history/returned", "<small>" + fj("Follow-up", "Lukbak") + '</small><div class="big">' + mine().filter((e) => e.status === "Returned").length + "</div>" + fj("Returned for correction", "Mas stretem moa"), "card")}</div>` +
    (db.forms[db.fieldUser]
      ? box(
          fj("Saved draft", "Draft long fon"),
          row(
            h(labelKind(db.forms[db.fieldUser].kind)),
            h(db.forms[db.fieldUser].date),
            btn("discardDraft", fj("Discard draft", "Aotem draft"), "plain"),
          ),
        )
      : "") +
    box(
      fj("Recent entries", "Olketa las ripote"),
      fieldRows(mine().slice(0, 4)),
    )
  );
}
function fieldRows(entries) {
  return (
    entries
      .map((e) =>
        row(
          link("field/entry/" + e.id, h(labelKind(e.kind))),
          h(fieldText(e.project) + " · " + e.date),
          fieldBadge(e.status),
        ),
      )
      .join("") || empty(fj("No entries yet.", "No eni ripote yet."))
  );
}
function fieldHistory() {
  const returned = route[2] === "returned";
  const records = returned
    ? mine().filter((entry) => entry.status === "Returned")
    : mine();
  return (
    heading(
      fj("Field notebook", "Buk blong wok"),
      fj("Entry history", "Olketa ripote"),
    ) +
    '<nav class="fieldFilters" aria-label="' +
    fj("Filter entry history", "Chusim olketa ripote") +
    '">' +
    link(
      "field/history",
      fj("All entries", "Evri ripote"),
      returned ? "" : "active",
    ) +
    link(
      "field/history/returned",
      fj("Returned for correction", "Mas stretem moa"),
      returned ? "active" : "",
    ) +
    "</nav>" +
    box(fj("Your entries", "Ripote blong iu"), fieldRows(records))
  );
}
function fieldEvidenceRows(e) {
  return evidenceRows(
    {
      ...e,
      pillar: fieldText(e.pillar),
      purpose: fieldText(e.purpose),
      gps: fieldText(e.gps),
      locality:
        e.locality === "Other locality" && e.customLocality
          ? e.customLocality
          : fieldText(e.locality),
    },
    true,
  );
}
function fieldDetail(e) {
  if (!e)
    return empty(
      fj(
        "Entry unavailable for this officer.",
        "Disfala ripote i no stap long buk blong iu.",
      ),
    );
  return (
    heading(e.date, labelKind(e.kind), fieldText(e.project)) +
    (e.status === "Returned"
      ? '<section class="fieldCorrection"><h2>' +
        fj("Requested correction", "Samting ofis askem iu fo stretem") +
        "</h2>" +
        (e.reason ? "<p>" + h(e.reason) + "</p>" : "") +
        btn(
          "newentry",
          fj("Correct and resubmit", "Stretem an sendem moa"),
          "primary",
          e.id,
        ) +
        "</section>"
      : "") +
    box(
      fj("Entry details", "Ditels blong ripote"),
      row(fj("Status", "Stet"), fieldBadge(e.status)) +
        row(fj("Location", "Ples"), h(e.province)) +
        fieldEvidenceRows(e) +
        row(fj("Note", "Notis"), h(e.note || "—")) +
        (e.localCleanup
          ? row(
              fj("Device copy", "Kopi long fon"),
              fj("Office received the transfer copy.", "Ofis kasem kopi."),
            )
          : "") +
        (e.reason && e.status !== "Returned"
          ? row(fj("Reviewer message", "Tok blong ofis"), h(e.reason))
          : "") +
        (e.receipt ? row(fj("Attachment", "Pruf"), h(e.receipt)) : "") +
        (e.image
          ? `<img class="evidence" src="${h(e.image)}" alt="Sample evidence">`
          : "") +
        (e.paperImage
          ? "<details><summary>" +
            fj("View private paper backup", "Lukim pepa bakap") +
            '</summary><img class="evidence" alt="' +
            fj("Paper backup", "Pepa bakap") +
            '" src="' +
            h(e.paperImage) +
            '"></details>'
          : "") +
        (e.revisions?.length
          ? "<details><summary>" +
            fj("Correction history", "Olketa samting iu stretem") +
            "</summary>" +
            e.revisions
              .map((r) => row(h(r.date), h(r.reason || r.note)))
              .join("") +
            "</details>"
          : "") +
        (e.status === "Conflict"
          ? "<p>" +
            fj(
              "The office is comparing two submissions for this business and month. Both versions are saved.",
              "Ofis i lukim tufala ripote fo sem bisnis an manis. Tufala i stap.",
            ) +
            "</p>"
          : ""),
    )
  );
}
function fieldSync() {
  const waiting = queues();
  const queued = new Set(waiting.map((e) => e.id));
  return (
    heading(
      fj("Field notebook", "Buk blong wok"),
      fj("Sync status", "Sendem ripote"),
      fj(
        "Check which records the office has received.",
        "Lukim wanem ripote ofis kasem.",
      ),
    ) +
    (db.fieldLocked
      ? box(
          fj("Sign-in needed to send", "Saen in moa fo sendem"),
          "<p>" +
            fj(
              "Your queued work stays on this phone. Reconnect and renew your session to send it.",
              "Olketa ripote i stap long fon. Konek moa an saen in fo sendem.",
            ) +
            "</p>" +
            link(
              "field/device",
              fj("Open device setup", "Setemap fon"),
              "secondary",
            ),
        )
      : "") +
    box(
      fj("On this device", "Long disfala fon"),
      row(
        fj("Waiting to send", "Wet fo send"),
        waiting.length +
          " · " +
          Math.ceil(
            waiting.reduce((n, e) => n + (e.queuedBytes || 0), 0) / 1024,
          ) +
          " KB",
        (db.fieldLocked
          ? ""
          : btn(
              "sync",
              !db.online && waiting.length
                ? fj("Reconnect & sync", "Konek an sendem")
                : fj("Sync now", "Sendem nao"),
              waiting.length ? "primary" : "secondary",
            )) +
          (waiting.length
            ? btn(
                "pauseUpload",
                fj("Try interrupted upload", "Traem stopem upload"),
                "plain",
              )
            : ""),
      ) +
        (waiting.map(queueTransfer).join("") ||
          empty(fj("No items waiting.", "No eni ripote i wet."))),
    ) +
    box(
      fj("Received by the office", "Olketa ripote ofis kasem"),
      fieldRows(
        mine()
          .filter((e) => !queued.has(e.id))
          .slice(0, 6),
      ),
    ) +
    '<section class="fieldPractice"><h2>' +
    fj("Practice sync", "Traem sendem ripote") +
    '</h2><div class="fieldPracticeActions">' +
    link("field/transfer", fj("Photo transfer", "Sendem foto"), "secondary") +
    link(
      "field/batch",
      fj("Try ten visits with photos", "Traem tenfala visit wetem foto"),
      "secondary",
    ) +
    (!waiting.length
      ? btn(
          "pauseUpload",
          fj("Try interrupted upload", "Traem stopem upload"),
          "plain",
        )
      : "") +
    "</div></section>"
  );
}
function fieldForm() {
  if (!fieldDraft.kind) {
    fieldDraft = structuredClone(
      db.forms[db.fieldUser] || {
        kind: fieldTypes[0],
        project: programs[0],
        date: today,
        province: provinces[0],
        gps: "Sample GPS −9.43, 159.96 · ±18 m",
        purpose: "Private evidence",
        consents: [],
      },
    );
    step = fieldDraft.draftStep || 1;
  }
  const v = fieldDraft;
  const labels = [
    fj("Visit", "Visit"),
    fj("Evidence", "Pruf"),
    fj("Review", "Lukluk"),
  ];
  let body = "";
  if (step === 1)
    body = `<label>${fj("Entry type", "Kaen ripote")}<select name="kind" id="fieldKind">${fieldTypes.map((k) => `<option value="${k}" ${v.kind === k ? "selected" : ""}>${labelKind(k)}</option>`).join("")}</select></label>${select(fj("Project or business", "Projek o bisnis"), "project", [...new Set([...programs, ...profiles().map(([, c]) => projectKey(c)), v.project].filter(Boolean))], v.project)}${select(fj("Pillar", "Kaen wok"), "pillar", pillars, v.pillar || pillars[0])}${input(fj("Visit date", "Dei blong visit"), "date", v.date, "date", true)}<div id="kindFields">${fieldExtras(v.kind)}</div>${select(fj("Province", "Provins"), "province", provinces, v.province)}${select(fj("Cached locality", "Ples long fon"), "locality", fieldVillageOptions(v), v.locality)}${v.locality === "Other locality" ? input(fj("Village or locality name", "Nem blong ples"), "customLocality", v.customLocality, "text", true) : ""}<p>${h(fieldText(v.gps) || fj("GPS unavailable. A cached locality can be sent for review.", "GPS i no redi. Iu savve iusim ples long fon."))}</p>${btn("gps", fj("Try GPS sample", "Traem GPS")) + btn("locationChoices", fj("Other GPS outcomes", "Olketa nara GPS ridim"), "plain")}${area(fj("Visit notes", "Notis blong visit"), "note", v.note, v.kind === "Story")}`;
  if (step === 2) body = fieldEvidenceForm(v);
  if (step === 3)
    body =
      row(
        fj("Visit", "Visit"),
        h(labelKind(v.kind) + " · " + fieldText(v.project)),
      ) +
      row(fj("Place and date", "Ples an dei"), h(v.province + " · " + v.date)) +
      row(fj("Evidence", "Pruf"), h(v.receipt || fj("No photo", "No foto"))) +
      row(
        fj("Consent records", "Pamis records"),
        String(v.consents?.length || 0),
      ) +
      fieldEvidenceRows(v) +
      (v.consents || [])
        .map((c) =>
          row(
            fj("Permission", "Pamis"),
            h(
              [
                c.subject,
                c.giver,
                c.guardian,
                fieldText(c.purpose || v.purpose),
                c.date,
              ]
                .filter(Boolean)
                .join(" · "),
            ),
          ),
        )
        .join("") +
      row(fj("Note", "Notis"), h(v.note || "—"));
  return (
    heading(
      fj("Field notebook", "Buk blong wok"),
      v.id
        ? fj("Correct entry", "Stretem ripote")
        : fj("New field entry", "Niu fil ripote"),
    ) +
    (v.reason
      ? box(
          fj("Requested correction", "Samting ofis askem iu fo stretem"),
          h(v.reason),
        )
      : "") +
    `<div class="steps">${labels.map((n, i) => `<span ${step === i + 1 ? 'class="sel" aria-current="step"' : ""}>${i + 1}. ${n}</span>`).join("")}</div><form class="box form" data-form="fieldstep">${body}<div class="fieldStepActions">${submit(step === 3 ? fj("Save on this device", "Sevem long fon") : fj("Continue", "Gohed"))}<div class="fieldStepSecondary">${step > 1 ? btn("prevfield", fj("Back", "Gobak"), "secondary") : ""}${btn("draft", fj("Save draft", "Sevem draft"), "plain")}</div></div></form>`
  );
}
function fieldEvidenceForm(v) {
  const L = fj;
  return (
    "<p>" +
    L(
      "Add a photo or receipt. You can also attach a private paper record below.",
      "Adem foto o risit. Iu savve adem praevet pepa bakap tu.",
    ) +
    "</p>" +
    input(
      L("Choose sample image", "Chusim foto"),
      "photo",
      "",
      "file",
      false,
      'accept="image/*" id="upload"',
    ) +
    '<div role="status" id="fileState">' +
    h(v.receipt || "") +
    (v.bytes ? " · " + Math.ceil(v.bytes / 1024) + " KB" : "") +
    "</div>" +
    btn("samplefile", L("Use sample paper receipt", "Iusim sampl risit")) +
    (v.image
      ? '<figure><img class="evidence" src="' +
        h(v.image) +
        '" alt="' +
        L("Selected evidence", "Pruf blong ripote") +
        '"></figure>' +
        btn("removeEvidence", L("Remove image", "Aotem foto"), "plain", "photo")
      : "") +
    select(
      L("Intended use", "Hao fo iusim"),
      "purpose",
      ["Private evidence", "Paper consent form", "Public story/photo"],
      v.purpose,
    ) +
    "<h2>" +
    L("Consent records", "Olketa pamis") +
    "</h2><p>" +
    L(
      "Record permission for every person shown or named in the story. For a child, the guardian signs.",
      "Raetem pamis blong evriwan long foto o stori. Fo pikinini, gardian i saen.",
    ) +
    "</p>" +
    (v.consents || [])
      .map((c, i) =>
        row(
          h(c.subject),
          h(
            [c.giver, c.guardian, fieldText(c.purpose || v.purpose), c.date]
              .filter(Boolean)
              .join(" · "),
          ),
          btn("removePermission", L("Remove", "Aotem"), "plain", i),
        ),
      )
      .join("") +
    btn("consent", L("Add consent & signature", "Adem pamis an saen")) +
    "<details" +
    (v.paperName ? " open" : "") +
    "><summary>" +
    L("Attach a separate paper backup", "Adem pepa bakap") +
    "</summary>" +
    input(
      L("Handwritten note or paper consent form", "Pepa o pamis fom"),
      "paper",
      "",
      "file",
      false,
      'accept="image/*" id="paperUpload"',
    ) +
    '<span role="status" id="paperState">' +
    h(v.paperName || "") +
    "</span><small>" +
    L("Private office evidence only", "Fo ofis nomoa") +
    "</small>" +
    (v.paperImage
      ? '<img class="evidence" alt="' +
        L("Paper backup preview", "Pepa bakap") +
        '" src="' +
        h(v.paperImage) +
        '">' +
        btn(
          "removeEvidence",
          L("Remove paper backup", "Aotem pepa bakap"),
          "plain",
          "paper",
        )
      : "") +
    "</details>"
  );
}
actions.removeEvidence = (target) => {
  collectField();
  for (const key of target === "paper"
    ? ["paperName", "paperImage", "paperBytes"]
    : ["receipt", "image", "bytes", "receiptKind"])
    delete fieldDraft[key];
  fieldDraft.consents = [];
  storeFieldDraft();
  render();
};
actions.removePermission = (index) => {
  fieldDraft.consents.splice(Number(index), 1);
  storeFieldDraft();
  render();
};
function fieldExtras(k) {
  const d = fieldDraft;
  const n = (en, pi, name) =>
    input(
      fj(en, pi),
      name,
      d[name] ?? "",
      "number",
      true,
      ["employees", "people"].includes(name)
        ? 'min="0" step="1"'
        : 'min="0" step="0.01"',
    );
  if (k === "School payment")
    return (
      input(
        fj("Private student reference", "Praevet namba blong student"),
        "student",
        d.student,
        "text",
        true,
      ) + n("Fee paid (SBD)", "Skul fi (SBD)", "amount")
    );
  if (k === "Monthly business metrics")
    return (
      input(
        fj("Reporting month", "Manis blong ripote"),
        "month",
        d.month || "2026-11",
        "month",
        true,
      ) +
      n("Revenue (SBD)", "Selen wea kam insaed", "revenue") +
      n("Operating cost (SBD)", "Kost blong bisnis", "cost") +
      n("Employees", "Wokman", "employees") +
      n("Paid hours", "Aoa blong wok", "hours")
    );
  if (k === "People served")
    return n("People served", "Pipol wea kasem help", "people");
  if (k === "Installation")
    return input(
      fj("Station reference", "Namba blong stesen"),
      "station",
      d.station,
      "text",
      true,
    );
  return "";
}
actions.gps = () => {
  collectField();
  fieldDraft.fallback = false;
  fieldDraft.gps = "Sample GPS fix · −9.43, 159.96 · ±18 m";
  storeFieldDraft();
  render();
};
actions.prevfield = () => {
  collectField();
  step--;
  storeFieldDraft();
  render();
};
actions.draft = () => {
  collectField();
  done(
    fj("Draft saved on this device.", "Draft i sev long disfala fon."),
    "field",
  );
};
actions.samplefile = () => {
  collectField();
  fieldDraft.receiptKind = "paper";
  fieldDraft.purpose = "Private evidence";
  fieldDraft.consents = [];
  fieldDraft.image = ASSETS.receipt;
  fieldDraft.receipt = "Sample school receipt · 28 KB";
  fieldDraft.bytes = 28000;
  storeFieldDraft();
  render();
};
actions.consent = () => {
  collectField();
  modal(
    fj("Record consent", "Raetem pamis"),
    row(
      fj("Permission for", "Pamis fo"),
      h(
        [
          fieldText(fieldDraft.purpose),
          fieldDraft.receipt || labelKind(fieldDraft.kind),
        ].join(" · "),
      ),
    ) +
      `<form data-form="consent">${input(fj("Person shown or document subject", "Nem blong man long foto o pepa"), "subject", "", "text", true)}${input(fj("Consent given by", "Hu givim pamis"), "giver", "", "text", true)}${check(fj("Subject is a minor", "Pikinini long foto"), "minor")}${input(fj("Guardian name if minor", "Nem blong gardian"), "guardian")}${check(fj("Permission given for the selected use", "Pamis for disfala ius"), "consented", true)}<label>${fj("Draw sample signature", "Raetem saen")}<canvas id="signature" width="360" height="105" tabindex="0" aria-label="${fj("Signature pad", "Ples fo saen")}" aria-describedby="sigHelp"></canvas></label><small id="sigHelp">${fj("Use a finger or pointer. With a keyboard, press arrow keys to draw and Space to lift or lower the pen.", "Saen wetem fingga. Long kibod, iusim arow fo saen an Space fo liftim o putim pen.")}</small><div role="status" id="consentError"></div>${btn("clearSig", fj("Clear signature", "Kliarem saen"), "plain")}${submit(fj("Save consent", "Sevem pamis"))}</form>`,
  );
  const form = dialog.querySelector("form");
  form.elements.minor.addEventListener("change", () => {
    form.elements.guardian.required = form.elements.minor.checked;
  });
  setupSignature();
};
function setupSignature() {
  const c = document.querySelector("#signature"),
    ctx = c.getContext("2d");
  let down = false;
  const pos = (e) => {
    const r = c.getBoundingClientRect();
    return [
      ((e.clientX - r.left) * c.width) / r.width,
      ((e.clientY - r.top) * c.height) / r.height,
    ];
  };
  c.onpointerdown = (e) => {
    down = true;
    c.setPointerCapture(e.pointerId);
    ctx.beginPath();
    ctx.moveTo(...pos(e));
  };
  c.onpointermove = (e) => {
    if (down) {
      ctx.lineWidth = 2;
      ctx.lineTo(...pos(e));
      ctx.stroke();
      c.dataset.signed = "yes";
    }
  };
  c.onpointerup = c.onpointercancel = () => (down = false);
  let x = 36,
    y = 55,
    pen = true;
  c.onkeydown = (event) => {
    if (event.key === " ") {
      event.preventDefault();
      pen = !pen;
      return;
    }
    const delta = {
      ArrowUp: [0, -5],
      ArrowDown: [0, 5],
      ArrowLeft: [-5, 0],
      ArrowRight: [5, 0],
    }[event.key];
    if (!delta) return;
    event.preventDefault();
    ctx.beginPath();
    ctx.moveTo(x, y);
    x = Math.max(2, Math.min(c.width - 2, x + delta[0]));
    y = Math.max(2, Math.min(c.height - 2, y + delta[1]));
    if (pen) {
      ctx.lineWidth = 2;
      ctx.lineTo(x, y);
      ctx.stroke();
      c.dataset.signed = "yes";
    }
  };
}
actions.clearSig = () => {
  const c = document.querySelector("#signature");
  c.getContext("2d").clearRect(0, 0, c.width, c.height);
  delete c.dataset.signed;
};
forms.consent = (d) => {
  const c = document.querySelector("#signature");
  for (const key of ["subject", "giver", "guardian"])
    d[key] = (d[key] || "").trim();
  if (!d.subject || !d.giver) {
    document.querySelector("#consentError").textContent = fj(
      "Enter the person’s name and who gave permission.",
      "Raetem nem blong man an hu givim pamis.",
    );
    return;
  }
  if (!c.dataset.signed || (d.minor && !d.guardian.trim()))
    return (document.querySelector("#consentError").textContent = fj(
      "Add a signature and the guardian name for a child.",
      "Adem saen an nem blong gardian fo pikinini.",
    ));
  (fieldDraft.consents ||= []).push({
    ...d,
    date: today,
    signature: c.toDataURL(),
    purpose: fieldDraft.purpose,
    asset: fieldDraft.receipt || fieldDraft.paperName || fieldDraft.kind,
    paperBackup: fieldDraft.paperName || "",
  });
  collectField();
  render();
};
forms.fieldstep = () => {
  if (!collectField()) return;
  if (readingImage)
    return toast(
      fj("Preparing the image. Please wait.", "Wet smol. Foto i no redi yet."),
    );
  if (
    step === 1 &&
    fieldDraft.locality === "Other locality" &&
    !fieldDraft.customLocality?.trim()
  )
    return toast(
      fj("Enter the village or locality name.", "Raetem nem blong ples."),
    );
  if (
    step === 1 &&
    (fieldDraft.fallback || !fieldDraft.gps) &&
    (!fieldDraft.locality || fieldDraft.locality === "Province only")
  )
    return toast(
      fj(
        "Select a cached locality for this reading.",
        "Chusim ples long fon fastaem.",
      ),
    );
  if (step === 3 && db.deviceFull)
    return modal(
      fj("Device storage full", "Spes long fon i fulap"),
      "<p>" +
        fj(
          "Your draft is kept. Free space and save again.",
          "Draft i stap. Mekem spes an sev moa.",
        ) +
        "</p>" +
        btn(
          "storageScenario",
          fj("Recover sample space", "Mekem spes long demo"),
          "primary",
        ),
    );
  if (
    step === 2 &&
    fieldDraft.receiptKind === "paper" &&
    fieldDraft.purpose === "Public story/photo"
  )
    return toast(
      fj(
        "Paper receipts stay private. Choose Private evidence.",
        "Risit hemi praevet. Chusim pruf fo ofis nomoa.",
      ),
    );
  if (
    step === 2 &&
    (fieldDraft.receipt ||
      fieldDraft.paperName ||
      fieldDraft.kind === "Story") &&
    !fieldDraft.consents?.length
  )
    return toast(
      fj(
        "Add consent for the attachment or story.",
        "Adem pamis fo foto o stori.",
      ),
    );
  if (step < 3) {
    step++;
    storeFieldDraft();
    render();
    return;
  }
  const v = {
    ...fieldDraft,
    id: fieldDraft.id || uid(),
    officer: db.fieldUser,
    status: "On device",
    createdAt: fieldDraft.createdAt || new Date().toISOString(),
    recordedOffline: fieldDraft.recordedOffline ?? !db.online,
    reason: "",
    queuedBytes: (fieldDraft.bytes || 600) + (fieldDraft.paperBytes || 0),
  };
  delete v.draftStep;
  if (v.locality === "Other locality" && v.customLocality)
    v.locality = v.customLocality.trim();
  delete v.customLocality;
  delete v.localCleanup;
  delete v.received;
  delete v.transferred;
  const idx = db.entries.findIndex((e) => e.id === v.id);
  if (idx === -1) db.entries.unshift(v);
  else {
    const prior = db.entries[idx];
    v.revisions = [
      ...(prior.revisions || []),
      {
        date: prior.date,
        note: prior.note,
        location: prior.locality,
        reason: prior.reason,
        status: prior.status,
      },
    ];
    db.entries[idx] = v;
  }
  delete db.forms[db.fieldUser];
  fieldDraft = {};
  step = 1;
  if (db.online) {
    save();
    go("field/sync");
    syncEntries();
  } else
    done(
      fj("Saved on this device.", "Ripote i sev long disfala fon."),
      "field/sync",
    );
};
function fieldView() {
  const p = route[1] || "home";
  const active = ["entry", "history"].includes(p)
    ? "history"
    : ["sync", "transfer", "batch"].includes(p)
      ? "sync"
      : p === "device"
        ? "device"
        : "home";
  const section = [
    ["home", "field", fj("Notebook", "Buk")],
    ["history", "field/history", fj("History", "Ol ripote")],
    ["sync", "field/sync", fj("Sync", "Sendem")],
  ]
    .map(([id, path, label]) =>
      link(path, label, id === active ? "active" : ""),
    )
    .join("");
  const controls =
    '<div class="fieldAccount">' +
    btn(
      "connection",
      db.online ? fj("● Online", "● Konek") : fj("○ Offline", "○ No konek"),
      "connection",
    ) +
    btn("language", db.lang === "English" ? "Pijin" : "English", "plain") +
    btn("fielduser", h(db.fieldUser), "plain") +
    "</div>";
  const screens = {
    home: fieldHome,
    batch: batchPage,
    device: devicePage,
    transfer: transferPage,
    example: photoExample,
    new: fieldForm,
    sync: fieldSync,
    history: fieldHistory,
    entry: () => fieldDetail(mine().find((e) => e.id === route[2])),
  };
  return (
    '<header class="appHead fieldHead"><div class="wrap">' +
    link("field", logo()) +
    controls +
    "</div></header>" +
    '<main class="fieldwrap" data-field-page="' +
    h(p) +
    '" lang="' +
    (db.lang === "Pijin" ? "pis" : "en") +
    '">' +
    '<nav class="fieldTools subnav" aria-label="' +
    fj("Field navigation", "Fil menu") +
    '">' +
    section +
    btn(
      "fieldSetup",
      fj("Device setup", "Setemap fon"),
      active === "device" ? "plain active" : "plain",
    ) +
    "</nav>" +
    (Object.hasOwn(screens, p) ? screens[p]() : fieldHome()) +
    '<p class="hint">' +
    (db.lang === "Pijin"
      ? "Olketa lokol ofisa bae jekem disfala Pijin. · "
      : "") +
    fj(
      "Prototype connection control simulates office sync on this device.",
      "Koneksen long demo i soem hao fo sendem ripote go long ofis.",
    ) +
    "</p></main>"
  );
}
async function loadPicture(file, paper = false) {
  if (!file || readingImage) return;
  const draft = fieldDraft,
    officer = db.fieldUser;
  collectField();
  readingImage = true;
  const status = document.querySelector(paper ? "#paperState" : "#fileState");
  status.textContent = fj("Preparing image…", "Redim foto…");
  try {
    const bitmap = await createImageBitmap(file);
    const ratio = Math.min(1, 850 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    canvas
      .getContext("2d")
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    if (
      fieldDraft !== draft ||
      officer !== db.fieldUser ||
      routeId() !== "field/new" ||
      step !== 2
    )
      return;
    const data = canvas.toDataURL("image/jpeg", 0.62);
    const bytes = Math.ceil((data.length - data.indexOf(",") - 1) * 0.75);
    if (paper)
      Object.assign(draft, {
        paperImage: data,
        paperBytes: bytes,
        paperName: file.name,
      });
    else
      Object.assign(draft, {
        image: data,
        bytes,
        receipt: file.name,
        receiptKind:
          draft.kind === "School payment" ||
          draft.purpose === "Paper consent form"
            ? "paper"
            : "photo",
      });
    draft.consents = [];
    storeFieldDraft();
    render();
  } catch {
    status.textContent = fj(
      "Could not read this image. Choose a JPEG or PNG.",
      "Foto i no open. Chusim JPEG o PNG.",
    );
  } finally {
    readingImage = false;
  }
}
