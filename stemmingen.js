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
  // Rijke Kuifje/Klare Lijn-nacht: diep petrol-middernachtblauw, stevig stripschaduw-contrast en warm goudgeel licht!
  nacht: {
    naam: 'Nacht', zon: [218, 36], licht: [1.0, 1.0, 1.0], schaduw: [0.56, 0.63, 0.76],
    lucht: { laag: '#1a364b', midden: '#132a3d', hoog: '#0c1d2c', band: [0.05, 0.18], wolk: 0.0 },
    nevel: { kleur: '#122738', van: 170, tot: 560, max: 0.30 }, brandt: true, wolken: true, nacht: true,
    lamplicht: '#f4de88', plassen: 0.0, regen: 0.0, klare: 1.0, bunker: 1.0,
  },
  // Dezelfde zuivere Klare Lijn bij daglicht: vlak lichtblauw, géén waas, heldere slagschaduw.
  dag: {
    naam: 'Dag', zon: [215, 42], licht: [1.0, 1.0, 1.0], schaduw: [0.80, 0.83, 0.88],
    lucht: { laag: '#c4e0f0', midden: '#9ec8e2', hoog: '#89bad9', band: [0.05, 0.20], wolk: 0.0 },
    nevel: { kleur: '#c4e0f0', van: 280, tot: 720, max: 0.06 }, brandt: false, wolken: true, nacht: false,
    plassen: 0.0, regen: 0.0, klare: 1.0, bunker: 0.0,
  },
  // Sfeer "Strip" (30 november): de nacht als plaat in drie inkten, naar een voorbeeld van de eigenaar (een
  // steegje onder een volle maan). Alles is blauwgroen; wat de maan raakt is bleek geelgroen, wat in de schaduw
  // staat diep petrol, en het enige andere is het oranje van een raam of lantaarn. De helderheid van een vak
  // komt uit zijn gewone kleur (een witte gevel blijft de lichtste), de tint uit de trap hieronder; app.js
  // (klStripKleur) brengt ook wat het tekenprogramma zelf kleurt naar dezelfde trap. Geen wolken.
  strip: {
    naam: 'Strip', zon: [218, 36], licht: [1.0, 1.0, 1.0], schaduw: [0.56, 0.63, 0.76],
    lucht: { laag: '#2b5660', midden: '#2b5660', hoog: '#2b5660', band: [0.07, 0.24], wolk: 0.0 },
    nevel: { kleur: '#2b5660', van: 110, tot: 480, max: 0.62 }, brandt: true, wolken: false, nacht: true,
    lamplicht: '#f3a83c', plassen: 0.0, regen: 0.0, klare: 1.0, bunker: 1.0, strip: 1.0, inkt: '#0a1d26',
  },
};

// De trap van de sfeer Strip: van diep petrol via blauwgroen naar bleek maanlicht (dezelfde vier kleuren als
// klStripKleur in app.js).
const TRAP = [[0, '#0d2731'], [0.3, '#1d4753'], [0.6, '#4f8480'], [1, '#dfe0aa']];
function trap(t) {
  t = Math.min(1, Math.max(0, t));
  for (let i = 1; i < TRAP.length; i++) {
    if (t <= TRAP[i][0]) {
      const a = hex(TRAP[i - 1][1]), b = hex(TRAP[i][1]), f = (t - TRAP[i - 1][0]) / (TRAP[i][0] - TRAP[i - 1][0]);
      return a.map((v, c) => v + (b[c] - v) * f);
    }
  }
  return hex(TRAP[TRAP.length - 1][1]);
}
// Groen is 's nachts een donker silhouet, in één toon: een kruin met een lichte en een donkere helft is een bol.
const STRIPGROEN = /^(blad_|haag|bos|border|gazon|berm|ondergrond|bloem)/;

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
      if (STRIPGROEN.test(naam)) {
        const gras = /^(gazon|berm|ondergrond)/.test(naam);
        rij.set(trap(gras ? 0.46 : 0.25), i * 6);
        rij.set(trap(gras ? 0.24 : 0.17), i * 6 + 3);
        return;
      }
      const t = Math.pow(Math.min(1, Math.max(0, (0.3 * zon[0] + 0.59 * zon[1] + 0.11 * zon[2] - 0.07) / 0.45)), 0.8);
      // De grond iets minder bleek dan een gevel: anders is het halve beeld één licht vlak.
      const grond = /^(straat|stoep|erf|parkeervak|grind|tuinpad)/.test(naam) ? 0.84 : 1;
      rij.set(trap((0.52 + 0.48 * t) * grond), i * 6);
      rij.set(trap(0.14 + 0.26 * t), i * 6 + 3);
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
