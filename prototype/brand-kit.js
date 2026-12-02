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

function brandPaths(variant) {
  return variant === "color"
    ? brandArtwork.color
    : [["one-ink-emblem", brandVariants[variant].ink, brandArtwork.mono]];
}

async function brandLiveType() {
  const rules = Array.from(document.styleSheets)
    .flatMap((sheet) => {
      try { return Array.from(sheet.cssRules); } catch { return []; }
    })
    .filter((rule) => rule.type === CSSRule.FONT_FACE_RULE &&
      [["Fraunces", "600"], ["Alegreya Sans", "500"]].some(([name, weight]) =>
        rule.style.fontFamily.replace(/["']/g, "") === name &&
        rule.style.fontWeight === weight));
  const faces = await Promise.all(rules.map(async (rule) => {
    const css = rule.cssText;
    const url = /url\(["']?([^"')]+)["']?\)/.exec(css)?.[1];
    if (!url || url.startsWith("data:")) return css;
    const response = await fetch(new URL(url, rule.parentStyleSheet.href || document.baseURI));
    if (!response.ok) throw Error("Unable to load font");
    const data = await response.blob();
    const encoded = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(new Blob([data], { type: "font/woff2" }));
    });
    return css.replace(url, () => encoded);
  }));
  if (faces.length !== 2) throw Error("Missing wordmark fonts");
  const walker = document.createTreeWalker(document, NodeFilter.SHOW_COMMENT);
  let comment;
  let licenses = "";
  while ((comment = walker.nextNode())) {
    if (comment.data.includes("Embedded fonts:")) {
      licenses = comment.data.trim();
      break;
    }
  }
  return `<defs><style>${faces.join("\n")}</style></defs><metadata>${h(licenses)}</metadata>`;
}

function brandSVG(layout, variant, editable = false, displayWidth = "", fontSource = "") {
  const full = layout === "full";
  const width = full ? brandArtwork.width : 64;
  const label = `${full ? "Solomon Rise & Care horizontal logo" : "Solomon Rising Sun emblem"}, ${brandVariants[variant].name.toLowerCase()}`;
  const art = brandPaths(variant)
    .map(([name, ink, d]) => `<path data-part="${name}" fill="${ink}" d="${d}"/>`)
    .join("");
  const wordmark = full ? brandArtwork.type.map((line, i) => {
    if (editable) {
      return `<text x="74" y="${line.baseline}" font-family="${i ? "Alegreya Sans" : "Fraunces"}" font-weight="${i ? "500" : "600"}" font-size="${line.size}" letter-spacing="${line.tracking}">${h(line.text)}</text>`;
    }
    return `<g data-part="${i ? "location" : "name"}">${line.locations.map(([name, x, y]) =>
      `<path transform="translate(${x} ${y})" d="${line.glyphs[name]}"/>`).join("")}</g>`;
  }).join("") : "";
  const dimensions = displayWidth ? `width="${displayWidth}" height="${Math.round(displayWidth * 64 / width)}"` : `width="${width}" height="64"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="${full ? "brandFull" : "brandIcon"}" ${dimensions} viewBox="0 0 ${width} 64" role="img" aria-label="${label.replaceAll("&", "&amp;")}"><title>${h(label)}</title>${fontSource}<g data-part="emblem">${art}</g><g fill="${brandVariants[variant].ink}" data-part="wordmark">${wordmark}</g></svg>`;
}

function brandPDF(layout, variant) {
  // Keep the artwork vector and preserve transparency. Monochrome variants
  // use the PDF DeviceGray color space, including the actual white artwork.
  const full = layout === "full";
  const width = full ? brandArtwork.width : 64;
  const commands = ["q", "1 0 0 -1 0 64 cm"];
  const paint = (d) => {
    const paths = d.matchAll(/([MLCZ])([^MLCZ]*)/g);
    const ops = { M: "m", L: "l", C: "c", Z: "h" };
    for (const [, op, args] of paths) commands.push(`${args} ${ops[op]}`.trim());
    commands.push("f");
  };
  const ink = (hex) => {
    if (hex === "#000000") return "0 g";
    if (hex === "#ffffff") return "1 g";
    return hex.slice(1).match(/../g).map(v =>
      (parseInt(v, 16) / 255).toFixed(4)).join(" ") + " rg";
  };
  for (const [, color, d] of brandPaths(variant)) {
    commands.push(ink(color));
    paint(d);
  }
  if (full) {
    commands.push(ink(brandVariants[variant].ink));
    for (const line of brandArtwork.type) {
      for (const [name, x, y] of line.locations) {
        commands.push("q", `1 0 0 1 ${x} ${y} cm`);
        paint(line.glyphs[name]);
        commands.push("Q");
      }
    }
  }
  commands.push("Q");
  const stream = commands.join("\n") + "\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} 64] /Resources << >> /Contents 4 0 R >>`,
    `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
  ];
  let file = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((obj, i) => {
    offsets.push(file.length);
    file += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = file.length;
  file += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  file += offsets.slice(1).map(n => String(n).padStart(10, "0") + " 00000 n \n").join("");
  return file + `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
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
  const base = `srca-${layout}-${variant}`;
  if (format === "pdf") return download(base + ".pdf", brandPDF(layout, variant), "application/pdf");
  const editable = format === "source";
  let fonts = "";
  if (editable && layout === "full") {
    try { fonts = await brandLiveType(); }
    catch { return toast("The editable fonts could not be loaded. Retry or choose the outlined SVG."); }
  }
  const svg = brandSVG(layout, variant, editable, "", fonts);
  if (format === "png") {
    try { download(base + ".png", await brandPNG(svg, layout), "image/png"); }
    catch { toast("The image could not be created. Try downloading the SVG."); }
    return;
  }
  download(base + (format === "source" ? "-editable.svg" : ".svg"), svg, "image/svg+xml");
};

function brandSamples(variant) {
  return `<div class="brandMiniIcons">${[16, 32, 48].map(size =>
    `<span>${brandSVG("compact", variant, false, size)}${size} px</span>`).join("")}</div>`;
}

function brandPrintPage() {
  return brandStyles + heading("Brand kit", "Print proof", "Check the full logo and compact emblem together on a local printer.") +
    `<div class="buttons brandKitActions">${btn("print", "Print this sheet", "primary")}${link("brand-kit", "Back to downloads", "secondary")}</div>
    <section class="brandProof"><h2>Solomon Rising Sun</h2><p>Proposed identity · Printer proof</p>
    <div class="brandProofGrid">${Object.entries(brandVariants).map(([key, v]) =>
      `<div><div class="brandCaption"><h3>${v.name}</h3></div><div class="brandSample" data-tone="${key}">${brandSVG("full", key)}${brandSVG("compact", key)}</div></div>`).join("")}</div>
    <div class="brandMini"><h3>Compact icon at small sizes</h3>${brandSamples("black")}</div>
    <p>Check that the rays, ring and diagonal band stay open in black ink. The navy panel shows the white artwork on a dark surface.</p></section>`;
}

function brandKitPage() {
  if (route[1] === "proof") return brandPrintPage();
  const variant = Object.hasOwn(brandVariants, route[1]) ? route[1] : "color";
  return brandStyles + heading("Brand kit", "The Solomon Rising Sun", "Proposed identity for Solomon Rise & Care. Choose a colorway to see the logo and download its artwork.") +
    `<nav class="brandTabs" aria-label="Logo colorway">${Object.entries(brandVariants).map(([key, v]) =>
      `<a href="#brand-kit${key === "color" ? "" : "/" + key}" aria-current="${variant === key}">${v.name}</a>`).join("")}</nav>
    <div class="brandGallery">${["full", "compact"].map(layout => {
      const full = layout === "full";
      const button = (format, label, cl) => btn("brandDownload", label, cl, `${layout}/${variant}/${format}`);
      return `<section class="brandCard" aria-label="${full ? "Full horizontal logo" : "Compact emblem"}"><div class="brandCanvas" data-tone="${variant}">${brandSVG(layout, variant)}</div>
      <div class="brandDetails"><h2>${full ? "Full horizontal logo" : "Compact emblem"}</h2><p>${full ? "For page headers, reports and stationery." : "For app icons, favicons and small spaces."}</p>
      <div class="brandDownloads" aria-label="Download artwork">${["svg", "png", "pdf"].map(f => button(f, f.toUpperCase(), "secondary")).join("")}</div>
      ${button("source", "Download editable SVG", "plain")}</div></section>`;
    }).join("")}</div>
    <div class="brandMini"><div><h2>Small-size and print checks</h2>${link("brand-kit/proof", "Preview the printer proof", "textLink")}</div>${brandSamples("black")}</div>
    ${box("Using the identity", `<div class="brandColors">${[["Pacific Blue", "#2050B3"], ["Island Green", "#315A37"], ["Sun Gold", "#F5D34B"], ["Deep Navy", "#0F294A"]].map(([name, color]) => `<span style="border-color:${color}">${name}<small>${color}</small></span>`).join("")}</div>
    <p>Use Fraunces Semibold for the name and Alegreya Sans Medium for the location. Pair gold backgrounds with dark text. Use the black logo for single-ink printing and the white logo over dark surfaces.</p>
    <p>Choose photographs of everyday work with permission from the people shown. For children, record guardian consent. Ask local staff to review imagery and captions for accuracy before publishing.</p>`)}`;
}
