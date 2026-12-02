// These chapters compose the public CMS pages with the approved records used by the impact report.
function editorialPhoto(key, eager = false) {
  return brandImage(key, "", {eager, sizes: "(max-width: 710px) 100vw, 55vw"});
}
function editorialHero(pageId, key, overline, fallbackTitle, fallbackBody, action, split = false) {
  const page = pg(pageId);
  const title = page.title === pages[pageId][0] ? fallbackTitle : page.title;
  const body = page.body === pages[pageId][1] ? fallbackBody : page.body;
  const media = page.asset && page.asset !== "Default" ? renderAsset(page.asset) : editorialPhoto(key, true);
  return '<section class="edHero ' + (split ? 'edSplit' : 'edOverlay') + (media ? '' : ' edNoPhoto') + '">' +
    (media ? '<div class="edCover">' + media + '</div>' : '') +
    '<div class="edHeroText"><small>' + h(overline) + '</small><h1>' + h(title) + '</h1><p>' +
    h(body) + '</p>' + action + '</div></section>';
}
function editorialCta(title, body, destination, label) {
  return '<section class="edCTA"><div><h2>' + h(title) + '</h2><p>' + h(body) + '</p></div>' +
    link(destination, h(label) + ' <span aria-hidden="true">→</span>', 'primary') + '</section>';
}
actions.locateIslands = () => {
  const target = document.querySelector('#edPlace');
  target.focus({preventScroll:true});
  target.scrollIntoView({block:"start"});
};
function editorialAbout() {
  return '<div class="edPage">' +
    editorialHero('about','village-jetty','Our story','Hundreds of islands. One family at a time.',
      'Solomon Rise & Care works alongside families in the Solomon Islands. Local teams help keep children in school, bring clean water closer to home and create paid work.',
      btn('locateIslands','Where are the Solomon Islands? <span aria-hidden="true">↓</span>','edLink'), true) +
    '<section class="edBand edTint"><div class="edGrid"><figure class="edAtlas">' + editorialLocator() +
    '<figcaption>Southwest Pacific · Natural Earth coastlines</figcaption></figure><div><small>The place</small>' +
    '<h2 id="edPlace" tabindex="-1">A nation of islands northeast of Australia</h2><p>East of Papua New Guinea, villages spread across an archipelago. Honiara, the capital, is on Guadalcanal. For many communities, the road to school or the nearest service begins with a boat trip.</p>' +
    '<dl class="edPlaceFacts"><div><dt>~840,000</dt><dd>people; about half are under 21</dd></div><div><dt>900+</dt><dd>islands in the archipelago</dd></div><div><dt>17%</dt><dd>connected to the power grid</dd></div><div><dt>2%</dt><dd>speak fluent English; Pijin is widely spoken</dd></div></dl>' +
    '<p class="edNote">Country context from the UN population estimate (2025) and SR&amp;C’s November 2026 briefing.</p></div></div></section>' +
    '<section class="edBand"><div class="edGrid"><figure class="originPhoto"><div class="edStoryImage">' + editorialPhoto('field-officers') + '</div><figcaption>Field officers from SRCA’s local team.</figcaption></figure>' +
    '<div><small>How it started</small><h2>It began with an 18-month mission</h2><p>Corey and Janis Lindley lived in the Solomon Islands as missionaries for The Church of Jesus Christ of Latter-day Saints. Together with Solomon Islanders, they founded the association to continue the work they began there.</p>' +
    '<p>Corey served as CFO of Nu Skin and as CFO and CEO of doTERRA. Janis founded and supports charities including Bridle Up Hope Mapleton, an equine therapy program for girls and women.</p>' +
    '<p class="edNote">The Lindleys have eight children and 31 grandchildren, according to the founders’ biography.</p></div></div></section>' +
    '<section class="edTeam"><div><small>Our team</small><h2>Run by Solomon Islanders, for Solomon Islanders.</h2><p>About 110 local employees supported the work across the islands in November 2026, according to SR&amp;C. The Honiara team coordinates school payments, water installations and local employment.</p></div>' +
    '<div class="edTeamImage">' + editorialPhoto('honiara-team') + '</div></section>' +
    '<section class="edBand edTint"><div class="edMeasure"><small>What we believe</small><h2>Five values guide our work</h2><div class="edValues">' +
    [['Faith in action','Gospel-centred service guides the work.'],['Compassion','Listen with empathy and act with respect.'],['Integrity','Make decisions honestly and account for them.'],['Self-reliance','Help families build skills they can keep using.'],['Family first','Strong families sustain strong communities.']].map(([name,body])=>'<article><h3>'+name+'</h3><p>'+body+'</p></article>').join('') +
    '</div></div></section><section class="edBand edDirectories"><div class="edMeasure"><h2>People and partners</h2><p class="edNote">Sample directory for team review.</p>' +
    directoryRows('Leadership') + directoryRows('Partner') + link('accountability','Explore governance and reporting →','edLink') + '</div></section>' +
    editorialCta('See what this year made possible','Explore the field records behind each program.','impact','Read the impact report') + '</div>';
}
function editorialBusinessCard([id,page]) {
  const reports = proofEligibleEntries().filter(e=>e.kind === 'Monthly business metrics' && e.project === projectKey(page));
  const latest = reports.sort((a,b)=>String(b.month).localeCompare(String(a.month)))[0];
  const coverage = latest && Number(latest.cost)>0 ? Math.round(100*Number(latest.revenue)/Number(latest.cost)) : null;
  const dest = id==='business' ? id : 'profile/'+id;
  const photo = page.asset && page.asset !== 'Default' ? renderAsset(page.asset) :
    editorialPhoto(id === 'repairs' ? 'workshop' : 'enterprise-detail');
  return '<article class="edEnterprise">'+(photo ? '<div class="edEnterprisePhoto">'+photo+'</div>' : '')+
    '<div><small>'+h(page.province || 'Province pending')+(page.start ? ' · Since '+h(page.start.slice(0,4)) : '')+'</small><h3>'+link(dest,h(page.title))+'</h3><p>'+h(page.body)+'</p>'+
    (latest ? '<div class="edEnterpriseStats"><div><strong>'+h(latest.employees)+'</strong><span>local jobs</span></div><div><strong>'+(coverage===null?'—':coverage+'%')+'</strong><span>of costs covered</span>'+
    (coverage===null?'':'<div class="edBar" aria-hidden="true"><i style="width:'+Math.max(0,Math.min(100,coverage))+'%"></i></div>')+'</div></div><p class="edNote">Approved sample report · '+h(latest.month)+'</p>' : '<p class="edNote">Monthly figures await an approved report.</p>')+
    link(dest,'See monthly results <span aria-hidden="true">→</span>','edLink')+'</div></article>';
}
function editorialBusinesses() {
  return '<div class="edPage">'+editorialHero('businesses','business-class','Local enterprise','Our businesses',
    'Paid work gives people a place to earn a living and learn a trade. Explore the enterprises and their progress toward covering their own costs.','')+
    '<section class="edBand edTint"><div class="edMeasure"><div class="edSectionHead"><h2>Why a job comes first</h2><p>After experience with more than 600 microloans, SR&amp;C’s founders chose a different starting point. A paid job lets someone learn a business before taking on its risks.</p></div><div class="edSteps">'+
    [['A real job','People start with paid work in a local business, earning a steady wage.'],['Real skills','Workers build practical skills in a trade, customer service and bookkeeping.'],['Their own business','With experience, employees can decide whether to start an enterprise of their own.']].map(([title,body],i)=>'<article><small>Step '+(i+1)+'</small><h3>'+title+'</h3><p>'+body+'</p></article>').join('')+
    '</div></div></section><section class="edBand"><div class="edMeasure"><h2>Business directory</h2><p class="edNote">These sample profiles show how approved monthly reports track jobs and the share of operating costs covered by revenue. Photos illustrate the work.</p><div class="edBusinessGrid">'+
    (profiles().filter(([,c])=>c.template==='Business profile').map(editorialBusinessCard).join('') || empty('Business profiles will appear when published.'))+'</div></div></section>'+
    editorialCta('Buy from us or partner with us','Ask about local goods and services, share equipment or help a business train its team.','inquiry/Business','Partner with a business')+'</div>';
}
function editorialMoney() {
  const page=pg('funding');
  if(!publicContent(page)) return '';
  const sample=[['Education',4000],['Water, shelter and food',3500],['Local enterprise',2500]];
  const sum=sample.reduce((total,[,amount])=>total+amount,0);
  return '<article><h2>'+h(page.title)+'</h2><p>'+h(page.body)+'</p><p class="edNote">Illustrative allocation of SBD 10,000 · November 2026.</p><div class="edStack" aria-hidden="true">'+sample.map(([,amount])=>'<span style="flex:'+amount+'"></span>').join('')+'</div><dl class="edAllocation">'+sample.map(([program,amount])=>'<div><dt>'+program+'</dt><dd>'+Math.round(amount/sum*100)+'%</dd></div>').join('')+'</dl>'+link('profile/funding','Read the funding policy →','edLink')+'</article>';
}
actions.edCompany = () => modal('Company profile','<p>Solomon Rise &amp; Care Association is a charitable trust registered as CT 134 of 2026 under the Charitable Trust Act. Its Honiara office coordinates education, water and shelter programs, and local employment.</p><p>Unit F, ACE Compound, Kukum Highway, Honiara, Solomon Islands.</p>'+link('about','Meet the association','secondary'));
function editorialDocuments() {
  const docs=db.documents.filter(d=>!d.archived);
  return '<article><h2>Reports &amp; documents</h2><div class="edLibrary">'+
    docs.map(d=>'<div><div><small>'+h(d.type)+' · sample</small><strong>'+h(d.title)+'</strong></div>'+btn('readDoc','Open<span class="sr"> '+h(d.title)+'</span>', 'edLink', d.id)+'</div>').join('')+
    '<div><div><small>Association document</small><strong>Company profile</strong></div>'+btn('edCompany','Read<span class="sr"> company profile</span>', 'edLink')+'</div></div><p class="edNote">Monthly report files will appear when supplied by SR&amp;C.</p></article>';
}
function editorialMonth() {
  const sent=db.entries.filter(e=>publicRecordActive(e) && !e.withdrawn_at && !e.archived && ['Pending review','Approved','Returned','Conflict'].includes(e.status) && /^\d{4}-\d{2}-\d{2}$/.test(e.date));
  const month=sent.map(e=>e.date.slice(0,7)).sort().at(-1);
  if(!month) return '<p>A reporting month will appear after the first field record reaches the office.</p>';
  const records=sent.filter(e=>e.date.startsWith(month));
  const title=new Intl.DateTimeFormat('en',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(month+'-01T00:00:00Z'));
  const rows=[['Field records received',records.length],['Approved by staff',records.filter(e=>e.status==='Approved').length],['In review',records.filter(e=>e.status==='Pending review').length]];
  return '<p class="edNote">Sample reporting month · '+h(title)+'. Counts describe the review queue for visits recorded that month.</p><dl class="edMonth">'+rows.map(([name,n])=>'<div><dt>'+n+'</dt><dd>'+name+'</dd></div>').join('')+'</dl>'+link('impact/map','Explore the impact map →','edLink');
}
// Keep the portable brief available offline and calculate it at download time.
actions.downloadFunderBrief = () => {
  const totals = proofTotals();
  const text = (x, y, size, content, bold = false) => {
    const ascii = String(content).replace(/[^ -~]/g, "-").replace(/[()\\]/g, "\\$&");
    return `BT /${bold ? "Bold" : "Body"} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${ascii}) Tj ET`;
  };
  const lines = [
    "0.04 0.18 0.36 rg 0 640 612 152 re f", "1 1 1 rg",
    text(44, 743, 13, "SOLOMON RISE & CARE ASSOCIATION", true),
    text(44, 678, 38, "Funder brief", true), "0.04 0.18 0.36 rg",
    text(44, 600, 20, "Program results", true),
    text(44, 576, 11, "Approved sample records as of " + proofAsOf() + "."),
  ];
  const measures = [["Students in school", "education"], ["Wash stations installed", "water"], ["Local jobs", "jobs"]];
  for (const [index, [label, key]] of measures.entries()) {
    const y = 532 - index * 52;
    lines.push(text(44, y, 24, totals[key], true), text(106, y + 5, 14, label, true),
      text(106, y - 12, 10, "Latest contributing record: " + proofAsOf(key)));
  }
  lines.push(text(44, 348, 20, "How the work is checked", true),
    text(44, 320, 12, "Field staff record visits and submit their evidence to Honiara."),
    text(44, 301, 12, "Reviewers check each record before it counts toward a public result."),
    text(44, 282, 12, "Personal receipts stay private. Public stories need separate consent."),
    text(44, 228, 20, "Governance and contact", true),
    text(44, 200, 12, "Registered charitable trust CT 134 of 2026 under the Charitable Trust Act."),
    text(44, 181, 12, "All expenses are reviewed. Monthly cash-based reports go to donors and authorities."),
    text(44, 140, 12, "Unit F, ACE Compound, Kukum Highway, Honiara, Solomon Islands"),
    text(44, 120, 12, "solomonriseandcare@gmail.com  /  +677 715 0132"));
  const stream = lines.join("\n") + "\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /Body 4 0 R /Bold 5 0 R >> >> /Contents 6 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = ["0000000000 65535 f "];
  for (const [index, object] of objects.entries()) {
    offsets.push(String(pdf.length).padStart(10, "0") + " 00000 n ");
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xref = pdf.length;
  pdf += `xref\n0 ${offsets.length}\n${offsets.join("\n")}\ntrailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  download("SRCA-funder-brief.pdf", pdf, "application/pdf");
};
function editorialAccountability() {
  const totals=proofTotals();
  const targets=[['education','students in school'],['water','wash stations'],['jobs','local jobs']];
  const updates=(db.publicProgressUpdates || []).filter(r=>r.published && !r.archived);
  return '<div class="edPage">'+editorialHero('accountability','field-officers','Governance & reporting','Accountability',
    'See where support goes, how decisions are made and how a field record becomes a public result.',
    btn('downloadFunderBrief','Download funder brief','primary'))+
    '<section class="edStatBand"><div class="edMeasure"><small>Approved sample results · '+h(proofAsOf())+'</small><div class="edStats">'+
    targets.map(([key,label])=>'<div><strong>'+h(totals[key])+'</strong><span>'+label+'</span>'+proofStamp(key)+'</div>').join('')+'</div></div></section>'+
    '<section class="edBand"><div class="edGrid edReports">'+editorialMoney()+editorialDocuments()+'</div></section>'+
    '<section class="edBand edTint"><div class="edMeasure"><small>Oversight</small><h2>How we’re governed</h2><div class="edGovern">'+
    [['Registered charity','Registered as CT 134 of 2026 under the Charitable Trust Act.'],['Every expense approved','Expenditures are reviewed and approved to support responsible stewardship.'],['Monthly reporting','Cash-based accounts and monthly reports go to donors and authorities.'],['Local decisions','Honiara staff coordinate the response to priorities identified in the community.']].map(([a,b])=>'<article><h3>'+a+'</h3><p>'+b+'</p></article>').join('')+
    '</div><h2>This month’s field records</h2>'+editorialMonth()+'</div></section>'+
    '<section class="edBand"><div class="edMeasure"><h2>What we haven’t done yet</h2>'+
    (updates.length ? updates.map(item=>'<article class="edProgress"><span class="status">'+h(item.status)+'</span><h3>'+h(item.title)+'</h3><p>'+h(item.reason)+'</p><small>Next review · '+h(item.nextDate || 'Pending')+'</small></article>').join('') : '<p class="edPending">The Honiara team has not published a progress update for this period. Updates will include the work outstanding, what caused the delay and the next review date.</p>')+
    '</div></section></div>';
}
const editorialPreviousBody = publicBody;
publicBody = function() {
  if(route[0]==='about') return editorialAbout();
  if(route[0]==='businesses') return editorialBusinesses();
  if(route[0]==='accountability') return editorialAccountability();
  return editorialPreviousBody();
};

// Generalized Natural Earth 1:50m country outlines, southwest Pacific extent.
function editorialLocator() {
  return '<svg viewBox="0 0 600 445" role="img" aria-label="Southwest Pacific locator map showing Honiara in the Solomon Islands, east of Papua New Guinea and northeast of Australia"><defs><pattern id="ed-grid" width="80" height="80" patternUnits="userSpaceOnUse"><path d="M80 0H0V80" fill="none" stroke="currentColor" opacity=".15"/></pattern></defs><rect width="600" height="445" fill="url(#ed-grid)"/><path class="edLand" d="M463,253L465,259L469,255L470,265L464,266L461,262L460,250L463,253ZM475,274L483,279L476,281L472,270L475,274ZM491,277L485,276L489,273L491,277ZM494,297L495,301L489,299L494,297ZM484,263L480,263L486,261L484,263ZM513,329L510,330L508,326L513,329ZM510,319L504,318L504,314L510,319Z"/><path class="edIsland" d="M336,152L334,152L334,150L336,152ZM467,203L465,203L463,201L465,201L467,203ZM452,188L448,190L446,189L450,187L453,187L452,188ZM352,205L350,205L347,203L342,201L342,200L352,205ZM370,170L370,172L367,171L367,166L370,170ZM327,162L325,161L326,160L328,160L327,162ZM345,160L349,162L347,163L344,161L345,160ZM302,148L304,152L303,154L299,151L298,148L293,149L292,148L297,143L299,144L300,147L302,148ZM310,157L310,155L311,157L310,157ZM308,155L305,156L304,153L308,153L308,155ZM295,155L292,153L295,151L294,154L295,155ZM282,143L279,139L280,137L285,140L282,143ZM291,146L289,146L287,144L288,142L291,143L291,146ZM267,130L264,129L265,128L268,129L267,130ZM338,164L341,167L348,167L353,169L357,174L354,175L338,172L335,168L335,165L338,164ZM340,153L323,145L317,140L314,137L319,138L326,142L332,144L339,149L338,150L340,153ZM297,133L296,135L290,133L279,124L278,122L281,122L289,126L291,131L297,133ZM355,149L360,154L359,157L363,159L367,170L358,163L356,159L354,154L355,153L353,150L355,149ZM373,182L380,183L385,189L374,187L370,185L369,182L365,181L365,179L373,182Z"/><path class="edLand" d="M215,92L203,73L175,60L177,57L216,82L215,92ZM196,85L205,85L204,93L198,97L199,103L189,105L171,116L156,117L132,107L134,104L159,104L164,96L165,104L178,103L192,94L191,83L196,85ZM0,162L0,58L63,77L86,93L85,102L118,113L123,123L107,125L111,134L128,146L136,161L148,160L149,168L162,171L158,173L160,176L177,180L170,181L174,184L168,186L158,182L122,177L91,145L63,137L57,140L48,135L53,143L45,144L47,147L22,147L38,152L43,159L30,165L0,162ZM181,176L185,175L184,179L176,171L181,176ZM168,168L164,166L166,163L168,168ZM109,47L116,49L100,51L102,48L109,47ZM170,59L161,56L166,54L170,59ZM172,166L178,171L170,170L172,166ZM226,200L230,201L220,197L226,200ZM269,123L265,126L258,124L248,111L247,103L269,123Z"/><path class="edLand" d="M418,340L435,348L467,369L467,373L458,372L431,357L415,339L418,340ZM486,359L485,362L483,358L486,359ZM475,355L469,352L469,348L473,348L475,355Z"/><path class="edLand" d="M39,207L50,246L63,244L77,255L80,278L88,287L91,308L97,320L140,341L142,344L138,345L152,361L157,375L162,377L162,371L172,377L173,374L177,391L195,402L219,431L218,451L227,475L215,519L206,535L185,553L176,576L166,589L161,616L153,620L124,623L105,635L94,636L98,637L97,642L79,633L81,628L71,632L67,629L74,625L70,622L46,637L26,630L8,630L-11,622L-22,612L-23,598L-37,585L-31,586L-31,582L-51,586L-45,576L-52,563L-60,578L-74,580L-72,575L-65,575L-63,563L-55,553L-58,537L-68,554L-82,560L-92,571L-91,576L-96,575L-106,569L-100,569L-104,559L-113,548L-121,547L-124,540L-122,537L-177,520L-217,523L-246,532L-271,533L-302,544L-315,559L-381,560L-388,566L-416,577L-441,576L-468,564L-468,552L-462,554L-456,547L-455,523L-467,505L-471,482L-483,465L-485,454L-501,435L-498,433L-494,441L-489,440L-496,426L-491,434L-482,437L-482,430L-496,407L-490,391L-492,378L-486,366L-483,376L-473,365L-437,346L-425,348L-394,336L-360,330L-336,306L-337,290L-325,279L-314,296L-313,288L-309,290L-308,287L-315,280L-313,276L-292,278L-299,277L-294,270L-297,272L-299,268L-298,264L-294,260L-287,263L-291,259L-282,258L-285,251L-277,244L-276,248L-270,248L-269,240L-260,243L-254,236L-244,241L-230,252L-233,261L-224,252L-215,254L-212,259L-211,254L-205,258L-205,254L-201,253L-209,246L-201,233L-193,229L-195,223L-187,215L-182,217L-175,209L-172,212L-149,210L-150,202L-165,197L-163,195L-107,211L-91,205L-95,211L-90,211L-89,215L-80,207L-73,214L-82,228L-91,229L-91,239L-100,255L-50,283L-36,286L-32,293L-17,299L-9,298L-3,295L7,273L11,257L9,237L11,223L17,220L12,214L17,209L21,191L26,187L32,194L34,205L39,207ZM95,308L95,312L92,308L95,308Z"/><text x="72" y="84" class="edLabel">Papua New Guinea</text><text x="87" y="328" class="edLabel">Australia</text><text x="505" y="266" class="edLabel">Vanuatu</text><text x="457" y="414" class="edLabel">New Caledonia</text><text x="340" y="103" class="edLabel">SOLOMON ISLANDS</text><circle cx="341" cy="167" r="6" class="edCap"/><text x="310" y="194" class="edLabel">Honiara</text></svg>';
}

// Editors can prepare an update privately and publish it on Accountability when ready.
const progressStages = ["Behind", "In progress", "Not started"];
const documentsBeforeProgress = adminRecords;
adminRecords = function() {
  const updates = db.publicProgressUpdates || [];
  return documentsBeforeProgress() + box("Accountability progress updates",
    (updates.map(update => row(h(update.title), h(update.status) + " · " +
      (update.published ? "Published" : "Draft"),
      canEdit() ? btn("editPublicProgress", 'Edit<span class="sr"> ' + h(update.title) + '</span>', "secondary", update.id) : ""
    )).join("") || empty("No progress updates have been written.")) +
    (canEdit() ? btn("editPublicProgress", "Write progress update", "primary") : ""));
};
actions.editPublicProgress = id => {
  if (!permit()) return;
  const update = (db.publicProgressUpdates || []).find(item => item.id === id) || {};
  modal(id ? "Edit progress update" : "Write progress update",
    '<form data-form="publicProgress"><input type="hidden" name="id" value="' + h(id) + '">' +
    input("Work outstanding", "title", update.title, "text", true, 'maxlength="120"') +
    select("Status", "status", progressStages, update.status || "In progress") +
    area("Reason and next step", "reason", update.reason, true) +
    input("Next review date", "nextDate", update.nextDate, "date", true) +
    check("Publish on the Accountability page", "published", false, update.published) +
    submit("Save progress update") + "</form>");
};
forms.publicProgress = d => {
  if (!permit() || !progressStages.includes(d.status)) return;
  const values = {title: d.title.trim(), reason: d.reason.trim(), nextDate: d.nextDate, status: d.status, published: !!d.published};
  if (!values.title || !values.reason || !/^\d{4}-\d{2}-\d{2}$/.test(values.nextDate)) return toast("Enter a title, reason and review date.");
  db.publicProgressUpdates ||= [];
  const current = db.publicProgressUpdates.find(update => update.id === d.id);
  if (current) Object.assign(current, values);
  else db.publicProgressUpdates.push({id: uid(), ...values});
  log("Saved Accountability progress update");
  done(values.published ? "Progress update published." : "Progress update saved as a draft.");
};
