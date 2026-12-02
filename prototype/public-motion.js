// Animation enhances the existing document. Public screens and links work without GSAP.
const publicMotionPreference = matchMedia("(prefers-reduced-motion: reduce)");
let publicMotionLoad;
let publicMotionContext;
let publicMotionObserver;
let lastPublicSelection;
const seenPublicSections = new Set();

function stopPublicMotion() {
  publicMotionObserver?.disconnect();
  publicMotionObserver = null;
  publicMotionContext?.revert();
  publicMotionContext = null;
}
publicMotionPreference.addEventListener("change", stopPublicMotion);

function loadPublicMotion() {
  if (!publicMotionLoad) publicMotionLoad = new Promise(resolve => {
    const script = document.createElement("script");
    script.async = true;
    script.src = ASSETS.gsap;
    script.onload = () => resolve(window.gsap);
    script.onerror = () => resolve(null);
    document.head.append(script);
  });
  return publicMotionLoad;
}

async function mountPublicMotion(main, entered) {
  stopPublicMotion();
  if (entered) seenPublicSections.clear();
  const current = {
    province: atlasHomeState.province, work: atlasHomeState.work,
    gift: atlasHomeState.gift, audience: atlasHomeState.audience,
  };
  const previous = lastPublicSelection;
  lastPublicSelection = current;
  if (!document.body.classList.contains("publicSite") || publicMotionPreference.matches || lowDataConnection()) return;
  const started = performance.now();
  const gsap = await loadPublicMotion();
  if (!gsap || !main.isConnected || publicMotionPreference.matches || lowDataConnection()) return;

  publicMotionContext = gsap.context(self => {
    function reveal(targets, distance = 10, duration = .38, stagger = 0) {
      if (!targets || targets.length === 0) return;
      gsap.from(targets, {y:distance, opacity:.72, duration, stagger, ease:"power2.out", clearProps:"transform,opacity"});
    }
    // Do not replay a page entrance if a slower connection has already displayed it.
    if (entered && performance.now() - started < 450) {
      reveal(main.querySelector("h1"), 8);
      const stems = main.querySelectorAll(".atlasStems line");
      if (stems.length) gsap.fromTo(stems, {strokeDasharray:"1 1", strokeDashoffset:1},
        {strokeDashoffset:0, duration:.4, ease:"power2.out", stagger:.06, clearProps:"strokeDasharray,strokeDashoffset"});
      reveal(main.querySelectorAll(".atlasPortrait"), 6, .36, .06);
    }
    if (!entered && previous && route[0] === "home") {
      if (previous.province !== current.province) reveal(main.querySelector(".nightPlace"), 6, .24);
      if (previous.work !== current.work) reveal(main.querySelector(".atlasWorkPanel .atlasSpreadText"), 5, .22);
      if (previous.gift !== current.gift) reveal(main.querySelector(".atlasSpread:not(.atlasWorkPanel) .atlasSpreadText"), 5, .22);
      if (previous.audience !== current.audience) reveal(main.querySelector(".nightRoleBody"), 5, .22);
    }
    if (!window.IntersectionObserver) return;
    self.add("revealSection", el => {
      const cards = el.querySelectorAll(".nightCard,.edEnterprise,figure");
      reveal(cards.length ? cards : el, 10, .42, .045);
    });
    publicMotionObserver = new IntersectionObserver((entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || !entry.target.isConnected || observer !== publicMotionObserver) continue;
        observer.unobserve(entry.target);
        seenPublicSections.add(entry.target.dataset.motionSection);
        self.revealSection(entry.target);
      }
    }, {threshold:.08});
    main.querySelectorAll(".nightCards,.edTeam,.edBusinessGrid,.proofGallery").forEach((el,i) => {
      el.dataset.motionSection = String(i);
      if (!seenPublicSections.has(String(i))) publicMotionObserver.observe(el);
    });
  }, main);
}
