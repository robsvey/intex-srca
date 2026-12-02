// Sample approvals mirror the seeded walkthrough. User-created entries keep their own timestamps.
const proofSampleLifecycle = {
  "ED-101": ["2026-11-24", "2026-11-25"],
  "WA-102": ["2026-11-24", "2026-11-26"],
  "FO-104": ["2026-11-24", "2026-11-26"],
  "BZ-103": ["2026-11-27", "2026-11-28"],
  "BZ-107": ["2026-11-29", "2026-11-30"],
  "BZ-098": ["2026-11-01", "2026-11-02"],
  "BZ-097": ["2026-10-30", "2026-10-31"],
  "ST-fees-update": ["2026-11-24", "2026-11-25"],
  "ST-garden-update": ["2026-11-24", "2026-11-25"],
};
const proofTypes = {
  "School payment": ["education", "School fee payment verified"],
  Installation: ["water", "Wash station installed"],
  "Monthly business metrics": ["jobs", "Monthly employment report checked"],
  "People served": ["community", "Community distribution verified"],
  Visit: ["community", "Community visit recorded"],
  Story: ["community", "Field story cleared for publication"],
};
const proofPrograms = {
  education: { title: "Education", label: "Students supported", unit: "Students", photo: "classroom-detail", alt: "Sunlight through the wire-mesh window of a Solomon Islands classroom", headline: "Keeping children in the classroom", copy: "A fee receipt connects a school payment to a student. The team counts each supported student once, even when a family receives help with several installments.", extra: ["Schools reached", "Terms supported"] },
  water: { title: "Clean water", label: "Wash stations installed", unit: "Wash stations", photo: "wash-detail", alt: "A pink wash basin and white buckets outdoors", headline: "Bringing clean water closer to home", copy: "A field officer documents each installation. A station’s identifier lets the reviewer distinguish a newly installed station from a return visit for maintenance.", extra: ["Households served", "Maintenance visits"] },
  jobs: { title: "Jobs", label: "Local employees", unit: "Local jobs", photo: "enterprise-detail", alt: "A small blue building with a red roof and raised wooden veranda", headline: "A job first. Skills that stay.", copy: "Each business reports how many people it employs that month. The total uses the latest approved month for each business, so the same jobs are not counted again every month.", extra: ["Training completions", "New businesses"] },
};
function proofDate(value) {
  if (!value) return "";
  const time = new Date(value);
  return Number.isFinite(time.valueOf()) ? time.toISOString().slice(0, 10) : "";
}
function proofDisplayDate(value) {
  return value ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(value)) : "Approval date unavailable";
}
function proofEligible(e) {
  return e.status === "Approved" && publicRecordActive(e) && !e.withdrawn_at && provinces.includes(e.province) && Object.hasOwn(proofTypes, e.kind) &&
    (e.kind !== "Story" || (e.featured && safePublicStory(e)));
}
function proofRecordProjection(e) {
  const fixture = proofSampleLifecycle[e.id];
  const reviewed = proofDate(e.reviewedAt || e.approvedAt || e.reviewed_at || fixture?.[1]);
  const [program, what] = proofTypes[e.kind];
  return {
    id: e.id, program, what, province: e.province, reviewed,
    recorded: proofDate(e.date), synced: proofDate(e.syncedAt || e.received || fixture?.[0]),
    offline: e.recordedOffline === true || (!!fixture && e.recordedOffline == null),
    photos: e.image && e.receiptKind !== "paper" ? 1 : 0,
    publicMedia: !!(e.image && safePublicStory(e)),
    reviewer: ["Admin", "Editor"].includes(e.reviewerRole) ? e.reviewerRole : "Staff reviewer",
  };
}
function proofEligibleEntries() {
  return db.entries.filter(e => proofEligible(e) && proofDate(e.date).startsWith(today.slice(0, 4)));
}
function proofRecords() {
  return proofEligibleEntries().map(proofRecordProjection)
    .sort((a, b) => b.reviewed.localeCompare(a.reviewed) || b.recorded.localeCompare(a.recorded) || a.id.localeCompare(b.id));
}
// Approval dates order the log. The business reporting month determines the latest headcount.
function proofContributions(entries) {
  const students = new Set(), stations = new Set(), businesses = new Set();
  const selected = [];
  const sorted = [...entries].sort((a, b) =>
    (b.month || "").localeCompare(a.month || "") || (proofRecordProjection(b).reviewed || "").localeCompare(proofRecordProjection(a).reviewed || ""));
  for (const e of sorted) {
    const { program } = proofRecordProjection(e);
    if (program === "education" && e.student && !students.has(e.student)) {
      students.add(e.student);
      selected.push({ e, program, amount: 1 });
    } else if (program === "water") {
      const station = String(e.station || e.id).trim().toUpperCase();
      if (!stations.has(station)) {
        stations.add(station);
        selected.push({ e, program, amount: 1 });
      }
    } else if (program === "jobs" && e.project && !businesses.has(e.project)) {
      const employees = Number(e.employees);
      if (e.employees != null && Number.isFinite(employees) && employees >= 0) {
        businesses.add(e.project);
        selected.push({ e, program, amount: employees });
      }
    }
  }
  return selected;
}
function proofTotals(province) {
  const totals = { education: 0, water: 0, jobs: 0 };
  for (const { e, program, amount } of proofContributions(proofEligibleEntries())) {
    if (!province || e.province === province) totals[program] += amount;
  }
  return totals;
}
function proofPlaces() {
  const records = proofRecords();
  return [...new Set(records.map(r => r.province))].sort().map(province => ({
    province, ...proofTotals(province), asOf: proofDisplayDate(records.find(r => r.province === province)?.reviewed),
  }));
}
function proofSource(program) {
  const ids = new Set(proofContributions(proofEligibleEntries()).filter(r => r.program === program).map(r => r.e.id));
  return proofRecords().find(r => ids.has(r.id));
}
function proofAsOf(program) {
  const source = program ? proofSource(program) : proofRecords()[0];
  return source ? proofDisplayDate(source.reviewed) : "Awaiting approved records";
}
function proofStamp(program) {
  const source = proofSource(program);
  if (!source) return '<span class="proofPending">Awaiting approved records</span>';
  return btn("proofJourney", h("Field record · " + (source.reviewed ? "Approved " + proofDisplayDate(source.reviewed) : "Approval date unavailable")), "field-stamp proofStamp", source.id);
}
function proofRelative(date) {
  if (!date) return "Date unavailable";
  const age = Math.floor((new Date().setUTCHours(0,0,0,0) - Date.parse(date)) / 86400000);
  if (age < 0 || age > 31) return proofDisplayDate(date);
  return age === 0 ? "Today" : age === 1 ? "Yesterday" : age + " days ago";
}
function proofLog({ absolute = false, interactive = true, light = false } = {}) {
  const records = proofRecords().slice(0, 8);
  return '<section class="field-log proofLog' + (light ? ' field-log--light' : '') + '" aria-label="Latest approved sample field records"><div class="field-log__title">Live field log</div><ul class="field-log__list">' +
    (records.map(r => '<li class="field-log__item" data-program="' + ({ education:"edu", water:"wat", jobs:"job", community:"community" }[r.program]) + '">' +
      '<span class="field-log__meta">' + h(r.province) + ' · ' + h(absolute ? proofDisplayDate(r.reviewed) : proofRelative(r.reviewed)) + '</span>' +
      (interactive ? btn("proofJourney", h(r.what), "field-log__what", r.id) : '<span class="field-log__what">' + h(r.what) + '</span>') + '</li>').join("") ||
      '<li class="field-log__item">Awaiting the first approved field record.</li>') + '</ul></section>';
}
actions.proofJourney = id => {
  const r = proofRecords().find(x => x.id === id);
  if (!r) return modal("Field record unavailable", "<p>This record is no longer available for public reporting.</p>");
  const timeline = [
    [r.offline ? "Recorded offline" : "Recorded on site", r.recorded ? proofDisplayDate(r.recorded) + " · " + r.province : r.province, r.offline ? "The officer saved the entry on the device without a connection." : "The officer documented the work during a field visit."],
    ["Synced", r.synced ? proofDisplayDate(r.synced) : "Sync date unavailable", r.photos ? (r.publicMedia ? "One photo is cleared for public use." : "One photo is held with the record. Its contents stay private.") : "The record reached the office. No public photo accompanies this entry."],
    ["Checked", r.reviewer + " · " + proofDisplayDate(r.reviewed), "Staff approved this entry for reporting."],
    ["Counted", proofPrograms[r.program]?.title || "Community activity", r.program === "community" ? "This entry appears in the public field log." : "This entry is part of the approved reporting history. Headcounts use the latest month, and student and station totals count each identifier once."],
  ];
  return modal("How this number got here", '<p class="proofIntroNote">Sample field record · ' + h(r.province) + '</p><h3>' + h(r.what) + '</h3><ol class="proofJourney">' +
    timeline.map(([step, meta, text]) => '<li><h4>' + h(step) + '</h4><strong>' + h(meta) + '</strong><p>' + h(text) + '</p></li>').join("") + '</ol>');
};
const impactPhoto = (key, alt, eager = false) => brandImage(key, alt, { eager, sizes: "(max-width: 740px) 100vw, 60vw" });
const chapter = (n, title) => '<p class="proofChapter"><span>' + h(n) + '</span> ' + h(title) + '</p>';
function reportStats() {
  const totals = proofTotals();
  return '<div class="proofHeroStats">' + Object.entries(proofPrograms).map(([id, program]) =>
    '<div><div class="proofTotal" data-count="' + totals[id] + '">' + totals[id] + '</div><b>' + h(program.label) + '</b>' + proofStamp(id) + '</div>').join("") + '</div>';
}
function reportStories() {
  const totals = proofTotals();
  return Object.entries(proofPrograms).map(([id, p]) => '<article class="proofStory"><div class="proofStoryPhoto">' + impactPhoto(p.photo,p.alt) +
    '</div><div class="proofStoryText"><small>' + h(p.title) + '</small><h3>' + h(p.headline) + '</h3><dl class="proofStoryStats">' +
    [[p.label, totals[id]], ...p.extra.map(label => [label, "—"])].map(([label, value]) => '<div><dt>' + h(label) + '</dt><dd>' + value + '</dd></div>').join("") + '</dl>' +
    proofStamp(id) + '<p>' + h(p.copy) + '</p><p class="proofNext"><strong>Next year</strong> Priorities await local team confirmation.</p></div></article>').join("");
}
let reportProgram = "", reportProvince = "";
function reportMap() {
  const places = proofPlaces().filter(p => !reportProgram || p[reportProgram] > 0);
  const selected = places.find(p => p.province === reportProvince) || places[0];
  const opts = [["", "All programs"], ...Object.entries(proofPrograms).map(([key, p]) => [key, p.title])];
  return '<div class="proofFilter" role="group" aria-label="Filter impact map by program">' +
    opts.map(([key, label]) => '<button type="button" data-act="reportFilter" data-value="' + key + '" aria-pressed="' + (key === reportProgram) + '">' + h(label) + '</button>').join("") +
    '</div><div class="proofMapGrid"><div class="proofGraphic">' + nightMapGraphic({ places, selected: selected?.province || "", action: "reportSelect", light: true, program: reportProgram }) +
    '<p>Locations are grouped by province to protect households.</p></div><div class="proofSide">' +
    (selected ? '<small>Selected province</small><h3>' + h(selected.province) + '</h3><p class="proofPlaceDate">Approved sample · ' + h(selected.asOf) + '</p><dl class="proofPlaceStats">' +
      Object.entries(proofPrograms).map(([key, p]) => '<div><dt>' + h(p.unit) + '</dt><dd>' + selected[key] + '</dd></div>').join("") + '</dl>' : '<p>No approved sample activity for this filter.</p>') +
    '<h4>All places</h4><div class="proofPlaceList">' + places.map(p => '<button type="button" data-act="reportSelect" data-value="' + h(p.province) + '" aria-pressed="' + (p === selected) + '">' + h(p.province) + '</button>').join("") + '</div></div></div>';
}
function updateReportMap(action, value) {
  const target = document.querySelector("#proofMapInner");
  if (!target) return;
  const source = document.activeElement?.closest(".proofPlaceList") ? ".proofPlaceList button" : "button";
  target.innerHTML = reportMap();
  [...target.querySelectorAll(source)].find(b => b.dataset.act === action && b.dataset.value === value)?.focus({ preventScroll: true });
}
actions.reportFilter = key => {
  reportProgram = Object.hasOwn(proofPrograms, key) ? key : "";
  updateReportMap("reportFilter", reportProgram);
};
actions.reportSelect = name => {
  if (!provinces.includes(name)) return;
  reportProvince = name;
  updateReportMap("reportSelect", name);
};
actions.reportScroll = () => document.querySelector("#proofMapTitle")?.scrollIntoView({ block: "start" });
function reportGallery() {
  const photos = [
    ["village-path", "Thatched roof beside palm fronds", "Village homes"], ["classroom-detail", "Wire-mesh window in a classroom", "In the classroom"],
    ["wash-detail", "Bright wash basins and buckets outdoors", "Water for daily use"], ["shore-detail", "Detail of the Solomon Islands shore", "Along the coast"],
    ["enterprise-detail", "Small blue building with a raised veranda", "Local livelihoods"], ["school", "School buildings in Honiara", "School grounds"],
  ];
  return '<div class="proofGallery">' + photos.map(([key, alt, label]) => '<figure>' + impactPhoto(key, alt) + '<figcaption>' + h(label) + '</figcaption></figure>').join("") + '</div>';
}
function impactMount(requestedProvince) {
  requestAnimationFrame(() => {
    const scene = document.querySelector(".proofReport");
    if (!scene) return;
    if (requestedProvince) document.querySelector("#proofMapTitle")?.scrollIntoView({ block: "start" });
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const counters = scene.querySelectorAll("[data-count]");
    const start = performance.now();
    const tick = clock => {
      if (!scene.isConnected) return;
      const t = Math.min(1, (clock - start) / 550);
      counters.forEach(el => el.textContent = Math.round(Number(el.dataset.count) * t));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
donorImpact = function () {
  const requestedProvince = provinces.includes(route[1]) ? route[1] : "";
  if (requestedProvince) reportProvince = requestedProvince;
  reportProgram = "";
  impactMount(requestedProvince || route[1] === "map");
  const page = pg("impact");
  const hero = page.asset && page.asset !== "Default" ? renderAsset(page.asset) : impactPhoto("malaita", "Coastal homes on stilts along the shores of Malaita", true);
  const customTitle = page.title !== pages.impact[0], customBody = page.body !== pages.impact[1];
  return '<article class="proofReport"><header class="proofOpening">' + hero + '<div class="proofReportWrap"><div class="proofOpeningCopy"><small>Solomon Islands · Impact report</small><h1>' + (customTitle ? h(page.title) : 'Every number<br>has a name.') + '</h1><p>' + (customBody ? h(page.body) : 'Follow the work from a field officer’s phone to a result you can trace. This edition draws on approved sample records.') + '</p>' +
    btn("reportScroll", "Explore the map ↓", "proofOpeningLink") + '</div>' + reportStats() + '</div></header>' +
    '<div class="proofReportWrap proofLetter">' + chapter("01", "Letter from Honiara") + '<div><h2>A letter from the local team</h2><p>Space for the team’s account of the year in their own words.</p><span class="proofPending">Letter and signer awaiting confirmation</span></div></div>' +
    '<section class="proofPaper"><div class="proofReportWrap">' + chapter("02", "Program stories") + '<h2>What your support built</h2><p class="proofLead">Approved sample results through ' + h(proofAsOf()) + '. Additional measures appear when the team confirms them.</p>' + reportStories() + '</div></section>' +
    '<section class="proofMapSection"><div class="proofReportWrap">' + chapter("03", "The map") + '<h2 id="proofMapTitle" tabindex="-1">Where your support goes</h2><p>Explore the places behind the approved field records.</p><div id="proofMapInner">' + reportMap() + '</div>' + proofLog({light:true}) + '</div></section>' +
    '<section class="proofReportWrap proofGalleryChapter">' + chapter("04", "The field collection") + '<h2>Faces, not just figures</h2><p>Places and details from the islands. Portraits appear here once public-use consent is confirmed.</p>' + reportGallery() + '</section>' +
    '<section class="proofReportWrap proofVoices">' + chapter("05", "From the field") + '<h2>In their own words</h2><div class="proofQuoteGrid">' +
    ["Family perspective","Field team perspective","Community partner perspective"].map(t => '<div><h3>' + t + '</h3><p>Awaiting a cleared quotation.</p></div>').join("") + '</div></section>' +
    '<section class="proofPaper"><div class="proofReportWrap">' + chapter("06", "Accountability") + '<h2>How we know these numbers are real</h2><div class="proofMethod">' +
    [["Recorded on site", "The field officer records the visit and keeps supporting evidence on the device until it can sync."], ["Checked by our team", "Staff review the evidence and resolve conflicting or duplicate entries."], ["Shown here", "Approved records feed public totals. Personal stories and photos require separate permission."]].map(([name, desc]) => '<div><h3>' + name + '</h3><p>' + desc + '</p></div>').join("") +
    '</div>' + link("accountability", "Read the accountability report →", "textLink") + '</div></section>' +
    '<section class="proofClosing"><div><h2>The report ends.<br>The work doesn’t.</h2>' + link("inquiry/Donor", "Talk to us about giving", "primary") + '</div>' + impactPhoto("village-path", "Palm fronds beside a thatched village roof") + '</section></article>';
};
