// Het getekende dorp in de browser. Alles wat vorm of kleur heeft komt uit Blender (model/, gemaakt door
// model/klare_lijn_model.py): vlakken met een paletvak, inktlijnen als lijnstukken met de normalen van hun twee
// vlakken, patronen met hun afstand, ronde vormen met hun normalen. Deze code tekent alleen:
//   - de vlakken egaal in de kleur van hun vak, in één van twee tonen: in het licht of in de schaduw. Schaduw
//     is wat van de zon af staat of waar iets anders voor de zon staat (slagschaduw, als vlakke vorm);
//   - het licht zelf (stemmingen.js): de kleur van licht en schaduw, de lucht in banden, de verte die wegzakt;
//   - elk lijnstuk als een penseelstreek: dik waar de rand op dit moment een omtrek is, dun waar hij binnenwerk
//     is, nooit kaarsrecht, wisselend van dikte, en textuur hapert af en toe (zie "De lijnen" hieronder);
//   - patronen (klinkers, tegels, pannen) alleen waar hun rijen op het scherm ver genoeg uit elkaar liggen;
//   - de omtrek van ronde vormen: dezelfde romp nog eens, zwart, een paar pixels groter, erachter;
//   - de camera, de standpunten en de wissel van inkleuring en licht.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { STIJLEN } from './stijlen.js';
import { STEMMINGEN, paletRij, zonRichting, hex, stripStemming } from './stemmingen.js';
import { bouwKantoor, kantoorCamera } from './kantoor.js';
import { bouwIntercom, bouwBelHandCel, bouwBoekhandelBorden, bouwErfDetails, bouwDorpFiguren, bouwHalSchim, INTERCOM_POS, INTERCOM_NORMAAL } from './verhaal.js';

const vraag = new URLSearchParams(location.search);
const getal = (naam, anders) => (vraag.has(naam) ? Number(vraag.get(naam)) : anders);
// Waar het model staat. Een proef in een submap van de demo (bijvoorbeeld /ochtend/) deelt het model van de
// hoofdpagina (140 MB) en zegt dat met data-model op <html>.
const MODELMAP = document.documentElement.dataset.model || 'model/';
const doek = document.getElementById('doek');
const melding = document.getElementById('melding');

// Standpunten in meters, y omhoog, het kantoor in de oorsprong (three.js: x oost, z zuid).
const STANDEN = {
  hoekpand: { oog: [-9, 15, 43], doel: [2, 4, 7], hoek: 34 },
  kruising: { oog: [-33.5, 1.7, 21.5], doel: [-8.5, 4.2, 11.5], hoek: 36 },
  wijzer: { oog: [-15.2, 4.3, 46.8], doel: [-10.8, 4.1, 11.9], hoek: 36 },
  erf: { oog: [31, 2.4, 1], doel: [8, 4.2, 3], hoek: 40 },
  straat: { oog: [-36.5, 1.9, 24.5], doel: [-21, 1.0, 14.8], hoek: 40 },
  plein: { oog: [-28.5, 1.65, 17], doel: [-12, 3.6, -6], hoek: 44 },
  dorp: { oog: [-70, 62, 110], doel: [-5, 0, 5], hoek: 30 },
};
// De hand van de tekenaar, in pixels. Alles is met de adresbalk bij te stellen (?bibber=0 is de liniaal).
const HAND = {
  lijn: getal('lijn', 2.7),        // dikte van de omtreklijn
  binnen: getal('binnen', 0.6),    // binnenwerk als deel daarvan
  bibber: getal('bibber', 0.85),   // hoe ver een lijn van recht afwijkt
  golf: getal('golf', 74),         // over hoeveel pixels een bochtje loopt
  zwel: getal('zwel', 0.5),        // hoeveel de dikte langs de streep wisselt (0 = overal even dik)
  // Welk deel van een streep wegvalt. Binnenwerk van een voorwerp is bij Van Dongen heel; alleen wat textuur is
  // (voegen, pannen, planken) hapert.
  hapert: [getal('hapertomtrek', 0.0), getal('hapert', 0.03), getal('hapertpatroon', 0.38)],
};
const isMobiel = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 768;
const SLAG = vraag.get('slag') !== 'uit';      // slagschaduw; ?slag=uit laat alleen de eigen schaduw over
const SLAGMAAT = isMobiel ? 2048 : 4096;       // compacter op telefoon voor geheugen en vloeiende fps

const renderer = new THREE.WebGLRenderer({ canvas: doek, antialias: !isMobiel, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobiel ? 1.5 : 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.12, 4000);
const stuur = new OrbitControls(camera, doek);
// OrbitControls zet op het doek dat de browser geen enkele veeg zelf mag afhandelen. Dat is goed bij vrij
// rondkijken, maar in het scrollverhaal kon je daardoor op een telefoon niet scrollen: het doek vult het scherm
// en at elke veeg op. In het verhaal mag de browser dus verticaal scrollen; alleen in Vrij 3D is het doek de baas.
doek.style.touchAction = 'pan-y';
stuur.enableDamping = true;
stuur.dampingFactor = 0.08;
stuur.maxPolarAngle = Math.PI * 0.497;
stuur.minDistance = 0.45;
stuur.maxDistance = 600;
// Een eigen standpunt uit de adresbalk, om een plek te zoeken: ?oog=x,y,z&doel=x,y,z&hoek=40&stand=eigen
if (vraag.has('oog')) {
  STANDEN.eigen = { oog: vraag.get('oog').split(',').map(Number), doel: (vraag.get('doel') || '0,3,0').split(',').map(Number), hoek: getal('hoek', 40) };
  stuur.maxPolarAngle = Math.PI;
}

// Een kleur zoals hij op het scherm moet staan. three.js rekent '#a8d6f0' anders om naar lineair licht, maar de
// tekenprogramma's hier schrijven hun kleur rechtstreeks naar het scherm (de eerste lucht was te donker en te
// fel: oranje werd rood).
const zet = (kleur, h) => kleur.setRGB(...hex(h), THREE.LinearSRGBColorSpace);

const laad = async (naam, Soort) => {
  const r = await fetch(MODELMAP + naam);
  if (!r.ok) throw new Error(naam + ' niet gevonden');
  return new Soort(await r.arrayBuffer());
};

// Wat alle tekenprogramma's delen: zon, maanrichting, schaduwkaart, nevel, straatlantaarns, ganglicht en Porsche-koplampen.
const LICHT = {
  uZon: { value: new THREE.Vector3(0, 1, 0) }, uLichtMat: { value: new THREE.Matrix4() }, uSlagKaart: { value: null },
  uSlag: { value: SLAG ? 1 : 0 }, uNevel: { value: new THREE.Color() }, uNevelMaat: { value: new THREE.Vector3(150, 560, 0.5) },
  uBrandt: { value: 0 }, uPlassen: { value: 0 }, uKlare: { value: 1 }, uBunker: { value: 1 }, uRegen: { value: 0 }, uTijd: { value: 0 },
  uPlasKleur: { value: new THREE.Color(0.92, 0.58, 0.27) }, uInktKleur: { value: new THREE.Color(0.06, 0.04, 0.03) },
  uLamp: { value: Array.from({ length: 40 }, () => new THREE.Vector4()) }, uLampN: { value: 0 },
  uKopPos: { value: new THREE.Vector3(0, 0.64, 0) }, uKopDir: { value: new THREE.Vector3(0, 0, 1) }, uKopAan: { value: 0 },
  uLampKleur: { value: new THREE.Color(0.914, 0.835, 0.412) }, uNacht: { value: 0 },
  uMaanDir: { value: new THREE.Vector3(420, 260, -980).normalize() },
  uGangLicht: { value: 0 }, uStrip: { value: 0 },
};

// Ruis die vastzit aan de wereld: dezelfde plek geeft altijd dezelfde waarde, dus een bochtje blijft staan
// waar het staat als de camera beweegt. Tussen -1 en 1.
const RUIS = `
  float klHash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float klRuis(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(klHash(i), klHash(i + vec3(1, 0, 0)), f.x), mix(klHash(i + vec3(0, 1, 0)), klHash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(klHash(i + vec3(0, 0, 1)), klHash(i + vec3(1, 0, 1)), f.x), mix(klHash(i + vec3(0, 1, 1)), klHash(i + vec3(1, 1, 1)), f.x), f.y), f.z) * 2.0 - 1.0;
  }`;

// Slagschaduw, nevel en nacht-lamplicht (alleen echte straatlantaarns, directe etalagegloed, wandlantaarn en koplampen vóór de Porsche).
const SLAGCODE = `
  uniform sampler2D uSlagKaart;
  uniform mat4 uLichtMat;
  uniform vec3 uZon;
  uniform float uSlag;
  uniform vec3 uNevel;
  uniform vec3 uNevelMaat;
  uniform float uBrandt;
  uniform float uPlassen;
  uniform float uKlare;
  uniform float uBunker;
  uniform vec3 uPlasKleur;
  uniform vec3 uInktKleur;
  uniform vec4 uLamp[40];
  uniform int uLampN;
  uniform vec3 uKopPos;
  uniform vec3 uKopDir;
  uniform float uKopAan;
  uniform vec3 uLampKleur;
  uniform float uNacht;
  uniform vec3 uMaanDir;
  uniform float uGangLicht;
  uniform float uStrip;
  // Sfeer "Strip": het hele beeld in één kleurfamilie, zoals een plaat die met drie inkten is gedrukt. Elke kleur
  // wordt de blauwgroene tint van dezelfde helderheid (diep petrol, blauwgroen, bleek geelgroen); alleen wat warm
  // is (een raam, een lantaarn, de kring eronder, overdag een oranje dak) houdt zijn oranje. Zo zit de sfeer in
  // het palet en niet in een laag over het beeld.
  vec3 klStripKleur(vec3 k) {
    const vec3 c0 = vec3(0.051, 0.153, 0.192), c1 = vec3(0.114, 0.278, 0.325), c2 = vec3(0.310, 0.518, 0.502), c3 = vec3(0.875, 0.878, 0.667);
    const vec3 gew = vec3(0.3, 0.59, 0.11);
    float l = dot(k, gew), l0 = dot(c0, gew), l1 = dot(c1, gew), l2 = dot(c2, gew), l3 = dot(c3, gew);
    vec3 g = l < l1 ? mix(c0, c1, clamp((l - l0) / (l1 - l0), 0.0, 1.0))
           : (l < l2 ? mix(c1, c2, (l - l1) / (l2 - l1)) : mix(c2, c3, clamp((l - l2) / (l3 - l2), 0.0, 1.0)));
    float warm = smoothstep(0.10, 0.30, k.r - k.b) * smoothstep(0.45, 0.62, k.r);
    return mix(g, k, warm);
  }
  // Strip, verf: de kleur dekt niet overal even vol, zoals gouache of waterverf op papier. Een trage wolk en een
  // fijnere vlek, vast aan de wereld (hij schuift niet mee met de camera). Omdat klStripKleur daarna de tint bij
  // de helderheid zoekt, schuift een vlek langs de trap van de drie inkten en wordt hij niet grijs.
  vec3 klVerf(vec3 k, vec3 p) {
    if (uStrip < 0.001) return k;
    float w = 0.62 * klRuis(p * 0.21) + 0.38 * klRuis(p * 0.83 + 13.0);
    return k * (1.0 + 0.11 * uStrip * w);
  }
  bool klSlag(vec3 p, vec3 n, float weg) {
    if (uSlag < 0.5) return false;
    vec3 q = uKlare > 0.5
      ? (p + n * weg)
      : (p + n * weg + 0.05 * vec3(klRuis(p * 0.8), 0.0, klRuis(p * 0.8 + 31.0)));
    vec4 l = uLichtMat * vec4(q, 1.0);
    vec3 s = l.xyz / l.w * 0.5 + 0.5;
    if (s.x <= 0.0 || s.x >= 1.0 || s.y <= 0.0 || s.y >= 1.0 || s.z >= 1.0) return false;
    float t = 1.3 / ${SLAGMAAT}.0, som = 0.0;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++)
      som += step(texture2D(uSlagKaart, s.xy + vec2(float(i), float(j)) * t).r + 0.00022, s.z);
    return som > 4.5;
  }
  vec3 klNevel(vec3 kleur, float afstand) {
    float vlek = uKlare > 0.5 ? 0.0 : (0.6 * klRuis(vec3(gl_FragCoord.xy * 0.055, 1.0)) + 0.7 * klRuis(vec3(gl_FragCoord.xy * 0.007, 7.0)));
    if (uStrip > 0.001) {
      kleur = mix(kleur, klStripKleur(kleur), uStrip);
      // Papierkorrel in de kleur zelf, vast aan het vel (het scherm): het sterkst in de donkere inkt, waar hij als
      // lichte spikkels door de kleur komt.
      float korrel = 0.7 * klRuis(vec3(gl_FragCoord.xy * 0.85, 5.0)) + 0.5 * klRuis(vec3(gl_FragCoord.xy * 0.31, 9.0));
      float donker = 1.0 - dot(kleur, vec3(0.3, 0.59, 0.11));
      vec3 metNevel = mix(kleur, uNevel, uNevelMaat.z * smoothstep(uNevelMaat.x, uNevelMaat.y, afstand));
      return metNevel + uStrip * (0.014 + 0.026 * donker) * korrel;
    }
    return mix(kleur, uNevel, uNevelMaat.z * smoothstep(uNevelMaat.x, uNevelMaat.y, afstand)) * (1.0 + 0.022 * vlek);
  }
  float klLamp(vec3 p, vec3 n) {
    if (uNacht < 0.05) return 0.0;
    float k = 0.0;
    float golf = 0.10 * klRuis(p * 0.75);
    // 1. Echte straatlantaarns, subtiele etalagegloed en warme wand-/raamgloed bij Monastic.
    for (int i = 0; i < 40; i++) {
      if (i >= uLampN) break;
      vec3 v = uLamp[i].xyz - p;
      float rad = uLamp[i].w;
      if (abs(n.y) < 0.45) {
        // Op verticale gevels: warme, subtiel getrapte strip-gloed rond wandlamp en verlichte ramen!
        vec3 vw = vec3(v.x, v.y - 0.10, v.z);
        float dw = length(vw);
        if (dw < rad * 1.15 && dot(n, v) > -0.10) {
          float zacht = pow(1.0 - smoothstep(0.0, rad * 1.15, dw), 1.65);
          k = max(k, zacht * 0.48);
        }
      } else {
        // Op de grond (asfalt/grind/stoep): strakke, gefocuste goudgele Kuifje-lichtcirkel (niet te groot/modderig!)
        float d = length(v) + golf;
        if (d < rad && v.y > 0.22 && dot(n, v) > 0.0) {
          k = max(k, d < rad * 0.54 ? 0.76 : 0.42);
        }
      }
    }
    // 2. Strakke grafische hal-lichtwig uit de Monastic-haldeur over de visgraatklinkers: ALLEEN zodra de halverlichting aanspringt!
    if (uGangLicht > 0.05 && p.y < 0.35 && n.y > 0.65 && p.x > 7.2 && p.x < 14.5 && p.z > -3.5 && p.z < 4.5) {
      float dnE = (p.x - 8.16) * 0.8364 + (p.z + 1.52) * (-0.5481);
      float dsE = (p.x - 8.16) * 0.5481 + (p.z + 1.52) * 0.8364;
      // Scherpe goudgele hal-lichtwig uit de smalle entree naast de intercom (ds = -0.6..1.1, dn = 0..2.6 m)
      float halBreed = 0.72 + dnE * 0.28;
      if (dnE > -0.15 && dnE < 2.75 && abs(dsE - 0.35) < halBreed) {
        float wFade = 1.0 - smoothstep(1.65, 2.75, dnE);
        float kern = abs(dsE - 0.35) < (0.46 + dnE * 0.16) ? 0.68 : 0.36;
        k = max(k, kern * wFade * uGangLicht);
      }
      vec2 dg = p.xz - vec2(8.85, -1.25);
      float dr = length(dg * vec2(0.65, 0.85));
      k = max(k, pow(1.0 - smoothstep(0.0, 1.85, dr), 1.35) * 0.52 * uGangLicht);
    }
    // 3. Porsche-koplampbundels op het wegdek: strakke Ligne Claire-lichtbundels vóór de voorbumper.
    if (uKopAan > 0.05 && p.y < 0.34 && n.y > 0.65) {
      vec3 rel = p - uKopPos;
      float a = dot(rel, uKopDir);
      if (a > 0.55 && a < 15.8) {
        vec3 rechts = vec3(-uKopDir.z, 0.0, uKopDir.x);
        float lat = dot(rel, rechts);
        float wL = 0.22 + (a - 0.55) * 0.19;
        float dMin = min(abs(lat - 0.63), abs(lat + 0.65)) / wL;
        float neus = (a - 0.55) / 0.45;
        bool inNeus = neus >= 1.0 || (dMin * dMin + (1.0 - neus) * (1.0 - neus) < 1.0);
        float reik = a + 0.32 * golf;
        if (inNeus && dMin < 1.0 && reik < 15.2) {
          float bundel = (reik < 8.4 && dMin < 0.72) ? 0.78 : 0.46;
          k = max(k, bundel * uKopAan);
        }
      }
    }
    return k * uNacht;
  }`;

// ---- De vlakken: echte Belgische strip-look (v11):
//      - Echte harde 3D slagschaduwen (klSlag) + donkere dakoverstek-schaduwband onder de goot!
//      - Rustige egale kleurvlakken met SPAARZAME handgetekende steen- en dakpan-clusters (NOOIT een vol CGI-raster!)
//      - Echte 45° diagonale visgraatklinkers langs Monastic & handgetekende striphagen!
const vlakShader = (vakken, id) => new THREE.ShaderMaterial({
  uniforms: { palet: { value: new Float32Array(vakken * 6) }, ...LICHT },
  vertexShader: `
    attribute vec2 vak;
    varying vec2 vVak;
    varying vec3 vP;
    void main() {
      vVak = vak;
      vP = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform vec3 palet[${vakken * 2}];
    varying vec2 vVak;
    varying vec3 vP;
    ${RUIS}
    ${SLAGCODE}
    void main() {
      vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
      // De richting van het vlak komt per beeldpunt uit het vlak zelf en wiebelt een fractie. Voor licht en schaduw
      // maakt dat niet uit, voor wat óp de muur getekend is wel: op dertig meter van de oorsprong verschuift een
      // steen centimeters per beeldpunt, en de rand van elke getekende steen werd ruis die met de camera meebewoog
      // (de eigenaar zag het achter de krantenlezer). De muurtekening rekent daarom met een afgeronde richting.
      vec3 nVast = normalize(floor(n * 48.0 + 0.5) / 48.0);
      int s = int(vVak.x + 0.5);
      // Echte harde Ligne Claire slagschaduwen uit de 4096px zon-/maanschaduwkaart!
      bool inSlag = klSlag(vP, n, 0.14);
      bool licht = dot(n, uZon) > 0.08 && !inSlag;
      vec3 k = palet[s * 2 + (licht ? 0 : 1)];
      float dist = length(cameraPosition - vP);

      bool isRuit = (s == ${id.ruit_donker} || s == ${id.ruit_licht} || s == ${id.ruit_aan} || s == ${id.raamlicht} || s == ${id.ruit_kantoor});
      bool isBrandRuit = (s == ${id.ruit_aan} || s == ${id.raamlicht});
      bool isBoekRuit = (s == ${id.ruit_kantoor});
      bool isBaksteen = (s == ${id.baksteen_rood} || s == ${id.baksteen_bruin} || s == ${id.baksteen_geel});
      bool isDak = (s == ${id.dak_lei} || s == ${id.dak_grijs} || s == ${id.dak_antraciet} || s == ${id.dak_bruinrood} || s == ${id.dak_terracotta} || s == ${id.dak_oranje} || s == ${id.dak_riet});
      bool isGrind = (s == ${id.erf} || s == ${id.grind} || s == ${id.tuinpad});

      // 0a. ECHTE KLARE LIJN BAKSTEENGEVELS (zoals in 4-luik variant 2!):
      //     Rustige, egale kleurvlakken + donkere dakoverstek-schaduwband onder de goot + alleen SPAARZAME
      //     handgetekende clusters van 2-4 losse steentjes (NOOIT alle stenen van het hele pand!).
      if (isBaksteen && abs(n.y) < 0.35 && dist < 44.0) {
        float fadeB = 1.0 - smoothstep(18.0, 42.0, dist);
        float fwY = max(fwidth(vP.y), 0.0025);
        // Strakke donkere muurplint langs de grond
        float inPlint = 1.0 - smoothstep(0.36 - fwY, 0.36 + fwY, vP.y);
        float plintRand = (1.0 - smoothstep(0.0055 - fwY, 0.0055 + fwY, abs(vP.y - 0.36))) * (1.0 - smoothstep(26.0, 42.0, dist));
        vec3 plintKleur = uBrandt > 0.5 ? vec3(0.16, 0.20, 0.25) : vec3(0.55, 0.54, 0.51);
        k = mix(k, plintKleur, inPlint * 0.86);
        k = mix(k, uInktKleur, plintRand * 0.90);

        // Scherpe, grafische dakoverstek-schaduwband onder de goot (y = 3.45..4.15 m — geeft meteen echte striptekening-diepte!)
        if (vP.y > 3.35 && vP.y < 4.25) {
          float gootS = smoothstep(3.40, 3.48, vP.y);
          k = mix(k, k * vec3(0.60, 0.65, 0.76), gootS * 0.78);
        }

        // Spaarzame handgetekende losse baksteen-groepjes (100% hele steentjes, geen afgesneden halve randen — puur Hergé!)
        if (vP.y > 0.44 && vP.y < 3.42 && fadeB > 0.02) {
          vec3 tang = normalize(vec3(-nVast.z, 0.0, nVast.x));
          float u = dot(vP, tang), v = vP.y;
          float bh = 0.098, bw = 0.27;
          float rij = floor(v / bh);
          float uOff = u + mod(rij, 2.0) * (bw * 0.5);
          float kol = floor(uOff / bw);
          vec2 f = vec2(fract(uOff / bw), fract(v / bh));
          // Cluster uitgelijnd op hele steencellen (blok van 5 x 4 stenen -> daarin 2-4 losse hele steentjes)
          vec2 cl = floor(vec2(kol / 5.0, rij / 4.0));
          float clKans = klHash(vec3(cl, floor(dot(vP, nVast) * 1.5) + 7.1));
          vec2 inB = vec2(mod(kol, 5.0), mod(rij, 4.0));
          float steenKans = klHash(vec3(kol, rij, 19.3));
          bool inGroep = clKans > 0.62 && inB.x >= 1.0 && inB.x <= 3.0 && inB.y >= 1.0 && inB.y <= 2.0 && steenKans > 0.44;
          if (inGroep) {
            float fwU = max(fwidth(uOff / bw), 0.012);
            float fwV = max(fwidth(v / bh), 0.016);
            float am = 1.0 - smoothstep(0.28, 0.52, fwV);
            // Subtiele lichte of donkere baksteentoon + strakke hele penomtrek
            float toon = steenKans > 0.74 ? 0.85 : 1.11;
            k *= mix(1.0, toon, fadeB * am * 0.68);
            float randX = max(1.0 - smoothstep(max(0.055, fwU) - fwU, max(0.055, fwU) + fwU, f.x),
                              smoothstep(1.0 - max(0.055, fwU) - fwU, 1.0 - max(0.055, fwU) + fwU, f.x));
            float randY = max(1.0 - smoothstep(max(0.085, fwV) - fwV, max(0.085, fwV) + fwV, f.y),
                              smoothstep(1.0 - max(0.085, fwV) - fwV, 1.0 - max(0.085, fwV) + fwV, f.y));
            k = mix(k, uInktKleur, max(randX, randY) * fadeB * am * 0.74);
          }
        }
      }

      // 0b. ECHTE KLARE LIJN DAKEN (zoals 4-luik variant 2!):
      //     Rustig egaal leigrijs dakvlak + 3 strakke pannenrijen langs de dakgoot + enkele spaarzame dakpan-accenten!
      if (isDak && n.y > 0.24 && n.y < 0.94 && dist < 56.0) {
        float fadeD = 1.0 - smoothstep(24.0, 54.0, dist);
        vec3 tang = normalize(vec3(-nVast.z, 0.0, nVast.x));
        float u = dot(vP, tang);
        float helling = sqrt(max(0.08, 1.0 - n.y * n.y));
        float sH = vP.y / helling;
        float panH = 0.35, panB = 0.27;
        float rijD = floor(sH / panH);
        float uPan = u + mod(rijD, 2.0) * (panB * 0.5);
        float kolD = floor(uPan / panB);
        vec2 fd = vec2(fract(uPan / panB), fract(sH / panH));
        // Onderste 3 pannenrijen langs de goot (y < 4.90) + spaarzame hele dakpan-groepjes hoger op het dak
        float bijGoot = 1.0 - smoothstep(4.72, 5.02, vP.y);
        vec2 dCl = floor(vec2(kolD / 6.0, rijD / 5.0));
        float dKans = klHash(vec3(dCl, 5.9));
        vec2 inD = vec2(mod(kolD, 6.0), mod(rijD, 5.0));
        float inDakCl = (dKans > 0.82 && inD.x >= 1.0 && inD.x <= 3.0 && inD.y >= 1.0 && inD.y <= 2.0 && klHash(vec3(kolD, rijD, 2.3)) > 0.42) ? 0.78 : 0.0;
        float dakMask = clamp(max(bijGoot, inDakCl), 0.0, 1.0);
        if (dakMask > 0.02) {
          float fwU = max(fwidth(uPan / panB), 0.012);
          float fwV = max(fwidth(sH / panH), 0.012);
          float antiMoireD = 1.0 - smoothstep(0.18, 0.38, fwV);
          float panRij = 1.0 - smoothstep(max(0.055, fwV) - fwV, max(0.055, fwV) + fwV, fd.y);
          float panNaad = (1.0 - smoothstep(max(0.045, fwU) - fwU, max(0.045, fwU) + fwU, fd.x)) * 0.72;
          k = mix(k, uInktKleur, max(panRij, panNaad) * dakMask * fadeD * antiMoireD * 0.62);
        }
      }

      // 0c. HANDGETEKENDE STRIP-HAGEN (fijne getekende bladtakjes & tweekleurig gebladerte i.p.v. strakke CAD-doos!)
      if (s == ${id.haag} && dist < 40.0) {
        float fadeH = 1.0 - smoothstep(18.0, 38.0, dist);
        // 2-toons gebladerte-volume: donkere onderrand + subtiele lichtere/donkere bladvlekken
        float onder = 1.0 - smoothstep(0.20, 0.75, vP.y);
        k = mix(k, k * 0.64, onder * 0.72);
        vec3 tang = abs(n.y) < 0.5 ? normalize(vec3(-nVast.z, 0.0, nVast.x)) : vec3(1.0, 0.0, 0.0);
        vec2 hUv = abs(n.y) < 0.5 ? vec2(dot(vP, tang) * 5.2, vP.y * 5.6) : (vP.xz * 4.8);
        vec2 hCel = floor(hUv);
        vec2 hF = fract(hUv) - 0.5;
        float hK = klHash(vec3(hCel, 17.7));
        // Organische bladtint-variatie op haagvlakken
        float vlek = klRuis(vP * 3.1);
        k *= mix(1.0, vlek > 0.58 ? 1.12 : (vlek < 0.32 ? 0.84 : 1.0), fadeH * 0.65);
        // Fijne, kleine handgetekende bladboogjes (geen grove grote krullen!)
        if (hK > 0.52) {
          float ox = (klHash(vec3(hCel, 3.3)) - 0.5) * 0.25;
          float oy = (klHash(vec3(hCel, 8.1)) - 0.5) * 0.25;
          vec2 d = (hF - vec2(ox, oy)) * vec2(1.05, 1.35);
          float r = length(d);
          float fw = max(fwidth(r), 0.014);
          float amH = 1.0 - smoothstep(0.24, 0.45, fw);
          float boog = (1.0 - smoothstep(0.032 - fw, 0.032 + fw, abs(r - 0.22))) * step(-0.02, d.y);
          k = mix(k, uInktKleur, boog * fadeH * amH * 0.62);
        }
      }

      // 0d. DONKERBLAUWE HOUTEN GARAGEDEUR RECHTS OP HET ERF (tilt het zwarte vlak op naar leiblauw; de echte 3D planknaden doen de rest!)
      if (s == ${id.zwart} && abs(n.y) < 0.3 && vP.x > 15.5 && vP.x < 19.5 && vP.z > -6.0 && vP.z < -3.0 && vP.y > 0.05 && vP.y < 3.25) {
        vec3 deurKl = uNacht > 0.5 ? vec3(0.12, 0.18, 0.24) : vec3(0.21, 0.27, 0.32);
        // Subtiele verticale licht/schaduw-verloop onder de dakgoot
        float bovenS = smoothstep(2.45, 2.95, vP.y);
        k = mix(deurKl, deurKl * 0.72, bovenS * 0.65);
      }

      // 0e. ECHTE 45° VISGRAATKLINKERS LANGS HEEL MONASTIC (tot voorbij de dubbele deuren & intercom!) + STRIP-GRIND!
      bool opVisgraat = false;
      if ((isGrind || s == ${id.stoep}) && n.y > 0.85 && dist < 44.0) {
        float fadeG = 1.0 - smoothstep(24.0, 42.0, dist);
        float dnErf = (vP.x - 8.16) * 0.8364 + (vP.z + 1.52) * (-0.5481);
        float dsErf = (vP.x - 8.16) * 0.5481 + (vP.z + 1.52) * 0.8364;
        if (dnErf > -0.35 && dnErf < 1.95 && dsErf > -2.5 && dsErf < 9.2) {
          opVisgraat = true;
          // Warme klinkerkleur + strakke opsluitband tussen terras en grind
          vec3 klinkTint = uNacht > 0.5 ? vec3(0.41, 0.39, 0.44) : vec3(0.75, 0.65, 0.56);
          k = mix(k, klinkTint, 0.82);
          float fwR = max(fwidth(dnErf), 0.008);
          float randLijn = 1.0 - smoothstep(0.026 - fwR, 0.026 + fwR, abs(dnErf - 1.92));
          k = mix(k, uInktKleur, randLijn * fadeG * 0.86);
          // Echte 45° diagonale visgraat (afwisselende steentjes van 2:1 verhouding, helder leesbaar langs de hele gevel!)
          vec2 p45 = vec2(dnErf + dsErf, dnErf - dsErf) * 3.35;
          vec2 cel = floor(p45);
          vec2 fr = fract(p45);
          float par = mod(cel.x + cel.y, 2.0);
          float diagX = par < 0.5 ? fr.x : fr.y;
          float diagY = par < 0.5 ? fract(p45.y * 0.5 + floor(p45.x) * 0.5) : fract(p45.x * 0.5 + floor(p45.y) * 0.5);
          float fwA = max(fwidth(p45.x), 0.012), fwB = max(fwidth(p45.y), 0.012);
          float am = 1.0 - smoothstep(0.48, 0.90, max(fwA, fwB));
          float lx = 1.0 - smoothstep(max(0.072, fwA) - fwA, max(0.072, fwA) + fwA, diagX);
          float ly = 1.0 - smoothstep(max(0.052, fwB * 0.5) - fwB * 0.5, max(0.052, fwB * 0.5) + fwB * 0.5, diagY);
          // Subtiele warme per-klinker kleurvariatie + scherpe inktvoeg!
          float kHash = klHash(vec3(floor(p45.x), floor(p45.y), 3.7));
          k *= 1.0 + (kHash - 0.5) * 0.14 * fadeG * am;
          k = mix(k, uInktKleur, max(lx, ly) * fadeG * am * 0.62);
        } else if (isGrind && dist < 30.0) {
          float fadeK = 1.0 - smoothstep(14.0, 28.0, dist);
          // Buiten de klinkerstrook: natuurlijke losse grindstipjes & kiezeltjes (zoals paneel 1 van variant 2!)
          vec2 gCel = floor(vP.xz * 2.8);
          vec2 gF = fract(vP.xz * 2.8);
          float hC = klHash(vec3(gCel, 9.4));
          if (hC > 0.72) {
            float ox = 0.20 + 0.60 * klHash(vec3(gCel, 1.7));
            float oz = 0.20 + 0.60 * klHash(vec3(gCel, 5.3));
            float d = length((gF - vec2(ox, oz)) * vec2(1.0, 1.45));
            float fw = max(fwidth(d), 0.010);
            float kiezel = 1.0 - smoothstep(0.042 - fw, 0.042 + fw, d);
            k = mix(k, uInktKleur, kiezel * fadeK * 0.52);
          }
        }
      }
      if (!opVisgraat && (s == ${id.stoep} || s == ${id.straat} || s == ${id.parkeervak}) && n.y > 0.85 && dist < 44.0) {
        if ((s == ${id.straat} || s == ${id.parkeervak})) {
          // Blaricum centrum klinkerstraten: rustig egaal klinkervlak met spaarzame 45° visgraat-veldjes (puur Klare Lijn!)
          float fadeK = 1.0 - smoothstep(20.0, 42.0, dist);
          vec2 pS = vec2(vP.x + vP.z, vP.x - vP.z) * 2.35;
          vec2 celS = floor(pS);
          vec2 frS = fract(pS);
          vec2 clS = floor(celS / 5.0);
          vec2 inCl = mod(celS, 5.0);
          float clK = klHash(vec3(clS, 31.7));
          float stK = klHash(vec3(celS, 11.9));
          bool inKlinkVeld = clK > 0.71 && inCl.x >= 1.0 && inCl.x <= 3.0 && inCl.y >= 1.0 && inCl.y <= 3.0 && stK > 0.30;
          if (inKlinkVeld && fadeK > 0.02) {
            float parS = mod(celS.x + celS.y, 2.0);
            float dX = parS < 0.5 ? frS.x : frS.y;
            float dY = parS < 0.5 ? fract(pS.y * 0.5 + celS.x * 0.5) : fract(pS.x * 0.5 + celS.y * 0.5);
            float fwX = max(fwidth(pS.x), 0.012), fwY = max(fwidth(pS.y), 0.012);
            float amS = 1.0 - smoothstep(0.38, 0.72, max(fwX, fwY));
            float lx = 1.0 - smoothstep(max(0.068, fwX) - fwX, max(0.068, fwX) + fwX, dX);
            float ly = 1.0 - smoothstep(max(0.052, fwY * 0.5) - fwY * 0.5, max(0.052, fwY * 0.5) + fwY * 0.5, dY);
            // Subtiele lichte/donkere klinkertint + strakke zwarte penvoeg
            float kToon = stK > 0.70 ? 1.12 : (stK < 0.45 ? 0.88 : 1.0);
            k *= mix(1.0, kToon, fadeK * amS * 0.65);
            k = mix(k, uInktKleur, max(lx, ly) * fadeK * amS * 0.58);
          }
        }
        if (dist < 24.0) {
          float fadeS = 1.0 - smoothstep(10.0, 22.0, dist);
          if (s == ${id.stoep}) {
            vec2 tCel = floor(vP.xz * 1.65);
            vec2 tF = fract(vP.xz * 1.65);
            float hT = klHash(vec3(tCel, 14.2));
            if (hT > 0.80) {
              float fw = max(fwidth(tF.x), 0.008);
              float voeg = (1.0 - smoothstep(0.016 - fw, 0.016 + fw, tF.x)) * step(0.18, tF.y) * step(tF.y, 0.82);
              k = mix(k, uInktKleur, voeg * fadeS * 0.45);
            }
          }
          // Enkele platte herfstblaadjes op stoep en straatrand
          vec2 bCel = floor(vP.xz * 1.35);
          vec2 bF = fract(vP.xz * 1.35);
          float hB = klHash(vec3(bCel, 27.3));
          if (hB > 0.88) {
            float ox = 0.22 + 0.56 * klHash(vec3(bCel, 3.1));
            float oz = 0.22 + 0.56 * klHash(vec3(bCel, 6.7));
            vec2 d = (bF - vec2(ox, oz)) * vec2(1.0, 1.75);
            float r = length(d);
            float fw = max(fwidth(r), 0.008);
            float inBlad = 1.0 - smoothstep(0.058 - fw, 0.058 + fw, r);
            float randBlad = 1.0 - smoothstep(0.018 - fw, 0.018 + fw, abs(r - 0.058));
            vec3 bladKl = uNacht > 0.5 ? vec3(0.48, 0.30, 0.17) : vec3(0.72, 0.44, 0.19);
            k = mix(k, bladKl, inBlad * fadeS * 0.88);
            k = mix(k, uInktKleur, randBlad * fadeS * 0.85);
          }
        }
      }

      // 1. Subtiele, verfijnde maanlichtreflectie op dakvlakken naar de maan (NOOIT fel wit/blauw!)
      if (uNacht > 0.5 && isDak && n.y > 0.20) {
        float maanDot = dot(n, uMaanDir);
        if (maanDot > 0.16) {
          float hoog = smoothstep(4.2, 10.5, vP.y);
          float sterk = smoothstep(0.16, 0.34, maanDot) * (0.08 + 0.10 * hoog);
          k = mix(k, vec3(0.32, 0.44, 0.56), sterk * uNacht);
        }
      }

      // 2. Ruiten: bij Monastic staat het pand donker bij aankomst — alleen de halverlichting (bij de intercom) springt aan op uGangLicht!
      bool isMonastic = (vP.x > 0.5 && vP.x < 16.5 && vP.z > -9.5 && vP.z < 9.5);
      bool isHalRuit = isMonastic && vP.x > 6.8 && vP.x < 8.92 && vP.z > -2.85 && vP.z < -0.62 && vP.y < 3.55;
      bool ruitBrandtNu = isBrandRuit && (!isMonastic || (isHalRuit && uGangLicht > 0.05));
      if (isRuit && abs(n.y) < 0.85) {
        float diag = (vP.x * 0.62 - vP.z * 0.58) + vP.y * 1.15;
        float g = fract(diag * 0.36);
        float fw = max(fwidth(diag * 0.36), 0.008);
        float band1 = smoothstep(0.14 - fw, 0.14 + fw, g) * (1.0 - smoothstep(0.24 - fw, 0.24 + fw, g));
        float band2 = smoothstep(0.29 - fw, 0.29 + fw, g) * (1.0 - smoothstep(0.33 - fw, 0.33 + fw, g));
        float glans = clamp(band1 + band2, 0.0, 1.0);
        if (uBrandt < 0.5) {
          vec3 dagGlas = isBrandRuit ? vec3(0.28, 0.39, 0.48) : k;
          vec3 hemelGlans = mix(dagGlas, vec3(0.88, 0.93, 0.96), 0.42);
          k = mix(dagGlas, hemelGlans, glans);
          if (isBoekRuit) {
            float boven = smoothstep(2.60, 2.66, vP.y);
            k = mix(k, k * 0.78, boven);
          }
        } else if (isBoekRuit) {
          vec3 donkerWinkel = vec3(0.10, 0.15, 0.21);
          float onderEtalage = (1.0 - smoothstep(1.35, 2.25, vP.y)) * smoothstep(0.42, 0.56, vP.y);
          float spotGolf = 0.5 + 0.5 * sin(vP.x * 0.95 + vP.z * 0.65);
          float spot = smoothstep(0.35, 0.85, spotGolf);
          vec3 warmEtalage = vec3(0.48, 0.38, 0.23);
          k = mix(donkerWinkel, warmEtalage, onderEtalage * (0.28 + 0.42 * spot));
          k = mix(k, vec3(0.24, 0.34, 0.44), glans * 0.34);
        } else if (isMonastic) {
          float maanRuit = smoothstep(0.10, 0.45, dot(n, uMaanDir));
          vec3 donkerKantoor = vec3(0.08, 0.14, 0.21);
          vec3 spiegel = mix(vec3(0.19, 0.30, 0.40), vec3(0.31, 0.44, 0.56), maanRuit);
          vec3 kUit = mix(donkerKantoor, spiegel, glans * 0.44);
          vec3 kAan = mix(vec3(0.96, 0.78, 0.36), vec3(0.99, 0.90, 0.58), glans * 0.45);
          float halAan = isHalRuit ? uGangLicht : 0.0;
          k = mix(kUit, kAan, halAan);
        } else if (isBrandRuit) {
          vec3 honing = vec3(0.96, 0.78, 0.36);
          vec3 hart = vec3(0.99, 0.90, 0.58);
          k = mix(honing, hart, glans * 0.45);
        } else {
          float maanRuit = smoothstep(0.10, 0.45, dot(n, uMaanDir));
          vec3 spiegel = mix(vec3(0.20, 0.31, 0.41), vec3(0.33, 0.46, 0.58), maanRuit);
          k = mix(k, spiegel, glans * 0.42);
        }
      }

      // 3. Lamplicht bij nacht: gefocuste goudgele lantaarncirkels, warme gevelgloed & koplampen.
      if (!ruitBrandtNu && !isBoekRuit && !isRuit) {
        float lp = klLamp(vP, n);
        if (lp > 0.001) {
          vec3 warmSpill = abs(n.y) < 0.45 ? mix(k * vec3(1.58, 1.34, 0.90), vec3(0.96, 0.76, 0.38), 0.40) : uLampKleur;
          k = mix(k, warmSpill, lp);
        }
      }

      // 4. Schemer: slanke, langgerekte handgetekende plassen met dunne inktrand en oranje luchtweerspiegeling.
      if (uPlassen > 0.5 && (s == ${id.straat} || s == ${id.parkeervak}) && abs(n.y) > 0.85) {
        float pf = klRuis(vec3(vP.x * 0.17 + 3.4, 1.3, vP.z * 0.38 - 1.2))
                 + 0.40 * klRuis(vec3(vP.x * 0.36 + 9.0, 2.7, vP.z * 0.52));
        float fw = max(fwidth(pf), 0.01);
        float inPlas = smoothstep(0.69 - fw, 0.69 + fw, pf);
        float randPlas = smoothstep(0.645 - fw, 0.645 + fw, pf) * (1.0 - inPlas);
        float rimpel = smoothstep(0.45, 0.55, sin(vP.z * 9.0 + klRuis(vec3(vP.x * 0.9, 0.0, vP.z * 0.9)) * 2.5));
        vec3 spiegel = mix(uPlasKleur * 0.86, vec3(0.98, 0.84, 0.55), rimpel * 0.38);
        k = mix(k, spiegel, inPlas * 0.84);
        k = mix(k, uInktKleur, randPlas * 0.86);
      }

      // Strip: arcering. Op een muur in de schaduw staan korte liggende pennenstreepjes, in groepjes en niet
      // overal, vast aan de muur: de tekenaar zet schaduw met lijnen, niet met een donkerder verfvlak alleen.
      if (uStrip > 0.5 && !licht && !isRuit && abs(n.y) < 0.35 && dist < 46.0 && vP.y > 0.45) {
        vec3 tangA = normalize(vec3(-nVast.z, 0.0, nVast.x));
        float ua = dot(vP, tangA), va = vP.y;
        float rijA = floor(va / 0.21);
        float fva = fract(va / 0.21);
        float fwA = max(fwidth(va / 0.21), 0.01);
        vec2 blok = floor(vec2(ua / 2.6 + rijA * 0.37, va / 1.25));
        float kansA = klHash(vec3(blok, floor(dot(vP, nVast) * 1.3) + 3.3));
        float langs = fract(ua / 1.15 + klHash(vec3(rijA, 4.1, blok.y)));
        float streep = (1.0 - smoothstep(0.05, 0.05 + fwA * 1.5, abs(fva - 0.5)))
                     * step(0.40, kansA) * smoothstep(0.0, 0.06, langs) * (1.0 - smoothstep(0.62, 0.70, langs));
        float fadeA = (1.0 - smoothstep(22.0, 44.0, dist)) * (1.0 - smoothstep(0.30, 0.50, fwA));
        k = mix(k, uInktKleur, streep * fadeA * 0.62);
      }
      // Strip: ook op de grond is schaduw getekend: schuine pennenstreepjes in groepjes waar een slagschaduw ligt.
      if (uStrip > 0.5 && inSlag && n.y > 0.85 && dist < 40.0) {
        float dg = (vP.x + vP.z) * 0.7071, lg = (vP.x - vP.z) * 0.7071;
        float fg = fract(dg / 0.26);
        float fwG = max(fwidth(dg / 0.26), 0.01);
        vec2 blokG = floor(vec2(dg / 1.9, lg / 3.1));
        float langsG = fract(lg / 1.6 + klHash(vec3(floor(dg / 0.26), 2.7, blokG.y)));
        float streepG = (1.0 - smoothstep(0.045, 0.045 + fwG * 1.5, abs(fg - 0.5)))
                      * step(0.45, klHash(vec3(blokG, 8.8))) * smoothstep(0.0, 0.07, langsG) * (1.0 - smoothstep(0.55, 0.66, langsG));
        float fadeG = (1.0 - smoothstep(18.0, 38.0, dist)) * (1.0 - smoothstep(0.30, 0.50, fwG));
        k = mix(k, uInktKleur, streepG * fadeG * 0.55);
      }
      gl_FragColor = vec4(klNevel(klVerf(k, vP), length(cameraPosition - vP)), 1.0);
    }`,
  side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2,
});

// ---- Ronde vormen (kruinen, keien, de Porsche): zuivere vlakke Hergé-celkleuring zonder 3D-schaduwvlekken!
const rompShader = (vakken, palet, id) => new THREE.ShaderMaterial({
  // uAuto: dit materiaal tekent de Porsche (dan zijn de plekken in de coördinaten van de auto); uRem: remlicht 0..1
  uniforms: { palet: { value: palet }, uAuto: { value: 0 }, uRem: { value: 0 }, ...LICHT },
  vertexShader: `
    attribute vec2 vak;
    varying vec2 vVak;
    varying vec3 vN;
    varying vec3 vP;
    varying vec3 vEigen;      // de plek op het voorwerp zelf (bij de auto: in de maten van de auto)
    void main() {
      vVak = vak;
      vEigen = position;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vN = normalize(mat3(modelMatrix) * normal);
      vP = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
  fragmentShader: `
    uniform vec3 palet[${vakken * 2}];
    uniform float uAuto, uRem;
    varying vec3 vEigen;
    varying vec2 vVak;
    varying vec3 vN;
    varying vec3 vP;
    ${RUIS}
    ${SLAGCODE}
    void main() {
      vec3 n = normalize(vN);
      int s = int(vVak.x + 0.5);
      float rand = uKlare > 0.5 ? 0.12 : (-0.12 + 0.16 * klRuis(vP * 1.7));
      bool licht = vVak.y > 0.5 && dot(n, uZon) > rand && !klSlag(vP, n, 0.32);
      // Strip: een kruin is één toon. Met een zonkant en een schaduwkant is hij een belichte bol (overdag harde
      // schuine vlakken); alleen de onderste plukken (toon 0 in het model) blijven donker, als getekende onderkant.
      if (uStrip > 0.5 && (s == ${id.blad_a} || s == ${id.blad_b} || s == ${id.blad_c})) licht = vVak.y > 0.5;
      vec3 k = palet[s * 2 + (licht ? 0 : 1)];
      // De achterlichten van de Porsche zijn de vlakken van het model zelf: de lichte band onder de motorklep (52
      // tot 61 cm hoog, helemaal achteraan), links en rechts vanaf 43 cm uit het midden. Bij het remmen worden
      // precies die vlakken rood. (Eerst lagen er losse rode vlakjes voor: die zweefden ernaast.)
      bool remlamp = uAuto > 0.5 && s == ${id.wit} && vEigen.z < -1.6 && vEigen.y > 0.50 && vEigen.y < 0.62 && abs(vEigen.x) > 0.43;

      // Zuivere Ligne Claire Porsche-lak (zoals de rode Porsche op het voorbeeld!):
      // ÉÉN volledig egaal kleurvlak over de hele koets (nul rafelig 3D-polygoonschaduw!), met alleen een strakke
      // donkere onderrand (n.y < -0.18) en één smalle kalme lichtbaan langs de dakronding.
      if (s == ${id.porsche} || s == ${id.autolak}) {
        k = n.y < -0.18 ? palet[s * 2 + 1] : palet[s * 2];
        float kroon = smoothstep(0.88, 0.91, n.y);
        vec3 hoogTint = uBunker > 0.5 ? vec3(0.24, 0.35, 0.46) : vec3(0.45, 0.62, 0.76);
        // In de sfeer Strip vervalt die lichtbaan: de blauwige tint is daar donkerder dan de bleke lak en gaf
        // zachte donkere vlekken op de achterspatborden. In drie inkten is de lak één egaal vlak.
        k = mix(k, hoogTint, kroon * 0.55 * (1.0 - uStrip));
      } else if (s == ${id.metaal}) {
        // Strakke egale Fuchs-velgen zonder onrustige 3D-schaduwfacetten
        k = palet[s * 2];
      } else if (s == ${id.autoraam}) {
        // Strakke, zuivere Ligne Claire autoruiten met één diagonale glansstreep (zoals op de rode Porsche!)
        k = palet[s * 2];
        float diag = (vP.x + vP.z) * 1.35 + vP.y * 2.0;
        float g = fract(diag * 0.55);
        float fw = max(fwidth(diag * 0.55), 0.014);
        float streep = smoothstep(0.20 - fw, 0.20 + fw, g) * (1.0 - smoothstep(0.31 - fw, 0.31 + fw, g));
        vec3 ruitGlans = uBunker > 0.5 ? vec3(0.46, 0.61, 0.72) : vec3(0.92, 0.96, 0.99);
        k = mix(k, ruitGlans, streep * 0.55);
      } else if (s == ${id.blad_a} || s == ${id.blad_b} || s == ${id.blad_c}) {
        // Spaarzame, fijne Hergé-bladboogjes in de kruinen
        float dist = length(cameraPosition - vP);
        if (licht && n.y > 0.14 && dist < 58.0) {
          vec3 cel = floor(vP * 0.85);
          vec3 f = fract(vP * 0.85) - 0.5;
          float h = klHash(cel + vec3(3.7, 1.1, 8.3));
          float drempel = uKlare > 0.5 ? 0.80 : 0.66;
          if (h > drempel) {
            float r = length(vec2(f.x, f.y + 0.12));
            float fw = max(fwidth(r), 0.012);
            float boog = (1.0 - smoothstep(0.014 - fw, 0.014 + fw, abs(r - 0.24)))
                       * smoothstep(-0.04, 0.06, f.y + 0.12)
                       * (1.0 - smoothstep(0.18, 0.24, abs(f.z)));
            float dichtbij = 1.0 - smoothstep(38.0, 58.0, dist);
            k = mix(k, uInktKleur, boog * dichtbij * 0.72);
          }
        }
      } else if (s == ${id.lamp}) {
        k = uBrandt > 0.5 ? vec3(1.0, 0.95, 0.65) : vec3(0.86, 0.90, 0.93);
      }

      if (s != ${id.lamp} && s != ${id.porsche} && s != ${id.autowiel} && s != ${id.metaal}) {
        float lp = klLamp(vP, n);
        if (lp > 0.001) {
          k = mix(k, uLampKleur, 0.72 * lp);
        }
      }

      if (remlamp) k = mix(k, vec3(0.86, 0.20, 0.14), uRem);
      gl_FragColor = vec4(klNevel(klVerf(k, vP), length(cameraPosition - vP)), 1.0);
    }`,
  polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2,
});

// ---- De omtrek van ronde vormen: in zuivere Klare Lijn 100% constante, gladde dikte zonder zwel-knobbels!
// Slot 'lamp' (en op de Porsche ook 'autoraam') wordt overgeslagen zodat de BackSide-omtrek nooit als zwart vlak of stippel door glas steekt.
const rompRand = (lampSlot = -1, extraSkipSlot = -1) => new THREE.ShaderMaterial({
  uniforms: { inkt: { value: new THREE.Color() }, dikte: { value: 2 }, maat: { value: new THREE.Vector2(1, 1) }, zwel: { value: HAND.zwel },
    uNevel: LICHT.uNevel, uNevelMaat: LICHT.uNevelMaat, uKlare: LICHT.uKlare },
  vertexShader: `
    attribute vec2 vak;
    uniform float dikte;
    uniform float zwel;
    uniform float uKlare;
    uniform vec2 maat;
    varying float vAfstand;
    ${RUIS}
    void main() {
      int s = int(vak.x + 0.5);
      if (s == ${lampSlot} || s == ${extraSkipSlot}) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        vAfstand = 0.0;
        return;
      }
      vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      vec4 n = projectionMatrix * vec4(normalize(normalMatrix * normal), 0.0);
      vec2 r = n.xy * maat;                       // richting op het scherm, in pixels
      float l = max(length(r), 1e-5);
      float d = uKlare > 0.5
        ? dikte * 0.95
        : dikte * (1.0 + zwel * 0.75 * klRuis(position * (0.55 + 6.0 / max(p.w, 1.0))));
      p.xy += (r / l) * d * 2.0 / maat * p.w;
      vAfstand = p.w;
      gl_Position = p;
    }`,
  fragmentShader: `
    uniform vec3 inkt, uNevel, uNevelMaat;
    varying float vAfstand;
    void main() { gl_FragColor = vec4(mix(inkt, uNevel, 0.8 * uNevelMaat.z * smoothstep(uNevelMaat.x, uNevelMaat.y, vAfstand)), 1.0); }`,
  side: THREE.BackSide,
});

// ---- De lijnen. Zuivere Ligne Claire in zowel Dag als Nacht: constante, ononderbroken, kaarsrechte Rotring-lijn,
// alle patroon-arcering (klStap > 0) uit én flauwe 3D-polygoonfacetten weggefilterd op crease-hoek!
const lijnShader = (creaseLim = 0.58) => new THREE.ShaderMaterial({
  uniforms: {
    uInkt: { value: new THREE.Color() }, uRes: { value: new THREE.Vector2(1, 1) }, uLijn: { value: HAND.lijn },
    uBinnen: { value: HAND.binnen }, uBibber: { value: HAND.bibber }, uGolf: { value: HAND.golf }, uZwel: { value: HAND.zwel },
    uHapert: { value: new THREE.Vector3(...HAND.hapert) }, uPx: { value: 1 }, uNevel: LICHT.uNevel, uNevelMaat: LICHT.uNevelMaat,
    uKlare: LICHT.uKlare, uCrease: { value: creaseLim },
  },
  vertexShader: `
    attribute vec3 aStart;
    attribute vec3 aEnd;
    attribute vec3 klNA;
    attribute vec3 klNB;
    attribute float klDik;
    attribute float klVer;
    attribute float klStap;
    uniform vec2 uRes;
    uniform float uLijn, uBinnen, uBibber, uPx, uKlare, uCrease;
    varying vec3 vWereldW;      // plek in de wereld, gedeeld door w (zie onder)
    varying float vInvW;
    varying float vDwars;       // pixels uit het midden van de rechte lijn
    varying float vLangs;       // pixels vanaf het begin
    varying float vLengte;
    varying float vHalve;       // halve dikte in pixels
    varying float vSoort;       // 0 omtrek, 1 binnenwerk, 2 patroon
    varying float vOver;        // hoeveel pixels de streep voorbij zijn eindpunt doorschiet
    void main() {
      vec3 ws = (modelMatrix * vec4(aStart, 1.0)).xyz;
      vec3 we = (modelMatrix * vec4(aEnd, 1.0)).xyz;
      mat3 nm = mat3(modelMatrix);
      vec3 nA = normalize(nm * klNA);
      vec3 nB = normalize(nm * klNB);
      vec4 vs = viewMatrix * vec4(ws, 1.0), ve = viewMatrix * vec4(we, 1.0);
      float nz = -0.45;
      vec3 kijk = cameraPosition - 0.5 * (ws + we);
      float afstand = length(kijk);
      bool omtrek = dot(nA, kijk) * dot(nB, kijk) <= 0.0;
      float binnenFactor = uKlare > 0.5 ? 0.78 : uBinnen;
      float maat = klDik * (omtrek ? 1.0 : binnenFactor) * clamp(sqrt(30.0 / max(afstand, 0.01)), 0.68, 1.0);
      if (klVer > 0.0) maat *= 1.0 - smoothstep(0.6 * klVer, klVer, afstand);
      if (uKlare > 0.5) {
        // 1. Alle patroon-arcering (klinkers, dakpannen, steenvoegen) uit voor zuivere egale kleurvlakken!
        if (klStap > 0.0) maat = 0.0;
        // 2. Crease-hoek filter: verberg flauwe 3D-polygoonfacetten binnen vormen, behoud silhouetten & echte hoeken!
        if (!omtrek && dot(nA, nB) > uCrease) maat = 0.0;
      } else if (klStap > 0.0) {
        maat *= smoothstep(2.6, 5.2, klStap * abs(dot(nA, kijk)) / (afstand * afstand) * uPx);
      }
      if ((vs.z > nz && ve.z > nz) || maat < 0.02) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      // Een eind achter de camera: afsnijden op het dichtbijvlak, anders slaat de deling door w om.
      if (vs.z > nz) { float t = (nz - vs.z) / (ve.z - vs.z); vs = mix(vs, ve, t); ws = mix(ws, we, t); }
      else if (ve.z > nz) { float t = (nz - ve.z) / (vs.z - ve.z); ve = mix(ve, vs, t); we = mix(we, ws, t); }
      vec4 cs = projectionMatrix * vs, ce = projectionMatrix * ve;
      vec2 ns = cs.xy / cs.w, ne = ce.xy / ce.w;
      vec2 r = (ne - ns) * uRes * 0.5;
      float len = length(r);
      vec2 d = len > 1e-4 ? r / len : vec2(1.0, 0.0);
      vec2 dwars = vec2(-d.y, d.x);
      float halve = 0.5 * uLijn * maat;
      float bib = uKlare > 0.5 ? 0.0 : uBibber;
      float ruim = max(halve, 0.55) * 1.5 + bib * 2.2 + 1.5;
      float uit = max(halve, 0.55) + bib + 1.5;
      bool eind = position.y > 0.5;
      vec4 c = eind ? ce : cs;
      vec2 plek = (eind ? ne : ns) + (dwars * position.x * ruim + d * (eind ? uit : -uit)) * 2.0 / uRes;
      gl_Position = vec4(plek, c.z / c.w, 1.0);
      vDwars = position.x * ruim;
      vLangs = eind ? len + uit : -uit;
      vLengte = len;
      vHalve = halve;
      vSoort = omtrek ? 0.0 : (klStap > 0.0 ? 2.0 : 1.0);
      vOver = uKlare > 0.5 ? 0.0 : (0.3 + 1.6 * fract(sin(dot(aStart, vec3(12.9898, 78.233, 37.719))) * 43758.5453) * smoothstep(2.0, 10.0, len));
      vInvW = 1.0 / c.w;
      vWereldW = (eind ? we : ws) * vInvW;
    }`,
  fragmentShader: `
    uniform vec3 uInkt, uHapert, uNevel, uNevelMaat;
    uniform float uBibber, uGolf, uZwel, uPx, uKlare;
    varying vec3 vWereldW;
    varying float vInvW, vDwars, vLangs, vLengte, vHalve, vSoort, vOver;
    ${RUIS}
    float trapRuis(vec3 p, float golf, float pxPerMeter, float schuif) {
      float trap = log2(max(golf / pxPerMeter, 1e-4) / 0.04);
      float t0 = floor(trap);
      float s = 0.04 * exp2(t0);
      return mix(klRuis(p / s + schuif), klRuis(p / (2.0 * s) + schuif), trap - t0);
    }
    void main() {
      float midden = 0.0;
      float halve = vHalve;
      if (uKlare < 0.5) {
        vec3 p = vWereldW / vInvW;
        float ppm = uPx * vInvW;
        float kort = trapRuis(p, uGolf, ppm, 0.0);
        float lang = trapRuis(p, uGolf * 3.1, ppm, 17.0);
        float gat = trapRuis(p, uGolf * 5.5, ppm, 41.0);
        float rust = smoothstep(1.5, 9.0, vLengte);
        midden = uBibber * rust * (0.7 * kort + 1.25 * lang * abs(lang));
        halve = vHalve * (1.0 + uZwel * rust * (0.85 * lang + 0.3 * kort));
        float weg = vSoort < 0.5 ? uHapert.x : (vSoort < 1.5 ? uHapert.y : uHapert.z);
        halve *= smoothstep(weg * 1.3 - 0.65, weg * 1.3 - 0.45, gat);
      }
      // Constante, vloeiende anti-aliased Klare Lijn: nooit onderbroken, nooit gekarteld.
      float dunDek = smoothstep(0.05, 0.45, halve);
      float tekenHalve = max(halve, 0.48);
      float binnen = min(vLangs + vOver, vLengte + vOver - vLangs);
      float a = dunDek * (1.0 - smoothstep(tekenHalve - 0.48, tekenHalve + 0.48, abs(vDwars - midden))) * smoothstep(-0.55, 0.55, binnen);
      if (a < 0.03) discard;
      gl_FragColor = vec4(mix(uInkt, uNevel, 0.8 * uNevelMaat.z * smoothstep(uNevelMaat.x, uNevelMaat.y, 1.0 / vInvW)), a);
    }`,
  transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
});

// ---- De lucht: drie vlakke banden zoals in Claude's g-klare-lijn (maan en nachtwolken zijn aparte sprites).
const luchtShader = () => new THREE.ShaderMaterial({
  uniforms: {
    uLaag: { value: new THREE.Color() }, uMidden: { value: new THREE.Color() }, uHoog: { value: new THREE.Color() },
    uBand: { value: new THREE.Vector2(0.03, 0.1) }, uWolk: { value: 0 }, uVerf: { value: 0 },
  },
  vertexShader: `
    varying vec3 vR;
    void main() {
      vR = position;
      vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0);
      gl_Position = p.xyww;                      // altijd op het verste vlak
    }`,
  fragmentShader: `
    uniform vec3 uLaag, uMidden, uHoog;
    uniform vec2 uBand;
    uniform float uWolk, uVerf;
    varying vec3 vR;
    ${RUIS}
    void main() {
      vec3 r = normalize(vR);
      float bult = abs(klRuis(vec3(r.x * 15.0, 0.3, r.z * 15.0))) + 0.6 * abs(klRuis(vec3(r.x * 34.0, 4.7, r.z * 34.0)));
      float grof = klRuis(vec3(r.x * 2.6, 9.1, r.z * 2.6));
      float h = r.y;
      float g1 = uBand.x + uWolk * (0.022 * grof - 0.014 * bult);
      float g2 = uBand.y + uWolk * (0.05 * grof - 0.034 * bult);
      vec3 k = h < g1 ? uLaag : (h < g2 ? uMidden : uHoog);
      // Strip, verf: de lucht is een was. Lichter aan de horizon, donkerder bovenin, met trage wolkige vlekken en
      // dezelfde papierkorrel als de rest van het vel.
      if (uVerf > 0.001) {
        vec3 was = mix(uLaag, uHoog, smoothstep(-0.02, 0.55, h));
        was *= 1.0 + 0.07 * klRuis(vec3(r.x * 2.3, h * 4.0, r.z * 2.3)) + 0.035 * klRuis(vec3(r.x * 7.0, h * 9.0 + 3.0, r.z * 7.0));
        float korrel = 0.7 * klRuis(vec3(gl_FragCoord.xy * 0.85, 5.0)) + 0.5 * klRuis(vec3(gl_FragCoord.xy * 0.31, 9.0));
        was += (0.014 + 0.026 * (1.0 - dot(was, vec3(0.3, 0.59, 0.11)))) * korrel;
        k = mix(k, was, uVerf);
      }
      gl_FragColor = vec4(k, 1.0);
    }`,
  side: THREE.BackSide, depthWrite: false, depthTest: true,
});

let palet, vakNamen, lijn, pLijnMat = null, rand, pRandMat = null, lucht, wolken = [], wolkBasis = [], lampen = [], lampKegels = [], lampKegelMat = null, maan = null, sterren = null, boekhandelBorden = null, erfDetails = null, lampGlasMat = null, lampPitMat = null, slagMat, lijnMaat = 1;
let stijlNaam = 'bunker', lichtNaam = 'nacht';
const slagDoel = new THREE.WebGLRenderTarget(SLAGMAAT, SLAGMAAT, { depthTexture: new THREE.DepthTexture(SLAGMAAT, SLAGMAAT, THREE.UnsignedIntType) });
slagDoel.depthTexture.minFilter = slagDoel.depthTexture.magFilter = THREE.NearestFilter;
const slagCam = new THREE.OrthographicCamera(-100, 100, 100, -100, 100, 900);
const slagMidden = new THREE.Vector3(-10, 0, 10);
let slagVeld = 0;
const diepteMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
let slagMeshes = [];

function slagKaart() {
  const z = LICHT.uZon.value;
  slagVeld = Math.min(280, Math.max(55, camera.position.distanceTo(stuur.target) * 1.25));
  slagMidden.copy(stuur.target).setY(0);
  slagCam.left = slagCam.bottom = -slagVeld;
  slagCam.right = slagCam.top = slagVeld;
  slagCam.updateProjectionMatrix();
  slagCam.position.copy(slagMidden).addScaledVector(z, 500);
  slagCam.up.set(0, 1, 0);
  slagCam.lookAt(slagMidden);
  slagCam.updateMatrixWorld();
  LICHT.uLichtMat.value.multiplyMatrices(slagCam.projectionMatrix, slagCam.matrixWorldInverse);
  const zichtbaar = scene.children.map((k) => k.visible);
  scene.children.forEach((k) => { k.visible = slagMeshes.includes(k); });
  scene.overrideMaterial = diepteMat;
  renderer.setRenderTarget(slagDoel);
  renderer.clear();
  renderer.render(scene, slagCam);
  renderer.setRenderTarget(null);
  scene.overrideMaterial = null;
  scene.children.forEach((k, i) => { k.visible = zichtbaar[i]; });
  LICHT.uSlagKaart.value = slagDoel.depthTexture;
}

const STAND_INFO = {
  hoekpand: ['Het hoekpand', 'Hoek Meentweg en Huizerweg, Blaricum'],
  kruising: ['De kruising', 'Zicht op het hoekpand en Bistrot Chapeau'],
  wijzer: ['De handwijzer', 'Bij de straatlantaarn met zicht op het hoekpand en de maan'],
  erf: ['Het erf · Kantoor', 'De Porsche op de oprit bij de Monastic-intercom'],
  straat: ['De straat', 'Terras bij Bistrot Chapeau en de kruising'],
  plein: ['Het plein', 'Langs de Albert Heijn en het dorpscentrum'],
  dorp: ['Het dorp', 'Vogelvlucht over het centrum van Blaricum'],
};

let standNaam = 'hoekpand';
let kleurReis = null;
let porsche = null;
let intercom = null;
let belHand = null;
let dorpFiguren = null;
let halSchim = null;
let gangLichtAan = 0;
let vogels = null;
let rondleiding = null;
let intro = null;
const isAfdruk = vraag.has('afdruk');

function werkCartoucheBij(titelOverride, subOverride) {
  const box = document.getElementById('cartouche');
  if (!box) return;
  if (isAfdruk) { box.hidden = true; return; }
  const info = STAND_INFO[standNaam] || ['Blaricum', 'Hoek Meentweg en Huizerweg'];
  const sm = STEMMINGEN[lichtNaam];
  const tEl = document.getElementById('cartouche-titel');
  const sEl = document.getElementById('cartouche-sub');
  if (tEl) tEl.textContent = titelOverride || `${info[0]} · ${sm.naam}`;
  if (sEl) sEl.textContent = subOverride || info[1];
}

function kleurDoelStaat(st, sm) {
  const hoog = sm.lucht.hoog || st.lucht;
  const laag = sm.lucht.laag || '#' + hex(st.lucht).map((v) => Math.round((v + (1 - v) * 0.4) * 255).toString(16).padStart(2, '0')).join('');
  const midden = sm.lucht.midden || hoog;
  const c = (h) => { const k = new THREE.Color(); zet(k, h); return k; };
  return {
    palet: paletRij(st, vakNamen, sm),
    hoog: c(hoog), midden: c(midden), laag: c(laag),
    hoogHex: hoog,
    band: new THREE.Vector2(...sm.lucht.band),
    wolk: sm.lucht.wolk,
    nevel: c(sm.nevel.kleur || laag),
    nevelMaat: new THREE.Vector3(sm.nevel.van, sm.nevel.tot, sm.nevel.max),
    brandt: sm.brandt ? 1 : 0,
    nacht: sm.nacht ? 1 : 0,
    plassen: sm.plassen || 0,
    klare: sm.klare || 0,
    bunker: sm.bunker || 0,
    strip: sm.strip ? 1 : 0,
    regen: sm.regen || 0,
    plasKleur: c(midden),
    inkt: c(sm.inkt || st.inkt),
    inktHex: sm.inkt || st.inkt,
    papier: st.papier,
    lijnMaat: st.lijn || 1,
    wolkenZichtbaar: sm.wolken,
    brandtAan: sm.brandt,
    zon: new THREE.Vector3(...zonRichting(sm)),
    st, sm,
  };
}

function pasKleurToe(a, b, t) {
  const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  for (let i = 0; i < palet.length; i++) palet[i] = a.palet[i] + (b.palet[i] - a.palet[i]) * e;
  lucht.uniforms.uHoog.value.lerpColors(a.hoog, b.hoog, e);
  lucht.uniforms.uMidden.value.lerpColors(a.midden, b.midden, e);
  lucht.uniforms.uLaag.value.lerpColors(a.laag, b.laag, e);
  lucht.uniforms.uBand.value.lerpVectors(a.band, b.band, e);
  lucht.uniforms.uWolk.value = a.wolk + (b.wolk - a.wolk) * e;
  LICHT.uNevel.value.lerpColors(a.nevel, b.nevel, e);
  LICHT.uNevelMaat.value.lerpVectors(a.nevelMaat, b.nevelMaat, e);
  LICHT.uBrandt.value = a.brandt + (b.brandt - a.brandt) * e;
  LICHT.uNacht.value = a.nacht + (b.nacht - a.nacht) * e;
  LICHT.uPlassen.value = a.plassen + (b.plassen - a.plassen) * e;
  LICHT.uKlare.value = a.klare + (b.klare - a.klare) * e;
  LICHT.uBunker.value = a.bunker + (b.bunker - a.bunker) * e;
  LICHT.uStrip.value = a.strip + (b.strip - a.strip) * e;
  lucht.uniforms.uVerf.value = LICHT.uStrip.value;
  LICHT.uRegen.value = a.regen + (b.regen - a.regen) * e;
  LICHT.uPlasKleur.value.lerpColors(a.plasKleur, b.plasKleur, e);
  LICHT.uInktKleur.value.lerpColors(a.inkt, b.inkt, e);
  lijn.material.uniforms.uInkt.value.copy(LICHT.uInktKleur.value);
  if (pLijnMat) pLijnMat.uniforms.uInkt.value.copy(LICHT.uInktKleur.value);
  rand.uniforms.inkt.value.copy(LICHT.uInktKleur.value);
  if (pRandMat) pRandMat.uniforms.inkt.value.copy(LICHT.uInktKleur.value);
  if (boekhandelBorden) boekhandelBorden.zetNacht(LICHT.uNacht.value);
  if (erfDetails) erfDetails.zetNacht(LICHT.uNacht.value);
  if (lampGlasMat) {
    const br = LICHT.uBrandt.value;
    lampGlasMat.color.setRGB(0.82 + 0.18 * br, 0.90 + 0.04 * br, 0.94 - 0.34 * br);
    lampGlasMat.opacity = 0.24 + 0.14 * br;
  }
  if (lampPitMat) {
    const br = LICHT.uBrandt.value;
    lampPitMat.color.setRGB(0.85 + 0.15 * br, 0.88 + 0.08 * br, 0.90 - 0.22 * br);
  }
  if (lampKegelMat) lampKegelMat.uniforms.uAan.value = LICHT.uBrandt.value;
  LICHT.uGangLicht.value = gangLichtAan * LICHT.uBrandt.value;
  if (intercom && !intro) intercom.zetStaat(LICHT.uBrandt.value, 0, 0, gangLichtAan, -1);
  if (porsche) porsche.zetLicht(LICHT.uBrandt.value, LICHT.uInktKleur.value, lichtNaam);
}

let huidigeKleurStaat = null;
function kleur(naam, licht, meteen = false) {
  stijlNaam = STIJLEN[naam] ? naam : stijlNaam;
  lichtNaam = STEMMINGEN[licht] ? licht : lichtNaam;
  const st = STIJLEN[stijlNaam], sm = stripSfeer ? stripStemming(lichtNaam) : STEMMINGEN[lichtNaam];
  const doel = kleurDoelStaat(st, sm);
  document.querySelector('.kader').style.background = doel.hoogHex;
  slagMat.color.set(st.inkt);
  lijnMaat = doel.lijnMaat;
  wolken.forEach((w, i) => { w.material.map = wolkBeeld(st, i % 3, !!sm.nacht); w.visible = sm.wolken && !stripSfeer; });
  for (const l of lampen) l.visible = sm.brandt;
  for (const k of lampKegels) k.visible = sm.brandt;
  if (maan) maan.visible = !!sm.nacht;
  if (sterren) sterren.visible = !!sm.nacht;
  if (sm.lamplicht) zet(LICHT.uLampKleur.value, sm.lamplicht);
  if (vogels) vogels.group.visible = !sm.brandt;
  const anders = LICHT.uZon.value.distanceTo(doel.zon) > 1e-4 || !LICHT.uSlagKaart.value;
  LICHT.uZon.value.copy(doel.zon);
  if (anders && SLAG) slagKaart();
  maat();
  document.documentElement.style.setProperty('--papier', st.papier);
  document.documentElement.style.setProperty('--inkt', st.inkt);
  for (const k of document.querySelectorAll('[data-tijd]')) k.setAttribute('aria-pressed', String(k.dataset.tijd === lichtNaam));
  werkCartoucheBij();

  if (meteen || !huidigeKleurStaat || isAfdruk || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    pasKleurToe(doel, doel, 1);
    huidigeKleurStaat = doel;
    kleurReis = null;
  } else {
    // Momentopname van huidige toestand zodat snelle wissels nooit verspringen.
    const van = {
      palet: new Float32Array(palet),
      hoog: lucht.uniforms.uHoog.value.clone(),
      midden: lucht.uniforms.uMidden.value.clone(),
      laag: lucht.uniforms.uLaag.value.clone(),
      band: lucht.uniforms.uBand.value.clone(),
      wolk: lucht.uniforms.uWolk.value,
      nevel: LICHT.uNevel.value.clone(),
      nevelMaat: LICHT.uNevelMaat.value.clone(),
      brandt: LICHT.uBrandt.value,
      nacht: LICHT.uNacht.value,
      plassen: LICHT.uPlassen.value,
      klare: LICHT.uKlare.value,
      bunker: LICHT.uBunker.value,
      strip: LICHT.uStrip.value,
      regen: LICHT.uRegen.value,
      plasKleur: LICHT.uPlasKleur.value.clone(),
      inkt: LICHT.uInktKleur.value.clone(),
    };
    kleurReis = { t0: performance.now(), duur: 750, van, naar: doel };
    huidigeKleurStaat = doel;
  }
}

// Eén heldere schakelaar voor deze ene Klare Lijn-stijl: Nacht of Dag.
// `stripSfeer`: de sfeer Strip is gekozen; elke stemming krijgt dan haar variant in drie inkten (stemmingen.js).
let stripSfeer = false;
function zetTijd(tijd, meteen = false) {
  if (tijd === 'dag') kleur('klareDag', 'dag', meteen);
  else kleur('bunker', 'nacht', meteen);
}

// Wolken als tekening, uit de hand: bij nacht exact Claude's lange, dunne nachtflarden met maanverlichte bovenrand.
const wolkCache = new Map();
function wolkBeeld(st, soort = 0, nacht = false) {
  if (st.wolkvorm !== 'gouache' && !nacht) soort = 0;
  const sleutel = st.naam + soort + (nacht ? 'nacht' : '');
  if (wolkCache.has(sleutel)) return wolkCache.get(sleutel);
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 420;
  const g = c.getContext('2d');
  let zaad = 7;
  const kans = () => (zaad = (zaad * 16807) % 2147483647) / 2147483647;
  if (nacht) {
    // Nachtwolken in rustige Hergé-stijl: lange slanke flarden met een ingetogen zilverblauwe maanlichtrand (niet overdreven!).
    zaad = 11 + soort * 97;
    const flard = (x0, x1, y, dik, kleur_) => {
      g.fillStyle = kleur_;
      g.beginPath();
      g.moveTo(x0, y);
      for (let i = 1; i <= 6; i++) g.quadraticCurveTo(x0 + (x1 - x0) * (i - 0.5) / 6, y - dik * (0.5 + kans() * 0.85), x0 + (x1 - x0) * i / 6, y - (i < 6 ? dik * 0.22 * kans() : 0));
      for (let i = 5; i >= 0; i--) g.quadraticCurveTo(x0 + (x1 - x0) * (i + 0.5) / 6, y + dik * (0.4 + kans() * 0.65), x0 + (x1 - x0) * i / 6, y + (i > 0 ? dik * 0.18 * kans() : 0));
      g.fill();
    };
    for (const [x0, x1, y, dik] of [[60, 900, 148, 26], [210, 990, 232, 20], [35, 650, 308, 15]]) {
      const s = (kans() - 0.5) * 55;
      // 1. Ingetogen zilverblauwe maanrand (net zichtbaar zoals in het voorbeeldplaatje, nooit schel wit)
      flard(x0 + s + 10, x1 + s - 8, y + 4, dik * 0.90, '#627c94');
      // 2. Zachte nachtblauwe overgangsband
      flard(x0 + s + 4, x1 + s - 4, y + 1, dik * 0.94, '#3a5064');
      // 3. Donkere middernacht-wolkkern
      flard(x0 + s + 8, x1 + s - 12, y - 2, dik * 0.82, '#243446');
    }
  } else if (st.wolkvorm === 'gouache') {
    const bollen = [[155, 250, 72], [265, 212, 98], [405, 185, 124], [565, 202, 112], [705, 232, 92], [825, 252, 72], [912, 266, 52]]
      .map(([x, y, r]) => [x + (kans() - 0.5) * 20, y + (kans() - 0.5) * 14, r * (0.92 + kans() * 0.16), 0.64 + kans() * 0.12]);
    g.fillStyle = st.wolk;
    g.beginPath();
    for (const [x, y, r, plat] of bollen) { g.moveTo(x + r, y); g.ellipse(x, y, r, r * plat, 0, 0, Math.PI * 2); }
    g.rect(145, 240, 765, 58);
    g.fill();
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = st.wolkgrijs || '#9aa9b6';
    g.beginPath();
    g.moveTo(0, 420);
    g.lineTo(0, 260);
    for (let x = 0; x <= 1024; x += 96) g.quadraticCurveTo(x + 48, 244 + kans() * 20, x + 96, 256 + kans() * 14);
    g.lineTo(1024, 420);
    g.closePath();
    g.fill();
    g.globalCompositeOperation = 'source-over';
  } else if (st.wolkvorm === 'band') {
    g.fillStyle = st.wolk;
    for (const [y, x0, x1, dik] of [[150, 40, 980, 46], [235, 190, 860, 34], [300, 20, 620, 22]]) {
      g.beginPath();
      g.moveTo(x0, y);
      g.bezierCurveTo(x0 + (x1 - x0) * 0.25, y - dik * (0.8 + kans() * 0.5), x0 + (x1 - x0) * 0.7, y - dik * (0.6 + kans() * 0.5), x1, y + (kans() - 0.5) * 8);
      g.bezierCurveTo(x0 + (x1 - x0) * 0.7, y + dik * (0.5 + kans() * 0.5), x0 + (x1 - x0) * 0.3, y + dik * (0.7 + kans() * 0.5), x0, y);
      g.fill();
    }
  } else {
    const bollen = [[170, 300, 90], [300, 250, 120], [460, 205, 150], [640, 235, 135], [800, 285, 100], [900, 310, 70]]
      .map(([x, y, r]) => [x + (kans() - 0.5) * 16, y + (kans() - 0.5) * 12, r * (0.94 + kans() * 0.12), 0.92 + kans() * 0.16]);
    const teken = (extra, vul) => {
      g.fillStyle = vul;
      g.beginPath();
      for (const [x, y, r, plat] of bollen) { g.moveTo(x + r + extra, y); g.ellipse(x, y, r + extra, (r + extra) * plat, 0, 0, Math.PI * 2); }
      g.fill();
    };
    g.save();
    g.beginPath(); g.rect(0, 0, 1024, 340); g.clip();
    teken(9, st.inkt);
    teken(0, st.wolk);
    g.restore();
    g.fillStyle = st.inkt;
    g.beginPath();
    g.moveTo(92, 336); g.quadraticCurveTo(500, 328, 940, 337); g.lineTo(938, 345); g.quadraticCurveTo(500, 339, 96, 346);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  wolkCache.set(sleutel, t);
  return t;
}

// De volle maan van de sfeer Strip: een bleke schijf met een zachte hof en een paar vlekken.
let maanSikkel = null, maanVol = null;
function volleMaanBeeld() {
  if (maanVol) return maanVol;
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  // Een ruime hof die uitvloeit in de lucht: het enige zachte verloop in het beeld, naast de lantaarns.
  const hof = g.createRadialGradient(256, 256, 70, 256, 256, 254);
  hof.addColorStop(0, 'rgba(214, 222, 170, 0.42)');
  hof.addColorStop(0.45, 'rgba(214, 222, 170, 0.14)');
  hof.addColorStop(1, 'rgba(214, 222, 170, 0)');
  g.fillStyle = hof;
  g.fillRect(0, 0, 512, 512);
  g.fillStyle = '#dcdfae';
  g.beginPath(); g.arc(256, 256, 80, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(150, 170, 140, 0.20)';
  for (const [x, y, rr] of [[230, 234, 22], [276, 270, 28], [280, 222, 13], [238, 286, 14]]) { g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill(); }
  maanVol = new THREE.CanvasTexture(c);
  maanVol.colorSpace = THREE.SRGBColorSpace;
  return maanVol;
}

// De maansikkel met rustige, subtiele zilverblauwe hof (zoals op de referentieplaat, niet overdreven).
function maanBeeld() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const hof = g.createRadialGradient(128, 128, 28, 128, 128, 118);
  hof.addColorStop(0, 'rgba(170, 198, 224, 0.30)');
  hof.addColorStop(0.5, 'rgba(130, 162, 194, 0.10)');
  hof.addColorStop(1, 'rgba(130, 162, 194, 0)');
  g.fillStyle = hof;
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#faf3ca';
  g.beginPath(); g.arc(128, 128, 38, 0, Math.PI * 2); g.fill();
  g.globalCompositeOperation = 'destination-out';
  g.beginPath(); g.arc(144, 120, 34, 0, Math.PI * 2); g.fill();
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = 'rgba(116, 144, 176, 0.24)';
  g.beginPath(); g.arc(144, 120, 34, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Fijne handgetekende sterretjes hoog aan de nachthemel (zoals in het 4-luik van het kantoor!).
function bouwSterren() {
  const pos = [];
  let z = 31337;
  const r = () => (z = (z * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 200; i++) {
    const az = r() * Math.PI * 2;
    const el = 0.09 + r() * 0.78; // rustig verdeeld boven de daken
    const d = 1050;
    pos.push(Math.cos(az) * Math.cos(el) * d, Math.sin(el) * d, Math.sin(az) * Math.cos(el) * d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0xe6eef6, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.72, fog: false, depthWrite: false });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = -8;
  return pts;
}

// De gloed om een brandende lantaarn en Porsche-koplamp: zachte warme hof zoals in Claude's g-klare-lijn.
function gloedBeeld() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const hof = g.createRadialGradient(128, 128, 10, 128, 128, 124);
  hof.addColorStop(0, 'rgba(255, 238, 160, 0.75)');
  hof.addColorStop(0.35, 'rgba(252, 226, 130, 0.32)');
  hof.addColorStop(1, 'rgba(252, 226, 130, 0)');
  g.fillStyle = hof;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Subtiel handgetekend Kuifje / Ligne Claire uitlaatwolkje (luchtig blauwgrijs pufje met fijne donkere inktboogjes).
function uitlaatWolkBeeld() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const bollen = [[44, 68, 22], [65, 54, 26], [85, 68, 20], [63, 76, 22]];
  // Fijne donkere buitenomtrek (subtiel, niet te zwaar)
  g.fillStyle = 'rgba(10, 14, 18, 0.72)';
  g.beginPath();
  for (const [x, y, r] of bollen) { g.moveTo(x + r + 3.2, y); g.arc(x, y, r + 3.2, 0, Math.PI * 2); }
  g.fill();
  // Zacht blauwgrijs uitlaatpufje (past naadloos in de koele nachtlucht)
  g.fillStyle = 'rgba(164, 182, 198, 0.78)';
  g.beginPath();
  for (const [x, y, r] of bollen) { g.moveTo(x + r, y); g.arc(x, y, r, 0, Math.PI * 2); }
  g.fill();
  // Lichte kleine hooglicht-cirkel binnenin voor echt striptekening-gevoel
  g.fillStyle = 'rgba(206, 220, 232, 0.45)';
  g.beginPath();
  g.arc(62, 50, 12, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Pikzwarte noir-slagschaduw direct onder de rijdende Porsche 930 (zoals de harde zwarte schaduw onder de auto's in Bunker Hill).
function autoSchaduwBeeld() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(6, 8, 9, 0.94)';
  g.beginPath();
  g.roundRect(10, 10, 108, 236, 42);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---- Herstel van Bistrot Chapeau: het oorspronkelijke model verloor achter- en zijgevel + kruisdak.
// We bouwen precies aansluitend op de bestaande oostgevel (x=-31,56) en zuidgevel (z=17,64) de noord- en
// westgevel, de twee bovenramen, het volledige donkere kruisdak met dakpannenlijnen en de schoorsteen —
// met dezelfde vlakShader en lijnShader als de rest van Blaricum.
function bouwChapeauHerstel(vlakMat, lijnMat, id) {
  const vPos = [], vVak = [];
  const lPos = [], lN = [], lEig = [];

  const driehoek = (a, b, c, slot) => {
    vPos.push(...a, ...b, ...c);
    vVak.push(slot, 1, slot, 1, slot, 1);
  };
  const vierhoek = (a, b, c, d, slot) => { driehoek(a, b, c, slot); driehoek(a, c, d, slot); };
  const voegLijn = (a, b, nA, nB, dik = 1.0, ver = 0, stap = 0) => {
    lPos.push(...a, ...b);
    const enc = (v) => [Math.round(v[0] * 127), Math.round(v[1] * 127), Math.round(v[2] * 127), 0];
    lN.push(...enc(nA), ...enc(nB));
    lEig.push(dik, ver, stap);
  };
  const norm = (a, b, c) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const L = Math.hypot(nx, ny, nz) || 1;
    return [nx / L, ny / L, nz / L];
  };

  // Exacte maten van de bestaande oost- en zuidgevel van Bistrot Chapeau:
  const xW = -41.40, xO = -31.58, zN = 10.72, zZ = 17.60;
  const y0 = 0.08, yG = 4.12, yNok = 9.18, zNok = 14.15, xNok = -37.28;
  const brick = id.baksteen_rood >= 0 ? id.baksteen_rood : 15;
  // Het dak van Bistrot Chapeau heeft oranje pannen (dronefoto van de eigenaar, 2 december); het stond op lei.
  const dak = id.dak_oranje >= 0 ? id.dak_oranje : 23;
  const ruit = id.ruit_aan >= 0 ? id.ruit_aan : id.ruit_donker;
  const kozijn = id.kozijn_wit >= 0 ? id.kozijn_wit : 33;
  const zwart = id.zwart >= 0 ? id.zwart : 41;

  // 1. Noordgevel (baksteen) + bovenste topgevel dicht bij de nok.
  vierhoek([xW, y0, zN], [xO, y0, zN], [xO, yG + 0.06, zN], [xW, yG + 0.06, zN], brick);
  voegLijn([xW, y0, zN], [xW, yG, zN], [-1, 0, 0], [0, 0, -1], 1.0);
  voegLijn([xO, y0, zN], [xO, yG, zN], [1, 0, 0], [0, 0, -1], 1.0);

  // 2. Westgevel (baksteen) inclusief puntgevel tot aan de oost-westnok + twee nette bovenramen.
  vierhoek([xW, y0, zZ], [xW, y0, zN], [xW, yG + 0.06, zN], [xW, yG + 0.06, zZ], brick);
  driehoek([xW, yG, zZ], [xW, yG, zN], [xW, yNok, zNok], brick);
  voegLijn([xW, y0, zZ], [xW, yG, zZ], [-1, 0, 0], [0, 0, 1], 1.0);
  for (const rz of [12.55, 15.65]) {
    const rw = 0.56, ry0 = 4.65, ry1 = 6.05;
    vierhoek([xW - 0.04, ry0 - 0.07, rz + rw + 0.07], [xW - 0.04, ry0 - 0.07, rz - rw - 0.07],
      [xW - 0.04, ry1 + 0.07, rz - rw - 0.07], [xW - 0.04, ry1 + 0.07, rz + rw + 0.07], kozijn);
    vierhoek([xW - 0.06, ry0, rz + rw], [xW - 0.06, ry0, rz - rw],
      [xW - 0.06, ry1, rz - rw], [xW - 0.06, ry1, rz + rw], ruit);
    const wn = [-1, 0, 0];
    voegLijn([xW - 0.07, ry0, rz - rw], [xW - 0.07, ry1, rz - rw], wn, [0, 0, -1], 0.7);
    voegLijn([xW - 0.07, ry0, rz + rw], [xW - 0.07, ry1, rz + rw], wn, [0, 0, 1], 0.7);
    voegLijn([xW - 0.07, ry0, rz - rw], [xW - 0.07, ry0, rz + rw], wn, [0, -1, 0], 0.7);
    voegLijn([xW - 0.07, ry1, rz - rw], [xW - 0.07, ry1, rz + rw], wn, [0, 1, 0], 0.7);
  }

  // 3. Hoofdkap (oost-west zadeldak met 18 cm overstek) + zuidelijke dwarskap met exacte kilkepers!
  const xWl = xW - 0.18, xOl = xO + 0.18, zNl = zN - 0.22, zZl = zZ + 0.20, yGl = yG - 0.06;
  const rW = [xWl, yNok + 0.05, zNok], rO = [xOl, yNok + 0.05, zNok];
  const rK = [xNok, yNok + 0.05, zNok], rZ = [xNok, yNok + 0.08, zZl];
  const gNW = [xWl, yGl, zNl], gNO = [xOl, yGl, zNl];
  const gZW = [xWl, yGl, zZl], gZO = [xOl, yGl, zZl];
  const gKV = [-33.05, yGl, zZl]; // aansluiting van de zuid-dwarskap op de goot

  // Noordelijk dakvlak (één doorlopend schild van west naar oost).
  vierhoek(gNW, gNO, rO, rW, dak);
  const nNoord = norm(gNW, gNO, rO);
  // Zuidelijk hoofddak (oostelijk deel naast de dwarskap, sluit strak aan op de kilkeper rK -> gKV).
  vierhoek(gKV, gZO, rO, rK, dak);
  const nZuid = norm(gKV, gZO, rO);
  // Zuidelijke dwarskap: oostvlak (rZ -> rK -> gKV) en westvlak (rZ -> gZW -> rK), plus resthoekje west (rW -> rK -> gZW).
  driehoek(rZ, rK, gKV, dak);
  driehoek(rZ, gZW, rK, dak);
  driehoek(rW, gZW, rK, dak);
  const nDwO = norm(rZ, rK, gKV);
  const nDwW = norm(rZ, gZW, rK);

  // Hoofdlijnen van de kap (nokken, windveren, goten, kilkepers).
  voegLijn(rW, rO, nNoord, nZuid, 1.15);
  voegLijn(rK, rZ, nDwO, nDwW, 1.15);
  voegLijn(rK, gKV, nZuid, nDwO, 1.0);
  voegLijn(rK, gZW, nZuid, nDwW, 0.95);
  voegLijn(gNW, gNO, nNoord, [0, 0, -1], 1.05);
  voegLijn(gKV, gZO, nZuid, [0, 0, 1], 1.05);
  voegLijn(gNW, rW, nNoord, [-1, 0, 0], 1.1);
  voegLijn(gZW, rW, nZuid, [-1, 0, 0], 1.1);
  voegLijn(gNO, rO, nNoord, [1, 0, 0], 1.1);
  voegLijn(gZO, rO, nZuid, [1, 0, 0], 1.1);
  voegLijn(gZW, rZ, nDwW, [0, 0, 1], 1.1);
  voegLijn(gKV, rZ, nDwO, [0, 0, 1], 1.1);

  // Horizontale dakpan-rijen (klStap = 0.45 zodat ze op afstand rustig wegvallen, net als het echte model).
  const lerp3 = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  for (let i = 1; i <= 11; i++) {
    const t = i / 12;
    voegLijn(lerp3(gNW, rW, t), lerp3(gNO, rO, t), nNoord, nNoord, 0.65, 95, 0.44);
    voegLijn(lerp3(gKV, rK, t), lerp3(gZO, rO, t), nZuid, nZuid, 0.65, 95, 0.44);
    voegLijn(lerp3(gKV, rZ, t), lerp3(gKV, rK, t), nDwO, nDwO, 0.62, 95, 0.44);
    voegLijn(lerp3(gZW, rZ, t), lerp3(gZW, rK, t), nDwW, nDwW, 0.62, 95, 0.44);
  }

  // 4. Bakstenen schoorsteen op de hoofdnok.
  const sx0 = -35.65, sx1 = -34.85, sz0 = 13.80, sz1 = 14.50, sy0 = 8.40, sy1 = 10.25;
  vierhoek([sx0, sy0, sz0], [sx1, sy0, sz0], [sx1, sy1, sz0], [sx0, sy1, sz0], brick);
  vierhoek([sx1, sy0, sz1], [sx0, sy0, sz1], [sx0, sy1, sz1], [sx1, sy1, sz1], brick);
  vierhoek([sx0, sy0, sz1], [sx0, sy0, sz0], [sx0, sy1, sz0], [sx0, sy1, sz1], brick);
  vierhoek([sx1, sy0, sz0], [sx1, sy0, sz1], [sx1, sy1, sz1], [sx1, sy1, sz0], brick);
  vierhoek([sx0 - 0.05, sy1, sz0 - 0.05], [sx1 + 0.05, sy1, sz0 - 0.05], [sx1 + 0.05, sy1, sz1 + 0.05], [sx0 - 0.05, sy1, sz1 + 0.05], zwart);
  voegLijn([sx0, sy0, sz0], [sx0, sy1, sz0], [-1, 0, 0], [0, 0, -1], 0.95);
  voegLijn([sx1, sy0, sz0], [sx1, sy1, sz0], [1, 0, 0], [0, 0, -1], 0.95);
  voegLijn([sx0, sy0, sz1], [sx0, sy1, sz1], [-1, 0, 0], [0, 0, 1], 0.95);
  voegLijn([sx1, sy0, sz1], [sx1, sy1, sz1], [1, 0, 0], [0, 0, 1], 0.95);
  voegLijn([sx0, sy1, sz0], [sx1, sy1, sz0], [0, 1, 0], [0, 0, -1], 0.95);
  voegLijn([sx0, sy1, sz1], [sx1, sy1, sz1], [0, 1, 0], [0, 0, 1], 0.95);
  voegLijn([sx0, sy1, sz0], [sx0, sy1, sz1], [0, 1, 0], [-1, 0, 0], 0.95);
  voegLijn([sx1, sy1, sz0], [sx1, sy1, sz1], [0, 1, 0], [1, 0, 0], 0.95);

  // De heggen van de twee terrassen (de eigenaar, 2 december, met dronefoto's): Bistrot Chapeau op de hoek en
  // Bar Schutte ernaast hebben elk een terras, en die zijn echt gescheiden. Eén heg loopt langs de binnenrand van
  // de stoep om beide terrassen heen (de rand is uit de stoepvlakken van het model gemeten), met een opening als
  // ingang van elk terras; een dwarsheg van de stoep naar de gevel van Schutte scheidt de twee. Aan de westkant
  // buigt de heg van Schutte terug naar het pand. 95 cm hoog, een halve meter breed, in de vlakken en lijnen van
  // de hagen van het dorp. De camera bij de man met de espresso kijkt eroverheen.
  const HEGGEN = [
    // Chapeau (ingang bij de gevel), de hoek om en langs Schutte tot aan de ingang
    [[-32.12, 19.6], [-32.12, 22.2], [-32.4, 23.8], [-32.8, 25.0], [-33.3, 26.2], [-33.35, 27.4], [-33.4, 28.4], [-33.75, 29.6], [-34.45, 30.9],
      [-35.31, 32.27], [-36.31, 33.87], [-37.31, 35.07], [-38.31, 36.27], [-40.31, 38.27], [-42.31, 40.27], [-44.31, 42.47], [-45.0, 43.0]],
    // Schutte, van de ingang naar het westen en terug naar het pand
    [[-46.9, 44.9], [-48.31, 46.07], [-50.31, 47.67], [-52.31, 49.27], [-54.31, 50.87], [-56.31, 52.27], [-58.8, 49.7]],
    // de scheiding tussen de twee terrassen
    [[-34.75, 31.15], [-36.9, 28.3]],
  ];
  // De parasols hebben in het echt een geschulpte rand: onder elke zijde van het achtkantige doek hangen drie
  // schulpen van 15 cm. De mintgroene (TERRAS_PARASOLS, laatste getal 1) krijgen de rand in hun eigen kleur.
  for (const [cx, cz, straal, draai, mint] of TERRAS_PARASOLS) {
    const vak = mint ? id.dak_koper : id.luifel, hoek = (k) => (draai + 45 * k) * Math.PI / 180;
    for (let k = 0; k < 8; k++) {
      const A = [cx + straal * Math.cos(hoek(k)), 2.005, cz + straal * Math.sin(hoek(k))], B = [cx + straal * Math.cos(hoek(k + 1)), 2.005, cz + straal * Math.sin(hoek(k + 1))];
      const ne = [Math.cos(hoek(k + 0.5)), 0, Math.sin(hoek(k + 0.5))];
      for (let j = 0; j < 3; j++) {
        const op = (t, zak) => [A[0] + (B[0] - A[0]) * (j + t) / 3, 2.005 - zak, A[2] + (B[2] - A[2]) * (j + t) / 3];
        const a = op(0, 0), b = op(1, 0), p1 = op(0.2, 0.11), p2 = op(0.5, 0.15), p3 = op(0.8, 0.11);
        driehoek(a, p1, p2, vak); driehoek(a, p2, p3, vak); driehoek(a, p3, b, vak);
        voegLijn(a, p1, ne, [0, -1, 0], 0.6); voegLijn(p1, p2, ne, [0, -1, 0], 0.6); voegLijn(p2, p3, ne, [0, -1, 0], 0.6); voegLijn(p3, b, ne, [0, -1, 0], 0.6);
      }
    }
  }
  // De rozenboog bij de ingang van het terras van Schutte: twee witte bogen van dun staal, een halve meter uit
  // elkaar, met sporten ertussen. Hij staat in de opening van de heg.
  {
    const wit = id.kozijn_wit, C = [-45.95, 43.95], d = [-0.7071, 0.7071], nr = [0.7071, 0.7071], half = 0.95, voet = 1.45, dik = 0.035;
    const punt = (langs, y, diep) => [C[0] + d[0] * langs + nr[0] * diep, y, C[1] + d[1] * langs + nr[1] * diep];
    const boog = [];                                          // de middellijn van één boog: paal, halve cirkel, paal
    for (const y of [0, 0.5, 1.0, voet]) boog.push([-half, y]);
    for (let k = 1; k < 12; k++) boog.push([-half * Math.cos(k * Math.PI / 12), voet + half * Math.sin(k * Math.PI / 12)]);
    for (const y of [voet, 1.0, 0.5, 0]) boog.push([half, y]);
    for (const diep of [-0.28, 0.28]) {
      for (let k = 0; k + 1 < boog.length; k++) {
        const [l0, y0] = boog[k], [l1, y1] = boog[k + 1], tl = l1 - l0, ty = y1 - y0, t = Math.hypot(tl, ty), ol = -ty / t * dik, oy = tl / t * dik;
        vierhoek(punt(l0 - ol, y0 - oy, diep), punt(l1 - ol, y1 - oy, diep), punt(l1 + ol, y1 + oy, diep), punt(l0 + ol, y0 + oy, diep), wit);
        voegLijn(punt(l0 + ol, y0 + oy, diep), punt(l1 + ol, y1 + oy, diep), [nr[0], 0, nr[1]], [0, 1, 0], 0.6);
        voegLijn(punt(l0 - ol, y0 - oy, diep), punt(l1 - ol, y1 - oy, diep), [nr[0], 0, nr[1]], [0, -1, 0], 0.6);
      }
    }
    for (let k = 1; k < boog.length - 1; k += 2) {            // de sporten tussen de twee bogen
      const [l, y] = boog[k];
      vierhoek(punt(l, y - 0.02, -0.28), punt(l, y - 0.02, 0.28), punt(l, y + 0.02, 0.28), punt(l, y + 0.02, -0.28), wit);
      voegLijn(punt(l, y + 0.02, -0.28), punt(l, y + 0.02, 0.28), [d[0], 0, d[1]], [0, 1, 0], 0.5);
    }
  }
  // De nokvorst van het rieten dak van Schutte: een ronde grijze rug over de hele nok, zoals op de foto's.
  for (let i = 0; i + 1 < SCHUTTE_NOK.length; i++) {
    const A = SCHUTTE_NOK[i], B = SCHUTTE_NOK[i + 1], lx = B[0] - A[0], lz = B[2] - A[2], ll = Math.hypot(lx, lz), dx = -lz / ll, dz = lx / ll;
    const rug = (P, k) => { const a = Math.PI * k / 5, uit = Math.cos(a) * 0.42; return [P[0] + dx * uit, P[1] - 0.2 + Math.sin(a) * 0.36, P[2] + dz * uit]; };
    for (let k = 0; k < 5; k++) vierhoek(rug(A, k), rug(B, k), rug(B, k + 1), rug(A, k + 1), id.dak_grijs);
    voegLijn(rug(A, 0), rug(B, 0), [dx, 0, dz], [0, -1, 0]); voegLijn(rug(A, 5), rug(B, 5), [-dx, 0, -dz], [0, -1, 0]);
    if (i === 0 || i === SCHUTTE_NOK.length - 2) {                                     // een dichte kop aan beide einden
      const P = i === 0 ? A : B;
      for (let k = 1; k < 4; k++) driehoek(rug(P, 0), rug(P, k), rug(P, k + 1), id.dak_grijs);
      for (let k = 0; k < 5; k++) voegLijn(rug(P, k), rug(P, k + 1), [i === 0 ? -lx / ll : lx / ll, 0, i === 0 ? -lz / ll : lz / ll], [0, 1, 0], 0.7);
    }
  }
  // Links van Schutte ligt een bestrate parkeerplaats (het gras is daar in pasTerrassenAan erf geworden). Drie
  // witte strepen geven de vakken aan.
  for (let i = 0; i < 3; i++) {
    const bx = -59.6 - 1.815 * i, bz = 48.6 + 1.7175 * i, ex = bx - 3.09, ez = bz - 3.27, hx = -0.726 * 0.06, hz = 0.687 * 0.06;
    vierhoek([bx - hx, 0.07, bz - hz], [bx + hx, 0.07, bz + hz], [ex + hx, 0.07, ez + hz], [ex - hx, 0.07, ez - hz], id.markering);
  }
  const HB = 0.25, HY0 = 0.0, HY1 = 0.95, hegP = (q, y) => [q[0], y, q[1]];
  for (const lijn of HEGGEN) {
    const n = lijn.length, links = [], rechts = [];
    for (let i = 0; i < n; i++) {
      const [x, z] = lijn[i], v = lijn[Math.max(0, i - 1)], w = lijn[Math.min(n - 1, i + 1)];
      const r1 = i > 0 ? [x - v[0], z - v[1]] : [w[0] - x, w[1] - z], r2 = i < n - 1 ? [w[0] - x, w[1] - z] : r1;
      const l1 = Math.hypot(r1[0], r1[1]), l2 = Math.hypot(r2[0], r2[1]);
      const ax = r1[0] / l1, az = r1[1] / l1, bx = r2[0] / l2, bz = r2[1] / l2;
      let mx = -(az + bz), mz = ax + bx; const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;      // verstek op de knik
      const breed = HB / Math.max(0.5, mx * -az + mz * ax);
      links.push([x + mx * breed, z + mz * breed]); rechts.push([x - mx * breed, z - mz * breed]);
    }
    for (let i = 0; i + 1 < n; i++) {
      const l0 = links[i], l1 = links[i + 1], r0 = rechts[i], r1 = rechts[i + 1];
      const dx = lijn[i + 1][0] - lijn[i][0], dz = lijn[i + 1][1] - lijn[i][1], dl = Math.hypot(dx, dz);
      const nl = [-dz / dl, 0, dx / dl], nr = [dz / dl, 0, -dx / dl];
      vierhoek(hegP(l0, HY0), hegP(l1, HY0), hegP(l1, HY1), hegP(l0, HY1), id.haag);
      vierhoek(hegP(r0, HY0), hegP(r1, HY0), hegP(r1, HY1), hegP(r0, HY1), id.haag);
      vierhoek(hegP(l0, HY1), hegP(l1, HY1), hegP(r1, HY1), hegP(r0, HY1), id.haag);
      voegLijn(hegP(l0, HY1), hegP(l1, HY1), nl, [0, 1, 0]); voegLijn(hegP(r0, HY1), hegP(r1, HY1), nr, [0, 1, 0]);
      voegLijn(hegP(l0, HY0), hegP(l1, HY0), nl, [0, -1, 0]); voegLijn(hegP(r0, HY0), hegP(r1, HY0), nr, [0, -1, 0]);
    }
    for (const [i, j] of [[0, 1], [n - 1, n - 2]]) {                                                  // de twee koppen
      const l = links[i], r = rechts[i], kx = lijn[i][0] - lijn[j][0], kz = lijn[i][1] - lijn[j][1], kl = Math.hypot(kx, kz);
      const nk = [kx / kl, 0, kz / kl], nl = [-nk[2], 0, nk[0]];
      vierhoek(hegP(l, HY0), hegP(r, HY0), hegP(r, HY1), hegP(l, HY1), id.haag);
      voegLijn(hegP(l, HY0), hegP(l, HY1), nk, nl); voegLijn(hegP(r, HY0), hegP(r, HY1), nk, [-nl[0], 0, -nl[2]]);
      voegLijn(hegP(l, HY1), hegP(r, HY1), nk, [0, 1, 0]);
    }
  }
  const vlakGeo = driehoeken(new Float32Array(vPos), { vak: [new Uint8Array(vVak), 2] });
  const vlakMesh = new THREE.Mesh(vlakGeo, vlakMat);
  vlakMesh.frustumCulled = false;

  const lg = new THREE.InstancedBufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
  lg.setIndex([0, 1, 2, 2, 1, 3]);
  const einden = new THREE.InstancedInterleavedBuffer(new Float32Array(lPos), 6, 1);
  lg.setAttribute('aStart', new THREE.InterleavedBufferAttribute(einden, 3, 0));
  lg.setAttribute('aEnd', new THREE.InterleavedBufferAttribute(einden, 3, 3));
  const normalen = new THREE.InstancedInterleavedBuffer(new Int8Array(lN), 8, 1);
  lg.setAttribute('klNA', new THREE.InterleavedBufferAttribute(normalen, 3, 0, true));
  lg.setAttribute('klNB', new THREE.InterleavedBufferAttribute(normalen, 3, 4, true));
  const eigen = new THREE.InstancedInterleavedBuffer(new Float32Array(lEig), 3, 1);
  lg.setAttribute('klDik', new THREE.InterleavedBufferAttribute(eigen, 1, 0));
  lg.setAttribute('klVer', new THREE.InterleavedBufferAttribute(eigen, 1, 1));
  lg.setAttribute('klStap', new THREE.InterleavedBufferAttribute(eigen, 1, 2));
  lg.instanceCount = lPos.length / 6;
  const lijnMesh = new THREE.Mesh(lg, lijnMat);
  lijnMesh.frustumCulled = false;
  lijnMesh.renderOrder = 10;

  return { vlakMesh, lijnMesh };
}

// ---- Splits de Porsche 930 Turbo (koets + 4 exact gecentreerde, rechtgezette wielen) uit het dorp.
// De voorwielen stonden in het Blender-model +19° ingestuurd; (ax, az) heft die ingebakken hoek op zodat elk wiel
// kaarsrecht om zijn eigen as draait zonder te slingeren en pas tijdens het rijden vloeiend meestuurt!
const WIEL_ASSEN = [
  { naam: 'FL', x: 0.7446, y: 0.3250, z: 1.3231, ax: 0.9459, az: 0.3244, voor: true },
  { naam: 'FR', x: -0.7722, y: 0.3251, z: 1.2960, ax: 0.9456, az: 0.3255, voor: true },
  { naam: 'RL', x: 0.7734, y: 0.3251, z: -0.9629, ax: 1.0, az: 0.0, voor: false },
  { naam: 'RR', x: -0.7818, y: 0.3251, z: -0.9698, ax: 1.0, az: 0.0, voor: false },
];
const WIEL_STRAAL = 0.315;

function wielIndex(lx, ly, lz, maxR = 0.338, maxHalfW = 0.155) {
  if (Math.abs(lx) < 0.50 || ly > 0.67) return -1;
  for (let w = 0; w < 4; w++) {
    const a = WIEL_ASSEN[w];
    if ((a.x > 0) !== (lx > 0)) continue;
    const dx = lx - a.x, dy = ly - a.y, dz = lz - a.z;
    const wx = dx * a.ax + dz * a.az;
    const wz = -dx * a.az + dz * a.ax;
    if (Math.abs(wx) < maxHalfW && Math.hypot(dy, wz) < maxR) return w;
  }
  return -1;
}

function splitsPorsche(rPos, rNor, rVak, lPos, lN, lEig, witSlot, lampSlot, autowielSlot, metaalSlot, zwartSlot) {
  // Ruime y < 1.85 vangt ook de top van de radio-antenne zodat er geen losse staaf op de kruising blijft zweven!
  const inBox = (x, y, z) => x > -27.32 && x < -24.35 && z > 19.55 && z < 24.05 && y > 0.02 && y < 1.85;
  const cx = -25.765, cz = 21.728, yOff = 0.02;
  const fx = -0.338, fz = 0.941;
  const rx = 0.941, rz = 0.338;

  const isAchterVlek = (x, y, z) => {
    const lx = (x - cx) * rx + (z - cz) * rz, lz = (x - cx) * fx + (z - cz) * fz, ly = y - yOff;
    return lx > -0.68 && lx < -0.43 && ly > 0.57 && ly < 0.71 && lz < -1.68;
  };
  const rTriCount = rPos.length / 9;
  const pTriTag = new Int8Array(rTriCount); // -3 = weggooien (antenne), -2 = statisch dorp, -1 = koets, 0..3 = wiel FL/FR/RL/RR
  const tel = { stat: 0, koets: 0, wiel: [0, 0, 0, 0] };
  for (let t = 0; t < rTriCount; t++) {
    const i = t * 9;
    const mx = (rPos[i] + rPos[i + 3] + rPos[i + 6]) / 3;
    const my = (rPos[i + 1] + rPos[i + 4] + rPos[i + 7]) / 3;
    const mz = (rPos[i + 2] + rPos[i + 5] + rPos[i + 8]) / 3;
    if (!inBox(mx, my, mz)) { pTriTag[t] = -2; tel.stat++; continue; }
    // Dunne radio-antenne boven de daklijn weggooien (strakkere Ligne Claire + niets zwevends)
    if (my - yOff > 1.33) { pTriTag[t] = -3; continue; }
    // Op de achterkant zit in het model een los zwart ovaal schijfje, alleen aan één kant, net boven het
    // achterlicht (een zestiental driehoeken, 60 tot 65 cm hoog). Een 911 heeft daar niets; in de tekening werd
    // het een donkere ovale vlek op de lak (de eigenaar, 2 december: "valt een beetje op"). Weg ermee.
    if (rVak[t * 6] === zwartSlot && isAchterVlek(mx, my, mz)) { pTriTag[t] = -3; continue; }
    const s = rVak[t * 6];
    let wi = -1;
    // Uitsluitend banden ('autowiel') en velgen ('metaal') horen bij de wielen: spatbordlak blijft 100% vast op de koets!
    if (s === autowielSlot || s === metaalSlot) {
      const dx = mx - cx, dz = mz - cz;
      wi = wielIndex(dx * rx + dz * rz, my - yOff, dx * fx + dz * fz, 0.342, 0.165);
    }
    pTriTag[t] = wi;
    if (wi >= 0) tel.wiel[wi]++; else tel.koets++;
  }

  const maakBuf = (n) => ({ rPos: new Float32Array(n * 9), rNor: new Int8Array(n * 9), rVak: new Uint8Array(n * 6), i: 0 });
  const statB = maakBuf(tel.stat);
  const koetsB = maakBuf(tel.koets);
  const wielB = WIEL_ASSEN.map((a, idx) => ({ ...maakBuf(tel.wiel[idx]), as: a }));

  for (let t = 0; t < rTriCount; t++) {
    const tag = pTriTag[t];
    if (tag === -3) continue;
    if (tag === -2) {
      const si = statB.i++;
      statB.rPos.set(rPos.subarray(t * 9, t * 9 + 9), si * 9);
      statB.rNor.set(rNor.subarray(t * 9, t * 9 + 9), si * 9);
      statB.rVak.set(rVak.subarray(t * 6, t * 6 + 6), si * 6);
      continue;
    }
    const doel = tag >= 0 ? wielB[tag] : koetsB;
    const as = tag >= 0 ? WIEL_ASSEN[tag] : null;
    const ox = as ? as.x : 0, oy = as ? as.y : 0, oz = as ? as.z : 0;
    const ax = as ? as.ax : 1, az = as ? as.az : 0;
    const pi = doel.i++;
    let sumX = 0, sumY = 0, sumZ = 0;
    for (let k = 0; k < 3; k++) {
      const src = (t * 3 + k) * 3, dst = (pi * 3 + k) * 3;
      const dx = rPos[src] - cx, dz = rPos[src + 2] - cz;
      const lx = dx * rx + dz * rz;
      const ly = rPos[src + 1] - yOff;
      const lz = dx * fx + dz * fz;
      const px = lx - ox, py = ly - oy, pz = lz - oz;
      // Roteer voorwielen kaarsrecht rond de wielas (-19° opheffen) zodat elk wiel 100% rond zonder slag draait!
      doel.rPos[dst] = px * ax + pz * az;
      doel.rPos[dst + 1] = py;
      doel.rPos[dst + 2] = -px * az + pz * ax;
      sumX += lx; sumY += ly; sumZ += lz;
      const nx = rNor[src], ny = rNor[src + 1], nz = rNor[src + 2];
      const lnx = nx * rx + nz * rz, lnz = nx * fx + nz * fz;
      doel.rNor[dst] = Math.max(-127, Math.min(127, Math.round(lnx * ax + lnz * az)));
      doel.rNor[dst + 1] = ny;
      doel.rNor[dst + 2] = Math.max(-127, Math.min(127, Math.round(-lnx * az + lnz * ax)));
      const vs = (t * 3 + k) * 2, vd = (pi * 3 + k) * 2;
      doel.rVak[vd] = rVak[vs]; doel.rVak[vd + 1] = rVak[vs + 1];
    }
    // Echte 3D-koplampglazen van de Porsche 930 in slot 'lamp'
    if (tag < 0 && rVak[t * 6] === witSlot && (sumY / 3) > 0.50 && (sumZ / 3) > 1.75 && Math.abs(sumX / 3) > 0.45) {
      for (let k = 0; k < 3; k++) doel.rVak[(pi * 3 + k) * 2] = lampSlot;
    }
  }

  // Splits ook de vector-inktlijnen (strak binnen de ongedraaide wielcilinder zodat spatbordlijnen op de koets blijven!)
  const lCount = lPos.length / 6;
  const pLTag = new Int8Array(lCount); // -3 = weggooien (antenne + micro-clutter), -2 = dorp, -1 = koets, 0..3 = wiel
  const lTel = { stat: 0, koets: 0, wiel: [0, 0, 0, 0] };
  for (let i = 0; i < lCount; i++) {
    const o = i * 6;
    const x0 = lPos[o], y0 = lPos[o + 1], z0 = lPos[o + 2];
    const x1 = lPos[o + 3], y1 = lPos[o + 4], z1 = lPos[o + 5];
    const L = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    if (!inBox(x0, y0, z0) || !inBox(x1, y1, z1) || L >= 1.6) {
      pLTag[i] = -2; lTel.stat++; continue;
    }
    const mx = (x0 + x1) * 0.5, my = (y0 + y1) * 0.5, mz = (z0 + z1) * 0.5;
    if (my - yOff > 1.32 || isAchterVlek(mx, my, mz)) { pLTag[i] = -3; continue; }
    const dx = mx - cx, dz = mz - cz;
    const wi = wielIndex(dx * rx + dz * rz, my - yOff, dx * fx + dz * fz, 0.324, 0.140);
    // Sterke Ligne Claire-vereenvoudiging: korte 3D-mesh-fijnlijntjes (< 13 cm) op de koets weglaten zodat alleen strakke hoofdlijnen overblijven!
    if (wi < 0 && L < 0.13) { pLTag[i] = -3; continue; }
    if (wi >= 0 && L < 0.065) { pLTag[i] = -3; continue; }
    pLTag[i] = wi;
    if (wi >= 0) lTel.wiel[wi]++; else lTel.koets++;
  }

  const maakLBuf = (n) => ({ lPos: new Float32Array(n * 6), lN: new Int8Array(n * 8), lEig: new Float32Array(n * 3), i: 0 });
  const statL = maakLBuf(lTel.stat);
  const koetsL = maakLBuf(lTel.koets);
  const wielL = WIEL_ASSEN.map((a, idx) => maakLBuf(lTel.wiel[idx]));

  for (let i = 0; i < lCount; i++) {
    const tag = pLTag[i];
    if (tag === -3) continue;
    if (tag === -2) {
      const sli = statL.i++;
      statL.lPos.set(lPos.subarray(i * 6, i * 6 + 6), sli * 6);
      statL.lN.set(lN.subarray(i * 8, i * 8 + 8), sli * 8);
      statL.lEig.set(lEig.subarray(i * 3, i * 3 + 3), sli * 3);
      continue;
    }
    const doel = tag >= 0 ? wielL[tag] : koetsL;
    const as = tag >= 0 ? WIEL_ASSEN[tag] : null;
    const ox = as ? as.x : 0, oy = as ? as.y : 0, oz = as ? as.z : 0;
    const ax = as ? as.ax : 1, az = as ? as.az : 0;
    const pli = doel.i++;
    for (let e = 0; e < 2; e++) {
      const src = i * 6 + e * 3, dst = pli * 6 + e * 3;
      const dx = lPos[src] - cx, dz = lPos[src + 2] - cz;
      const px = dx * rx + dz * rz - ox;
      const py = lPos[src + 1] - yOff - oy;
      const pz = dx * fx + dz * fz - oz;
      doel.lPos[dst] = px * ax + pz * az;
      doel.lPos[dst + 1] = py;
      doel.lPos[dst + 2] = -px * az + pz * ax;
      const ns = i * 8 + e * 4, nd = pli * 8 + e * 4;
      const nx = lN[ns], ny = lN[ns + 1], nz = lN[ns + 2];
      const lnx = nx * rx + nz * rz, lnz = nx * fx + nz * fz;
      doel.lN[nd] = Math.max(-127, Math.min(127, Math.round(lnx * ax + lnz * az)));
      doel.lN[nd + 1] = ny;
      doel.lN[nd + 2] = Math.max(-127, Math.min(127, Math.round(-lnx * az + lnz * ax)));
      doel.lN[nd + 3] = 0;
    }
    doel.lEig.set(lEig.subarray(i * 3, i * 3 + 3), pli * 3);
  }

  return {
    statisch: { rPos: statB.rPos, rNor: statB.rNor, rVak: statB.rVak, lPos: statL.lPos, lN: statL.lN, lEig: statL.lEig },
    porsche: {
      rPos: koetsB.rPos, rNor: koetsB.rNor, rVak: koetsB.rVak,
      lPos: koetsL.lPos, lN: koetsL.lN, lEig: koetsL.lEig,
      wielen: WIEL_ASSEN.map((as, idx) => ({
        as,
        rPos: wielB[idx].rPos, rNor: wielB[idx].rNor, rVak: wielB[idx].rVak,
        lPos: wielL[idx].lPos, lN: wielL[idx].lN, lEig: wielL[idx].lEig,
      })),
    },
  };
}

// De 7 statische low-poly voetgangers in het dorpsmodel (worden incl. kleding-slots g_* volledig weggefilterd).
const VOETGANGERS = [
  [1.87, 25.47], [-4.79, 20.51], [-26.24, -19.13], [-38.15, -4.86],
  [-19.34, -5.04], [-18.62, -5.62], [-29.76, 22.20],
];

// ---- Haal straatlantaarn-glazen los, filter statische low-poly voetgangers én verwijder oude losse boekhandel-letters!
function splitsLantaarnGlas(vPos, vVak, rPos, rNor, rVak, lampSlot, figuurSlot, gMinSlot, gMaxSlot, zwartSlot, lampenLijst) {
  const glas = [];
  const pit = [];

  const isPit = (mx, my, mz) => {
    for (let i = 0; i < lampenLijst.length; i++) {
      const [lx, ly, lz] = lampenLijst[i];
      if (Math.abs(my - ly) < 0.7 && Math.hypot(mx - lx, mz - lz) < 0.065) return true;
    }
    return false;
  };
  const isVoetgangerDeel = (s, mx, my, mz) => {
    if (s === figuurSlot) return true;
    if (s >= gMinSlot && s <= gMaxSlot && my > 0.01 && my < 2.0) {
      for (let v = 0; v < VOETGANGERS.length; v++) {
        if (Math.hypot(mx - VOETGANGERS[v][0], mz - VOETGANGERS[v][1]) < 1.22) return true;
      }
    }
    return false;
  };
  const isOudeBoekhandelLetter = (s, pos, o) => {
    if (s !== zwartSlot) return false;
    const mx = (pos[o] + pos[o + 3] + pos[o + 6]) / 3;
    const my = (pos[o + 1] + pos[o + 4] + pos[o + 7]) / 3;
    const mz = (pos[o + 2] + pos[o + 5] + pos[o + 8]) / 3;
    if (mx < -12.5 || mx > 7.2 || mz < 4.4 || mz > 18.8 || my < 2.62 || my > 3.26) return false;
    const e1 = Math.hypot(pos[o + 3] - pos[o], pos[o + 4] - pos[o + 1], pos[o + 5] - pos[o + 2]);
    const e2 = Math.hypot(pos[o + 6] - pos[o], pos[o + 7] - pos[o + 1], pos[o + 8] - pos[o + 2]);
    const e3 = Math.hypot(pos[o + 6] - pos[o + 3], pos[o + 7] - pos[o + 4], pos[o + 8] - pos[o + 5]);
    return Math.max(e1, e2, e3) < 0.45;
  };

  // 1. Vlak-driehoeken filteren (moderne straatlantaarns + verkeerd geplaatste losse boekhandel-letters)
  const vTri = vPos.length / 9;
  const vKeep = new Uint8Array(vTri);
  let vHoud = 0;
  for (let t = 0; t < vTri; t++) {
    const s = vVak[t * 6];
    if (s === lampSlot) continue;
    if (isOudeBoekhandelLetter(s, vPos, t * 9)) continue;
    vKeep[t] = 1;
    vHoud++;
  }
  const nvPos = new Float32Array(vHoud * 9), nvVak = new Uint8Array(vHoud * 6);
  let vi = 0;
  for (let t = 0; t < vTri; t++) {
    const o = t * 9;
    if (vVak[t * 6] === lampSlot) {
      for (let k = 0; k < 9; k++) glas.push(vPos[o + k]);
    } else if (vKeep[t]) {
      nvPos.set(vPos.subarray(o, o + 9), vi * 9);
      nvVak.set(vVak.subarray(t * 6, t * 6 + 6), vi * 6);
      vi++;
    }
  }

  // 2. Romp-driehoeken filteren (lantaarns naar glas/pit, statische low-poly voetgangers volledig weg!)
  const rTri = rPos.length / 9;
  const rKeep = new Uint8Array(rTri);
  let rHoud = 0;
  for (let t = 0; t < rTri; t++) {
    const o = t * 9;
    const s = rVak[t * 6];
    if (s === lampSlot) continue;
    const mx = (rPos[o] + rPos[o + 3] + rPos[o + 6]) / 3;
    const my = (rPos[o + 1] + rPos[o + 4] + rPos[o + 7]) / 3;
    const mz = (rPos[o + 2] + rPos[o + 5] + rPos[o + 8]) / 3;
    if (isVoetgangerDeel(s, mx, my, mz)) continue;
    rKeep[t] = 1;
    rHoud++;
  }
  const nrPos = new Float32Array(rHoud * 9), nrNor = new Int8Array(rHoud * 9), nrVak = new Uint8Array(rHoud * 6);
  let ri = 0;
  for (let t = 0; t < rTri; t++) {
    const o = t * 9;
    const s = rVak[t * 6];
    if (s === lampSlot) {
      const mx = (rPos[o] + rPos[o + 3] + rPos[o + 6]) / 3;
      const my = (rPos[o + 1] + rPos[o + 4] + rPos[o + 7]) / 3;
      const mz = (rPos[o + 2] + rPos[o + 5] + rPos[o + 8]) / 3;
      const doel = isPit(mx, my, mz) ? pit : glas;
      for (let k = 0; k < 9; k++) doel.push(rPos[o + k]);
    } else if (rKeep[t]) {
      nrPos.set(rPos.subarray(o, o + 9), ri * 9);
      nrNor.set(rNor.subarray(o, o + 9), ri * 9);
      nrVak.set(rVak.subarray(t * 6, t * 6 + 6), ri * 6);
      ri++;
    }
  }

  return {
    vPos: nvPos, vVak: nvVak,
    rPos: nrPos, rNor: nrNor, rVak: nrVak,
    glasPos: new Float32Array(glas),
    pitPos: new Float32Array(pit),
  };
}

// ---- Verwijder storende horizontale Blender-bloknaden, 7 statische voetgangers, oude boekhandel-letters en zwevende antennerest.
function schoonAchtergevelLijnen(lPos, lN, lEig) {
  const n = lPos.length / 6;
  const houd = new Uint8Array(n);
  const snedeY = [0.75, 1.10, 1.40, 1.90, 2.00, 2.25, 2.80, 2.90];
  let aantal = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 6;
    const x0 = lPos[o], y0 = lPos[o + 1], z0 = lPos[o + 2];
    const x1 = lPos[o + 3], y1 = lPos[o + 4], z1 = lPos[o + 5];
    const mx = (x0 + x1) * 0.5, my = (y0 + y1) * 0.5, mz = (z0 + z1) * 0.5;
    const segLen = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    let weg = false;
    // 1. Lijnen van de 7 verwijderde low-poly voetgangers (korte segmenten < 0.85 m binnen hun cilinder)
    if (my > 0.02 && my < 1.95 && segLen < 0.85) {
      for (let v = 0; v < VOETGANGERS.length; v++) {
        if (Math.hypot(mx - VOETGANGERS[v][0], mz - VOETGANGERS[v][1]) < 1.22) { weg = true; break; }
      }
    }
    // 2. Oude zwevende zwarte letters van Blaricumsche Boekhandel (vervangen door echte oranje bovenlichtpanelen!)
    if (!weg && segLen < 0.45 && mx > -12.5 && mx < 7.2 && mz > 4.4 && mz < 18.8 && my > 2.62 && my < 3.26) {
      weg = true;
    }
    // 3. Eventueel achtergebleven antennelijntjes op de oude Porsche-plek langs de kruising
    if (!weg && mx > -27.4 && mx < -24.3 && mz > 19.5 && mz < 24.1 && my > 1.30 && my < 1.92) {
      weg = true;
    }
    // 4. Horizontale Blender-bloknaden midden over de bakstenen achtergevel van Monastic
    if (!weg && lEig[i * 3 + 2] === 0 && Math.abs(y0 - y1) < 0.025) {
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (mx > 7.0 && mx < 12.9 && mz > -5.6 && mz < 5.8 && len > 0.75) {
        for (const sy of snedeY) {
          if (Math.abs(my - sy) < 0.03) { weg = true; break; }
        }
      }
      if (!weg && mx > 7.5 && mx < 8.4 && mz > -2.1 && mz < -1.3 && my > 1.32 && my < 1.46 && len > 0.3) {
        weg = true;
      }
    }
    // 5. De lijnen van de oude tafels en stoelen op het terras van Chapeau (vervangen door bouwTerras)
    if (!weg && segLen < 2.2 && opTerrasMeubel(mx, my, mz)) weg = true;
    if (!weg) { houd[i] = 1; aantal++; }
  }
  const nlPos = new Float32Array(aantal * 6), nlN = new Int8Array(aantal * 8), nlEig = new Float32Array(aantal * 3);
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (!houd[i]) continue;
    nlPos.set(lPos.subarray(i * 6, i * 6 + 6), j * 6);
    nlN.set(lN.subarray(i * 8, i * 8 + 8), j * 8);
    nlEig.set(lEig.subarray(i * 3, i * 3 + 3), j * 3);
    j++;
  }
  return { lPos: nlPos, lN: nlN, lEig: nlEig };
}

// Hulpje om een instanced vector-lijnmesh te bouwen voor koets of wiel.
function bouwLijnMesh(lPos, lN, lEig, lijnMat) {
  const pg = new THREE.InstancedBufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
  pg.setIndex([0, 1, 2, 2, 1, 3]);
  const einden = new THREE.InstancedInterleavedBuffer(lPos, 6, 1);
  pg.setAttribute('aStart', new THREE.InterleavedBufferAttribute(einden, 3, 0));
  pg.setAttribute('aEnd', new THREE.InterleavedBufferAttribute(einden, 3, 3));
  const normalen = new THREE.InstancedInterleavedBuffer(lN, 8, 1);
  pg.setAttribute('klNA', new THREE.InterleavedBufferAttribute(normalen, 3, 0, true));
  pg.setAttribute('klNB', new THREE.InterleavedBufferAttribute(normalen, 3, 4, true));
  const eigen = new THREE.InstancedInterleavedBuffer(lEig, 3, 1);
  pg.setAttribute('klDik', new THREE.InterleavedBufferAttribute(eigen, 1, 0));
  pg.setAttribute('klVer', new THREE.InterleavedBufferAttribute(eigen, 1, 1));
  pg.setAttribute('klStap', new THREE.InterleavedBufferAttribute(eigen, 1, 2));
  pg.instanceCount = lPos.length / 6;
  const mesh = new THREE.Mesh(pg, lijnMat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  return mesh;
}

// ---- Volumetrische 3D-lichtkegel door de nachtlucht (zachte Fresnel-rand zonder harde 3D-hoeken, zoals op de Kuifje-plaat!).
function maakLichtKegelMat(kleurHex = 0xf8e98c, basisSterkte = 0.26) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uKleur: { value: new THREE.Color(kleurHex) },
      uSterkte: { value: basisSterkte },
      uAan: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNorm;
      varying vec3 vView;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNorm = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uKleur;
      uniform float uSterkte;
      uniform float uAan;
      varying vec2 vUv;
      varying vec3 vNorm;
      varying vec3 vView;
      void main() {
        // vUv.y = 1 bij de lamp (smalle top), 0 aan het brede uiteinde
        float langs = pow(clamp(vUv.y, 0.0, 1.0), 1.45) * smoothstep(1.0, 0.90, vUv.y);
        float zachtRand = pow(abs(dot(normalize(vNorm), normalize(vView))), 1.35);
        float a = langs * zachtRand * uSterkte * uAan;
        if (a < 0.004) discard;
        gl_FragColor = vec4(uKleur, a);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

// ---- De strakke Ligne Claire Porsche 930 Turbo met 4 rechtgezette, écht draaiende wielen,
//      volumetrische koplampkegels door de lucht, vloeiende inparkeerroute en Kuifje-bewegingsstrepen!
function bouwPorscheLeven(pData, rompMat, randMat, lijnMat, gloedTex) {
  const group = new THREE.Group();
  const chassis = new THREE.Group();
  group.add(chassis);

  // 1. Koetswerk (romp + omtrek + opgeschoonde Hergé-paneellijnen)
  const pRomp = driehoeken(pData.rPos, { normal: [pData.rNor, 3, true], vak: [pData.rVak, 2] });
  const pRandMesh = new THREE.Mesh(pRomp, randMat);
  const pRompMesh = new THREE.Mesh(pRomp, rompMat);
  pRandMesh.frustumCulled = pRompMesh.frustumCulled = false;
  chassis.add(pRandMesh, pRompMesh);
  if (pData.lPos.length) chassis.add(bouwLijnMesh(pData.lPos, pData.lN, pData.lEig, lijnMat));

  // 2. De 4 losse rechtgezette wielen (draaien zuiver rond hun exacte wielas; FL/FR sturen soepel mee!)
  const wielGroepen = pData.wielen.map((w) => {
    const stuurG = new THREE.Group();
    stuurG.position.set(w.as.x, w.as.y, w.as.z);
    const rolG = new THREE.Group();
    stuurG.add(rolG);
    const geo = driehoeken(w.rPos, { normal: [w.rNor, 3, true], vak: [w.rVak, 2] });
    const rm = new THREE.Mesh(geo, rompMat);
    const om = new THREE.Mesh(geo, randMat);
    rm.frustumCulled = om.frustumCulled = false;
    rolG.add(om, rm);
    if (w.lPos.length) rolG.add(bouwLijnMesh(w.lPos, w.lN, w.lEig, lijnMat));
    group.add(stuurG);
    return { stuurG, rolG, voor: w.as.voor };
  });

  // Ovale inkt-slagschaduw direct onder de Porsche.
  const schaduwGeo = new THREE.PlaneGeometry(2.15, 4.55);
  schaduwGeo.rotateX(-Math.PI / 2);
  const schaduwMat = new THREE.MeshBasicMaterial({ map: autoSchaduwBeeld(), transparent: true, depthWrite: false });
  const schaduw = new THREE.Mesh(schaduwGeo, schaduwMat);
  schaduw.position.set(0, 0.025, 0.12);
  schaduw.renderOrder = 2;
  group.add(schaduw);

  // Zachte warme lichthof direct op de 3D-koplampen + 3D volumetrische lichtkegels door de nachtlucht!
  const kopGloedSprites = [];
  const kopKegelMat = maakLichtKegelMat(0xf7ea92, 0.30);
  const kegelGeo = new THREE.CylinderGeometry(0.11, 1.08, 7.2, 18, 1, true);
  // Verplaats kegel zodat de smalle top (y = +L/2) precies op de lamp zit en hij naar +Z (iets omlaag) schijnt!
  kegelGeo.translate(0, -3.6, 0);
  kegelGeo.rotateX(-Math.PI / 2 + 0.095);
  const kopKegels = [];
  for (const lx of [-0.655, 0.623]) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: gloedTex, depthWrite: false, fog: false, transparent: true, opacity: 0.0 }));
    sp.position.set(lx, 0.642, 1.94);
    sp.scale.set(1.05, 1.05, 1);
    sp.renderOrder = 12;
    sp.visible = false;
    chassis.add(sp);
    kopGloedSprites.push(sp);

    const kg = new THREE.Mesh(kegelGeo, kopKegelMat);
    kg.position.set(lx, 0.642, 1.93);
    kg.renderOrder = 11;
    kg.visible = false;
    chassis.add(kg);
    kopKegels.push(kg);
  }
  const achterMat = new THREE.MeshBasicMaterial({ color: 0xc92c24, transparent: true, opacity: 0.0 });
  let remNu = 0;
  // (De remlichten zijn geen losse vlakjes meer: het tekenprogramma kleurt de lampvlakken van het model, zie rompShader.)

  // 100% op de kaart geverifieerde route pal midden over het asfalt + vloeiende, volledig natuurlijke inrit op het erf!
  // Geen enkele plotse 90°-draai meer: de laatste 3 punten lopen kalm rechtuit het grind op naar de voordeur van Monastic.
  const route = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-44.0, 0.0, 50.0),   // Torenlaan midden op het asfalt
    new THREE.Vector3(-34.0, 0.0, 41.5),   // Torenlaan richting de kruising
    new THREE.Vector3(-24.5, 0.0, 31.5),   // De kruising langs handwijzer & straatlantaarn
    new THREE.Vector3(-15.5, 0.0, 28.5),   // Vrij over het brede kruispunt
    new THREE.Vector3(-6.0, 0.0, 27.5),    // Midden op de kruising
    new THREE.Vector3(2.5, 0.0, 22.0),     // Soepele bocht de Meentweg op
    new THREE.Vector3(11.0, 0.0, 14.8),    // Midden op het asfalt van de Meentweg
    new THREE.Vector3(19.0, 0.0, 9.0),     // Langs de Meentweg richting de inrit
    new THREE.Vector3(25.6, 0.0, 4.4),     // Voorbij de heg & lantaarn
    new THREE.Vector3(25.8, 0.02, 0.4),    // Ruime, geleidelijke bocht de Monastic-oprit in
    new THREE.Vector3(21.2, 0.085, -1.6),  // Recht over het grind het erf op
    new THREE.Vector3(17.4, 0.085, -1.60), // Rustig afremmend in rechte lijn naar het pand
    new THREE.Vector3(14.9, 0.085, -1.45), // Natuurlijke stilstand vóór Monastic met ruimte tot de deurmat!
  ]);
  const routeLengte = route.getLength();

  // Subtiele handgetekende Kuifje / Ligne Claire uitlaatwolkjes uit de linker uitlaatpijp tijdens het rijden!
  // Komen los achter de achterbumper, drijven zacht omhoog en vervagen volledig zodra de auto op het erf stopt.
  const uitlaatGroep = new THREE.Group();
  const uitlaatTex = uitlaatWolkBeeld();
  const UITLAAT_N = 6;
  const uitlaatPufjes = Array.from({ length: UITLAAT_N }, (_, idx) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: uitlaatTex, transparent: true, opacity: 0.0, depthWrite: false, fog: false,
    }));
    sp.renderOrder = 10;
    sp.visible = false;
    uitlaatGroep.add(sp);
    return { sp, idx };
  });

  const tmpPos = new THREE.Vector3(), tmpVoor = new THREE.Vector3(), tmpAchter = new THREE.Vector3();
  const tmpP1 = new THREE.Vector3(), tmpP2 = new THREE.Vector3();
  const d1 = new THREE.Vector3(), d2 = new THREE.Vector3();
  let motorLicht = 1.0, laatsteBrandt = 0;

  // Vloeiend snelheidsprofiel: vlot over de Torenlaan en Meentweg, dan kalm afremmend de oprit op.
  const voortgang = (t) => {
    const c = Math.max(0, Math.min(1, t));
    if (c < 0.72) {
      const k = c / 0.72;
      return 0.76 * (0.08 * k * k + 0.92 * k);
    }
    const k = (c - 0.72) / 0.28;
    return 0.76 + 0.24 * (1 - Math.pow(1 - k, 2.6));
  };

  const kopNeusWereld = new THREE.Vector3(), kopRichtWereld = new THREE.Vector3();
  const werkUitlaatBij = (uc, snelheid) => {
    const rijdt = Math.max(0, Math.min(1, (snelheid - 0.08) / 0.35)) * motorLicht;
    uitlaatGroep.visible = rijdt > 0.03 && group.visible && uc > 0.02 && uc < 0.985;
    if (!uitlaatGroep.visible) return;
    // Golfbeweging gekoppeld aan afgelegde route-afstand zodat elk wolkje rustig achter de uitlaat blijft hangen en oplost
    const stapU = 0.0095;
    const faseBasis = (uc / stapU) % 1.0;
    for (let i = 0; i < UITLAAT_N; i++) {
      const p = uitlaatPufjes[i];
      const leeftijd = (i + faseBasis) / UITLAAT_N; // 0 = net uit pijp, 1 = vervaagd in de nachtlucht
      const ui = Math.max(0.0005, uc - 0.0175 - leeftijd * 0.044);
      const ui2 = Math.min(0.9999, ui + 0.004);
      route.getPointAt(ui, tmpP1);
      route.getPointAt(ui2, tmpP2);
      const tx = tmpP2.x - tmpP1.x, tz = tmpP2.z - tmpP1.z;
      const tl = Math.hypot(tx, tz) || 1;
      // Links-vector (linker uitlaatpijp van de 930 Turbo op x = -0.46 m)
      const rx = -tz / tl, rz = tx / tl;
      const zij = -0.46 - leeftijd * 0.14 + Math.sin((i + 1) * 2.1 + uc * 35) * 0.06;
      const hoogte = 0.25 + leeftijd * 0.42;
      p.sp.position.set(tmpP1.x + rx * zij, tmpP1.y + hoogte, tmpP1.z + rz * zij);
      const maatWolk = 0.20 + leeftijd * 0.42;
      p.sp.scale.set(maatWolk * 1.15, maatWolk * 0.88, 1);
      const op = Math.sin(Math.min(1, leeftijd * 3.2) * Math.PI * 0.5) * Math.pow(1 - leeftijd, 1.45) * 0.62 * rijdt;
      p.sp.material.opacity = op;
      p.sp.visible = op > 0.02;
    }
  };

  const zetOp = (u, snelheid, bocht, remmen) => {
    const uc = Math.max(0.001, Math.min(0.9995, u));
    route.getPointAt(uc, tmpPos);
    route.getPointAt(Math.min(0.9999, uc + 0.0035), tmpVoor);
    group.position.copy(tmpPos);
    group.lookAt(tmpVoor);
    chassis.rotation.z = THREE.MathUtils.clamp(bocht * 0.60, -0.045, 0.045);
    chassis.rotation.x = THREE.MathUtils.clamp(remmen * 0.020 - snelheid * 0.005, -0.012, 0.024);

    // Draai alle 4 de rechtgezette wielen exact op basis van de afgelegde meters + soepele stuurhoek die bij stilstand naar 0 gaat!
    const rolHoek = (uc * routeLengte) / WIEL_STRAAL;
    const stuurFactor = Math.max(0, Math.min(1, snelheid / 0.22));
    const stuurHoek = THREE.MathUtils.clamp(-bocht * 1.65, -0.32, 0.32) * stuurFactor;
    for (const w of wielGroepen) {
      w.rolG.rotation.x = rolHoek;
      if (w.voor) w.stuurG.rotation.y = stuurHoek;
    }

    group.updateMatrixWorld(true);
    kopNeusWereld.set(0, 0.64, 2.24).applyMatrix4(group.matrixWorld);
    kopRichtWereld.set(0, 0, 1).transformDirection(group.matrixWorld).setY(0).normalize();
    LICHT.uKopPos.value.copy(kopNeusWereld);
    LICHT.uKopDir.value.copy(kopRichtWereld);
    werkUitlaatBij(uc, snelheid);
  };

  zetOp(1.0, 0, 0, 0);

  return {
    group, uitlaatGroep, route,
    // Vrij neerzetten (het ochtendverhaal heeft een eigen route): plek, een punt vooruit, afgelegde meters voor de
    // wielen, en hoe hard hij remt (0..1: de neus duikt en de remlichten branden).
    zetVrij(plek, vooruit, meters, rem) {
      // (remNu: het remlicht van dit moment, zodat het nachtlicht het niet overschrijft)
      group.position.copy(plek);
      group.lookAt(vooruit);
      chassis.rotation.z = 0;
      chassis.rotation.x = 0.052 * rem;
      for (const w of wielGroepen) { w.rolG.rotation.x = meters / WIEL_STRAAL; if (w.voor) w.stuurG.rotation.y = 0; }
      group.updateMatrixWorld(true);
      uitlaatGroep.visible = false;
      remNu = rem; rompMat.uniforms.uRem.value = rem;
    },
    zetIntroStand(tNorm) {
      const u = voortgang(tNorm);
      const uPrev = voortgang(Math.max(0, tNorm - 0.015));
      const uNext = voortgang(Math.min(1, tNorm + 0.015));
      const snelheid = (uNext - uPrev) / 0.03;
      route.getPointAt(Math.max(0.001, u - 0.02), tmpAchter);
      route.getPointAt(u, tmpPos);
      route.getPointAt(Math.min(0.999, u + 0.02), tmpVoor);
      d1.subVectors(tmpPos, tmpAchter).normalize();
      d2.subVectors(tmpVoor, tmpPos).normalize();
      const bocht = (d1.x * d2.z - d1.z * d2.x) * Math.min(1.4, snelheid);
      const remmen = tNorm > 0.72 && tNorm < 0.99 ? Math.sin(((tNorm - 0.72) / 0.27) * Math.PI) : 0;
      zetOp(u, snelheid, bocht, remmen);
    },
    zetLicht(brandt, inktKleur) {
      laatsteBrandt = brandt;
      const eff = brandt * motorLicht;
      LICHT.uKopAan.value = eff;
      kopKegelMat.uniforms.uAan.value = eff;
      for (const sp of kopGloedSprites) {
        sp.visible = eff > 0.04;
        sp.material.opacity = eff * 0.92;
      }
      for (const kg of kopKegels) kg.visible = eff > 0.04;
      rompMat.uniforms.uRem.value = Math.max(remNu, eff * 0.9);       // 's nachts branden de achterlichten
      schaduwMat.color.copy(inktKleur);
    },
    zetMotorLicht(factor) {
      motorLicht = Math.max(0, Math.min(1, factor));
      const eff = laatsteBrandt * motorLicht;
      LICHT.uKopAan.value = eff;
      kopKegelMat.uniforms.uAan.value = eff;
      for (const sp of kopGloedSprites) {
        sp.visible = eff > 0.04;
        sp.material.opacity = eff * 0.92;
      }
      for (const kg of kopKegels) kg.visible = eff > 0.04;
      rompMat.uniforms.uRem.value = Math.max(remNu, eff * 0.9);       // 's nachts branden de achterlichten
      if (motorLicht <= 0.04) uitlaatGroep.visible = false;
    },
    positie(uit) { return uit.copy(group.position); },
  };
}

// ---- Zes kleine handgetekende gierzwaluwen hoog boven de nok van het hoekpand.
function bouwVogels() {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x181512, side: THREE.DoubleSide });
  const vleugelGeo = new THREE.BufferGeometry();
  vleugelGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0.08,   0.42, 0.05, -0.06,   0.18, 0, -0.14,
  ], 3));
  const items = [];
  for (let i = 0; i < 6; i++) {
    const v = new THREE.Group();
    const l = new THREE.Mesh(vleugelGeo, mat);
    const r = new THREE.Mesh(vleugelGeo, mat);
    r.scale.x = -1;
    v.add(l, r);
    v.scale.setScalar(0.85 + (i % 3) * 0.16);
    group.add(v);
    items.push({ v, l, r, fase: i * 1.05, rX: 24 + (i % 3) * 4, rZ: 18 + (i % 2) * 5, y: 19.5 + i * 1.1 });
  }
  return {
    group,
    update(sec) {
      for (const it of items) {
        const a = sec * 0.24 + it.fase;
        const x = -2 + Math.cos(a) * it.rX;
        const z = 7 + Math.sin(a) * it.rZ;
        const y = it.y + Math.sin(a * 2.0) * 1.4;
        it.v.position.set(x, y, z);
        it.v.rotation.y = Math.atan2(-Math.sin(a) * it.rX, Math.cos(a) * it.rZ);
        const slag = Math.sin(sec * 7.5 + it.fase * 3.0) * 0.42;
        it.l.rotation.z = slag;
        it.r.rotation.z = -slag;
      }
    },
  };
}

function maat() {
  const b = doek.clientWidth, h = doek.clientHeight;
  if (!b || !h || !rand) return;
  renderer.setSize(b, h, false);
  camera.aspect = b / h;
  camera.updateProjectionMatrix();
  const px = renderer.getDrawingBufferSize(new THREE.Vector2());
  const dpr = renderer.getPixelRatio();
  for (const lm of [lijn.material, pLijnMat]) {
    if (!lm) continue;
    const u = lm.uniforms;
    u.uRes.value.copy(px);
    u.uLijn.value = HAND.lijn * dpr * lijnMaat;
    u.uBibber.value = HAND.bibber * dpr;
    u.uGolf.value = HAND.golf * dpr;
  }
  rand.uniforms.maat.value.copy(px);
  rand.uniforms.dikte.value = HAND.lijn * 0.72 * dpr * lijnMaat;
  if (pRandMat) {
    pRandMat.uniforms.maat.value.copy(px);
    pRandMat.uniforms.dikte.value = HAND.lijn * 1.18 * dpr * lijnMaat;
  }
}

function stopRondleiding() {
  if (!rondleiding) return;
  rondleiding = null;
  werkCartoucheBij();
}

const kaderEl = document.querySelector('.kader');
const klokKnoppen = Array.from(document.querySelectorAll('#klok-nav button[data-stap]'));
const secties = Array.from(document.querySelectorAll('#dag-spoor .hoofdstuk'));
const vrijKnop = document.getElementById('vrij-knop');
const slotVrijKnop = document.getElementById('slot-vrij-knop');
const vrijTijdNav = document.getElementById('vrij-tijd-nav');
const cartoucheEl = document.getElementById('cartouche');

// Op een staand scherm (telefoon) is het beeld beeldvullend en zonder filmbalken. De hoek van een shot is voor een
// liggend beeld gekozen; staand zou je links en rechts bijna niets zien. In het ochtendverhaal houdt het staande
// beeld daarom de breedte van een bijna vierkant kader (1,15:1) en ziet het erboven en eronder meer.
const hoekVoorScherm = (h) => {
  if (camera.aspect >= 1) return h;
  if (!OCHTEND) return Math.min(62, h + 14);
  return Math.min(76, 2 * Math.atan(Math.tan(h * Math.PI / 360) * 1.15 / camera.aspect) * 180 / Math.PI);
};
const smooth01 = (x) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };

// ---- Eén dag in Blaricum (scroll-gestuurd: 09:00 -> 16:00 -> 20:30 -> 22:00, geen 3D-figuren!)
// De 4 hoofdstukken liggen op u = 0, 1/3, 2/3, 1. Tussen 16:00 (Chapeau) en 20:30 (Meentweg)
// volgt de camera een kwadratische boog buitenlangs het hoekpand, zodat er nooit door gevels wordt gevlogen.
const DAG_STAPPEN = [
  // 09:00 · Fris ochtendlicht over de rieten daken en de kruising van Blaricum
  {
    oog: new THREE.Vector3(-26.0, 7.6, 40.5),
    doel: new THREE.Vector3(-5.5, 2.5, 16.0),
    hoek: 36,
    pT: 0.14,
    kopLicht: 0.0,
  },
  // 16:00 · Warme namiddagzon: 911 volledig vrij op de klinkers rechts naast de kaart, terras & gevels zichtbaar
  {
    oog: new THREE.Vector3(-2.0, 2.15, 34.2),
    doel: new THREE.Vector3(-14.2, 1.45, 25.0),
    hoek: 36,
    pT: 0.43,
    kopLicht: 0.0,
  },
  // 20:30 · Blauwe schemer aan de Meentweg (achter de boom), lantaarns aan, 911 draait met lichtbundels de oprit op
  {
    oog: new THREE.Vector3(34.0, 1.85, -4.6),
    doel: new THREE.Vector3(13.5, 2.35, -0.8),
    hoek: 39,
    pT: 0.87,
    kopLicht: 0.9,
  },
  // 22:00 · Stil nachtelijk Monastic-erf: verlichte hal & voordeur vrij in het midden, 911 volledig op het grind rechts
  {
    oog: new THREE.Vector3(22.6, 2.35, 2.15),
    doel: new THREE.Vector3(9.4, 2.1, -2.15),
    hoek: 39,
    pT: 1.0,
    kopLicht: 0.0,
  },
];

// ---- Het camerapad van het scrollverhaal: één doorlopende lijn van het overzicht boven de kruising, over het
// midden van de Meentweg tot voor de oprit van Monastic. De oude vlucht ging in rechte stukken en een boog van
// standpunt naar standpunt en vloog tussen 16:00 en 20:30 dwars door de panden ten zuiden van de Meentweg
// (twaalf van de 123 gemeten punten lagen binnen een pand van 4 tot 8 m hoog). Dit pad is punt voor punt tegen
// de hoogtekaart van het model gelegd (201 punten: nergens een hindernis binnen 0,9 m die hoger is dan de camera
// min 0,4 m, en de eerste zeven meter van de kijklijn vrij).
const PAD_OOG = new THREE.CatmullRomCurve3([
  [-26.0, 7.6, 40.5], [-15.0, 5.2, 35.0], [-4.5, 3.4, 30.0], [4.5, 2.7, 24.0], [12.0, 2.5, 17.0],
  [18.2, 2.6, 10.6], [22.5, 3.1, 6.0],
].map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5);
const PAD_DOEL = new THREE.CatmullRomCurve3([
  [-5.5, 2.5, 16.0], [-2.0, 2.6, 17.0], [6.0, 2.4, 18.0], [13.0, 2.3, 13.5], [17.0, 2.3, 7.5],
  [12.0, 2.2, 1.0], [9.4, 2.2, -2.15],
].map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5);
// Het eindbeeld staat op de Meentweg en kijkt over de haag naar de voordeur: de Porsche staat dan half achter de
// haag op het erf, rechts van het midden, en de lantaarn bij de oprit valt buiten beeld. (Het eerdere eindbeeld
// stond op de oprit zelf, met de auto groot op de voorgrond.)
// ---- De shots van het scrollverhaal (de eigenaar: "meer cinematografisch"). Geen vlucht meer van begin tot eind
// maar vier gemonteerde beelden met elk één langzame beweging en een lange lens, in bioscoopformaat (stijl.css):
//   1 kraan    van hoog boven de Torenlaan zakt de camera naar de kruising; het hoekpand groot in beeld
//   2 rijder   vlak boven de klinkers de Meentweg in, met een lange lens; de Porsche rijdt ver vooruit weg
//   3 inrijden langzaam naar de lantaarn en het verlichte raam onder de maan
//   4 kraan    achter de haag omhoog: het erf van Monastic komt vrij, het licht in de hal gaat aan
// Elk begin- en eindpunt en de lijn ertussen is tegen de hoogtekaart gelegd (geen pand of haag binnen 0,6 m).
// `tekst`: de zin van het shot staat als grote letters in het dorp zelf, achter de daken (plek van het midden,
// breedte in meters); nokken en kruinen vallen eroverheen. Geen laag over het beeld.
const V = (p) => new THREE.Vector3(...p);
const SHOTS = [
  // Proef 'belettering': overdag staat de zin als wegbelettering op de klinkers van de kruising (het model heeft
  // bijna geen blinde gevel: elke muur en elk dakvlak van enige maat heeft ramen of een dakkapel), 's nachts als
  // lichtreclame: in het avondshot tegen een topgevel, in het nachtshot op staanders op het dak van het lage pand
  // naast de voordeur van Monastic (de eigenaar: lichtreclame als drager voor alle avond- en nachtshots). Shot 2
  // is nog dat van de proef 'film' (letters achter de daken).
  { oog: [V([-22, 27, 41]), V([-20, 21, 38.5])], doel: [V([-13.5, 0, 27.5]), V([-13, 0, 26.8])], hoek: [32, 32], porsche: [0.10, 0.20], kop: 0,
    tekst: { soort: 'straat', regels: ['Digitale ideeën,', 'zorgvuldig gebouwd.'], plek: [-13.5, 0.16, 27.4], breed: 15, naar: [0.55, -0.83] } },
  { oog: [V([-16, 1.2, 36]), V([-11, 1.4, 33])], doel: [V([-1, 7.0, 17]), V([-1, 7.0, 17])], hoek: [30, 30], porsche: [0.50, 0.66], kop: 0,
    tekst: { regels: ['Websites die', 'rustig overtuigen.'], plek: [21.0, 15.2, -14.8], breed: 15 } },
  // Avond: de camera rijdt van de Meentweg in op de topgevel naast het erf; de zin hangt als lichtreclame tegen
  // de gevel, in de vrije band tussen de garagedeur en het verlichte raam (3,1 tot 4,4 m hoog, 4,2 m breed).
  { oog: [V([19.5, 2.2, 10.2]), V([21.0, 2.6, 5.8])], doel: [V([17.6, 3.6, -4.7]), V([17.9, 4.1, -4.7])], hoek: [34, 30], porsche: [1, 1], kop: 0,
    tekst: { soort: 'neon', regels: ['AI die echt', 'iets oplost.'], plek: [17.98, 3.74, -4.6], breed: 3.7, naar: [0.547, 0.837] } },
  { oog: [V([22.5, 1.95, 6.0]), V([20.2, 3.9, 4.4])], doel: [V([9.0, 3.6, -3.2]), V([8.0, 6.0, -4.6])], hoek: [36, 33], porsche: [1, 1], kop: 0,
    tekst: { soort: 'neon', staanders: true, regels: ['Ruimte om een', 'verhaal te beleven.'], plek: [7.6, 7.78, -5.5], breed: 5.6, naar: [0.547, 0.837] } },
];
// Getekende figuren: het beeld, de voet op de grond (x, y, z), de lengte in meters en de draai om de as
// (0 = het vlak kijkt naar het zuiden).
const FIGUREN = [
  // De dame op de oversteek vlak voor de kruising: op de vluchtheuvel (de stoep ligt daar op 12 cm), op weg
  // naar de rijbaan waar de auto voor haar remt. Het vlak kijkt de auto tegemoet; ze loopt naar rechts.
  // `loop`: ze zet twee stappen. Het beeld is een vel van 18 getekende standen (één loopcyclus, uit een video die
  // de eigenaar van de tekening liet maken; ze loopt daarin op de plaats). De stand en de plek hangen allebei aan
  // het scrollen (`van`..`tot`), net als de auto: zo glijden de voeten niet en staat ze stil als de bezoeker stilstaat.
  // `pas`: de meters van één cyclus. Een cel is ruimer dan het figuur: 1,73 m hoog voor een vrouw van 1,70 m.
  { beeld: 'figuren/dame-loop.webp', plek: [-31.1, 0.105, 36.85], hoog: 1.73, draai: -28,
    loop: { kolommen: 6, rijen: 3, n: 18, van: 0.585, tot: 0.675, cycli: 1, pas: 1.3 } },
  // De man met de espresso op het terras van Chapeau, aan de tafel onder de open parasol. De eigenaar wilde hem
  // kort en van opzij zien, zittend, met een kleine beweging: hij neemt een slok en zet het kopje terug. Het
  // beeld is een vel van 32 standen uit een video die de eigenaar liet maken; man, stoel en tafel zitten er
  // samen in, dus het getekende stel van die tafel blijft weg (TERRAS_FIGUURTAFEL). `klok`: de slok loopt op de
  // klok (`duur` seconden) met daarna `rust` seconden stilzitten. Hij draait met de camera mee.
  { beeld: 'figuren/espresso.webp', plek: [-35.1, -0.03, 21.65], hoog: 1.489, draai: 60, vlek: false, meedraaien: true,
    loop: { kolommen: 8, rijen: 4, n: 32, klok: true, duur: 4, rust: 2.2 } },
];
// ---- Het ochtendverhaal (de eigenaar, 1 december): één doorlopend shot langs een paar alledaagse dingen op een
// ochtend in Blaricum. Bovenaanzicht van het zebrapad in de Torenlaan (bij Moeke), zakken naar de klinkers, de
// Porsche rijdt over de camera heen en jaagt blaadjes op, remt hard voor een dame op de oversteek vlak voor de
// kruising, en de camera eindigt bij een kop koffie op het terras van Chapeau. Het scrollen is de tijd.
// ?verhaal=film toont de vier gemonteerde shots van de vorige proef.
const OCHTEND = vraag.get('verhaal') !== 'film';
if (OCHTEND) document.body.classList.add('ochtend');
// ---- De beeldvullende versie (de eigenaar, 1 december): het ochtendverhaal zonder kader en balken, met de
// teksten van monastic.nl als bladopmaak over het beeld, en een slot in het kantoor op de bovenste verdieping.
// Het ochtendverhaal zelf beslaat het eerste deel van het scrollen (VOL_DEEL); daarna stijgt de camera op, vliegt
// over de daken naar het dakraam van het pand aan de Meentweg, het beeld dipt naar inkt en gaat binnen verder
// (kantoor.js). Aan met data-volbeeld op <html> of ?vol in het adres.
const VOL = OCHTEND && (document.documentElement.dataset.volbeeld !== undefined || vraag.has('vol'));
const VOL_DEEL = 0.8, VOL_DIP = 0.58;
if (VOL) document.body.classList.add('vol');
// De vlucht naar het dakraam, punt voor punt tegen de hoogtekaart gelegd (nergens een dak binnen een meter).
const VOL_VLUCHT = new THREE.CatmullRomCurve3([[-29.0, 1.5, 17.0], [-27.5, 4.5, 19.5], [-23, 10.5, 22.5], [-14, 13.5, 23], [-5, 13.0, 20.5], [-0.2, 11.2, 15.8], [0.6, 9.6, 12.1]].map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5);
const VOL_RAAM = new THREE.Vector3(0.3, 8.4, 10.75), VOL_STRAAT = new THREE.Vector3(-28.6, 1.3, 5.0);
const volBlokken = [...document.querySelectorAll('.vol-blok')].map((el) => ({ el, van: +el.dataset.van, tot: +el.dataset.tot }));
const volTeller = document.getElementById('vol-teller');
function pasBlad(p) {
  let nu = 0;
  volBlokken.forEach((b, i) => {
    const zicht = smooth01((p - b.van) / 0.025) * (b.tot >= 1 ? 1 : 1 - smooth01((p - b.tot + 0.025) / 0.025));
    if (zicht > 0.5) nu = i + 1;
    if (b.z !== zicht) { b.z = zicht; b.el.style.opacity = zicht.toFixed(3); b.el.style.transform = `translateY(${((1 - zicht) * 14).toFixed(1)}px)`; b.el.style.visibility = zicht > 0.01 ? 'visible' : 'hidden'; }
  });
  if (volTeller && volTeller._n !== nu) { volTeller._n = nu; volTeller.textContent = nu ? String(nu).padStart(2, '0') + ' / ' + String(volBlokken.length).padStart(2, '0') : ''; }
}
// De route van de auto: van het westen de Torenlaan in, over het zebrapad, tot zes meter voor de oversteek.
const OCHTEND_ROUTE = new THREE.CatmullRomCurve3([
  // Rechts van de vluchtheuvel in het zebrapad (de zuidoostelijke rijbaan): de eerste versie reed er links langs.
  // Ook bij de oversteek voor de kruising ligt een vluchtheuvel (een strook stoep van 1,5 m breed tussen de twee
  // rijbanen): de tweede versie reed daar recht overheen. De route buigt er nu rechts langs en eindigt met de neus
  // anderhalve meter voor de oversteek.
  // De derde versie reed over de middenstreep van de Torenlaan en schoof voor de oversteek naar de rand (de
  // eigenaar: "asociaal"). Hij houdt nu het midden van zijn rechterrijbaan: 1,7 m rechts van de onderbroken
  // streep, en bij de vluchtheuvel midden tussen de heuvel en de berm.
  [-104, 0, 81.6], [-90, 0, 77.6], [-80, 0, 75.6], [-70.9, 0, 72.4], [-63.4, 0, 67.1], [-53.9, 0, 60.0], [-45.9, 0, 53.7], [-39.4, 0, 48.1], [-35.6, 0, 46.4], [-33.2, 0, 44.2], [-32.04, 0, 42.08],
].map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5);
const OCHTEND_METERS = OCHTEND_ROUTE.getLength();
// Waar de auto is (deel van de route) bij welke scrollstand: hij wacht buiten beeld, passeert de camera bij 0,215
// (0,431 van de route = waar de camera op de weg ligt), en staat stil bij 0,60.
const AUTO_SLEUTELS = [[0, 0], [0.14, 0], [0.215, 0.431], [0.50, 0.88], [0.60, 1], [1, 1]];
function autoDeel(u) {
  for (let i = 1; i < AUTO_SLEUTELS.length; i++) {
    const [u0, s0] = AUTO_SLEUTELS[i - 1], [u1, s1] = AUTO_SLEUTELS[i];
    if (u <= u1) {
      let t = (u - u0) / (u1 - u0);
      if (i === 2) t = t * t * (2 - t);                 // optrekken
      if (i === 4) t = 1 - (1 - t) * (1 - t);           // hard remmen: snel binnen, het laatste stuk kort
      return s0 + (s1 - s0) * t;
    }
  }
  return 1;
}
// De camera: sleutelstanden op het scrollen. oog, doel, wat boven is in beeld, de lens (graden) en de kanteling
// (graden; een scheve horizon bij de dame). Elk stuk ertussen is tegen de hoogtekaart gelegd.
const NO = [0.82, 0, -0.57];      // de rijrichting van de Torenlaan: in het bovenaanzicht loopt de weg omhoog in beeld
const OCHTEND_CAMERA = [
  { u: 0.00, oog: [-72.3, 30, 70.0], doel: [-72.2, 0, 69.9], op: NO, hoek: 34, rol: 0 },
  { u: 0.07, oog: [-72.0, 17, 70.2], doel: [-71.9, 0, 70.1], op: NO, hoek: 34, rol: 0 },
  { u: 0.13, oog: [-70.8, 3.0, 72.3], doel: [-64.4, 0.8, 67.8], op: [0, 1, 0], hoek: 36, rol: 0 },
  { u: 0.16, oog: [-69.45, 0.09, 71.35], doel: [-53.9, 1.5, 60.0], op: [0, 1, 0], hoek: 40, rol: 0 },
  { u: 0.25, oog: [-69.45, 0.09, 71.35], doel: [-53.9, 1.5, 60.0], op: [0, 1, 0], hoek: 40, rol: 0 },
  { u: 0.33, oog: [-64.8, 1.2, 68.1], doel: [-50, 1.0, 57.0], op: [0, 1, 0], hoek: 36, rol: 0 },
  { u: 0.50, oog: [-49.6, 1.5, 56.7], doel: [-36, 0.9, 46.6], op: [0, 1, 0], hoek: 34, rol: 0 },
  // De stilstaande figuren staan kort in beeld (de eigenaar: anders staat alles te lang stil). De dame wijd en
  // in het voorbijgaan, zonder close-up; de krantenlezer komt recht van voren in beeld, vanaf de stoep voor de
  // heg, en de camera trekt meteen door de straat in (daar komt het paard-en-wagen).
  { u: 0.645, oog: [-34.3, 1.35, 42.6], doel: [-31.1, 1.0, 36.85], op: [0, 1, 0], hoek: 42, rol: -4 },
  { u: 0.73, oog: [-33.6, 1.5, 34.0], doel: [-32.6, 1.2, 25.0], op: [0, 1, 0], hoek: 36, rol: 0 },
  { u: 0.81, oog: [-31.4, 1.45, 25.3], doel: [-35.1, 0.95, 21.65], op: [0, 1, 0], hoek: 30, rol: 0 },
  { u: 0.88, oog: [-30.4, 1.45, 22.9], doel: [-35.1, 0.95, 21.65], op: [0, 1, 0], hoek: 28, rol: 0 },
  { u: 1.00, oog: [-29.0, 1.5, 17.0], doel: [-28.6, 1.3, 5.0], op: [0, 1, 0], hoek: 36, rol: 0 },
];
const OCHTEND_OOG = new THREE.CatmullRomCurve3(OCHTEND_CAMERA.map((k) => new THREE.Vector3(...k.oog)), false, 'catmullrom', 0.5);
const OCHTEND_DOEL = new THREE.CatmullRomCurve3(OCHTEND_CAMERA.map((k) => new THREE.Vector3(...k.doel)), false, 'catmullrom', 0.5);
const ochtendOp = new THREE.Vector3(), ochtendA = new THREE.Vector3(), ochtendB = new THREE.Vector3();
function ochtendCamera(u, oog, doel) {
  const K = OCHTEND_CAMERA;
  let i = 1;
  while (i < K.length - 1 && u > K[i].u) i++;
  const a = K[i - 1], b = K[i];
  const t = Math.max(0, Math.min(1, (u - a.u) / (b.u - a.u)));
  const zacht = t * t * (3 - 2 * t);
  const langs = (i - 1 + t) / (K.length - 1);
  OCHTEND_OOG.getPoint(langs, oog);
  OCHTEND_DOEL.getPoint(langs, doel);
  // Waar de camera stil ligt (twee gelijke standen) mag de kromme niet doorzwaaien.
  if (a.oog[0] === b.oog[0] && a.oog[1] === b.oog[1] && a.oog[2] === b.oog[2]) { oog.set(...a.oog); doel.set(...a.doel); }
  if (oog.y < 0.07) oog.y = 0.07;
  ochtendOp.set(...a.op).lerp(ochtendA.set(...b.op), zacht).normalize();
  let hoek = a.hoek + (b.hoek - a.hoek) * zacht;
  // Achter de auto aan: tussen het opstijgen en het remmen hangt de camera recht achter de Porsche (6,4 m achter
  // het midden, 80 cm naar rechts, 1,3 m hoog). Zo dekt de auto de dame op de vluchtheuvel af tot
  // hij stilstaat; pas dan zwiept de camera naar links en zie je waarom hij remde. (In de eerste versie stond ze
  // al van ver in beeld, stil.)
  const volg = smooth01((u - 0.25) / 0.07) * (1 - smooth01((u - 0.585) / 0.05));
  if (volg > 0) {
    const deel = autoDeel(u);
    OCHTEND_ROUTE.getPointAt(Math.max(0.0005, Math.min(0.9985, deel)), ochtendA);
    OCHTEND_ROUTE.getPointAt(Math.max(0.002, Math.min(1, deel + 0.0015)), ochtendB);
    ochtendB.sub(ochtendA).setY(0).normalize();
    const vx = ochtendA.x - ochtendB.x * 6.4 - ochtendB.z * 0.8, vz = ochtendA.z - ochtendB.z * 6.4 + ochtendB.x * 0.8;
    const dx = ochtendA.x + ochtendB.x * 5, dz = ochtendA.z + ochtendB.z * 5;
    oog.set(oog.x + (vx - oog.x) * volg, oog.y + (1.3 - oog.y) * volg, oog.z + (vz - oog.z) * volg);
    doel.set(doel.x + (dx - doel.x) * volg, doel.y + (0.8 - doel.y) * volg, doel.z + (dz - doel.z) * volg);
    hoek += (38 - hoek) * volg;
  }
  return { hoek, rol: (a.rol + (b.rol - a.rol) * zacht) * Math.PI / 180 };
}
// Blaadjes op de Torenlaan: ze liggen op de weg, vliegen op als de auto erlangs is en dwarrelen terug. Elk blad
// heeft een vaste plek langs de route; `uOp` is de scrollstand waarop de auto daar passeert.
let blaadjes = null;
function bouwBlaadjes() {
  const N = 46, groep = new THREE.Group(), lijst = [];
  const vorm = new THREE.Shape();
  vorm.moveTo(0, -0.07); vorm.quadraticCurveTo(0.055, -0.02, 0, 0.08); vorm.quadraticCurveTo(-0.055, -0.02, 0, -0.07);
  const geo = new THREE.ShapeGeometry(vorm, 4);
  let zaad = 9; const kans = () => (zaad = (zaad * 16807) % 2147483647) / 2147483647;
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    // Vanaf een eind voorbij de camera tot vlak voor de oversteek: een blad dat tien centimeter voor de lens ligt,
    // vult het halve beeld.
    const deel = 0.53 + 0.40 * kans();
    OCHTEND_ROUTE.getPointAt(deel, p); OCHTEND_ROUTE.getPointAt(Math.min(1, deel + 0.005), q);
    const rx = q.x - p.x, rz = q.z - p.z, rl = Math.hypot(rx, rz) || 1;
    const opzij = (kans() - 0.5) * 3.4;
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: kans() < 0.5 ? 0xf3a83c : 0xc8802f, side: THREE.DoubleSide, fog: false, toneMapped: false }));
    // de scrollstand waarop de auto dit blad passeert
    let u0 = 0.14, u1 = 0.60;
    for (let k = 0; k < 24; k++) { const m = (u0 + u1) / 2; if (autoDeel(m) < deel) u0 = m; else u1 = m; }
    lijst.push({ mesh, x: p.x - rz / rl * opzij, z: p.z + rx / rl * opzij, rx: rx / rl, rz: rz / rl, uOp: u1,
      hoog: 0.35 + 0.95 * kans(), mee: 1.2 + 2.6 * kans(), zwaai: (kans() - 0.5) * 1.6, draai: 4 + 9 * kans(), fase: kans() * 6.28, duur: 0.045 + 0.04 * kans() });
    groep.add(mesh);
  }
  return { groep, zet(u) {
    for (const b of lijst) {
      const t = Math.max(0, Math.min(1, (u - b.uOp) / b.duur));      // 0 ligt nog, 1 ligt weer
      const boog = Math.sin(Math.PI * t) * (1 - 0.35 * t);
      const ver = 1 - (1 - t) * (1 - t);
      b.mesh.position.set(b.x + b.rx * b.mee * ver - b.rz * b.zwaai * ver, 0.11 + b.hoog * boog, b.z + b.rz * b.mee * ver + b.rx * b.zwaai * ver);
      const los = t > 0 && t < 1 ? 1 : 0;
      b.mesh.rotation.set(-Math.PI / 2 + los * Math.sin(b.fase + t * b.draai) * 1.3, b.fase + t * b.draai * 0.6, los * Math.cos(b.fase + t * b.draai * 1.3) * 1.1);
    }
  } };
}
// Het kopje op het terras: een kop, een schotel en drie lijntjes damp, als eenvoudige vormen met een inktlijn.
function bouwKopje() {
  const groep = new THREE.Group();
  const vul = (kleur) => new THREE.MeshBasicMaterial({ color: kleur, fog: false, toneMapped: false });
  const rand = new THREE.LineBasicMaterial({ color: 0x0a1d26 });
  const deel = (geo, kleur, y) => { const m = new THREE.Mesh(geo, vul(kleur)); m.position.y = y; m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), rand)); groep.add(m); return m; };
  deel(new THREE.CylinderGeometry(0.075, 0.05, 0.012, 28), 0xdfe0aa, 0.006);                 // schotel
  deel(new THREE.CylinderGeometry(0.038, 0.027, 0.055, 24, 1, true), 0xdfe0aa, 0.04);        // kop
  deel(new THREE.CircleGeometry(0.035, 24).rotateX(-Math.PI / 2), 0x1d4753, 0.062);          // koffie
  const dampen = [];
  const oor = deel(new THREE.TorusGeometry(0.018, 0.005, 6, 14, Math.PI), 0xdfe0aa, 0.04);
  oor.rotation.z = -Math.PI / 2; oor.position.x = 0.04;
  for (let i = 0; i < 3; i++) {                                                               // damp
    const pts = []; for (let k = 0; k <= 10; k++) pts.push(new THREE.Vector3((i - 1) * 0.016 + Math.sin(k * 0.9 + i * 2) * 0.008, 0.075 + k * 0.011, Math.cos(k * 0.7 + i) * 0.006));
    const damp = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x4f8480, transparent: true, opacity: 0.85 }));
    damp.userData.i = i;
    dampen.push(damp); groep.add(damp);
  }
  // De damp kringelt: elke sliert golft trager dan hij stijgt en zwaait bovenaan het wijdst. Loopt op de klok.
  groep.userData.zet = (sec) => {
    for (const damp of dampen) {
      const pos = damp.geometry.attributes.position, i = damp.userData.i;
      for (let k = 0; k <= 10; k++) {
        const wijd = 0.003 + k * 0.0011;
        pos.setXYZ(k, (i - 1) * 0.016 + Math.sin(k * 0.9 + i * 2 - sec * 1.7) * wijd, 0.075 + k * 0.011, Math.cos(k * 0.7 + i - sec * 1.2) * wijd * 0.7);
      }
      pos.needsUpdate = true;
    }
  };
  groep.position.set(-33.22, 0.901, 21.14);       // op het blad van de eerste tafel (vlonder 15 cm + 75 cm)
  return groep;
}
// ---- Het terras van Chapeau. De tafels en stoelen uit het model waren rechte blokjes (de eigenaar: "te nep"); ze
// gaan eruit en er komt een eigen terrasset voor in de plaats: een ronde tafel op één poot en bistrostoelen met
// een gebogen rugleuning, dunne poten en een gevlochten zitting. Eigen vormen, geen aangeleverd model.
// De plekken komen uit het model zelf (twintig tafels met elk drie stoelen; de draai is in graden, naar de tafel).
const TERRAS_TAFELS = [[-33.1,21.0],[-35.0,23.8],[-37.0,26.3],[-40.0,30.4],[-43.4,31.7],[-46.25,37.75],[-38.75,33.75],[-46.5,34.25],[-50.25,39.0],[-42.5,37.0],[-35.5,21.25],[-49.25,18.0],[-44.0,16.25],[-41.25,34.25],[-47.25,16.0],[-48.5,36.5],[-50.75,16.0],[-38.0,20.25],[-36.75,30.25],[-43.75,34.25]];
const TERRAS_STOELEN = [[-32.56,21.56,-136],[-32.97,20.23,-10],[-33.87,20.89,82],[-34.46,24.36,-136],[-34.87,23.03,-10],[-35.77,23.69,82],[-36.46,26.86,-136],[-36.87,25.53,-10],[-37.77,26.19,82],[-39.46,30.96,-136],[-39.87,29.63,-10],[-40.77,30.29,82],[-42.86,32.26,-136],[-43.27,30.93,-10],[-44.17,31.59,82],[-46.88,37.3,54],[-46.24,38.53,-179],[-45.47,37.72,-88],[-38.33,33.09,-33],[-39.53,33.8,93],[-38.68,34.53,-175],[-45.78,33.95,-67],[-47.17,33.85,59],[-46.88,34.93,150],[-50.2,39.78,-176],[-49.65,38.5,-50],[-50.77,38.42,42],[-42.91,37.66,148],[-41.72,36.94,-86],[-42.58,36.22,6],[-35.03,20.63,-37],[-36.28,21.24,89],[-35.49,22.03,-179],[-48.52,17.72,-69],[-49.9,17.58,57],[-49.65,18.67,149],[-44.53,15.68,43],[-44.15,17.01,169],[-43.23,16.38,-100],[-42.01,34.43,103],[-40.66,34.76,-131],[-40.76,33.64,-39],[-47.43,15.24,13],[-47.76,16.59,139],[-46.65,16.49,-129],[-48.47,37.28,-178],[-47.89,36.02,-52],[-49.0,35.9,40],[-50.87,15.23,9],[-51.31,16.55,135],[-50.19,16.54,-134],[-38.63,19.79,54],[-38.01,21.03,180],[-37.22,20.23,-89],[-37.5,30.46,106],[-36.14,30.73,-128],[-36.29,29.62,-36],[-44.45,34.59,116],[-43.06,34.61,-118],[-43.41,33.55,-26]];
// Hier staat iets hogers tussen de tafels (een scherm, een paal): dat blijft staan.
const TERRAS_BLIJFT = new Set([[-41.5,30.0],[-41.25,29.75],[-41.25,30.0],[-41.0,29.5],[-41.0,29.75],[-40.75,29.5],[-40.75,29.75],[-40.75,30.0],[-40.5,29.25],[-40.5,29.75],[-40.25,29.5],[-40.25,29.75],[-39.75,29.25],[-39.75,29.5],[-39.5,29.25],[-39.5,29.5],[-39.25,29.0],[-39.25,29.25],[-37.75,25.75],[-37.75,26.0],[-37.5,25.75],[-37.5,26.0]].map(([x, z]) => Math.round(x / 0.25) + ',' + Math.round(z / 0.25)));
const terrasVloer = (i) => (i < 5 ? 0.15 : 0.035);      // de eerste vijf tafels staan op het vlonder tegen de gevel
function opTerrasMeubel(x, y, z) {
  if (y > 1.12 || x > -31.5 || x < -52.5 || z < 14 || z > 41) return false;
  if (TERRAS_BLIJFT.has(Math.round(x / 0.25) + ',' + Math.round(z / 0.25))) return false;
  for (const [tx, tz] of TERRAS_TAFELS) if (Math.hypot(x - tx, z - tz) < 1.2) return true;
  return false;
}
// De vlakken van de oude meubels uit het model halen (hout, zwart en kalkwit, lager dan 1,12 m, bij een tafel).
function zonderTerrasmeubels(vPos, vVak, id) {
  const n = vPos.length / 9, houd = new Uint8Array(n);
  let aantal = 0;
  for (let t = 0; t < n; t++) {
    const s = vVak[t * 6], o = t * 9;
    const weg = (s === id.hout || s === id.zwart || s === id.kalkwit)
      && opTerrasMeubel((vPos[o] + vPos[o + 3] + vPos[o + 6]) / 3, (vPos[o + 1] + vPos[o + 4] + vPos[o + 7]) / 3, (vPos[o + 2] + vPos[o + 5] + vPos[o + 8]) / 3);
    if (!weg) { houd[t] = 1; aantal++; }
  }
  const nPos = new Float32Array(aantal * 9), nVak = new Uint8Array(aantal * 6);
  let j = 0;
  for (let t = 0; t < n; t++) {
    if (!houd[t]) continue;
    nPos.set(vPos.subarray(t * 9, t * 9 + 9), j * 9); nVak.set(vVak.subarray(t * 6, t * 6 + 6), j * 6); j++;
  }
  return { vPos: nPos, vVak: nVak, weg: n - aantal };
}
// Het nieuwe terras: alle tafels en stoelen als drie samengevoegde vormen (staal, zitting, blad), elk in twee tonen
// naar de zon, met een inktrand eromheen (dezelfde vorm iets groter, alleen de achterkant) en het vlechtwerk als
// een paar lijnen op de zitting. In Strip in de drie inkten, anders in staal, riet en marmer.
// ---- De terrassen van Chapeau en Schutte naar de dronefoto's van de eigenaar (2 december). Wat in de bestanden van
// het model zelf anders moet, gebeurt hier bij het laden; wat erbij komt (heggen, schulpranden, rozenboog,
// parkeerstrepen) bouwt bouwChapeauHerstel.
// De parasols op beide terrassen: midden, straal, draaiing van het achtkant in graden, en 1 = mintgroen.
const TERRAS_PARASOLS = [[-47.25, 16.0, 1.43, 14.1, 0], [-50.75, 16.0, 1.44, 9.6, 0], [-35.5, 21.25, 1.44, 7.2, 0], [-36.75, 30.25, 1.44, 1.2, 0],
  [-38.75, 33.75, 1.44, 13.3, 1], [-43.75, 34.25, 1.44, 11.6, 0], [-48.5, 36.5, 1.5, 15.3, 1], [-53.25, 38.0, 1.45, 19.0, 0], [-50.25, 39.0, 1.44, 17.8, 0],
  [-43.25, 39.75, 1.43, 25.1, 1], [-46.5, 42.25, 1.44, 43.6, 0], [-54.5, 42.75, 1.43, 18.7, 1], [-50.75, 44.25, 1.44, 29.1, 0]];
// De boom die midden op het terras van Schutte stond, staat in het echt bij de parkeerplaats en is groter.
const SCHUTTE_BOOM = { van: [-52.33, 38.25], naar: [-60.6, 46.4], schaal: 1.5, straal: 2.5 };
// Het rieten dak van Schutte is in het echt een hoge kap; in het model was hij laag. Alles boven de goot (2,4 m)
// binnen de plattegrond van het dak wordt 1,4 keer zo hoog: de nok gaat van 7,6 naar 9,7 m.
// Het is een schilddak: de oostkop liep al schuin af, de westkop was een rechte topgevel. Alles boven de goot
// binnen 1,2 m van die westkop (langs de nok gemeten: `kopT`) schuift naar binnen, evenredig met de hoogte, tot
// 4 m bij de nok (`schild`). De nokrichting ligt in beide dakvlakken, dus die blijven vlak; de topgevel wordt het
// schild en krijgt het riet van het dak.
const SCHUTTE_DAK = { x0: -73, x1: -36, z0: 17, z1: 43, goot: 2.4, keer: 1.4, cel: 0.25, nokX: 0.937, nokZ: -0.349, kopT: -73.3, nok: 9.68, schild: 4.0 };
// De nok zelf, na het ophogen en het schild: voor de ronde nokvorst.
const SCHUTTE_NOK = [[-63.45, 9.68, 31.8], [-60.0, 9.6, 30.5], [-51.3, 9.26, 26.95], [-41.75, 8.98, 23.05]];
function pasTerrassenAan(vPos, vVak, id) {
  const D = SCHUTTE_DAK, breed = Math.ceil((D.x1 - D.x0) / D.cel), diep = Math.ceil((D.z1 - D.z0) / D.cel), masker = new Uint8Array(breed * diep);
  const n = vPos.length / 9;
  for (let t = 0; t < n; t++) {
    const o = t * 9, s = vVak[t * 6];
    const mx = (vPos[o] + vPos[o + 3] + vPos[o + 6]) / 3, my = (vPos[o + 1] + vPos[o + 4] + vPos[o + 7]) / 3, mz = (vPos[o + 2] + vPos[o + 5] + vPos[o + 8]) / 3;
    // mintgroene parasols
    if (s === id.luifel) for (const [cx, cz, , , mint] of TERRAS_PARASOLS) if (mint && Math.hypot(mx - cx, mz - cz) < 1.6) { vVak[t * 6] = vVak[t * 6 + 2] = vVak[t * 6 + 4] = id.dak_koper; break; }
    // de parkeerplaats links van Schutte: gras en border worden erf
    if (my < 0.3 && (s === id.border || s === id.gazon || s === id.berm) && mx > -67 && mx < -58.6 && mz > 37.5 && mz < 53.5) vVak[t * 6] = vVak[t * 6 + 2] = vVak[t * 6 + 4] = id.erf;
    // de plattegrond van het rieten dak: elke driehoek van het dak kleurt de cellen onder zich
    if (s === id.dak_riet && mx > D.x0 && mx < D.x1 && mz > D.z0 && mz < D.z1) {
      const ax = vPos[o], az = vPos[o + 2], bx = vPos[o + 3], bz = vPos[o + 5], cx = vPos[o + 6], cz = vPos[o + 8];
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - D.x0) / D.cel)), i1 = Math.min(breed - 1, Math.floor((Math.max(ax, bx, cx) - D.x0) / D.cel));
      const j0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - D.z0) / D.cel)), j1 = Math.min(diep - 1, Math.floor((Math.max(az, bz, cz) - D.z0) / D.cel));
      const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(det) < 1e-9) continue;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = D.x0 + (i + 0.5) * D.cel, pz = D.z0 + (j + 0.5) * D.cel;
        const l1 = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / det, l2 = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / det;
        if (l1 >= -0.15 && l2 >= -0.15 && 1 - l1 - l2 >= -0.15) masker[j * breed + i] = 1;
      }
    }
  }
  const onderDak = (x, z) => { const i = Math.floor((x - D.x0) / D.cel), j = Math.floor((z - D.z0) / D.cel); return i >= 0 && j >= 0 && i < breed && j < diep && masker[j * breed + i] === 1; };
  const inKop = (arr, o) => arr[o + 1] > D.goot + 0.05 && arr[o] * D.nokX + arr[o + 2] * D.nokZ < D.kopT && onderDak(arr[o], arr[o + 2]);
  const til = (arr, o) => {
    const y = arr[o + 1];
    if (!(y > D.goot + 0.05 && onderDak(arr[o], arr[o + 2]))) return;
    const kop = arr[o] * D.nokX + arr[o + 2] * D.nokZ < D.kopT, hoog = D.goot + (y - D.goot) * D.keer;
    arr[o + 1] = hoog;
    if (kop) { const f = Math.min(1, (hoog - D.goot) / (D.nok - D.goot)) * D.schild; arr[o] += D.nokX * f; arr[o + 2] += D.nokZ * f; }
  };
  for (let t = 0; t < n; t++) {
    const s = vVak[t * 6], o = t * 9;
    if (s === id.luifel || s === id.dak_koper || s === id.g_grijs) continue;
    // de topgevel aan de westkop wordt dakvlak
    if (s !== id.dak_riet && s !== id.dak_antraciet && inKop(vPos, o) && inKop(vPos, o + 3) && inKop(vPos, o + 6)) vVak[t * 6] = vVak[t * 6 + 2] = vVak[t * 6 + 4] = id.dak_riet;
    til(vPos, o); til(vPos, o + 3); til(vPos, o + 6);
  }
  return til;
}
// ---- Kale takken uit de kruinen (de eigenaar, 2 december: "bomen die alleen wat rechte takken/stokken hebben",
// bij Moeke en voor de Albert Heijn). In het model heeft een aantal bomen een skelet van dunne houten takken
// (vak `hout`) binnen de wolk van de kruin. Waar de wolk kleiner is dan het skelet steken ze erdoor, en de
// tekenstijl maakt er dikke zwarte stokken van. Al het hout boven 2,4 m dat binnen 3,5 m van een stam én onder of
// naast blad ligt gaat weg, met zijn lijnen; de stam zelf (vak `stam`) blijft. Hout aan gebouwen ligt niet bij een
// stam onder blad en blijft dus staan.
// Twee bomen links van Moeke bestaan alleen uit zo'n skelet, zonder kruin: plek en hoogte van de top. Hun takken
// gaan ook weg en ze krijgen een kruin (een kopie van de boom van het terras van Schutte, 1,4 keer zo groot).
const KALE_BOMEN = [[-95.95, 72.46, 5.1], [-88.86, 69.43, 5.5]];
function zonderTakken(vPos, vVak, lPos, rPos, rVak, id) {
  const CEL = 0.5, X0 = -330, Z0 = -210, BREED = 1060, DIEP = 1140;
  const cel = (x, z) => { const i = Math.floor((x - X0) / CEL), j = Math.floor((z - Z0) / CEL); return i >= 0 && j >= 0 && i < BREED && j < DIEP ? j * BREED + i : -1; };
  const stam = new Uint8Array(BREED * DIEP), blad = new Uint8Array(BREED * DIEP);
  const spreid = (rooster, x, z, straal) => {
    const i0 = Math.floor((x - X0) / CEL), j0 = Math.floor((z - Z0) / CEL);
    for (let dj = -straal; dj <= straal; dj++) for (let di = -straal; di <= straal; di++) {
      if (di * di + dj * dj > straal * straal) continue;
      const i = i0 + di, j = j0 + dj; if (i >= 0 && j >= 0 && i < BREED && j < DIEP) rooster[j * BREED + i] = 1;
    }
  };
  for (let t = 0; t < rPos.length / 9; t++) {
    const s = rVak[t * 6], o = t * 9;
    if (s === id.stam) spreid(stam, (rPos[o] + rPos[o + 3] + rPos[o + 6]) / 3, (rPos[o + 2] + rPos[o + 5] + rPos[o + 8]) / 3, 7);
    else if (s === id.blad_a || s === id.blad_b || s === id.blad_c) for (let k = 0; k < 9; k += 3) spreid(blad, rPos[o + k], rPos[o + k + 2], 1);
  }
  for (const [x, z] of KALE_BOMEN) { spreid(stam, x, z, 7); spreid(blad, x, z, 7); }
  const weg = new Set(), sleutel = (x, y, z) => Math.round(x * 50) + ',' + Math.round(y * 50) + ',' + Math.round(z * 50);
  let aantal = 0;
  for (let t = 0; t < vPos.length / 9; t++) {
    if (vVak[t * 6] !== id.hout) continue;
    const o = t * 9, mx = (vPos[o] + vPos[o + 3] + vPos[o + 6]) / 3, my = (vPos[o + 1] + vPos[o + 4] + vPos[o + 7]) / 3, mz = (vPos[o + 2] + vPos[o + 5] + vPos[o + 8]) / 3;
    const c = cel(mx, mz);
    if (my < 2.4 || c < 0 || !stam[c] || !blad[c]) continue;
    for (let k = 0; k < 9; k += 3) weg.add(sleutel(vPos[o + k], vPos[o + k + 1], vPos[o + k + 2]));
    for (let k = 0; k < 9; k += 3) { vPos[o + k] = mx; vPos[o + k + 1] = -40; vPos[o + k + 2] = mz; }      // een driehoek zonder oppervlak, onder de grond
    aantal++;
  }
  let lijnen = 0;
  for (let o = 0; o < lPos.length; o += 6) {
    if (lPos[o + 1] < 2.0 && lPos[o + 4] < 2.0) continue;
    const c = cel((lPos[o] + lPos[o + 3]) / 2, (lPos[o + 2] + lPos[o + 5]) / 2);
    if (c < 0 || !stam[c]) continue;
    if (weg.has(sleutel(lPos[o], lPos[o + 1], lPos[o + 2])) && weg.has(sleutel(lPos[o + 3], lPos[o + 4], lPos[o + 5]))) { lPos[o + 1] = lPos[o + 4] = -40; lPos[o + 3] = lPos[o]; lPos[o + 5] = lPos[o + 2]; lijnen++; }
  }
  return { aantal, lijnen };
}
// De lijnen en de ronde vormen volgen: het dak omhoog, de boom naar zijn nieuwe plek.
function pasTerrasLijnenEnRompAan(til, lPos, rPos, rNor, rVak, id) {
  const B = SCHUTTE_BOOM, inBoom = (x, z, r) => Math.hypot(x - B.van[0], z - B.van[1]) < r;
  // de kruin van de terrasboom, vóór hij verhuist: het voorbeeld voor de kale bomen
  const kruin = [];
  for (let t = 0; t < rPos.length / 9; t++) {
    const s = rVak[t * 6], o = t * 9;
    if ((s === id.blad_a || s === id.blad_b || s === id.blad_c) && inBoom((rPos[o] + rPos[o + 3] + rPos[o + 6]) / 3, (rPos[o + 2] + rPos[o + 5] + rPos[o + 8]) / 3, B.straal)) kruin.push(t);
  }
  const erbij = kruin.length * KALE_BOMEN.length;
  const nPos = new rPos.constructor(rPos.length + erbij * 9), nNor = new rNor.constructor(rNor.length + erbij * 9), nVak = new rVak.constructor(rVak.length + erbij * 6);
  nPos.set(rPos); nNor.set(rNor); nVak.set(rVak);
  let w = rPos.length / 9;
  for (const [bx, bz, top] of KALE_BOMEN) for (const t of kruin) {
    for (let k = 0; k < 9; k += 3) {
      nPos[w * 9 + k] = bx + (rPos[t * 9 + k] - B.van[0]) * 1.4; nPos[w * 9 + k + 1] = top - 0.4 + (rPos[t * 9 + k + 1] - 4.45) * 1.4; nPos[w * 9 + k + 2] = bz + (rPos[t * 9 + k + 2] - B.van[1]) * 1.4;
    }
    for (let k = 0; k < 9; k++) nNor[w * 9 + k] = rNor[t * 9 + k];
    for (let k = 0; k < 6; k++) nVak[w * 6 + k] = rVak[t * 6 + k];
    w++;
  }
  const oudAantal = rPos.length / 9;
  rPos = nPos; rVak = nVak;
  const verplaats = (arr, o) => { arr[o] = B.naar[0] + (arr[o] - B.van[0]) * B.schaal; arr[o + 1] *= B.schaal; arr[o + 2] = B.naar[1] + (arr[o + 2] - B.van[1]) * B.schaal; };
  for (let o = 0; o < lPos.length; o += 6) {
    // lijnen van de kruin (boven de parasols) en van de stam (dicht bij het midden) gaan met de boom mee
    const kruin = lPos[o + 1] > 2.75 && lPos[o + 4] > 2.75 && inBoom(lPos[o], lPos[o + 2], B.straal) && inBoom(lPos[o + 3], lPos[o + 5], B.straal);
    const stam = inBoom(lPos[o], lPos[o + 2], 0.45) && inBoom(lPos[o + 3], lPos[o + 5], 0.45);
    if (kruin || stam) { verplaats(lPos, o); verplaats(lPos, o + 3); } else { til(lPos, o); til(lPos, o + 3); }
  }
  for (let t = 0; t < oudAantal; t++) {
    const s = rVak[t * 6], o = t * 9, boom = s === id.stam || s === id.blad_a || s === id.blad_b || s === id.blad_c;
    if (boom) { if (inBoom((rPos[o] + rPos[o + 3] + rPos[o + 6]) / 3, (rPos[o + 2] + rPos[o + 5] + rPos[o + 8]) / 3, B.straal)) { verplaats(rPos, o); verplaats(rPos, o + 3); verplaats(rPos, o + 6); } }
    else { til(rPos, o); til(rPos, o + 3); til(rPos, o + 6); }
  }
  return { rPos: nPos, rNor: nNor, rVak: nVak };
}
// In het ochtendverhaal zit aan deze tafel de man met de espresso; zijn tekening brengt stoel en tafel zelf mee.
const TERRAS_FIGUURTAFEL = OCHTEND ? 10 : -1;
function bouwTerras() {
  const groep = new THREE.Group();
  const delen = { staal: [], zitting: [], blad: [] };
  const vlecht = [];
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), op = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3();
  const voeg = (soort, geo, matrix) => { const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(matrix); delen[soort].push(g); };
  const buis = (soort, a, b, straal, matrix) => {       // een rechte buis van a naar b
    const van = new THREE.Vector3(...a), naar = new THREE.Vector3(...b), l = van.distanceTo(naar);
    const g = new THREE.CylinderGeometry(straal, straal, l, 7, 1);
    Q.setFromUnitVectors(op, v.subVectors(naar, van).normalize());
    g.applyMatrix4(new THREE.Matrix4().compose(van.clone().add(naar).multiplyScalar(0.5), Q, new THREE.Vector3(1, 1, 1)));
    voeg(soort, g, matrix);
  };
  const boog = (soort, punten, straal, matrix) => voeg(soort, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(punten.map((p) => new THREE.Vector3(...p))), 28, straal, 7, false), matrix);
  const ring = (soort, r, dik, y, matrix) => { const g = new THREE.TorusGeometry(r, dik, 7, 30); g.rotateX(Math.PI / 2); g.translate(0, y, 0); voeg(soort, g, matrix); };
  const schijf = (soort, r0, r1, h, y, matrix) => { const g = new THREE.CylinderGeometry(r0, r1, h, 30, 1); g.translate(0, y, 0); voeg(soort, g, matrix); };

  TERRAS_TAFELS.forEach(([x, z], i) => {
    if (i === TERRAS_FIGUURTAFEL) return;
    M.makeTranslation(x, terrasVloer(i), z);
    schijf('blad', 0.40, 0.40, 0.028, 0.736, M);                    // het blad, bovenkant op 75 cm
    ring('staal', 0.40, 0.012, 0.724, M);                           // de rand
    schijf('staal', 0.026, 0.026, 0.70, 0.37, M);                   // de poot
    schijf('staal', 0.06, 0.23, 0.035, 0.022, M);                   // de voet
  });
  TERRAS_STOELEN.forEach(([x, z, draai], i) => {
    if (Math.floor(i / 3) === TERRAS_FIGUURTAFEL) return;
    M.compose(new THREE.Vector3(x, terrasVloer(Math.floor(i / 3)), z), Q.clone().setFromAxisAngle(op, draai * Math.PI / 180), new THREE.Vector3(1, 1, 1));
    const m = M.clone();
    schijf('zitting', 0.185, 0.185, 0.02, 0.462, m);                // de zitting; de voorkant is +z, naar de tafel
    ring('staal', 0.19, 0.011, 0.452, m);
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) buis('staal', [sx * 0.125, 0.45, sz * 0.125], [sx * 0.185, 0, sz * (sz > 0 ? 0.175 : 0.215)], 0.011, m);
    ring('staal', 0.165, 0.007, 0.21, m);                           // de sport tussen de poten
    boog('staal', [[-0.15, 0.45, -0.12], [-0.175, 0.66, -0.19], [-0.12, 0.84, -0.235], [0, 0.90, -0.25], [0.12, 0.84, -0.235], [0.175, 0.66, -0.19], [0.15, 0.45, -0.12]], 0.011, m);
    boog('staal', [[-0.075, 0.46, -0.165], [-0.085, 0.62, -0.205], [0, 0.76, -0.235], [0.085, 0.62, -0.205], [0.075, 0.46, -0.165]], 0.008, m);
    // vlechtwerk: een ruit van lijnen binnen de zitting
    for (let k = -3; k <= 3; k++) {
      const d = k * 0.05, half = Math.sqrt(Math.max(0, 0.165 * 0.165 - d * d));
      for (const [ax, az, bx, bz] of [[d, -half, d, half], [-half, d, half, d]]) {
        vlecht.push(v.set(ax, 0.4735, az).applyMatrix4(m).toArray(), v.set(bx, 0.4735, bz).applyMatrix4(m).toArray());
      }
    }
  });
  const kleur = (h) => new THREE.Vector3(...hex(h));
  const tweetoon = (licht, schaduw, stripLicht, stripSchaduw) => new THREE.ShaderMaterial({
    uniforms: { uZon: LICHT.uZon, uStrip: LICHT.uStrip, a: { value: kleur(licht) }, b: { value: kleur(schaduw) }, sa: { value: kleur(stripLicht) }, sb: { value: kleur(stripSchaduw) } },
    vertexShader: `varying vec3 vN; void main() { vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uZon, a, b, sa, sb; uniform float uStrip; varying vec3 vN;
      void main() { bool licht = dot(normalize(vN), uZon) > 0.06; gl_FragColor = vec4(mix(licht ? a : b, licht ? sa : sb, uStrip), 1.0); }`,
  });
  const inkt = new THREE.ShaderMaterial({
    uniforms: { uInkt: LICHT.uInktKleur },
    vertexShader: `void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * 0.0065, 1.0); }`,
    fragmentShader: `uniform vec3 uInkt; void main() { gl_FragColor = vec4(uInkt, 1.0); }`,
    side: THREE.BackSide,
  });
  const samen = (lijst) => {
    let n = 0; for (const g of lijst) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    let o = 0;
    for (const g of lijst) { pos.set(g.attributes.position.array, o); nor.set(g.attributes.normal.array, o); o += g.attributes.position.count * 3; g.dispose(); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    return geo;
  };
  const mats = {
    staal: tweetoon('#5d666c', '#3a4248', '#2c5d66', '#143540'),
    zitting: tweetoon('#e6d3a4', '#b79f6f', '#dfe0aa', '#7fa69a'),
    blad: tweetoon('#f3f0e8', '#c9c6be', '#e9eab8', '#8fb0a2'),
  };
  for (const soort of Object.keys(delen)) {
    const geo = samen(delen[soort]);
    groep.add(new THREE.Mesh(geo, mats[soort]), new THREE.Mesh(geo, inkt));
  }
  const lijnGeo = new THREE.BufferGeometry();
  lijnGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vlecht.flat()), 3));
  groep.add(new THREE.LineSegments(lijnGeo, new THREE.LineBasicMaterial({ color: 0x0a1d26, transparent: true, opacity: 0.55 })));
  // een inktvlek onder elke tafel, als schaduw van het stel
  const vlekGeo = new THREE.CircleGeometry(1.0, 28).rotateX(-Math.PI / 2);
  const vlekMat = new THREE.MeshBasicMaterial({ color: 0x0a1d26, transparent: true, opacity: 0.22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  TERRAS_TAFELS.forEach(([x, z], i) => { const m = new THREE.Mesh(vlekGeo, vlekMat); m.position.set(x + 0.15, terrasVloer(i) + 0.012, z + 0.1); m.scale.set(1, 1, 0.8); groep.add(m); });
  return groep;
}
const titelEl = document.getElementById('openingstitel');
const windFiguren = [], stapFiguren = [];
const titels = [];
const titelDag = new THREE.Color(), titelNacht = new THREE.Color();
const knipEl = document.getElementById('knip');
// Een zin als vlak in de wereld: de letters (Fraunces) op een doorzichtig doek, recht overeind, gericht naar waar de
// camera van dat shot staat. Het vlak schrijft geen diepte maar leest hem wel: wat ervoor staat, valt eroverheen.
function bouwTitel(shot) {
  const { regels, plek, breed } = shot.tekst;
  const c = document.createElement('canvas'), g = c.getContext('2d');
  const maat = 220, letter = `400 ${maat}px "Fraunces", Georgia, serif`;
  g.font = letter;
  const b = Math.max(...regels.map((t) => g.measureText(t).width));
  // Een dakreclame staat op staanders: daarvoor is het doek onderaan langer.
  const poot = shot.tekst.staanders ? 150 : 0;
  c.width = Math.ceil(b + 80); c.height = Math.ceil(regels.length * maat * 1.08 + 90 + poot);
  g.font = letter; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#ffffff';
  const soort = shot.tekst.soort || 'lucht';
  const schrijf = (hoe) => regels.forEach((t, i) => g[hoe](t, c.width / 2, 40 + maat * 0.86 + i * maat * 1.08));
  if (soort === 'neon') {
    // Lichtreclame: de letters als buis (alleen de omtrek), oranje met een gloed, op twee dunne rails.
    g.fillStyle = '#0a1d26';
    for (let i = 0; i < regels.length; i++) g.fillRect(30, 40 + maat * 0.86 + i * maat * 1.08 + 14, c.width - 60, 7);
    if (poot) {
      const onder = 40 + maat * 0.86 + (regels.length - 1) * maat * 1.08 + 14;
      for (const x of [0.16, 0.5, 0.84]) g.fillRect(c.width * x - 4, onder, 8, c.height - onder);
      g.lineWidth = 5; g.strokeStyle = '#0a1d26'; g.beginPath();
      for (const [x0, x1] of [[0.16, 0.5], [0.5, 0.84]]) { g.moveTo(c.width * x0, onder + 7); g.lineTo(c.width * x1, c.height); g.moveTo(c.width * x1, onder + 7); g.lineTo(c.width * x0, c.height); }
      g.stroke();
    }
    g.lineJoin = 'round'; g.strokeStyle = '#f3a83c'; g.shadowColor = '#f3a83c';
    g.lineWidth = 9; g.shadowBlur = 46; schrijf('strokeText'); schrijf('strokeText');
    g.shadowBlur = 0; g.lineWidth = 4; g.strokeStyle = '#ffe9b0'; schrijf('strokeText');
  } else if (soort === 'straat') {
    // Wegbelettering: witte wegenverf die hier en daar is weggesleten.
    schrijf('fillText');
    g.globalCompositeOperation = 'destination-out';
    let zaad = 5; const kans = () => (zaad = (zaad * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 2600; i++) { g.globalAlpha = 0.35 + 0.5 * kans(); g.fillRect(kans() * c.width, kans() * c.height, 3 + kans() * 16, 2 + kans() * 5); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  } else schrijf('fillText');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(breed, breed * c.height / c.width),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  mesh.position.set(...plek);
  mesh.userData.soort = soort;
  const oog = shot.oog[0].clone().lerp(shot.oog[1], 0.5);
  if (soort === 'straat') {
    // Plat op de weg; de bovenkant van de letters wijst van de camera af (`naar`, in het grondvlak).
    mesh.rotation.order = 'YXZ';
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.y = Math.atan2(-shot.tekst.naar[0], -shot.tekst.naar[1]);
    mesh.material.polygonOffset = true; mesh.material.polygonOffsetFactor = -4; mesh.material.polygonOffsetUnits = -4;
  } else if (soort === 'neon') {
    mesh.rotation.y = Math.atan2(shot.tekst.naar[0], shot.tekst.naar[1]);      // haaks op de gevel eronder
  } else mesh.rotation.y = Math.atan2(oog.x - plek[0], oog.z - plek[2]);
  mesh.visible = false;
  mesh.renderOrder = 5;
  return mesh;
}

// Waar de Porsche is op zijn route (0..1) bij welke scrollstand: hij rijdt het dorp door terwijl de camera nog
// boven de kruising hangt en staat al op het erf als de camera de Meentweg in komt. Een auto die bij het dorp
// hoort, niet de hoofdpersoon.
const PORSCHE_SLEUTELS = [[0, 0.16], [0.30, 0.66], [0.52, 1.0], [1, 1.0]];
const KOPLICHT_SLEUTELS = [[0, 0], [0.34, 0], [0.42, 0.9], [0.50, 0.9], [0.58, 0], [1, 0]];
function sleutel(rij, u) {
  for (let i = 1; i < rij.length; i++) {
    if (u <= rij[i][0]) return rij[i - 1][1] + (rij[i][1] - rij[i - 1][1]) * ((u - rij[i - 1][0]) / (rij[i][0] - rij[i - 1][0]));
  }
  return rij[rij.length - 1][1];
}

// ---- De camera komt nooit in een pand of een haag. `model/hoogte.bin` is een kaart van het dorp van boven: per
// halve meter de hoogte van wat er staat (panden, muren, overkappingen, hagen; decimeters, uit de vlakken van het
// model). Staat de camera lager dan wat er binnen een kleine straal staat, dan schuift hij langs zijn kijklijn
// naar het doel tot hij vrij is; lukt dat niet, dan gaat hij eroverheen.
const HK = { x0: -80, z0: -40, stap: 0.5, b: 280, h: 240, data: null };
function hindernis(x, z, straal = 0.6) {
  if (!HK.data) return 0;
  let m = 0;
  for (let dz = -straal; dz <= straal + 1e-6; dz += HK.stap) {
    for (let dx = -straal; dx <= straal + 1e-6; dx += HK.stap) {
      const ix = Math.floor((x + dx - HK.x0) / HK.stap), iz = Math.floor((z + dz - HK.z0) / HK.stap);
      if (ix >= 0 && ix < HK.b && iz >= 0 && iz < HK.h) m = Math.max(m, HK.data[iz * HK.b + ix]);
    }
  }
  return m / 10;
}
const botsTmp = new THREE.Vector3();
function houdCameraVrij(oog, doel) {
  const marge = 0.35;
  if (oog.y > hindernis(oog.x, oog.z) + marge) return false;
  const afstand = oog.distanceTo(doel);
  for (let s = 0.5; s < afstand - 1.0; s += 0.5) {
    botsTmp.lerpVectors(oog, doel, s / afstand);
    if (botsTmp.y > hindernis(botsTmp.x, botsTmp.z) + marge) { oog.copy(botsTmp); return true; }
  }
  oog.y = hindernis(oog.x, oog.z) + marge + 0.1;
  return true;
}

// Boogpunten tussen 16:00 en 20:30 (buitenlangs het hoekpand via de kruising) — niet meer gebruikt door het pad hierboven
const BOOG_12_OOG = new THREE.Vector3(18.5, 4.4, 24.5);
const BOOG_12_DOEL = new THREE.Vector3(4.0, 3.2, 8.5);

let modus = 'scroll'; // 'scroll' | 'vrij'
let dagStaten = null;
let scrollU = 0;
let doelScrollU = 0;
let muisX = 0, muisY = 0;
let parX = 0, parY = 0;
let laatsteWolkNacht = null;
let laatsteActieveStap = -1;
const laatsteSlagZon = new THREE.Vector3(0, -1, 0);
const laatsteSlagDoel = new THREE.Vector3(999, 0, 999);
let laatsteSlagTijd = -9999;

const tmpOog = new THREE.Vector3();
const tmpDoel = new THREE.Vector3();
const tmpVooruit = new THREE.Vector3();
const tmpRechts = new THREE.Vector3();
const tmpUp = new THREE.Vector3(0, 1, 0);

function quadBezier(p0, p1, p2, t, uit) {
  const m = 1 - t;
  uit.set(
    m * m * p0.x + 2 * m * t * p1.x + t * t * p2.x,
    m * m * p0.y + 2 * m * t * p1.y + t * t * p2.y,
    m * m * p0.z + 2 * m * t * p1.z + t * t * p2.z,
  );
  return uit;
}

function berekenScrollU() {
  // ?u=0.45 zet het verhaal vast op één punt (voor afdrukken van een tussenstand).
  if (vraag.has('u')) return Math.max(0, Math.min(1, getal('u', 0)));
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  return Math.max(0, Math.min(1, window.scrollY / maxScroll));
}

function pasDagScrollToe(uRaw, forceSlag = false) {
  if (!dagStaten) return;
  const pagina = Math.max(0, Math.min(1, uRaw));
  const u = VOL ? Math.min(1, pagina / VOL_DEEL) : pagina;      // het ochtendverhaal zelf
  const slot = VOL ? Math.max(0, (pagina - VOL_DEEL) / (1 - VOL_DEEL)) : 0;   // de vlucht naar en het verblijf in het kantoor
  if (VOL) pasBlad(modus === 'scroll' ? pagina : -1);
  // Het verhaal is gemonteerd: vier shots achter elkaar, elk een kwart van het scrollen, met een harde las ertussen.
  // Binnen een shot schuift het licht een eind op naar het volgende tijdstip; op de las verspringt de tijd, zoals
  // in een film.
  const si = Math.min(SHOTS.length - 1, Math.floor(u * SHOTS.length));
  const sf = Math.max(0, Math.min(1, u * SHOTS.length - si));
  const shot = SHOTS[si];
  const seg = Math.min(2, si);
  const f = si >= 3 ? 1 : sf * 0.45 + (si === 2 ? 0 : 0);
  const e = f < 0.5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2;

  // Het ochtendverhaal speelt in één licht: de ochtend.
  const stA = OCHTEND ? dagStaten[0] : (si >= 3 ? dagStaten[2] : dagStaten[si]);
  const stB = OCHTEND ? dagStaten[0] : (si >= 3 ? dagStaten[3] : dagStaten[si + 1]);
  const stapA = DAG_STAPPEN[seg];
  const stapB = DAG_STAPPEN[seg + 1];

  // 1. Halverlichting alleen bij 22:00 (laatste hoofdstuk)
  gangLichtAan = OCHTEND ? 0 : smooth01((u - 0.78) / 0.18);

  // 2. Licht, palet, lucht en nevel vloeiend interpoleren
  pasKleurToe(stA, stB, f);
  const br = LICHT.uBrandt.value;
  const na = LICHT.uNacht.value;
  if (stB.sm.lamplicht) zet(LICHT.uLampKleur.value, stB.sm.lamplicht);
  else if (stA.sm.lamplicht) zet(LICHT.uLampKleur.value, stA.sm.lamplicht);

  // 3. Lampen, maan, sterren, vogels en dag-/nachtwolken meebewegen met het tijdstip
  for (const l of lampen) {
    l.visible = br > 0.04;
    l.material.opacity = br;
  }
  for (const k of lampKegels) k.visible = br > 0.04;
  if (maan) {
    maan.visible = na > 0.12;
    maan.material.opacity = Math.min(1, (na - 0.12) / 0.5);
  }
  if (sterren) {
    sterren.visible = na > 0.18;
    sterren.material.opacity = 0.72 * Math.min(1, (na - 0.18) / 0.5);
  }
  if (vogels) vogels.group.visible = br < 0.35;

  const wilWolkNacht = na > 0.45;
  if (wilWolkNacht !== laatsteWolkNacht) {
    laatsteWolkNacht = wilWolkNacht;
    const wStijl = wilWolkNacht ? STIJLEN.bunker : STIJLEN.klareDag;
    wolken.forEach((w, i) => {
      w.material.map = wolkBeeld(wStijl, i % 3, wilWolkNacht);
      w.visible = true;
    });
  }
  // Strip heeft een effen lucht zonder wolken.
  if (stripSfeer) for (const w of wolken) w.visible = false;

  // 4. Camera-standpunt (met schone buitenboog tussen 16:00 en 20:30) + subtiele muis-parallax
  // Binnen een shot één langzame, rechte camerabeweging (kraan, rijder of inrijden), gelijkmatig met het scrollen.
  tmpOog.lerpVectors(shot.oog[0], shot.oog[1], sf);
  tmpDoel.lerpVectors(shot.doel[0], shot.doel[1], sf);
  let ochtend = null;
  if (OCHTEND) ochtend = ochtendCamera(u, tmpOog, tmpDoel);
  if (slot > 0) {
    ochtendOp.set(0, 1, 0); ochtend.rol = 0;
    if (slot < VOL_DIP) {
      const s = slot / VOL_DIP, zacht = s * s * (3 - 2 * s);
      VOL_VLUCHT.getPointAt(zacht, tmpOog);
      tmpDoel.copy(VOL_STRAAT).lerp(VOL_RAAM, smooth01(s * 1.7));
      ochtend.hoek = 36 + 6 * zacht;
    } else ochtend.hoek = kantoorCamera((slot - VOL_DIP) / (1 - VOL_DIP), tmpOog, tmpDoel);
  }

  tmpVooruit.subVectors(tmpDoel, tmpOog).normalize();
  tmpRechts.crossVectors(tmpVooruit, tmpUp).normalize();
  camera.position.copy(tmpOog)
    .addScaledVector(tmpRechts, parX * 0.28)
    .addScaledVector(tmpUp, -parY * 0.10);
  stuur.target.copy(tmpDoel)
    .addScaledVector(tmpRechts, parX * 0.14)
    .addScaledVector(tmpUp, -parY * 0.06);
  if (!OCHTEND) houdCameraVrij(camera.position, stuur.target);      // vangnet: ook met de muis opzij niet in een gevel
  camera.fov = hoekVoorScherm(ochtend ? ochtend.hoek : shot.hoek[0] + (shot.hoek[1] - shot.hoek[0]) * sf);
  // In het scrollverhaal richt de code de camera zelf (niet de besturing van het vrije rondkijken: die tilt een
  // camera die van laag omhoog kijkt stil op, en kent geen bovenaanzicht of scheve horizon).
  camera.up.copy(ochtend ? ochtendOp : tmpUp);
  camera.lookAt(stuur.target);
  if (ochtend && ochtend.rol) camera.rotateZ(ochtend.rol);
  // Onder de auto ligt de lens op 9 cm: het voorvlak moet dan dichterbij dan de gewone 12 cm.
  camera.near = OCHTEND && camera.position.y < 0.6 ? 0.03 : 0.12;
  // De las: het beeld zakt heel kort weg in de inkt en komt terug op het volgende shot.
  if (knipEl) {
    const las = Math.abs(u * SHOTS.length - Math.round(u * SHOTS.length)) / SHOTS.length;
    const bijLas = Math.round(u * SHOTS.length) > 0 && Math.round(u * SHOTS.length) < SHOTS.length;
    const dek = bijLas ? Math.max(0, 1 - las / 0.010) : 0;
    if (OCHTEND) { const dip = slot > 0 ? Math.max(0, 1 - Math.abs(slot - VOL_DIP) / 0.075) : 0; if (knipEl._dek !== dip) { knipEl._dek = dip; knipEl.style.opacity = smooth01(dip * 1.5).toFixed(3); } }
    else if (knipEl._dek !== dek) { knipEl._dek = dek; knipEl.style.opacity = dek.toFixed(3); }
  }
  // De titels staan in het dorp: alleen die van dit shot, en hij komt op na de las.
  for (let i = 0; i < titels.length; i++) {
    const t = titels[i];
    t.visible = i === si && modus === 'scroll' && !OCHTEND;
    if (!t.visible) continue;
    const op = smooth01((sf - 0.03) / 0.2);
    t.material.opacity = op;
    if (t.userData.soort === 'neon') t.material.color.setRGB(1, 1, 1);
    else if (t.userData.soort === 'straat') t.material.color.copy(titelNacht);
    else t.material.color.lerpColors(titelDag, titelNacht, smooth01((LICHT.uNacht.value - 0.25) / 0.4));
  }
  camera.updateProjectionMatrix();

  // 5. De Porsche 911 als rustige bijrol in het dorp
  if (porsche) {
    porsche.group.visible = true;
    const pT = shot.porsche[0] + (shot.porsche[1] - shot.porsche[0]) * sf;
    const kop = shot.kop * LICHT.uBrandt.value;
    if (OCHTEND) {
      const deel = autoDeel(u), rem = smooth01((u - 0.50) / 0.05) * (1 - smooth01((u - 0.60) / 0.03));
      OCHTEND_ROUTE.getPointAt(Math.max(0.0005, Math.min(0.9985, deel)), tmpOog);
      OCHTEND_ROUTE.getPointAt(Math.max(0.002, Math.min(1, deel + 0.0015)), tmpDoel);
      porsche.zetMotorLicht(0);
      porsche.zetVrij(tmpOog, tmpDoel, deel * OCHTEND_METERS, rem);
      if (blaadjes) blaadjes.zet(u);
      for (const stap of stapFiguren) stap(u);
    } else {
      porsche.zetIntroStand(pT);
      porsche.uitlaatGroep.visible = false;
      porsche.zetMotorLicht(kop);
    }
  }
  if (intercom) intercom.zetStaat(br, 0, 0, gangLichtAan, -1);

  // 6. Zonrichting + getempered bijwerken van de slagschaduwkaart voor soepel scrollen
  LICHT.uZon.value.lerpVectors(stA.zon, stB.zon, e).normalize();
  const nu = performance.now();
  const zonVerschil = LICHT.uZon.value.distanceTo(laatsteSlagZon);
  const doelVerschil = stuur.target.distanceTo(laatsteSlagDoel);
  if (SLAG && (forceSlag || (nu - laatsteSlagTijd > 110 && (zonVerschil > 0.032 || doelVerschil > 10)))) {
    slagKaart();
    laatsteSlagZon.copy(LICHT.uZon.value);
    laatsteSlagDoel.copy(stuur.target);
    laatsteSlagTijd = nu;
  }

  // De openingstitel verdwijnt met het eerste scrollen.
  if (titelEl) { const zicht = OCHTEND && modus === 'scroll' ? 1 - smooth01((u - 0.012) / 0.05) : 0; if (titelEl._z !== zicht) { titelEl._z = zicht; titelEl.style.opacity = zicht.toFixed(3); document.body.style.setProperty('--titel', zicht.toFixed(3)); } }

  // 7a. De zinnen: elke zin staat het sterkst als zijn deel midden in het venster staat en vervaagt daarbuiten.
  const vh = window.innerHeight;
  for (const sec of secties) {
    const zin = sec.firstElementChild;
    if (!zin) continue;
    // Het bijschrift van een deel staat er zolang dat deel het midden van het venster bedekt.
    const r = sec.getBoundingClientRect();
    const zicht = Math.max(0, Math.min(1, Math.min(vh * 0.5 - r.top, r.bottom - vh * 0.5) / (vh * 0.14)));
    if (zin._zicht !== zicht) { zin._zicht = zicht; zin.style.opacity = zicht.toFixed(3); zin.style.visibility = zicht > 0.01 ? 'visible' : 'hidden'; }
  }

  // 7. Actieve tijd in de bovenbalk bijwerken
  const actieveStap = u < 0.17 ? 0 : u < 0.50 ? 1 : u < 0.83 ? 2 : 3;
  if (actieveStap !== laatsteActieveStap) {
    laatsteActieveStap = actieveStap;
    klokKnoppen.forEach((btn, i) => {
      if (i === actieveStap) btn.setAttribute('aria-current', 'step');
      else btn.removeAttribute('aria-current');
    });
  }
}

function zetModus(nieuweModus) {
  if (nieuweModus === modus) return;
  modus = nieuweModus;
  document.body.dataset.modus = modus;
  const isVrij = modus === 'vrij';
  stuur.enabled = isVrij;
  doek.style.touchAction = isVrij ? 'none' : 'pan-y';
  if (isVrij) { camera.up.set(0, 1, 0); camera.near = 0.12; }      // het scrollverhaal kan de camera gekanteld achterlaten
  if (vrijTijdNav) vrijTijdNav.hidden = !isVrij;
  if (cartoucheEl) cartoucheEl.hidden = !isVrij || isAfdruk;
  if (vrijKnop) {
    vrijKnop.setAttribute('aria-pressed', String(isVrij));
    vrijKnop.textContent = isVrij ? 'Terug naar dag' : 'Vrij 3D';
  }
  if (isVrij) {
    // Houd het huidige lichtbeeld vast en sync de Dag/Nacht-knoppen in Vrij 3D
    const startTijd = scrollU < 0.5 ? 'dag' : 'nacht';
    gangLichtAan = startTijd === 'nacht' ? 1.0 : 0.0;
    zetTijd(startTijd, true);
    if (porsche) {
      porsche.group.visible = true;
      porsche.uitlaatGroep.visible = false;
      porsche.zetMotorLicht(0);
    }
    werkCartoucheBij('Blaricum · Vrij 3D', 'Sleep om te draaien, scrol om in te zoomen');
  } else {
    reis = null;
    kleurReis = null;
    laatsteWolkNacht = null;
    doelScrollU = berekenScrollU();
    scrollU = doelScrollU;
    pasDagScrollToe(scrollU, true);
  }
}

function scrolNaarStap(stapIdx) {
  if (modus !== 'scroll') zetModus('scroll');
  const doelSec = secties[stapIdx];
  if (!doelSec) return;
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const doelY = stapIdx === 0 ? 0 : Math.min(maxScroll, doelSec.offsetTop);
  window.scrollTo({ top: doelY, behavior: 'smooth' });
}

// Van het ene standpunt naar het andere (voor ?stand=... of programmatisch gebruik in Vrij 3D).
let reis = null;
function naar(naam, meteen) {
  const s = STANDEN[naam];
  if (!s) return;
  stopRondleiding();
  standNaam = naam;
  werkCartoucheBij();
  const doel = { oog: new THREE.Vector3(...s.oog), doel: new THREE.Vector3(...s.doel), hoek: hoekVoorScherm(s.hoek) };
  if (meteen || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    camera.position.copy(doel.oog); stuur.target.copy(doel.doel); camera.fov = doel.hoek; camera.updateProjectionMatrix();
    reis = null;
    return;
  }
  reis = { t0: performance.now(), duur: 1300, van: { oog: camera.position.clone(), doel: stuur.target.clone(), hoek: camera.fov }, naar: doel };
}

function driehoeken(pos, extra = {}) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  for (const [naam, [rij, n, norm]] of Object.entries(extra)) g.setAttribute(naam, new THREE.BufferAttribute(rij, n, norm));
  return g;
}

async function begin() {
  STANDEN.plein = { oog: [-34.8, 3.85, 3.6], doel: [-24.2, 1.55, -7.8], hoek: 38 };
  STANDEN.erf = { oog: [21.8, 2.65, 3.1], doel: [11.2, 2.1, -0.8], hoek: 39 };

  const model = await (await fetch(MODELMAP + 'model.json')).json();
  vakNamen = model.slots;
  const id = Object.fromEntries(vakNamen.map((naam, i) => [naam, i]));
  const [vPos, vVak, rPosRaw, rNorRaw, rVakRaw, lPosRaw, lNRaw, lEigRaw] = await Promise.all([
    laad('vlak-pos.bin', Float32Array), laad('vlak-slot.bin', Uint8Array), laad('romp-pos.bin', Float32Array),
    laad('romp-normaal.bin', Int8Array), laad('romp-slot.bin', Uint8Array), laad('lijn-pos.bin', Float32Array),
    laad('lijn-n.bin', Int8Array), laad('lijn-eig.bin', Float32Array),
  ]);
  // De titels in het dorp, zodra de letter er is (anders tekent het doek ze in de reserveletter).
  try { await document.fonts.load('400 220px "Fraunces"'); } catch (fout) { /* dan de reserveletter */ }
  for (const shot of SHOTS) { const t = bouwTitel(shot); titels.push(t); scene.add(t); }
  zet(titelDag, '#0c2029'); zet(titelNacht, '#eef0c8');

  // ---- Figuren. Het model heeft geen mensen meer (de poppen zijn eruit); een figuur is een tekening in de stijl
  // van de plaat, als vlakke uitsnede rechtop in het dorp. Dat klopt zolang de camera er min of meer recht voor
  // staat: van opzij is het een vel papier. Onder de voeten ligt een kleine inktvlek als schaduw.
  for (const f of FIGUREN) {
    let tex = await new THREE.TextureLoader().loadAsync(f.beeld);
    if (f.advertentie) {
      // Het woordmerk in het lege vak van de krant: op een doek over de tekening, in de inkt van de plaat.
      const c = document.createElement('canvas'); c.width = tex.image.width; c.height = tex.image.height;
      const g = c.getContext('2d');
      if (f.spiegel) { g.save(); g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(tex.image, 0, 0); g.restore(); } else g.drawImage(tex.image, 0, 0);
      try {
        const merk = await new Promise((klaar, mis) => { const im = new Image(); im.onload = () => klaar(im); im.onerror = mis; im.src = 'woordmerk.svg'; });
        const m = document.createElement('canvas'); m.width = 400; m.height = Math.round(400 * (merk.naturalHeight || 60) / (merk.naturalWidth || 400));
        const mg = m.getContext('2d'); mg.drawImage(merk, 0, 0, m.width, m.height);
        mg.globalCompositeOperation = 'source-in'; mg.fillStyle = '#0a1d26'; mg.fillRect(0, 0, m.width, m.height);
        const a = f.advertentie, breed = a.b * 0.78, hoog = breed * m.height / m.width;
        g.save(); g.translate(a.x + a.b / 2, a.y + a.h / 2); g.rotate(a.hoek);
        g.drawImage(m, -breed / 2, -hoog / 2 - 10, breed, hoog);
        g.fillStyle = '#0a1d26'; g.fillRect(-breed / 2, hoog / 2 + 4, breed, 2); g.fillRect(-breed * 0.3, hoog / 2 + 14, breed * 0.6, 2);
        g.restore();
      } catch (fout) { /* zonder woordmerk blijft het vak leeg */ }
      tex = new THREE.CanvasTexture(c);
    }
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const L = f.loop;
    if (L) tex.repeat.set(1 / L.kolommen, 1 / L.rijen);
    const breed = f.hoog * (tex.image.width / (L ? L.kolommen : 1)) / (tex.image.height / (L ? L.rijen : 1));
    const fig = new THREE.Mesh(new THREE.PlaneGeometry(breed, f.hoog, 24, 48),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.45, side: THREE.DoubleSide, fog: false, toneMapped: false }));
    fig.position.set(f.plek[0], f.plek[1] + f.hoog / 2, f.plek[2]);
    fig.rotation.y = f.draai * Math.PI / 180;
    // `meedraaien`: een vlakke tekening die je schuin ziet wordt een streep (de krantenlezer, toen de camera
    // langs de heg kwam). Hij draait daarom tot bijna tachtig graden met de camera mee, om zijn eigen as.
    if (f.meedraaien) fig.onBeforeRender = (r_, s_, cam) => {
      const basis = f.draai * Math.PI / 180;
      let d = Math.atan2(cam.position.x - fig.position.x, cam.position.z - fig.position.z) - basis;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const naar = basis + Math.max(-1.35, Math.min(1.35, d));
      if (fig.rotation.y !== naar) { fig.rotation.y = naar; fig.updateMatrixWorld(); }
    };
    scene.add(fig);
    if (f.wind) {
      // Ze staat stil in haar stap, maar de wind niet: een paar plekken van de tekening wapperen een paar
      // centimeter, en het hele figuur wiegt een fractie. Loopt op de klok, niet op het scrollen.
      const pos = fig.geometry.attributes.position, rust = pos.array.slice(), uv = fig.geometry.attributes.uv.array;
      windFiguren.push((sec) => {
        for (let i = 0; i < pos.count; i++) {
          let dx = 0, dy = 0;
          for (const [cu, cv, ru, rv, uit, tempo] of f.wind) {
            const a = (uv[i * 2] - cu) / ru, b = (uv[i * 2 + 1] - cv) / rv, w = Math.exp(-a * a - b * b);
            if (w < 0.01) continue;
            const golf = Math.sin(sec * tempo + uv[i * 2] * 9 + uv[i * 2 + 1] * 5) + 0.45 * Math.sin(sec * tempo * 2.3 + uv[i * 2 + 1] * 11);
            dx += w * uit * golf; dy += w * uit * 0.35 * Math.cos(sec * tempo * 0.8 + uv[i * 2] * 7);
          }
          pos.array[i * 3] = rust[i * 3] + dx; pos.array[i * 3 + 1] = rust[i * 3 + 1] + dy;
        }
        pos.needsUpdate = true;
        fig.rotation.z = 0.005 * Math.sin(sec * 0.8);
      });
    }
    const vlek = new THREE.Mesh(new THREE.CircleGeometry(0.5, 24),
      new THREE.MeshBasicMaterial({ color: 0x0a1d26, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    vlek.rotation.x = -Math.PI / 2; vlek.scale.set(breed * 0.95, 0.42, 1);
    vlek.position.set(f.plek[0] + 0.12, f.plek[1] + 0.02, f.plek[2] + 0.1);
    if (f.vlek !== false) scene.add(vlek);
    if (L) {
      const zetStand = (k) => tex.offset.set((k % L.kolommen) / L.kolommen, 1 - (Math.floor(k / L.kolommen) + 1) / L.rijen);
      zetStand(0);
      if (L.klok) { windFiguren.push((sec) => { const t = sec % (L.duur + L.rust); zetStand(t < L.duur ? Math.min(L.n - 1, Math.floor(t / L.duur * L.n)) : 0); }); continue; }
      const hoek = f.draai * Math.PI / 180, rx = Math.cos(hoek), rz = -Math.sin(hoek), weg = L.cycli * L.pas;
      const stap = (u) => {
        const p = Math.max(0, Math.min(1, (u - L.van) / (L.tot - L.van)));
        const k = Math.min(L.n * L.cycli - 1, Math.floor(p * L.cycli * L.n)) % L.n;
        tex.offset.set((k % L.kolommen) / L.kolommen, 1 - (Math.floor(k / L.kolommen) + 1) / L.rijen);
        const m = (p - 0.5) * weg;
        fig.position.x = f.plek[0] + rx * m; fig.position.z = f.plek[2] + rz * m;
        vlek.position.x = fig.position.x + 0.12; vlek.position.z = fig.position.z + 0.1;
      };
      stap(0); stapFiguren.push(stap);
    }
  }

  scene.add(bouwTerras());
  if (VOL) scene.add(bouwKantoor('woordmerk.svg'));
  if (OCHTEND) { blaadjes = bouwBlaadjes(); scene.add(blaadjes.groep); }

  // De hoogtekaart voor de botsbeveiliging van de camera. Ontbreekt hij, dan werkt alles, alleen zonder vangnet.
  try { HK.data = await laad('hoogte.bin', Uint8Array); } catch (fout) { console.warn('Geen hoogtekaart: de camera wordt niet tegengehouden.'); }

  // Splits de Porsche 930 Turbo (koets + 4 rechtgezette wielen van uitsluitend autowiel/metaal) los van het dorp.
  const gesplitst = splitsPorsche(rPosRaw, rNorRaw, rVakRaw, lPosRaw, lNRaw, lEigRaw, id.wit, id.lamp, id.autowiel, id.metaal, id.zwart);
  // Verwijder zowel de 7 statische low-poly voetgangers als storende horizontale Blender-bloknaden op de achtergevel.
  const { lPos, lN, lEig } = schoonAchtergevelLijnen(gesplitst.statisch.lPos, gesplitst.statisch.lN, gesplitst.statisch.lEig);

  // Haal straatlantaarn-glazen los, filter statische voetgangers én verwijder oude losse boekhandel-letters!
  const zonderMeubels = zonderTerrasmeubels(vPos, vVak, id);
  const takken = zonderTakken(zonderMeubels.vPos, zonderMeubels.vVak, lPos, gesplitst.statisch.rPos, gesplitst.statisch.rVak, id);
  if (vraag.has('meld')) console.log('proefvrouw takken weg', takken.aantal, 'lijnen', takken.lijnen);
  const tilDak = pasTerrassenAan(zonderMeubels.vPos, zonderMeubels.vVak, id);
  Object.assign(gesplitst.statisch, pasTerrasLijnenEnRompAan(tilDak, lPos, gesplitst.statisch.rPos, gesplitst.statisch.rNor, gesplitst.statisch.rVak, id));
  const lantaarnSplit = splitsLantaarnGlas(
    zonderMeubels.vPos, zonderMeubels.vVak,
    gesplitst.statisch.rPos, gesplitst.statisch.rNor, gesplitst.statisch.rVak,
    id.lamp, id.figuur, id.g_wit, id.g_geel, id.zwart, model.lampen || [],
  );
  const { rPos, rNor, rVak } = lantaarnSplit;

  lucht = luchtShader();
  const koepel = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), lucht);
  koepel.frustumCulled = false;
  koepel.renderOrder = -10;
  scene.add(koepel);

  const mat = vlakShader(vakNamen.length, id);
  palet = mat.uniforms.palet.value;
  const vlakMesh = new THREE.Mesh(driehoeken(lantaarnSplit.vPos, { vak: [lantaarnSplit.vVak, 2] }), mat);
  vlakMesh.frustumCulled = false;
  scene.add(vlakMesh);

  const romp = driehoeken(rPos, { normal: [rNor, 3, true], vak: [rVak, 2] });
  rand = rompRand(id.lamp);
  const rompMat = rompShader(vakNamen.length, palet, id);
  const randMesh = new THREE.Mesh(romp, rand);
  const rompMesh = new THREE.Mesh(romp, rompMat);
  randMesh.frustumCulled = rompMesh.frustumCulled = false;
  scene.add(randMesh, rompMesh);

  // Transparant lantaarnglas + gloeiend pitje binnenin (dubbelzijdig, zonder zwarte BackSide-omtrek!).
  lampPitMat = new THREE.MeshBasicMaterial({ color: 0xfff5b0, side: THREE.DoubleSide });
  if (lantaarnSplit.pitPos.length) {
    const pitMesh = new THREE.Mesh(driehoeken(lantaarnSplit.pitPos), lampPitMat);
    pitMesh.frustumCulled = false;
    pitMesh.renderOrder = 9;
    scene.add(pitMesh);
  }
  lampGlasMat = new THREE.MeshBasicMaterial({
    color: 0xffe98a, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide,
  });
  if (lantaarnSplit.glasPos.length) {
    const glasMesh = new THREE.Mesh(driehoeken(lantaarnSplit.glasPos), lampGlasMat);
    glasMesh.frustumCulled = false;
    glasMesh.renderOrder = 11;
    scene.add(glasMesh);
  }

  slagMat = new THREE.MeshBasicMaterial({ color: 0x000000 });

  // Eén rechthoek, zo vaak getekend als er lijnstukken zijn.
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  const einden = new THREE.InstancedInterleavedBuffer(lPos, 6, 1);
  g.setAttribute('aStart', new THREE.InterleavedBufferAttribute(einden, 3, 0));
  g.setAttribute('aEnd', new THREE.InterleavedBufferAttribute(einden, 3, 3));
  const normalen = new THREE.InstancedInterleavedBuffer(lN, 8, 1);
  g.setAttribute('klNA', new THREE.InterleavedBufferAttribute(normalen, 3, 0, true));
  g.setAttribute('klNB', new THREE.InterleavedBufferAttribute(normalen, 3, 4, true));
  const eigen = new THREE.InstancedInterleavedBuffer(lEig, 3, 1);
  g.setAttribute('klDik', new THREE.InterleavedBufferAttribute(eigen, 1, 0));
  g.setAttribute('klVer', new THREE.InterleavedBufferAttribute(eigen, 1, 1));
  g.setAttribute('klStap', new THREE.InterleavedBufferAttribute(eigen, 1, 2));
  g.instanceCount = lPos.length / 6;
  const lMat = lijnShader(0.58);
  lijn = new THREE.Mesh(g, lMat);
  lijn.frustumCulled = false;
  lijn.renderOrder = 10;
  scene.add(lijn);

  // Repareer Bistrot Chapeau: voeg ontbrekende noord- en westgevel, kruisdak en schoorsteen toe!
  const chapeau = bouwChapeauHerstel(mat, lMat, id);
  scene.add(chapeau.vlakMesh, chapeau.lijnMesh);
  slagMeshes = [vlakMesh, rompMesh, chapeau.vlakMesh];

  const gloed = gloedBeeld();

  // Authentieke Blaricumsche Boekhandel bovenlichtborden + handgetekende erfaankleding bij het Monastic-kantoor!
  boekhandelBorden = bouwBoekhandelBorden();
  scene.add(boekhandelBorden.groep);
  erfDetails = bouwErfDetails();
  scene.add(erfDetails.groep);

  // De strakke Ligne Claire Porsche 930 Turbo als subtiele Blaricum-bijrol (zonder rookwolkjes)
  pLijnMat = lijnShader(0.24);
  pRandMat = rompRand(id.lamp, id.autoraam);
  // De auto heeft zijn eigen exemplaar van het rompmateriaal: daarin gelden de plekken van de achterlichten.
  const pRompMat = rompShader(vakNamen.length, palet, id);
  pRompMat.uniforms.uAuto.value = 1;
  porsche = bouwPorscheLeven(gesplitst.porsche, pRompMat, pRandMat, pLijnMat, gloed);
  scene.add(porsche.group, porsche.uitlaatGroep);

  // De echte Monastic-intercom + wandlantaarn — bewust GEEN 3D-poppetjes of schimmen in het dorp!
  intercom = bouwIntercom(gloed, lMat.uniforms.uRes, lMat.uniforms.uLijn);
  scene.add(intercom.group);

  // Wolken rondom het dorp + fijne nachtsterren
  const plekken = [[-520, 190, -640, 300], [260, 250, -820, 380], [760, 170, -300, 260], [-820, 230, 180, 340], [520, 210, 640, 300], [-240, 260, 860, 360],
    [-60, 360, -900, 460], [560, 130, -720, 300], [980, 330, -640, 420], [-900, 150, -420, 320], [100, 150, 900, 300]];
  for (const [x, y, z, b] of plekken) {
    const w = new THREE.Sprite(new THREE.SpriteMaterial({ map: wolkBeeld(STIJLEN.klareDag, 0, false), depthWrite: false, fog: false }));
    w.position.set(x, y, z);
    w.scale.set(b, b * 420 / 1024, 1);
    wolken.push(w);
    wolkBasis.push([x, y, z]);
    scene.add(w);
  }
  sterren = bouwSterren();
  sterren.visible = false;
  scene.add(sterren);

  // Echte straatlantaarns + Monastic wandlantaarn boven de intercom + subtiele avond-etalagegloed
  const etalageGloed = [
    [-1.76, 0.8, 16.12, 2.0], [3.16, 0.8, 12.90, 2.0], [-7.39, 0.8, 15.44, 2.0],
  ];
  const wandLantaarn = [
    [8.25, 2.08, -1.62, 1.75],
  ];
  const kringen = [...(model.lampen || []).map((q) => [...q, 4.25]), ...wandLantaarn, ...etalageGloed].slice(0, 40);
  kringen.forEach((q, i) => LICHT.uLamp.value[i].set(q[0], q[1], q[2], q[3]));
  LICHT.uLampN.value = kringen.length;

  // Volumetrische zachte lichtkegels & warme lichtkransen rond elke straatlantaarn
  lampKegelMat = maakLichtKegelMat(0xf7ea92, 0.20);
  const straalGeo = new THREE.CylinderGeometry(0.18, 2.25, 3.6, 16, 1, true);
  straalGeo.translate(0, -1.8, 0);
  for (const [x, y, z] of model.lampen || []) {
    const ly = y < 3.7 ? y - 0.18 : y;
    const l = new THREE.Sprite(new THREE.SpriteMaterial({ map: gloed, depthWrite: false, fog: false }));
    l.position.set(x, ly, z);
    l.scale.set(3.4, 3.4, 1);
    l.renderOrder = 12;
    lampen.push(l);
    scene.add(l);

    const keg = new THREE.Mesh(straalGeo, lampKegelMat);
    keg.position.set(x, ly - 0.08, z);
    keg.scale.set(1, Math.min(1.15, Math.max(0.75, ly / 3.6)), 1);
    keg.renderOrder = 10;
    keg.visible = false;
    lampKegels.push(keg);
    scene.add(keg);
  }

  // De maansikkel met rustige zilverblauwe hof
  maanSikkel = maanBeeld();
  maan = new THREE.Sprite(new THREE.SpriteMaterial({ map: maanSikkel, depthWrite: false, fog: false }));
  maan.position.set(420, 260, -980);
  maan.scale.set(175, 175, 1);
  maan.visible = false;
  scene.add(maan);

  vogels = bouwVogels();
  vogels.update(0);
  scene.add(vogels.group);

  // Bereken de 4 daglichtstaten één keer vooraf zodat scrollen altijd 60 fps blijft
  const gewoneStaten = [
    kleurDoelStaat(STIJLEN.klareDag, STEMMINGEN.ochtend),
    kleurDoelStaat(STIJLEN.klareDag, STEMMINGEN.namiddag),
    kleurDoelStaat(STIJLEN.bunker, STEMMINGEN.schemer),
    kleurDoelStaat(STIJLEN.bunker, STEMMINGEN.nacht),
  ];
  // Dezelfde vier tijdstippen in de sfeer Strip: het palet in drie inkten, van een bleke ochtend naar de nacht.
  const stripStaten = [
    kleurDoelStaat(STIJLEN.klareDag, stripStemming('ochtend')),
    kleurDoelStaat(STIJLEN.klareDag, stripStemming('namiddag')),
    kleurDoelStaat(STIJLEN.bunker, stripStemming('schemer')),
    kleurDoelStaat(STIJLEN.bunker, stripStemming('nacht')),
  ];
  dagStaten = gewoneStaten;

  // Initiele stijl & startmodus
  slagMat.color.set(STIJLEN.klareDag.inkt);
  lijnMaat = STIJLEN.klareDag.lijn || 1;
  maat();
  new ResizeObserver(maat).observe(doek);

  const zetSfeer = (s) => {
    if (kaderEl) kaderEl.dataset.sfeer = s;
    for (const b of document.querySelectorAll('[data-sfeer]')) b.setAttribute('aria-pressed', String(b.dataset.sfeer === s));
    // Strip is meer dan een laag over het beeld: elk tijdstip krijgt zijn palet in drie inkten, een volle maan
    // in plaats van de sikkel, en geen wolken.
    if ((s === 'strip') === stripSfeer) return;
    stripSfeer = s === 'strip';
    dagStaten = stripSfeer ? stripStaten : gewoneStaten;
    if (maan) { maan.material.map = stripSfeer ? volleMaanBeeld() : maanSikkel; maan.scale.setScalar(stripSfeer ? 555 : 175); }
    laatsteWolkNacht = null;
    if (modus === 'vrij') zetTijd(lichtNaam === 'dag' ? 'dag' : 'nacht', true);
    else pasDagScrollToe(scrollU, true);
  };
  for (const k of document.querySelectorAll('[data-sfeer]')) k.addEventListener('click', () => zetSfeer(k.dataset.sfeer));
  // De sfeer uit de adresbalk, of anders die de pagina zelf vraagt (data-sfeer op <html>).
  if (vraag.has('sfeer') || document.documentElement.dataset.sfeer) zetSfeer(vraag.get('sfeer') || document.documentElement.dataset.sfeer);

  // Klokknoppen & scroll-hint
  klokKnoppen.forEach((btn) => btn.addEventListener('click', () => scrolNaarStap(Number(btn.dataset.stap))));
  for (const h of document.querySelectorAll('[data-naar-stap]')) {
    h.addEventListener('click', () => scrolNaarStap(Number(h.dataset.naarStap)));
  }

  // Vrij 3D schakelaars & Dag/Nacht in Vrij 3D
  if (vrijKnop) vrijKnop.addEventListener('click', () => zetModus(modus === 'vrij' ? 'scroll' : 'vrij'));
  if (slotVrijKnop) slotVrijKnop.addEventListener('click', () => zetModus('vrij'));
  for (const k of document.querySelectorAll('[data-tijd]')) {
    k.addEventListener('click', () => {
      gangLichtAan = k.dataset.tijd === 'nacht' ? 1.0 : 0.0;
      zetTijd(k.dataset.tijd);
    });
  }
  stuur.addEventListener('start', () => { reis = null; stopRondleiding(); });

  // Scroll + subtiele muis-parallax (direct op seconde 0 voelbaar echt 3D!)
  window.addEventListener('scroll', () => {
    if (modus === 'scroll') doelScrollU = berekenScrollU();
  }, { passive: true });
  window.addEventListener('pointermove', (ev) => {
    if (modus !== 'scroll' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    muisX = (ev.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    muisY = (ev.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
  }, { passive: true });
  window.addEventListener('keydown', (ev) => {
    if (ev.target && /INPUT|TEXTAREA/.test(ev.target.tagName)) return;
    if (ev.key === 'Escape' && modus === 'vrij') { zetModus('scroll'); return; }
  });

  // Start direct op 09:00 (of in Vrij 3D als ?stand= is meegegeven)
  if (vraag.has('stand')) {
    zetModus('vrij');
    naar(vraag.get('stand'), true);
    zetTijd(vraag.get('tijd') || 'dag', true);
  } else {
    stuur.enabled = false;
    doelScrollU = berekenScrollU();
    scrollU = doelScrollU;
    pasDagScrollToe(scrollU, true);
  }

  melding.hidden = true;
  // Het beeld komt op uit de inkt; in het ochtendverhaal staat er kort een titel in (stijl.css).
  if (isAfdruk) document.body.classList.add('afdruk');
  requestAnimationFrame(() => document.body.classList.add('klaar'));
  // Na het opkomen volgt het donker achter de titel het scrollen direct, zonder de trage overgang van het begin.
  setTimeout(() => document.body.classList.add('gestart'), isAfdruk ? 0 : 2400);
  // De klok in de titel loopt: twee seconden na het opkomen verspringt 8:45 naar 8:46, en wie blijft kijken
  // ziet hem daarna elke minuut verder lopen.
  const minuutEl = document.getElementById('minuut'), uurEl = document.getElementById('uurcijfer');
  if (minuutEl && !isAfdruk) {
    let minuten = 8 * 60 + 45;
    const tik = () => { minuten++; minuutEl.textContent = String(minuten % 60).padStart(2, '0'); if (uurEl) uurEl.textContent = String(Math.floor(minuten / 60) % 24); };
    setTimeout(() => { tik(); setInterval(tik, 60000); }, 2000 + 2400);
  }
  // De titel staat in Theodosia Condensed (Adobe Fonts, via de insluitcode in index.html). Die letter is een
  // haarlijn en moet ruim twee keer zo groot als Fraunces; de grote maat geldt daarom pas als hij geladen is.
  if (document.fonts) document.fonts.load('80px "theodosia-condensed"').then((l) => { if (l.length) document.documentElement.classList.add('theodosia'); }).catch(() => {});
  const renderNu = () => {
    if (SLAG) slagKaart();
    if (modus === 'vrij') stuur.update();
    const uPxVal = camera.projectionMatrix.elements[5] * lijn.material.uniforms.uRes.value.y * 0.5;
    lijn.material.uniforms.uPx.value = uPxVal;
    if (pLijnMat) pLijnMat.uniforms.uPx.value = uPxVal;
    renderer.render(scene, camera);
  };
  window.toon = (stand, stijl, licht) => {
    zetModus('vrij');
    naar(stand, true);
    kleur(stijl, licht, true);
    gangLichtAan = licht === 'nacht' ? 1.0 : 0.0;
    LICHT.uGangLicht.value = gangLichtAan * LICHT.uBrandt.value;
    if (porsche) { porsche.group.visible = true; porsche.uitlaatGroep.visible = false; porsche.zetIntroStand(1.0); porsche.zetMotorLicht(0); }
    if (intercom) intercom.zetStaat(LICHT.uBrandt.value, 0, 0, gangLichtAan, -1);
    if (vogels) vogels.update(0);
    renderNu();
  };
  window.toonDagStap = (stapIdx) => {
    const idx = Math.max(0, Math.min(3, Number(stapIdx) || 0));
    if (modus !== 'scroll') zetModus('scroll');
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const doelSec = secties[idx];
    const doelY = idx === 0 ? 0 : Math.min(maxScroll, doelSec ? doelSec.offsetTop : Math.round((idx / 3) * maxScroll));
    window.scrollTo({ top: doelY, behavior: 'instant' });
    parX = 0; parY = 0; muisX = 0; muisY = 0;
    doelScrollU = idx / 3;
    scrollU = doelScrollU;
    pasDagScrollToe(scrollU, false);
    renderNu();
  };

  let beelden = 0, vorige = performance.now(), traagste = 0;
  if (isAfdruk) { renderNu(); return; }
  renderer.setAnimationLoop((nu) => {
    const sec = isAfdruk ? 0 : nu * 0.001;
    LICHT.uTijd.value = sec;
    for (const wind of windFiguren) wind(sec);
    if (!isAfdruk && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (let i = 0; i < wolken.length; i++) {
        wolken[i].position.x = wolkBasis[i][0] + Math.sin(sec * 0.012 + i) * 38;
      }
      if (vogels && vogels.group.visible) vogels.update(sec);
    }

    if (modus === 'scroll') {
      doelScrollU = berekenScrollU();
      scrollU += (doelScrollU - scrollU) * 0.11;
      parX += (muisX - parX) * 0.06;
      parY += (muisY - parY) * 0.06;
      pasDagScrollToe(scrollU, false);
    } else {
      if (kleurReis) {
        const t = Math.min(1, (nu - kleurReis.t0) / kleurReis.duur);
        pasKleurToe(kleurReis.van, kleurReis.naar, t);
        if (t >= 1) kleurReis = null;
      }
      if (reis) {
        const t = Math.min(1, (nu - reis.t0) / reis.duur);
        const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        camera.position.lerpVectors(reis.van.oog, reis.naar.oog, e);
        stuur.target.lerpVectors(reis.van.doel, reis.naar.doel, e);
        camera.fov = reis.van.hoek + (reis.naar.hoek - reis.van.hoek) * e;
        camera.updateProjectionMatrix();
        if (t >= 1) reis = null;
      }
    }

    if (modus === 'vrij') { camera.up.set(0, 1, 0); stuur.update(); }
    if (modus === 'vrij' && houdCameraVrij(camera.position, stuur.target)) camera.lookAt(stuur.target);
    if (SLAG && modus === 'vrij' && !reis && beelden % 20 === 0) {
      const wil = Math.min(280, Math.max(55, camera.position.distanceTo(stuur.target) * 1.25));
      if (Math.abs(wil - slagVeld) > 0.3 * slagVeld || slagMidden.distanceTo(new THREE.Vector3(stuur.target.x, 0, stuur.target.z)) > 0.35 * slagVeld) slagKaart();
    }
    const uPxVal = camera.projectionMatrix.elements[5] * lijn.material.uniforms.uRes.value.y * 0.5;
    lijn.material.uniforms.uPx.value = uPxVal;
    if (pLijnMat) pLijnMat.uniforms.uPx.value = uPxVal;
    renderer.render(scene, camera);
    beelden++;
    if (beelden > 3 && beelden <= 13) traagste = Math.max(traagste, nu - vorige);
    vorige = nu;
    if (beelden === 14) {
      window.klaar = { driehoeken: model.driehoeken, romp: model.romp, lijnen: model.lijnen, patroon: model.patroon,
        tekenrondes: renderer.info.render.calls, traagste_beeld_ms: Math.round(traagste) };
    }
  });
}

begin().catch((fout) => { melding.textContent = 'Het dorp kon niet geladen worden: ' + fout.message; console.error(fout); });
