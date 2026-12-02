// Editorial selections from the team's December 2 website-authorized collection.
// Field submissions are separate: renderAsset verifies public-story consent at display time.
const collectionPhotos = {
  "field-officers": {alt:"Two SRCA field officers in blue shirts standing on a covered veranda", height:1200},
  "honiara-team": {alt:"The Honiara office team gathered in two rows for a group photograph", height:675},
  "business-class": {alt:"Participants seated around tables with papers and notebooks during a small business class", height:675},
  "wash-installation": {alt:"A water installation crew gathered beside the tank and its concrete base", height:675},
  "station-work": {alt:"A crew laying a line of concrete blocks at a water project", width:640, height:853},
  "family-washing": {alt:"A woman standing beside wash buckets outside her home", width:640, height:853},
  "village-jetty": {alt:"A wooden jetty leading from the water to palm-lined village homes", height:675},
  "repair-before": {alt:"A timber home with weathered walls and a corrugated metal roof before repair", height:675},
  "repair-after": {alt:"A raised blue home with a red roof, covered veranda and exterior steps after repair", height:675}
};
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
  const fieldPhoto = Object.hasOwn(collectionPhotos, key) && collectionPhotos[key];
  if (!fieldPhoto && !Object.hasOwn(editorialPhotos, key)) return "";
  const medium = ASSETS[key + "-small"] || ASSETS[key];
  const width = fieldPhoto?.width || 900;
  const sources = lowDataConnection() ? medium : medium + " 480w, " + ASSETS[key] + " " + width + "w";
  return '<picture class="brandPicture ' + h(className) + '"' + (fieldPhoto ? ' data-field-photo="' + h(key) + '"' : '') + '><source type="image/webp" srcset="' +
    sources + '" sizes="' + h(sizes) + '"><img width="' + width + '" height="' + (fieldPhoto ? fieldPhoto.height : 600) + '" loading="' +
    (eager ? 'eager' : 'lazy') + '" decoding="async" src="' + ASSETS[key + "-fallback"] +
    '" alt="' + h(fieldPhoto ? fieldPhoto.alt : editorialPhotos[key]) + '"></picture>';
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
