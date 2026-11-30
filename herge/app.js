// Blaricum in Hergé Ligne Claire — vanaf nul opgebouwd op het kale 3D-model.
// Geen 61 MB zware 3D-lijn-bestanden, geen broccoli-boomlijnen, geen vignet en geen stippenraster:
// pure 2-pass screen-space Oost-Indische inkt (constant ~1.2 px, zonder interne boomlijnen),
// heldere Casterman-gouache kleurvlakken, messcherpe koele slagschaduwen en architectuur-telelens (25° FOV).

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const MODEL_PAD = '../model/';
const vraag = new URLSearchParams(location.search);
const isAfdruk = vraag.has('afdruk');
const isMobiel = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 768;
const SLAGMAAT = isMobiel ? 2048 : 4096;

const doek = document.getElementById('doek');
const kaderEl = document.getElementById('kader');
const meldingEl = document.getElementById('melding');
const vertelBalkEl = document.getElementById('vertelbalk');
const vertelTekstEl = document.getElementById('vertel-tekst');

// ---- 4 strak gecomponeerde Kuifje-albumplaten met lange architectuur-telelens (24°-28° FOV) ----
const PLATEN = {
  kruising: {
    oog: [-41.5, 12.4, 43.0],
    doel: [-4.0, 2.7, 17.0],
    hoek: 26,
    pT: 0.43,
    tekstDag: 'Blaricum — een heldere ochtend op de kruising.',
    tekstAvond: 'Blaricum, tegen negen uur. De lantaarns op de kruising branden al.',
  },
  plein: {
    oog: [5.5, 2.5, 39.0],
    doel: [-14.0, 1.85, 24.5],
    hoek: 24,
    pT: 0.36,
    tekstDag: 'Tussen de rieten daken, de handwijzer en het terras van Bistrot Chapeau.',
    tekstAvond: 'Op het stille plein glanst het warme licht van de etalages op de klinkers.',
  },
  meentweg: {
    oog: [11.8, 2.0, 14.4],
    doel: [23.8, 2.35, 0.4],
    hoek: 30,
    pT: 0.72,
    tekstDag: 'Langs de oude gevels van de Meentweg richting het erf.',
    tekstAvond: 'Aan de Meentweg glijdt een rode wagen onder de lantaarns door.',
  },
  erf: {
    oog: [22.6, 2.35, 2.15],
    doel: [9.4, 2.1, -2.15],
    hoek: 36,
    pT: 0.99,
    tekstDag: 'Monastic — websites, AI en interactieve 3D vanuit Blaricum.',
    tekstAvond: 'Op het erf blijft het warme licht achter de ramen nog branden.',
  },
};

// ---- Echt Hergé / Casterman-gouache palet (licht, helder, fris — nooit donker of modderig) ----
// Elk vak: [lichtKleur, schaduwKleur] of één kleur (dan automatisch een koele, lichte aquarelschaduw).
const HERGE_DAG = {
  onbekend: '#e8dec8',
  ondergrond: ['#a7cf72', '#7ead5c'],
  straat: ['#ddd0ba', '#b3aec0'],
  stoep: ['#ece3d0', '#c2becb'],
  erf: ['#dfd3be', '#b5b1c2'],
  parkeervak: ['#d3c6b2', '#aca8ba'],
  grind: ['#f0e7d4', '#c5c2cf'],
  tuinpad: ['#e6dac4', '#bcb8c8'],
  markering: ['#fcfaf2', '#d2d4df'],
  gazon: ['#a8d174', '#7eb05e'],
  border: ['#88b65d', '#64924c'],
  berm: ['#9ec86c', '#76a658'],
  haag: ['#6ca456', '#4c7e48'],
  bloem: ['#e26b7a', '#b8536a'],
  kei: ['#c5c2b8', '#989ca8'],
  baksteen_rood: ['#da8464', '#b06961'],
  baksteen_bruin: ['#c98466', '#9f6a61'],
  baksteen_geel: ['#ebd08c', '#c1ab7e'],
  pleister: ['#f8f3e6', '#cbd0dc'],
  kalkwit: ['#fdfbf4', '#d1d6e2'],
  zwarthout: ['#485e68', '#334654'],
  dak_lei: ['#7d93a8', '#5c728b'],
  dak_grijs: ['#8e9ba6', '#6b798c'],
  dak_oranje: ['#e28658', '#b86a52'],
  dak_riet: ['#ceb57e', '#a4906c'],
  dak_antraciet: ['#647482', '#49586a'],
  dak_grind: ['#cec6b6', '#a4a2b0'],
  dak_terracotta: ['#d87650', '#ae5e4c'],
  dak_bruinrood: ['#bd725c', '#955a56'],
  dak_koper: ['#7eb59e', '#5d8e84'],
  ruit_donker: ['#8cc0db', '#6a9ab9'],
  ruit_licht: ['#aed6ea', '#86b2ce'],
  raamlicht: ['#b8dced', '#90bad3'],
  ruit_aan: ['#9ac9e0', '#75a5c2'],
  ruit_kantoor: ['#a8d2e6', '#82aec9'],
  kozijn_wit: ['#fdfbf5', '#d1d6e2'],
  kozijn_zwart: ['#3b4d56', '#2a3946'],
  deur: ['#4d7466', '#385855'],
  luik: ['#548462', '#3d6652'],
  overkapping: ['#ebe3d2', '#c1c0cc'],
  luifel: ['#f3ebd8', '#c8c7d2'],
  luifel_groen: ['#5c926c', '#437159'],
  hout: ['#c49264', '#9c7459'],
  zwart: ['#353a40', '#252b34'],
  geel: ['#f2c94c', '#c8a346'],
  blauw: ['#4688c6', '#356ba3'],
  wit: ['#fdfbf5', '#d2d7e2'],
  metaal: ['#bcc4ca', '#939fb0'],
  meubel_groen: ['#588e68', '#406e56'],
  autolak: ['#d84336', '#ad3434'],
  autoraam: ['#b8dff0', '#8cb8d1'],
  autowiel: ['#363c42', '#262d36'],
  stam: ['#a98766', '#846958'],
  blad_a: ['#90c464', '#639752'],
  blad_b: ['#a4cf6f', '#72a358'],
  blad_c: ['#7eb65a', '#55894b'],
  bos: ['#74ab54', '#508046'],
  porsche: ['#d84336', '#ad3434'], // Iconisch Kuifje-rood!
  zink: ['#a8b6be', '#8293a3'],
  paneel: ['#4c677c', '#384f67'],
  g_wit: ['#faf6ec', '#cfd4e0'],
  g_licht: ['#e4ded2', '#babcc9'],
  g_grijs: ['#a7a8a4', '#828895'],
  g_donker: ['#4c5258', '#383f4a'],
  g_bruin: ['#b88a62', '#926d56'],
  g_rood: ['#d84c3e', '#ad3b3a'],
  g_groen: ['#60986e', '#46765a'],
  g_blauw: ['#4b8ac4', '#396da2'],
  g_geel: ['#f0c850', '#c6a248'],
  lamp: ['#fdf8e2', '#d6d4cc'],
  figuur: '#e2b48e',
};

// Kuifje-avond (zoals De 7 Kristallen Bollen): helder Pruisisch blauw + knalgeel raamlicht!
const HERGE_AVOND = {
  onbekend: ['#3d658c', '#264569'],
  ondergrond: ['#2a5666', '#1b3b4c'],
  straat: ['#466b8e', '#2b4b6c'],
  stoep: ['#567ca0', '#38597c'],
  erf: ['#4a7094', '#2e4f72'],
  parkeervak: ['#426688', '#294768'],
  grind: ['#5a80a4', '#3b5d80'],
  tuinpad: ['#507698', '#345576'],
  markering: ['#82a7c8', '#587c9e'],
  gazon: ['#2d5a68', '#1d3e4e'],
  border: ['#274f5e', '#1a3746'],
  berm: ['#2c5665', '#1d3c4b'],
  haag: ['#224c58', '#163542'],
  bloem: ['#62567a', '#443a5c'],
  kei: ['#547594', '#385472'],
  baksteen_rood: ['#54617e', '#384664'],
  baksteen_bruin: ['#4d5b78', '#33415f'],
  baksteen_geel: ['#627694', '#425472'],
  pleister: ['#6a8fb2', '#476a8e'],
  kalkwit: ['#789cbe', '#527498'],
  zwarthout: ['#203752', '#14253d'],
  dak_lei: ['#32547a', '#203a5c'],
  dak_grijs: ['#3a5c82', '#264062'],
  dak_oranje: ['#525e7c', '#364360'],
  dak_riet: ['#526c8a', '#364d6a'],
  dak_antraciet: ['#284364', '#1a2e4a'],
  dak_grind: ['#527294', '#375372'],
  dak_terracotta: ['#505b78', '#35405d'],
  dak_bruinrood: ['#4b5876', '#323f5c'],
  dak_koper: ['#386a7e', '#244b5f'],
  ruit_donker: ['#25476c', '#183150'],
  ruit_licht: ['#38628c', '#24466a'],
  raamlicht: ['#fde674', '#fde674'],
  ruit_aan: ['#fde56d', '#fde56d'],
  ruit_kantoor: ['#fce268', '#fce268'],
  kozijn_wit: ['#7698ba', '#507294'],
  kozijn_zwart: ['#1b3048', '#112136'],
  deur: ['#24485c', '#173245'],
  luik: ['#285260', '#1a3a4a'],
  overkapping: ['#5e82a4', '#3f6082'],
  luifel: ['#678bac', '#466888'],
  luifel_groen: ['#2b5a66', '#1c404e'],
  hout: ['#4e5d7a', '#35425e'],
  zwart: ['#18283e', '#101c2f'],
  geel: ['#7e8886', '#586266'],
  blauw: ['#2d66a0', '#1e4878'],
  wit: ['#789cbe', '#537698'],
  metaal: ['#5c80a0', '#3e5e7e'],
  meubel_groen: ['#295662', '#1b3c4a'],
  autolak: ['#9a3c50', '#6d2a3f'],
  autoraam: ['#48749c', '#305478'],
  autowiel: ['#18283e', '#101c2e'],
  stam: ['#42526e', '#2c3952'],
  blad_a: ['#265866', '#183e4e'],
  blad_b: ['#2e6270', '#1e4556'],
  blad_c: ['#214e5d', '#153746'],
  bos: ['#1e4958', '#143342'],
  porsche: ['#a83e50', '#762b3f'],
  zink: ['#507294', '#365272'],
  paneel: ['#264466', '#18304d'],
  g_wit: ['#7296b8', '#4e7092'],
  g_licht: ['#6084a6', '#416282'],
  g_grijs: ['#48688a', '#304b6a'],
  g_donker: ['#223852', '#16273d'],
  g_bruin: ['#4c5a76', '#333f5a'],
  g_rood: ['#844862', '#5c324b'],
  g_groen: ['#2c5c68', '#1d424e'],
  g_blauw: ['#32669c', '#224874'],
  g_geel: ['#7e8886', '#586266'],
  lamp: ['#fff49e', '#fff49e'],
  figuur: '#6a7a92',
};

// Groep-ID's voor de Screen-Space Ligne Claire Inkt-pass:
// Alle boomkruinen (blad_a/b/c, bos) delen exact ID=2 én vaste vlakke normaal -> 0 interne broccoli-lijnen!
function bouwGroepTabel(slots) {
  const groepen = new Float32Array(slots.length);
  const vlakNorm = new Float32Array(slots.length); // 1 = forceer constante normaal (alleen buitensilhouet!)
  const map = {
    blad_a: [2, 1], blad_b: [2, 1], blad_c: [2, 1], bos: [2, 1],
    haag: [3, 0],
    stam: [4, 1],
    straat: [5, 0],
    stoep: [6, 0], tuinpad: [6, 0],
    erf: [7, 0], grind: [7, 0], parkeervak: [7, 0],
    gazon: [8, 0], berm: [8, 0], border: [8, 0], ondergrond: [8, 0],
    markering: [9, 0],
    kei: [10, 1],
    baksteen_rood: [11, 0], baksteen_bruin: [11, 0],
    baksteen_geel: [12, 0],
    pleister: [13, 0], kalkwit: [13, 0],
    zwarthout: [14, 0], hout: [14, 0], paneel: [14, 0],
    dak_riet: [15, 0],
    dak_oranje: [16, 0], dak_terracotta: [16, 0], dak_bruinrood: [16, 0],
    dak_lei: [17, 0], dak_grijs: [17, 0], dak_antraciet: [17, 0], dak_grind: [17, 0], dak_koper: [17, 0], zink: [17, 0],
    kozijn_wit: [18, 0], kozijn_zwart: [18, 0],
    ruit_donker: [19, 0], ruit_licht: [19, 0], ruit_aan: [19, 0], ruit_kantoor: [19, 0], raamlicht: [19, 0],
    deur: [20, 0], luik: [20, 0],
    luifel: [21, 0], luifel_groen: [21, 0], overkapping: [21, 0],
    porsche: [22, 0], autolak: [22, 0],
    autoraam: [23, 0],
    autowiel: [24, 1], metaal: [24, 0],
    lamp: [25, 1],
    meubel_groen: [26, 0], bloem: [26, 1],
    zwart: [27, 0], wit: [28, 0], geel: [29, 0], blauw: [29, 0], rood: [29, 0],
  };
  slots.forEach((naam, i) => {
    const entry = map[naam] || (naam.startsWith('g_') ? [30, 0] : [1, 0]);
    groepen[i] = entry[0];
    vlakNorm[i] = entry[1];
  });
  return { groepen, vlakNorm };
}

const hexRGB = (h) => [
  parseInt(h.slice(1, 3), 16) / 255,
  parseInt(h.slice(3, 5), 16) / 255,
  parseInt(h.slice(5, 7), 16) / 255,
];

function bouwPaletRij(bron, slots) {
  const rij = new Float32Array(slots.length * 6);
  slots.forEach((naam, i) => {
    const v = bron[naam] || bron.onbekend;
    const licht = hexRGB(Array.isArray(v) ? v[0] : v);
    const schaduw = Array.isArray(v) ? hexRGB(v[1]) : [licht[0] * 0.80, licht[1] * 0.84, Math.min(1, licht[2] * 0.94)];
    rij.set(licht, i * 6);
    rij.set(schaduw, i * 6 + 3);
  });
  return rij;
}

// ---- WebGL Renderer & 2-Pass Supersampled RenderTargets (zijdezachte 300-DPI kroontjespen!) ----
const renderer = new THREE.WebGLRenderer({
  canvas: doek,
  antialias: false,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: isAfdruk,
});
const DPR = Math.min(window.devicePixelRatio || 1, isMobiel ? 1.5 : 2);
const SSAA = isMobiel ? 1.25 : 2.0; // Supersample-factor voor vloeiende diagonale kroontjespen-lijnen
renderer.setPixelRatio(DPR);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const kleurScene = new THREE.Scene();
const inktScene = new THREE.Scene();
const postScene = new THREE.Scene();
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

const camera = new THREE.PerspectiveCamera(25, 16 / 9, 0.25, 3500);
const stuur = new OrbitControls(camera, doek);
stuur.enableDamping = true;
stuur.dampingFactor = 0.08;
stuur.maxPolarAngle = Math.PI * 0.492;
stuur.minDistance = 4;
stuur.maxDistance = 240;

const laad = async (naam, Soort) => {
  const r = await fetch(MODEL_PAD + naam);
  if (!r.ok) throw new Error(`${naam} niet gevonden (${r.status})`);
  return new Soort(await r.arrayBuffer());
};

// Zonrichting: klassiek Hergé-ochtendlicht (hoog-schuin voor heldere, lange grafische slagschaduwen)
const ZON_DAG = new THREE.Vector3(0.58, 0.62, 0.53).normalize();
const ZON_AVOND = new THREE.Vector3(-0.46, 0.56, 0.69).normalize();

const U = {
  uZon: { value: ZON_DAG.clone() },
  uLichtMat: { value: new THREE.Matrix4() },
  uSlagKaart: { value: null },
  uAvond: { value: 0.0 },
  uPalet: { value: null },
  uLamp: { value: Array.from({ length: 36 }, () => new THREE.Vector4()) },
  uLampN: { value: 0 },
  uNevelKleur: { value: new THREE.Color('#d8edf7') },
  uInktKleur: { value: new THREE.Color('#1f1a17') },
  uRes: { value: new THREE.Vector2(1, 1) },
  uDpr: { value: DPR * SSAA },
  uKleurTex: { value: null },
  uInktTex: { value: null },
};

let kleurRT = null;
let inktRT = null;

function maakRenderTargets(bPx, hPx) {
  if (kleurRT) kleurRT.dispose();
  if (inktRT) inktRT.dispose();
  const rw = Math.round(bPx * SSAA);
  const rh = Math.round(hPx * SSAA);
  kleurRT = new THREE.WebGLRenderTarget(rw, rh, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    type: THREE.UnsignedByteType,
  });
  inktRT = new THREE.WebGLRenderTarget(rw, rh, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    type: THREE.UnsignedByteType,
  });
  U.uKleurTex.value = kleurRT.texture;
  U.uInktTex.value = inktRT.texture;
  U.uRes.value.set(rw, rh);
}

// ---- Slagschaduwkaart (messcherp, geen wazige 3D-schaduw) ----
const slagRT = new THREE.WebGLRenderTarget(SLAGMAAT, SLAGMAAT, {
  minFilter: THREE.NearestFilter,
  magFilter: THREE.NearestFilter,
  depthTexture: new THREE.DepthTexture(SLAGMAAT, SLAGMAAT, THREE.UnsignedIntType),
});
const slagCam = new THREE.OrthographicCamera(-95, 95, 95, -95, 1, 360);
const slagMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
let slagMeshes = [];
let slagMidden = new THREE.Vector3();
let slagVeld = 95;

function werkSlagKaartBij() {
  if (!slagMeshes.length) return;
  const t = stuur.target;
  slagMidden.set(t.x, 0, t.z);
  slagVeld = Math.min(185, Math.max(58, camera.position.distanceTo(t) * 1.15));
  slagCam.left = -slagVeld; slagCam.right = slagVeld;
  slagCam.top = slagVeld; slagCam.bottom = -slagVeld;
  slagCam.position.copy(slagMidden).addScaledVector(U.uZon.value, 160);
  slagCam.lookAt(slagMidden);
  slagCam.updateMatrixWorld();
  slagCam.updateProjectionMatrix();
  U.uLichtMat.value.multiplyMatrices(slagCam.projectionMatrix, slagCam.matrixWorldInverse);

  const slagScene = new THREE.Scene();
  const herstel = [];
  for (const m of slagMeshes) {
    herstel.push([m, m.parent, m.material]);
    m.material = slagMat;
    slagScene.add(m);
  }
  renderer.setRenderTarget(slagRT);
  renderer.clear();
  renderer.render(slagScene, slagCam);
  renderer.setRenderTarget(null);
  for (const [m, ouder, mat] of herstel) {
    m.material = mat;
    ouder.add(m);
  }
  U.uSlagKaart.value = slagRT.depthTexture;
}

// ---- Helder Hergé-hemelgewelf (kraakhelder blauw overdag, Pruisisch blauw 's avonds) ----
function maakLuchtMat() {
  return new THREE.ShaderMaterial({
    depthWrite: false,
    side: THREE.BackSide,
    uniforms: { uAvond: U.uAvond },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform float uAvond;
      void main() {
        float y = clamp(vDir.y, 0.0, 1.0);
        // Overdag: kraakhelder Casterman-hemelsblauw naar zacht roomwit aan de horizon
        vec3 dagLaag = vec3(0.90, 0.96, 0.99);
        vec3 dagMid  = vec3(0.70, 0.87, 0.96);
        vec3 dagHoog = vec3(0.51, 0.77, 0.92);
        vec3 dag = y < 0.12 ? mix(dagLaag, dagMid, smoothstep(0.0, 0.12, y))
                            : mix(dagMid, dagHoog, smoothstep(0.12, 0.48, y));

        // Avond: helder Kuifje Pruisisch / koningsblauw (geen zwart)
        vec3 avLaag = vec3(0.17, 0.35, 0.55);
        vec3 avMid  = vec3(0.11, 0.26, 0.46);
        vec3 avHoog = vec3(0.07, 0.18, 0.35);
        vec3 avond = y < 0.16 ? mix(avLaag, avMid, smoothstep(0.0, 0.16, y))
                              : mix(avMid, avHoog, smoothstep(0.16, 0.55, y));

        gl_FragColor = vec4(mix(dag, avond, uAvond), 1.0);
      }
    `,
  });
}

// ---- Strak getekende, spierwitte Kuifje-stapelwolken (harde contour, geen wazige waas) ----
function maakWolkTex(variant = 0, avond = false) {
  const c = document.createElement('canvas');
  c.width = 768; c.height = 300;
  const g = c.getContext('2d');
  const bulten = variant === 0
    ? [[170, 200, 68], [260, 155, 92], [375, 130, 112], [495, 158, 86], [585, 202, 62]]
    : [[195, 204, 60], [295, 162, 84], [415, 148, 96], [525, 196, 68]];

  const tekenVorm = (dy = 0) => {
    g.beginPath();
    g.moveTo(110, 232 + dy);
    g.lineTo(645, 232 + dy);
    for (let i = bulten.length - 1; i >= 0; i--) {
      const [x, y, r] = bulten[i];
      g.arc(x, y + dy, r, 0, Math.PI, true);
    }
    g.closePath();
  };

  tekenVorm(0);
  g.fillStyle = avond ? '#395f89' : '#ffffff';
  g.fill();

  g.save();
  tekenVorm(0);
  g.clip();
  g.fillStyle = avond ? '#27486e' : '#dfeff8';
  g.fillRect(0, 208, 768, 40);
  g.restore();

  tekenVorm(0);
  g.strokeStyle = avond ? 'rgba(14, 28, 48, 0.42)' : 'rgba(31, 26, 23, 0.28)';
  g.lineWidth = 3.0;
  g.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---- Kleine heldere maansikkel voor Avond-stand ----
function maakMaanTex() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#fcf3b8';
  g.beginPath();
  g.arc(128, 128, 62, 0, Math.PI * 2);
  g.fill();
  g.globalCompositeOperation = 'destination-out';
  g.beginPath();
  g.arc(154, 114, 54, 0, Math.PI * 2);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---- Kleur-shader: 100% vlakke Casterman-gouache + harde slagschaduw + Hergé-ruitglans ----
function maakKleurShader(aantalVakken, id, heeftNormaal) {
  const ruitIds = [id.ruit_donker, id.ruit_licht, id.autoraam, id.ruit_aan, id.ruit_kantoor].filter((v) => v >= 0);
  const gloeiIds = [id.ruit_aan, id.ruit_kantoor, id.raamlicht, id.lamp].filter((v) => v >= 0);
  const grondIds = [id.straat, id.stoep, id.erf, id.parkeervak, id.grind, id.tuinpad, id.gazon, id.berm].filter((v) => v >= 0);

  const matchLijst = (lijst) => (lijst.length ? lijst.map((v) => `s == ${v}`).join(' || ') : 'false');

  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uPalet: U.uPalet,
      uZon: U.uZon,
      uLichtMat: U.uLichtMat,
      uSlagKaart: U.uSlagKaart,
      uAvond: U.uAvond,
      uLamp: U.uLamp,
      uLampN: U.uLampN,
      uNevelKleur: U.uNevelKleur,
    },
    vertexShader: `
      attribute vec2 vak;
      varying float vSlot;
      varying vec3 vWereld;
      varying vec4 vSlag;
      ${heeftNormaal ? 'varying vec3 vNorm;' : ''}
      uniform mat4 uLichtMat;
      void main() {
        vSlot = vak.x;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWereld = w.xyz;
        vSlag = uLichtMat * w;
        ${heeftNormaal ? 'vNorm = normalize(mat3(modelMatrix) * normal);' : ''}
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: `
      uniform vec3 uPalet[${aantalVakken * 2}];
      uniform vec3 uZon;
      uniform sampler2D uSlagKaart;
      uniform float uAvond;
      uniform vec4 uLamp[36];
      uniform int uLampN;
      uniform vec3 uNevelKleur;
      varying float vSlot;
      varying vec3 vWereld;
      varying vec4 vSlag;
      ${heeftNormaal ? 'varying vec3 vNorm;' : ''}

      void main() {
        int s = int(floor(vSlot + 0.5));
        vec3 lichtK = uPalet[s * 2];
        vec3 schadK = uPalet[s * 2 + 1];

        vec3 N = ${heeftNormaal ? 'normalize(vNorm)' : 'normalize(cross(dFdx(vWereld), dFdy(vWereld)))'};
        if (!gl_FrontFacing) N = -N;

        // Harde 2-toons Hergé-lichtgrens (geen zachte 3D-schaduwgradiënt!)
        float ndl = dot(N, uZon);
        float kantLicht = step(0.10, ndl);

        // Messcherpe slagschaduw uit de dieptekaart
        float slag = 1.0;
        vec3 p = vSlag.xyz / vSlag.w * 0.5 + 0.5;
        if (p.x > 0.002 && p.x < 0.998 && p.y > 0.002 && p.y < 0.998 && p.z < 1.0) {
          float bias = mix(0.0022, 0.0005, max(0.0, ndl));
          float diep = texture2D(uSlagKaart, p.xy).r;
          slag = step(p.z - bias, diep);
        }

        float inLicht = kantLicht * slag;
        bool isGloei = (${matchLijst(gloeiIds)});
        vec3 col = (isGloei && uAvond > 0.5) ? lichtK : mix(schadK, lichtK, inLicht);

        // Klassieke Kuifje diagonale witte ruitreflectie op glas overdag!
        bool isRuit = (${matchLijst(ruitIds)});
        if (isRuit && uAvond < 0.5) {
          float diag = fract((vWereld.x + vWereld.z + vWereld.y * 1.15) * 0.42);
          float streep = step(0.14, diag) * (1.0 - step(0.22, diag))
                       + step(0.27, diag) * (1.0 - step(0.305, diag));
          col = mix(col, vec3(0.95, 0.98, 1.0), clamp(streep, 0.0, 1.0) * 0.72);
        }

        // 's Avonds: strak begrensd, grafisch warm geel lantaarnvlak op klinkers & stoep (geen wazige gloed!)
        bool isGrond = (${matchLijst(grondIds)});
        if (uAvond > 0.05 && isGrond && N.y > 0.6) {
          float lichtCirkel = 0.0;
          for (int i = 0; i < 36; i++) {
            if (i >= uLampN) break;
            vec4 lp = uLamp[i];
            float d = length(vWereld.xz - lp.xz);
            float cirk = 1.0 - smoothstep(lp.w - 0.18, lp.w, d);
            lichtCirkel = max(lichtCirkel, cirk);
          }
          col = mix(col, vec3(0.86, 0.80, 0.50), lichtCirkel * 0.58 * uAvond);
        }

        // Heel subtiele heldere luchttint alleen heel ver weg (> 110 m) zodat de voorgrond 100% puur blijft
        float dist = distance(cameraPosition, vWereld);
        float verte = smoothstep(110.0, 320.0, dist) * 0.22;
        col = mix(col, uNevelKleur, verte);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

// ---- Inkt G-Buffer Shader: codeert Octaëder-normaal (RG) + Groep-ID (B) + Log-diepte (A) ----
// Alle boomkruinen krijgen een constante normaal (0,1,0) en één gedeelde Groep-ID -> 0 interne broccoli-lijnen!
function maakInktBufferShader(aantalVakken, groepen, vlakNorm, heeftNormaal) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uGroep: { value: groepen },
      uVlakNorm: { value: vlakNorm },
    },
    vertexShader: `
      attribute vec2 vak;
      varying float vSlot;
      varying vec3 vWereld;
      varying float vViewDist;
      ${heeftNormaal ? 'varying vec3 vNorm;' : ''}
      void main() {
        vSlot = vak.x;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWereld = w.xyz;
        vec4 mv = viewMatrix * w;
        vViewDist = -mv.z;
        ${heeftNormaal ? 'vNorm = normalize(mat3(modelMatrix) * normal);' : ''}
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uGroep[${aantalVakken}];
      uniform float uVlakNorm[${aantalVakken}];
      varying float vSlot;
      varying vec3 vWereld;
      varying float vViewDist;
      ${heeftNormaal ? 'varying vec3 vNorm;' : ''}

      vec2 octEncode(vec3 n) {
        n /= (abs(n.x) + abs(n.y) + abs(n.z) + 1e-5);
        if (n.z < 0.0) {
          vec2 s = vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0);
          n.xy = (1.0 - abs(n.yx)) * s;
        }
        return n.xy * 0.5 + 0.5;
      }

      void main() {
        int s = int(floor(vSlot + 0.5));
        float gId = uGroep[s];
        float forceVlak = uVlakNorm[s];
        vec3 N = ${heeftNormaal ? 'normalize(vNorm)' : 'normalize(cross(dFdx(vWereld), dFdy(vWereld)))'};
        if (!gl_FrontFacing) N = -N;
        if (forceVlak > 0.5) N = vec3(0.0, 1.0, 0.0);

        vec2 octN = octEncode(N);
        float dLog = clamp(log2(1.0 + max(0.0, vViewDist)) / 7.5, 0.0, 1.0);
        gl_FragColor = vec4(octN.x, octN.y, gId / 32.0, dLog);
      }
    `,
  });
}

// ---- Finale Screen-Space Oost-Indische Inkt Compose-Pass met 2x2 SSAA (zijdezachte 1.15px pen!) ----
function maakComposeMat() {
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uKleurTex: U.uKleurTex,
      uInktTex: U.uInktTex,
      uRes: U.uRes,
      uDpr: U.uDpr,
      uInktKleur: U.uInktKleur,
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = position.xy * 0.5 + 0.5;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uKleurTex;
      uniform sampler2D uInktTex;
      uniform vec2 uRes;
      uniform float uDpr;
      uniform vec3 uInktKleur;
      varying vec2 vUv;

      vec3 octDecode(vec2 f) {
        f = f * 2.0 - 1.0;
        vec3 n = vec3(f.x, f.y, 1.0 - abs(f.x) - abs(f.y));
        if (n.z < 0.0) {
          vec2 s = vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0);
          n.xy = (1.0 - abs(n.yx)) * s;
        }
        return normalize(n);
      }

      vec3 sampleInktPixel(vec2 uv, vec2 stap) {
        vec3 kleur = texture2D(uKleurTex, uv).rgb;
        vec4 c = texture2D(uInktTex, uv);
        vec4 r = texture2D(uInktTex, uv + vec2(stap.x, 0.0));
        vec4 b = texture2D(uInktTex, uv + vec2(0.0, stap.y));

        float dC = c.a, dR = r.a, dB = b.a;
        float idC = c.b * 32.0, idR = r.b * 32.0, idB = b.b * 32.0;

        float dDiff = max(abs(dC - dR), abs(dC - dB));
        float randDiep = smoothstep(0.017, 0.032, dDiff);

        float idDiff = max(abs(idC - idR), abs(idC - idB));
        float randId = step(0.45, idDiff);

        float randNorm = 0.0;
        if (dC < 0.99 && dR < 0.99 && dB < 0.99) {
          vec3 nC = octDecode(c.rg);
          vec3 nR = octDecode(r.rg);
          vec3 nB = octDecode(b.rg);
          float dotMin = min(dot(nC, nR), dot(nC, nB));
          randNorm = smoothstep(0.72, 0.48, dotMin);
        }

        float lijn = clamp(max(max(randDiep, randId * 0.92), randNorm * 0.88), 0.0, 1.0);

        float dMin = min(dC, min(dR, dB));
        float distM = exp2(dMin * 7.5) - 1.0;
        float afstandFade = mix(0.94, 0.24, smoothstep(55.0, 155.0, distM));
        bool isGroen = (abs(idC - 2.0) < 0.4 || abs(idC - 8.0) < 0.4);
        if (isGroen) afstandFade *= mix(1.0, 0.65, smoothstep(42.0, 110.0, distM));

        return mix(kleur, uInktKleur, lijn * afstandFade);
      }

      void main() {
        // 2x2 subpixel supersampling voor gladde, drukwerk-waardige kroontjespen-lijnen zonder trappetjes
        vec2 texel = 1.0 / uRes;
        vec2 stap = max(1.0, uDpr * 0.62) * texel;
        vec2 o = 0.5 * texel;
        vec3 s0 = sampleInktPixel(vUv + vec2(-o.x, -o.y), stap);
        vec3 s1 = sampleInktPixel(vUv + vec2( o.x, -o.y), stap);
        vec3 s2 = sampleInktPixel(vUv + vec2(-o.x,  o.y), stap);
        vec3 s3 = sampleInktPixel(vUv + vec2( o.x,  o.y), stap);
        gl_FragColor = vec4((s0 + s1 + s2 + s3) * 0.25, 1.0);
      }
    `,
  });
}

// ---- Geometrie-helpers: filter low-poly poppetjes (uit romp ÉN vlak!), herstel Bistrot Chapeau, splits rode 911 ----
const VOETGANGERS = [
  [-29.1, 13.5], [-16.6, 21.8], [-11.5, 15.6], [-21.0, 29.8],
  [-3.8, 25.0], [11.2, 13.0], [-14.0, 25.4], [-5.2, 22.4],
  [-30.2, 22.8], [-12.2, 18.2], [-22.4, 21.0],
];

function isVoetganger(x, y, z) {
  if (y > 2.2) return false;
  for (const [vx, vz] of VOETGANGERS) {
    if (Math.hypot(x - vx, z - vz) < 1.55) return true;
  }
  return false;
}

function schoonVlak(vPos, vVak, id) {
  const nPos = [], nVak = [];
  for (let i = 0; i < vPos.length; i += 9) {
    const vi = (i / 3) * 2;
    const sl = vVak[vi];
    const x = (vPos[i] + vPos[i + 3] + vPos[i + 6]) / 3;
    const y = (vPos[i + 1] + vPos[i + 4] + vPos[i + 7]) / 3;
    const z = (vPos[i + 2] + vPos[i + 5] + vPos[i + 8]) / 3;
    if (sl === id.figuur) continue;
    // Filter eventuele 3D-voetgangers op grondniveau weg zonder de stoep/straat zelf weg te halen
    if (y > 0.14 && y < 2.05 && sl !== id.straat && sl !== id.stoep && sl !== id.gazon && sl !== id.erf && isVoetganger(x, y, z)) continue;
    for (let k = 0; k < 9; k++) nPos.push(vPos[i + k]);
    for (let k = 0; k < 6; k++) nVak.push(vVak[vi + k]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nPos), 3));
  g.setAttribute('vak', new THREE.BufferAttribute(new Uint8Array(nVak), 2));
  return g;
}

function bouwChapeauGeometrie(id) {
  const vPos = [], vVak = [];
  const tri = (a, b, c, slot) => { vPos.push(...a, ...b, ...c); vVak.push(slot, 1, slot, 1, slot, 1); };
  const quad = (a, b, c, d, slot) => { tri(a, b, c, slot); tri(a, c, d, slot); };

  const xW = -41.40, xO = -31.58, zN = 10.72, zZ = 17.60;
  const y0 = 0.08, yG = 4.12, yNok = 9.18, zNok = 14.15, xNok = -37.28;
  const brick = id.baksteen_rood >= 0 ? id.baksteen_rood : 15;
  const dak = id.dak_lei >= 0 ? id.dak_lei : 21;
  const ruit = id.ruit_aan >= 0 ? id.ruit_aan : id.ruit_donker;
  const kozijn = id.kozijn_wit >= 0 ? id.kozijn_wit : 33;

  // Noord- en westgevel + 2 bovenramen
  quad([xW, y0, zN], [xO, y0, zN], [xO, yG + 0.06, zN], [xW, yG + 0.06, zN], brick);
  quad([xW, y0, zZ], [xW, y0, zN], [xW, yG + 0.06, zN], [xW, yG + 0.06, zZ], brick);
  tri([xW, yG, zZ], [xW, yG, zN], [xW, yNok, zNok], brick);
  for (const rz of [12.55, 15.65]) {
    const rw = 0.56, ry0 = 4.65, ry1 = 6.05;
    quad([xW - 0.04, ry0 - 0.07, rz + rw + 0.07], [xW - 0.04, ry0 - 0.07, rz - rw - 0.07],
      [xW - 0.04, ry1 + 0.07, rz - rw - 0.07], [xW - 0.04, ry1 + 0.07, rz + rw + 0.07], kozijn);
    quad([xW - 0.06, ry0, rz + rw], [xW - 0.06, ry0, rz - rw],
      [xW - 0.06, ry1, rz - rw], [xW - 0.06, ry1, rz + rw], ruit);
  }
  // Hoofdkap + zuidelijke dwarskap
  const xWl = xW - 0.18, xOl = xO + 0.18, zNl = zN - 0.22, zZl = zZ + 0.20, yGl = yG - 0.06;
  const rW = [xWl, yNok + 0.05, zNok], rO = [xOl, yNok + 0.05, zNok];
  const rK = [xNok, yNok + 0.05, zNok], rZ = [xNok, yNok + 0.08, zZl];
  const gNW = [xWl, yGl, zNl], gNO = [xOl, yGl, zNl], gZW = [xWl, yGl, zZl], gZO = [xOl, yGl, zZl];
  const gKV = [-33.05, yGl, zZl];
  quad(gNW, gNO, rO, rW, dak);
  quad(gKV, gZO, rO, rK, dak);
  tri(rZ, rK, gKV, dak);
  tri(rZ, gZW, rK, dak);
  tri(rW, gZW, rK, dak);
  // Schoorsteen
  const sx0 = -35.65, sx1 = -34.85, sz0 = 13.80, sz1 = 14.50, sy0 = 8.40, sy1 = 10.25;
  quad([sx0, sy0, sz0], [sx1, sy0, sz0], [sx1, sy1, sz0], [sx0, sy1, sz0], brick);
  quad([sx1, sy0, sz1], [sx0, sy0, sz1], [sx0, sy1, sz1], [sx1, sy1, sz1], brick);
  quad([sx0, sy0, sz1], [sx0, sy0, sz0], [sx0, sy1, sz0], [sx0, sy1, sz1], brick);
  quad([sx1, sy0, sz0], [sx1, sy0, sz1], [sx1, sy1, sz1], [sx1, sy1, sz0], brick);
  quad([sx0, sy1, sz0], [sx1, sy1, sz0], [sx1, sy1, sz1], [sx0, sy1, sz1], dak);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vPos), 3));
  g.setAttribute('vak', new THREE.BufferAttribute(new Uint8Array(vVak), 2));
  return g;
}

function splitsRompEnPorsche(rPos, rNor, rVak, id) {
  const sPos = [], sNor = [], sVak = [];
  const pPos = [], pNor = [], pVak = [];
  const inBox = (x, y, z) => x > -27.32 && x < -24.35 && z > 19.55 && z < 24.05 && y > 0.02 && y < 1.85;
  const cx = -25.765, cz = 21.728, yOff = 0.02;
  const fx = -0.338, fz = 0.941;
  const rx = 0.941, rz = 0.338;

  for (let i = 0; i < rPos.length; i += 9) {
    const vi = (i / 3) * 2;
    const sl = rVak[vi];
    const x = (rPos[i] + rPos[i + 3] + rPos[i + 6]) / 3;
    const y = (rPos[i + 1] + rPos[i + 4] + rPos[i + 7]) / 3;
    const z = (rPos[i + 2] + rPos[i + 5] + rPos[i + 8]) / 3;

    if (sl === id.figuur || isVoetganger(x, y, z)) continue;

    if (inBox(x, y, z)) {
      if (y - yOff > 1.33) continue; // radio-antenne weglaten voor strak silhouet
      for (let v = 0; v < 3; v++) {
        const k = i + v * 3;
        const dx = rPos[k] - cx, dy = rPos[k + 1] - yOff, dz = rPos[k + 2] - cz;
        pPos.push(dx * rx + dz * rz, dy, dx * fx + dz * fz);
        const nx = rNor[k], ny = rNor[k + 1], nz = rNor[k + 2];
        pNor.push(
          Math.max(-127, Math.min(127, Math.round(nx * rx + nz * rz))),
          ny,
          Math.max(-127, Math.min(127, Math.round(nx * fx + nz * fz))),
        );
      }
      for (let k = 0; k < 6; k++) pVak.push(rVak[vi + k]);
    } else {
      for (let k = 0; k < 9; k++) { sPos.push(rPos[i + k]); sNor.push(rNor[i + k]); }
      for (let k = 0; k < 6; k++) sVak.push(rVak[vi + k]);
    }
  }

  const maakGeo = (pos, nor, vak) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nor), 3, true));
    g.setAttribute('vak', new THREE.BufferAttribute(new Uint8Array(vak), 2));
    return g;
  };
  return {
    statischGeo: maakGeo(sPos, sNor, sVak),
    porscheGeo: maakGeo(pPos, pNor, pVak),
  };
}

// ---- Minimalistische Hergé-zwaluwen hoog in de hemel ----
function bouwZwaluwen() {
  const groep = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x1f1a17, side: THREE.DoubleSide });
  const vGeo = new THREE.BufferGeometry();
  vGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0.20,  0.58, 0.08, -0.14,  0, 0, -0.06,
  ], 3));
  const lijst = [];
  for (let i = 0; i < 5; i++) {
    const v = new THREE.Group();
    const l = new THREE.Mesh(vGeo, mat);
    const r = new THREE.Mesh(vGeo, mat);
    r.scale.x = -1;
    v.add(l, r);
    groep.add(v);
    lijst.push({ v, l, r, fase: i * 1.35, rX: 22 + i * 5, rZ: 18 + i * 4, y: 15.5 + (i % 3) * 2.4 });
  }
  return {
    groep,
    update(sec) {
      for (const it of lijst) {
        const a = sec * 0.20 + it.fase;
        it.v.position.set(-4 + Math.cos(a) * it.rX, it.y + Math.sin(a * 2) * 0.9, 10 + Math.sin(a) * it.rZ);
        it.v.rotation.y = Math.atan2(-Math.sin(a) * it.rX, Math.cos(a) * it.rZ);
        const slag = Math.sin(sec * 7.2 + it.fase * 2.8) * 0.36;
        it.l.rotation.z = slag;
        it.r.rotation.z = -slag;
      }
    },
  };
}

// ---- Route voor de rode 911 door het dorp ----
const PORSCHE_ROUTE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-44.0, 0.0, 50.0),
  new THREE.Vector3(-34.0, 0.0, 41.5),
  new THREE.Vector3(-24.5, 0.0, 31.5),
  new THREE.Vector3(-15.5, 0.0, 28.5),
  new THREE.Vector3(-6.0, 0.0, 27.5),
  new THREE.Vector3(2.5, 0.0, 22.0),
  new THREE.Vector3(11.0, 0.0, 14.8),
  new THREE.Vector3(19.0, 0.0, 9.0),
  new THREE.Vector3(25.6, 0.0, 4.4),
  new THREE.Vector3(25.8, 0.02, 0.4),
  new THREE.Vector3(21.2, 0.08, -1.6),
  new THREE.Vector3(17.4, 0.08, -1.60),
  new THREE.Vector3(14.9, 0.08, -1.45),
]);

let tijdStand = 'dag';
let plaatNaam = 'kruising';
let paletDag = null, paletAvond = null;
let wolken = [], wolkBasis = [], wolkTexDag = [], wolkTexAvond = [];
let maanSprite = null;
let zwaluwen = null;
let porscheKleurGroep = null, porscheInktGroep = null;
let reis = null;

function zetPorscheOp(t) {
  if (!porscheKleurGroep) return;
  const c = Math.max(0.01, Math.min(0.995, t));
  const pos = PORSCHE_ROUTE.getPointAt(c);
  const voor = PORSCHE_ROUTE.getPointAt(Math.min(1, c + 0.012));
  const hoek = Math.atan2(voor.x - pos.x, voor.z - pos.z);
  for (const g of [porscheKleurGroep, porscheInktGroep]) {
    g.position.copy(pos);
    g.rotation.y = hoek;
  }
}

function pasTijdToe(nieuweTijd) {
  tijdStand = nieuweTijd === 'avond' ? 'avond' : 'dag';
  const av = tijdStand === 'avond' ? 1.0 : 0.0;
  U.uAvond.value = av;
  U.uZon.value.copy(av > 0.5 ? ZON_AVOND : ZON_DAG);
  U.uPalet.value = av > 0.5 ? paletAvond : paletDag;
  U.uNevelKleur.value.set(av > 0.5 ? '#264d78' : '#dff0f8');
  U.uInktKleur.value.set(av > 0.5 ? '#0e1826' : '#1f1a17');
  if (kaderEl) kaderEl.style.background = av > 0.5 ? '#1b3b62' : '#92c8e8';

  wolken.forEach((w, i) => {
    w.material.map = av > 0.5 ? wolkTexAvond[i % 2] : wolkTexDag[i % 2];
    w.material.needsUpdate = true;
  });
  if (maanSprite) maanSprite.visible = av > 0.5;
  if (zwaluwen) zwaluwen.groep.visible = av < 0.5;

  for (const b of document.querySelectorAll('[data-tijd]')) {
    b.setAttribute('aria-pressed', String(b.dataset.tijd === tijdStand));
  }
  const pl = PLATEN[plaatNaam];
  if (pl && vertelTekstEl) {
    vertelTekstEl.textContent = av > 0.5 ? pl.tekstAvond : pl.tekstDag;
  }
  werkSlagKaartBij();
}

function gaNaarPlaat(naam, meteen = false) {
  const pl = PLATEN[naam];
  if (!pl) return;
  plaatNaam = naam;
  for (const b of document.querySelectorAll('[data-plaat]')) {
    b.setAttribute('aria-pressed', String(b.dataset.plaat === naam));
  }
  if (vertelBalkEl) vertelBalkEl.hidden = false;
  if (vertelTekstEl) vertelTekstEl.textContent = tijdStand === 'avond' ? pl.tekstAvond : pl.tekstDag;

  const hoek = camera.aspect < 1 ? Math.min(44, pl.hoek + 12) : pl.hoek;
  zetPorscheOp(pl.pT);
  if (meteen || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    camera.position.set(...pl.oog);
    stuur.target.set(...pl.doel);
    camera.fov = hoek;
    camera.updateProjectionMatrix();
    reis = null;
    werkSlagKaartBij();
  } else {
    reis = {
      t0: performance.now(),
      duur: 1050,
      vanOog: camera.position.clone(),
      vanDoel: stuur.target.clone(),
      vanHoek: camera.fov,
      naarOog: new THREE.Vector3(...pl.oog),
      naarDoel: new THREE.Vector3(...pl.doel),
      naarHoek: hoek,
    };
  }
}

function maat() {
  const b = doek.clientWidth, h = doek.clientHeight;
  if (!b || !h) return;
  renderer.setSize(b, h, false);
  camera.aspect = b / h;
  camera.updateProjectionMatrix();
  const px = renderer.getDrawingBufferSize(new THREE.Vector2());
  maakRenderTargets(Math.max(1, px.x), Math.max(1, px.y));
}

function renderBeeld() {
  if (!kleurRT || !inktRT) return;
  stuur.update();
  // Pass 1: zuivere platte Hergé-gouache kleur
  renderer.setRenderTarget(kleurRT);
  renderer.setClearColor(0x92c8e8, 1);
  renderer.clear();
  renderer.render(kleurScene, camera);

  // Pass 2: Screen-Space ID + Normaal + Diepte buffer (lucht = clear alpha 1.0, group 0)
  renderer.setRenderTarget(inktRT);
  renderer.setClearColor(0x808000, 1);
  renderer.clear();
  renderer.render(inktScene, camera);

  // Pass 3: Compose-quad met flinterdunne, constante Oost-Indische inktlijn naar scherm
  renderer.setRenderTarget(null);
  renderer.render(postScene, postCam);
}

async function begin() {
  const model = await (await fetch(MODEL_PAD + 'model.json')).json();
  const slots = model.slots;
  const id = Object.fromEntries(slots.map((n, i) => [n, i]));

  const [vPos, vVak, rPos, rNor, rVak] = await Promise.all([
    laad('vlak-pos.bin', Float32Array),
    laad('vlak-slot.bin', Uint8Array),
    laad('romp-pos.bin', Float32Array),
    laad('romp-normaal.bin', Int8Array),
    laad('romp-slot.bin', Uint8Array),
  ]);

  paletDag = bouwPaletRij(HERGE_DAG, slots);
  paletAvond = bouwPaletRij(HERGE_AVOND, slots);
  U.uPalet.value = paletDag;

  const { groepen, vlakNorm } = bouwGroepTabel(slots);

  // Luchtkoepel (alleen in kleurScene, niet in inktScene!)
  const koepel = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), maakLuchtMat());
  koepel.frustumCulled = false;
  koepel.renderOrder = -10;
  kleurScene.add(koepel);

  // Strakke Kuifje-stapelwolken op zichtbare hoogte bij 25° telelens
  wolkTexDag = [maakWolkTex(0, false), maakWolkTex(1, false)];
  wolkTexAvond = [maakWolkTex(0, true), maakWolkTex(1, true)];
  const wolkPlekken = [
    [-420, 92, -720, 260], [180, 118, -820, 310], [680, 96, -340, 240],
    [-720, 115, 160, 280], [460, 108, 620, 260], [-210, 128, 780, 290],
  ];
  wolkPlekken.forEach(([x, y, z, b], i) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: wolkTexDag[i % 2], depthWrite: false, fog: false }));
    sp.position.set(x, y, z);
    sp.scale.set(b, b * 300 / 768, 1);
    wolken.push(sp);
    wolkBasis.push([x, y, z]);
    kleurScene.add(sp);
  });

  // Maansikkel voor Avond
  maanSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: maakMaanTex(), depthWrite: false, fog: false }));
  maanSprite.position.set(440, 165, -960);
  maanSprite.scale.set(110, 110, 1);
  maanSprite.visible = false;
  kleurScene.add(maanSprite);

  // Zwaluwen
  zwaluwen = bouwZwaluwen();
  zwaluwen.update(0);
  kleurScene.add(zwaluwen.groep);

  // Straatlantaarn-posities voor strakke avond-lichtcirkels op de grond
  const lampen = (model.lampen || []).slice(0, 36);
  lampen.forEach((q, i) => U.uLamp.value[i].set(q[0], q[1], q[2], 3.8));
  U.uLampN.value = lampen.length;

  // Shaders voor kleur-pass en inkt-buffer-pass
  const vlakKleurMat = maakKleurShader(slots.length, id, false);
  const rompKleurMat = maakKleurShader(slots.length, id, true);
  const vlakInktMat = maakInktBufferShader(slots.length, groepen, vlakNorm, false);
  const rompInktMat = maakInktBufferShader(slots.length, groepen, vlakNorm, true);

  // Vlak-geometrie (gebouwen, daken, klinkers, ramen — zonder oude statische voetgangers!)
  const vlakGeo = schoonVlak(vPos, vVak, id);
  const vlakKleurMesh = new THREE.Mesh(vlakGeo, vlakKleurMat);
  const vlakInktMesh = new THREE.Mesh(vlakGeo, vlakInktMat);
  vlakKleurMesh.frustumCulled = vlakInktMesh.frustumCulled = false;
  kleurScene.add(vlakKleurMesh);
  inktScene.add(vlakInktMesh);

  // Bistrot Chapeau herstel
  const chapGeo = bouwChapeauGeometrie(id);
  const chapKleurMesh = new THREE.Mesh(chapGeo, vlakKleurMat);
  const chapInktMesh = new THREE.Mesh(chapGeo, vlakInktMat);
  chapKleurMesh.frustumCulled = chapInktMesh.frustumCulled = false;
  kleurScene.add(chapKleurMesh);
  inktScene.add(chapInktMesh);

  // Romp-geometrie (bomen, heggen, stammen, meubilair) + losse rode Porsche 911
  const { statischGeo, porscheGeo } = splitsRompEnPorsche(rPos, rNor, rVak, id);
  const rompKleurMesh = new THREE.Mesh(statischGeo, rompKleurMat);
  const rompInktMesh = new THREE.Mesh(statischGeo, rompInktMat);
  rompKleurMesh.frustumCulled = rompInktMesh.frustumCulled = false;
  kleurScene.add(rompKleurMesh);
  inktScene.add(rompInktMesh);

  porscheKleurGroep = new THREE.Group();
  porscheInktGroep = new THREE.Group();
  const pKleurMesh = new THREE.Mesh(porscheGeo, rompKleurMat);
  const pInktMesh = new THREE.Mesh(porscheGeo, rompInktMat);
  pKleurMesh.frustumCulled = pInktMesh.frustumCulled = false;
  porscheKleurGroep.add(pKleurMesh);
  porscheInktGroep.add(pInktMesh);
  kleurScene.add(porscheKleurGroep);
  inktScene.add(porscheInktGroep);

  slagMeshes = [vlakKleurMesh, chapKleurMesh, rompKleurMesh, pKleurMesh];

  // Post-process fullscreen quad
  const quadGeo = new THREE.BufferGeometry();
  quadGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
  quadGeo.setIndex([0, 1, 2, 2, 1, 3]);
  postScene.add(new THREE.Mesh(quadGeo, maakComposeMat()));

  maat();
  new ResizeObserver(maat).observe(doek);

  for (const b of document.querySelectorAll('[data-plaat]')) {
    b.addEventListener('click', () => gaNaarPlaat(b.dataset.plaat, false));
  }
  for (const b of document.querySelectorAll('[data-tijd]')) {
    b.addEventListener('click', () => pasTijdToe(b.dataset.tijd));
  }
  stuur.addEventListener('start', () => {
    reis = null;
    if (vertelBalkEl) vertelBalkEl.hidden = true;
  });

  // Start direct op Plaat 01 (Overdag) — tenzij ?plaat= of ?tijd= is meegegeven
  pasTijdToe(vraag.get('tijd') || 'dag');
  gaNaarPlaat(vraag.get('plaat') || 'kruising', true);

  meldingEl.hidden = true;

  // Test-API voor Playwright visuele QC
  window.toonPlaat = (naam, tijd = 'dag') => {
    pasTijdToe(tijd);
    gaNaarPlaat(naam, true);
    renderBeeld();
  };

  if (isAfdruk) {
    renderBeeld();
    return;
  }

  let beelden = 0;
  renderer.setAnimationLoop((nu) => {
    const sec = nu * 0.001;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (let i = 0; i < wolken.length; i++) {
        wolken[i].position.x = wolkBasis[i][0] + Math.sin(sec * 0.008 + i) * 32;
      }
      if (zwaluwen && zwaluwen.groep.visible) zwaluwen.update(sec);
    }
    if (reis) {
      const t = Math.min(1, (nu - reis.t0) / reis.duur);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      camera.position.lerpVectors(reis.vanOog, reis.naarOog, e);
      stuur.target.lerpVectors(reis.vanDoel, reis.naarDoel, e);
      camera.fov = reis.vanHoek + (reis.naarHoek - reis.vanHoek) * e;
      camera.updateProjectionMatrix();
      if (t >= 1) { reis = null; werkSlagKaartBij(); }
    }
    if (!reis && beelden % 25 === 0) {
      const wil = Math.min(185, Math.max(58, camera.position.distanceTo(stuur.target) * 1.15));
      if (Math.abs(wil - slagVeld) > 0.25 * slagVeld || slagMidden.distanceTo(new THREE.Vector3(stuur.target.x, 0, stuur.target.z)) > 0.3 * slagVeld) {
        werkSlagKaartBij();
      }
    }
    renderBeeld();
    beelden++;
  });
}

begin().catch((fout) => {
  meldingEl.textContent = 'Kon Blaricum niet laden: ' + fout.message;
  console.error(fout);
});
