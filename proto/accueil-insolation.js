// L'Insolation — le cyanotype composé des plantes cueillies dans La Lisière. Canvas 2D, sans bibliothèque.
// Contrat avec la Lisière : sessionStorage "tubercule.cueillette" = JSON d'un tableau de slugs (ordre de cueillette),
// repli ?c=slug,slug. Rien de cueilli : bouquet par défaut de 7 plantes.
// Paramètres de test : ?c= · ?t=0..1 (progression du scroll, exposition terminée) · ?expo=0..1 (pose puis exposition, figée)
//                      ?leve=0..1 (mobile : part de la remontée du papier bleu)
//                      ?loupe=x,y (en % de l'écran).
"use strict";
const Q = new URLSearchParams(QS);
const num = k => Q.has(k) ? clamp(parseFloat(Q.get(k)) || 0) : null;
const T = num("t"), EX = num("expo"), LV = num("leve");
// Windows sans animations : le navigateur défile par à-coups, on lisse nous-mêmes
const SACCADE = !RM && matchMedia("(prefers-reduced-motion: reduce)").matches;
let lisse = null;
const cv = document.getElementById("plaque");
const ctx = cv.getContext("2d");

const CLE = "tubercule.cueillette";
const DEFAUT = ["berce", "digitale", "cigue", "belladone", "aconit", "colchique", "muguet"];
const NOMBRES = ["zéro", "une", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix"];
const Maj = s => s[0].toUpperCase() + s.slice(1);

// Dispositions prévues selon le nombre de plantes : [angle de l'axe en degrés, hauteur (fraction de l'écran), décalage du pied].
// Ordre = ordre de dessin (du dessous vers le dessus). Le pied est décalé à l'opposé de l'inclinaison : les tiges se croisent au lien.
// Les emplacements les plus hauts reçoivent les plantes les plus élancées.
const SLOTS = [
  [[-4, .98, 0]],
  [[-12, .90, .012], [13, .80, -.012]],
  [[-3, .84, 0], [-22, .70, .016], [21, .66, -.016]],
  [[-9, .84, .008], [10, .80, -.008], [-29, .64, .02], [28, .60, -.02]],
  [[0, .86, 0], [-17, .78, .012], [16, .76, -.012], [-35, .60, .022], [34, .58, -.022]],
  [[-8, .88, .006], [9, .82, -.006], [-26, .74, .016], [25, .68, -.016], [-46, .58, .026], [45, .52, -.026]],
  [[0, .90, 0], [-15, .80, .01], [15, .74, -.01], [-31, .68, .018], [30, .62, -.018], [-52, .54, .026], [50, .48, -.026]],
  [[-6, .90, .006], [7, .84, -.006], [-20, .78, .014], [20, .72, -.014], [-36, .64, .02], [35, .58, -.02], [-55, .52, .028], [54, .46, -.028]],
  [[0, .92, 0], [-12, .84, .008], [12, .80, -.008], [-25, .74, .014], [24, .68, -.014], [-39, .62, .02], [38, .56, -.02], [-55, .50, .028], [55, .44, -.028]],
  [[-5, .92, .004], [6, .86, -.004], [-16, .80, .01], [17, .76, -.01], [-28, .70, .016], [28, .64, -.016], [-41, .60, .022], [41, .54, -.022], [-55, .50, .028], [55, .44, -.028]],
];

const FOND = 0xFFC24F13, GRAIN = 0xFFD0622A, POINT = 0xFFFFFFFF, PAPIER = 0xFFFFFFFF;   // ABGR
const ign = (x, y) => { const f = 0.06711056 * x + 0.00583715 * y; const g = 52.9829189 * (f - Math.floor(f)); return g - Math.floor(g); };

let plantes = [], parSlug = {}, bouquet = [], cueilli = false, tous = false, finPose = Infinity, cyOk = false;
// Mobile : la scène (canvas, texte d'accueil) est plus haute que l'écran de LEVE px ; le premier défilement la fait
// remonter (OY de 0 à LEVE) pour montrer le bas du bouquet et « Refaire la promenade », puis le bouquet se défait.
// Coordonnées de scène = coordonnées écran + OY. Sur ordinateur, LEVE = OY = 0.
let LEVE = 0, OY = 0, ETROIT = false;                       // ETROIT : téléphone debout ; couché, on garde la mise en page de l'ordinateur
let W = 0, H = 0, K = .5, w2 = 0, h2 = 0, PH = 400, R = 140;
const cy = document.createElement("canvas"), cyx = cy.getContext("2d", { willReadFrequently: true });
const base = document.createElement("canvas"), basex = base.getContext("2d");
let depuis = 0, GR = null, t0 = 0, raf = 0, pret = false, DUREE = Infinity;
const loupe = { x: 0, y: 0, cx: 0, cy: 0, libre: !Q.has("loupe"), souris: false, clavier: null };

// ---------- Cueillette ----------
function lireCueillette() {
  let l = null;
  if (Q.has("c")) l = Q.get("c").split(",");
  else try { l = JSON.parse(sessionStorage.getItem(CLE)); } catch (e) { l = null; }
  l = Array.isArray(l) ? [...new Set(l.map(s => String(s).trim()))].filter(s => parSlug[s]).slice(0, 10) : [];
  if (Q.has("c") && l.length) try { sessionStorage.setItem(CLE, JSON.stringify(l)); } catch (e) { /* stockage bloqué */ }
  return l;
}

// ---------- Données ----------
async function demarrer() {
  const d = await (await fetch("../data/cabinet.json")).json();
  plantes = d.plantes.map((p, i) => ({ ...p, i, num: String(i + 1).padStart(4, "0") }));
  plantes.forEach(p => parSlug[p.slug] = p);
  const c = lireCueillette();
  cueilli = c.length > 0;
  bouquet = (cueilli ? c : DEFAUT).map(s => parSlug[s]);
  attribuer();
  construireDom();
  bouquet.sort((a, b) => a.z - b.z);                        // ordre de dessin ; l'index garde l'ordre de cueillette
  dimensionner();
  addEventListener("resize", () => { CADRE = null; LEVE = 0; document.body.classList.remove("range"); dimensionner(); bouquet.forEach(p => p.bmp && photogramme(p)); recadrer(); demander(); });
  addEventListener("scroll", demander, { passive: true });
  document.fonts?.ready.then(() => { bouquet.forEach(p => p.cs = null); demander(); });
  ecouterPointeur();
  construirePoses();
  t0 = performance.now();
  pret = true;
  // Chaque plante se pose dès que sa planche est là (0,14 s au moins entre deux) ; l'exposition attend la dernière.
  // En test (?t, ?expo) ou mouvement réduit, chronologie fixe.
  const fixe = EX !== null || T !== null || RM;
  // Toutes les planches d'abord : le cadrage (centre, taille) dépend de leurs silhouettes, puis elles se posent une à une.
  await Promise.all(bouquet.map(charger));
  await document.fonts?.ready;                              // le cadrage mesure le texte : polices chargées d'abord
  recadrer();
  // préparée d'avance (survol du bouton) : on attend le clic dans le jardin
  if (RELAIS) await new Promise(r => { const voir = () => RELAIS.contentWindow?.depart ? r() : setTimeout(voir, 25); voir(); });
  const ok = bouquet.filter(p => p.bmp), debut = fixe ? .2 : (performance.now() - t0) / 1000 + .1;
  ok.forEach((p, i) => { p.ta = debut + i * .085; });
  demander();
  if (RELAIS) { relais(ok); depuis = debut; }
  finPose = ok.length ? Math.max(...ok.map(p => p.ta)) + (RELAIS ? VOL : 1.1) : 0;
  DUREE = finPose + 1;
  tous = true;
  document.documentElement.dataset.pret = "1";
  demander();
  // la loupe grossit ×1,6 : planche 1200 px chargée ensuite, en tâche de fond
  for (const p of ok) try { p.hd = await createImageBitmap(await (await fetch(`../images/riso/web/${p.slug}.webp`)).blob()); } catch (e) { /* la 600 suffit */ }
}

// ---------- Le relais avec le jardin ----------
// Le jardin reste affiché dessous, figé. Chaque plante part de sa case de la boîte (même place, même taille), monte jusqu'au bouquet en
// passant de ses couleurs à son empreinte blanche, pendant que le bleu monte du sol, bord très doux. Rien ne clignote ni ne se remplace.
let RELAIS = document.documentElement.classList.contains("relais") && !RM && EX === null && T === null ? parent.TUB.relais : null;
const MONTEE = 1.7, VOL = 1.5;
function relais(ok) {
  const doc = RELAIS.contentDocument, d0 = RELAIS.contentWindow.depart, cases = new Map([...doc.querySelectorAll("#cases li")].map(li => [li.dataset.slug, li.querySelector("img")]));
  ok.forEach((p, i) => {
    const im = cases.get(p.slug), r = im && im.getBoundingClientRect();
    if (r && r.width) { const h = Math.min(r.height, r.width / p.ar), w = h * p.ar; p.depart = { x: r.left + (r.width - w) / 2 + p.ax * w, y: r.top + (r.height - h) / 2 + p.ay * h, h, plein: true }; im.style.visibility = "hidden"; }
    else p.depart = { x: d0.x + (i - (ok.length - 1) / 2) * 26, y: d0.y + 30, h: 40, plein: false };       // bouquet par défaut : elles sortent de la boîte
  });
}
function arriver() { RELAIS = null; document.documentElement.classList.remove("relais", "attend"); parent.TUB.arriver?.(); bouquet.forEach(p => { p.depart = null; }); }

async function charger(p) {
  const ancres = fetch(`../data/ancres/${p.slug}.json`).then(r => r.ok ? r.json() : null).then(a => { p.ancres = a?.ancres || null; }).catch(() => {});
  try {
    // canvas : la 600 px suffit (PH ≤ 520, planches à l'écran ≤ 650 px de haut)
    let r = await fetch(`../images/riso/web/${p.slug}-600.webp`);
    if (!r.ok) r = await fetch(`../images/riso/${p.slug}.png`);
    if (!r.ok) throw new Error(r.status);
    p.bmp = await createImageBitmap(await r.blob());
    p.ar = p.bmp.width / p.bmp.height;
    photogramme(p, 140);                                    // une petite silhouette suffit pour cadrer ; la vraie est tirée juste après, une seule fois
    await ancres;                                           // les repères se posent sur les fleurs
  } catch (e) { p.bmp = null; }
}

// Empreinte : silhouette tramée blanche (seuil IGN dans l'espace de l'image), plus une découpe élargie
// peinte en cobalt sous la plante pour séparer les plantes qui se chevauchent (2 px, 4 px dès 6 plantes).
// Dès 6 plantes, les aplats s'allègent : il ne reste que les traits et le contour, le bouquet ne fait plus masse.
function photogramme(p, ph = PH) {
  const fourni = bouquet.length >= 6, SEUIL = fourni ? .40 : .52, RAY = fourni ? 4 : 2;
  const pw = Math.max(1, Math.round(ph * p.ar));
  const c = document.createElement("canvas"); c.width = pw; c.height = ph;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(p.bmp, 0, 0, pw, ph);
  const im = x.getImageData(0, 0, pw, ph), d = im.data, a8 = new Uint8Array(pw * ph);
  let sx = 0, sy = 0, n = 0;
  for (let j = 0, i = 0; j < ph; j++) for (let k = 0; k < pw; k++, i++) {
    const o = i * 4, A = d[o + 3] / 255;
    a8[i] = d[o + 3];
    const L = (0.2126 * d[o] + 0.7152 * d[o + 1] + 0.0722 * d[o + 2]) / 255;
    // traits de la gravure en blanc plein, aplats en trame claire : la plante se lit comme un dessin, pas comme une masse
    const dens = Math.pow(clamp((SEUIL - L) / 0.24), 1.4);
    if (A > 0.5) { sx += k; sy += j; n++; }
    if (dens * A > ign(k, j)) { d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = 255; } else d[o + 3] = 0;
  }
  // contour de la silhouette (alpha) en blanc plein
  for (let j = 1, i = pw; j < ph - 1; j++) for (let k = 0; k < pw; k++, i++)
    if (a8[i] > 128 && k > 0 && k < pw - 1 && (a8[i - 1] <= 128 || a8[i + 1] <= 128 || a8[i - pw] <= 128 || a8[i + pw] <= 128)) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = d[i * 4 + 3] = 255; }
  x.putImageData(im, 0, 0);
  // découpe : dilatation carrée de RAY px (horizontale puis verticale)
  const hz = new Uint8Array(pw * ph);
  for (let j = 0; j < ph; j++) for (let k = 0, o = j * pw; k < pw; k++) if (a8[o + k] > 128)
    for (let q = Math.max(0, k - RAY), e = Math.min(pw - 1, k + RAY); q <= e; q++) hz[o + q] = 1;
  const dc = document.createElement("canvas"); dc.width = pw; dc.height = ph;
  const dx = dc.getContext("2d"), di = dx.createImageData(pw, ph), db = new Uint32Array(di.data.buffer);
  for (let j = 0, i = 0; j < ph; j++) for (let k = 0; k < pw; k++, i++) if (hz[i])
    for (let q = Math.max(0, j - RAY), e = Math.min(ph - 1, j + RAY); q <= e; q++) db[q * pw + k] = FOND;
  dx.putImageData(di, 0, 0);
  // silhouette blanche : le papier de la planche, sous les couleurs que montre la loupe
  const bl = document.createElement("canvas"); bl.width = pw; bl.height = ph;
  const bx = bl.getContext("2d"), bi = bx.createImageData(pw, ph);
  for (let i = 0; i < a8.length; i++) { const o = i * 4; bi.data[o] = bi.data[o + 1] = bi.data[o + 2] = 255; bi.data[o + 3] = Math.min(255, a8[i] * 1.7); }
  bx.putImageData(bi, 0, 0);
  const cx = sx / n / pw, cyy = sy / n / ph;
  // bords de la silhouette (une ligne sur quatre) : servent à cadrer le bouquet sur son emprise réelle
  const bords = [];
  for (let j = 0; j < ph; j += ph < 200 ? 1 : 4) {
    let g = -1, d = -1;
    for (let k = 0, o = j * pw; k < pw; k++) if (a8[o + k] > 128) { if (g < 0) g = k; d = k; }
    if (g >= 0) bords.push([g / pw, j / ph], [d / pw, j / ph]);
  }
  p.bords = bords;
  // angle naturel de la plante autour de son attache : on le retire pour que l'axe suive l'emplacement
  const phi = Math.atan2((cx - p.ax) * p.ar, p.ay - cyy) * 180 / Math.PI;
  Object.assign(p, { blanche: bl, photo: c, decoupe: dc, alpha: a8, aw: pw, ah: ph, centre: [cx, cyy], phi });
}

function attribuer() {
  bouquet.forEach(p => { const a = ATTACHE[p.slug] || [.5, .95, .7]; [p.ax, p.ay, p.ar] = a; p.phi = 0; });
  const slots = SLOTS[bouquet.length - 1].map((s, z) => ({ s, z }));
  const parHauteur = [...slots].sort((a, b) => b.s[1] - a.s[1]);
  const parElance = [...bouquet].sort((a, b) => a.ar - b.ar);
  parElance.forEach((p, i) => { p.slot = parHauteur[i].s; p.z = parHauteur[i].z; });
}

// ---------- DOM ----------
const lettres = n => NOMBRES[n] ?? String(n);
function carte(p, petite) {
  const src = `../images/riso/web/${p.slug}${petite ? "-600" : ""}.webp`;
  return `<a href="${FICHE(p.slug)}"><span class="${petite === "autre" ? "pousse" : "cadre"}"><img src="${src}" alt=""${petite === "autre" ? ' loading="lazy"' : ""}>${petite === "autre" ? "" : `<span class="repere" style="--retard:${bouquet.indexOf(p) * .23}s"></span>`}</span>`
    + `<span class="legende"><span class="n">N° ${p.num}</span> <span class="nom">${p.nom}</span></span></a>`;
}
function construireDom() {
  const n = bouquet.length;
  if (n === 1) document.querySelector(".tete").innerHTML = '<span class="lie">Rien dans cette plante</span> <span class="lie">ne se mange.</span>';
  const ol = document.getElementById("liste");
  bouquet.forEach(p => {
    const li = document.createElement("li"); li.dataset.slug = p.slug; li.innerHTML = carte(p, n > 5); ol.append(li); p.li = li;
    li.querySelector("img").decode().then(() => { p.imgOk = true; demander(); }).catch(() => {});
  });
  ol.dataset.n = n;
  ol.style.setProperty("--cd", n <= 5 ? n : Math.ceil(n / 2));      // colonnes sur grand écran
  ol.style.setProperty("--cm", n < 2 ? 1 : n <= 4 ? 2 : 3);           // colonnes sur mobile
  document.getElementById("titre-index").textContent = cueilli ? "Votre cueillette" : "Le bouquet";
  document.getElementById("compte-index").textContent = `${Maj(lettres(n))} plante${n > 1 ? "s" : ""}. Ouvrez une planche pour lire sa fiche.`;
  const autres = plantes.filter(p => !bouquet.includes(p));
  document.getElementById("autres-liste").innerHTML = autres.map(p => `<li>${carte(p, "autre")}</li>`).join("");
  document.body.classList.toggle("calme", RM);
  document.querySelector(".prairie").hidden = document.getElementById("vers-pre").hidden = !autres.length;
  if (autres.length) passage(pre(autres));
  const petite = creerLoupe();
  for (const l of [ol, document.getElementById("autres-liste")]) {
    const imgs = [...l.querySelectorAll("img")];
    l.addEventListener("pointermove", e => { if (e.pointerType !== "mouse") return; if (e.target.closest(".pousse, .cadre") && !e.target.closest(".arrose")) petite.montrer(imgs, e.clientX, e.clientY); else petite.cacher(); });
    l.addEventListener("pointerleave", petite.cacher);
  }
  addEventListener("scroll", petite.cacher, { passive: true });
  document.getElementById("cueillette").textContent = cueilli
    ? `Votre cueillette · ${lettres(n)} plante${n > 1 ? "s" : ""}`
    : `Le bouquet du Cabinet · ${lettres(n)} plante${n > 1 ? "s" : ""}`;
  document.getElementById("decrit").textContent = `Un cyanotype : ${lettres(n)} plante${n > 1 ? "s" : ""} toxique${n > 1 ? "s" : ""} (${bouquet.map(p => p.nom).join(", ")}) laissent leur empreinte blanche sur un papier bleu. La liste suit.`;
  const acc = document.querySelector(".accueil");
  const c = acc.cloneNode(true); c.classList.add("calque"); c.setAttribute("aria-hidden", "true");
  c.querySelector(".sr")?.remove(); c.querySelectorAll("[id]").forEach(x => x.removeAttribute("id")); c.querySelector("[data-a-valider]")?.removeAttribute("data-a-valider"); c.querySelector(".promenade")?.setAttribute("tabindex", "-1");
  acc.after(c);
  const nav = document.querySelector("nav.site"), nl = nav.cloneNode(true);
  nl.classList.add("loupe-nav"); nl.setAttribute("aria-hidden", "true"); nl.removeAttribute("aria-label"); nl.querySelectorAll("a").forEach(x => x.setAttribute("tabindex", "-1"));
  nav.after(nl);
  // refaire la promenade : on repart la boîte vide (la Lisière relit la clé au démarrage)
  document.addEventListener("click", e => { if (e.target.closest(".promenade")) try { sessionStorage.removeItem(CLE); } catch (x) { /* stockage bloqué */ } });
  document.querySelector(".evitement").addEventListener("click", e => {
    e.preventDefault();
    if (T === null) scrollTo(0, LEVE + innerHeight * 1.5);
    activerIndex(true);
    (ol.querySelector("a") || ol).focus();
  });
}

function activerIndex(on) {
  const salle = document.querySelector(".salle");
  if (salle.classList.contains("active") === on) return;
  salle.classList.toggle("active", on);
  document.querySelectorAll("#liste a").forEach(a => on ? a.removeAttribute("tabindex") : a.setAttribute("tabindex", "-1"));
}

function construirePoses() {
  const box = document.getElementById("poses");
  bouquet.forEach(p => {
    const b = document.createElement("button");
    b.className = "pose repere"; b.type = "button"; b.hidden = true; b.style.setProperty("--retard", `${p.z * .23}s`);
    b.setAttribute("aria-label", `N° ${p.num}, ${p.nom} : ouvrir la fiche`);
    b.onfocus = () => { loupe.clavier = p; demander(); };
    b.onblur = () => { loupe.clavier = null; demander(); };
    b.onclick = () => ouvrir(FICHE(p.slug));
    box.append(b); p.bouton = b;
  });
}

// ---------- Géométrie ----------
function dimensionner() {
  W = innerWidth; H = innerHeight + LEVE; ETROIT = W < 700 && innerHeight >= 500;
  cv.width = W; cv.height = H; cv.style.height = H + "px";
  document.querySelector(".espace").style.height = `calc(${RM || document.querySelector(".prairie").hidden ? 150 : 270}vh + ${LEVE}px)`;                             // devicePixelRatio plafonné à 1
  K = W > 1600 ? .5 : 1;                                    // empreinte en pleine résolution (demi au-delà de 1600 px)
  w2 = Math.ceil(W * K); h2 = Math.ceil(H * K);
  cy.width = base.width = w2; cy.height = base.height = h2;
  R = W < 700 || innerHeight < 500 ? 100 : 140;
  PH = clamp(Math.round(.9 * H * noeud().s * K), 200, 520);
  cyOk = false; bouquet.forEach(p => p.cs = null);
  // Le grain du papier : quelques fibres claires et de rares points blancs. Gardé tant que la taille ne change pas.
  if (!GR || GR.w !== w2 || GR.length !== w2 * h2) {
  GR = new Uint32Array(w2 * h2); GR.w = w2;
  for (let y = 0, i = 0; y < h2; y++) for (let x = 0; x < w2; x++, i++) {
    let s = Math.imul(x * 374761393 + y * 668265263, 1274126177); s = (s ^ (s >>> 13)) >>> 0;
    const u = (s % 10000) / 10000;
    GR[i] = u < .05 ? GRAIN : u < .056 ? POINT : FOND;
  }
  }
  const im = basex.createImageData(w2, h2); new Uint32Array(im.data.buffer).set(GR); basex.putImageData(im, 0, 0);
}

function noeud() {
  if (CADRE) return CADRE;
  const n = bouquet.length;
  if (ETROIT) return n >= 7 ? { x: W * .5, y: H * .86, s: .5, r: .95 } : { x: W * .5, y: H * .86, s: .6, r: 1.1 };
  if (W < 1100) return { x: W * .5, y: H * .82, s: .62, r: n >= 7 ? 1.05 : 1.2 };   // centré : un peu plus petit pour laisser la colonne de texte
  return { x: W * .5, y: H * .81, s: .76, r: n >= 7 ? 1.1 : 1.3 };
}
// Cadrage : on mesure l'emprise réelle du bouquet (bords des silhouettes, après rotation) à l'échelle 1,
// puis on l'agrandit au plus dans l'espace libre et on le centre sur la page (horizontalement) et dans cet espace (verticalement).
let CADRE = null;
function zoneLibre() {
  const nav = document.querySelector("nav.site")?.getBoundingClientRect().bottom || 56;
  const fin = e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
  const acc = document.querySelector(".accueil:not(.calque)");
  if (ETROIT) {                                             // mobile : texte au-dessus, bouquet dessous (coordonnées de scène)
    const b = fin(acc.querySelector(".aides")).bottom - accY;
    return { g: 16, d: W - 16, h: Math.max(nav, b) + 44, b: Infinity };
  }
  // ordinateur : le bouquet évite le texte (message au centre droit, gestes en bas à gauche, bouton en bas à droite),
  // silhouette contre rectangles, avec une marge
  const M = 24, bloc = e => { const r = e.classList.contains("promenade") ? e.getBoundingClientRect() : fin(e); return { l: r.left - M, r: r.right + M, t: r.top - accY - M, b: r.bottom - accY - M * -1 }; };
  const couche = innerHeight < 500, obst = (couche ? [] : [".aides", ".promenade"]).map(q => bloc(acc.querySelector(q)));
  // largeur réelle du texte du message (les lignes, pas la boîte)
  const lignes = [...acc.querySelectorAll(couche ? ".message > *, .aides p" : ".message > *")].map(fin), m = acc.querySelector(".message").getBoundingClientRect();
  const mw = Math.max(...lignes.map(r => r.right)) - Math.min(...lignes.map(r => r.left));
  return { g: 24, d: W - 40, h: nav + 24, b: H - 16, obst, mw, mh: m.height };
}
function mesurer() {
  const ok = bouquet.filter(p => p.bords?.length);
  if (!ok.length) return null;
  const N0 = { ...noeud(), x: 0, y: 0, s: 1 }, pts = [];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of ok) {
    const o = poseBouquet(p, N0);
    for (const [u, v] of p.bords) { const [x, y] = versEcran(p, o, u, v); pts.push(x, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  return { N0, x0, x1, y0, y1, pts };
}
function cadrer() {
  CADRE = null;
  const b = mesurer();
  if (!b) return null;
  const { N0, x0, x1, y0, y1, pts } = b, z = zoneLibre(), bw = x1 - x0, bh = y1 - y0;
  let s, cx, cy;
  if (ETROIT) {                                             // mobile : toute la largeur, calé sous le texte
    s = Math.min((z.d - z.g) / bw, 1.3 * innerHeight / bh); cx = W / 2; cy = z.h + bh * s / 2;
  } else {
    // le bouquet et le message (posé à sa droite, centré en hauteur) forment un ensemble centré sur la page ;
    // le bouquet est le plus grand possible sans toucher le texte des coins ni sortir de l'écran
    cy = (z.h + z.b) / 2;
    const ECART = 48, bandeH = cy - z.mh / 2 - 24, bandeB = cy + z.mh / 2 + 24;
    const essai = k => {
      const oy = cy - (y0 + y1) / 2 * k;
      let L = Infinity, Rb = -Infinity;
      for (let i = 0; i < pts.length; i += 2) {
        const X = pts[i] * k, Y = oy + pts[i + 1] * k;
        L = Math.min(L, X);
        if (Y > bandeH && Y < bandeB) Rb = Math.max(Rb, X);
      }
      if (Rb === -Infinity) Rb = L;
      const dx = W / 2 - (L + Rb + ECART + z.mw) / 2;     // décalage qui centre l'ensemble
      return { dx, oy, mx: Rb + ECART + dx };
    };
    const libre = k => {
      const { dx, oy, mx } = essai(k);
      if (mx + z.mw > z.d) return false;
      for (let i = 0; i < pts.length; i += 2) {
        const X = dx + pts[i] * k, Y = oy + pts[i + 1] * k;
        if (X < z.g || X > z.d || Y < z.h || Y > z.b) return false;
        if (X > mx - 16 && Y > bandeH && Y < bandeB) return false;
        for (const o of z.obst) if (X > o.l && X < o.r && Y > o.t && Y < o.b) return false;
      }
      return true;
    };
    let lo = 0, hi = 1.3;
    for (let it = 0; it < 22; it++) { const m = (lo + hi) / 2; if (libre(m)) lo = m; else hi = m; }
    s = lo;
    const { dx, mx } = essai(s);
    cx = dx + (x0 + x1) / 2 * s;
    document.querySelectorAll(".accueil").forEach(e => e.style.setProperty("--mx", `${Math.round(mx)}px`));
  }
  CADRE = { ...N0, s, x: cx - (x0 + x1) / 2 * s, y: cy - (y0 + y1) / 2 * s };
  return cy + bh * s / 2;                                   // bas du bouquet (scène)
}
function recadrer() {
  const avant = PH;
  let bas = cadrer();
  if (bas === null) return;
  if (ETROIT) {                                             // la scène s'allonge juste assez pour le bouton sous le bouquet
    // remontée juste assez pour que le bas du bouquet passe au-dessus du bouton fixe ; ensuite le bouquet se défait
    const leve = Math.max(Math.round(innerHeight * .08), Math.ceil(bas + 16 + 46 + 20 - innerHeight));
    if (leve !== LEVE) { LEVE = leve; dimensionner(); bas = cadrer(); }
  }
  dimensionner();                                           // PH et le front d'exposition suivent le nouveau cadrage
  bouquet.forEach(p => p.bmp && (p.ah !== PH || PH !== avant) && photogramme(p));
  viser();
}
// Où poser le repère de chaque plante : sur une fleur ou un fruit si possible, toujours sur une partie visible
// (pas recouverte par une autre plante) et à distance des repères déjà posés.
const ancreFleur = p => { const i = p.notes.findIndex(n => n.partie === "fleur" || n.partie === "fruit"), a = p.ancres?.[Math.max(0, i)]; return a ? surPlante(p, a[0] / 100, a[1] / 100) : p.centre; };
// ancre tombée juste à côté du dessin : on prend le point plein le plus proche
function surPlante(p, u, v) {
  if (!p.alpha) return [u, v];
  const plein = (x, y) => x > 2 && y > 2 && x < p.aw - 3 && y < p.ah - 3 && p.alpha[y * p.aw + x] > 128 && p.alpha[y * p.aw + x - 3] > 128 && p.alpha[y * p.aw + x + 3] > 128 && p.alpha[(y - 3) * p.aw + x] > 128 && p.alpha[(y + 3) * p.aw + x] > 128;
  const X = u * p.aw | 0, Y = v * p.ah | 0;
  if (plein(X, Y)) return [u, v];
  let m = Infinity, c = [u, v];
  for (let y = 0; y < p.ah; y += 2) for (let x = 0; x < p.aw; x += 2) { const d = (x - X) ** 2 + (y - Y) ** 2; if (d < m && plein(x, y)) { m = d; c = [x / p.aw, y / p.ah]; } }
  return c;
}
function viser() {
  const N = noeud(), vis = bouquet.filter(p => p.photo).map(p => ({ p, o: poseBouquet(p, N) })), poses = [];
  for (const { p, o } of [...vis].reverse()) {
    const c = [ancreFleur(p), ...(p.ancres || []).slice(0, p.notes.length).map(a => [a[0] / 100, a[1] / 100]), p.centre];
    for (let v = .08; v < .9; v += .06) for (let u = .1; u < .95; u += .1) c.push([u, v]);
    let choix = null, mieux = -1;
    for (const uv of c) {
      const [x, y] = versEcran(p, o, ...uv);
      if (trouver(vis, x, y)?.p !== p) continue;
      const d = Math.min(1e4, ...poses.map(q => Math.hypot(q[0] - x, q[1] - y)));
      if (d > mieux) { mieux = d; choix = uv; }
      if (d >= 64) break;
    }
    p.cible = choix || p.centre;
    poses.push(versEcran(p, o, ...p.cible));
  }
}
// Repères de l'index : même calcul que l'image (contain, calée en bas)
function poserReperes() {
  bouquet.forEach(p => {
    const r = p.li.querySelector(".cadre").getBoundingClientRect(), h = Math.min(r.height, r.width / p.ar), [u, v] = ancreFleur(p) || [.5, .4], e = p.li.querySelector(".repere");
    e.style.left = (ETROIT ? (r.width - h * p.ar) / 2 : 0) + u * p.ar * h + "px"; e.style.top = r.height - h + v * h + "px";
  });
}
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const doux = t => t * t * (3 - 2 * t);
const sortie = t => 1 - Math.pow(1 - t, 3);
const progres = () => T !== null ? T : clamp((scrollY - LEVE) / (innerHeight * 1.5));
const remontee = () => LV !== null ? LV * LEVE : T !== null ? (T > 0 ? LEVE : 0) : clamp(scrollY, 0, LEVE);

function poseBouquet(p, N) {
  const [r, h, dx] = p.slot, kh = bouquet.length < 3 ? 1 : p.ar > .8 ? .72 : p.ar > .7 ? .86 : 1;   // plantes larges : plus courtes
  return { x: N.x + dx * H * N.s, y: N.y, rot: (r * N.r - p.phi) * Math.PI / 180, h: h * H * N.s * kh };
}
function poseCase(p) {                                      // même calcul que object-fit: contain sur l'<img>
  if (p.cs) return p.cs;                                    // la salle est sticky : la case ne bouge pas au scroll, lue une fois
  const r = p.li.querySelector(".cadre").getBoundingClientRect();   // image calée en bas à gauche (object-position: 0 100%)
  const h = Math.min(r.height, r.width / p.ar), y0 = r.top + r.height - h;
  const x0 = r.left + (ETROIT ? (r.width - h * p.ar) / 2 : 0);   // mobile : image centrée dans sa case
  return p.cs = { x: x0 + p.ax * p.ar * h, y: y0 + p.ay * h, rot: 0, h };
}
function versEcran(p, o, u, v) {
  const px = (u - p.ax) * p.ar * o.h, py = (v - p.ay) * o.h, c = Math.cos(o.rot), s = Math.sin(o.rot);
  return [o.x + px * c - py * s, o.y + px * s + py * c];
}
function versPlanche(p, o, X, Y) {
  const dx = X - o.x, dy = Y - o.y, c = Math.cos(o.rot), s = Math.sin(o.rot);
  return [(dx * c + dy * s) / (p.ar * o.h) + p.ax, (-dx * s + dy * c) / o.h + p.ay];
}
function poser(x, p, o, img, sc) {
  const k = o.h / img.height * sc, c = Math.cos(o.rot), s = Math.sin(o.rot), [X, Y] = versEcran(p, o, 0, 0);
  x.setTransform(k * c, k * s, -k * s, k * c, X * sc, Y * sc);
  x.drawImage(img, 0, 0);
}

// ---------- Rendu ----------
function demander() { if (!raf) raf = requestAnimationFrame(rendre); }

function rendre(now) {
  raf = 0;
  if (!W) return;
  let P = progres();
  if (RM && T === null) P = P > .5 ? 1 : 0;
  if (SACCADE && T === null) {
    lisse = lisse === null || Math.abs(P - lisse) < .001 ? P : lisse + (P - lisse) * .14;
    if (lisse !== P) demander();
    P = lisse;
  }
  const N = noeud(), n = bouquet.length;
  // chronologie : le papier est bleu dès le départ ; les empreintes s'ouvrent en éventail, puis le tirage définitif prend leur place
  const t = !pret ? 0 : EX !== null ? (tous ? EX * DUREE : 0) : (T !== null || RM) ? 1e9 : (now - t0) / 1000;
  const leve = clamp((t - finPose) / .8);
  if (pret && t < DUREE && (tous || !RELAIS)) demander();
  document.body.classList.toggle("expose", P < .45);
  const fini = leve >= 1, bleu = RELAIS ? (tous ? clamp((t - depuis) / MONTEE) : 0) : 1;
  if (RELAIS && bleu > .62) document.documentElement.classList.remove("attend");
  if (RELAIS && bleu >= 1 && fini) arriver();

  OY = remontee();
  if (ETROIT) {                                             // curseur de la barre de défilement
    const barre = document.querySelector(".defile"), c = barre.firstElementChild, fin = LEVE + innerHeight * 1.5;
    c.style.transform = `translateY(${clamp(scrollY / fin) * (barre.clientHeight - c.offsetHeight)}px)`;
    barre.classList.toggle("cache", T === null ? scrollY >= fin - 2 : P >= 1);
  }
  cv.style.transform = OY ? `translateY(${-OY}px)` : "";
  const a = clamp(P / .25);
  accY = -a * innerHeight * .3;                             // le texte reste fixe ; seul le papier remonte (mobile)
  for (const el of document.querySelectorAll(".accueil")) { el.style.opacity = 1 - a; el.style.transform = `translateY(${accY}px)`; el.style.visibility = a >= 1 ? "hidden" : ""; }
  const idx = clamp((P - .7) / .15), fond = clamp((P - .18) / .42);
  document.documentElement.style.setProperty("--idx", idx.toFixed(3));
  document.body.classList.toggle("nuit", fond < .5);  // navigation blanche sur le papier bleu
  const range = P >= .7;                                    // toutes les planches sont arrivées (q = 1 à P = .7) ; les légendes paraissent ensuite, sans chevaucher un vol
  if (range && !document.body.classList.contains("range")) poserReperes();
  document.body.classList.toggle("range", range);
  activerIndex(range);

  // 1. le papier (demi-résolution sur grand écran), puis les empreintes ; une fois exposé, gardé tel quel
  if (fond < 1 && !cyOk && pret && tous) {
    cyx.setTransform(1, 0, 0, 1, 0, 0); cyx.drawImage(base, 0, 0); cyx.imageSmoothingEnabled = false;
    bouquet.forEach(p => { if (!p.photo) return; const o = poseBouquet(p, N); poser(cyx, p, o, p.decoupe, K); poser(cyx, p, o, p.photo, K); });
    cyx.setTransform(1, 0, 0, 1, 0, 0);
    lien(N);
    cyOk = true;
  }

  // 2. composition : papier blanc, le cyanotype par-dessus, qui s'efface au scroll (le reste du site est blanc)
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  if (bleu < 1) {                                           // le bleu monte du sol, sur un bord fondu de presque un écran
    ctx.clearRect(0, 0, W, H);
    if (bleu > 0) {
      const L = H * .8, y = H - ease(bleu) * (H + L), g = ctx.createLinearGradient(0, y, 0, y + L);
      for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, `rgba(0,0,0,${doux(i / 8)})`);
      ctx.imageSmoothingEnabled = false; ctx.drawImage(base, 0, 0, W, H);
      ctx.globalCompositeOperation = "destination-in"; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = "source-over";
    }
  } else { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H); }
  if (fond < 1 && bleu >= 1) {
    ctx.globalAlpha = 1 - fond; ctx.imageSmoothingEnabled = false; ctx.drawImage(fini && cyOk ? cy : base, 0, 0, W, H);
    // mobile : en remontant, le haut du bouquet s'efface progressivement sous le texte fixe
    // (on repeint par-dessus le papier nu, grain et points compris, de plus en plus transparent vers le bas)
    if (ETROIT && OY > 0 && fini) {
      const hb = document.querySelector(".accueil:not(.calque) .haut").getBoundingClientRect().bottom - 20, F = Math.min(OY, 110), B = 3;
      const peindre = (y, h, al) => { ctx.globalAlpha = al * (1 - fond); ctx.drawImage(base, 0, (OY + y) * K, w2, h * K, 0, OY + y, W, h); };
      if (hb > 0) peindre(0, hb, 1);
      for (let y = 0; y < F; y += B) peindre(hb + y, B, 1 - (y + B / 2) / F);
      ctx.globalAlpha = 1;
    }
  }
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";

  // 3. les planches riso : elles se posent, on les soulève, puis au scroll chacune part vers sa case de l'index
  const vis = [];
  if (pret) bouquet.forEach((p, i) => {
    if (p.ta === undefined) return;                         // pas encore chargée
    const ob = poseBouquet(p, N);
    vis.push({ p, o: ob });
    if (range && p.imgOk) return;                           // l'index en DOM a pris le relais
    const D = .05, k = n - 1 - i;                           // le dessus du bouquet part d'abord
    const q = ease(clamp((P - .1 - D * k) / (.6 - D * (n - 1))));
    let o = ob, al = 0;
    if (q > 0) {
      const c = poseCase(p);
      o = { x: ob.x + (c.x - ob.x) * q, y: ob.y + (c.y + OY - ob.y) * q, rot: ob.rot * (1 - q), h: ob.h + (c.h - ob.h) * q };
      al = clamp(q * 5);
    } else {
      const l = clamp((t - p.ta) / 1.3);
      if (p.depart && leve < 1) {
        // le vol depuis la boîte : couleurs d'abord, puis l'empreinte
        const d = p.depart, v = clamp((t - p.ta) / VOL), a = ease(v), c = doux(clamp((v - .4) / .45)), va = d.plein ? 1 : doux(clamp(v * 5));
        o = { x: d.x + (ob.x - d.x) * a, y: d.y + (ob.y - d.y) * a - Math.sin(Math.PI * a) * H * .05, rot: ob.rot * doux(clamp(v * 1.15)) + Math.sin(v * Math.PI * 2) * .07 * (1 - v), h: d.h + (ob.h - d.h) * a };
        ctx.imageSmoothingEnabled = true;
        if (c < 1) { ctx.globalAlpha = va * (1 - c * c); poser(ctx, p, o, p.bmp, 1); }
        if (c > 0 && p.photo) { ctx.globalAlpha = c; poser(ctx, p, o, p.decoupe, 1); poser(ctx, p, o, p.photo, 1); }
      } else if (l > 0 && leve < 1) {
        // les empreintes blanches s'ouvrent en éventail depuis le lien
        const s = Math.pow(1 - l, 4);
        o = { x: ob.x, y: ob.y + s * H * .08, rot: ob.rot - p.slot[0] * N.r * Math.PI / 180 * .85 * s, h: ob.h * (1 - .2 * s) };
        if (p.photo) { ctx.imageSmoothingEnabled = false; ctx.globalAlpha = doux(clamp(l * 2.6)) * (1 - fond); poser(ctx, p, o, p.decoupe, 1); poser(ctx, p, o, p.photo, 1); ctx.imageSmoothingEnabled = true; }
      }
    }
    if (al <= 0) return;
    ctx.globalAlpha = al; poser(ctx, p, o, p.bmp, 1);
  });
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;

  if (leve > 0 && !fini && cyOk) { ctx.globalAlpha = doux(leve) * (1 - fond); ctx.imageSmoothingEnabled = false; ctx.drawImage(cy, 0, 0, W, H); ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = true; }

  // 4. loupe (sur le cyanotype exposé seulement)
  derniers = vis;
  const loupeOk = pret && P < .25 && (fini || !loupe.libre);
  dessinerLoupe(loupeOk ? vis : null);
  bouquet.forEach(p => { if (p.bouton && p.ta === undefined) p.bouton.hidden = true; });
  vis.forEach(({ p, o }) => {
    if (!p.bouton) return;
    let [x, y] = versEcran(p, o, ...(p.cible || p.centre)), cache = !loupeOk;
    const d = Math.hypot(x - loupe.x, y - loupe.y);
    if (loupe.on && d < R + 16) { x = loupe.x + (x - loupe.x) * GROS; y = loupe.y + (y - loupe.y) * GROS; if (d * GROS > R - 20) cache = true; }   // sous la loupe : le repère suit le grossissement
    p.bouton.style.transform = `translate(${x}px,${y - OY}px)`;
    if (document.activeElement !== p.bouton || !loupeOk) p.bouton.hidden = cache;
  });
}

// Lien du bouquet : trois tours au nœud, trait blanc cerné de cobalt
function lien(N) {
  const cx = N.x * K, cyy = (N.y - H * .015) * K, x0 = Math.max(0, Math.floor(cx - 50 * K * 2)), y0 = Math.max(0, Math.floor(cyy - 45 * K * 2));
  const ww = Math.min(Math.ceil(100 * K * 2), w2 - x0), hh = Math.min(Math.ceil(100 * K * 2), h2 - y0);
  if (ww <= 0 || hh <= 0) return;
  const im = cyx.getImageData(x0, y0, ww, hh), b = new Uint32Array(im.data.buffer), pts = [];
  const a = (7 * N.s + 3) * K * 2, z = K * 2;
  for (let t = 0; t < Math.PI * 4; t += .02) pts.push([cx + a * Math.cos(t), cyy - t * 1.6 * z + 4 * z * Math.sin(t)]);
  for (let t = 0; t < 1; t += .01) { pts.push([cx + a + t * 16 * z, cyy + t * t * 22 * z]); pts.push([cx + a + t * 8 * z, cyy - 14 * z + t * 34 * z + Math.sin(t * 6) * 2 * z]); }
  const set = (x, y, c) => { const X = Math.round(x) - x0, Y = Math.round(y) - y0; if (X >= 0 && Y >= 0 && X < ww && Y < hh) b[Y * ww + X] = c; };
  const ep = Math.round(z);
  for (const [x, y] of pts) for (let dy = -ep; dy <= ep; dy++) for (let dx = -ep; dx <= ep; dx++) set(x + dx, y + dy, FOND);
  for (const [x, y] of pts) { set(x, y, POINT); if (z > 1) set(x + 1, y, POINT); }
  cyx.putImageData(im, x0, y0);
}

function trouver(vis, X, Y) {
  for (let k = vis.length - 1; k >= 0; k--) {
    const { p, o } = vis[k];
    const [u, v] = versPlanche(p, o, X, Y);
    if (u < 0 || v < 0 || u >= 1 || v >= 1) continue;
    if (p.alpha[(v * p.ah | 0) * p.aw + (u * p.aw | 0)] > 128) return vis[k];
  }
  return null;
}

let etiquetteCle = "", touche = null, derniers = [], accY = 0;
const verre = document.createElement("canvas"), vx = verre.getContext("2d"), GROS = 1.6;
const masque = (x, y, r) => { loupe.on = !!r; };
function dessinerLoupe(vis) {
  const et = document.getElementById("etiquette");
  masque();
  touche = null;
  if (!vis) { et.hidden = true; return; }
  let tx, ty;
  const clav = loupe.clavier && vis.find(v => v.p === loupe.clavier);
  if (clav) [tx, ty] = versEcran(clav.p, clav.o, ...(clav.p.cible || clav.p.centre));
  else if (loupe.souris) [tx, ty] = [loupe.cx, loupe.cy];
  else if (!loupe.libre) { const [a, b] = Q.get("loupe").split(",").map(Number); [tx, ty] = [a / 100 * W, b / 100 * H]; }
  else {
    const m = vis.find(v => v.p.slug === "muguet") || vis.find(v => v.p.ancres) || vis[0];
    if (!m || ETROIT || matchMedia("(pointer: coarse)").matches) { et.hidden = true; return; }      // au doigt : la loupe n'apparaît qu'au premier toucher
    const an = m.p.ancres?.[0];
    [tx, ty] = an ? versEcran(m.p, m.o, an[0] / 100, an[1] / 100) : versEcran(m.p, m.o, ...m.p.centre);
  }
  const k = RM || !loupe.souris || clav || document.body.classList.contains("tactile-mode") ? 1 : .2;   // au doigt : sans retard
  if (!loupe.init) { loupe.x = tx; loupe.y = ty; loupe.init = true; }
  loupe.x += (tx - loupe.x) * k; loupe.y += (ty - loupe.y) * k;
  if (Math.hypot(tx - loupe.x, ty - loupe.y) > .5) demander();
  const lx = loupe.x, ly = loupe.y;
  // sur une plante, la loupe s'ouvre ; ailleurs elle se referme en petit cercle vide, sans rien cacher
  const dessus = clav || [[0, 0], [.55, 0], [-.55, 0], [0, .55], [0, -.55], [.4, .4], [-.4, .4], [.4, -.4], [-.4, -.4]].some(([a, b]) => trouver(vis, lx + a * R, ly + b * R)) ? 1 : 0;
  loupe.n = loupe.n === undefined || RM ? dessus : loupe.n + (dessus - loupe.n) * .17;
  if (Math.abs(dessus - loupe.n) > .004) demander(); else loupe.n = dessus;
  const r = R * (.15 + .85 * loupe.n);
  masque(lx, ly, loupe.n > .35 ? r : 0);

  // contenu : les couleurs de la riso, chaque plante sur sa silhouette blanche, à même le papier bleu ; grossies ×1,6
  const V = Math.round(2 * R * GROS), q = V / (2 * r);
  if (verre.width !== V) verre.width = verre.height = V;
  vx.setTransform(1, 0, 0, 1, 0, 0); vx.globalAlpha = 1; vx.fillStyle = "#134FC2"; vx.fillRect(0, 0, V, V);
  vx.imageSmoothingEnabled = false; vx.drawImage(base, (lx - r) * K, (ly - r) * K, 2 * r * K, 2 * r * K, 0, 0, V, V);
  vx.imageSmoothingEnabled = true; vx.imageSmoothingQuality = "high";
  const m0 = new DOMMatrix().scale(q).translate(r - lx, r - ly);
  for (const { p, o } of vis) {
    const c = Math.cos(o.rot), s = Math.sin(o.rot), [X, Y] = versEcran(p, o, 0, 0);
    const calque = (img, dx) => { const kk = o.h / img.height, m = m0.multiply(new DOMMatrix([kk * c, kk * s, -kk * s, kk * c, X, Y])); vx.setTransform(m.a, m.b, m.c, m.d, m.e + dx, m.f); vx.drawImage(img, 0, 0); };
    vx.globalAlpha = 1; calque(p.blanche, 0); calque(p.hd || p.bmp, 0);
    vx.globalAlpha = .15; calque(p.hd || p.bmp, 3);                                          // défaut de calage
  }
  // mobile, papier remonté : sous le texte fixe, la loupe reste bleue, avec le même fondu que le bouquet
  if (ETROIT && OY > 0) {
    const hb = document.querySelector(".accueil:not(.calque) .haut").getBoundingClientRect().bottom - 20, F = Math.min(OY, 110);
    vx.setTransform(m0); vx.globalAlpha = 1;
    const g = vx.createLinearGradient(0, OY + hb, 0, OY + hb + F);
    g.addColorStop(0, "#134FC2"); g.addColorStop(1, "rgba(19,79,194,0)");
    vx.fillStyle = "#134FC2"; vx.fillRect(lx - r, ly - r, 2 * r, Math.max(0, OY + hb - (ly - r)));
    vx.fillStyle = g; vx.fillRect(lx - r, OY + hb, 2 * r, F);
  }
  ctx.save(); ctx.globalAlpha = clamp(loupe.n * 1.6); rond(ctx, verre, lx, ly, r, GROS); ctx.restore();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  ctx.lineWidth = 2; ctx.strokeStyle = "#134FC2"; ctx.beginPath(); ctx.arc(lx, ly, r - 1, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1; ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(lx, ly, r + .5, 0, Math.PI * 2); ctx.stroke();

  // plante sous le centre, puis la note dont l'ancre est la plus proche
  // au doigt, on vise moins juste : la plante la plus proche sous la loupe répond aussi
  const hit = clav || trouver(vis, lx, ly) || (document.body.classList.contains("tactile-mode") ? [.25, .45, .65].flatMap(q => [[0, -q], [q, 0], [-q, 0], [0, q]]).map(([a, b]) => trouver(vis, lx + a * R, ly + b * R)).find(Boolean) : null);
  touche = hit;
  if (!hit) { et.hidden = true; etiquetteCle = ""; return; }
  const p = hit.p;
  let note = null, j = -1;
  if (!clav && p.ancres) {
    let best = R * 1.2;
    p.ancres.slice(0, p.notes.length).forEach(([u, v], i) => {
      const [x, y] = versEcran(p, hit.o, u / 100, v / 100), d = Math.hypot(x - lx, y - ly);
      if (d < best) { best = d; j = i; }
    });
    if (j >= 0) note = p.notes[j];
  }
  const cle = p.slug + ":" + j;
  if (cle !== etiquetteCle) {
    etiquetteCle = cle;
    const u = ["empoisonner", "soigner", "celebrer", "fabriquer"].includes(note?.usage) ? note.usage : null;
    et.innerHTML = `<p class="num">N° ${p.num} · ${p.nom}</p>`
      + (note ? `<h3>${note.titre}</h3><p>${note.texte}</p>` : `<h3>${p.chapeau}</h3>`)
      + (u ? `<p class="pastille" style="--u:var(--${u})">${u === "celebrer" ? "célébrer" : u}</p>` : "");
  }
  et.classList.toggle("clavier", !!clav);
  if (clav || document.body.classList.contains("tactile-mode")) et.setAttribute("aria-live", "polite"); else et.removeAttribute("aria-live");
  et.hidden = false;
  const w = et.offsetWidth, h = et.offsetHeight, nav = document.querySelector("nav.site").getBoundingClientRect().bottom, sy = ly - OY;
  if (!ETROIT) {
    // à droite de la loupe, sinon à gauche (bord de l'écran, ou message « Rien dans ce bouquet » dessous)
    const m = document.querySelector(".accueil:not(.calque) .message").getBoundingClientRect();
    const y0 = clamp(sy - R * .6, 60, innerHeight - h - 12), gene = x => x < m.right + 12 && x + w > m.left - 12 && y0 < m.bottom + 12 && y0 + h > m.top - 12;
    let x = lx + R + 18; if (x + w > W - 12 || (innerHeight >= 500 && gene(x))) x = lx - R - 18 - w;
    const y = clamp(sy - R * .6, 60, innerHeight - h - 12);
    et.style.transform = `translate(${Math.max(12, x)}px,${y}px)`;
  } else {                                                  // mobile : sous la loupe, sinon au-dessus, toujours dans l'écran
    const x = clamp(lx - w / 2, 12, W - w - 12);
    let y = sy + R + 10; if (y + h > innerHeight - 76) y = sy - R - 10 - h;
    et.style.transform = `translate(${x}px,${clamp(y, nav + 8, innerHeight - h - 12)}px)`;
  }
}

// ---------- Pointeur ----------
function ecouterPointeur() {
  addEventListener("pointermove", e => {
    if (e.pointerType === "touch") return;
    loupe.souris = true; loupe.cx = e.clientX; loupe.cy = e.clientY + OY;
    document.body.classList.toggle("loupe-souris", progres() < .25);
    demander();
  });
  document.documentElement.addEventListener("pointerleave", () => document.body.classList.remove("loupe-souris"));
  // Tactile : un doigt posé sur le bouquet (ou dans la loupe) la fait glisser, sans faire défiler la page ;
  // posé ailleurs, le doigt fait défiler normalement.
  let geste = null, tenue = 0;
  const poserLoupe = (x, y) => { document.body.classList.add("tactile-mode"); loupe.souris = true; loupe.cx = loupe.x = x; loupe.cy = loupe.y = y + OY; demander(); };
  addEventListener("touchstart", e => {
    loupe.drag = loupe.tenu = false; geste = null; clearTimeout(tenue);
    if (e.touches.length !== 1 || progres() >= .25 || e.target.closest("a,button,nav,footer,.etiquette,.salle.active,.autres,.defile")) return;
    const t = e.touches[0], x = t.clientX, y = t.clientY + OY;
    const dedans = !!loupe.init && document.body.classList.contains("tactile-mode") && Math.hypot(x - loupe.x, y - loupe.y) < R;
    if (!dedans && !trouver(derniers, x, y)) return;
    geste = { x: t.clientX, y: t.clientY, dedans };
    tenue = setTimeout(() => { if (geste) { loupe.drag = loupe.tenu = true; loupe.tap = null; poserLoupe(geste.x, geste.y); } }, 200);
  }, { passive: true });
  addEventListener("touchmove", e => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    if (geste && !loupe.drag) {
      const dx = Math.abs(t.clientX - geste.x), dy = Math.abs(t.clientY - geste.y); if (dx + dy < 3) return;
      clearTimeout(tenue); if (geste.dedans || dx > dy) loupe.drag = true; else geste = null;
    }
    if (!loupe.drag) return;
    e.preventDefault(); loupe.tap = null; poserLoupe(t.clientX, t.clientY);
  }, { passive: false });
  addEventListener("touchend", () => { loupe.drag = false; geste = null; clearTimeout(tenue); });
  // barre de défilement (mobile) : le doigt place le curseur, la page suit, du haut jusqu'à l'index rangé
  const barre = document.querySelector(".defile");
  const glisser = e => {
    e.preventDefault();
    const r = barre.getBoundingClientRect(), c = barre.firstElementChild.offsetHeight;
    const f = clamp((e.touches[0].clientY - r.top - c / 2) / (r.height - c));
    scrollTo(0, f * (LEVE + innerHeight * 1.5));
  };
  barre.addEventListener("touchstart", glisser, { passive: false });
  barre.addEventListener("touchmove", glisser, { passive: false });
  addEventListener("touchcancel", () => { loupe.drag = false; geste = null; clearTimeout(tenue); });
  addEventListener("pointerdown", e => {
    if (e.pointerType !== "touch" || e.target.closest("a,button,nav,footer,.etiquette,.salle.active,.autres")) return;
    loupe.tap = { avant: touche?.p, x: e.clientX, y: e.clientY + OY };
  });
  addEventListener("pointerup", e => { if (e.pointerType === "touch" && loupe.tap) poserLoupe(e.clientX, e.clientY); });   // un toucher sans glisser : la loupe s'ouvre là
  addEventListener("pointercancel", () => { loupe.tap = null; });
  addEventListener("click", e => {
    if (e.target.closest("a,button,nav,footer,.etiquette,.autres") || progres() >= .25) return;
    if (loupe.tenu) { loupe.tenu = false; return; }
    if (loupe.tap) {                       // tactile : un second toucher sur la même plante ouvre la fiche
      const t = loupe.tap; loupe.tap = null;
      if (t.avant && trouver(derniers, t.x, t.y)?.p === t.avant) ouvrir(FICHE(t.avant.slug));
      return;
    }
    if (touche && Math.hypot(e.clientX - loupe.x, e.clientY + OY - loupe.y) < R) ouvrir(FICHE(touche.p.slug));
  });
}

// ---------- Le passage : de la cueillette au pré, à travers l'herbe ----------
// L'index reste épinglé pendant que l'herbe monte ; le pré, épinglé lui aussi, prend sa place derrière le rideau plein,
// puis l'herbe redescend. E = défilement où les deux scènes s'échangent ; V = hauteur de l'écran.
function passage(scene) {
  const pr = document.querySelector(".prairie"), sec = document.querySelector(".autres"), bouton = document.getElementById("vers-pre");
  const cv = document.getElementById("rideau"), g2 = cv.getContext("2d"), PX = 3, BLEU = 0xFFC24F13, ROSE = 0xFFB969F8;
  if (RM) { bouton.addEventListener("click", () => sec.scrollIntoView()); return; }
  let w = 0, h = 0, max = 0, brins = [], im = null, b = null, pos = null, avant = 0, raf = 0, trajet = 0;
  function mesurer() {
    w = cv.width = Math.ceil(innerWidth / PX); h = cv.height = Math.ceil(innerHeight / PX); max = Math.round(h * .42);
    im = g2.createImageData(w, h); b = new Uint32Array(im.data.buffer);
    const longs = Math.round(w / 2.1);                                                      // les suivants : touffes courtes et serrées, qui cassent le bord
    brins = Array.from({ length: longs + Math.round(w / 1.6) }, (_, i) => { const r = k => { const s = Math.sin(i * 91.7 + k * 269.5) * 43758.5453; return s - Math.floor(s); };
      if (i >= longs) return { x: r(1) * (w + 8) - 4, l: max * (.04 + .24 * r(2)), e: 3 + r(3) * 5, p: r(4) * 6, c: (r(5) - .5) * 9, t: false, f: false };
      return { x: r(1) * (w + 20) - 10, l: max * (.18 + .82 * r(2) ** 1.6), e: 2 + r(3) * 4, p: r(4) * 6, c: (r(5) - .5) * 26, t: r(6) < .35, f: r(7) < .07 }; });
  }
  // haut : ligne (en cellules) où commence l'herbe pleine ; taille : longueur des brins, de 0 à 1
  function dessiner(haut, taille, t) {
    b.fill(0);
    const plein = Math.max(0, Math.ceil(haut)); if (plein < h) b.fill(BLEU, plein * w);
    for (const q of brins) {
      const l = q.l * taille, vent = Math.sin(t * 1.4 + q.p + q.x * .02) * l * .06, y1 = Math.min(h, plein);
      for (let y = Math.max(0, Math.ceil(haut - l)); y < y1; y++) {
        const f = (haut - y) / l, x = Math.round(q.x + (q.c * taille + vent) * f * f), e = Math.max(1, Math.round(q.e * (1 - f)));
        for (let k = 0; k < e; k++) { const X = x + k; if (X >= 0 && X < w && (!q.t || (X + y) & 1)) b[y * w + X] = BLEU; }
      }
      if (q.f && l > 6) { const X = Math.round(q.x + q.c * taille + vent), Y = Math.round(haut - l); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (Math.abs(i) + Math.abs(j) < 3 && X + i >= 0 && X + i < w && Y + j >= 0 && Y + j < h) b[(Y + j) * w + X + i] = ROSE; }
    }
    g2.putImageData(im, 0, 0);
  }
  function image(now) {
    raf = 0;
    const t = now / 1000, dt = Math.min(.05, t - (avant || t)); avant = t;
    const E = pr.offsetTop, V = innerHeight, y = scrollY;
    pos = pos === null || Math.abs(y - pos) < .5 || Math.abs(y - pos) > 2.5 * V ? y : pos + (y - pos) * (1 - Math.exp(-dt * 9));   // la molette saute, l'herbe glisse
    const pointe = clamp((pos - E + 1.6 * V) / (.15 * V)), f = clamp((pos - E + V) / (.97 * V)), g = clamp((pos - E - .03 * V) / (.8 * V));
    const visible = pointe > 0 && g < 1;
    const haut = g > 0 ? g * (h + 10) : h + max - Math.max(pointe * max * (innerWidth < 700 ? .1 : .22), f * (h + max));
    cv.style.visibility = visible ? "visible" : "hidden";
    if (visible) dessiner(haut, 1 - g * g, t);
    sec.classList.toggle("cachee", pos < E - 1);
    if (g > .22) scene.ouvrir(true); else if (g < .02) scene.ouvrir(false);
    document.body.classList.toggle("herbe", visible && haut * PX < 40);
    if (visible || pos !== y) raf = requestAnimationFrame(image); else avant = 0;
  }
  const veiller = () => { if (!raf) raf = requestAnimationFrame(image); };
  // le bouton de l'index fait le trajet tout seul ; la molette, le doigt ou une touche reprennent la main
  const stop = () => { cancelAnimationFrame(trajet); trajet = 0; };
  bouton.addEventListener("click", e => {
    const de = scrollY, a = pr.offsetTop + innerHeight * 1.02, t0 = performance.now(), clavier = e.detail === 0; stop();
    const pas = now => {
      const q = clamp((now - t0) / 3000); scrollTo({ top: de + (a - de) * (q - Math.sin(q * Math.PI * 2) / (Math.PI * 2) * .55), behavior: "instant" });
      if (q < 1) trajet = requestAnimationFrame(pas); else { trajet = 0; if (clavier) sec.querySelector("ol a")?.focus({ preventScroll: true }); }
    };
    trajet = requestAnimationFrame(pas);
  });
  for (const n of ["wheel", "touchstart", "keydown"]) addEventListener(n, stop, { passive: true });
  sec.addEventListener("focusin", e => { const a = pr.offsetTop + innerHeight; if (e.target.matches(":focus-visible") && scrollY < a - innerHeight * .1) scrollTo({ top: a, behavior: "instant" }); });
  addEventListener("scroll", veiller, { passive: true });
  addEventListener("resize", () => { mesurer(); pos = null; veiller(); });
  mesurer(); veiller();
}

demarrer().catch(err => console.error(err));
