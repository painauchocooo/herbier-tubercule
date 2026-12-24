// Les outils qui remplacent le curseur : la petite loupe (ouvrir une fiche) et le sécateur (cueillir).
// Purement visuels : l'action a toujours un bouton ou un lien accessible.
"use strict";

// Une goutte de verre : grossissement z au centre, qui redescend à 1 au bord. L'image se raccorde exactement à ce qui l'entoure.
// src : toile carrée qui contient le disque de rayon r tel qu'il est à l'écran (sans grossissement).
const grossi = (a, z) => { const u = Math.max(0, (a - .5) / .5); return z + (1 - z) * u * u * (3 - 2 * u); };   // a : distance au centre, de 0 à 1
function bulle(g, src, x, y, r, z) {
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "medium";
  for (let a = r; ; a -= 1.6) {
    const fin = a <= r * .5, m = grossi(Math.max(a, 0) / r, z);
    g.save(); g.beginPath(); g.arc(x, y, a, 0, Math.PI * 2); g.clip(); g.drawImage(src, x - r * m, y - r * m, 2 * r * m, 2 * r * m); g.restore();
    if (fin) return;
  }
}
// où se retrouve, sous la goutte, un point situé à la distance d du centre
function bulleVers(d, r, z) { let a = 0, b = r; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (m / grossi(m / r, z) < d) a = m; else b = m; } return (a + b) / 2; }

// La petite loupe : elle grossit vraiment la plante survolée, prise dans les images données (dans l'ordre d'affichage),
// en suivant leur mouvement. creerLoupe() → { montrer(images, x, y), cacher() }.
function creerLoupe() {
  const R = 50, Z = 2, e = document.createElement("div"), grandes = new Map(), plan = document.createElement("canvas"), pg = plan.getContext("2d");
  e.className = "loupe-suit"; e.setAttribute("aria-hidden", "true");
  e.innerHTML = `<div class="corps"><svg viewBox="-60 -60 160 160"><path class="bord" d="M37,37 L72,72"/><path d="M37,37 L72,72"/></svg><canvas></canvas></div>`;
  document.body.append(e);
  const corps = e.firstChild, cv = e.querySelector("canvas"), g = cv.getContext("2d");
  let imgs = [], cx = 0, cy = 0, px = null, repos = 0, raf = 0;
  // la version 1200 px, chargée au premier survol ; en attendant, celle de la page
  const nette = img => {
    let n = grandes.get(img);
    if (!n) { n = new Image(); n.src = img.src.replace("-600.webp", ".webp"); grandes.set(img, n); }
    return n.complete && n.naturalWidth ? n : img;
  };
  function dessiner() {
    raf = 0;
    const N = Math.round(2 * R * (devicePixelRatio || 1)), d = N / (2 * R);
    if (cv.width !== N) cv.width = cv.height = N;
    const M = N * Z, pre = imgs[0]?.closest(".autres"), herbe = pre && pre.querySelector("#herbe");
    if (plan.width !== M) plan.width = plan.height = M;
    pg.setTransform(1, 0, 0, 1, 0, 0); pg.fillStyle = "#fff"; pg.fillRect(0, 0, M, M);                  // la page est blanche : la goutte aussi, sans raccord
    pg.imageSmoothingEnabled = true; pg.imageSmoothingQuality = "high";
    for (const img of imgs) {
      if (!img.complete || !img.naturalWidth) continue;
      const b = img.parentElement.getBoundingClientRect(), w = img.offsetWidth, h = img.offsetHeight;
      if (Math.abs(b.left + b.width / 2 - cx) > Math.max(w, b.width) + R) continue;
      const k = Math.min(w / img.naturalWidth, h / img.naturalHeight), dw = img.naturalWidth * k, dh = img.naturalHeight * k;   // calée en bas à gauche
      const [ox, oy] = (img.style.transformOrigin || "0 0").split(" ").map((v, i) => parseFloat(v) / 100 * (i ? h : w));
      const m = new DOMMatrix().scale(d * Z).translate(R, R).translate(b.left + img.offsetLeft + ox - cx, b.top + img.offsetTop + oy - cy)
        .multiply(new DOMMatrix(img.style.transform || "none")).translate(-ox, -oy);
      pg.setTransform(m); pg.drawImage(nette(img), 0, h - dh, dw, dh);
    }
    if (herbe) {                                                                                        // l'herbe et le sol passent devant, comme sur la page
      const b = herbe.getBoundingClientRect(); pg.setTransform(new DOMMatrix().scale(d * Z).translate(R - cx, R - cy));
      pg.imageSmoothingEnabled = false; pg.drawImage(herbe, b.left, b.top, b.width, b.height); pg.fillStyle = "#134FC2"; pg.fillRect(cx - R, b.bottom - 1, 2 * R, 2 * R);
    }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, N, N); bulle(g, plan, N / 2, N / 2, N / 2, Z);
    if (e.classList.contains("vue")) raf = requestAnimationFrame(dessiner);
  }
  return {
    montrer(l, x, y) {
      imgs = l; cx = x; cy = y;
      e.style.transform = `translate(${x}px, ${y}px)`;
      if (px !== null) corps.style.rotate = `${Math.max(-16, Math.min(16, (x - px) * .9))}deg`;
      px = x; clearTimeout(repos); repos = setTimeout(() => { corps.style.rotate = ""; }, 70);
      e.classList.add("vue"); if (!raf) raf = requestAnimationFrame(dessiner);
    },
    cacher() { e.classList.remove("vue"); px = null; },
  };
}

// Le sécateur de la balade : remplace le curseur sur une plante à cueillir. Ses lames s'entrouvrent (clic-clic) et se
// referment d'un coup à la coupe, avec quelques brindilles. La pointe de coupe est exactement sous la souris.
function creerSecateur() {
  const e = document.createElement("div");
  e.className = "secateur"; e.setAttribute("aria-hidden", "true");
  e.innerHTML = `<svg viewBox="-60 -60 120 120"><g class="outil">
    <g class="b"><path class="manche" d="M4,-3 C-3,7 -12,22 -13,45 C-13,52 -5,53 -4,47 C-3,32 2,17 8,4 Z"/><path class="lame" d="M7,3 C13,-6 13,-19 7,-29 C6,-20 3,-11 -4,-3 Z"/></g>
    <path class="ressort" d="M-4,15 L4,18 L-4,21 L4,24 L-4,27"/>
    <g class="a"><path class="manche" d="M-4,-3 C3,7 12,22 13,45 C13,52 5,53 4,47 C3,32 -2,17 -8,4 Z"/><path class="lame" d="M-7,3 C-13,-9 -11,-25 1,-36 C4,-24 6,-10 5,1 Z"/><path class="fil" d="M-6,-6 C-7,-15 -5,-23 0,-30"/></g>
    <circle class="axe" r="3.4"/></g></svg>`;
  document.body.append(e);
  const o = e.querySelector(".outil");
  let px = null, repos = 0, fin = 0;
  const poser = (x, y) => { e.style.transform = `translate(${x}px, ${y}px)`; };
  return {
    montrer(x, y) {
      if (fin) return;
      poser(x, y);
      if (px !== null) o.style.rotate = `${-38 + Math.max(-22, Math.min(22, (x - px) * 1.3))}deg`;
      px = x; clearTimeout(repos); repos = setTimeout(() => { o.style.rotate = ""; }, 70);
      e.classList.add("vue");
    },
    cacher() { if (!fin) e.classList.remove("vue"); px = null; },
    couper(x, y) {
      clearTimeout(fin); poser(x, y); e.classList.add("vue", "coupe");
      if (e.animate) for (let i = 0; i < 9; i++) {
        const b = document.createElement("i"), a = Math.random() * 6.28, d = 24 + Math.random() * 38; e.append(b);
        if (i % 3 === 0) b.style.background = "#F869B9";
        b.animate([{ transform: "translate(0, 0)" }, { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d - 18}px)`, offset: .45 }, { transform: `translate(${Math.cos(a) * d * 1.3}px, ${Math.sin(a) * d + 46}px)`, opacity: 0 }], { duration: 620, easing: "cubic-bezier(.2,.7,.5,1)" }).finished.then(() => b.remove(), () => b.remove());
      }
      fin = setTimeout(() => { fin = 0; e.classList.remove("vue", "coupe"); }, 380);
    },
  };
}
