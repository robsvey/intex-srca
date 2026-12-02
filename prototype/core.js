const root = document.querySelector("#app");
const dialog = document.querySelector("#dialog");
dialog.addEventListener("close", () => {
  if (!dialog.open) dialog.replaceChildren();
});
const key = "srca-ux-review-v1";
const h = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const uid = () => crypto.randomUUID();
const today = "2026-12-01";
const pillars = ["Education", "Basic Human Needs", "Job Creation"];
const programs = [
  "School fees",
  "Water and sanitation",
  "Community gardens",
  "Food support",
];
const provinces = [
  "Guadalcanal",
  "Malaita",
  "Western",
  "Central",
  "Choiseul",
  "Isabel",
  "Makira-Ulawa",
  "Rennell and Bellona",
  "Temotu",
];
const people = ["Mara", "Joel", "Ruth"];
const statusList = [
  "New",
  "Contacted",
  "In conversation",
  "Partner/Donor",
  "Closed",
];
const types = [
  "Donor",
  "Institutional funder",
  "University",
  "Business",
  "Volunteer / mentor",
  "Other",
];
const pages = {
  home: [
    "900 islands. One family at a time.",
    "Choose a photo on the map to explore approved field records from that province.",
  ],
  about: [
    "Rooted in the Solomon Islands",
    "Solomon Rise & Care Association began in 2025. Its local team works from Honiara alongside communities across the islands.",
  ],
  education: [
    "Education",
    "School-fee support helps families meet the cost of school.",
  ],
  water: [
    "Basic Human Needs",
    "Local crews work on safe water, shelter and practical household needs.",
  ],
  jobs: [
    "Job Creation",
    "Community businesses help people earn an income while learning new skills.",
  ],
  business: [
    "Guadalcanal Growers",
    "A sample community garden business growing produce for local markets.",
  ],
  story: [
    "Water closer to home",
    "A sample installation brings a handwashing station closer to a community meeting place.",
  ],
  accountability: [
    "Accountability",
    "Explore the evidence behind our work, the reporting period and how decisions are reviewed.",
  ],
  contact: [
    "Contact the partnerships team",
    "Tell us how you would like to work together.",
  ],
  work: ["Our work", "Explore the three areas our community teams work in."],
  partner: [
    "Partner with us",
    "Choose the path that best describes your interest.",
  ],
  board: [
    "University project board",
    "Apply your team’s skills to a locally defined problem.",
  ],
  businesses: [
    "Our businesses",
    "Explore how community enterprises track work and operating costs.",
  ],
  impact: ["The work behind the numbers", "Follow school-fee support, water installations and paid work from a community visit to a published result."],
  map: [
    "Impact map",
    "Explore approved work by province. Education and household locations are generalized.",
  ],
};
function entry(id, kind, project, status, extra = {}) {
  return {
    id,
    kind,
    project,
    status,
    province: "Guadalcanal",
    date: "2026-11-23",
    officer: "Mara",
    note: "",
    amount: 0,
    people: 0,
    ...extra,
  };
}
function seed() {
  return {
    entries: [
      entry("ED-101", "School payment", "School fees", "Approved", {
        amount: 120,
        student: "S-17",
        note: "Term fee confirmed by reviewer.",
      }),
      entry("WA-102", "Installation", "Water and sanitation", "Approved", {
        province: "Malaita",
        note: "New handwashing station.",
      }),
      entry("FO-104", "People served", "Food support", "Approved", {
        people: 6,
        note: "Six recipients in one distribution.",
      }),
      entry(
        "BZ-103",
        "Monthly business metrics",
        "Community gardens",
        "Approved",
        {
          revenue: 8000,
          cost: 10000,
          employees: 5,
          hours: 320,
          month: "2026-11",
        },
      ),
      entry("ED-105", "School payment", "School fees", "Pending review", {
        amount: 80,
        student: "S-22",
        receipt: "Sample paper receipt",
        note: "School registration payment.",
      }),
      entry(
        "BZ-106",
        "Monthly business metrics",
        "Community gardens",
        "Conflict",
        {
          revenue: 8500,
          cost: 10400,
          employees: 6,
          hours: 332,
          month: "2026-11",
          base: "BZ-103",
          officer: "Joel",
        },
      ),
    ],
    inquiries: [
      {
        id: "IN-24",
        type: "Institutional funder",
        name: "Anna Reed",
        email: "anna@example.org",
        org: "Sample community foundation",
        country: "US",
        pillar: "Education",
        owner: "Ruth",
        status: "New",
        date: "2026-11-18",
        message: "Can we learn more about school fee reporting?",
        notes: [],
        others: [],
        triage: "Pending",
        support: "Funding",
        contactConsent: true,
      },
    ],
    contacts: {
      "anna@example.org": { name: "Anna Reed", notes: [], others: [] },
    },
    content: Object.fromEntries(
      Object.entries(pages).map(([id, [title, body]]) => [
        id,
        { title, body, versions: [{ title, body, date: "2026-11-25" }] },
      ]),
    ),
    storyConsent: true,
    applications: [
      {
        id: "UN-31",
        team: "Island Design Studio",
        email: "studio@example.org",
        idea: "A durable checklist for water-station maintenance.",
        status: "Submitted",
        opportunity: "Water station maintenance guide",
      },
    ],
    mail: [],
    audit: [],
    comments: [],
    ai: true,
    online: true,
    lang: "English",
    fieldUser: "Mara",
    currency: "SBD",
    mapMode: "Map",
    time: "Current period",
    report: null,
    forms: {},
    media: [],
    opportunities: [
      "Water station maintenance guide",
      "Market planning for community gardens",
    ],
  };
}
let db;
try {
  db = JSON.parse(localStorage.getItem(key)) || seed();
} catch {
  db = seed();
}
let role = sessionStorage.getItem("srca-demo-role") || "";
let route = [],
  fieldDraft = {},
  step = 1,
  filters = {};
const actions = {},
  forms = {};
const routeId = () => route.join("/");
const publicRecordActive = (e) => !!e && !e.deleted && !e.deletedAt && !e.deleted_at && !e.is_deleted && !e.isDeleted && !e.withdrawn && !e.withdrawn_at;
const approved = () => db.entries.filter((x) => x.status === "Approved" && publicRecordActive(x));
const business = () =>
  approved()
    .filter((x) => x.kind === "Monthly business metrics")
    .sort((a, b) => b.month.localeCompare(a.month))
    .at(0);
const metrics = () => [
  new Set(
    approved()
      .filter((e) => e.kind === "School payment" && e.student)
      .map((e) => e.student),
  ).size,
  new Set(
    approved()
      .filter((e) => e.kind === "Installation")
      .map((e) => (e.station || e.id).trim().toUpperCase()),
  ).size,
  [
    ...new Set(
      approved()
        .filter((e) => e.kind === "Monthly business metrics")
        .map((e) => e.project),
    ),
  ].reduce(
    (sum, project) =>
      sum +
      Number(
        approved()
          .filter(
            (e) =>
              e.project === project && e.kind === "Monthly business metrics",
          )
          .sort((a, b) => b.month.localeCompare(a.month))[0]?.employees || 0,
      ),
    0,
  ),
  approved()
    .filter((e) => e.project === "Food support")
    .reduce((s, e) => s + Number(e.people || 0), 0),
];
const metricNames = [
  "Students supported",
  "WASH stations installed",
  "Local employees",
  "Food support recipients",
];
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(db));
    return true;
  } catch {
    toast(
      "Device storage is full. Keep this window open and export your review notes.",
    );
    return false;
  }
}
function log(action) {
  db.audit.unshift({
    actor:
      route[0] === "field"
        ? db.fieldUser
        : sessionStorage.getItem("srca-review-actor") || role || db.fieldUser,
    action,
    date: new Date().toLocaleString(),
  });
  save();
}
function toast(s) {
  const activeLayer = feedbackLayer.open
    ? feedbackLayer
    : dialog.open
      ? dialog
      : null;
  let t =
    activeLayer?.querySelector(".dialogNotice") ||
    document.getElementById("toast");
  if (activeLayer && !activeLayer.contains(t)) {
    t = document.createElement("p");
    t.className = "dialogNotice";
    t.setAttribute("role", "status");
    activeLayer.querySelector(".modalhead").after(t);
  }
  t.textContent = s;
  t.hidden = false;
  clearTimeout(t.noticeTimer);
  t.noticeTimer = setTimeout(() => (t.hidden = true), 4200);
}
function go(path) {
  if (location.hash.slice(1) === path) render();
  else location.hash = path;
}
const link = (path, label, cl = "") =>
  `<a class="${cl}" href="#${h(path)}">${label}</a>`;
const btn = (action, label, cl = "secondary", value = "") =>
  `<button type="button" class="${cl}" data-act="${action}" data-value="${h(value)}">${label}</button>`;
const viewSwitch = (label, action, options, selected) =>
  `<div class="viewSwitch" role="group" aria-label="${h(label)}">${options.map(value =>
    `<button type="button" data-act="${action}" data-value="${h(value)}" aria-pressed="${value === selected}">${h(value)}</button>`
  ).join("")}</div>`;
const opts = (list, sel = "") =>
  list
    .map((x) => `<option ${x === sel ? "selected" : ""}>${h(x)}</option>`)
    .join("");
const input = (
  label,
  name,
  value = "",
  type = "text",
  req = false,
  extra = "",
) =>
  `<label>${h(label)}<input type="${type}" name="${name}" value="${h(value)}" ${req ? "required" : ""} ${extra}></label>`;
const select = (label, name, list, v = "", extra = "") =>
  `<label>${h(label)}<select name="${name}" ${extra}>${opts(list, v)}</select></label>`;
const area = (label, name, v = "", req = false) =>
  `<label>${h(label)}<textarea name="${name}" rows="3" ${req ? "required" : ""}>${h(v)}</textarea></label>`;
const check = (label, name, req = false, on = false) =>
  `<label class="check"><input name="${name}" type="checkbox" ${req ? "required" : ""} ${on ? "checked" : ""}>${h(label)}</label>`;
const submit = (txt = "Save changes") =>
  `<button class="primary">${h(txt)}</button>`;
const st = (v) =>
  `<span class="status ${["Approved", "Published", "Awarded", "Released", "Sent"].includes(v) ? "green" : ["Returned", "Conflict", "Withdrawn"].includes(v) ? "red" : "amber"}">${h(v)}</span>`;
const heading = (section, title, body = "") =>
  `<header class="heading"><small>${h(section)}</small><h1>${h(title)}</h1>${body ? `<p>${h(body)}</p>` : ""}</header>`;
const pg = (id) => db.content[id];
const ph = (id, section) => heading(section, pg(id).title, pg(id).body);
const box = (title, body) =>
  `<section class="box"><h2>${h(title)}</h2>${body}</section>`;
const row = (title, detail, end = "") =>
  `<div class="row"><div><strong>${title}</strong><span class="muted">${detail}</span></div>${end === "" || end == null ? "" : `<div class="end">${end}</div>`}</div>`;
const empty = (msg) => `<p class="empty">${h(msg)}</p>`;
function screenContext() {
  const state =
    route[0] === "field" && route[1] === "new"
      ? " · " +
        ["Visit", "Evidence", "Review"][step - 1] +
        " · " +
        (fieldDraft.kind || "")
      : "";
  const variant =
    route[0] === "admin"
      ? " · " + (role || "Sign-in")
      : route[0] === "field"
        ? " · " + db.lang
        : route[0] === "map"
          ? " · " + db.mapMode
          : "";
  const title = dialog.open
    ? dialog.querySelector(".modalhead h2")?.textContent
    : "";
  const states = {
    "field/transfer": [
      "Queued",
      "Sending",
      "Interrupted",
      "Resumed",
      "Received",
    ][db.transferStep || 0],
    "field/sync": db.fieldLocked
      ? "Session expired"
      : db.online
        ? "Online"
        : "Offline",
    "field/device": db.deviceFull
      ? "Low storage"
      : db.fieldLocked
        ? "Session expired"
        : "",
    home:
      db.time === "Historical snapshot" ? "Historical snapshot" : "Approved sample",
    business: db.currency,
    flows: typeof guideProduct === "string" ? guideProduct : "",
  };
  const extra = states[routeId()];
  const contextRoute =
    route[0] === "milestone" ? "milestone/student-view" : route[0] === "access" ? route.slice(0, 2).join("/") : routeId();
  return (
    contextRoute +
    state +
    variant +
    (extra ? " · " + extra : "") +
    (title ? " · " + title : "")
  ).slice(0, 240);
}
function dialogContent(title, body, feedback = false) {
  const controls = (feedback ? "" : btn("feedback", "Feedback", "plain")) +
    btn(feedback ? "closeFeedback" : "close", icon("close") + '<span class="sr">Close</span>', "plain dialogClose");
  return `<div class="modalhead"><h2 id="${feedback ? "feedback-dialog-title" : "workflow-dialog-title"}" tabindex="-1" autofocus>${h(title)}</h2><div class="dialogControls">${controls}</div></div><div class="dialogBody">${body}</div>`;
}
function modal(title, body) {
  if (dialog.open) dialog.close();
  dialog.setAttribute("aria-labelledby", "workflow-dialog-title");
  dialog.innerHTML = dialogContent(title, body);
  dialog.showModal();
}
actions.close = () => dialog.close();
function download(name, data, type = "text/plain") {
  const u = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 2000);
}
function csv(name, cols, rows) {
  const cell = (v) =>
    '"' +
    String(v ?? "")
      .replace(/^[=+@\-]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  download(
    name,
    [cols, ...rows].map((r) => r.map(cell).join(",")).join("\r\n"),
    "text/csv",
  );
}
const icons = {
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  book: '<path d="M3 5c4-1 6 0 9 2 3-2 6-3 9-2v14c-4-1-6 0-9 2-3-2-5-3-9-2zM12 7v14"/>',
  water:
    '<path d="M12 2S5 10 5 15a7 7 0 0 0 14 0c0-5-7-13-7-13Zm-3 14c0 2 1 3 3 3"/>',
  leaf: '<path d="M20 3C10 2 3 7 4 14s9 8 14 1c2-3 2-8 2-12ZM3 22 15 9"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4M4 4l3 3m10 10 3 3M4 20l3-3M17 7l3-3"/>',
  edit: '<path d="m4 16 11-11 4 4L8 20l-5 1z"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
};
const icon = (n) =>
  `<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${icons[n] || icons.arrow}</svg>`;
const logo = () =>
  `<span class="brand"><img alt="" width="44" height="44" src="${ASSETS.mark}"><span>Solomon Rise &amp; Care<small>Solomon Islands</small></span></span>`;
const img = (n, alt, cl = "") =>
  `<img class="${cl}" src="${ASSETS[n]}" alt="${h(alt)}">`;
const subnav = (items) =>
  `<nav class="subnav">${items.map(([p, n]) => link(p, n, routeId() === p ? "active" : "")).join("")}</nav>`;
function reviewbar() {
  return `<div class="reviewbar" role="region" aria-label="Team review tools"><div class="wrap"><span class="demoLabel">Team prototype</span><nav aria-label="Prototype entrances">${[
    ["home", "Public site", "Public"],
    ["field", "Field app", "Field"],
    ["admin", "Staff portal", "Staff"],
    ["flows", "Review guide", "Guide"],
  ]
    .map(([r, n, short]) =>
      link(
        r,
        `<span class="reviewLongLabel">${n}</span><span class="reviewShortLabel" aria-hidden="true">${short}</span>`,
        (
          r === "home"
            ? !["admin", "access", "field", "flows"].includes(route[0])
            : r === route[0] || (r === "admin" && route[0] === "access")
        )
          ? "current"
          : "",
      ),
    )
    .join("")}</nav>${btn("feedback", "Feedback", "reviewBtn")}</div></div>`;
}
function feedbackAreaField() {
  const surface = dialog.open ? dialog : root.querySelector("main");
  const labels = new Set();
  for (const el of surface.querySelectorAll(
    "h2,h3,figcaption,label,legend,summary,button[type=submit],.primary",
  )) {
    if (!el.getClientRects().length || el.closest(".modalhead,.trap")) continue;
    const name = (
      el.matches("label")
        ? [...el.childNodes]
            .filter((n) => n.nodeType === Node.TEXT_NODE)
            .map((n) => n.textContent)
            .join(" ")
        : el.textContent
    )
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 100);
    if (name) labels.add(name);
  }
  return labels.size
    ? '<label>Part of this screen<select name="area"><option value="">Whole screen</option>' +
        opts([...labels]) +
        "</select></label>"
    : "";
}
let localFeedbackContext = "";
actions.feedback = () => {
  localFeedbackContext = screenContext();
  openFeedbackLayer(
    "Review this screen",
    `<p class="muted">Screen · ${h(localFeedbackContext)} · Sample data stays in this browser.</p><form data-form="feedback">${feedbackAreaField()}${area("What would you change?", "comment", "", true)}${input("Reviewer (optional)", "who")}${submit("Save comment")}</form>${db.comments.length ? box("Saved feedback", db.comments.map((c) => row(h(c.comment), h([c.route, c.area, c.who].filter(Boolean).join(" · ")))).join("") + btn("notes", "Download all feedback")) : ""}`,
  );
};
forms.feedback = (d) => {
  db.comments.push({
    ...d,
    who: d.who || "Teammate",
    route: localFeedbackContext,
  });
  save();
  feedbackLayer.close();
  toast("Comment saved to this browser.");
};
actions.notes = () =>
  download(
    "SRCA-review-notes.md",
    db.comments
      .map(
        (c) =>
          "## " +
          [c.route, c.area].filter(Boolean).join(" · ") +
          "\n" +
          c.who +
          " · " +
          c.comment,
      )
      .join("\n\n"),
  );
function render() {
  const previousRoute = routeId();
  const previousControl = root.contains(document.activeElement)
    ? document.activeElement
    : null;
  route = (location.hash.slice(1) || "home").split("/").map((v) => {
    try {
      return decodeURIComponent(v);
    } catch {
      return v;
    }
  });
  if (route[0] === "inquiry" && !previousRoute.startsWith("inquiry"))
    sessionStorage.setItem(
      "srca-referrer",
      previousRoute || "Direct inquiry link",
    );
  if (dialog.open) dialog.close();
  document.body.classList.toggle("publicSite", !["admin", "field", "flows", "access"].includes(route[0]));
  document.body.dataset.page = route[0];
  root.innerHTML =
    '<a class="skipLink" href="#main-content" data-skip-main>Skip to main content</a>' +
    reviewbar() +
    (route[0] === "field"
      ? fieldView()
      : route[0] === "admin"
        ? adminView()
        : route[0] === "flows"
          ? '<header class="appHead"><div class="wrap">' +
            link("flows", logo()) +
            '</div></header><main class="wrap inner guideMain">' +
            flowIndex() +
            "</main>"
          : publicView());
  document.title =
    (root.querySelector("h1")?.textContent || "Review") +
    " | Solomon Rise & Care";
  setupPage();
  if (route[0] === "flows") setupGuide();
  const main = root.querySelector("main");
  main.id = "main-content";
  main.tabIndex = -1;
  const screen = [
    routeId(),
    route[0] === "field" && route[1] === "new" ? step : "",
    route[0] === "admin" ? role : "",
  ].join("|");
  if (render.lastScreen && render.lastScreen !== screen) {
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  } else if (
    previousControl?.matches("a,button,input,textarea,select,summary")
  ) {
    const controls = [...root.querySelectorAll(previousControl.tagName)];
    const matching = controls.find(
      (el) =>
        el.getAttribute("name") === previousControl.getAttribute("name") &&
        el.dataset.act === previousControl.dataset.act &&
        el.dataset.value === previousControl.dataset.value &&
        el.getAttribute("href") === previousControl.getAttribute("href") &&
        (el.name ? true : el.textContent === previousControl.textContent),
    );
    matching?.focus({ preventScroll: true });
  }
  mountPublicMotion(main, render.lastScreen !== screen);
  render.lastScreen = screen;
  root.querySelectorAll("nav a").forEach((a) => {
    if (!a.hasAttribute("aria-current") && (a.matches(".active,.current") || a.hash === "#" + routeId()))
      a.setAttribute("aria-current", "page");
  });
  const bar = root.querySelector(".reviewbar"),
    masthead = root.querySelector(".pubhead,.appHead");
  if (render.barObserver) render.barObserver.disconnect();
  const measure = () => {
    document.documentElement.style.setProperty(
      "--review-height",
      bar.offsetHeight + "px",
    );
    document.documentElement.style.setProperty(
      "--masthead-height",
      (masthead?.offsetHeight || 0) + "px",
    );
  };
  measure();
  if (window.ResizeObserver) {
    render.barObserver = new ResizeObserver(measure);
    render.barObserver.observe(bar);
    if (masthead) render.barObserver.observe(masthead);
  }
}
let previousHash = "";
window.addEventListener("hashchange", () => {
  render();
  if (previousHash !== location.hash) window.scrollTo(0, 0);
  previousHash = location.hash;
});
window.addEventListener("storage", (e) => {
  if (e.key === key && e.newValue) {
    db = JSON.parse(e.newValue);
    if (!dialog.open && !document.activeElement?.closest("form")) render();
  }
});
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-skip-main]")) {
    e.preventDefault();
    const main = root.querySelector("main");
    main.focus({ preventScroll: true });
    main.scrollIntoView({ block: "start" });
    return;
  }
  const b = e.target.closest("[data-act]");
  if (b && !b.disabled) actions[b.dataset.act]?.(b.dataset.value, b);
});
document.addEventListener("submit", (e) => {
  const f = e.target;
  if (!f.dataset.form) return;
  e.preventDefault();
  const fd = new FormData(f),
    d = Object.fromEntries(fd);
  forms[f.dataset.form]?.(d, f, fd);
});
function done(msg, path) {
  if (!save()) return;
  if (dialog.open) dialog.close();
  if (path) go(path);
  else render();
  toast(msg);
}
// Keep the reviewed dialog mounted so a note never discards entered values or a signature.
const feedbackLayer = document.createElement("dialog");
feedbackLayer.setAttribute("aria-labelledby", "feedback-dialog-title");
document.body.append(feedbackLayer);
function openFeedbackLayer(title, body) {
  feedbackLayer.innerHTML = dialogContent(title, body, true);
  if (!feedbackLayer.open) feedbackLayer.showModal();
}
actions.closeFeedback = () => feedbackLayer.close();
