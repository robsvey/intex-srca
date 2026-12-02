# SR&C public website: design handoff for the build agent

**From:** Penina (Nina) Strong, design owner · **Date:** Wed 2 Dec 2026
**Project:** INTEX Fall 2026: public site, admin site and offline field app for Solomon Rise and Care Association (SR&C), Solomon Islands.
**Due:** everything Thu 3 Dec 11:59 PM MT (team aims for 10 PM); judged presentation Fri 4 Dec.

This package is the agreed design direction for the **public site**. Build pages from this spec, `brand.css` and the mockup images. If something here conflicts with the team's database schema or the INTEX brief, the brief and schema win; flag the conflict instead of guessing.

## What's in this folder

| Path | What it is |
|---|---|
| `HANDOFF.md` | This spec |
| `brand.css` | Design tokens + every shared component named below (`.stat-card`, `.field-stamp`, `.field-log`, `.pill`, `.tab`, `.photo-hero`, `.pin`, `.place-card`, `.status`, `.sample-note`) |
| `assets/logo/` | SR&C logo SVGs: full and icon, in color, white and black |
| `assets/photos/` | 12 SR&C field photos (JPG, 1600px max). Alt text in the table below |
| `mockups/` | Full-page renders of every page and the map-hero directions |

Live design canvas (clickable mockups): https://claude.ai/artifact/U1XTB8PcGqDQyNM5Dbotn1 (owner must share it for others to open).

## 1. The big idea: show the proof, don't just claim it

Other INTEX teams' SR&C sites all look alike: SR&C's tagline "Rising Together, Caring Forever" as the headline, a village photo hero, a stats row, and three program cards (education, basic needs, jobs). One already adds a small-print note that its numbers are "approved field reports."

**We differentiate by making the proof visible.** Our team built the pipe from a field officer's phone to the public site (offline field app → sync → staff review queue → approved → public). The public site should *show* that pipe:

- Every public number traces back to approved field records, with dates.
- A **live field log** shows the latest approved entries.
- The **homepage opens on the islands map**, not a stock village photo.
- A **field-record stamp** (dashed gold label: "FIELD RECORD · APPROVED 14 NOV 2026") is the site's visual signature. Put it wherever a number appears.

Do **not** use "Rising Together, Caring Forever" as a page headline (other teams do). It may appear once, small, in the footer or About.

## 2. Hard rules

1. **No invented facts.** Real, confirmed figures: 977 children/youth in school, 105 wash stations, ~110 local staff, 600+ microloans that failed (the reason for the "job first" model), registration CT 134 of 2026 under the Charitable Trust Act, office at Unit F, ACE Compound, Kukum Hwy, Honiara, email solomonriseandcare@gmail.com, phone +677 715 0132. Everything else in the mockups (per-place numbers, dates, names like "Ruth" or "Grace", business names, dollar amounts, spending percentages, quotes) is **sample data**. In the build, these must come from the database or show a visible placeholder.
2. **Every public number is computed from approved records** (`review_status = 'approved'`, not soft-deleted) and shows an as-of date.
3. **Consent:** never show a photo of a person unless a consent row exists, and for minors a guardian consent. Enforce in the query, not the template. The 12 photos in this package are for the mockup and demo; confirm with SR&C before public launch.
4. **Map privacy:** pins are fuzzed to village/town level; never a household location.
5. **No donations flow** (team decision). "Support" buttons lead to an inquiry ("Talk to us about giving"), not a payment form.
6. **Performance + access:** pages under 1 MB on first load, readable on slow 3G, WCAG 2.2 AA. Gold `#FCD116` is never text on white. All images get alt text, are lazy-loaded below the fold, and ship as responsive sizes (WebP/AVIF + JPG fallback).

## 3. Brand

Use `brand.css`; don't redefine colors in page CSS.

- **Colors:** navy `#0B2F5B`, night `#071E3D`, blue `#0051BA`, water `#1E88C8`, green `#215B33`, gold `#FCD116`, red `#C8102E` (sparing), sky `#EAF2FC`, ink `#1C2733`, muted `#4A5866`.
- **Program colors are fixed:** Education = blue, Clean water = water blue, Jobs = green. Use them on tabs, log items, map filters, chart bars.
- **Type:** Bricolage Grotesque 700/800 for headings and big numbers; Poppins 400–700 for body.
- **Shape:** buttons 6px radius; photo cards 4px; pills fully round. Minimal shadows.
- **Logo:** white version on navy/photos, color version on white. Don't recolor.

## 4. Pages

Navigation on every page: logo (links home) · About · Impact report · Businesses · Accountability · gold **Support our work** button · ☰ menu. Clicking the logo area or ☰ opens a translucent navy menu over the top half of the page with four groups: Who we are / Our work / Impact / Get involved. Footer is the same on every page (see Home).

### 4.1 Home (`mockups/02` direction A is the hero; `mockups/01` for the sections below it)

**Hero: Direction A, "Night map"** (approved). The whole first screen is the Solomon Islands on a deep navy radial gradient, islands in mid-blue `#2E6FB8`, a gold pin for every place with approved records.
- Left column: H1 "900 islands. One family at a time." + one line ("Every gold dot is a place where our field staff recorded results this year. Tap one.") + the three headline numbers in gold (977 children in school · 105 wash stations · 110 local jobs), each computed live.
- Tapping a pin opens a `.place-card`: place + province, that place's three numbers, "Meet the families here →" (links to the place on the Impact report map).
- Bottom edge of the hero: the **live field log** strip (`.field-log`).
- Use a real coastline (Natural Earth or OpenStreetMap-derived GeoJSON simplified to <60 KB, or Leaflet with a dark tile style), **not** the ellipses in the mockup.
- Mobile: the map stacks under the headline; the field log scrolls sideways.

**Direction B, "Faces on the map"** (also approved, use on the Impact report map page or as an alternate home hero). A light sea-and-sand map where each place pin is a round consented photo (`.pin--photo`); tapping opens a place card with a photo. Headline: "Meet the families behind every number." Field log in its light variant.

**Kept as an option:** the photo hero (navy panel left, hammock-kids photo right, gold strip along the bottom), headline "Every number here started in a village." Build A first; B/photo only if time allows.

**Sections below the hero, in order:**
1. **This year, by the numbers:** three tall `.stat-card` photo cards (tree kids → 977 children and youth in school; laundry → 105 wash stations built; women's group → 110 Solomon Islanders employed). Each has a sub-line and a `.field-stamp` with the latest approval date for that program. A `.verified` line in the section header: "Verified from field records · {as-of}". Tapping a stamp opens **"How this number got here"** (4.6).
2. **What your support does:** sky background. Three amount `.pill`s; selecting one swaps a large photo + amount + "what it pays for" + a sentence (education: keeps one child in school for a full term; water: buys a water tank and wash sink for a family; jobs: trains one person in a real job). Amounts are `[$ __]` until SR&C confirms costs. Button: "Talk to us about giving" → inquiry form with type = donor.
3. **Our work:** `.tab`s (Education / Clean water / Jobs); each tab shows a big photo, the program number, a title and 2 sentences, "See the results →". One line under it: "We also repair homes for widows and elderly families and give emergency relief after disasters."
4. **I am a…:** navy section, three `.pill`s (Donor / University / Business or NGO); each shows a pitch and a gold button that opens the inquiry form **with the type prefilled** (this is Loop 1 of the demo).
5. **Footer:** white logo, social links (Facebook first; SR&C's community uses Messenger), columns About / Our work / Contact (real contact details above), bottom line with the registration and Privacy · Accountability links.

No team section on Home (it lives on About).

### 4.2 About (`mockups/04`)
Hero split: "Hundreds of islands. One family at a time." + intro + "Where are the Solomon Islands? ↓" | photo of boys on the stony beach.
Sections: **Where they are** (locator map: Australia, PNG, Vanuatu, New Caledonia, Solomons in gold, Honiara marked; facts: ~840,000 people with half under 21 (UN 2025), 900+ islands, 17% on grid power, 2% fluent in English with most speaking Pijin (SR&C research)) → **How it started** (Corey and Janis Lindley's 18-month mission; founded with Solomon Islanders; Corey's career (former CFO of Nu Skin, CFO/CEO of doTERRA), Janis's charity work (Bridle Up Hope Mapleton); 8 children, 31 grandchildren; beach group photo) → **Our team** (navy band, staff photo, "Run by Solomon Islanders, for Solomon Islanders", ~110 local staff) → **Five values** (Faith in action, Compassion, Integrity, Self-reliance, Family first) → CTA to the Impact report.

### 4.3 Impact report (`mockups/05`)
A long, dark (`--navy-deep`) scroll story, the one page that looks different on purpose. Chapters with small gold labels:
Opening (beach photo, "Every number has a name.", numbers count up from 0, respect reduced motion) → 01 Letter from Honiara (signer TBD) → 02 Three program stories (photo + 3 stats + story + "Next year" line; extra stats `[__]` until real) → 03 **The map** (filters Education / Clean water / Jobs, circles sized by value, side panel with the selected place and an "All places" list; use Direction B styling or Leaflet) → 04 Faces, not just figures (6-photo grid) → 05 From the field (3 quote slots, real quotes only) → 06 How we know these numbers are real (Recorded on site → Checked by our team → Shown here) → closing ("The report ends. The work doesn't.", tree-kids photo).

### 4.4 Businesses (`mockups/06`)
Photo hero (water crew) → "Why a job comes first" (600+ microloans failed → steps: a real job → real skills → their own business) → directory cards: photo, name, province, since, local jobs, a bar for **share of its own costs covered** (revenue ÷ monthly operating cost from the DB) → "Buy from us or partner with us" CTA. All business names and numbers in the mockup are samples.

### 4.5 Accountability (`mockups/07`)
Photo hero (Honiara staff) + "Download funder brief" → numbers band → **Where the money goes** (stacked bar + rows by program, from the DB or marked sample) | **Reports & documents** (monthly reports, company profile, funding policy) → **How we're governed** (registered under CT 134 of 2026; every expense approved; monthly cash-based reporting to donors and authorities; local decision-making) → **This month's field records** (recorded / approved / in review counts, link to the map) → **What we haven't done yet**: rows with a `.status` pill (Behind / In progress / Not started), a title, the reason and a new date. Content comes from staff; never invent it.

### 4.6 Shared interactions (the "proof" features)
- **Field-record stamp → "How this number got here":** opens a panel showing one recent approved record behind that number as a 4-step timeline: *Recorded offline* (field officer's first name if consented, place, date, "no signal") → *Synced* (date, photo count, consent signed) → *Checked* (reviewer role, date) → *Counted* (added to total). Uses `field_entry`, `photo`, `consent` and review timestamps. Hide personal names unless consented.
- **Live field log:** the latest 8 approved, public-safe entries: province, short "what" (template by entry type, e.g. "Wash station finished"), relative time since approval. Server-rendered so it works without JavaScript; refresh on load only.
- **Impact receipts (stretch, Phase 2 slide if no time):** a partner-facing list of the field records their support funded, with place and approval date.

## 5. Data the public pages need

| UI | Query (approved + not deleted + public-consented only) |
|---|---|
| Headline numbers + as-of | Sums by program; `max(approved_at)` |
| Map pins + place card | Aggregate by place (fuzzed lat/lng or province centroid): counts per program, last approval date |
| Field log | Latest 8 approved entries: province, entry type, approved_at |
| Stamp → record journey | One recent entry per program: created_at (device), synced_at, approved_at, reviewer role, photo count, consent flag |
| Businesses | Business, province, start date, employee count, monthly revenue, monthly operating cost |
| Accountability | Spending by program (or sample flag), monthly report files, field record counts by status |

## 6. Photos (alt text)

| File | Alt text | Used for |
|---|---|---|
| `kids.jpg` | Three children smiling on a hammock in a village garden | Photo-hero option |
| `tree.jpg` | Four boys giving a thumbs up from a tree | Home stat card (children), Impact closing |
| `laundry.jpg` | A woman washing clothes with buckets of water outside her home | Home stat card (water), Impact water story |
| `women.jpg` | Women working together around a table | Home stat card (jobs), support picker (jobs) |
| `classroom.jpg` | Students at their desks in a classroom | Our work: Education, Impact education story |
| `school.jpg` | Students in green and blue uniforms with their teachers | Support picker (education) |
| `water.jpg` | A local crew pushing a water tank up a hillside | Our work: Clean water, Businesses hero |
| `team.jpg` | The SR&C team in their Honiara office | Our work: Jobs, About team, Accountability hero |
| `beach.jpg` | Village families gathered on a beach under a large tree | Impact opening, About "How it started", support picker (water) |
| `rocks.jpg` | Boys on a stony beach by the sea, one holding a handmade board | About hero |
| `porch.jpg` | A grandmother smiling on her porch | Map photo pin, Impact grid |
| `village.jpg` | A village path beside a thatched house | Impact grid |

Several photos include visiting Americans; crop so Solomon Islanders are the focus.

## 7. Open questions for SR&C (show placeholders until answered)
Real costs for the three support amounts · real business names and monthly numbers · per-place numbers (come from field records once seeded) · letter signer · 3 real quotes · "what we haven't done yet" items · before/after photo pairs (needed for the before/after slider idea; skip otherwise) · photo consent for public use.

## 8. Done when
- [ ] Home hero is the night map with real coastlines, live pins and place cards; field log strip under it
- [ ] Every number on every page comes from approved data and shows an as-of date
- [ ] Field-record stamps open "How this number got here" with a real record
- [ ] "I am a…" and "Talk to us about giving" open the inquiry form with the type prefilled
- [ ] No sample data on public pages without a visible placeholder
- [ ] Lighthouse mobile: accessibility ≥ 90, page weight < 1 MB, works on slow 3G
- [ ] All photos have alt text and pass the consent rule
