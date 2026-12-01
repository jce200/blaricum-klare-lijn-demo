// Het licht. Een inkleuring (stijlen.js) zegt welke kleur een vlak heeft; een stemming zegt onder welk licht
// het staat. De platen waar de eigenaar op wees hebben elk één tijdstip: alles valt onder één kleur licht, de
// schaduw heeft een eigen kleur (geen grijs), de verte zakt weg in de lucht, en 's avonds brandt er licht.
//
//   zon       [kompasrichting, hoogte] in graden: waar het licht vandaan komt (bepaalt de slagschaduw)
//   licht     waarmee de kleur van een vlak in het licht wordt vermenigvuldigd
//   schaduw   waarmee de kleur van een vlak in de schaduw wordt vermenigvuldigd
//   lucht     drie vlakke banden: laag (aan de horizon), midden, hoog; `band` is waar ze in elkaar overgaan
//             (sinus van de hoogte), `wolk` hoe grillig die grens is
//   nevel     de kleur waarin de verte wegzakt, vanaf en tot welke afstand in meters, en hoeveel
//   brandt    of ramen en lantaarns licht geven

export const STEMMINGEN = {
  // 09:00 · Fris, kraakhelder Klare Lijn-ochtendlicht met strakke slagschaduwen
  ochtend: {
    naam: '09:00', zon: [134, 41], licht: [1.0, 1.0, 1.0], schaduw: [0.78, 0.82, 0.90],
    lucht: { laag: '#cee5f2', midden: '#a4cee6', hoog: '#89bad9', band: [0.05, 0.20], wolk: 0.0 },
    nevel: { kleur: '#cee5f2', van: 280, tot: 740, max: 0.06 }, brandt: false, wolken: true, nacht: false,
    plassen: 0.0, regen: 0.0, klare: 1.0, bunker: 0.0,
  },
  // 16:00 · Lagere, warme namiddagzon met lange grafische slagschaduwen over de klinkers bij Chapeau
  namiddag: {
    naam: '16:00', zon: [242, 23], licht: [1.05, 0.98, 0.88], schaduw: [0.70, 0.74, 0.86],
    lucht: { laag: '#e5dac2', midden: '#9fc3d9', hoog: '#76a4c6', band: [0.04, 0.22], wolk: 0.0 },
    nevel: { kleur: '#dfd5be', van: 250, tot: 680, max: 0.10 }, brandt: false, wolken: true, nacht: false,
    plassen: 0.0, regen: 0.0, klare: 1.0, bunker: 0.0,
  },
  // 20:30 · Blauwe schemer: de lucht kleurt diep avondblauw, straatlantaarns en etalages springen warm aan
  schemer: {
    naam: '20:30', zon: [226, 28], licht: [0.96, 0.94, 0.98], schaduw: [0.62, 0.68, 0.82],
    lucht: { laag: '#3a5064', midden: '#223e55', hoog: '#13283b', band: [0.05, 0.20], wolk: 0.0 },
    nevel: { kleur: '#264056', van: 195, tot: 600, max: 0.22 }, brandt: true, wolken: true, nacht: true,
    lamplicht: '#f6df8c', plassen: 0.0, regen: 0.0, klare: 1.0, bunker: 1.0,
  },
  // 22:00 · Rijke Kuifje/Klare Lijn-nacht: diep petrol-middernachtblauw, donkere tegenlicht-voorgevel & warm hal-licht!
  nacht: {
    naam: '22:00', zon: [218, 36], licht: [1.0, 1.0, 1.0], schaduw: [0.56, 0.63, 0.76],
    lucht: { laag: '#1a364b', midden: '#132a3d', hoog: '#0c1d2c', band: [0.05, 0.18], wolk: 0.0 },
    nevel: { kleur: '#122738', van: 170, tot: 560, max: 0.30 }, brandt: true, wolken: true, nacht: true,
    lamplicht: '#f4de88', plassen: 0.0, regen: 0.0, klare: 1.0, bunker: 1.0,
  },
  // Daglicht voor vrij rondkijken
  dag: {
    naam: 'Dag', zon: [215, 42], licht: [1.0, 1.0, 1.0], schaduw: [0.80, 0.83, 0.88],
    lucht: { laag: '#c4e0f0', midden: '#9ec8e2', hoog: '#89bad9', band: [0.05, 0.20], wolk: 0.0 },
    nevel: { kleur: '#c4e0f0', van: 280, tot: 720, max: 0.06 }, brandt: false, wolken: true, nacht: false,
    plassen: 0.0, regen: 0.0, klare: 1.0, bunker: 0.0,
  },
};

// ---- Sfeer "Strip" (30 november): de dag als plaat in drie inkten, naar een voorbeeld van de eigenaar (een
// steegje onder een volle maan). Alles is blauwgroen: wat in het licht staat bleek geelgroen, wat in de schaduw
// staat petrol, en het enige andere is oranje (een raam, een lantaarn; overdag een oranje pannendak). De
// helderheid van een vak komt uit zijn gewone kleur (een witte gevel blijft de lichtste), de tint uit de trap;
// app.js (klStripKleur) brengt ook wat het tekenprogramma zelf kleurt naar dezelfde trap.
//   licht, schaduw   [van, tot] op de trap: waar het donkerste en het lichtste vak uitkomt
//   groen, gras      [licht, schaduw] op de trap: blad is een donkere vorm, gras iets lichter
const TRAP = [[0, '#0d2731'], [0.3, '#1d4753'], [0.6, '#4f8480'], [1, '#dfe0aa']];
const hexUit = (k) => '#' + k.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
function trap(t) {
  t = Math.min(1, Math.max(0, t));
  for (let i = 1; i < TRAP.length; i++) {
    if (t <= TRAP[i][0]) {
      const p = hex(TRAP[i - 1][1]), q = hex(TRAP[i][1]), f = (t - TRAP[i - 1][0]) / (TRAP[i][0] - TRAP[i - 1][0]);
      return p.map((v, c) => v + (q[c] - v) * f);
    }
  }
  return hex(TRAP[TRAP.length - 1][1]);
}
const STRIP = {
  ochtend: { licht: [0.74, 1.0], schaduw: [0.44, 0.62], groen: [0.50, 0.34], gras: [0.66, 0.48], lucht: 0.86, verte: 0.20, basis: [0.07, 0.75] },
  namiddag: { licht: [0.70, 0.98], schaduw: [0.34, 0.52], groen: [0.44, 0.28], gras: [0.62, 0.40], lucht: 0.95, verte: 0.26, basis: [0.07, 0.75] },
  schemer: { licht: [0.50, 0.86], schaduw: [0.18, 0.40], groen: [0.30, 0.19], gras: [0.48, 0.27], lucht: 0.50, verte: 0.50, basis: [0.07, 0.45] },
  nacht: { licht: [0.44, 0.94], schaduw: [0.14, 0.40], groen: [0.25, 0.17], gras: [0.44, 0.24], lucht: 0.41, verte: 0.62, basis: [0.07, 0.45] },
};
STRIP.dag = STRIP.ochtend;
const STRIPGROEN = /^(blad_|haag|bos|border|gazon|berm|ondergrond|bloem)/;
const STRIPGROND = /^(straat|stoep|erf|parkeervak|grind|tuinpad)/;
// Overdag brandt er geen licht: dan zijn een oranje pannendak en de lak van de Porsche de derde inkt (vanaf de
// standpunten van het scrollverhaal komt geen oranje dak in beeld, de Porsche wel).
// (De lak van de Porsche was hier ook oranje; de eigenaar wil de auto niet in de hoofdrol.)
const STRIPORANJE = /^(dak_oranje|dak_terracotta)/;

// De stemming `naam` in de sfeer Strip: hetzelfde tijdstip (zon, lampen, maan), een effen lucht, donkerblauwgroene inkt.
export function stripStemming(naam) {
  const sm = STEMMINGEN[naam], s = STRIP[naam] || STRIP.nacht;
  const lucht = hexUit(trap(s.lucht));
  return { ...sm, strip: s, inkt: '#0a1d26', wolken: false, lamplicht: sm.lamplicht ? '#f3a83c' : undefined,
    // De lucht is een was (app.js, uVerf): van `laag` aan de horizon naar `hoog` bovenin.
    lucht: { ...sm.lucht, laag: hexUit(trap(s.lucht + 0.10)), midden: lucht, hoog: hexUit(trap(s.lucht - 0.07)) },
    nevel: { kleur: lucht, van: 120, tot: 520, max: s.verte } };
}

// Vakken die licht geven als het brandt, exact naar de warme goudgloed uit de Blaricum-nachtplaat.
const BRANDT = { ruit_aan: '#dfd382', ruit_kantoor: '#c7bd78', lamp: '#fbee70', raamlicht: '#d8cb7a' };
const OVERDAG = { ruit_aan: 'ruit_donker', ruit_kantoor: 'ruit_licht', lamp: 'kalkwit' };
// De schaduwkleuren in stijlen.js zijn gekozen bij dit middaglicht; een stemming schuift ze daarvandaan.
const MIDDAG = [0.88, 0.885, 0.905];

export const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

// De kleuren als rij getallen in de volgorde van de vakken uit model.json: per vak in het licht, in de schaduw.
export function paletRij(stijl, vakken, stemming) {
  const rij = new Float32Array(vakken.length * 6);
  vakken.forEach((naam, i) => {
    if (stemming.brandt && BRANDT[naam]) {
      const k = hex(BRANDT[naam]);
      rij.set(k, i * 6);
      rij.set(k, i * 6 + 3);
      return;
    }
    const k = stijl.vakken[OVERDAG[naam] || naam] ?? stijl.vakken.onbekend;
    const zon = hex(Array.isArray(k) ? k[0] : k);
    if (stemming.strip) {
      const s = stemming.strip;
      if (STRIPGROEN.test(naam)) {
        const paar = /^(gazon|berm|ondergrond)/.test(naam) ? s.gras : s.groen;
        rij.set(trap(paar[0]), i * 6);
        rij.set(trap(paar[1]), i * 6 + 3);
        return;
      }
      // Overdag is het oranje van de plaat een pannendak; 's avonds is het alleen nog licht.
      if (STRIPORANJE.test(naam) && !stemming.brandt) {
        rij.set(hex('#e59a45'), i * 6);
        rij.set(hex('#b9762f'), i * 6 + 3);
        return;
      }
      const t = Math.pow(Math.min(1, Math.max(0, (0.3 * zon[0] + 0.59 * zon[1] + 0.11 * zon[2] - s.basis[0]) / (s.basis[1] - s.basis[0]))), 0.8);
      // De grond iets minder bleek dan een gevel: anders is het halve beeld één licht vlak.
      const grond = STRIPGROND.test(naam) ? 0.84 : 1;
      rij.set(trap((s.licht[0] + (s.licht[1] - s.licht[0]) * t) * grond), i * 6);
      rij.set(trap(s.schaduw[0] + (s.schaduw[1] - s.schaduw[0]) * t), i * 6 + 3);
      return;
    }
    const schaduw = Array.isArray(k) ? hex(k[1]) : zon.map((v, c) => v * MIDDAG[c]);
    rij.set(zon.map((v, c) => Math.min(1, v * stemming.licht[c])), i * 6);
    rij.set(schaduw.map((v, c) => Math.min(1, v * stemming.schaduw[c] / MIDDAG[c])), i * 6 + 3);
  });
  return rij;
}

// Waar de zon staat, als richting in de assen van three.js (y omhoog, z naar het zuiden).
export function zonRichting(stemming) {
  const az = stemming.zon[0] * Math.PI / 180, el = stemming.zon[1] * Math.PI / 180;
  return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
}
