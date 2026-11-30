// Blaricum in Film Noir Art Deco 3D — zelfstandige werkende 3D-versie.
// Geen dikke zwarte striplijnen, maar scherp chiaroscuro-licht, petrol-obsidaan schaduwen,
// geometrische gouden lichtkegels, verlichte raamprojecties, glanzend zwarte auto en goud-omrande silhouetten.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const MODEL_PAD = '../model/';
const vraag = new URLSearchParams(location.search);
const isAfdruk = vraag.has('afdruk');
const isMobiel = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 768;
const SLAGMAAT = isMobiel ? 2048 : 4096;

const doek = document.getElementById('doek');
const kaderEl = document.querySelector('.kader');
const meldingEl = document.getElementById('melding');
const plaketteTitelEl = document.getElementById('plakette-titel');
const plaketteSubEl = document.getElementById('plakette-sub');

// 4 Film Noir Art Deco camerastandpunten, exact afgestemd op het referentie-vierluik
const STANDEN = {
  erf: {
    oog: [26.8, 2.15, -1.6], doel: [11.6, 2.65, -1.1], hoek: 42,
    titel: '01 · HET ERF', sub: 'Meentweg · lantaarnkegel links, donkere kap, zwarte wagen & silhouet',
  },
  kruising: {
    oog: [-29.2, 6.4, 37.8], doel: [-5.5, 3.4, 14.2], hoek: 40,
    titel: '02 · DE KRUISING', sub: 'Centrum Blaricum · volle maan & warm oplichtende etalages',
  },
  entree: {
    oog: [14.1, 1.62, -2.55], doel: [8.4, 1.82, -0.65], hoek: 40,
    titel: '03 · DE ENTREE', sub: 'Monastic · gouden raamprojectie over de klinkers & figuur in tegenlicht',
  },
  straat: {
    oog: [11.8, 1.72, 14.4], doel: [23.8, 2.35, 0.4], hoek: 41,
    titel: '04 · DE STRAAT', sub: 'Meentweg · witte gevel, scherpe lantaarnkegel, lichtcirkel & koppel',
  },
};

const renderer = new THREE.WebGLRenderer({
  canvas: doek,
  antialias: !isMobiel,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: isAfdruk,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobiel ? 1.5 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.14, 4000);
const stuur = new OrbitControls(camera, doek);
stuur.enableDamping = true;
stuur.dampingFactor = 0.075;
stuur.maxPolarAngle = Math.PI * 0.495;
stuur.minDistance = 2.5;
stuur.maxDistance = 190;

const laad = async (naam, Soort) => {
  const r = await fetch(MODEL_PAD + naam);
  if (!r.ok) throw new Error(`${naam} niet gevonden (${r.status})`);
  return new Soort(await r.arrayBuffer());
};

// Oude low-poly Blender-voetgangers die we uit het ruwe model filteren
const VOETGANGERS = [
  [-29.1, 13.5], [-16.6, 21.8], [-11.5, 15.6], [-21.0, 29.8],
  [-3.8, 25.0], [11.2, 13.0], [-14.0, 25.4], [-5.2, 22.4],
];

// Volle maan rechtsboven in het centrumbeeld (paneel 2!) + strijkend petrol-maanlicht voor rijk chiaroscuro
const MAAN_DIR = new THREE.Vector3(0.84, 0.25, -0.48).normalize();
const SCHADUW_LICHT = new THREE.Vector3(-0.34, 0.56, 0.75).normalize();

const UNIFORMS = {
  uZon: { value: SCHADUW_LICHT.clone() },
  uMaanDir: { value: MAAN_DIR.clone() },
  uLichtMat: { value: new THREE.Matrix4() },
  uSlagKaart: { value: null },
  uSlag: { value: 1.0 },
  uNevel: { value: new THREE.Color(0x0b1a23) },
  uLamp: { value: Array.from({ length: 40 }, () => new THREE.Vector4()) },
  uLampN: { value: 0 },
  uKopPos: { value: new THREE.Vector3(16.1, 0.65, -1.2) },
  uKopDir: { value: new THREE.Vector3(0.84, -0.06, 0.54).normalize() },
};

// ---- 1. Schaduwkaart (4096px) voor vlijmscherpe Art Deco slagschaduwen -------------------------
const slagTarget = new THREE.WebGLRenderTarget(SLAGMAAT, SLAGMAAT, {
  minFilter: THREE.NearestFilter,
  magFilter: THREE.NearestFilter,
  depthTexture: new THREE.DepthTexture(SLAGMAAT, SLAGMAAT, THREE.UnsignedIntType),
});
const slagCam = new THREE.OrthographicCamera(-95, 95, 95, -95, 1, 340);
const slagMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
let slagMeshes = [];
let slagMidden = new THREE.Vector3(0, 0, 0);
let slagVeld = 95;

function werkSlagKaartBij() {
  if (!slagMeshes.length) return;
  const t = stuur.target;
  slagMidden.set(t.x, 0, t.z);
  slagVeld = Math.min(180, Math.max(55, camera.position.distanceTo(t) * 1.35));
  slagCam.left = -slagVeld; slagCam.right = slagVeld;
  slagCam.top = slagVeld; slagCam.bottom = -slagVeld;
  slagCam.position.copy(slagMidden).addScaledVector(SCHADUW_LICHT, 150);
  slagCam.lookAt(slagMidden);
  slagCam.updateMatrixWorld();
  slagCam.updateProjectionMatrix();
  UNIFORMS.uLichtMat.value.multiplyMatrices(slagCam.projectionMatrix, slagCam.matrixWorldInverse);
  UNIFORMS.uSlagKaart.value = slagTarget.depthTexture;

  const oud = scene.overrideMaterial;
  const zicht = [];
  scene.traverse((o) => {
    if (o.isMesh && !slagMeshes.includes(o) && o.visible) {
      zicht.push(o);
      o.visible = false;
    }
  });
  scene.overrideMaterial = slagMat;
  renderer.setRenderTarget(slagTarget);
  renderer.clear();
  renderer.render(scene, slagCam);
  renderer.setRenderTarget(null);
  scene.overrideMaterial = oud;
  for (const o of zicht) o.visible = true;
}

// ---- 2. Art Deco Film Noir Luchtkoepel met volle maan & gestileerde wolkenbanden --------------
function bouwDecoLucht() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uMaanDir: UNIFORMS.uMaanDir,
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: `
      uniform vec3 uMaanDir;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        // Diep petrol-teal Art Deco nachtverloop
        vec3 laag = vec3(0.115, 0.215, 0.245);
        vec3 mid  = vec3(0.048, 0.112, 0.148);
        vec3 hoog = vec3(0.018, 0.045, 0.072);
        vec3 col = mix(laag, mid, smoothstep(0.0, 0.24, h));
        col = mix(col, hoog, smoothstep(0.20, 0.72, h));

        // Subtiele gestileerde horizontale Art Deco wolkenbanden laag boven de horizon
        float az = atan(d.z, d.x);
        float w1 = sin(az * 3.0 + 0.8) * 0.016 + sin(az * 7.0) * 0.008;
        float band1 = smoothstep(0.12 + w1, 0.145 + w1, h) * (1.0 - smoothstep(0.165 + w1, 0.195 + w1, h));
        float band2 = smoothstep(0.23 - w1, 0.248 - w1, h) * (1.0 - smoothstep(0.265 - w1, 0.29 - w1, h));
        col = mix(col, vec3(0.14, 0.25, 0.28), (band1 * 0.34 + band2 * 0.22));

        // Fijne subtiele nachtsterren hoog in de koepel
        if (h > 0.16) {
          vec2 cel = floor(vec2(az * 46.0, h * 110.0));
          vec2 f = fract(vec2(az * 46.0, h * 110.0)) - 0.5;
          float rnd = hash(cel);
          if (rnd > 0.986) {
            float ster = smoothstep(0.22, 0.04, length(f)) * smoothstep(0.16, 0.34, h);
            col += vec3(0.85, 0.88, 0.82) * ster * 0.55;
          }
        }

        // Stralende Art Deco volle maan met zachte concentrische halo-ringen (paneel 2)
        float md = dot(d, normalize(uMaanDir));
        float hoek = acos(clamp(md, -1.0, 1.0));
        float schijf = smoothstep(0.026, 0.021, hoek);
        float ring1  = smoothstep(0.075, 0.022, hoek) * 0.38;
        float ring2  = smoothstep(0.22, 0.03, hoek) * 0.16;
        col += vec3(0.96, 0.88, 0.70) * ring2;
        col += vec3(0.98, 0.92, 0.76) * ring1;
        col = mix(col, vec3(0.99, 0.95, 0.84), schijf);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 28), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

// ---- 3. Art Deco Film Noir Hoofdshader (architectuur, klinkers, lichtkegels & raamprojecties) --
const DECO_GLSL_HELPERS = `
  uniform sampler2D uSlagKaart;
  uniform mat4 uLichtMat;
  uniform vec3 uZon;
  uniform vec3 uMaanDir;
  uniform float uSlag;
  uniform vec3 uNevel;
  uniform vec4 uLamp[40];
  uniform int uLampN;
  uniform vec3 uKopPos;
  uniform vec3 uKopDir;

  float decoHash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float decoRuis(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(decoHash(i), decoHash(i + vec3(1,0,0)), f.x), mix(decoHash(i + vec3(0,1,0)), decoHash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(decoHash(i + vec3(0,0,1)), decoHash(i + vec3(1,0,1)), f.x), mix(decoHash(i + vec3(0,1,1)), decoHash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }
  float decoSlag(vec3 p, vec3 n) {
    if (uSlag < 0.5) return 0.0;
    vec4 l = uLichtMat * vec4(p + n * 0.06, 1.0);
    vec3 s = l.xyz / l.w * 0.5 + 0.5;
    if (s.x <= 0.0 || s.x >= 1.0 || s.y <= 0.0 || s.y >= 1.0 || s.z >= 1.0) return 0.0;
    float t = 1.25 / ${SLAGMAAT}.0;
    float som = 0.0;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++)
      som += step(texture2D(uSlagKaart, s.xy + vec2(float(i), float(j)) * t).r + 0.00024, s.z);
    return som / 9.0;
  }

  // Berekent: x = scherp begrensde gouden vloercirkel, y = zachte warme gevel-/omgevingsgloed
  vec2 decoLampLicht(vec3 p, vec3 n) {
    float cirkel = 0.0;
    float wand = 0.0;
    for (int i = 0; i < 40; i++) {
      if (i >= uLampN) break;
      vec4 lp = uLamp[i];
      float dXZ = length(p.xz - lp.xz);
      float dy = lp.y - p.y;
      if (dy < -1.2 || dXZ > lp.w * 2.15) continue;

      if (n.y > 0.72) {
        // Vlijmscherpe Art Deco gouden lichtcirkel recht onder elke straatlantaarn (paneel 1 & 4!)
        float rCirkel = lp.w * 0.72;
        float kern = smoothstep(rCirkel + 0.16, rCirkel - 0.10, dXZ);
        float zacht = smoothstep(lp.w * 1.45, rCirkel * 0.65, dXZ) * 0.24;
        float rand = 1.0 - 0.20 * clamp(dXZ / max(rCirkel, 0.1), 0.0, 1.0);
        cirkel = max(cirkel, kern * rand);
        wand = max(wand, zacht);
      } else {
        // Warme verticale kegelgloed op bakstenen en stucgevels naast de lantaarn
        vec3 naarLamp = lp.xyz - p;
        float dist = length(naarLamp);
        vec3 dir = naarLamp / max(dist, 0.001);
        float gericht = smoothstep(-0.08, 0.45, dot(n, dir));
        float hoogteVal = smoothstep(-0.3, 1.2, dy + 0.6) * smoothstep(lp.w * 1.85, 0.3, dXZ);
        wand = max(wand, gericht * hoogteVal * 0.92);
      }
    }

    // Twin Art Deco koplampbundels van de geparkeerde wagen over het donkere grind op het Monastic-erf
    vec3 rel = p - uKopPos;
    float voor = dot(rel, uKopDir);
    if (voor > 0.1 && voor < 10.5 && p.y < 1.8) {
      vec3 zij = rel - uKopDir * voor;
      float breed = length(zij.xz);
      float bundel = smoothstep(0.75 + voor * 0.30, 0.18 + voor * 0.06, breed) * smoothstep(10.5, 0.8, voor);
      if (n.y > 0.65) cirkel = max(cirkel, bundel * 0.72);
      else wand = max(wand, bundel * 0.48);
    }

    return vec2(clamp(cirkel, 0.0, 1.0), clamp(wand, 0.0, 1.0));
  }

  // Paneel 3 effect: vlijmscherpe gouden raamprojectie over het erf én diagonale lichtdriehoeken op Monastic's gevel!
  vec2 monasticRaamProjectie(vec3 p, vec3 n) {
    // Gevelvlak van Monastic nabij de entree / openslaande deuren: normaal ~ (+0.837, 0, -0.547)
    vec2 orig = vec2(9.15, -0.88);
    vec2 fn = normalize(vec2(0.837, -0.547));
    vec2 ft = vec2(fn.y, -fn.x); // langs de gevel
    vec2 d = p.xz - orig;
    float voor = dot(d, fn);
    float langs = dot(d, ft);

    float vloerRaster = 0.0;
    float gevelWig = 0.0;

    // 1. Scherpe gouden raamvakken op het erf (paneel 3 onderaan!)
    if (n.y > 0.72 && p.y < 0.38 && voor > -0.2 && voor < 5.6 && abs(langs) < 3.4) {
      float spreid = 1.0 + voor * 0.14;
      float u = langs / spreid;
      float v = voor;
      // 3 verticale lichtbanen (links smal raam, brede dubbele deur, rechts zijraam) met scherpe donkere roeden
      float hoofdRaam = smoothstep(1.85, 1.76, abs(u));
      float vRoede1 = 1.0 - smoothstep(0.05, 0.09, abs(abs(u) - 0.62));
      float vRoede2 = 1.0 - smoothstep(0.04, 0.08, abs(u));
      float hRoede1 = 1.0 - smoothstep(0.05, 0.09, abs(v - 1.35));
      float hRoede2 = 1.0 - smoothstep(0.05, 0.09, abs(v - 2.65));
      float hRoede3 = 1.0 - smoothstep(0.05, 0.09, abs(v - 3.95));
      float kader = hoofdRaam * smoothstep(5.4, 3.6, v) * smoothstep(-0.15, 0.18, v);
      float roeden = clamp(vRoede1 + vRoede2 * 0.72 + hRoede1 + hRoede2 + hRoede3, 0.0, 1.0);
      vloerRaster = kader * (1.0 - roeden * 0.88);
    }

    // 2. Diagonale gouden lichtdriehoeken op het donkere baksteen naast de verlichte ramen (paneel 3!)
    if (abs(n.y) < 0.4 && voor > -0.8 && voor < 0.8 && p.y > 0.1 && p.y < 3.45 && abs(langs) > 1.35 && abs(langs) < 3.6) {
      float afstandUitRaam = abs(langs) - 1.35;
      float maxBreed = mix(1.95, 0.15, clamp((p.y - 0.15) / 2.95, 0.0, 1.0));
      float wig = smoothstep(maxBreed + 0.08, maxBreed - 0.06, afstandUitRaam) * smoothstep(3.25, 2.75, p.y);
      gevelWig = wig * (1.0 - 0.35 * afstandUitRaam / max(maxBreed, 0.2));
    }

    return vec2(vloerRaster, gevelWig);
  }
`;

function bouwDecoBasisPalet(aantal, id) {
  // Elk paletvak krijgt een streng Art Deco Film Noir kleurenpaar: [maanverlicht, diepe schaduw]
  const data = new Float32Array(aantal * 6);
  const zet = (slot, lichtHex, schaduwHex) => {
    if (slot === undefined || slot < 0 || slot >= aantal) return;
    const c1 = new THREE.Color(lichtHex);
    const c2 = new THREE.Color(schaduwHex);
    data[slot * 6 + 0] = c1.r; data[slot * 6 + 1] = c1.g; data[slot * 6 + 2] = c1.b;
    data[slot * 6 + 3] = c2.r; data[slot * 6 + 4] = c2.g; data[slot * 6 + 5] = c2.b;
  };
  // Standaard rijk nachtelijk petrol-leisteen (leesbare vormen in maanlicht, diepe schaduw)
  for (let i = 0; i < aantal; i++) zet(i, 0x243944, 0x0e1a22);

  // Grond & straten: donker middernacht-leigrijs/petrol (licht spectaculair goud op onder lantaarns!)
  zet(id.ondergrond, 0x112028, 0x081118);
  zet(id.straat, 0x223640, 0x101d26);
  zet(id.parkeervak, 0x1f313b, 0x0e1a22);
  zet(id.stoep, 0x2d434e, 0x15242d);
  zet(id.erf, 0x283c46, 0x122029);
  zet(id.grind, 0x2a3e48, 0x13222b);
  zet(id.tuinpad, 0x2c404b, 0x15242d);
  zet(id.markering, 0x6f8b94, 0x2a3e47);

  // Groen, hagen & bomen: fluwelig zwart-petrol silhouet met leesbare zilver-teal maanglans
  zet(id.gazon, 0x122629, 0x081317);
  zet(id.border, 0x102225, 0x071115);
  zet(id.berm, 0x14282b, 0x091519);
  zet(id.haag, 0x0e2024, 0x061014);
  zet(id.bos, 0x0b181d, 0x050c10);
  zet(id.blad_a, 0x132b30, 0x071419);
  zet(id.blad_b, 0x10252a, 0x061116);
  zet(id.blad_c, 0x173238, 0x08171c);
  zet(id.stam, 0x17232a, 0x091116);
  zet(id.kei, 0x344a54, 0x14222a);

  // Gevels: rijke sepia-leisteen bakstenen + koel maanverlicht zilver-stuc (paneel 4!)
  zet(id.baksteen_rood, 0x354247, 0x152128);
  zet(id.baksteen_bruin, 0x2d393e, 0x121c23);
  zet(id.baksteen_geel, 0x414e52, 0x19252c);
  zet(id.pleister, 0x688690, 0x1e323c);
  zet(id.kalkwit, 0x76949e, 0x243944);
  zet(id.zwarthout, 0x142028, 0x081016);
  zet(id.hout, 0x2a363d, 0x111a20);
  zet(id.deur, 0x1c2d38, 0x0b151d);
  zet(id.kozijn_wit, 0x7a969e, 0x283d47);
  zet(id.kozijn_zwart, 0x101c24, 0x060d13);

  // Daken: diep glanzend nachtblauw leisteen met leesbare dakranden
  for (const d of ['dak_lei', 'dak_grijs', 'dak_oranje', 'dak_riet', 'dak_antraciet', 'dak_grind', 'dak_terracotta', 'dak_bruinrood', 'dak_koper']) {
    zet(id[d], 0x203540, 0x0c1821);
  }
  zet(id.zink, 0x425c67, 0x192831);
  zet(id.metaal, 0x4f6a75, 0x1d2e38);
  zet(id.wit, 0x76929b, 0x263b45);
  zet(id.zwart, 0x0d171f, 0x050b10);

  // Glas & verlichte ramen (goudgeel in shader verder opgelicht)
  zet(id.ruit_donker, 0x0b161f, 0x04090e);
  zet(id.ruit_licht, 0x162936, 0x07121a);
  zet(id.ruit_aan, 0xf8d274, 0xd49a3c);
  zet(id.raamlicht, 0xf8d274, 0xd49a3c);
  zet(id.ruit_kantoor, 0xf4c868, 0xc98f34);

  // Auto's: glanzend obsidaan-zwart
  zet(id.autolak, 0x0c161e, 0x03070b);
  zet(id.porsche, 0x0a141c, 0x03060a);
  zet(id.autoraam, 0x1a2f3c, 0x060f16);
  zet(id.autowiel, 0x070c10, 0x020407);
  return data;
}

function maakArtDecoShader(aantal, paletData, id, heeftNormaalAttr = false) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...UNIFORMS,
      uPalet: { value: paletData },
    },
    vertexShader: `
      attribute vec2 vak;
      varying vec3 vP;
      varying vec3 vN;
      varying float vSlot;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vP = wp.xyz;
        ${heeftNormaalAttr ? 'vN = normalize(mat3(modelMatrix) * normal);' : 'vN = vec3(0.0, 1.0, 0.0);'}
        vSlot = vak.x;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uPalet[${aantal * 2}];
      varying vec3 vP;
      varying vec3 vN;
      varying float vSlot;
      ${DECO_GLSL_HELPERS}

      void main() {
        int s = int(vSlot + 0.5);
        vec3 n = ${heeftNormaalAttr ? 'normalize(vN)' : 'normalize(cross(dFdx(vP), dFdy(vP)))'};
        if (!gl_FrontFacing) n = -n;
        vec3 V = normalize(cameraPosition - vP);

        vec3 kLicht = uPalet[s * 2];
        vec3 kSchad = uPalet[s * 2 + 1];

        bool isBaksteen = (s == ${id.baksteen_rood} || s == ${id.baksteen_bruin} || s == ${id.baksteen_geel});
        bool isDak = (s >= ${id.dak_lei} && s <= ${id.dak_koper});
        bool isGroen = (s == ${id.haag} || s == ${id.blad_a} || s == ${id.blad_b} || s == ${id.blad_c} || s == ${id.bos});
        bool isWeg = (s == ${id.straat} || s == ${id.parkeervak} || s == ${id.stoep} || s == ${id.erf} || s == ${id.grind});
        bool isRuit = (s == ${id.ruit_donker} || s == ${id.ruit_licht} || s == ${id.ruit_aan} || s == ${id.raamlicht} || s == ${id.ruit_kantoor});
        bool isBrandRuit = (s == ${id.ruit_aan} || s == ${id.raamlicht} || s == ${id.ruit_kantoor});
        bool isAuto = (s == ${id.porsche} || s == ${id.autolak});

        // 1. Scherp Art Deco chiaroscuro (maanrichting + 4096px slagschaduwkaart)
        float ndl = dot(n, normalize(uZon));
        float maanBelicht = smoothstep(-0.06, 0.28, ndl);
        float slag = decoSlag(vP, n);
        float bel = maanBelicht * (1.0 - slag * 0.86);

        vec3 k = mix(kSchad, kLicht, bel);

        // 2. Verfijnde Art Deco architectuurtexturen (zonder drukke strip-inktlijnen!)
        if (isBaksteen && abs(n.y) < 0.5) {
          // Strakke horizontale baksteenlagen (paneel 3: zichtbaar zodra het gouden licht erop valt!)
          float u = abs(n.x) > abs(n.z) ? vP.z : vP.x;
          float rij = floor(vP.y * 12.5);
          float bu = fract(u * 4.2 + mod(rij, 2.0) * 0.5);
          float bv = fract(vP.y * 12.5);
          float voeg = (1.0 - smoothstep(0.0, 0.11, bv)) + (1.0 - smoothstep(0.0, 0.06, bu)) * 0.7;
          float steenTint = 0.90 + 0.20 * decoHash(vec3(floor(u * 4.2), rij, 3.0));
          k = k * steenTint * (1.0 - clamp(voeg, 0.0, 1.0) * 0.36);
        } else if (isWeg && n.y > 0.75) {
          // Fijn donker klinker-/grindpatroon met subtiele lithografie-korrel
          float rotU = (vP.x + vP.z) * 2.6;
          float rotV = (vP.x - vP.z) * 2.6;
          float klink = (1.0 - smoothstep(0.0, 0.09, fract(rotU))) + (1.0 - smoothstep(0.0, 0.09, fract(rotV * 2.0)));
          float korrel = decoRuis(vP * 7.5);
          k *= (0.90 + 0.18 * korrel) * (1.0 - clamp(klink, 0.0, 1.0) * 0.16);
        } else if (isDak && n.y > 0.2) {
          // Strakke dakpannen + koele zilver-teal maanglans over het dakvlak
          float pan = 1.0 - smoothstep(0.0, 0.10, fract(vP.y * 4.8));
          k *= (1.0 - pan * 0.24);
          vec3 H = normalize(normalize(uMaanDir) + V);
          float spec = pow(max(dot(n, H), 0.0), 22.0);
          k += vec3(0.24, 0.36, 0.42) * spec * (1.0 - slag) * 0.55;
        }

        // 3. Art Deco zilver-teal Fresnel randlicht (definieert vormen messcherp zonder zwarte cartoon-omtrek!)
        float fresnel = pow(1.0 - max(dot(n, V), 0.0), 3.2);
        if (isGroen) {
          // Bomen & hagen: fluwelig obsidaan silhouet met koele maanglans op de kruin
          float kruin = smoothstep(0.15, 0.75, dot(n, normalize(uMaanDir))) * (1.0 - slag * 0.7);
          k = mix(k, vec3(0.14, 0.26, 0.30), kruin * 0.45 + fresnel * 0.14);
        } else if (isAuto) {
          // Glanzend obsidaan-zwarte lak met chroom/zilver-teal randreflecties (paneel 1 & 2!)
          vec3 H = normalize(normalize(uMaanDir) + V);
          float lakSpec = pow(max(dot(n, H), 0.0), 36.0);
          k = mix(vec3(0.025, 0.048, 0.068), vec3(0.10, 0.18, 0.24), bel * 0.55);
          k += vec3(0.45, 0.62, 0.68) * (fresnel * 0.55 + lakSpec * 0.85);
        } else if (!isRuit && !isWeg) {
          k += vec3(0.16, 0.27, 0.32) * fresnel * (0.20 + 0.30 * maanBelicht);
        }

        // 4. Stralende Art Deco ramen (Monastic dakkapellen + openslaande deuren én dorpsetalages warm goud!)
        bool isMonastic = (vP.x > 0.5 && vP.x < 16.5 && vP.z > -9.5 && vP.z < 9.5);
        bool isMonasticDakkapel = isMonastic && vP.y > 4.2 && vP.y < 8.8;
        bool isMonasticEntree = isMonastic && vP.x > 5.0 && vP.x < 12.2 && vP.z > -3.4 && vP.z < 3.4 && vP.y < 3.55;
        bool ruitGloeit = isRuit && (isBrandRuit || isMonasticDakkapel || isMonasticEntree);

        if (isRuit) {
          if (ruitGloeit) {
            // Warme Art Deco honing-naar-ivoorgoud verloop binnen elk raam + fijne donkere roeden
            float vGrad = smoothstep(0.4, 3.2, mod(vP.y, 3.6));
            vec3 goud = mix(vec3(0.95, 0.70, 0.30), vec3(1.00, 0.90, 0.62), 0.45 + 0.40 * vGrad);
            float diag = abs(sin((vP.x + vP.z) * 1.4 + vP.y * 1.9));
            goud = mix(goud, vec3(1.0, 0.96, 0.80), smoothstep(0.86, 0.98, diag) * 0.32);
            // Fijne donkere roeden op grote etalages/ramen
            float roedeY = 1.0 - smoothstep(0.025, 0.055, abs(fract(vP.y * 1.35) - 0.5) * 2.0 - 0.92);
            k = mix(goud, vec3(0.06, 0.09, 0.12), roedeY * 0.25);
          } else {
            // Donkere nachtelijke ruiten met koele zilver-teal glans
            k = mix(vec3(0.03, 0.06, 0.09), vec3(0.18, 0.30, 0.36), fresnel * 0.55);
          }
        }

        // 5. Scherpe Art Deco lantaarnkegels, gouden vloercirkels & Monastic raamprojectie!
        if (!ruitGloeit) {
          vec2 ll = decoLampLicht(vP, n);
          vec2 mp = monasticRaamProjectie(vP, n);

          // Vlijmscherpe gouden lichtcirkel op klinkers & Monastic raamvakken op het erf
          float goudVloer = max(ll.x, mp.x);
          if (goudVloer > 0.001) {
            vec3 vloerGoud = mix(k * 1.35, vec3(0.94, 0.77, 0.43), 0.82);
            k = mix(k, vloerGoud, goudVloer);
          }
          // Warme gouden gevelgloed van straatlantaarns én diagonale lichtwiggen naast Monastic's deuren
          float goudWand = clamp(max(ll.y, mp.y), 0.0, 1.0);
          if (goudWand > 0.001) {
            vec3 warmOker = isBaksteen
              ? mix(k * vec3(2.4, 1.9, 1.15), vec3(0.88, 0.67, 0.35), 0.55)
              : mix(k * vec3(1.8, 1.55, 1.05), vec3(0.92, 0.76, 0.45), 0.48);
            k = mix(k, warmOker, goudWand * 0.84);
          }
        }

        // 6. Diepe petrol-nachtnevel in de verte voor gelaagde diepte + rijke Art Deco nacht-tooncurve
        float dist = length(cameraPosition - vP);
        float nevel = smoothstep(55.0, 320.0, dist) * 0.78;
        k = mix(k, uNevel, nevel);
        k = pow(max(k, 0.0), vec3(0.82));

        gl_FragColor = vec4(k, 1.0);
      }
    `,
  });
}

// ---- 4. Vlijmscherpe geometrische Art Deco lichtkegels voor alle straatlantaarns --------------
function bouwDecoLichtKegels(lampenLijst) {
  const groep = new THREE.Group();

  // Heldere gouden lantaarn-halo (subtiele Art Deco stralenkrans)
  const hc = document.createElement('canvas');
  hc.width = 128; hc.height = 128;
  const hg = hc.getContext('2d');
  const gr = hg.createRadialGradient(64, 64, 2, 64, 64, 62);
  gr.addColorStop(0.0, 'rgba(255, 248, 214, 1.0)');
  gr.addColorStop(0.22, 'rgba(255, 224, 138, 0.78)');
  gr.addColorStop(0.55, 'rgba(240, 186, 84, 0.22)');
  gr.addColorStop(1.0, 'rgba(240, 186, 84, 0.0)');
  hg.fillStyle = gr;
  hg.fillRect(0, 0, 128, 128);
  const haloTex = new THREE.CanvasTexture(hc);

  // Scherpe, geometrische Art Deco lichtkegel-shader (strakke driehoekrand zoals paneel 1 & 4!)
  const kegelMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        // vUv.y = 1 bij de lantaarnkop, 0 op het wegdek
        float hoog = clamp(vUv.y, 0.0, 1.0);
        // Strakke grafische Art Deco lichtdriehoek (transparant goud zonder de achtergrond weg te wassen!)
        float rand = smoothstep(0.02, 0.22, abs(dot(normalize(vN), normalize(vV))));
        float verloop = mix(0.06, 0.30, pow(hoog, 1.45)) * smoothstep(0.0, 0.08, hoog);
        vec3 kleur = mix(vec3(0.94, 0.74, 0.36), vec3(1.00, 0.94, 0.76), pow(hoog, 1.5));
        gl_FragColor = vec4(kleur, rand * verloop);
      }
    `,
  });

  // Slanke, strakke Art Deco kegel: top bij de lantaarn (0.10 m), grondstraal (2.35 m) sluit exact aan op de lichtcirkel!
  const kegelGeo = new THREE.CylinderGeometry(0.10, 2.35, 3.85, 32, 1, true);
  kegelGeo.translate(0, -1.925, 0);

  for (const [x, y, z] of lampenLijst) {
    const ly = y < 3.7 ? y - 0.14 : y;
    const hSchaal = Math.max(0.75, ly / 3.85);
    const kegel = new THREE.Mesh(kegelGeo, kegelMat);
    kegel.position.set(x, ly - 0.04, z);
    kegel.scale.set(1, hSchaal, 1);
    kegel.renderOrder = 10;
    groep.add(kegel);

    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    halo.position.set(x, ly, z);
    halo.scale.set(2.15, 2.15, 1);
    halo.renderOrder = 12;
    groep.add(halo);
  }
  return groep;
}

// ---- 5. Solide 3D Art Deco Film Noir Silhouetten met scherp gouden randlicht & lange schaduw ---
function maakNoirSilhouetMat(lichtPos) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uLichtPos: { value: new THREE.Vector3(...lichtPos) },
      uMaanDir: UNIFORMS.uMaanDir,
    },
    vertexShader: `
      varying vec3 vP;
      varying vec3 vN;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vP = wp.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uLichtPos;
      uniform vec3 uMaanDir;
      varying vec3 vP;
      varying vec3 vN;
      void main() {
        vec3 n = normalize(vN);
        vec3 V = normalize(cameraPosition - vP);
        vec3 L = normalize(uLichtPos - vP);
        float fresnel = pow(1.0 - max(dot(n, V), 0.0), 2.3);
        float goudRand = fresnel * smoothstep(-0.15, 0.55, dot(n, L));
        float maanRand = fresnel * smoothstep(0.0, 0.65, dot(n, normalize(uMaanDir))) * 0.35;
        vec3 kern = vec3(0.015, 0.024, 0.036);
        vec3 col = kern + vec3(1.00, 0.84, 0.46) * goudRand * 1.15 + vec3(0.36, 0.54, 0.60) * maanRand;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function bouwNoirFiguur({ x, z, y = 0.04, rotY = 0, hoogte = 1.82, vrouw = false, lichtPos = [22.95, 4.03, 1.05], schaduwHoek = 0.55, schaduwLengte = 3.2 }) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  g.scale.setScalar(hoogte / 1.82);

  const mat = maakNoirSilhouetMat(lichtPos);

  // Benen + schoenen
  for (const k of [-1, 1]) {
    const been = new THREE.Mesh(new THREE.CylinderGeometry(vrouw ? 0.052 : 0.068, vrouw ? 0.036 : 0.052, 0.76, 10), mat);
    been.position.set(k * 0.088, 0.39, k * 0.02);
    g.add(been);
    const schoen = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.068, 0.21), mat);
    schoen.position.set(k * 0.088, 0.035, 0.045 + k * 0.02);
    g.add(schoen);
  }

  // Getailleerde jaren-30 trenchcoat / damesmantel
  const profiel = vrouw
    ? [
      new THREE.Vector2(0.28, 0.48), new THREE.Vector2(0.22, 0.78), new THREE.Vector2(0.135, 1.08),
      new THREE.Vector2(0.185, 1.32), new THREE.Vector2(0.205, 1.44), new THREE.Vector2(0.11, 1.51),
      new THREE.Vector2(0.095, 1.56), new THREE.Vector2(0.07, 1.54),
    ]
    : [
      new THREE.Vector2(0.24, 0.54), new THREE.Vector2(0.21, 0.80), new THREE.Vector2(0.175, 1.06),
      new THREE.Vector2(0.22, 1.30), new THREE.Vector2(0.255, 1.45), new THREE.Vector2(0.145, 1.51),
      new THREE.Vector2(0.118, 1.58), new THREE.Vector2(0.082, 1.55),
    ];
  const jasGeo = new THREE.LatheGeometry(profiel, 16);
  jasGeo.scale(1.08, 1.0, 0.66);
  g.add(new THREE.Mesh(jasGeo, mat));

  for (const k of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(vrouw ? 0.05 : 0.064, vrouw ? 0.042 : 0.052, 0.56, 10), mat);
    arm.position.set(k * (vrouw ? 0.21 : 0.255), 1.18, 0.01);
    arm.rotation.z = k * 0.07;
    g.add(arm);
  }

  const hoofdGeo = new THREE.SphereGeometry(vrouw ? 0.105 : 0.112, 14, 12);
  hoofdGeo.scale(0.88, 1.08, 0.96);
  const hoofd = new THREE.Mesh(hoofdGeo, mat);
  hoofd.position.set(0, 1.66, 0.01);
  g.add(hoofd);

  if (vrouw) {
    // Elegante jaren-30 bob / kapselsilhouet
    const haar = new THREE.Mesh(new THREE.SphereGeometry(0.118, 14, 10), mat);
    haar.scale.set(0.96, 0.92, 1.06);
    haar.position.set(0, 1.65, -0.025);
    g.add(haar);
  } else {
    // Film-noir gleufhoed
    const hg = new THREE.Group();
    hg.position.set(0, 1.73, 0.015);
    hg.rotation.set(0.08, 0, -0.05);
    const rand = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.225, 0.022, 18), mat);
    rand.scale.set(0.92, 1.0, 1.08);
    hg.add(rand);
    const kroon = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.125, 0.115, 16), mat);
    kroon.scale.set(0.92, 1.0, 1.06);
    kroon.position.y = 0.065;
    hg.add(kroon);
    g.add(hg);
  }

  // Lange, vlijmscherpe Film Noir slagschaduw weg van de dichtstbijzijnde lichtbron (paneel 1, 3 & 4!)
  const sc = document.createElement('canvas');
  sc.width = 128; sc.height = 256;
  const sg = sc.getContext('2d');
  const grad = sg.createLinearGradient(64, 240, 64, 8);
  grad.addColorStop(0.0, 'rgba(3, 6, 10, 0.88)');
  grad.addColorStop(0.75, 'rgba(3, 6, 10, 0.65)');
  grad.addColorStop(1.0, 'rgba(3, 6, 10, 0.0)');
  sg.fillStyle = grad;
  sg.beginPath();
  sg.moveTo(42, 246);
  sg.lineTo(86, 246);
  sg.lineTo(106, 86);
  sg.quadraticCurveTo(64, 4, 22, 86);
  sg.closePath();
  sg.fill();
  const sTex = new THREE.CanvasTexture(sc);
  const sGeo = new THREE.PlaneGeometry(0.82, schaduwLengte);
  sGeo.translate(0, schaduwLengte * 0.48, 0);
  const schaduw = new THREE.Mesh(sGeo, new THREE.MeshBasicMaterial({ map: sTex, transparent: true, depthWrite: false }));
  schaduw.rotation.x = -Math.PI / 2;
  schaduw.rotation.z = schaduwHoek;
  schaduw.position.set(0, 0.02, 0);
  schaduw.renderOrder = 6;
  g.add(schaduw);

  return g;
}

function bouwAlleNoirFiguren() {
  const groep = new THREE.Group();
  // Paneel 1 (Het erf): eenzame man met gleufhoed & lange jas die het erf op loopt onder de lantaarnkegel
  groep.add(bouwNoirFiguur({
    x: 18.6, z: 0.45, y: 0.08, rotY: -1.85, hoogte: 1.84, vrouw: false,
    lichtPos: [22.95, 4.03, 1.05], schaduwHoek: 0.45, schaduwLengte: 3.4,
  }));
  // Paneel 3 (De entree): man in silhouet recht in de gouden raamprojectie voor de deuren van Monastic
  groep.add(bouwNoirFiguur({
    x: 10.75, z: -0.92, y: 0.08, rotY: 1.05, hoogte: 1.82, vrouw: false,
    lichtPos: [9.1, 1.8, -0.9], schaduwHoek: -0.95, schaduwLengte: 3.6,
  }));
  // Paneel 4 (De straat): koppel (man met hoed + vrouw in getailleerde jas) op de Meentweg kijkend naar de scherpe lantaarnkegel
  groep.add(bouwNoirFiguur({
    x: 16.4, z: 10.2, y: 0.04, rotY: 2.38, hoogte: 1.83, vrouw: false,
    lichtPos: [22.95, 4.03, 1.05], schaduwHoek: -0.65, schaduwLengte: 3.6,
  }));
  groep.add(bouwNoirFiguur({
    x: 17.2, z: 9.6, y: 0.04, rotY: 2.25, hoogte: 1.72, vrouw: true,
    lichtPos: [22.95, 4.03, 1.05], schaduwHoek: -0.58, schaduwLengte: 3.3,
  }));
  // Paneel 2 (De kruising): twee zwijgende figuren bij de verlichte hoek & Bistrot Chapeau
  groep.add(bouwNoirFiguur({
    x: -18.2, z: 23.2, y: 0.03, rotY: 0.9, hoogte: 1.84, vrouw: false,
    lichtPos: [-12.77, 3.64, 36.01], schaduwHoek: -0.5, schaduwLengte: 3.0,
  }));
  groep.add(bouwNoirFiguur({
    x: -2.0, z: 16.5, y: 0.03, rotY: 1.1, hoogte: 1.80, vrouw: false,
    lichtPos: [-1.76, 1.8, 16.12], schaduwHoek: 0.4, schaduwLengte: 2.8,
  }));
  return groep;
}

// ---- 6. Hulpfuncties om exact dezelfde Blaricum-geometrie op te schonen & op te bouwen --------
function driehoeken(pos, extra = {}) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  for (const [naam, [arr, maat, norm]] of Object.entries(extra)) {
    g.setAttribute(naam, new THREE.BufferAttribute(arr, maat, !!norm));
  }
  return g;
}

function splitsPorscheAlleenRomp(rPos, rNor, rVak) {
  const inBox = (x, y, z) => x > -27.32 && x < -24.35 && z > 19.55 && z < 24.05 && y > 0.02 && y < 1.85;
  const cx = -25.765, cz = 21.728, yOff = 0.02;
  const fx = -0.338, fz = 0.941;
  const rx = 0.941, rz = 0.338;
  const triN = rPos.length / 9;
  const tag = new Int8Array(triN);
  let statN = 0, autoN = 0;
  for (let t = 0; t < triN; t++) {
    const i = t * 9;
    const mx = (rPos[i] + rPos[i + 3] + rPos[i + 6]) / 3;
    const my = (rPos[i + 1] + rPos[i + 4] + rPos[i + 7]) / 3;
    const mz = (rPos[i + 2] + rPos[i + 5] + rPos[i + 8]) / 3;
    if (!inBox(mx, my, mz)) { tag[t] = 0; statN++; continue; }
    if (my - yOff > 1.33) { tag[t] = -1; continue; }
    tag[t] = 1; autoN++;
  }
  const sPos = new Float32Array(statN * 9), sNor = new Int8Array(statN * 9), sVak = new Uint8Array(statN * 6);
  const aPos = new Float32Array(autoN * 9), aNor = new Int8Array(autoN * 9), aVak = new Uint8Array(autoN * 6);
  let si = 0, ai = 0;
  for (let t = 0; t < triN; t++) {
    const o = t * 9;
    if (tag[t] === 0) {
      sPos.set(rPos.subarray(o, o + 9), si * 9);
      sNor.set(rNor.subarray(o, o + 9), si * 9);
      sVak.set(rVak.subarray(t * 6, t * 6 + 6), si * 6);
      si++;
    } else if (tag[t] === 1) {
      for (let v = 0; v < 3; v++) {
        const dx = rPos[o + v * 3] - cx, dy = rPos[o + v * 3 + 1] - yOff, dz = rPos[o + v * 3 + 2] - cz;
        aPos[ai * 9 + v * 3] = dx * rx + dz * rz;
        aPos[ai * 9 + v * 3 + 1] = dy;
        aPos[ai * 9 + v * 3 + 2] = dx * fx + dz * fz;
        const nx = rNor[o + v * 3] / 127, ny = rNor[o + v * 3 + 1] / 127, nz = rNor[o + v * 3 + 2] / 127;
        aNor[ai * 9 + v * 3] = Math.round((nx * rx + nz * rz) * 127);
        aNor[ai * 9 + v * 3 + 1] = Math.round(ny * 127);
        aNor[ai * 9 + v * 3 + 2] = Math.round((nx * fx + nz * fz) * 127);
      }
      aVak.set(rVak.subarray(t * 6, t * 6 + 6), ai * 6);
      ai++;
    }
  }
  return { statisch: { rPos: sPos, rNor: sNor, rVak: sVak }, auto: { rPos: aPos, rNor: aNor, rVak: aVak } };
}

function filterModel(vPos, vVak, rPos, rNor, rVak, id, lampenLijst) {
  const glas = [], pit = [];
  const isPit = (mx, my, mz) => lampenLijst.some(([lx, ly, lz]) => Math.abs(my - ly) < 0.7 && Math.hypot(mx - lx, mz - lz) < 0.065);
  const isVoetganger = (s, mx, my, mz) => {
    if (s === id.figuur) return true;
    if (s >= id.g_wit && s <= id.g_geel && my > 0.01 && my < 2.0) {
      return VOETGANGERS.some(([vx, vz]) => Math.hypot(mx - vx, mz - vz) < 1.22);
    }
    return false;
  };
  const isOudeLetter = (s, pos, o) => {
    if (s !== id.zwart) return false;
    const mx = (pos[o] + pos[o + 3] + pos[o + 6]) / 3;
    const my = (pos[o + 1] + pos[o + 4] + pos[o + 7]) / 3;
    const mz = (pos[o + 2] + pos[o + 5] + pos[o + 8]) / 3;
    if (mx < -12.5 || mx > 7.2 || mz < 4.4 || mz > 18.8 || my < 2.62 || my > 3.26) return false;
    const e1 = Math.hypot(pos[o + 3] - pos[o], pos[o + 4] - pos[o + 1], pos[o + 5] - pos[o + 2]);
    const e2 = Math.hypot(pos[o + 6] - pos[o], pos[o + 7] - pos[o + 1], pos[o + 8] - pos[o + 2]);
    return Math.max(e1, e2) < 0.45;
  };

  const vTri = vPos.length / 9;
  const vKeep = new Uint8Array(vTri);
  let vHoud = 0;
  for (let t = 0; t < vTri; t++) {
    const s = vVak[t * 6];
    if (s === id.lamp || isOudeLetter(s, vPos, t * 9)) continue;
    vKeep[t] = 1; vHoud++;
  }
  const nvPos = new Float32Array(vHoud * 9), nvVak = new Uint8Array(vHoud * 6);
  let vi = 0;
  for (let t = 0; t < vTri; t++) {
    const o = t * 9;
    if (vVak[t * 6] === id.lamp) { for (let k = 0; k < 9; k++) glas.push(vPos[o + k]); }
    else if (vKeep[t]) {
      nvPos.set(vPos.subarray(o, o + 9), vi * 9);
      nvVak.set(vVak.subarray(t * 6, t * 6 + 6), vi * 6);
      vi++;
    }
  }

  const rTri = rPos.length / 9;
  const rKeep = new Uint8Array(rTri);
  let rHoud = 0;
  for (let t = 0; t < rTri; t++) {
    const o = t * 9, s = rVak[t * 6];
    if (s === id.lamp) continue;
    const mx = (rPos[o] + rPos[o + 3] + rPos[o + 6]) / 3;
    const my = (rPos[o + 1] + rPos[o + 4] + rPos[o + 7]) / 3;
    const mz = (rPos[o + 2] + rPos[o + 5] + rPos[o + 8]) / 3;
    if (isVoetganger(s, mx, my, mz)) continue;
    rKeep[t] = 1; rHoud++;
  }
  const nrPos = new Float32Array(rHoud * 9), nrNor = new Int8Array(rHoud * 9), nrVak = new Uint8Array(rHoud * 6);
  let ri = 0;
  for (let t = 0; t < rTri; t++) {
    const o = t * 9, s = rVak[t * 6];
    if (s === id.lamp) {
      const mx = (rPos[o] + rPos[o + 3] + rPos[o + 6]) / 3;
      const my = (rPos[o + 1] + rPos[o + 4] + rPos[o + 7]) / 3;
      const mz = (rPos[o + 2] + rPos[o + 5] + rPos[o + 8]) / 3;
      const dst = isPit(mx, my, mz) ? pit : glas;
      for (let k = 0; k < 9; k++) dst.push(rPos[o + k]);
    } else if (rKeep[t]) {
      nrPos.set(rPos.subarray(o, o + 9), ri * 9);
      nrNor.set(rNor.subarray(o, o + 9), ri * 9);
      nrVak.set(rVak.subarray(t * 6, t * 6 + 6), ri * 6);
      ri++;
    }
  }
  return { vPos: nvPos, vVak: nvVak, rPos: nrPos, rNor: nrNor, rVak: nrVak, glasPos: new Float32Array(glas), pitPos: new Float32Array(pit) };
}

function bouwChapeauHerstel(vlakMat, id) {
  const vPos = [], vVak = [];
  const d3 = (a, b, c, s) => { vPos.push(...a, ...b, ...c); vVak.push(s, 1, s, 1, s, 1); };
  const q4 = (a, b, c, d, s) => { d3(a, b, c, s); d3(a, c, d, s); };
  const xW = -41.40, xO = -31.58, zN = 10.72, zZ = 17.60;
  const y0 = 0.08, yG = 4.12, yNok = 9.18, zNok = 14.15, xNok = -37.28;
  const brick = id.baksteen_rood, dak = id.dak_lei, ruit = id.ruit_aan, kozijn = id.kozijn_wit;

  q4([xW, y0, zN], [xO, y0, zN], [xO, yG + 0.06, zN], [xW, yG + 0.06, zN], brick);
  q4([xW, y0, zZ], [xW, y0, zN], [xW, yG + 0.06, zN], [xW, yG + 0.06, zZ], brick);
  d3([xW, yG, zZ], [xW, yG, zN], [xW, yNok, zNok], brick);
  for (const rz of [12.55, 15.65]) {
    const rw = 0.56, ry0 = 4.65, ry1 = 6.05;
    q4([xW - 0.04, ry0 - 0.07, rz + rw + 0.07], [xW - 0.04, ry0 - 0.07, rz - rw - 0.07],
      [xW - 0.04, ry1 + 0.07, rz - rw - 0.07], [xW - 0.04, ry1 + 0.07, rz + rw + 0.07], kozijn);
    q4([xW - 0.06, ry0, rz + rw], [xW - 0.06, ry0, rz - rw],
      [xW - 0.06, ry1, rz - rw], [xW - 0.06, ry1, rz + rw], ruit);
  }
  const xWl = xW - 0.18, xOl = xO + 0.18, zNl = zN - 0.22, zZl = zZ + 0.20, yGl = yG - 0.06;
  const rW = [xWl, yNok + 0.05, zNok], rO = [xOl, yNok + 0.05, zNok];
  const rK = [xNok, yNok + 0.05, zNok], rZ = [xNok, yNok + 0.08, zZl];
  const gNW = [xWl, yGl, zNl], gNO = [xOl, yGl, zNl], gZW = [xWl, yGl, zZl], gZO = [xOl, yGl, zZl], gKV = [-33.05, yGl, zZl];
  q4(gNW, gNO, rO, rW, dak);
  q4(gKV, gZO, rO, rK, dak);
  d3(rZ, rK, gKV, dak); d3(rZ, gZW, rK, dak); d3(rW, gZW, rK, dak);

  const mesh = new THREE.Mesh(driehoeken(new Float32Array(vPos), { vak: [new Uint8Array(vVak), 2] }), vlakMat);
  mesh.frustumCulled = false;
  return mesh;
}

// Geparkeerde glanzend zwarte noir-wagen op het erf van Monastic met twin gouden koplampbundels (paneel 1)
function bouwDecoAuto(autoData, rompMat) {
  const groep = new THREE.Group();
  const geo = driehoeken(autoData.rPos, { normal: [autoData.rNor, 3, true], vak: [autoData.rVak, 2] });
  const koets = new THREE.Mesh(geo, rompMat);
  koets.frustumCulled = false;
  groep.add(koets);

  // Twin gloeiende vintage ivoor-gouden koplampen + subtiele voorwaartse lichtkegels
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
  const kegelMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vUv; void main() { float a = smoothstep(0.0, 0.9, vUv.y) * 0.24; gl_FragColor = vec4(1.0, 0.88, 0.56, a); }`,
  });
  const kegelGeo = new THREE.ConeGeometry(0.95, 5.2, 20, 1, true);
  kegelGeo.rotateX(Math.PI / 2);
  kegelGeo.translate(0, 0, 2.6);

  for (const sx of [-0.62, 0.62]) {
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), lampMat);
    lens.position.set(sx, 0.66, 1.88);
    groep.add(lens);
    const bundel = new THREE.Mesh(kegelGeo, kegelMat);
    bundel.position.set(sx, 0.64, 1.92);
    bundel.rotation.x = 0.08;
    bundel.renderOrder = 11;
    groep.add(bundel);
  }

  // Parkeer op het erf van Monastic, licht richting de oprit gedraaid (zoals paneel 1!)
  groep.position.set(14.55, 0.08, -1.65);
  groep.rotation.y = 1.02;

  // Update koplamp-uniform zodat het grind vóór de auto echt oplicht
  const voor = new THREE.Vector3(0, -0.05, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), groep.rotation.y).normalize();
  UNIFORMS.uKopPos.value.copy(groep.position).addScaledVector(voor, 1.9).add(new THREE.Vector3(0, 0.62, 0));
  UNIFORMS.uKopDir.value.copy(voor);

  return groep;
}

// ---- 7. Camera-transitie, bediening & opstarten -----------------------------------------------
let reis = null;
function naarStand(naam, meteen = false) {
  const s = STANDEN[naam];
  if (!s) return;
  for (const b of document.querySelectorAll('[data-stand]')) {
    b.setAttribute('aria-pressed', String(b.dataset.stand === naam));
  }
  if (plaketteTitelEl) plaketteTitelEl.textContent = s.titel;
  if (plaketteSubEl) plaketteSubEl.textContent = s.sub;
  if (meteen || isAfdruk || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    reis = null;
    camera.position.set(...s.oog);
    stuur.target.set(...s.doel);
    camera.fov = s.hoek;
    camera.updateProjectionMatrix();
    stuur.update();
    werkSlagKaartBij();
  } else {
    reis = {
      t0: performance.now(), duur: 950,
      van: { oog: camera.position.clone(), doel: stuur.target.clone(), hoek: camera.fov },
      naar: { oog: new THREE.Vector3(...s.oog), doel: new THREE.Vector3(...s.doel), hoek: s.hoek },
    };
  }
}

function maat() {
  const b = doek.clientWidth, h = doek.clientHeight;
  if (!b || !h) return;
  renderer.setSize(b, h, false);
  camera.aspect = b / h;
  camera.updateProjectionMatrix();
}

async function begin() {
  const model = await (await fetch(MODEL_PAD + 'model.json')).json();
  const id = Object.fromEntries(model.slots.map((naam, i) => [naam, i]));
  // Laadt ALLEEN vlakken + rompen (slaat 61 MB aan cartoon-inktlijnen over -> 2x sneller!)
  const [vPos, vVak, rPosRaw, rNorRaw, rVakRaw] = await Promise.all([
    laad('vlak-pos.bin', Float32Array),
    laad('vlak-slot.bin', Uint8Array),
    laad('romp-pos.bin', Float32Array),
    laad('romp-normaal.bin', Int8Array),
    laad('romp-slot.bin', Uint8Array),
  ]);

  const gesplitst = splitsPorscheAlleenRomp(rPosRaw, rNorRaw, rVakRaw);
  const schoon = filterModel(vPos, vVak, gesplitst.statisch.rPos, gesplitst.statisch.rNor, gesplitst.statisch.rVak, id, model.lampen || []);

  scene.add(bouwDecoLucht());

  const paletData = bouwDecoBasisPalet(model.slots.length, id);
  const vlakMat = maakArtDecoShader(model.slots.length, paletData, id, false);
  const rompMat = maakArtDecoShader(model.slots.length, paletData, id, true);

  const vlakMesh = new THREE.Mesh(driehoeken(schoon.vPos, { vak: [schoon.vVak, 2] }), vlakMat);
  const rompMesh = new THREE.Mesh(driehoeken(schoon.rPos, { normal: [schoon.rNor, 3, true], vak: [schoon.rVak, 2] }), rompMat);
  const chapeauMesh = bouwChapeauHerstel(vlakMat, id);
  vlakMesh.frustumCulled = rompMesh.frustumCulled = false;
  scene.add(vlakMesh, rompMesh, chapeauMesh);
  slagMeshes = [vlakMesh, rompMesh, chapeauMesh];

  // Gloeiend lantaarnglas & heldere pitjes
  if (schoon.pitPos.length) {
    const pit = new THREE.Mesh(driehoeken(schoon.pitPos), new THREE.MeshBasicMaterial({ color: 0xfff8d6, side: THREE.DoubleSide }));
    pit.frustumCulled = false; pit.renderOrder = 9;
    scene.add(pit);
  }
  if (schoon.glasPos.length) {
    const glas = new THREE.Mesh(driehoeken(schoon.glasPos), new THREE.MeshBasicMaterial({
      color: 0xffe89c, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide,
    }));
    glas.frustumCulled = false; glas.renderOrder = 11;
    scene.add(glas);
  }

  // Alle echte straatlantaarns + subtiele warme etalage-lichtbronnen in centrum & bij Monastic
  const extraLampen = [
    [8.25, 2.25, -1.55, 2.6],    // Monastic wandlantaarn
    [-1.76, 2.2, 16.12, 3.6],    // Bistrot Chapeau terrasgloed
    [3.16, 2.2, 12.90, 3.6],     // Centrum etalage
    [-7.39, 2.2, 15.44, 3.8],    // Boekhandel etalage
  ];
  const alleLampen = [...(model.lampen || []).map((q) => [...q, 3.85]), ...extraLampen].slice(0, 40);
  alleLampen.forEach((q, i) => UNIFORMS.uLamp.value[i].set(q[0], q[1], q[2], q[3]));
  UNIFORMS.uLampN.value = alleLampen.length;

  scene.add(bouwDecoLichtKegels(model.lampen || []));
  scene.add(bouwDecoAuto(gesplitst.auto, rompMat));
  scene.add(bouwAlleNoirFiguren());

  maat();
  new ResizeObserver(maat).observe(doek);

  for (const b of document.querySelectorAll('[data-stand]')) {
    b.addEventListener('click', () => naarStand(b.dataset.stand));
  }
  const korrelKnop = document.getElementById('korrel-knop');
  if (korrelKnop) {
    korrelKnop.addEventListener('click', () => {
      const aan = kaderEl.dataset.korrel !== 'aan';
      kaderEl.dataset.korrel = aan ? 'aan' : 'uit';
      korrelKnop.setAttribute('aria-pressed', String(aan));
    });
  }
  stuur.addEventListener('start', () => { reis = null; });

  const standKeys = ['erf', 'kruising', 'entree', 'straat'];
  window.addEventListener('keydown', (ev) => {
    if (ev.key >= '1' && ev.key <= '4') naarStand(standKeys[Number(ev.key) - 1]);
  });

  naarStand(vraag.get('stand') || 'erf', true);
  if (meldingEl) meldingEl.hidden = true;

  const renderNu = () => {
    stuur.update();
    renderer.render(scene, camera);
  };
  window.toonStand = (naam) => {
    naarStand(naam, true);
    renderNu();
  };

  if (isAfdruk) { renderNu(); return; }

  let frameNr = 0;
  renderer.setAnimationLoop((nu) => {
    if (reis) {
      const t = Math.min(1, (nu - reis.t0) / reis.duur);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      camera.position.lerpVectors(reis.van.oog, reis.naar.oog, e);
      stuur.target.lerpVectors(reis.van.doel, reis.naar.doel, e);
      camera.fov = reis.van.hoek + (reis.naar.hoek - reis.van.hoek) * e;
      camera.updateProjectionMatrix();
      if (t >= 1) { reis = null; werkSlagKaartBij(); }
    }
    stuur.update();
    if (!reis && frameNr % 30 === 0) {
      const tPos = new THREE.Vector3(stuur.target.x, 0, stuur.target.z);
      if (tPos.distanceTo(slagMidden) > slagVeld * 0.35) werkSlagKaartBij();
    }
    renderer.render(scene, camera);
    frameNr++;
  });
}

begin().catch((err) => {
  if (meldingEl) meldingEl.textContent = 'Laden mislukt: ' + err.message;
  console.error(err);
});
