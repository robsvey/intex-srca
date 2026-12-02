// Stable field project keys keep published activity attached when an editor renames a profile.
const catalogSeeds = [
  [
    "school",
    "Project overview",
    "School fees",
    "School fee support",
    0,
    "Guadalcanal",
    "Families work with local officers to document school payments and keep children enrolled.",
  ],
  [
    "wash",
    "Project overview",
    "Water and sanitation",
    "Community handwashing stations",
    1,
    "Malaita",
    "Local crews install handwashing stations where communities can maintain them.",
  ],
  [
    "food",
    "Project overview",
    "Food support",
    "Household food support",
    1,
    "Guadalcanal",
    "Field officers record distributions and confirm the number of people reached.",
  ],
  [
    "shelter",
    "Project overview",
    "Shelter repairs",
    "Safer homes",
    1,
    "Malaita",
    "Local crews document repairs and use approved photographs to report progress.",
  ],
  [
    "garden",
    "Business profile",
    "Community gardens",
    "Guadalcanal Growers",
    2,
    "Guadalcanal",
    pages.business[1],
  ],
  [
    "repairs",
    "Business profile",
    "Western repair workshop",
    "Western Repair Workshop",
    2,
    "Western",
    "A sample coastal workshop employs local carpenters to maintain tools and repair market stalls.",
  ],
];
function initWalkthrough() {
  if (db.walkthroughVersion) return;
  for (const [
    id,
    template,
    project,
    title,
    pi,
    province,
    body,
  ] of catalogSeeds) {
    const c =
      id === "garden"
        ? pg("business")
        : { title, body, versions: [{ title, body, date: "2026-11-25" }] };
    Object.assign(c, {
      template,
      project,
      pillar: pillars[pi],
      province,
      start: id === "garden" ? "2026-02-01" : "2026-03-01",
      goal: body,
    });
    if (id === "garden" || id === "repairs")
      Object.assign(c, {
        publicPin: true,
        pinX: id === "garden" ? 39 : 20,
        pinY: id === "garden" ? 59 : 40,
      });
    if (id !== "garden") db.content[id] = c;
  }
  const stories = [
    [
      "fees-update",
      "School fees",
      "A term paid in full",
      "A payment recorded by the field team helped a family complete school registration.",
    ],
    [
      "garden-update",
      "Western repair workshop",
      "Keeping local repair work going",
      "The workshop compared monthly revenue and paid work with its operating costs.",
    ],
  ];
  for (const [id, project, title, body] of stories) {
    const source = "ST-" + id;
    db.entries.push(
      entry(source, "Story", project, "Approved", {
        image: id === "fees-update" ? ASSETS["classroom-detail"] : ASSETS.workshop,
        receipt:
          id === "fees-update"
            ? "Classroom materials.webp"
            : "Carpentry work.webp",
        receiptKind: "photo",
        note: body,
        purpose: "Public story/photo",
        featured: true,
        consents: [
          {
            subject: "Sample adult participant",
            giver: "Sample adult participant",
            date: "2026-11-23",
            purpose: "Public story/photo",
            verified: true,
          },
        ],
      }),
    );
    db.content[id] = {
      title,
      body,
      template: "Field story",
      project,
      source,
      versions: [{ title, body, source, date: today }],
    };
  }
  db.entries.push(
    entry(
      "BZ-098",
      "Monthly business metrics",
      "Community gardens",
      "Approved",
      {
        month: "2026-10",
        date: "2026-10-31",
        revenue: 6800,
        cost: 9900,
        employees: 4,
        hours: 240,
        rate: 8.25,
      },
    ),
    entry(
      "BZ-107",
      "Monthly business metrics",
      "Western repair workshop",
      "Approved",
      {
        province: "Western",
        month: "2026-11",
        date: "2026-11-28",
        revenue: 5400,
        cost: 4900,
        employees: 3,
        hours: 210,
        rate: 8.3,
      },
    ),
    entry(
      "BZ-097",
      "Monthly business metrics",
      "Western repair workshop",
      "Approved",
      {
        province: "Western",
        month: "2026-10",
        date: "2026-10-29",
        revenue: 4200,
        cost: 4950,
        employees: 3,
        hours: 180,
        rate: 8.25,
      },
    ),
    entry("WA-108", "Visit", "Water and sanitation", "Returned", {
      province: "Malaita",
      reason: "Please add the village and confirm the visit date.",
      note: "Maintenance visit.",
    }),
  );
  for (const [id, title, body, template] of [
    [
      "board-chair",
      "Board chair",
      "Oversees board meetings and reviews program and finance reporting. The appointment and biography await SRCA confirmation.",
      "Leadership",
    ],
    [
      "local-office",
      "Honiara program lead",
      "Coordinates the field team, reviews incoming evidence and brings community priorities to the board.",
      "Leadership",
    ],
    [
      "partners-orchard",
      "Orchard Charities",
      "Supports the association’s work. Current partnership activities are subject to client review.",
      "Partner",
    ],
    [
      "legal",
      "Registration and oversight",
      "Solomon Rise & Care Association is registered in the Solomon Islands under the Charitable Trust Act, CT 134 of 2026.",
      "Governance note",
    ],
    [
      "funding",
      "Where the money goes",
      "School fees fund registration. Water and shelter programs purchase supplies and support crews. Business funds cover inputs until revenue can sustain operations.",
      "Governance note",
    ],
    [
      "liaison",
      "Ruth · Sample partnerships contact",
      "Partnerships desk, Honiara office. The desk routes donor, university and business inquiries to the right colleague.",
      "Contact person",
    ],
  ])
    db.content[id] = {
      template,
      title,
      body,
      versions: [{ title, body, date: today }],
    };
  db.opportunityDetails ||= {};
  db.walkthroughVersion = 1;
}
function profiles() {
  return Object.entries(db.content).filter(
    ([, c]) =>
      ["Project overview", "Business profile"].includes(c.template) &&
      c.versions.length &&
      !c.archived,
  );
}
function projectKey(c) {
  return c.project || c.title;
}
function projectUrl(name) {
  const match = profiles().find(([, c]) => projectKey(c) === name);
  return match
    ? match[0] === "business"
      ? "business"
      : "profile/" + match[0]
    : "";
}
function safePublicStory(e) {
  return !!(
    publicRecordActive(e) &&
    e.status === "Approved" &&
    e.purpose === "Public story/photo" &&
    e.receiptKind !== "paper" &&
    !e.withdrawn &&
    e.consents?.length &&
    e.consents.every(
      (c) =>
        !c.withdrawn &&
        c.date &&
        c.giver?.trim() &&
        c.subject?.trim() &&
        (c.verified === true || (c.consented && c.signature)) &&
        (!c.minor || c.guardian?.trim()) &&
        c.purpose === e.purpose,
    )
  );
}
function publicContent(c) {
  return (
    c &&
    (c !== pg("story") || db.storyConsent) &&
    !c.archived &&
    c.versions.length &&
    (c.template !== "Field story" ||
      (safePublicStory(eBy(c.source)) && eBy(c.source).featured))
  );
}
function relatedPages(type, project) {
  return Object.entries(db.content).filter(
    ([, c]) =>
      c.template === type &&
      publicContent(c) &&
      (!project || c.project === project),
  );
}
function directoryRows(type, project) {
  // Pillar pages pair each approved source with its published story and photo.
  if (type === "Field story" && pillarKeys.includes(route[0])) return "";
  return relatedPages(type, project)
    .map(([id, c]) => row(link("profile/" + id, h(c.title)), h(c.body)))
    .join("");
}
function evidenceRows(e, field = false) {
  const label = (en, pi) => (field ? fj(en, pi) : en);
  const values = [
    ["School payment", "amount", "Fee paid (SBD)", "Skul fi (SBD)"],
    ["School payment", "student", "Student reference", "Namba blong student"],
    ["Installation", "station", "Station reference", "Namba blong stesen"],
    ["People served", "people", "People served", "Pipol wea kasem help"],
    ...[
      ["month", "Reporting month", "Manis blong ripote"],
      ["revenue", "Revenue (SBD)", "Selen wea kam insaed"],
      ["cost", "Operating cost (SBD)", "Kost blong bisnis"],
      ["employees", "Employees", "Olketa wokman"],
      ["hours", "Paid hours", "Aoa blong wok"],
    ].map((a) => ["Monthly business metrics", ...a]),
  ];
  return (
    values
      .filter(([k, n]) => e.kind === k && e[n] != null && e[n] !== "")
      .map(([, n, en, pi]) => row(label(en, pi), h(e[n])))
      .join("") +
    [
      ["pillar", "Pillar", "Kaen wok"],
      ["locality", "Locality", "Ples"],
      ["gps", "Location reading", "GPS"],
      ["purpose", "Intended use", "Hao fo iusim"],
      ["paperName", "Private paper backup", "Pepa bakap"],
    ]
      .filter(([n]) => e[n])
      .map(([n, en, pi]) => row(label(en, pi), h(e[n])))
      .join("")
  );
}
function businessReports(c) {
  return approved()
    .filter(
      (e) =>
        e.project === projectKey(c) && e.kind === "Monthly business metrics",
    )
    .sort((a, b) => b.month.localeCompare(a.month));
}
function businessFigures(c) {
  const all = businessReports(c);
  const chosen =
    all.find((e) => e.month === filters["month:" + projectKey(c)]) || all[0];
  if (!chosen)
    return box(
      "Monthly performance",
      empty("The first approved monthly report will appear here."),
    );
  const rate = Number(chosen.rate || 8.32);
  const money = (n) =>
    new Intl.NumberFormat("en", { maximumFractionDigits: 0 }).format(
      n / (db.currency === "USD" ? rate : 1),
    ) +
    " " +
    db.currency;
  const ratio =
    chosen.cost > 0 ? Math.round((100 * chosen.revenue) / chosen.cost) : null;
  return box(
    "Operating cost coverage",
    '<div class="sectionTitle">' +
      select(
        "Reporting month",
        "month",
        all.map((e) => e.month),
        chosen.month,
        'data-filter="month:' + h(projectKey(c)) + '"',
      ) +
      viewSwitch("Display currency", "currency", ["SBD", "USD"], db.currency) +
      '</div><div class="big">' +
      (ratio === null ? "Unavailable" : ratio + "%") +
      '</div>' + (ratio === null
        ? '<p>A positive monthly operating cost is needed to calculate coverage.</p>'
        : '<div class="coverageGauge" role="img" aria-label="Operating cost coverage ' + ratio +
          ' percent. The line marks 100 percent."><span style="width:' +
          Math.min(100, ratio * 100 / Math.max(125, ratio)) +
          '%"></span><i style="left:' + 10000 / Math.max(125, ratio) +
          '%"><b>100%</b></i></div>') +
      '<p>Monthly revenue divided by operating costs. At 100%, revenue covers this month’s operating costs.</p>' +
      row("Revenue", money(chosen.revenue)) +
      row("Operating cost", money(chosen.cost)) +
      row(
        "Employees",
        h(chosen.employees) + " · " + h(chosen.hours) + " paid hours",
      ) +
      row(
        "Illustrative monthly exchange rate",
        "1 USD = " + h(rate) + " SBD · " + h(chosen.month),
      ),
  );
}
function projectDetail(id) {
  const c = pg(id);
  if (!publicContent(c) || !c.template)
    return heading(
      "Public directory",
      "Page unavailable",
      "This item is awaiting publication or has been withdrawn.",
    );
  if (!["Business profile", "Project overview"].includes(c.template)) {
    const back = { "Contact person": ["contact", "contact"], "Governance note": ["accountability", "accountability"] }[c.template] ||
      (c.project ? [projectUrl(c.project) || "work", "project"] : ["about", "association"]);
    return (
      ph(id, c.template) +
      (c.source ? renderAsset("field:" + c.source) : "") +
      '<div class="buttons">' + (c.template === "Contact person" ? link("inquiry/Other", "Write to the partnerships team", "primary") : "") +
      link(back[0], "Back to " + back[1], "secondary") + "</div>"
    );
  }
  const records = approved().filter((e) => e.project === projectKey(c));
  const images = records.filter(
    (e) => e.featured && e.image && safePublicStory(e),
  );
  const businesses = c.template === "Business profile";
  return (
    ph(id, c.template + " · " + (c.province || "Solomon Islands")) +
    box(
      "Profile details",
      row("Program", h(c.pillar || "Community development")) +
        row("Start date", h(c.start || "Awaiting confirmation")) +
        row("Purpose", h(c.goal || c.body)),
    ) +
    (businesses ? businessFigures(c) : "") +
    box(
      "Approved activity",
      records
        .filter((e) => e.kind !== "Story")
        .map((e) =>
          row(
            h(e.kind),
            h(e.province + " · " + e.date),
            e.kind === "People served"
              ? h(e.people) + " people"
              : e.kind === "Installation"
                ? "Station recorded"
                : e.kind === "School payment"
                  ? "Fee payment verified"
                  : "",
          ),
        )
        .join("") || empty("No approved visits in this sample."),
    ) +
    box(
      "Field stories and photographs",
      (id === "wash" && db.storyConsent ? publicStories() : "") +
        directoryRows("Field story", projectKey(c)) +
        images.map((e) => renderAsset("field:" + e.id)).join("") ||
        empty("No photographs or stories cleared for this profile."),
    ) +
    link(
      businesses ? "inquiry/Business" : "inquiry/Other",
      "Discuss a partnership",
      "primary",
    )
  );
}
function mediaChoices() {
  return [
    "Default",
    "No image",
    ...(db.storyConsent ? ["Approved handwashing station"] : []),
    ...approved()
      .filter((e) => e.image && e.featured && safePublicStory(e))
      .map((e) => "field:" + e.id),
  ];
}
function renderAsset(value) {
  if (value === "Approved handwashing station" && db.storyConsent)
    return img("sink", "Approved handwashing station", "editorPhoto");
  const e = value?.startsWith("field:") && eBy(value.slice(6));
  return e?.featured && e.image && safePublicStory(e)
    ? '<img class="editorPhoto" src="' +
        h(e.image) +
        '" alt="' +
        h(e.note || "Approved project photograph") +
        '">'
    : "";
}
function templateSummary(d) {
  return [
    ["Province", d.province],
    ["Program goal", d.goal],
    ["Start date", d.start],
    ["Approved source", d.source],
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => row(k, h(v)))
    .join("");
}
function countryField() {
  return (
    '<label>Country / state<select name="country" id="inquiryCountry" required><option value="">Choose country</option>' +
    opts([
      "Solomon Islands",
      "United States",
      "Australia",
      "New Zealand",
      "Canada",
      "United Kingdom",
      "Other country or territory",
    ]) +
    '</select></label><div id="inquiryRegion"></div>'
  );
}
function setupCountry() {
  const el = document.querySelector("#inquiryCountry");
  if (!el) return;
  el.onchange = () => {
    const host = document.querySelector("#inquiryRegion");
    host.innerHTML =
      el.value === "United States"
        ? select(
            "State or territory",
            "region",
            "Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|District of Columbia|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming|Territory / other|Prefer not to say".split(
              "|",
            ),
            "Prefer not to say",
          )
        : el.value === "Other country or territory"
          ? input("Country or territory", "countryOther", "", "text", true)
          : "";
  };
}
function translateFieldControls() {
  if (route[0] !== "field" || db.lang !== "Pijin") return;
  const names = {
    "School fees": "Skul fi",
    "Water and sanitation": "Wata an klin ples",
    "Food support": "Help long kaikai",
    "Community gardens": "Gaden blong komuniti",
    Education: "Skul",
    "Basic Human Needs": "Wata, haos an kaikai",
    "Job Creation": "Wok fo pipol",
    "Private evidence": "Pruf fo ofis nomoa",
    "Public story/photo": "Stori o foto fo pablik",
    "Paper consent form": "Pepa blong pamis",
    "Province only": "Provins nomoa",
    "Other locality": "Nara ples",
  };
  for (const o of document.querySelectorAll(".fieldwrap select option"))
    if (names[o.textContent]) {
      const v = o.value;
      o.value = v;
      o.textContent = names[o.textContent];
    }
}
function publicPins() {
  return profiles()
    .filter(
      ([id, c]) =>
        c.template === "Business profile" &&
        c.publicPin &&
        approved().some((e) => e.project === projectKey(c)),
    )
    .map(
      ([id, c]) =>
        '<a class="mapPin shop" aria-label="' + h(c.title + " business site") +
        '" title="' + h(c.title) + '" style="left:' +
        Number(c.pinX) +
        "%;top:" +
        Number(c.pinY) +
        '%" href="#' +
        (id === "business" ? "business" : "profile/" + h(id)) +
        '">' +
        '<span aria-hidden="true"></span></a>',
    )
    .join("");
}
function fundingNote() {
  const c = pg("funding");
  return publicContent(c)
    ? box(
        c.title,
        "<p>" +
          h(c.body) +
          "</p>" +
          '<p class="allocationCaption">Illustrative allocation · SBD 10,000</p>' +
          '<dl class="allocationList"><div><dt>Education</dt><dd>4,000</dd></div><div><dt>Water, shelter and food</dt><dd>3,500</dd></div><div><dt>Local enterprise</dt><dd>2,500</dd></div></dl>' +
          link("profile/funding", "Read funding policy", "textLink"),
      )
    : "";
}
