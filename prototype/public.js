const pillarKeys = ["education", "water", "jobs"];
const publicLinks = [
  ["about", "About"],
  ["work", "Our Work"],
  ["impact", "Impact report"],
  ["businesses", "Our Businesses"],
  ["accountability", "Accountability"],
];
const publicPhotos = {
  home: {
    key: "malaita", width: 960, height: 600,
    alt: "Sunlit homes on stilts and wooden canoes along the blue waters of Malaita",
    caption: "Coastal homes, Malaita · 2012",
    credit: "Leocadio Sebastian", license: "CC BY 2.0",
    source: "Malaita,_Solomon_Island_(22673161764).jpg",
  },
  about: {
    key: "biche", width: 900, height: 600,
    alt: "A paddler crosses choppy water in a wooden canoe near Biche Village",
    caption: "Biche Village, Western Province · 2012",
    credit: "Yvonne Green / DFAT", license: "CC BY 2.0",
    source: "Canoeing_at_Biche_Village,_Western_Province,_Solomon_Islands,_2012._Photo-_Yvonne_Green_-_DFAT_(12784108144).jpg",
  },
  education: {
    key: "school", width: 900, height: 600,
    alt: "Blue and yellow school buildings facing a courtyard in Honiara",
    caption: "St. John’s School, Honiara · 2019",
    credit: "Torbenbrinker", license: "CC BY-SA 4.0", source: "Honiara_School.jpg",
  },
  water: {
    key: "rainwater", width: 900, height: 600,
    alt: "A water tank with a tap on a concrete base, beside banana trees",
    caption: "Water storage tank · SRCA field collection",
  },
  jobs: {
    key: "market", width: 900, height: 600,
    alt: "A vendor sorting tomatoes into a metal bowl at Honiara Central Market",
    caption: "Honiara Central Market · 2013",
    credit: "Irene Scott / AusAID, via the Australian Department of Foreign Affairs and Trade",
    license: "CC BY 2.0", source: "Portrait_of_a_woman_at_Honiara_Central_Market_selling_Tomatoes._(10714202244).jpg",
  },
};
function publicPhoto(id, placement, owner = id) {
  const choice = pg(owner).asset;
  const photo = publicPhotos[id];
  const isDefault = !choice || choice === "Default";
  const isCard = placement === "card";
  const sizes = isCard ? "(max-width: 720px) calc(100vw - 34px), (max-width: 1264px) 30vw, 386px" :
    "(max-width: 720px) calc(100vw - 32px), (max-width: 1264px) 47vw, 580px";
  const small = ASSETS[photo.key + "-small"];
  const sources = lowDataConnection() ? `src="${small}"` :
    `src="${small}" srcset="${small} 480w, ${ASSETS[photo.key]} ${photo.width}w" sizes="${sizes}"`;
  const image = isDefault
    ? `<img width="${photo.width}" height="${photo.height}" ${sources} ${isCard ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async" alt="${h(photo.alt)}">`
    : renderAsset(choice);
  if (!image) return "";
  if (isCard) return `<div class="pillarPhoto">${image}</div>`;
  return `<figure class="programPhoto">${image}${isDefault ? `<figcaption>${h(photo.caption)}</figcaption>` : ""}</figure>`;
}
function photoCredits() {
  return heading("About", "Photo credits", "These photographs show places and everyday work in the Solomon Islands. Field stories and project results are identified separately.") +
    Object.values(publicPhotos).filter(photo => photo.source).map(photo => {
      const licenseUrl = photo.license === "CC BY-SA 4.0" ? "by-sa/4.0" : "by/2.0";
      return box(photo.caption, `<p>${h(photo.credit)}. Cropped and optimized for display. This version is available under the same license.</p><div class="photoSourceLinks"><a href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(photo.source)}">Original photograph</a><a href="https://creativecommons.org/licenses/${licenseUrl}/">${h(photo.license)}</a></div>`);
    }).join("") +
    box("SRCA field collection", "<p>The water tank, handwashing station and sample field images come from the materials SRCA shared for this team review.</p>");
}
function pubHeader() {
  return `<header class="pubhead"><div class="wrap">${link("home", logo())}<nav class="wideNav" aria-label="Main navigation">${publicLinks.map(([p, n]) => link(p, n, route[0] === p ? "active" : "")).join("")}</nav>${link("inquiry/Donor", '<span>Support<span class="partnerSuffix"> our work</span></span>', "primary partnerNav")}${btn("menu", icon("menu") + '<span class="sr">Menu</span>', "mobileMenu")}</div></header>`;
}
actions.menu = () =>
  modal(
    "Explore SRCA",
    '<div class="donorMenu">' + [
      ["Who we are", [["about", "Our story and team"], ["accountability", "Governance and reports"]]],
      ["Our work", [["work", "All programs"], ...pillarKeys.map(id => [id, pg(id).title]), ["businesses", "Community businesses"]]],
      ["Impact", [["impact", "Impact report"], ["map", "Impact map"]]],
      ["Get involved", [["inquiry/Donor", "Support our work"], ["partner", "Partner with us"], ["board", "University projects"], ["contact", "Contact"]]],
    ].map(([group, links]) => '<section><h3>' + group + '</h3>' + subnav(links.map(([id, name]) => [id, h(name)])) + '</section>').join("") + '</div>',
  );
function strip() {
  const live = db.time !== "Historical snapshot";
  const counts = live ? metrics() : ["977", "105", "110", "65"];
  const names = live
    ? metricNames
    : [
        "Children supported with school fees",
        "WASH stations built",
        "Local employees",
        "Widows and single mothers receiving food support",
      ];
  return `<section class="strip"><div class="wrap"><div class="stripTitle"><div class="stripSwitch" role="group" aria-label="Reporting period">${["Approved sample", "Historical snapshot"].map((n, i) => `<button type="button" data-act="setPeriod" data-value="${n}" aria-pressed="${live === (i === 0)}" class="${live === (i === 0) ? "active" : ""}">${n}</button>`).join("")}</div><span>${live ? "As of 1 December 2026" : "Founder-reported · November 2026"}</span></div><div class="stats">${counts.map((v, i) => `<div><b>${v}</b><span>${names[i]}</span></div>`).join("")}</div></div></section>`;
}
actions.setPeriod = (v) => {
  db.time = v;
  save();
  render();
};
function pillarCards() {
  const counts = metrics();
  const labels = [
    ["student supported", "students supported"],
    ["station installed", "stations installed"],
    ["local employee", "local employees"],
  ];
  return `<p class="muted">Figures below come from approved sample records through 1 December 2026.</p><div class="grid3 pillars">${pillarKeys.map((id, i) => link(id, publicPhoto(id, "card") + `<div class="pillarCopy"><h3>${h(pg(id).title)}</h3><p>${h(pg(id).body)}</p><div class="cardfoot">${counts[i]} ${labels[i][Number(counts[i]) === 1 ? 0 : 1]}</div></div>`, "card p" + i)).join("")}</div>`;
}
function pubHome() {
  return '<div class="homeIntro">' + donorIntro("home", "home", "Solomon Islands · Community development",
    link("impact", "See our impact", "primary") + link("inquiry/Donor", "Support our work", "secondary")) + '</div>' +
    strip() + '<div class="wrap donorHome">' + givingExamples() +
    '<section class="donorReportWork"><div class="donorSectionHead"><h2>Our work</h2>' +
    link("map", "View impact map", "textLink") + '</div>' + pillarCards() + '</section></div>';
}
function numbers() {
  return `<div class="stats light">${metrics()
    .map((v, i) => `<div><b>${v}</b>${metricNames[i]}</div>`)
    .join(
      "",
    )}</div><p class="muted">Approved sample records through 1 December 2026.</p>`;
}
function publicStories() {
  return db.storyConsent
    ? `<article class="feature">${stationStoryPhoto()}<div><small>Field story · illustrative</small><h2>${h(pg("story").title)}</h2><p>${h(pg("story").body)}</p>${link("story", "Read field story", "textLink")}</div></article>`
    : "";
}
const publicGeo = () =>
  approved().filter(
    (e) =>
      (e.kind !== "Story" || (safePublicStory(e) && e.featured)) &&
      [
        "Installation",
        "School payment",
        "Monthly business metrics",
        "People served",
        "Visit",
        "Story",
      ].includes(e.kind),
  );
function stationStoryPhoto(cl = "") {
  const choice = pg("story").asset;
  if (choice && choice !== "Default") return renderAsset(choice);
  return img("sink", "Completed concrete handwashing sink", cl);
}
function lowDataConnection() {
  const connection = navigator.connection;
  return connection?.saveData || ["slow-2g", "2g", "3g"].includes(connection?.effectiveType);
}
function mapPage() {
  const records = publicGeo(),
    provs = [...new Set(records.map((e) => e.province))];
  if (!db.mapPreference && lowDataConnection()) db.mapMode = "Province list";
  const markers = [...new Set(records.filter(e =>
    !profiles().some(([, c]) => c.template === "Business profile" && c.project === e.project)
  ).map(e => e.province))];
  const pinXY = {
    Guadalcanal: [38, 52],
    Malaita: [44, 42],
    Western: [19, 31],
    Central: [37, 45],
    Choiseul: [15, 20],
    Isabel: [31, 33],
    "Makira-Ulawa": [53, 65],
    "Rennell and Bellona": [40, 77],
    Temotu: [88, 65],
  };
  return (
    ph("map", "Our work") +
    `<div class="mapTools">${viewSwitch("Impact map view", "mapmode", ["Map", "Province list"], db.mapMode)}${btn("mapfail", "Try unavailable map", "plain")}</div>` +
    (db.mapMode === "Map"
      ? `<figure class="publicMap"><div class="mapbox"><img data-province-map src="${ASSETS.islands}" width="1050" height="550" alt="Outline map of the Solomon Islands">${markers.map((p) => `<button data-act="province" data-value="${h(p)}" aria-label="${h(p)} province activity" title="${h(p)} province activity" class="mapPin region" style="left:${(pinXY[p] || [40, 50])[0]}%;top:${(pinXY[p] || [40, 50])[1]}%"><span aria-hidden="true"></span></button>`).join("")}${publicPins()}</div><figcaption><span><i class="haloKey"></i> Province activity</span><span><i class="businessKey"></i> Business site</span></figcaption></figure><p class="muted">Education and household records are grouped by province. Business markers identify sample public sites.</p>`
      : '<p class="muted">Browse the same approved activity by province, without loading the map.</p>') +
    (provs.map((p) => box(p, provinceRows(p))).join("") || empty("No approved locations to show yet."))
  );
}
function provinceRows(p) {
  return [
    ...new Set(
      publicGeo()
        .filter((e) => e.province === p)
        .map((e) => e.project),
    ),
  ]
    .map((name) => {
      const dest = projectUrl(name);
      const records = publicGeo().filter(
        (e) => e.province === p && e.project === name,
      );
      const pic = records.find(
        (e) => e.image && e.featured && safePublicStory(e),
      );
      const photo = pic ? renderAsset("field:" + pic.id) :
        (name === "Water and sanitation" && records.some(e => e.kind === "Installation") && db.storyConsent
          ? stationStoryPhoto("editorPhoto") : "");
      return row(
        h(name),
        h(
          records.length +
            " approved entries · through " +
            records
              .map((e) => e.date)
              .sort()
              .at(-1),
        ) + photo,
        dest ? link(dest, "Project details", "textLink") : "",
      );
    })
    .join("");
}
actions.province = (p) => modal(p, provinceRows(p));
actions.mapmode = (v) => {
  db.mapMode = v;
  db.mapPreference = true;
  save();
  render();
};
actions.mapfail = () => {
  if (route[0] !== "map") return;
  db.mapMode = "Province list";
  done("Map unavailable. Showing the province list.");
};
document.addEventListener("error", (event) => {
  if (event.target?.hasAttribute?.("data-province-map")) actions.mapfail();
}, true);
function businessPage() {
  return projectDetail("business");
}
actions.currency = (v) => {
  db.currency = v;
  save();
  render();
};
function partnerCards() {
  return `<div class="grid3 partnerCards">${[
    ["Donor", "Donors", "Discuss giving and request information."],
    [
      "University",
      "Universities",
      "Explore projects and research partnerships.",
    ],
    ["Business", "Businesses & NGOs", "Share expertise, services or supplies."],
  ]
    .map(([type, n, s]) =>
      link(
        "inquiry/" + type,
        `<h2>${n}</h2><p>${s}</p><span class="textLink">Get in touch</span>`,
        "card",
      ),
    )
    .join("")}</div>`;
}
const groupChecks = (label, name, items) =>
  `<fieldset><legend>${label}</legend><div class="checks">${items.map((x) => `<label class="check"><input name="${name}" type="checkbox" value="${h(x)}">${h(x)}</label>`).join("")}</div></fieldset>`;
function inquiryForm(title = "") {
  const selected = types.includes(route[1]) ? route[1] : "Other";
  const identity = ["University", "Business", "Institutional funder"].includes(selected) ? "Organization" : "Individual";
  return `<form class="box form" data-form="inquiry">
    ${title ? `<h2 id="write-to-team">${h(title)}</h2>` : ""}
    <fieldset class="formSection"><legend>Your details</legend>
      <div class="formStack">
        <div class="pair">${input("Name", "name", "", "text", true, 'autocomplete="name"')}${input("Email", "email", "", "email", true, 'autocomplete="email"')}</div>
        <div class="pair">${input("Phone (optional)", "phone", "", "tel", false, 'autocomplete="tel"')}${countryField()}</div>
        ${select("Submitting as", "identity", ["Individual", "Organization"], identity, 'id="identity"')}
        <div id="orgFields">${identity === "Organization" ? input("Organization and role", "org", "", "text", true) : ""}</div>
      </div>
    </fieldset>
    <fieldset class="formSection"><legend>Your inquiry</legend>
      <div class="formStack">
        ${select("Inquiry type", "type", types, selected, 'id="inquiryType"')}<div id="inqConditional"></div>
        ${groupChecks("Pillars of interest", "pillar", pillars)}
        ${groupChecks("Type of support", "support", ["Funding", "Student projects", "Mentoring", "Expertise", "In-kind"])}
        ${area("Message", "message", "", true)}
      </div>
    </fieldset>
    <div class="inquiryConsent">${check("I agree to be contacted about this inquiry.", "contactConsent", true)}${check("Send me the newsletter.", "newsletter")}</div>
    <div class="trap" aria-hidden="true"><label>Leave blank<input name="website" tabindex="-1" autocomplete="off"></label></div>
    <div class="formActions">${submit("Submit inquiry")}</div>
  </form>`;
}
function inquiryPage() {
  return heading("Get involved", "Start a conversation", "The partnerships team will follow up personally.") + inquiryForm();
}
function inquiryCondition() {
  const t = document.querySelector("#inquiryType"),
    dst = document.querySelector("#inqConditional");
  if (!t) return;
  dst.innerHTML = ["Donor", "Institutional funder"].includes(t.value)
    ? `<div class="callout">SRCA is a registered NGO in the Solomon Islands. A US team member will follow up personally about giving options and US tax questions.</div>${select("Giving range (USD)", "giving", ["Prefer to discuss", "Under $1,000", "$1,000–$10,000", "Over $10,000"])}`
    : t.value === "University"
      ? input("University and program", "university", "", "text", true)
      : "";
}
forms.inquiry = (d, f, fd) => {
  const missing = ["pillar", "support"].find(name => !fd.getAll(name).length);
  if (missing) {
    const first = f.elements[missing][0];
    first.setCustomValidity(missing === "pillar" ? "Choose at least one pillar." : "Choose at least one type of support.");
    first.reportValidity();
    first.setCustomValidity("");
    return;
  }
  const id = uid();
  d.email = d.email.trim().toLowerCase();
  const recent = Date.now() - 60000;
  db.inquiryTimes = (db.inquiryTimes || []).filter((v) => v > recent);
  if (d.website) return go("thanks");
  if (db.inquiryTimes.length >= 6)
    return toast("Please wait a minute before submitting again.");
  db.inquiryTimes.push(Date.now());
  if (d.country === "Other country or territory") d.country = d.countryOther;
  if (d.region) d.country += " · " + d.region;
  // A repeat-link sample makes the pre-acknowledgment spam hold reviewable
  // without using a live screening or mail service.
  const urls = d.message.match(/https?:\/\/[^\s)<>]+/gi) || [];
  const seenUrls = new Map();
  const spam = urls.some(url => {
    const count = (seenUrls.get(url) || 0) + 1;
    seenUrls.set(url, count);
    return count >= 3;
  });
  db.contacts[d.email] ||= { name: d.name, notes: [], others: [] };
  db.inquiries.unshift({
    ...d,
    id,
    pillar: fd.getAll("pillar").join(", "),
    support: fd.getAll("support").join(", "),
    status: "New",
    date: today,
    owner: "Ruth",
    notes: [],
    others: [],
    source: route[0] === "contact" ? "contact" : sessionStorage.getItem("srca-referrer") || "Direct inquiry link",
    spam,
    triage: spam ? "Possible spam · acknowledgment held" : db.ai ? "Suggested" : "Manual triage",
  });
  if (!spam) db.mail.unshift({
      to: d.email,
      subject: "We received your inquiry",
      body: "Thank you for contacting SRCA. A team member will follow up personally.",
  });
  db.mail.unshift({ to: "Ruth", subject: spam ? "Review a flagged inquiry" : "New inquiry assigned", body: d.message });
  done("Inquiry recorded.", "thanks");
};
function opportunityPage() {
  const idx = /^\d+$/.test(route[1]) ? Number(route[1]) : -1;
  const name = db.opportunities[idx];
  const o = oppData(idx);
  if (!name || o.state === "Draft")
    return heading("University board", "Opportunity unavailable") + link("board", "Browse open projects", "secondary");
  if (o.state === "Closed")
    return (
      heading("University board", name) +
      oppCard(idx) +
      link("board", "See open opportunities", "secondary")
    );
  return (
    heading(
      "University project",
      name || "Application",
      "Partner with a local reviewer to deliver a useful field resource.",
    ) +
    oppCard(idx) +
    box("How teams are selected", "<p>The local reviewer scores fit with the community, feasibility and expected impact. Selected teams agree milestones with SRCA. Each progress report is reviewed before its funding is released.</p>") +
    box(
      "Apply as a team",
      `<form data-form="apply">${input("Team name", "team", "", "text", true)}${input("University and program", "university", "", "text", true)}${input("Contact email", "email", "", "email", true)}${area("Approach and proposed milestone", "idea", "", true)}${check("I agree to be contacted about this project.", "consent", true)}${submit("Submit application")}</form>`,
    )
  );
}
forms.apply = (d) => {
  if (oppData(Number(route[1]) || 0).state !== "Open")
    return toast("Applications are closed.");
  db.applications.unshift({
    ...d,
    id: uid(),
    opportunity: db.opportunities[Number(route[1]) || 0],
    status: "Submitted",
  });
  done("Application submitted.", "application-received");
};
function milestonePage() {
  const a = db.applications.find(
    (a) =>
      a.token &&
      a.token === route[1] &&
      ["Awarded", "Report received"].includes(a.status) &&
      !a.revoked &&
      (!a.expires || Date.now() < a.expires),
  );
  if (a?.status === "Report received") return heading("University milestone", "Report under review", a.team + " · " + a.opportunity) +
    box(a.milestoneTitle || "Progress report", row("Submitted report", h(a.progress)) + (a.evidence ? row("Supporting file", h(a.evidence)) : "") +
    "<p>The SRCA reviewer will contact your team about revisions or release of this milestone.</p>") + link("board", "Back to projects", "secondary");
  return a
    ? heading("University milestone", a.team, a.opportunity) +
        box(
          a.milestoneTitle || "Submit progress",
          row("Approved milestone", "SBD " + h(a.award || 0)) +
            (a.revisionNote ? row("Requested changes", h(a.revisionNote)) : "") +
            `<form data-form="progress">${area("Progress and evidence", "progress", a.revisionNote ? a.progress || "" : "", true)}${input("Supporting file (up to 1 MB)", "evidence", "", "file") + check("Use sample station maintenance checklist", "sampleReport")}${check("I agree to submit this report for staff review.", "consent", true)}${submit("Submit progress report")}</form>`,
        )
    : heading(
        "University board",
        "Link unavailable",
        "Ask your SRCA reviewer for a current milestone link.",
      );
}
forms.progress = async (d, f) => {
  const a = db.applications.find(
    (a) =>
      a.token === route[1] &&
      !a.revoked &&
      a.status === "Awarded" &&
      (!a.expires || Date.now() < a.expires),
  );
  if (!a) return toast("This link is unavailable.");
  const file = f.elements.evidence.files[0];
  if (file && file.size > 1000000)
    return toast("Choose a file under 1 MB or use the sample checklist.");
  let image = "";
  if (
    file &&
    /^image\/(jpeg|png|webp)$/.test(file.type) &&
    file.size <= 240000
  ) {
    try {
      image = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = reject;
        r.readAsDataURL(file);
      });
    } catch {
      return toast("Could not read this file. Try the sample checklist.");
    }
  }
  Object.assign(a, {
    progress: d.progress,
    evidence:
      file?.name || (d.sampleReport ? "Station maintenance checklist" : ""),
    sampleReport: !file && !!d.sampleReport,
    evidenceImage: image,
    status: "Report received",
  });
  done("Milestone report received.", "milestone/" + a.token);
};
function publishedFieldStories(id) {
  const projects = new Set(
    profiles()
      .filter(([, c]) => c.pillar === pillars[pillarKeys.indexOf(id)])
      .map(([, c]) => projectKey(c)),
  );
  return approved()
    .filter((e) => e.featured && safePublicStory(e) && projects.has(e.project))
    .map((e) => {
      const publication = relatedPages("Field story", e.project).find(([, c]) => c.source === e.id);
      const story = publication?.[1];
      return `<article class="feature fieldStoryFeature">${renderAsset("field:" + e.id)}<div><small>Field story · ${h(e.province)}</small><h2>${h(story?.title || "A project update")}</h2><p>${h(story?.body || e.note || e.kind)}</p>${publication ? link("profile/" + publication[0], "Read field story", "textLink") : ""}</div></article>`;
    })
    .join("");
}
function publicBody() {
  const p = route[0],
    i = pillarKeys.indexOf(p);
  if (i >= 0) return pillarDetail(p, i);
  switch (p) {
    case "photo-credits":
      return photoCredits();
    case "access":
      return accessPage();
    case "brand-kit":
      return brandKitPage();
    case "impact":
      return donorImpact();
    case "about":
      return (
        donorIntro("about", "about", "Our story", link("contact", "Contact the local team", "primary")) +
        donorSteps("How the work takes shape", [
          ["Listen to families", "Community visits help local leaders understand what is keeping a family from school, safe water or a steady income."],
          ["Organize locally", "The team in Honiara coordinates school payments, materials and crews with the people closest to the need."],
          ["Follow up", "Field officers document what happened so staff can check the work and report back to partners."],
        ]) +
        box(
          "Leadership and governance",
          row(
            "Corey and Janis",
            "Founders · see association governance below",
          ) +
            row(
              "Honiara office",
              "Local staff coordinate field work across the provinces.",
            ) +
            directoryRows("Leadership") +
            (publicContent(pg("legal"))
              ? row(
                  link("profile/legal", h(pg("legal").title)),
                  h(pg("legal").body),
                )
              : "") +
            link("accountability", "Governance documents", "textLink"),
        ) +
        box(
          "Partners",
          directoryRows("Partner") +
            link("contact", "Contact partnerships", "textLink"),
        )
      );
    case "work":
      return (
        ph("work", "Programs") +
        "<section><h2>Our focus areas</h2>" + pillarCards() + "</section>" +
        '<section class="directorySection"><h2>Projects</h2><div class="grid3">' +
        (additionalContent("Project overview") || empty("Published projects appear here.")) + "</div></section>" +
        publicStories()
      );
    case "businesses":
      return donorBusinesses();
    case "profile":
      return projectDetail(route[1]);
    case "business":
      return businessPage();
    case "story":
      return db.storyConsent
        ? ph("story", "Field story · illustrative") +
            stationStoryPhoto("storyImg")
        : heading(
            "Field story",
            "Story unavailable",
            "This item has been withdrawn from public use.",
          );
    case "map":
      return mapPage();
    case "accountability": {
      const docs = db.documents.filter(d => !d.archived);
      return (
        donorIntro("accountability", "education", "Governance and reporting", btn("print", "Print or save funder brief", "primary")) +
        numbers() +
        '<div class="reportSections">' +
        box(
          "Documents and reports",
          docs.map((d) =>
              row(
                h(d.title),
                h(d.type) + " · Sample review document",
                btn("readDoc", 'Open<span class="sr"> ' + h(d.title) + '</span>', "plain documentAction", d.id),
              ),
            )
            .join("") || empty("Published reports will appear here."),
        ) + fundingNote() + "</div>" + donorSteps("How the work is reviewed", [
          ["Local decisions", "Community leaders and the Honiara team identify needs and coordinate the response."],
          ["Evidence checks", "Staff compare field entries with their supporting documents before approving results."],
          ["Public reporting", "Donors can trace reported activity to a program and province while individual payment receipts stay private."],
        ], link("impact", "Read the impact report", "secondary"))
      );
    }
    case "partner":
      return (
        ph("partner", "Get involved") +
        partnerCards() +
        box(
          "University teams",
          link("board", "View open projects", "textLink"),
        )
      );
    case "contact":
      return (
        ph("contact", "Contact") + '<div class="contactLayout">' +
        box(
          "Partnerships team",
          directoryRows("Contact person"),
        ) + '<section class="contactFormSection" aria-labelledby="write-to-team">' + inquiryForm("Write to the team") + '</section></div>'
      );
    case "inquiry":
      return inquiryPage();
    case "thanks":
      return (
        heading(
          "Inquiry received",
          "Thank you for getting in touch.",
          "The partnerships team has received your question and will follow up by email.",
        ) + link("home", "Return home", "primary")
      );
    case "board":
      return (
        ph("board", "Get involved") +
        (db.opportunities
          .map((n, i) =>
            oppData(i).state !== "Open"
              ? ""
              : row(
                  h(n),
                  "Open for applications",
                  link("opportunity/" + i, "View & apply", "textLink"),
                ),
          )
          .join("") || empty("There are no open projects at the moment. Contact our partnerships team about future opportunities.")) +
        link("contact", "Contact the partnerships team", "textLink")
      );
    case "opportunity":
      return opportunityPage();
    case "milestone":
      return milestonePage();
    case "application-received":
      return (
        heading(
          "University board",
          "Application received",
          "A local reviewer will assess your proposal. Your team’s contact will receive the decision by email.",
        ) + link("board", "Back to projects", "secondary")
      );
    case "asset": {
      const allowed = route[1] === "station" && db.storyConsent;
      const item = approved().find(
        (e) => e.id === route[1] && e.featured && safePublicStory(e),
      );
      return allowed
        ? heading("Field media", "Station photograph") +
            img("sink", "Completed handwashing station", "storyImg")
        : item
          ? heading("Field media", item.note || "Approved project photo") +
            (item.image
              ? '<img class="storyImg" alt="Approved sample field image" src="' +
                h(item.image) +
                '">'
              : "")
          : heading(
              "Field media",
              "Media unavailable",
              "This item is private or permission has been withdrawn.",
            );
    }
    case "privacy":
      return (
        heading("Policies", "Privacy and consent", "Sample review policy") +
        box(
          "How information is used",
          "<p>Inquiries reach the partnerships team. Field evidence is reviewed internally. Staff can withdraw permission for an image or story through the consent register. Use sample details only in this review build.</p>",
        ) +
        link(
          "contact",
          "Request a correction or withdrawal",
          "textLink",
        )
      );
    default:
      return (
        heading("Navigation", "Page unavailable") +
        link("home", "Return home", "primary")
      );
  }
}
actions.print = () => window.print();
function publicView() {
  const page = route[0] === "profile" ? pg(route[1]) : pg(route[0]);
  const editablePage = publicContent(page) && (route[0] !== "profile" || page.template);
  return (
    pubHeader() +
    (canEdit() && editablePage
      ? '<nav class="wrap editLink" aria-label="Page editor">' +
        link(
          "admin/edit/" + (route[0] === "profile" ? route[1] : route[0]),
          "Edit this page " + icon("edit"),
          "textLink",
        ) +
        "</nav>"
      : "") +
    (route[0] === "home"
      ? "<main>" + pubHome() + homeLower() + "</main>"
      : `<main class="wrap inner">${publicBody()}${editablePage && !["story", "about", "impact", "businesses", "accountability", ...pillarKeys].includes(route[0]) ? renderAsset(page.asset) : ""}</main>`) +
    `<footer><div class="wrap">${link("home", logo())}<nav aria-label="Footer">${[
      ["brand-kit", "Brand kit"],
      ["photo-credits", "Photo credits"],
      ["map", "Impact map"],
      ["board", "University projects"],
      ["contact", "Contact"],
      ["privacy", "Privacy"],
      ["accountability", "Accountability"],
    ]
      .map(([p, n]) => link(p, n))
      .join(
        "",
      )}</nav></div></footer><div class="printOnly"><img width="50" height="50" src="${ASSETS.mono}" alt=""><h1>Solomon Rise &amp; Care</h1><p>Funder brief · Sample reporting period ending 1 December 2026</p>${numbers()}<div class="pagebreak"><h2>Governance and reporting</h2>${publicContent(pg("funding")) ? "<h3>" + h(pg("funding").title) + "</h3><p>" + h(pg("funding").body) + "</p>" : ""}<p>SRCA staff review entries before including them in public results. Internal payment evidence stays private.</p>${db.documents
      .filter((d) => !d.archived)
      .map((d) => "<h3>" + h(d.title) + "</h3><p>" + h(d.body) + "</p>")
      .join(
        "",
      )}<p>For follow-up, contact the partnerships desk in Honiara.</p></div></div>`
  );
}
