// Le menu est une racine. Elle court sous les cinq noms, suit la souris en s'épaississant, et gonfle en tubercule autour du nom visé.
// D'une page à l'autre, le tubercule dégonfle là où l'on était et gonfle là où l'on va, sans coupure : l'état passe d'une page à la suivante.
"use strict";
(() => {
  const nav = document.querySelector("nav.site"), liens = [...nav.querySelectorAll("a")], CLE = "tubercule.racine", SVG = "http://www.w3.org/2000/svg";
  const COULEURS = ["#FFE14D", "#C8F03C", "#F869B9", "#FF8A3D", "#B79CFF"], ici = liens.findIndex(a => a.hasAttribute("aria-current"));
  const svg = document.createElementNS(SVG, "svg"); svg.setAttribute("class", "racine"); svg.setAttribute("aria-hidden", "true");
  const trait = (c, f) => { const p = document.createElementNS(SVG, "path"); p.setAttribute("class", c); if (f) p.setAttribute("fill", f); svg.append(p); return p; };
  const poils = trait("poils"), corps = trait("corps"), tubes = COULEURS.map(c => trait("tube", c));
  nav.prepend(svg);

  // ---- mesures : le centre et la demi-largeur de chaque mot, la hauteur de la racine
  let W = 0, H = 0, P = false, mots = [], cheveux = [];
  function mesurer() {
    const n = nav.getBoundingClientRect(); W = n.width; H = n.height; P = innerWidth < 700 || innerHeight < 500;
    mots = liens.map(a => { const r = document.createRange(); r.selectNodeContents(a); const b = r.getBoundingClientRect(); return { x: b.left + b.width / 2 - n.left, l: b.width / 2 }; });
    let g = 7; const h = () => (g = g * 16807 % 2147483647) / 2147483647;                        // toujours les mêmes radicelles
    cheveux = []; for (let x = 10; x < W; x += (P ? 9 : 13) + h() * (P ? 20 : 34)) cheveux.push({ x, l: 3 + h() * 5, d: (h() - .5) * 9 });
  }

  // ---- mouvement : un ressort par tubercule, un pour l'épaisseur qui suit la souris
  const a = new Float64Array(5), va_ = new Float64Array(5);
  let vise = -1, part = -1, mx = -1, sx = -1, sa = 0, onde = null, raf = 0, avant = 0, pousse = 1;
  const but = i => i === part || (part < 0 && i === ici) ? 1 : i === vise ? .94 : 0;
  function pas(dt) {
    let bouge = false;
    for (let i = 0; i < 5; i++) {
      const c = but(i); va_[i] += ((c - a[i]) * 210 - va_[i] * (c ? 17 : 24)) * dt; a[i] += va_[i] * dt;
      if (Math.abs(c - a[i]) > .002 || Math.abs(va_[i]) > .02) bouge = true; else { a[i] = c; va_[i] = 0; }
    }
    return bouge;
  }
  const bosse = (d, l) => Math.exp(-Math.pow(Math.abs(d) / l, P ? 4.6 : 3.4));
  function dessiner() {
    const y0 = P ? 35 : 42, haut = P ? 26 : 34, bas = P ? 9 : 12, N = P ? 3 : 5, dessus = [], dessous = [], fin = W * pousse;
    const axe = x => y0 + 1.5 * Math.sin(x / 83 + 1) + .9 * Math.sin(x / 31), gros = x => (P ? 1.7 : 2.1) + .7 * Math.sin(x / 57) + .5 * Math.sin(x / 19 + 2);
    const large = i => P ? (mots[i].l + 1) / .86 : (mots[i].l + 9) / .68, enfle = (x, i) => a[i] <= 0 ? 0 : a[i] * bosse(x - mots[i].x, large(i));
    const plus = x => (sa > .01 ? sa * 3.4 * Math.exp(-Math.pow((x - sx) / (P ? 26 : 46), 2)) : 0) + (onde ? 5 * onde.f * Math.exp(-Math.pow((x - onde.x) / 38, 2)) : 0);
    for (let x = -4; x <= fin + 4; x += N) {
      const e = (gros(x) + plus(x)) * Math.min(1, (fin + 4 - x) / 60 + (pousse >= 1 ? 1 : 0)), y = axe(x); dessus.push(`${x},${(y - e).toFixed(1)}`); dessous.push(`${x},${(y + e).toFixed(1)}`);
    }
    corps.setAttribute("d", `M${dessus.join("L")}L${dessous.reverse().join("L")}Z`);
    // les tubercules : ils naissent de la racine, effilés aux deux bouts, un peu irréguliers
    tubes.forEach((p, i) => {
      if (a[i] < .015) { if (p.hasAttribute("d")) p.removeAttribute("d"); return; }
      const m = mots[i], l = large(i) * 1.5, t = [], b = [];
      for (let x = m.x - l; x <= m.x + l; x += N * .8) {
        const f = enfle(x, i), g = f * (1 + .035 * Math.sin(x / 17 + i * 2) + .025 * Math.sin(x / 9 + i)), y = axe(x), k = Math.min(1, f * 9) * gros(x);
        t.push(`${x.toFixed(1)},${(y - k - haut * g).toFixed(1)}`); b.push(`${x.toFixed(1)},${(y + k + bas * g * (1 + .16 * Math.sin(x / 15 + i))).toFixed(1)}`);
      }
      p.setAttribute("d", `M${t.join("L")}L${b.reverse().join("L")}Z`);
    });
    // les radicelles : plus longues sous un tubercule, elles penchent vers la souris
    poils.setAttribute("d", cheveux.map(c => {
      if (c.x > fin) return "";
      let f = 0; for (let i = 0; i < 5; i++) f = Math.max(f, enfle(c.x, i));
      const y = axe(c.x) + gros(c.x) - 1 + bas * f, L = c.l * (1 + .55 * Math.max(0, f)), q = c.d + (sa > .01 ? sa * Math.max(-6, Math.min(6, (sx - c.x) / 16)) * Math.exp(-Math.pow((c.x - sx) / 150, 2)) : 0);
      return `M${c.x.toFixed(1)},${y.toFixed(1)}q${(q * .1).toFixed(1)},${(L * .6).toFixed(1)} ${q.toFixed(1)},${L.toFixed(1)}`;
    }).join(""));
    liens.forEach((e, i) => e.classList.toggle("gonfle", a[i] > .55));
  }
  function image(t) {
    raf = 0; const dt = Math.max(0, Math.min(.05, (t - avant) / 1000)); avant = t; let bouge = false;
    for (let r = dt; r > 0; r -= .008) bouge = pas(Math.min(r, .008)) || bouge;
    const c = mx >= 0 ? 1 : 0; sa += (c - sa) * (1 - Math.exp(-dt * 9)); sx += (Math.max(mx, 0) - sx) * (mx >= 0 ? 1 - Math.exp(-dt * 13) : 0);
    if (Math.abs(c - sa) > .01 || (mx >= 0 && Math.abs(mx - sx) > .3)) bouge = true; else sa = c;
    if (onde) { const k = Math.min(1, (performance.now() - onde.t) / 420), e = k * k * (3 - 2 * k); onde.x = onde.de + (onde.vers - onde.de) * e; onde.f = Math.sin(Math.PI * k); if (k >= 1) onde = null; bouge = true; }
    if (pousse < 1) { pousse = Math.min(1, pousse + dt / .9); bouge = true; }
    dessiner(); if (bouge) relancer();
  }
  const relancer = () => { if (!raf) raf = requestAnimationFrame(image); };
  const reveiller = () => { if (!raf) avant = performance.now(); relancer(); };

  // ---- souris, clavier, clic
  nav.addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse" || part >= 0) return;
    const x = e.clientX - nav.getBoundingClientRect().left; if (mx < 0 && sa < .05) sx = x; mx = x;
    vise = liens.indexOf(e.target.closest("a")); reveiller();
  });
  nav.addEventListener("pointerdown", e => { if (e.pointerType === "mouse" || part >= 0) return; vise = liens.indexOf(e.target.closest("a")); reveiller(); });   // au doigt : il gonfle dès qu'on touche
  nav.addEventListener("pointerleave", () => { mx = -1; if (part < 0) vise = -1; reveiller(); });
  nav.addEventListener("focusin", e => { if (e.target.matches(":focus-visible")) { vise = liens.indexOf(e.target); reveiller(); } });
  nav.addEventListener("focusout", () => { if (part < 0) { vise = -1; reveiller(); } });
  const garder = () => { try { sessionStorage.setItem(CLE, JSON.stringify({ a: [...a], v: [...va_], t: Date.now() })); } catch { /* stockage bloqué */ } };
  nav.addEventListener("click", e => {
    const i = liens.indexOf(e.target.closest("a")); if (i < 0 || i === ici) return;
    part = i; const de = ici >= 0 ? mots[ici].x : 0; onde = { de, vers: mots[i].x, x: de, f: 0, t: performance.now() }; garder(); reveiller();   // la sève part vers la page choisie
  }, true);
  addEventListener("pagehide", garder);
  addEventListener("pageshow", e => { if (e.persisted) { part = vise = mx = -1; reveiller(); } });

  // ---- départ : on reprend la racine où la page d'avant l'a laissée ; à la toute première page, elle pousse depuis le bord gauche
  mesurer();
  try {
    const s = JSON.parse(sessionStorage.getItem(CLE)); sessionStorage.removeItem(CLE);
    if (s) { s.a.forEach((x, i) => { a[i] = x; va_[i] = s.v[i]; }); for (let r = Math.min(2.5, (Date.now() - s.t) / 1000); r > 0; r -= .008) pas(.008); } else pousse = 0;
  } catch { pousse = 0; }
  dessiner(); reveiller();
  const remesurer = () => { mesurer(); dessiner(); reveiller(); };
  document.fonts.ready.then(remesurer); addEventListener("resize", remesurer);
})();
