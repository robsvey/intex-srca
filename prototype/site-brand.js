// Only location and object photographs are available as editorial defaults. Identifiable
// field media goes through renderAsset and the verified public-story consent query.
const editorialPhotos = {
  school: "Blue and yellow school buildings in Honiara",
  rainwater: "A rainwater tank and outdoor tap beside banana trees",
  malaita: "Coastal homes beside the water on Malaita",
  workshop: "A raised timber frame under construction among banana trees",
  "classroom-detail": "School bags and exercise books beside a classroom window",
  "wash-detail": "Washing buckets outside a village home",
  "enterprise-detail": "Fresh tomatoes at Honiara Central Market",
  "village-path": "A detail of a thatched village roof",
  "shore-detail": "Blue water meeting the horizon off the Solomon Islands",
  sink: "Concrete wash basin and tap",
  coast: "Shoreline in the Solomon Islands"
};
function brandImage(key, alt, {eager = false, className = "", sizes = "(max-width: 700px) 100vw, 48vw"} = {}) {
  if (!Object.hasOwn(editorialPhotos, key)) return "";
  const medium = ASSETS[key + "-small"] || ASSETS[key];
  const sources = lowDataConnection() ? medium : medium + " 480w, " + ASSETS[key] + " 900w";
  return '<picture class="brandPicture ' + h(className) + '"><source type="image/webp" srcset="' +
    sources + '" sizes="' + h(sizes) + '"><img width="900" height="600" loading="' +
    (eager ? 'eager' : 'lazy') + '" decoding="async" src="' + ASSETS[key + "-fallback"] +
    '" alt="' + h(editorialPhotos[key]) + '"></picture>';
}
function publicLogo(variant) {
  return '<img class="identityLogo" width="167" height="48" src="' +
    ASSETS["srca-logo-full-" + variant] + '" alt="Solomon Rise &amp; Care">';
}
function donorFooter() {
  return '<footer class="donorFooter"><div class="wrap"><div class="footerIdentity">' +
    link("home", publicLogo("white")) + '<p>Rising Together, Caring Forever</p></div>' +
    '<nav aria-label="About the association"><h2>About</h2>' +
    link("about","Our story and team") + link("impact","Impact report") + link("photo-credits","Photo credits") + link("brand-kit","Brand kit") +
    '</nav><nav aria-label="Programs and partnerships"><h2>Our work</h2>' +
    link("education","Education") + link("water","Clean water") + link("jobs","Jobs") + link("businesses","Businesses") +
    link("board","University projects") + link("map","Impact map") +
    '</nav><section><h2>Contact</h2><address>Unit F, ACE Compound<br>Kukum Hwy, Honiara<br>' +
    '<a href="tel:+6777150132">+677 715 0132</a><br><a href="mailto:solomonriseandcare@gmail.com">solomonriseandcare@gmail.com</a></address>' +
    link("contact","Contact the team") +
    '</section><div class="footerLegal"><span>Registered charitable trust · CT 134 of 2026</span>' +
    link("privacy","Privacy") + link("accountability","Accountability") + '</div></div></footer>';
}
