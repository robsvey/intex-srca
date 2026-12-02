// A screen-level brand kit. All artwork and exports can be used offline.
const brandVariants = {
  color: { name: "Full color", ink: "#0f294a" },
  black: { name: "Solid black", ink: "#000000" },
  white: { name: "Solid white", ink: "#ffffff" },
};
const brandStyles = `<style>
.brandTabs,.brandDownloads,.brandCaption,.brandMini,.brandMiniIcons{display:flex;align-items:center;gap:.65rem;flex-wrap:wrap}
.brandTabs{margin:0 0 20px}.brandTabs a{border-radius:22px;padding:.38rem .95rem;border:1px solid var(--line);text-decoration:none;color:var(--ink);background:white}.brandTabs a[aria-current=true]{background:var(--navy);color:white;border-color:var(--navy)}
.brandGallery{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:20px}.brandCard,.brandProof{border:1px solid var(--line);background:white;border-radius:14px;overflow:hidden}
.brandCanvas{height:178px;background:var(--panel);display:flex;align-items:center;justify-content:center;padding:24px}.brandCanvas[data-tone=white],.brandSample[data-tone=white]{background:var(--navy)}.brandCanvas svg,.brandSample svg{display:block;max-width:100%;height:auto}.brandCanvas .brandFull{width:345px}.brandCanvas .brandIcon{width:82px}.brandDetails{padding:18px 20px}.brandDetails h2,.brandProof h2{margin:0}.brandDetails p{margin:.2rem 0 .9rem;color:var(--muted)}.brandDownloads{gap:.48rem}.brandDownloads button{min-height:40px;padding:.35rem .7rem}.brandDetails>.plain{margin-top:8px;padding-left:0}
.brandMini{justify-content:space-between;padding:20px 0;border-bottom:1px solid var(--line)}.brandMini h2{margin:0;font-size:1.45rem}.brandMiniIcons{gap:1rem}.brandMiniIcons span{display:grid;justify-items:center;gap:.25rem;color:var(--muted);font-size:.9rem}
.brandColors{display:flex;gap:14px;flex-wrap:wrap;margin:12px 0}.brandColors span{border-left:12px solid;padding:0 10px;line-height:1.2}.brandColors small{display:block;color:var(--muted);font-size:.85rem}.brandProof{padding:clamp(16px,3vw,35px);max-width:880px}.brandProof>p{color:var(--muted)}.brandProofGrid{display:grid;grid-template-columns:1fr;gap:12px}.brandSample{display:grid;grid-template-columns:1fr auto;align-items:center;gap:18px;background:#f4f5f3;padding:20px;border-radius:4px}.brandSample .brandFull{width:270px}.brandSample .brandIcon{width:40px}.brandCaption{justify-content:space-between}.brandCaption h3{margin:.6rem 0 .2rem}.brandKitActions{margin:0 0 18px}
@media(max-width:650px){.brandGallery{grid-template-columns:1fr}.brandCanvas{height:140px}.brandCanvas .brandFull{width:300px}.brandSample{padding:15px}.brandMini{align-items:flex-start;gap:10px}}
@media print{#app:has(.brandProof)>.printOnly{display:none!important}#app:has(.brandProof)>main{display:block!important;max-width:none;width:100%;margin:0;padding:0}#app:has(.brandProof)>main>*:not(.brandProof){display:none!important}.brandProof{break-inside:avoid;border:0;padding:0;width:100%;max-width:none}.brandProof h2,.brandProof h3{color:black}.brandProof *{-webkit-print-color-adjust:exact;print-color-adjust:exact}.brandSample{break-inside:avoid}.brandSample[data-tone=black]{background:white}}
</style>`;

function identityKey(layout, variant) {
  return "srca-logo-" + (layout === "compact" ? "icon" : "full") + "-" + variant;
}
function brandSVG(layout, variant, editable = false, displayWidth = "") {
  const full = layout === "full";
  const width = displayWidth || (full ? 347 : 82);
  return '<img class="' + (full ? 'brandFull' : 'brandIcon') + '" width="' + width + '" height="' +
    (full ? Math.round(width * 100 / 347) : width) + '" alt="' +
    h(brandVariants[variant].name + (full ? ' horizontal logo' : ' emblem')) +
    '" src="' + ASSETS[identityKey(layout, variant)] + '">';
}

async function brandPNG(svg, layout) {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const picture = new Image();
    await new Promise((resolve, reject) => {
      picture.onload = resolve;
      picture.onerror = reject;
      picture.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = layout === "full" ? 1600 : 512;
    canvas.height = Math.round(canvas.width * picture.naturalHeight / picture.naturalWidth);
    canvas.getContext("2d").drawImage(picture, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) =>
      canvas.toBlob(blob => blob ? resolve(blob) : reject(), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

actions.brandDownload = async (value) => {
  const [layout, variant, format] = value.split("/");
  if (!["full","compact"].includes(layout) || !Object.hasOwn(brandVariants, variant)) return;
  const base = identityKey(layout, variant);
  try {
    const response = await fetch(ASSETS[format === "pdf" ? base + "-print" : base]);
    if (!response.ok) throw Error("Artwork unavailable");
    if (format === "pdf") return download(base + ".pdf", await response.blob(), "application/pdf");
    const svg = await response.text();
    if (format === "png") return download(base + ".png", await brandPNG(svg, layout), "image/png");
    download(base + ".svg", svg, "image/svg+xml");
  } catch {
    toast("The artwork could not be loaded. Please try again.");
  }

};

function brandSamples(variant) {
  return `<div class="brandMiniIcons">${[16, 32, 48].map(size =>
    `<span>${brandSVG("compact", variant, false, size)}${size} px</span>`).join("")}</div>`;
}

function brandPrintPage() {
  return brandStyles + heading("Brand kit", "Print proof", "Check the full logo and compact emblem together on a local printer.") +
    `<div class="buttons brandKitActions">${btn("print", "Print this sheet", "primary")}${link("brand-kit", "Back to downloads", "secondary")}</div>
    <section class="brandProof"><h2>Solomon Rising Sun</h2><p>Public website identity · Printer proof</p>
    <div class="brandProofGrid">${Object.entries(brandVariants).map(([key, v]) =>
      `<div><div class="brandCaption"><h3>${v.name}</h3></div><div class="brandSample" data-tone="${key}">${brandSVG("full", key)}${brandSVG("compact", key)}</div></div>`).join("")}</div>
    <div class="brandMini"><h3>Compact icon at small sizes</h3>${brandSamples("black")}</div>
    <p>Check that the rays, ring and diagonal band stay open in black ink. The navy panel shows the white artwork on a dark surface.</p></section>`;
}

function brandKitPage() {
  if (route[1] === "proof") return brandPrintPage();
  const variant = Object.hasOwn(brandVariants, route[1]) ? route[1] : "color";
  return brandStyles + heading("Brand kit", "Solomon Rise & Care", "Download the original vector artwork or a print or screen version.") +
    `<nav class="brandTabs" aria-label="Logo colorway">${Object.entries(brandVariants).map(([key, v]) =>
      `<a href="#brand-kit${key === "color" ? "" : "/" + key}" aria-current="${variant === key}">${v.name}</a>`).join("")}</nav>
    <div class="brandGallery">${["full", "compact"].map(layout => {
      const full = layout === "full";
      const button = (format, label, cl) => btn("brandDownload", label, cl, `${layout}/${variant}/${format}`);
      return `<section class="brandCard" aria-label="${full ? "Full horizontal logo" : "Compact emblem"}"><div class="brandCanvas" data-tone="${variant}">${brandSVG(layout, variant)}</div>
      <div class="brandDetails"><h2>${full ? "Full horizontal logo" : "Compact emblem"}</h2><p>${full ? "For page headers, reports and stationery." : "For app icons, favicons and small spaces."}</p>
      <div class="brandDownloads" aria-label="Download artwork">${["svg", "png", "pdf"].map(f => button(f, f.toUpperCase(), "secondary")).join("")}</div>
      </div></section>`;
    }).join("")}</div>
    <div class="brandMini"><div><h2>Small-size and print checks</h2>${link("brand-kit/proof", "Preview the printer proof", "textLink")}</div>${brandSamples("black")}</div>
    ${box("Using the identity", `<div class="brandColors">${[["Pacific Blue", "#0051BA"], ["Island Green", "#215B33"], ["Sun Gold", "#FCD116"], ["Deep Navy", "#0B2F5B"]].map(([name, color]) => `<span style="border-color:${color}">${name}<small>${color}</small></span>`).join("")}</div>
    <p>Use Bricolage Grotesque for headings and Poppins for body copy. The supplied SVG includes editable vector paths. Pair gold backgrounds with dark text. Use the black logo for single-ink printing and the white logo over dark surfaces.</p>
    <p>Choose photographs of everyday work with permission from the people shown. For children, record guardian consent. Ask local staff to review imagery and captions for accuracy before publishing.</p>`)}`;
}
