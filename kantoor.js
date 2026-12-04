// Het kantoor van Monastic op de bovenste verdieping: het slot van het ochtendverhaal in de beeldvullende versie.
//
// Het model van het dorp heeft geen binnenkant. Dit is een verzonnen zolderstudio (de eigenaar: "indeling van
// kantoor mag je verzinnen"): een kap met spanten, twee dakramen op het zuiden, een lange werktafel met twee
// schermen, een boekenkast, een maquette van het dorp en een leestafel. Getekend in dezelfde drie inkten als het
// dorp: vlakke kleuren per vlak (licht van de dakramen, dus de bovenkanten bleek en de zijkanten in schaduw) met
// een inktlijn op elke rand.
//
// De studio staat niet ín het pand maar ver boven het dorp (y = 300): zo zit er nooit een gevel of dak van het
// model doorheen. De camera vliegt buiten naar het dakraam, het beeld dipt even naar inkt en gaat binnen verder.
import * as THREE from 'three';

const INKT = 0x0a1d26, DIEP = 0x0d2731, PETROL = 0x1d4753, MIDDEN = 0x4f8480, ZACHT = 0x86a892, BLEEK = 0xdfe0aa,
  WIT = 0xeef0c6, ORANJE = 0xf3a83c, HOUT = 0xb9c59f, HOUTDONKER = 0x6f9a8c;

export const KANTOOR_PLEK = new THREE.Vector3(0, 300, 0);

export function bouwKantoor(woordmerkUrl) {
  const groep = new THREE.Group();
  groep.position.copy(KANTOOR_PLEK);
  const mat = new Map();
  const vul = (kleur, dubbel = false) => {
    const sleutel = kleur + (dubbel ? 'd' : '');
    if (!mat.has(sleutel)) mat.set(sleutel, new THREE.MeshBasicMaterial({ color: kleur, fog: false, toneMapped: false, side: dubbel ? THREE.DoubleSide : THREE.FrontSide }));
    return mat.get(sleutel);
  };
  const lijnMat = new THREE.LineBasicMaterial({ color: INKT, fog: false, toneMapped: false });
  const dunMat = new THREE.LineBasicMaterial({ color: INKT, fog: false, toneMapped: false, transparent: true, opacity: 0.45 });
  const rand = (mesh, hoek = 20) => { mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, hoek), lijnMat)); return mesh; };

  // Een doos met licht van boven: bovenkant `top`, de kant naar de dakramen (zuid, +z) `licht`, de rest `schaduw`.
  const doos = (b, h, d, x, y, z, top, licht, schaduw, draai = 0, ouder = groep) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(b, h, d), [vul(schaduw), vul(schaduw), vul(top), vul(schaduw), vul(licht), vul(schaduw)]);
    m.position.set(x, y + h / 2, z); m.rotation.y = draai;
    ouder.add(rand(m)); return m;
  };
  const rol = (r0, r1, h, x, y, z, kleur, n = 20, ouder = groep) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, n), vul(kleur));
    m.position.set(x, y + h / 2, z); ouder.add(rand(m, 30)); return m;
  };
  // Een plat vlak door vier hoekpunten (tegen de klok in, van binnen gezien), met inktrand.
  const vlak = (pts, kleur, metRand = true) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...pts[0], ...pts[1], ...pts[2], ...pts[0], ...pts[2], ...pts[3]]), 3));
    const m = new THREE.Mesh(g, vul(kleur, true)); groep.add(m);
    if (metRand) groep.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([...pts, pts[0]].map((p) => new THREE.Vector3(...p))), lijnMat));
    return m;
  };
  const strepen = (paren, materiaal = dunMat) => {
    const g = new THREE.BufferGeometry().setFromPoints(paren.flat().map((p) => new THREE.Vector3(...p)));
    groep.add(new THREE.LineSegments(g, materiaal));
  };

  // ---- De ruimte: 9 m lang (x), 5,6 m breed (z), borstwering 1,15 m, nok op 3,55 m. Zuid is +z.
  const L = 4.5, B = 2.8, KNIE = 1.15, NOK = 3.55;
  vlak([[-L, 0, -B], [L, 0, -B], [L, 0, B], [-L, 0, B]], HOUT, false);                                // vloer
  vlak([[-L, 0, -B], [-L, KNIE, -B], [L, KNIE, -B], [L, 0, -B]], MIDDEN);                              // borstwering noord
  vlak([[-L, 0, B], [L, 0, B], [L, KNIE, B], [-L, KNIE, B]], ZACHT);                                   // borstwering zuid
  vlak([[-L, KNIE, -B], [-L, NOK, 0], [L, NOK, 0], [L, KNIE, -B]], BLEEK);                             // dakvlak noord: vangt het licht
  vlak([[-L, KNIE, B], [L, KNIE, B], [L, NOK, 0], [-L, NOK, 0]], ZACHT);                               // dakvlak zuid: tegenlicht
  for (const sx of [-1, 1]) {                                                                           // de twee kopgevels
    const x = sx * L, kleur = sx < 0 ? MIDDEN : 0xa9bd9c;
    vlak([[x, 0, -B], [x, 0, B], [x, KNIE, B], [x, KNIE, -B]], kleur, false);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([x, KNIE, -B, x, KNIE, B, x, NOK, 0]), 3));
    groep.add(new THREE.Mesh(g, vul(kleur, true)));
    strepen([[[x, 0, -B], [x, 0, B]], [[x, 0, B], [x, KNIE, B]], [[x, KNIE, B], [x, NOK, 0]], [[x, NOK, 0], [x, KNIE, -B]], [[x, KNIE, -B], [x, 0, -B]]], lijnMat);
  }
  // vloerplanken in de lengte, met hier en daar een kopse naad
  const planken = [];
  for (let z = -B + 0.28; z < B; z += 0.28) planken.push([[-L, 0.002, z], [L, 0.002, z]]);
  for (let i = 0; i < 26; i++) { const z = -B + 0.28 * (1 + (i * 7) % 19), x = -L + 0.6 + ((i * 2.37) % (2 * L - 1)); planken.push([[x, 0.002, z], [x, 0.002, z + 0.28]]); }
  strepen(planken);
  // spanten: een gording op de nok en om de 1,5 m een spantbeen over beide dakvlakken
  doos(2 * L, 0.16, 0.14, 0, NOK - 0.2, 0, HOUTDONKER, HOUTDONKER, PETROL);
  for (let x = -L + 0.75; x < L; x += 1.5) {
    for (const sz of [-1, 1]) {
      const lengte = Math.hypot(B, NOK - KNIE), hoek = Math.atan2(NOK - KNIE, B);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, lengte), [vul(PETROL), vul(PETROL), vul(HOUTDONKER), vul(sz > 0 ? PETROL : HOUTDONKER), vul(PETROL), vul(PETROL)]);
      m.position.set(x, (KNIE + NOK) / 2 - 0.08, sz * B / 2); m.rotation.x = sz * hoek;
      groep.add(rand(m));
    }
    doos(0.09, 0.12, 2.3, x, 2.5, 0, HOUTDONKER, PETROL, PETROL);                                       // hanenbalk
  }

  // ---- Twee dakramen in het zuidelijke dakvlak: bleek glas met een roede, en het licht dat ze op de vloer leggen.
  const opDak = (x, t, uit = 0.012) => {            // punt op het zuidelijke dakvlak: t = 0 bij de borstwering, 1 bij de nok
    const n = new THREE.Vector3(0, B, NOK - KNIE).normalize();     // naar binnen
    return [x, KNIE + (NOK - KNIE) * t - n.y * uit, B - B * t - n.z * uit];
  };
  for (const [x0, x1] of [[-1.9, -0.7], [0.5, 1.7]]) {
    vlak([opDak(x0, 0.22), opDak(x1, 0.22), opDak(x1, 0.72), opDak(x0, 0.72)], WIT);
    const xm = (x0 + x1) / 2;
    strepen([[opDak(xm, 0.22, 0.02), opDak(xm, 0.72, 0.02)]], lijnMat);
    // een strook lucht en een paar boomkruinen achter het glas
    vlak([opDak(x0, 0.22, 0.016), opDak(x1, 0.22, 0.016), opDak(x1, 0.4, 0.016), opDak(x0, 0.4, 0.016)], ZACHT, false);
    // de lichtvlek op de vloer: een scheef parallellogram naar het noorden
    vlak([[x0 - 0.5, 0.004, -0.2], [x1 - 0.5, 0.004, -0.2], [x1 - 0.95, 0.004, -1.75], [x0 - 0.95, 0.004, -1.75]], WIT, false);
  }

  // ---- De werktafel: een lang blad op twee schragen tegen de noordelijke borstwering, met twee schermen.
  const TX = 1.1, TZ = -1.75;
  doos(2.6, 0.045, 0.9, TX, 0.72, TZ, WIT, BLEEK, MIDDEN);
  for (const sx of [-1, 1]) {
    doos(0.06, 0.72, 0.7, TX + sx * 1.05, 0, TZ, MIDDEN, MIDDEN, PETROL);
    doos(0.5, 0.05, 0.05, TX + sx * 1.05, 0.34, TZ + 0.3, MIDDEN, MIDDEN, PETROL, Math.PI / 2);
  }
  // het grote scherm met het woordmerk, en een tweede scherm schuin ernaast
  const scherm = (x, z, draai, b, h, tex) => {
    const g = new THREE.Group(); g.position.set(x, 0.765, z); g.rotation.y = draai; groep.add(g);
    rol(0.11, 0.13, 0.014, 0, 0, 0, PETROL, 18, g); doos(0.035, 0.2, 0.03, 0, 0.012, 0, PETROL, MIDDEN, DIEP, 0, g);
    doos(b, h, 0.028, 0, 0.17, 0.03, MIDDEN, PETROL, DIEP, 0, g);
    const beeld = new THREE.Mesh(new THREE.PlaneGeometry(b - 0.03, h - 0.03), tex ? new THREE.MeshBasicMaterial({ map: tex, fog: false, toneMapped: false }) : vul(DIEP));
    beeld.position.set(0, 0.17 + h / 2, 0.046); g.add(beeld);
    g.userData.beeld = beeld;
    return g;
  };
  // Wat er op het grote scherm staat: het woordmerk op inkt, met eronder een paar regels "werk".
  const doek = document.createElement('canvas'); doek.width = 1024; doek.height = 576;
  const tex = new THREE.CanvasTexture(doek); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const tekenScherm = (merk) => {
    const g = doek.getContext('2d');
    g.fillStyle = '#0d2731'; g.fillRect(0, 0, 1024, 576);
    g.fillStyle = '#1d4753'; g.fillRect(0, 0, 1024, 46);
    g.fillStyle = '#f3a83c'; g.beginPath(); g.arc(28, 23, 7, 0, 7); g.fill();
    g.fillStyle = '#4f8480'; g.beginPath(); g.arc(52, 23, 7, 0, 7); g.fill(); g.beginPath(); g.arc(76, 23, 7, 0, 7); g.fill();
    if (merk) { const b = 520, h = b * (merk.naturalHeight || 60) / (merk.naturalWidth || 400); g.drawImage(merk, (1024 - b) / 2, 210 - h / 2, b, h); }
    g.fillStyle = '#dfe0aa'; g.fillRect(332, 300, 360, 3);
    g.fillStyle = '#4f8480'; for (const [x, y, b] of [[262, 340, 500], [312, 372, 400], [362, 404, 300]]) g.fillRect(x, y, b, 8);
    g.fillStyle = '#f3a83c'; g.fillRect(442, 462, 140, 40);
    tex.needsUpdate = true;
  };
  tekenScherm(null);
  if (woordmerkUrl) { const im = new Image(); im.onload = () => tekenScherm(im); im.src = woordmerkUrl; }
  const groot = scherm(TX - 0.15, TZ - 0.2, 0.08, 0.78, 0.46, tex);
  // app.js zet hier een beeld uit de film op: het slot van het verhaal is dat het hier gemaakt is.
  groep.userData.zetSchermBeeld = (beeld) => { groot.userData.beeld.material = new THREE.MeshBasicMaterial({ map: beeld, fog: false, toneMapped: false }); };
  // het tweede scherm: regels code als gekleurde streepjes
  const doek2 = document.createElement('canvas'); doek2.width = 512; doek2.height = 640;
  { const g = doek2.getContext('2d'); g.fillStyle = '#0d2731'; g.fillRect(0, 0, 512, 640);
    const kleuren = ['#4f8480', '#dfe0aa', '#4f8480', '#f3a83c', '#86a892'];
    for (let r = 0; r < 24; r++) { let x = 28 + ((r * 5) % 4) * 22; for (let k = 0; k < 2 + (r * 7) % 4; k++) { const b = 30 + ((r * 13 + k * 29) % 90); g.fillStyle = kleuren[(r + k * 2) % 5]; g.fillRect(x, 30 + r * 24, b, 8); x += b + 12; } } }
  const tex2 = new THREE.CanvasTexture(doek2); tex2.colorSpace = THREE.SRGBColorSpace;
  scherm(TX + 0.72, TZ - 0.12, -0.42, 0.42, 0.52, tex2);
  // toetsenbord, schetsboek, espressokop en bureaulamp
  doos(0.44, 0.016, 0.15, TX - 0.15, 0.765, TZ + 0.14, BLEEK, ZACHT, MIDDEN);
  doos(0.3, 0.012, 0.21, TX - 0.85, 0.765, TZ + 0.08, WIT, BLEEK, ZACHT, 0.25);
  doos(0.012, 0.012, 0.15, TX - 0.8, 0.777, TZ + 0.1, ORANJE, ORANJE, ORANJE, 0.9);                    // potlood
  rol(0.05, 0.035, 0.008, TX + 0.42, 0.765, TZ + 0.22, WIT); rol(0.03, 0.022, 0.045, TX + 0.42, 0.773, TZ + 0.22, ORANJE);
  rol(0.075, 0.085, 0.02, TX + 1.03, 0.765, TZ - 0.22, PETROL);       // de lamp staat rechts, uit de tekst van het slotbeeld
  { const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.5, 6), vul(PETROL)); arm.position.set(TX + 1.10, 1.0, TZ - 0.2); arm.rotation.z = -0.3; groep.add(rand(arm, 40));
    const kap = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.13, 16, 1, true), vul(ORANJE, true)); kap.position.set(TX + 1.22, 1.22, TZ - 0.18); kap.rotation.z = -0.5; groep.add(rand(kap, 30)); }
  // de bureaustoel: zitting, rug, zuil en een kruisvoet
  { const sx = TX - 0.1, sz = TZ + 0.85;
    doos(0.46, 0.07, 0.44, sx, 0.44, sz, MIDDEN, MIDDEN, PETROL, 0.3);
    doos(0.42, 0.42, 0.05, sx + 0.07, 0.6, sz + 0.2, MIDDEN, PETROL, PETROL, 0.3);
    rol(0.025, 0.025, 0.36, sx, 0.08, sz, DIEP, 8);
    for (let k = 0; k < 5; k++) { const a = k * Math.PI * 0.4 + 0.3; doos(0.26, 0.03, 0.04, sx + Math.cos(a) * 0.13, 0.05, sz + Math.sin(a) * 0.13, PETROL, PETROL, DIEP, -a); } }

  // ---- De boekenkast tegen de oostelijke kopgevel: vijf planken, boeken in de drie inkten met een enkele oranje rug.
  { const kx = L - 0.19, kb = 3.0;
    doos(0.34, 2.05, kb, kx, 0, 0, BLEEK, ZACHT, MIDDEN);
    const ruggen = [PETROL, MIDDEN, BLEEK, DIEP, ZACHT, ORANJE, PETROL, WIT, MIDDEN];
    for (let p = 0; p < 5; p++) {
      const y = 0.08 + p * 0.39;
      doos(0.3, 0.33, kb - 0.1, kx - 0.03, y, 0, PETROL, DIEP, DIEP);                                    // de donkere nis
      let z = -kb / 2 + 0.1, i = p * 3;
      while (z < kb / 2 - 0.16) {
        const dik = 0.035 + ((i * 37) % 5) * 0.012, hoog = 0.2 + ((i * 53) % 6) * 0.02;
        if ((i * 11 + p) % 9 === 0) { z += 0.16; i++; continue; }                                         // een gat op de plank
        const k = ruggen[(i * 7 + p * 2) % ruggen.length];
        doos(0.2, hoog, dik, kx - 0.1, y + 0.005, z + dik / 2, k, k, k === DIEP ? PETROL : k);
        z += dik + 0.004; i++;
      }
    } }

  // ---- De maquette: het dorp in het klein op een lage tafel onder de dakramen (3D en interactief).
  { const mx = -2.3, mz = 1.35;
    doos(1.5, 0.05, 0.95, mx, 0.5, mz, WIT, BLEEK, MIDDEN);
    for (const [dx, dz] of [[-0.65, -0.38], [0.65, -0.38], [-0.65, 0.38], [0.65, 0.38]]) doos(0.05, 0.5, 0.05, mx + dx, 0, mz + dz, MIDDEN, MIDDEN, PETROL);
    doos(1.34, 0.012, 0.8, mx, 0.55, mz, ZACHT, ZACHT, MIDDEN);                                          // de grondplaat
    const huisjes = [[-0.45, -0.2, 0.2, 0.13, 0.5], [-0.1, -0.22, 0.16, 0.11, -0.3], [0.3, -0.15, 0.24, 0.15, 0.2], [0.5, 0.2, 0.15, 0.1, 1.1], [-0.3, 0.18, 0.22, 0.12, 0.1], [0.08, 0.14, 0.14, 0.1, -0.6], [-0.56, 0.24, 0.12, 0.09, 0.8]];
    for (const [dx, dz, b, h, d] of huisjes) {
      doos(b, h, b * 0.7, mx + dx, 0.562, mz + dz, BLEEK, WIT, ZACHT, d);
      const dak = new THREE.Mesh(new THREE.CylinderGeometry(0.001, b * 0.62, h * 0.7, 4), [vul(ORANJE), vul(ORANJE), vul(ORANJE)]);
      dak.position.set(mx + dx, 0.562 + h + h * 0.35, mz + dz); dak.rotation.y = d + Math.PI / 4; dak.scale.set(1, 1, 0.7); groep.add(rand(dak, 30));
    }
    for (const [dx, dz] of [[0.02, -0.3], [0.55, -0.3], [-0.6, 0.02], [0.28, 0.3], [-0.05, 0.32]]) { rol(0.008, 0.008, 0.05, mx + dx, 0.562, mz + dz, PETROL, 5); const kruin = new THREE.Mesh(new THREE.IcosahedronGeometry(0.05, 0), vul(MIDDEN)); kruin.position.set(mx + dx, 0.66, mz + dz); groep.add(rand(kruin, 10)); } }

  // ---- De zithoek bij de westelijke kopgevel: een kleed, een lage bank, een tafeltje en een plant.
  doos(2.2, 0.012, 1.5, -3.0, 0, -1.0, PETROL, PETROL, DIEP);
  strepen([[[-4.0, 0.016, -1.65], [-2.0, 0.016, -1.65]], [[-4.0, 0.016, -0.35], [-2.0, 0.016, -0.35]]], new THREE.LineBasicMaterial({ color: BLEEK, fog: false, toneMapped: false }));
  doos(0.7, 0.36, 1.7, -4.05, 0, -1.0, ZACHT, MIDDEN, PETROL); doos(0.2, 0.42, 1.7, -4.33, 0.36, -1.0, ZACHT, MIDDEN, PETROL);
  doos(0.5, 0.1, 0.5, -3.95, 0.36, -1.5, ORANJE, ORANJE, 0xc98628, 0.2);                                // kussen
  rol(0.3, 0.3, 0.03, -3.0, 0.36, -0.95, WIT, 24); rol(0.025, 0.2, 0.36, -3.0, 0, -0.95, PETROL, 12);
  rol(0.17, 0.13, 0.3, -4.1, 0, 0.7, BLEEK, 14);
  for (const [dx, dy, dz, r] of [[0, 0.62, 0, 0.26], [0.16, 0.8, 0.1, 0.2], [-0.14, 0.86, -0.08, 0.19], [0.02, 1.02, 0.03, 0.17]]) { const blad = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), vul(dy > 0.8 ? MIDDEN : PETROL)); blad.position.set(-4.1 + dx, dy, 0.7 + dz); groep.add(rand(blad, 10)); }
  // twee lijsten aan de westelijke kopgevel
  for (const [z, y, b, h, k] of [[-0.75, 1.55, 0.7, 0.9, WIT], [0.35, 1.7, 0.5, 0.5, ORANJE]]) {
    doos(0.03, h, b, -L + 0.02, y - h / 2, z, PETROL, PETROL, DIEP); doos(0.012, h - 0.12, b - 0.12, -L + 0.045, y - h / 2 + 0.06, z, k, k, k);
  }
  // hanglampen aan de hanenbalken
  for (const x of [-2.25, 0.75, 2.25]) {
    strepen([[[x, 2.5, 0], [x, 2.08, 0]]], lijnMat);
    const kap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.2, 18, 1, true), vul(PETROL, true)); kap.position.set(x, 1.98, 0); groep.add(rand(kap, 30));
  }
  return groep;
}

// De camera binnen, in de maten van de ruimte (zonder KANTOOR_PLEK): t loopt van 0 (net door het dakraam) tot 1.
const BINNEN = [
  { t: 0.0, oog: [-0.9, 2.35, 1.05], doel: [0.9, 0.95, -1.5], hoek: 46 },
  { t: 0.5, oog: [-1.1, 1.6, 0.35], doel: [0.7, 1.08, -1.8], hoek: 40 },
  // het slot: de camera komt voor het bureau uit, met het grote scherm rechts in beeld (links staat de tekst)
  { t: 1.0, oog: [-0.15, 1.36, 0.0], doel: [0.5, 1.1, -1.95], hoek: 34 },
];
const va = new THREE.Vector3(), vb = new THREE.Vector3();
export function kantoorCamera(t, oog, doel) {
  const c = Math.max(0, Math.min(1, t));
  let i = 0; while (i < BINNEN.length - 2 && c > BINNEN[i + 1].t) i++;
  const a = BINNEN[i], b = BINNEN[i + 1], f = (c - a.t) / (b.t - a.t), z = f * f * (3 - 2 * f);
  oog.copy(va.set(...a.oog)).lerp(vb.set(...b.oog), z).add(KANTOOR_PLEK);
  doel.copy(va.set(...a.doel)).lerp(vb.set(...b.doel), z).add(KANTOOR_PLEK);
  return a.hoek + (b.hoek - a.hoek) * z;
}
