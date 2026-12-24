// Outils communs aux écrans du téléphone.
"use strict";
const $ = s => document.querySelector(s), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), doux = x => x * x * (3 - 2 * x);
const web = (s, n = "") => `../images/riso/web/${s}${n}.webp`, FICHE = s => `cabinet-regards.html#${s}`;
const USAGES = { empoisonner: "Empoisonner", soigner: "Soigner", fabriquer: "Fabriquer", celebrer: "Célébrer", parfumer: "Parfumer", nourrir: "Nourrir" };
const CLE = "tubercule.cueillette";
const NAV = `<a class="marque" href="accueil-lisiere.html">TUBERCULE</a><a href="collection.html">Collection</a><a href="cabinet-regards.html">Cabinet</a><a href="carte.html">Territoires</a><a href="recits.html">Récits</a>`;
const BAS = `<button type="button" class="bas" aria-label="Suite"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v17M5 13l7 7 7-7"/></svg></button>`;
function menu(ici) {
  const n = document.createElement("nav"); n.className = "site"; n.setAttribute("aria-label", "Navigation principale"); n.innerHTML = NAV;
  if (ici >= 0) n.children[ici].setAttribute("aria-current", "page"); document.body.append(n);
}
// la couleur de la terre, et de ce qui est écrit dessus
function terre(usage) { document.documentElement.dataset.sol = usage || ""; const r = document.documentElement.style; r.setProperty("--sol", usage ? `var(--${usage})` : "var(--cobalt)"); r.setProperty("--sur", !usage || usage === "fabriquer" ? "#fff" : "#111"); }
const suite = d => scrollTo({ top: (Math.round(scrollY / innerHeight) + d) * innerHeight, behavior: "smooth" });
addEventListener("click", e => { if (e.target.closest(".bas")) suite(1); });
addEventListener("keydown", e => { const s = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (s && !e.defaultPrevented) { e.preventDefault(); suite(s); } });
// un petit glissé lent suffit pour passer à l'écran suivant (avec de l'élan, le navigateur le fait déjà)
if (!document.querySelector("#rangs")) {
  let d = null;
  addEventListener("touchstart", e => { d = e.touches.length === 1 ? { y: e.touches[0].clientY, k: Math.round(scrollY / innerHeight), l: [] } : null; }, { passive: true });
  addEventListener("touchmove", e => { if (d) { d.l.push([e.touches[0].clientY, performance.now()]); if (d.l.length > 5) d.l.shift(); } }, { passive: true });
  addEventListener("touchend", e => {
    if (!d) return; const { y, k, l } = d, f = e.changedTouches[0].clientY, dy = y - f, a = l[0]; d = null; if (Math.abs(dy) < 45 || !a || document.documentElement.scrollHeight <= innerHeight + 2 || document.body.classList.contains("lecture")) return;
    if (Math.abs(a[0] - f) / Math.max(1, performance.now() - a[1]) < .9) scrollTo({ top: Math.max(0, k + Math.sign(dy)) * innerHeight, behavior: "smooth" });
  }, { passive: true });
}
