// La planète des Territoires. Terres en trame de points et en herbe, mers blanches ombrées à la trame ; les seize plantes du Cabinet
// poussent là d'où elles viennent, les autres plantes sont des baies roses. On la fait tourner, on zoome, on choisit une plante.
import * as THREE from "three";
const { milieux, plantes } = CARTE;                              // données et ouvrir(d) : carte.html
const zone = document.querySelector(".zone"), cv = document.getElementById("planete"), noms = document.querySelector(".noms");
THREE.ColorManagement.enabled = false;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), doux = x => x * x * (3 - 2 * x), rad = Math.PI / 180;
const vers = (lat, lon, r = 1) => new THREE.Vector3(Math.cos(lat * rad) * Math.sin(lon * rad), Math.sin(lat * rad), Math.cos(lat * rad) * Math.cos(lon * rad)).multiplyScalar(r);
const brut = hex => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);

async function planter() {
  const moteur = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, powerPreference: "high-performance" });
  moteur.outputColorSpace = THREE.LinearSRGBColorSpace; moteur.setClearColor(0xffffff, 1);
  const topo = await (await fetch("land-110m.json")).json(), terre = topojson.feature(topo, topo.objects.land);
  // ---- où est la terre ? une carte dessinée une fois, qu'on interroge point par point
  const TW = 1440, TH = 720, tc = Object.assign(document.createElement("canvas"), { width: TW, height: TH }), tg = tc.getContext("2d", { willReadFrequently: true });
  tg.beginPath(); d3.geoPath(d3.geoEquirectangular().scale(TW / (2 * Math.PI)).translate([TW / 2, TH / 2]).precision(.1), tg)(terre); tg.fill();
  const sol = tg.getImageData(0, 0, TW, TH).data, estTerre = (lat, lon) => sol[(Math.min(TH - 1, (90 - lat) / 180 * TH | 0) * TW + ((lon + 540) % 360) / 360 * TW | 0) * 4 + 3] > 128;

  const scene = new THREE.Scene(), monde = new THREE.Group(), camera = new THREE.PerspectiveCamera(30, 1, .1, 40), D = 7; camera.position.z = D; scene.add(monde);
  const temps = { value: 0 }, vent = { value: new THREE.Vector2() }, pousse = { value: 0 }, LUM = new THREE.Vector3(-.5, .62, .6).normalize();

  // ---- la mer : blanche, ombrée du côté opposé à la lumière par la même trame que la balade, cernée d'un trait
  const mer = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.ShaderMaterial({
    uniforms: { uL: { value: LUM }, uC: { value: brut(0x134FC2) }, uP: { value: 2 } },
    vertexShader: "varying vec3 n; varying vec3 v; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p; }",
    fragmentShader: `uniform vec3 uL, uC; uniform float uP; varying vec3 n; varying vec3 v;
      float b2(vec2 a){ a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); } float b4(vec2 a){ return b2(.5 * a) * .25 + b2(a); } float b8(vec2 a){ return b4(.5 * a) * .25 + b2(a); }
      void main(){ vec3 N = normalize(n); float l = dot(N, uL), f = dot(N, normalize(v)); float o = smoothstep(.42, -.75, l) * .62; float t = step(b8(gl_FragCoord.xy / uP) + .02, o);
        t = max(t, 1. - smoothstep(.085, .1, f)); gl_FragColor = vec4(mix(vec3(1.), uC, t), 1.); }` }));
  monde.add(mer);

  // ---- la terre : des points répartis régulièrement sur la sphère, plus gros à l'ombre, et de l'herbe
  const NB = 15000, OR = Math.PI * (3 - Math.sqrt(5)), pts = [], brins = []; let g = 11; const h = () => (g = g * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < NB; i++) { const y = 1 - 2 * (i + .5) / NB, lat = Math.asin(y) / rad, lon = ((i * OR / rad) % 360) - 180; if (estTerre(lat, lon)) pts.push([lat, lon]); }
  for (let i = 0; i < 9000; i++) { const lat = Math.asin(1 - 2 * h()) / rad, lon = h() * 360 - 180; if (lat < 74 && lat > -58 && estTerre(lat, lon)) brins.push([lat, lon]); }
  const Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), S = new THREE.Vector3();
  const disques = new THREE.InstancedMesh(new THREE.CircleGeometry(.0112, 10), new THREE.ShaderMaterial({ uniforms: { uL: { value: LUM }, uC: { value: brut(0x134FC2) }, uK: pousse },
    vertexShader: "uniform vec3 uL; uniform float uK; void main(){ vec3 c = (instanceMatrix * vec4(0., 0., 0., 1.)).xyz; float l = dot(normalize(normalMatrix * normalize(c)), uL); float s = mix(1.16, .72, smoothstep(-.4, .9, l)) * uK; vec3 p = (instanceMatrix * vec4(position * s, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }",
    fragmentShader: "uniform vec3 uC; void main(){ gl_FragColor = vec4(uC, 1.); }" }), pts.length);
  pts.forEach(([a, o], i) => { const p = vers(a, o, 1.0025); disques.setMatrixAt(i, M.compose(p, Q.setFromUnitVectors(Z, p.clone().normalize()), S.set(1, 1, 1))); });
  const lame = new THREE.BufferGeometry(); lame.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-.0042, 0, 0, .0042, 0, 0, 0, 1, 0, 0, 0, -.0042, 0, 0, .0042, 0, 1, 0]), 3));
  const herbe = new THREE.InstancedMesh(lame, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uC: { value: brut(0x134FC2) }, uT: temps, uV: vent, uK: pousse },
    vertexShader: "uniform float uT, uK; uniform vec2 uV; void main(){ vec4 b = instanceMatrix * vec4(position.x, 0., position.z, 1.); vec4 p = instanceMatrix * vec4(position.x, position.y * uK, position.z, 1.); vec4 q = modelViewMatrix * p; q.xy += position.y * (vec2(sin(uT * 1.7 + b.x * 9. + b.y * 7.), cos(uT * 1.3 + b.z * 8.)) * .006 + uV * .05); gl_Position = projectionMatrix * q; }",
    fragmentShader: "uniform vec3 uC; void main(){ gl_FragColor = vec4(uC, 1.); }" }), brins.length);
  brins.forEach(([a, o], i) => { const p = vers(a, o); herbe.setMatrixAt(i, M.compose(p, Q.setFromUnitVectors(Y, p).multiply(Q2.setFromAxisAngle(Y, h() * 6.28)), S.set(1, .022 + h() * h() * .05, 1))); });
  for (const m of [disques, herbe]) { m.frustumCulled = false; monde.add(m); }

  // ---- les plantes : écartées juste assez pour ne pas se marcher dessus ; une racine les relie à leur vrai lieu
  const P = plantes.map((d, i) => ({ d, i, vrai: vers(d.lat, d.lon), n: vers(d.lat, d.lon), k: 0, vk: 0, but: 1, survol: 0, retard: .35 + i * .045, rayon: d.cabinet ? 6.4 : 3 }));
  for (let t = 0; t < 260; t++) {
    for (const p of P) p.n.lerp(p.vrai, .035).normalize();
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      const a = P[i], b = P[j], m = (a.rayon + b.rayon) * rad, e = a.n.angleTo(b.n); if (e >= m) continue;
      const v = b.n.clone().sub(a.n); if (v.lengthSq() < 1e-8) v.set(.01, .01 * (i % 3 - 1), .01); v.normalize().multiplyScalar((m - e) * .5); b.n.add(v).normalize(); a.n.sub(v).normalize();
    }
  }
  const lignes = [], racineMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uC: { value: brut(0x134FC2) } }, vertexShader: "void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "uniform vec3 uC; void main(){ gl_FragColor = vec4(uC, 1.); }" });
  for (const p of P) if (p.vrai.angleTo(p.n) > .02) {
    const c = new THREE.CatmullRomCurve3([0, .25, .5, .75, 1].map((t, i) => { const q = p.vrai.clone().lerp(p.n, t).normalize(), cote = new THREE.Vector3().crossVectors(p.vrai, p.n).normalize(); return q.addScaledVector(cote, i % 4 ? (i % 2 ? .006 : -.007) : 0).multiplyScalar(1.004); }));
    lignes.push(new THREE.Mesh(new THREE.TubeGeometry(c, 14, .0032, 4), racineMat));
  }
  monde.add(...lignes);

  const plan = new THREE.PlaneGeometry(1, 1, 1, 14); plan.translate(0, .5, 0);
  const tige = new THREE.CylinderGeometry(.0045, .006, 1, 5); tige.translate(0, .5, 0); const boule = new THREE.SphereGeometry(1, 18, 12);
  const uni = c => new THREE.ShaderMaterial({ uniforms: { uC: { value: brut(c) }, uL: { value: LUM }, uB: { value: brut(0x134FC2) } }, vertexShader: "varying vec3 n; void main(){ n = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: "uniform vec3 uC, uL, uB; varying vec3 n; void main(){ vec3 N = normalize(n); gl_FragColor = vec4(mix(uC, uB, step(N.z, .42)), 1.); }" });
  const rose = uni(0xF869B9), bleu = uni(0x134FC2);
  // au vrai lieu de chaque plante du Cabinet, la pastille acide de la légende
  const acide = uni(0xC8F03C); for (const p of P) if (p.d.cabinet) { const b = p.pied = new THREE.Mesh(boule, acide); b.position.copy(p.vrai).multiplyScalar(1.008); b.scale.setScalar(.0001); monde.add(b); }
  async function texture(p) {
    const im = new Image(); im.src = `../images/riso/web/${p.d.slug}-600.webp`; await im.decode();
    const ah = 128, aw = Math.round(ah * im.naturalWidth / im.naturalHeight), c = Object.assign(document.createElement("canvas"), { width: aw, height: ah }), x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(im, 0, 0, aw, ah); p.alpha = { d: x.getImageData(0, 0, aw, ah).data, aw, ah }; p.ar = aw / ah;
    const t = new THREE.Texture(await createImageBitmap(im, { imageOrientation: "flipY", premultiplyAlpha: "none" })); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
  }
  const pretes = P.map(async p => {
    if (p.d.cabinet) {
      const t = await texture(p);
      p.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uX: { value: t }, uT: temps, uV: vent, uA: { value: p.i * 1.7 } },
        // la plante plie avec le vent et avec l'élan de la planète, de plus en plus vers le haut
        vertexShader: "uniform float uT, uA; uniform vec2 uV; varying vec2 u; void main(){ u = uv; vec4 q = modelViewMatrix * vec4(position, 1.); float k = position.y * position.y; q.xy += k * (uV * .24 + vec2(sin(uT * 1.1 + uA), 0.) * .014); gl_Position = projectionMatrix * q; }",
        fragmentShader: "uniform sampler2D uX; varying vec2 u; void main(){ vec4 t = texture2D(uX, u); float a = smoothstep(.12, .55, t.a); if (a < .02) discard; gl_FragColor = vec4(mix(vec3(1.), t.rgb, clamp(t.a * 1.15, 0., 1.)), a); }" });
      p.obj = new THREE.Mesh(plan, p.mat); p.H = .62; scene.add(p.obj);
    } else {
      p.obj = new THREE.Group(); p.H = .13; const b = new THREE.Mesh(boule, rose); b.position.y = 1; b.scale.setScalar(.2); p.obj.add(new THREE.Mesh(tige, bleu), b); p.obj.children[0].scale.set(7, 1, 7); scene.add(p.obj);
    }
    p.obj.visible = false; p.pret = true;
  });

  // ---- les noms : de vrais boutons, pour le clavier et les lecteurs d'écran ; ils suivent la plante
  for (const p of P) {
    const b = p.b = document.createElement("button"); b.type = "button"; b.textContent = p.d.nom; b.className = p.d.cabinet ? "" : "autre"; b.setAttribute("aria-label", `${p.d.nom}, ${milieux[p.d.milieu]}`);
    b.onfocus = () => { if (b.matches(":focus-visible")) { clavier = p; tourner(p.n); } }; b.onblur = () => { if (clavier === p) clavier = null; }; b.onclick = () => ouvrir(p.d); noms.append(b);
  }

  // ---- orientation : lacet et tangage, avec de l'élan ; cible = plante choisie
  let lacet = -70 * rad, tangage = 16 * rad, vl = 0, vt = 0, but = { l: 14 * rad, t: 30 * rad }, zoom = .82, butZoom = 1, W = 0, H = 0, dec = 0, butDec = 0, decY = 0, butDecY = 0, prise = null, vu = null, choisi = null, clavier = null, dernierGeste = performance.now() + 2500, sx = 0, sy = 0;
  const court = a => Math.atan2(Math.sin(a), Math.cos(a));
  function tourner(n) { but = { l: Math.atan2(n.x, n.z), t: clamp(Math.asin(n.y) - 4 * rad, -.75, .95) }; vl = vt = 0; }
  function taille() { const r = zone.getBoundingClientRect(); W = r.width; H = r.height; moteur.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); moteur.setSize(W, H, false); mer.material.uniforms.uP.value = Math.max(1, Math.round(1.6 * moteur.getPixelRatio())); }
  new ResizeObserver(taille).observe(zone); taille();

  const inv = new THREE.Matrix4(), v = new THREE.Vector3(), base = new THREE.Vector3(), haut = new THREE.Vector3(), Zc = new THREE.Vector3(), droite = new THREE.Vector3(), R3 = new THREE.Matrix4();
  const ecran = q => { v.copy(q).project(camera); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
  // la plante sous le pointeur, de l'avant vers l'arrière
  function sous(x, y, tol = 15) {
    let m = null, mz = -9;
    for (const p of P) {
      if (!p.pret || p.k < .4 || !p.A) continue; const [ax, ay] = p.A, [bx, by] = p.B, L = Math.hypot(bx - ax, by - ay); if (L < 4) continue;
      if (p.d.cabinet) {
        const ux = (bx - ax) / L, uy = (by - ay) / L, e = ((x - ax) * ux + (y - ay) * uy) / L, f = ((x - ax) * -uy + (y - ay) * ux) / (L * p.ar) + .5; if (e < 0 || e > 1 || f < 0 || f > 1) continue;
        if (p.face < -.05) continue; const { d, aw, ah } = p.alpha; if (d[(Math.min(ah - 1, (1 - e) * ah | 0) * aw + Math.min(aw - 1, f * aw | 0)) * 4 + 3] < 40) continue;
      } else if (p.face < 0 || Math.hypot(x - bx, y - by) > tol) continue;
      const z = p.z + (p.d.cabinet ? 0 : .12); if (z > mz) { mz = z; m = p; }
    }
    return m;
  }

  let avant = performance.now(), debut = avant;
  function image(t) {
    requestAnimationFrame(image); const dt = Math.min(.05, (t - avant) / 1000); avant = t; if (!W || dt <= 0) return;
    const age = (t - debut) / 1000; temps.value = t / 1000; pousse.value = doux(clamp((age - .15) / 1.1));
    const l0 = lacet, t0 = tangage;
    if (prise) { /* la main tient la planète */ }
    else if (but) { const k = 1 - Math.exp(-dt * 3.2), a = court(but.l - lacet), b = but.t - tangage; lacet += a * k; tangage += b * k; if (Math.abs(a) + Math.abs(b) < .002 && !choisi && !clavier) but = null; }
    else { lacet += vl * dt; tangage += vt * dt; const f = Math.exp(-dt * 2.4); vl *= f; vt *= f; if (!choisi && !vu && !clavier && t - dernierGeste > 2200) vl += (-.11 - vl) * Math.min(1, dt * 1.2); }
    tangage = clamp(tangage, -1.05, 1.15);
    const wx = (lacet - l0) / dt, wy = (tangage - t0) / dt, k = 1 - Math.exp(-dt * 7); vent.value.x += (clamp(wx * .32, -1, 1) - vent.value.x) * k; vent.value.y += (clamp(wy * .32, -1, 1) - vent.value.y) * k;   // l'élan
    zoom += (butZoom - zoom) * (1 - Math.exp(-dt * 5)); dec += (butDec - dec) * (1 - Math.exp(-dt * 5)); decY += (butDecY - decY) * (1 - Math.exp(-dt * 5));

    const rayon = Math.min(H * .315, W * .31) * zoom; camera.fov = 2 * Math.atan(H / 2 / rayon / Math.sqrt(D * D - 1)) / rad; camera.aspect = W / H; camera.setViewOffset(W, H, dec, -H * .012 / Math.max(1, zoom * .8) + decY, W, H); camera.updateProjectionMatrix();
    monde.rotation.set(tangage, -lacet, 0, "XYZ"); monde.updateMatrixWorld();
    for (const p of P) {
      if (!p.pret) continue;
      const c = age > p.retard ? p.but : 0; p.vk += ((c - p.k) * 120 - p.vk * 13) * dt; p.k += p.vk * dt; p.survol += ((p === vu || p === choisi || p === clavier || p === window.planete?.tete ? 1 : 0) - p.survol) * (1 - Math.exp(-dt * 10));
      base.copy(p.n).applyMatrix4(monde.matrixWorld); p.face = base.z; p.z = base.z;
      Zc.copy(camera.position).sub(base).normalize(); haut.copy(base).addScaledVector(Zc, -base.dot(Zc));               // la verticale du lieu, vue de face
      const bout = haut.length(); if (p.d.cabinet) haut.y += .5 * (1 - bout) + .16; else haut.copy(base);
      haut.normalize(); const e = Math.max(.0001, p.k) * p.H * (1 + p.survol * (p.d.cabinet ? .22 : .5));
      p.obj.visible = p.k > .01 && base.z > -.92; if (p.pied) p.pied.scale.setScalar(Math.max(.0001, p.k) * .021);
      if (p.d.cabinet) { droite.crossVectors(haut, Zc).normalize(); v.crossVectors(droite, haut); p.obj.matrixAutoUpdate = false; R3.makeBasis(droite, haut, v); p.obj.matrix.copy(R3).scale(S.set(e * p.ar, e, 1)).setPosition(base.x * 1.002, base.y * 1.002, base.z * 1.002 + p.survol * .02); p.obj.matrixWorldNeedsUpdate = true; p.obj.renderOrder = 10 + base.z + p.survol * 3; }
      else { p.obj.position.copy(base); p.obj.quaternion.setFromUnitVectors(Y, haut); p.obj.scale.setScalar(e); }
      p.A = ecran(base); p.B = ecran(base.clone().addScaledVector(haut, e));
      const montre = p.survol > .25 && p.k > .5; p.b.classList.toggle("vu", montre);
      if (montre) { const w = p.lw || (p.lw = p.b.offsetWidth), x = clamp((p.d.cabinet ? p.A[0] : p.B[0]) - w / 2, 8, W - w - 8), y = p.d.cabinet ? clamp(p.A[1] + 8, 60, H - 34) : clamp(p.B[1] - 42, 60, H - 34); p.b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; }
    }
    moteur.render(scene, camera);
  }

  // ---- la main
  const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, viser = p => { if (vu !== p) { vu = p; cv.classList.toggle("vise", !!p); } };
  const doigts = new Map(); let ecart = 0;
  cv.addEventListener("pointerdown", e => { doigts.set(e.pointerId, pos(e)); try { cv.setPointerCapture(e.pointerId); } catch { /* pointeur déjà parti */ } const [x, y] = pos(e); prise = { x, y, x0: x, y0: y, t: performance.now(), bouge: false }; if (!choisi) but = null; vl = vt = 0; cv.classList.add("prise"); });
  cv.addEventListener("pointermove", e => {
    const [x, y] = pos(e);
    if (!doigts.has(e.pointerId)) { if (e.pointerType === "mouse") viser(sous(x, y)); return; }
    doigts.set(e.pointerId, [x, y]);
    if (doigts.size === 2) { const [a, b] = [...doigts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (ecart) butZoom = clamp(butZoom * d / ecart, .8, 2.6); ecart = d; return; }
    if (!prise) return; if (Math.hypot(x - prise.x0, y - prise.y0) > (e.pointerType === "mouse" ? 5 : 9)) prise.bouge = true; if (!prise.bouge) return;
    but = null; const n = performance.now(), dt = Math.max(8, n - prise.t) / 1000, k = 1 / (Math.min(H * .315, W * .31) * zoom), a = -(x - prise.x) * k, b = (y - prise.y) * k; lacet += a; tangage += b; vl += (clamp(a / dt, -7, 7) - vl) * .5; vt += (clamp(b / dt, -5, 5) - vt) * .5; prise.x = x; prise.y = y; prise.t = n; dernierGeste = n;
  });
  const lever = e => {
    doigts.delete(e.pointerId); ecart = 0; if (!prise || doigts.size) return; const p = prise; prise = null; cv.classList.remove("prise"); dernierGeste = performance.now(); if (performance.now() - p.t > 90) vl = vt = 0;
    if (p.bouge || e.type === "pointercancel") return; const doigt = e.pointerType !== "mouse", q = sous(p.x0, p.y0, doigt ? 26 : 15) || (doigt && [[11, 0], [-11, 0], [0, -11], [0, 11]].map(([a, b]) => sous(p.x0 + a, p.y0 + b)).find(Boolean)); if (q) ouvrir(q.d); else if (choisi) document.querySelector("aside .fermer").click();
  };
  cv.addEventListener("pointerup", lever); cv.addEventListener("pointercancel", lever); cv.addEventListener("pointerleave", () => viser(null));
  zone.addEventListener("wheel", e => { if (e.ctrlKey || innerWidth < 700) return; e.preventDefault(); butZoom = clamp(butZoom * Math.exp(-e.deltaY * (e.deltaMode === 1 ? .03 : .0011)), .8, 2.6); dernierGeste = performance.now(); }, { passive: false });
  addEventListener("keydown", e => { const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!s || e.altKey || e.ctrlKey || e.metaKey) return; e.preventDefault(); but = null; vl = s[0] * 1.5; vt = s[1] * 1.1; dernierGeste = performance.now(); });

  // ---- ce que la page demande
  window.planete = {
    viser(d) { choisi = P.find(p => p.d === d); tourner(choisi.n); butZoom = Math.max(butZoom, d.cabinet ? 1.45 : 1.6); butDec = innerWidth >= 700 ? 205 : 0; butDecY = 0;
      if (document.body.classList.contains("tel")) { butZoom = 1.15; butDec = 0; butDecY = H * .13; }   // écran du téléphone (m-carte.html)
      else if (innerHeight < 500) butDec = 150;                       // téléphone couché : fiche à droite
      else if (innerWidth < 700) { butZoom = 1.1; butDecY = H / 2 - (innerHeight * .42 - zone.getBoundingClientRect().top) / 2; } },   // debout : la planète remonte au-dessus de la fiche
    lacher() { choisi = null; butDec = butDecY = 0; butZoom = 1; dernierGeste = performance.now(); },
    filtrer(m) {                                                 // les plantes d'ailleurs rentrent sous terre ; la planète montre celles qui restent
      const l = P.filter(p => { const oui = !m || p.d.milieu === m; p.but = oui ? 1 : 0; p.b.tabIndex = oui ? 0 : -1; return oui; });
      if (m && !choisi) {                                        // le côté où il y en a le plus, celles du Cabinet comptant triple
        const vues = p => l.filter(q => q.n.dot(p.n) > .35), poids = p => vues(p).reduce((s, q) => s + (q.d.cabinet ? 3 : 1), 0), p = l.reduce((a, b) => poids(b) > poids(a) ? b : a);
        tourner(vues(p).reduce((s, q) => s.addScaledVector(q.n, q.d.cabinet ? 3 : 1), new THREE.Vector3()).normalize());
      } dernierGeste = performance.now() + 1500;
    },
    etat: () => ({ pret: P.filter(p => p.pret).length, lacet, tangage, zoom, P }),
  };
  document.body.classList.add("monde"); taille(); debut = performance.now(); requestAnimationFrame(image);
  await Promise.allSettled(pretes);
}
planter().catch(e => { console.warn("planète indisponible, carte à plat :", e.message); document.body.classList.remove("monde"); window.planete = null; dispatchEvent(new Event("resize")); });
