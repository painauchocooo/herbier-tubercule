// Le pré et ce qu'il partage avec le bouquet. Chargé avant accueil-insolation.js et collection.html.
"use strict";
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const RM = new URLSearchParams(QS).has("calme");   // les animations jouent même si Windows a coupé les siennes ; ?calme les coupe
const FICHE = s => `cabinet-regards.html#${s}`;
const ouvrir = u => { va(u); };
// Point d'attache de chaque planche (fractions de la planche) : là où le lien serre la tige, puis largeur/hauteur
// de la planche (images/riso/web) : le bouquet se compose avant le chargement, chaque plante se pose dès qu'elle arrive.
const ATTACHE = {
  belladone: [.79, .92, .863], digitale: [.44, .92, .732], cigue: [.48, .95, .732], aconit: [.47, .93, .442], if: [.52, .94, .609],
  "laurier-rose": [.34, .90, .522], ricin: [.43, .95, .76], datura: [.53, .95, .938], mandragore: [.40, .72, .719], colchique: [.42, .80, .558],
  muguet: [.36, .82, .569], berce: [.55, .85, .757], mancenillier: [.66, .95, .742], abrus: [.60, .92, .573], gloriosa: [.05, .92, .82], gympie: [.50, .86, .791],
};
// ---------- Le pré : les autres plantes du Cabinet ----------
// Chaque plante est un ressort : elle sort de terre quand la section paraît, ondule, se couche au passage de la souris
// (ou du doigt qui fait défiler), grandit au survol en écartant ses voisines, et s'arrache quand on la clique.
// Le titre se découpe en lettres (le texte reste lu d'un bloc par les lecteurs d'écran).
function epeler(h) {
  const t = h.textContent; let i = 0; h.setAttribute("aria-label", t);
  h.innerHTML = t.split(" ").map(m => `<span class="mot" aria-hidden="true">${[...m].map(c => `<i style="--i:${i++}">${c}</i>`).join("")}</span>`).join(" ");
}
function pre(autres) {
  const sec = document.querySelector(".autres"), ol = document.getElementById("autres-liste"), hc = document.getElementById("herbe"), hx = hc.getContext("2d");
  const h = sec.querySelector("h1, h2"); epeler(h);
  const TAILLES = [.94, .72, .86, .66, .98, .76, .9, .7, .82], PX = 3;
  const pl = [...ol.children].map((li, i) => ({ li, img: li.querySelector("img"), at: ATTACHE[autres[i].slug] || [.5, .95, .7], a: 0, va: 0, g: 0, vg: 0, s: 0, x: 0, ph: i * 1.9, eau: 0, e: 0, ve: 0 }));
  const bouton = document.getElementById("arrosoir"), main = document.getElementById("en-main");
  let tenu = false, verse = false, ex = 0, ey = 0, pluie = 0, grains = [];                 // arrosoir : pomme en (ex, ey), en px dans l'herbe
  let brins = [], large = 0, haut = 0, survol = -1, vu = false, depuis = 0, avant = 0, raf = 0, sx = 0, rafale = 0, px = 0, dernierX = null;
  function mesurer() {
    large = sec.clientWidth; haut = ol.querySelector(".pousse")?.clientHeight || 400;
    ol.style.setProperty("--nom", Math.min(17, (pl[0]?.li.clientWidth || 200) / 6.7) + "px");   // beaucoup de plantes : noms plus petits, jamais collés
    // place sous le titre : une plante arrosée ne monte jamais sur le texte
    const titre = document.createRange(); titre.selectNodeContents(h);
    const rt = { right: titre.getBoundingClientRect().right, bottom: h.getBoundingClientRect().bottom }, place = ol.querySelector(".pousse") ? ol.querySelector(".pousse").getBoundingClientRect().bottom - rt.bottom - 6 : haut;
    pl.forEach((p, i) => {
      const [ax, ay, ar] = p.at, col = p.li.clientWidth, h = Math.min(haut * TAILLES[i % TAILLES.length] / ay * .97, Math.max(col * 2.1, 170) / ar);
      p.h = h; p.cx = p.li.offsetLeft + col / 2; p.col = col;
      const libre = p.cx - ol.scrollLeft - ax * ar * h * 1.7 > rt.right;
      p.k = clamp((libre ? haut + 60 : Math.min(haut + 60, place)) / (h * ay) - 1, .06, .8);                                      // de combien elle grandit, bien arrosée
      Object.assign(p.img.style, { height: h + "px", width: h * ar + "px", left: col / 2 - ax * ar * h + "px", bottom: -(1 - ay) * h + "px", transformOrigin: `${ax * 100}% ${ay * 100}%` });
    });
    hc.width = Math.ceil(large / PX); hc.height = Math.ceil((haut + 40) / PX); hc.style.height = hc.height * PX + "px";
    brins = Array.from({ length: Math.round(large / 7) }, (_, i) => { const r = k => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); }; return { x: r(1) * hc.width, h: 5 + r(2) ** 2 * 20, p: r(3) * 6, l: (r(4) - .5) * 7, t: r(5) < .45, e: brins[i]?.e || 0 }; });
  }
  function dessiner(t) {
    pl.forEach(p => {
      const lift = p.s * 14 + (p.arrache ? p.arr * 120 : 0);
      p.img.style.transform = `translate(${p.x}px, ${(1 - p.g) * p.h * 1.05 - lift}px) rotate(${p.a}deg) skewX(${-p.a * .6}deg) scale(${1 + p.s * .1 + p.e * p.k})`;
    });
    hx.clearRect(0, 0, hc.width, hc.height); hx.fillStyle = "#134FC2";
    const glisse = ol.scrollLeft / PX, tour = hc.width + 12;                                 // l'herbe défile avec les plantes
    for (const b of brins) {
      const bx = ((b.x - glisse) % tour + tour) % tour - 6, d = (bx * PX - px) / 170, pli = b.l + Math.sin(t * 1.3 + b.p + b.x * .03) * 2 + rafale * Math.exp(-d * d) * .5;
      const bh = b.h * (1 + b.e * 1.1);
      for (let y = 0; y < bh; y++) { const f = y / bh, x = Math.round(bx + pli * f * f); if (!b.t || (x + y) & 1) hx.fillRect(x, hc.height - 1 - y, f < .45 ? 2 : 1, 1); }
    }
    for (const g of grains) {
      const x = Math.round(g.x), y = Math.round(g.y);
      if (g.t === "eau") { hx.fillStyle = "#fff"; hx.fillRect(x - 1, y - 1, 3, 5); hx.fillStyle = "#134FC2"; hx.fillRect(x, y, 1, 3); }
      else { hx.fillStyle = g.t; hx.fillRect(x, y, g.c, g.c); }
    }
  }
  // Arrosage : des gouttes en pixels tombent de la pomme ; la plante boit et grandit par bonds, avec un peu de pollen.
  function arroser(dt, t) {
    const sol = hc.height - 1, coule = verse || pluie > 0;
    if (coule) {
      for (let n = pluie > 0 ? 7 : 3; n--;) grains.push(pluie > 0 ? { t: "eau", x: Math.random() * hc.width, y: -4, vx: 0, vy: 60 + Math.random() * 40 } : { t: "eau", x: ex / PX + (Math.random() - .5) * 5, y: ey / PX + Math.random() * 3, vx: (Math.random() - .65) * 26, vy: 10 + Math.random() * 25 });
      const boit = (cx, l) => pluie > 0 ? .55 : Math.exp(-(((cx - ex + 10) / l) ** 2));
      for (const p of pl) {
        const avant = Math.floor(p.eau * 4 + .001);
        p.eau = Math.min(1, p.eau + dt / 2.4 * boit(p.cx - ol.scrollLeft, Math.min(p.col * .55, 90)));
        if (Math.floor(p.eau * 4 + .001) > avant) {                                         // un bond tous les quarts
          const fini = p.eau >= .999, x = (p.cx - ol.scrollLeft) / PX, y = sol - p.h * p.at[1] * (.75 + p.e * p.k) / PX;
          p.va += (Math.random() < .5 ? -1 : 1) * (fini ? 170 : 80);
          for (let i = fini ? 34 : 9; i--;) grains.push({ t: i % 3 ? "#F869B9" : "#134FC2", c: 1 + (Math.random() * 2 | 0), x: x + (Math.random() - .5) * 24, y, vx: (Math.random() - .5) * 90, vy: -30 - Math.random() * 70, v: 1.4 });
        }
      }
      for (const b of brins) b.e = Math.min(1, b.e + dt / 1.6 * boit((((b.x - ol.scrollLeft / PX) % (hc.width + 12) + hc.width + 12) % (hc.width + 12) - 6) * PX, 60));
    }
    pluie = Math.max(0, pluie - dt);
    for (const g of grains) {
      g.vy += 210 * dt; g.x += g.vx * dt; g.y += g.vy * dt; if (g.v) g.v -= dt;
      if (g.y >= sol - 2) {
        if (g.t === "eau" && Math.random() < .5) { g.t = "#134FC2"; g.c = 1; g.vy = -20 - Math.random() * 30; g.vx = (Math.random() - .5) * 50; g.v = .3; g.y = sol - 3; }
        else g.mort = true;
      }
      if (g.v !== undefined && g.v <= 0) g.mort = true;
    }
    grains = grains.filter(g => !g.mort).slice(-500);
    for (const p of pl) { const but = Math.floor(p.eau * 4 + .001) / 4; p.ve += ((but - p.e) * 150 - p.ve * 9) * dt; p.e += p.ve * dt; }
  }
  function image(now) {
    raf = 0;
    const t = now / 1000, dt = Math.min(.033, t - (avant || t)); avant = t;
    rafale *= Math.exp(-dt * 3.5);
    pl.forEach((p, i) => {
      const but = vu && t - depuis > i * .08 ? 1 : 0;
      p.vg += ((but - p.g) * 90 - p.vg * 11) * dt; p.g += p.vg * dt;                       // pousse, avec un petit rebond
      p.va += ((Math.sin(t * 1.05 + p.ph) * 1.7 - p.a) * 55 - p.va * 4.5) * dt; p.a = clamp(p.a + p.va * dt, -32, 32);
      const k = 1 - Math.exp(-dt * 10), e = i - survol;
      p.s += ((i === survol ? 1 : 0) - p.s) * k;
      p.x += ((survol >= 0 && e ? Math.sign(e) * 30 * Math.exp(-(Math.abs(e) - 1) / 1.1) : 0) - p.x) * k;
      if (p.arrache) p.arr = Math.min(1, (p.arr || 0) + dt * 3.2);
    });
    arroser(dt, t);
    dessiner(t);
    if (vu) raf = requestAnimationFrame(image);
  }
  const souffler = (x, dx) => { px = x; rafale = clamp(rafale + dx * .5, -40, 40); pl.forEach(p => { const d = (p.cx - ol.scrollLeft - x) / 150; p.va += clamp(dx, -60, 60) * 2.2 * Math.exp(-d * d); }); };
  mesurer(); addEventListener("resize", () => { mesurer(); if (RM) dessiner(0); });
  pl.forEach((p, i) => {
    p.li.addEventListener("pointerenter", e => { if (e.pointerType === "mouse" && !tenu) survol = i; });
    p.li.addEventListener("pointerleave", () => { if (survol === i) survol = -1; });
    p.li.addEventListener("focusin", () => { if (p.li.querySelector(":focus-visible")) survol = i; });
    p.li.addEventListener("focusout", () => { if (survol === i) survol = -1; });
  });
  if (RM) { bouton.hidden = true; sec.classList.add("eclose"); pl.forEach(p => { p.g = 1; }); dessiner(0); return { ouvrir() {} }; }
  // ---- arrosoir en main
  const tenir = on => {
    tenu = on; verse = false; survol = -1;
    sec.classList.toggle("arrose", on); bouton.setAttribute("aria-pressed", String(on)); bouton.lastElementChild.textContent = on ? "Reposer" : "Arroser";
    if (!on) main.classList.remove("vue", "verse");
  };
  const porter = (e, verser) => {
    const r = hc.getBoundingClientRect(); ex = e.clientX - r.left; ey = e.clientY - r.top;
    main.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    verse = verser && ey < r.height - 24;
    main.classList.toggle("vue", !e.target.closest?.("#arrosoir")); main.classList.toggle("verse", verse);
  };
  bouton.addEventListener("click", e => {
    if (e.detail === 0 && !tenu) { pluie = 1.9; return; }                                  // au clavier : une averse pour tout le pré
    tenir(!tenu); if (tenu) porter(e, false);
  });
  sec.addEventListener("pointermove", e => { if (tenu && (e.pointerType === "mouse" || e.buttons)) porter(e, !!e.target.closest("ol") && e.clientY > ol.getBoundingClientRect().top - 20); });
  sec.addEventListener("pointerdown", e => { if (tenu && e.pointerType !== "mouse" && e.target.closest("ol")) porter(e, true); });
  for (const n of ["pointerup", "pointercancel"]) addEventListener(n, e => { if (tenu && e.pointerType !== "mouse") { verse = false; main.classList.remove("verse"); } });
  sec.addEventListener("pointerleave", () => { verse = false; main.classList.remove("vue", "verse"); });
  addEventListener("scroll", () => { if (tenu) { verse = false; main.classList.remove("vue", "verse"); } }, { passive: true });
  addEventListener("keydown", e => { if (e.key === "Escape" && tenu) tenir(false); });
  sec.addEventListener("pointermove", e => { if (e.pointerType === "mouse") { if (dernierX !== null) souffler(e.clientX, e.clientX - dernierX); dernierX = e.clientX; } });
  sec.addEventListener("pointerleave", () => { dernierX = null; });
  ol.addEventListener("scroll", () => { souffler(large / 2, (sx - ol.scrollLeft) * .6); sx = ol.scrollLeft; }, { passive: true });
  ol.addEventListener("click", e => {
    const li = e.target.closest("li"), p = pl.find(q => q.li === li);
    if (!p || e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault(); if (p.arrache || tenu) return;                                    // arrosoir en main : on arrose, on n'ouvre pas
    p.arrache = true; p.va += 160;
    setTimeout(() => ouvrir(li.querySelector("a").getAttribute("href")), 380);
  });
  addEventListener("pageshow", () => pl.forEach(p => { p.arrache = false; p.arr = 0; }));
  // Les plantes sortent de terre quand le rideau d'herbe s'est assez ouvert, et repoussent à chaque passage.
  let ouvert = false, r = 0;
  const bascule = () => {
    if (ouvert && r > .3 && !vu) { vu = true; sec.classList.add("eclose"); depuis = performance.now() / 1000; avant = 0; mesurer(); if (!raf) raf = requestAnimationFrame(image); }
    if ((r === 0 || !ouvert) && vu) { vu = false; sec.classList.remove("eclose"); if (tenu) tenir(false); grains = []; pl.forEach(p => { p.g = p.vg = 0; }); dessiner(0); }
  };
  new IntersectionObserver(l => { r = l[l.length - 1].intersectionRatio; bascule(); }, { threshold: [0, .3, .35] }).observe(sec);
  dessiner(0);
  return { ouvrir(on) { if (on !== ouvert) { ouvert = on; bascule(); } } };
}

