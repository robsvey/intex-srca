// Public editorial layouts share the same published records and media choices as the office editor.
function donorIntro(id, photoKey, eyebrow, actions = "") {
  const page = pg(id);
  const photo = publicPhoto(photoKey, "hero", id);
  return `<section class="donorIntro${photo ? "" : " withoutPhoto"}">
    <div class="donorIntroCopy"><small>${h(eyebrow)}</small><h1>${h(page.title)}</h1>
    <p>${h(page.body)}</p>${actions ? '<div class="buttons">' + actions + '</div>' : ""}</div>${photo}</section>`;
}
function donorSteps(title, items, action = "") {
  return `<section class="donorSteps"><div class="donorSectionHead"><h2>${h(title)}</h2>${action}</div>
    <div class="donorStepGrid">${items.map(([name, body]) =>
      `<article><h3>${h(name)}</h3><p>${h(body)}</p></article>`).join("")}</div></section>`;
}
function givingExamples() {
  return donorSteps("What your support makes possible", [
    ["A place in class", "School fees help a family register a child for the term. Where needed, support also covers uniforms, books and supplies."],
    ["Water closer to home", "Materials and local labor turn a tank, tap and basin into a handwashing station a community can maintain."],
    ["A first paycheck", "Paid work gives a new employee time to learn a trade and earn an income while working alongside a local team."],
  ], link("inquiry/Donor", "Talk to us about giving", "secondary"));
}
function localTeamBand() {
  return `<section class="localTeamBand"><div><small>Our local team</small><h2>Decisions start in the community.</h2>
    <p>Local leaders and Relief Society sisters identify families through visits. The Honiara team coordinates the work, from school registration to water installations.</p>
    ${link("about", "Meet the association", "secondary")}</div><div class="islandArt"><img loading="lazy" width="1050" height="550" src="${ASSETS.islands}" alt="Outline of the Solomon Islands archipelago"></div></section>`;
}
function donorInvitation() {
  return `<section class="donorInvite"><div><h2>Find your way to help</h2></div>
    <div class="donorPaths">${[
      ["inquiry/Donor", "Donors", "Ask about a program or discuss a gift."],
      ["board", "University teams", "Find a project your team can take on."],
      ["inquiry/Business", "Businesses & NGOs", "Offer tools, training or a partnership."],
    ].map(([id,title,body])=>link(id, `<h3>${title}</h3><p>${body}</p>`, "donorPath")).join("")}</div></section>`;
}
function donorImpact() {
  return donorIntro("impact", "water", "Impact report", link("map", "Explore the impact map", "primary")) +
    '<section class="impactPeriod"><h2>Program results</h2>' + strip() + '</section>' +
    '<section class="donorReportWork"><h2>Inside the programs</h2>' + pillarCards() + '</section>' +
    donorSteps("How a field visit becomes a public result", [
      ["Recorded locally", "An officer records the visit and saves evidence on the device until a connection is available."],
      ["Checked in Honiara", "A reviewer checks the supporting record and can send it back for a correction."],
      ["Reported with care", "Approved records contribute to the totals. Publishing a personal story or photograph requires separate permission."],
    ], link("accountability", "See reports and documents", "secondary")) +
    publicStories() + donorInvitation();
}
function businessDirectoryCard([id, page]) {
  const latest = businessReports(page)[0];
  const stats = latest ? '<small>Approved sample · ' + h(latest.month) + '</small><strong>' +
    h(latest.employees) + (Number(latest.employees) === 1 ? ' employee' : ' employees') +
    (latest.cost > 0 ? ' · ' + Math.round(100 * latest.revenue / latest.cost) + '% of costs covered' : '') +
    '</strong>' : '<small>Awaiting the first approved monthly report</small>';
  return link(id === "business" ? id : "profile/" + id,
    '<small>' + h(page.province || 'Local enterprise') + '</small><h3>' + h(page.title) +
    '</h3><p>' + h(page.body) + '</p><div class="directoryStats">' + stats +
    '</div><span class="textLink">Explore business</span>', 'card');
}
function donorBusinesses() {
  return donorIntro("businesses", "jobs", "Local enterprise", link("inquiry/Business", "Partner with a business", "primary")) +
    donorSteps("Why a job comes first", [
      ["Earn a wage", "After experience with more than 600 microloans, the founders shifted toward paid work as a first step."],
      ["Learn the business", "Working alongside a team gives employees practice with tools, customers and the daily costs of running an enterprise."],
      ["Build independence", "With experience, employees can decide whether running a business of their own fits their family."],
    ]) +
    '<section class="directorySection"><h2>Business directory</h2><p class="muted">Explore sample enterprises and their approved monthly figures.</p><div class="grid3">' +
    (profiles().filter(([, c]) => c.template === "Business profile").map(businessDirectoryCard).join("") || empty("Published business profiles appear here.")) + '</div></section>';
}
