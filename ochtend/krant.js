// De krant: het slot van de film en het begin van de pagina.
//
// De film eindigt op een krant op een terrastafel, en die krant ís de pagina. Om dat naadloos te krijgen (de
// eigenaar, 4 december: "het ziet er best goed uit nu, maar het is niet naadloos") bestaat de krant in twee
// gedaanten die op elkaar liggen:
//
//  1. Van ver: een vlak in het dorp met een tekening van de pagina. Die tekening wordt van de echte pagina
//     afgenomen: elk woord, elke lijn en elk vlak op de plek en in de letter waar de browser ze zet. Zo liggen
//     heg, stoelen en het blad er gewoon voor.
//  2. Van dichtbij: de echte pagina, met een perspectief dat haar precies op dat vlak legt (dezelfde camera,
//     dezelfde vier hoeken). Terwijl de camera zakt, draait de pagina mee tot ze recht en beeldvullend is.
//
// De wissel van 1 naar 2 gebeurt terwijl de krant nog klein in beeld is en beide hetzelfde tonen. Aan het eind
// wisselt er niets meer: het perspectief is dan vanzelf weg, en de bezoeker scrolt verder in dezelfde pagina.
// Ook de kleur loopt mee: de pagina begint in het papier en de inkt van de plaat en wordt het papier van de site.
// Het blad dat landt, ligt als tekening op de pagina en blijft daar.
import * as THREE from 'three';

const WERELD_PAPIER = [233, 234, 184], WERELD_INKT = [10, 29, 38];
const EIND = { '--papier': [246, 242, 231], '--inkt': [20, 17, 15], '--krant-grijs': [217, 210, 194], '--zacht': [107, 101, 92] };
const licht = (k) => (0.299 * k[0] + 0.587 * k[1] + 0.114 * k[2]) / 255;
const L_PAPIER = licht(EIND['--papier']), L_INKT = licht(EIND['--inkt']);
// Een kleur van de pagina in de kleuren van de plaat: tussen inkt en papier, naar hoe licht hij is.
const wereld = (k) => { const t = Math.max(0, Math.min(1, (licht(k) - L_INKT) / (L_PAPIER - L_INKT))); return WERELD_INKT.map((v, i) => Math.round(v + (WERELD_PAPIER[i] - v) * t)); };
const BEGIN = Object.fromEntries(Object.entries(EIND).map(([naam, k]) => [naam, wereld(k)]));
const rgb = (k) => `rgb(${k[0]}, ${k[1]}, ${k[2]})`;
const lees = (tekst) => { const m = /rgba?\(([^)]+)\)/.exec(tekst || ''); if (!m) return null; const d = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return d.length > 3 && d[3] < 0.05 ? null : d.slice(0, 3); };

// De 3x3-afbeelding die vier punten van de pagina op vier punten van het scherm legt, als matrix3d voor CSS.
function perspectief(van, naar) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = van[i], [X, Y] = naar[i];
    A.push([x, y, 1, 0, 0, 0, -x * X, -y * X]); b.push(X);
    A.push([0, 0, 0, x, y, 1, -x * Y, -y * Y]); b.push(Y);
  }
  for (let k = 0; k < 8; k++) {                                   // vegen met de grootste spil
    let spil = k; for (let i = k + 1; i < 8; i++) if (Math.abs(A[i][k]) > Math.abs(A[spil][k])) spil = i;
    [A[k], A[spil]] = [A[spil], A[k]]; [b[k], b[spil]] = [b[spil], b[k]];
    if (Math.abs(A[k][k]) < 1e-12) return null;
    for (let i = k + 1; i < 8; i++) { const f = A[i][k] / A[k][k]; for (let j = k; j < 8; j++) A[i][j] -= f * A[k][j]; b[i] -= f * b[k]; }
  }
  const h = new Array(8);
  for (let i = 7; i >= 0; i--) { let s = b[i]; for (let j = i + 1; j < 8; j++) s -= A[i][j] * h[j]; h[i] = s / A[i][i]; }
  return `matrix3d(${h[0]}, ${h[3]}, 0, ${h[6]}, ${h[1]}, ${h[4]}, 0, ${h[7]}, 0, 0, 1, 0, ${h[2]}, ${h[5]}, 0, 1)`;
}

export function bouwKrant(o) {
  const pagina = document.getElementById('krant-pagina'), plek = document.getElementById('krant-plek');
  const bladDom = pagina ? pagina.querySelector('.krant-blad-dom') : null, vouw = pagina ? pagina.querySelector('.krant-vouw') : null;
  const groep = new THREE.Group();
  const rechts = new THREE.Vector3(-o.boven.z, 0, o.boven.x);
  const doek = document.createElement('canvas'); doek.width = 1400; doek.height = 1960;
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false, toneMapped: false, color: 0xffffff });
  const vlak = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  const rand = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x0a1d26, fog: false, toneMapped: false }));
  groep.add(vlak, rand);
  mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -2;
  // Een krant is geen los vel (de eigenaar, 4 december: "realistischer dan een rechthoekig vlak"): onder de voorpagina
  // liggen nog twee vellen, elk een paar graden gedraaid en verschoven zodat hun randen eronderuit komen, en het
  // geheel werpt een harde inktschaduw op de tafel. De voorpagina zelf blijft vlak: daar ligt de echte pagina op.
  const onder = [[0xd4d8a3, -0.0016, 0.045, 0.010, -0.007], [0xc6cd9b, -0.0032, -0.03, -0.008, -0.011], [0x0a1d26, -0.0048, 0.012, 0.016, -0.016]].map(([kleur, y, draai, dx, dy], i) => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: kleur, side: THREE.DoubleSide, fog: false, toneMapped: false, transparent: i === 2, opacity: i === 2 ? 0.42 : 1, depthWrite: i !== 2 }));
    const l = new THREE.Line(new THREE.BufferGeometry(), rand.material); l.visible = i !== 2;
    groep.add(m, l); return { m, l, y, draai, dx, dy };
  });
  // Het tafelblad (alleen als de krant bij de man met de espresso ligt): zijn getekende tafel is plat, dus ligt er
  // een echt blad op dezelfde plek en hoogte, zo groot dat het getekende blad erin verdwijnt. De poot is de zijne.
  if (o.tafel) {
    const [tx, ty, tz, straal, dik] = o.tafel;
    const blad3d = new THREE.Mesh(new THREE.CylinderGeometry(straal, straal, dik, 40), [new THREE.MeshBasicMaterial({ color: 0x86a892, fog: false, toneMapped: false }), new THREE.MeshBasicMaterial({ color: 0xdcdfae, fog: false, toneMapped: false }), new THREE.MeshBasicMaterial({ color: 0x4f8480, fog: false, toneMapped: false })]);
    blad3d.position.set(tx, ty - dik / 2, tz);
    const inkt = new THREE.Mesh(new THREE.CylinderGeometry(straal + 0.009, straal + 0.009, dik + 0.012, 40), new THREE.MeshBasicMaterial({ color: 0x0a1d26, side: THREE.BackSide, fog: false, toneMapped: false }));
    inkt.position.copy(blad3d.position);
    groep.add(blad3d, inkt);
  }
  // het blad: een klein herfstblad van negen centimeter
  // Het blad is in de lucht vijftien centimeter (anders is het op twee meter niet te volgen) en ligt als een blaadje
  // van zes centimeter op de pagina: het krimpt in de laatste meters van zijn vlucht, waar de afstand dat verbergt.
  const BLAD_LUCHT = 1.0, BLAD = 0.40, BLAD_HOEK = 0.62;                   // schaal in de lucht en liggend; ligging op de pagina, met de klok mee vanaf boven
  const vorm = new THREE.Shape();
  vorm.moveTo(0, -0.07); vorm.quadraticCurveTo(0.055, -0.02, 0, 0.08); vorm.quadraticCurveTo(-0.055, -0.02, 0, -0.07);
  const blad = new THREE.Mesh(new THREE.ShapeGeometry(vorm, 6), new THREE.MeshBasicMaterial({ color: 0xf3a83c, side: THREE.DoubleSide, fog: false, toneMapped: false }));
  blad.scale.setScalar(BLAD_LUCHT); groep.add(blad);
  const punt = new THREE.Vector3().copy(o.boven).multiplyScalar(Math.cos(BLAD_HOEK)).addScaledVector(rechts, Math.sin(BLAD_HOEK));
  const rust = Math.atan2(-punt.x, -punt.z);                               // de draaiing waarmee het liggende blad die kant op wijst
  const landing = new THREE.Vector3().copy(o.midden);

  // De maten van de pagina in het venster, en daaruit de maten van de krant op tafel.
  const M = { W: 1280, Hp: 1800, Hpx: 1792, hoeken: [] };
  const plekOpPagina = (x, y, uit) => uit.copy(M.linksboven).addScaledVector(rechts, x / M.W * o.maat.B).addScaledVector(o.boven, -y / M.W * o.maat.B);
  const vrij = (doe) => {      // de pagina even zonder perspectief en in haar eindkleuren, om te kunnen meten
    if (!pagina) return doe();
    const t = pagina.style.transform, c = pagina.style.clipPath, oud = Object.keys(EIND).map((n) => pagina.style.getPropertyValue(n));
    pagina.style.transform = 'none'; pagina.style.clipPath = 'none'; Object.keys(EIND).forEach((n) => pagina.style.removeProperty(n));
    try { return doe(); } finally { pagina.style.transform = t; pagina.style.clipPath = c; Object.keys(EIND).forEach((n, i) => { if (oud[i]) pagina.style.setProperty(n, oud[i]); }); }
  };
  const meet = () => vrij(() => {
    if (!pagina) return;
    const r = pagina.getBoundingClientRect(), venster = window.innerHeight;
    M.W = Math.max(1, r.width); M.Hp = r.height; M.links = r.left; M.boven = r.top;
    const verhouding = Math.min(M.Hp / M.W, Math.max(1.4, venster / M.W));       // staand scherm: een langere krant
    o.maat.B = Math.min(0.40, 0.62 / verhouding); o.maat.H = o.maat.B * verhouding; M.Hpx = verhouding * M.W;
    M.linksboven = new THREE.Vector3().copy(o.midden).addScaledVector(rechts, -o.maat.B / 2).addScaledVector(o.boven, o.maat.H / 2);
    const h = [[0, 0], [M.W, 0], [M.W, M.Hpx], [0, M.Hpx]].map(([x, y]) => plekOpPagina(x, y, new THREE.Vector3()));
    M.hoeken = h;
    const hoog = (v, extra) => [v.x, v.y + extra, v.z];
    vlak.geometry.dispose(); vlak.geometry = new THREE.BufferGeometry();
    vlak.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([h[3], h[2], h[1], h[3], h[1], h[0]].flatMap((v) => hoog(v, 0))), 3));
    vlak.geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]), 2));
    rand.geometry.dispose(); rand.geometry = new THREE.BufferGeometry().setFromPoints([...h, h[0]].map((v) => new THREE.Vector3(...hoog(v, 0.0006))));
    for (const vel of onder) {                                          // de vellen eronder en de schaduw
      const c = Math.cos(vel.draai), sn = Math.sin(vel.draai);
      const q = h.map((v) => { const a = v.clone().sub(o.midden), langs = a.dot(rechts), op = a.dot(o.boven); return new THREE.Vector3().copy(o.midden).addScaledVector(rechts, langs * c - op * sn + vel.dx).addScaledVector(o.boven, langs * sn + op * c + vel.dy).setY(o.midden.y + vel.y); });
      vel.m.geometry.dispose(); vel.m.geometry = new THREE.BufferGeometry();
      vel.m.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([q[3], q[2], q[1], q[3], q[1], q[0]].flatMap((v) => [v.x, v.y, v.z])), 3));
      vel.l.geometry.dispose(); vel.l.geometry = new THREE.BufferGeometry().setFromPoints([...q, q[0]].map((v) => v.clone().setY(v.y + 0.0004)));
    }
    if (vouw) vouw.style.top = (M.Hpx / 2).toFixed(1) + 'px';
    // het blad: de tekening op de pagina heeft de maat en de plek van het blad in het dorp
    if (bladDom) {
      const px = M.W / o.maat.B;
      bladDom.style.width = (0.06 * BLAD * px).toFixed(1) + 'px'; bladDom.style.height = (0.164 * BLAD * px).toFixed(1) + 'px';
      bladDom.style.transform = `translate(50%, -50%) rotate(${BLAD_HOEK}rad)`;
      const b = bladDom.getBoundingClientRect();
      plekOpPagina((b.left + b.right) / 2 - M.links, (b.top + b.bottom) / 2 - M.boven, landing); landing.y += 0.003;
    }
  });

  // De tekening van de pagina voor op het vlak: wat de browser zet, woord voor woord overgenomen.
  const teken = () => vrij(() => {
    if (!pagina) return;
    const s = doek.width / M.W; doek.height = Math.max(8, Math.round(M.Hpx * s));
    const g = doek.getContext('2d'); g.fillStyle = rgb(WERELD_PAPIER); g.fillRect(0, 0, doek.width, doek.height);
    const wandel = (el) => {
      if (el === bladDom || el === vouw) return;
      const st = getComputedStyle(el); if (st.display === 'none') return;
      const r = el.getBoundingClientRect(), x = (r.left - M.links) * s, y = (r.top - M.boven) * s, b = r.width * s, h = r.height * s;
      if (y > doek.height) return;
      const vulling = lees(st.backgroundColor);
      if (el.dataset.masker !== undefined) {                              // het woordmerk: een vorm in de kleur van de inkt
        const im = el._beeld; if (im && im.complete && im.naturalWidth) {
          const t = document.createElement('canvas'); t.width = Math.max(1, Math.round(b)); t.height = Math.max(1, Math.round(h));
          const tg = t.getContext('2d'), sch = Math.min(t.width / im.naturalWidth, t.height / im.naturalHeight);
          tg.drawImage(im, (t.width - im.naturalWidth * sch) / 2, (t.height - im.naturalHeight * sch) / 2, im.naturalWidth * sch, im.naturalHeight * sch);
          tg.globalCompositeOperation = 'source-in'; tg.fillStyle = rgb(wereld(vulling || EIND['--inkt'])); tg.fillRect(0, 0, t.width, t.height);
          g.drawImage(t, x, y);
        }
        return;
      }
      if (vulling && el !== pagina) { g.fillStyle = rgb(wereld(vulling)); g.fillRect(x, y, b, h); }
      for (const [kant, rx, ry, rb, rh] of [['Top', x, y, b, 0], ['Bottom', x, y + h, b, 0], ['Left', x, y, 0, h], ['Right', x + b, y, 0, h]]) {
        const dik = parseFloat(st['border' + kant + 'Width']) * s; if (!(dik > 0) || st['border' + kant + 'Style'] === 'none') continue;
        const kleur = lees(st['border' + kant + 'Color']); if (!kleur) continue;
        g.fillStyle = rgb(wereld(kleur));
        g.fillRect(kant === 'Right' ? rx - dik : rx, kant === 'Bottom' ? ry - dik : ry, rb || dik, rh || dik);
      }
      for (const kind of el.childNodes) {
        if (kind.nodeType === 1) { wandel(kind); continue; }
        if (kind.nodeType !== 3 || !kind.nodeValue.trim()) continue;
        const kleur = lees(st.color); if (!kleur) continue;
        const maat = parseFloat(st.fontSize) * s;
        g.font = `${st.fontStyle} ${st.fontWeight} ${maat}px ${st.fontFamily}`; g.fillStyle = rgb(wereld(kleur)); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
        try { g.letterSpacing = ((parseFloat(st.letterSpacing) || 0) * s) + 'px'; } catch (fout) { /* oudere browsers: zonder spatiëring */ }
        const m = g.measureText('Hg'), op = m.fontBoundingBoxAscent || maat * 0.9, neer = m.fontBoundingBoxDescent || maat * 0.25;
        const tekst = kind.nodeValue, woord = /\S+/g, bereik = document.createRange(); let w;
        while ((w = woord.exec(tekst))) {
          bereik.setStart(kind, w.index); bereik.setEnd(kind, w.index + w[0].length);
          const rr = bereik.getClientRects()[0]; if (!rr || !rr.width) continue;
          const hh = rr.height * s, grond = (rr.top - M.boven) * s + (hh - (op + neer)) / 2 + op;
          g.fillText(st.textTransform === 'uppercase' ? w[0].toUpperCase() : w[0], (rr.left - M.links) * s, grond);
        }
      }
    };
    wandel(pagina);
    g.fillStyle = 'rgba(10, 29, 38, 0.22)'; g.fillRect(0, Math.round(doek.height / 2), doek.width, Math.max(1, Math.round(s)));      // de vouw
    if (mat.map) mat.map.dispose();
    mat.map = new THREE.CanvasTexture(doek); mat.map.colorSpace = THREE.SRGBColorSpace; mat.map.anisotropy = 16; mat.needsUpdate = true;
    if (o.opnieuw) o.opnieuw();
  });
  const ververs = () => { meet(); teken(); };
  // het woordmerk laden voor de tekening, en opnieuw tekenen als de letters er zijn of het venster verandert
  if (pagina) {
    for (const el of pagina.querySelectorAll('[data-masker]')) { const im = new Image(); im.onload = ververs; im.src = el.dataset.masker; el._beeld = im; }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(ververs).catch(() => {});
    let wacht = 0; window.addEventListener('resize', () => { clearTimeout(wacht); wacht = setTimeout(ververs, 160); });
  }
  ververs();

  const hoek = new THREE.Vector3();
  let vorigeKleur = -1;
  return {
    groep, ververs,
    // het blad: over het pad, de laatste meters naar zijn plek op de pagina
    zet(u, sec) {
      const deel = o.bladDeel(u), los = u > o.vanaf && deel < 1 ? Math.min(1, (1 - deel) * 9) : 0;       // het dwarrelen dooft uit bij de landing
      o.pad.getPointAt(deel, blad.position);
      blad.position.lerp(landing, o.smooth01((deel - 0.78) / 0.22));
      blad.scale.setScalar(BLAD_LUCHT + (BLAD - BLAD_LUCHT) * o.smooth01((deel - 0.62) / 0.38));
      if (u <= o.vanaf) blad.position.y = 0.11; else blad.position.y += los * 0.12 * Math.sin(u * 95 + sec * 1.3);
      // in rust ligt het plat (de draaiing om de steel is dan de z-as); in de lucht tuimelt het
      blad.rotation.set(-Math.PI / 2 + los * Math.sin(u * 140 + sec * 2.1) * 1.2, los * Math.sin(u * 26) * 1.4, rust + los * Math.cos(u * 110 + sec * 1.7) * 1.0);
    },
    // de pagina: onzichtbaar, in perspectief op de tafel, of gewoon de pagina
    pasPagina(camera, u, vastgezet) {
      if (!pagina || !plek) return 0;
      const hoogte = pagina.offsetHeight; if (plek._h !== hoogte) { plek._h = hoogte; plek.style.minHeight = hoogte + 'px'; }
      const vast = window.scrollY < plek.offsetTop - 0.5 || vastgezet;
      const zak = vast ? o.smooth01((u - o.zak) / 0.065) : 1;
      const zicht = vast ? o.smooth01((u - o.zak - 0.012) / 0.02) : 1;
      const plat = !vast || zak > 0.9995;
      if (pagina._vast !== vast) { pagina._vast = vast; pagina.classList.toggle('vast', vast); }
      if (pagina._z !== zicht) { pagina._z = zicht; pagina.style.opacity = zicht.toFixed(3); pagina.style.visibility = zicht > 0.004 ? 'visible' : 'hidden'; }
      if (pagina._plat !== plat) { pagina._plat = plat; pagina.style.pointerEvents = plat ? 'auto' : 'none'; pagina.classList.toggle('plat', plat); }
      blad.visible = zicht < 1;
      // de kleur: van het papier van de plaat naar het papier van de site
      const kleur = Math.round((vast ? o.smooth01((u - o.zak - 0.03) / 0.035) : 1) * 200) / 200;
      if (kleur !== vorigeKleur) {
        vorigeKleur = kleur; if (vouw) vouw.style.opacity = ((1 - kleur) * 0.22).toFixed(3);
        for (const naam of Object.keys(EIND)) pagina.style.setProperty(naam, rgb(BEGIN[naam].map((v, i) => Math.round(v + (EIND[naam][i] - v) * kleur))));
      }
      // het woordmerk en de knop bovenin wijken zodra de camera boven de krant zakt: de krant heeft haar eigen kop
      const kop = vast ? 1 - o.smooth01((u - o.zak) / 0.05) : 0;
      if (plek._kop !== kop) { plek._kop = kop; for (const el of document.querySelectorAll('.balk, .vol-cta')) { el.style.opacity = kop.toFixed(3); el.style.pointerEvents = kop > 0.5 ? '' : 'none'; } }
      if (plat) { if (pagina._t !== 'none') { pagina._t = 'none'; pagina.style.transform = 'none'; pagina.style.clipPath = 'none'; } return zak; }
      if (zicht <= 0) return zak;
      camera.updateMatrixWorld();
      const breed = o.doek.clientWidth, hoog = o.doek.clientHeight, naar = [];
      for (const h of M.hoeken) { hoek.copy(h).project(camera); if (hoek.z > 1) return zak; naar.push([(hoek.x + 1) / 2 * breed, (1 - hoek.y) / 2 * hoog]); }
      const t = perspectief([[0, 0], [M.W, 0], [M.W, M.Hpx], [0, M.Hpx]], naar);
      if (t) { pagina._t = t; pagina.style.transform = t; pagina.style.clipPath = M.Hpx < M.Hp - 1 ? `inset(0 0 ${(M.Hp - M.Hpx).toFixed(1)}px 0)` : 'none'; }
      return zak;
    },
  };
}
