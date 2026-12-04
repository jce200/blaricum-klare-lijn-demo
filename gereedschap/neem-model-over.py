"""Neemt een nieuwe export van het dorp over in de demo.

Het dorp heeft één bron (Blender, op de pc van de eigenaar). De exporter
`splash/g-klare-lijn/model/klare_lijn_model.py` in de repo jce200/monastic schrijft het stripmodel naar
`splash/g-klare-lijn/web/model/`. De demo gebruikt daar een lichtere selectie van, en dit script maakt die:

1. De auto's gaan eruit, behalve die op de parkeerplaats naast Bar Schutte (daar vroeg de eigenaar om). De demo had
   nooit auto's in het dorp, behalve de Porsche van het verhaal; samen zijn ze ruim de helft van het model, en er
   staan er een paar op de route van het verhaal.
2. De figuren (poppen) gaan eruit. De demo haalde de zeven uit de vorige export ook weg; het verhaal heeft eigen
   getekende figuren.
3. De Porsche 930 van het verhaal komt uit het vorige model van de demo (hij zit niet in de nieuwe export) en
   wordt op zijn oude plek teruggezet; `splitsPorsche` in app.js haalt hem daar weer uit.
4. `hoogte.bin` wordt opnieuw gemaakt: de kaart waarmee de camera uit panden en hagen blijft.

Gebruik:  python3 gereedschap/neem-model-over.py <nieuwe export> <vorig model van de demo> <uitvoermap>

Dit is geen plek om het dorp te verbeteren: wat niet klopt aan een pand, een boom of een straat hoort in de bron.
Beter nog is dat de exporter deze selectie zelf maakt (`--autos uit`, figuren uit, de Porsche met `--auto`); dan
kan dit script weg.
"""
import json, os, sys
import numpy as np

NIEUW, OUD, UIT = [a.rstrip('/') + '/' for a in sys.argv[1:4]]
os.makedirs(UIT, exist_ok=True)
info = json.load(open(NIEUW + 'model.json'))
vak = info['slots']
I = vak.index

def laad(d):
    return dict(
        vPos=np.fromfile(d + 'vlak-pos.bin', np.float32).reshape(-1, 3, 3), vVak=np.fromfile(d + 'vlak-slot.bin', np.uint8).reshape(-1, 6),
        rPos=np.fromfile(d + 'romp-pos.bin', np.float32).reshape(-1, 3, 3), rNor=np.fromfile(d + 'romp-normaal.bin', np.int8).reshape(-1, 9),
        rVak=np.fromfile(d + 'romp-slot.bin', np.uint8).reshape(-1, 6),
        lPos=np.fromfile(d + 'lijn-pos.bin', np.float32).reshape(-1, 2, 3), lN=np.fromfile(d + 'lijn-n.bin', np.int8).reshape(-1, 8),
        lEig=np.fromfile(d + 'lijn-eig.bin', np.float32).reshape(-1, 3))

n = laad(NIEUW)
assert json.load(open(OUD + 'model.json'))['slots'] == vak, 'de vakken van het oude en het nieuwe model verschillen'
rm, vm, lm = n['rPos'].mean(1), n['vPos'].mean(1), n['lPos'].mean(1)
rs, vs = n['rVak'][:, 0], n['vVak'][:, 0]
BLIJFT = [I(x) for x in ('blad_a', 'blad_b', 'blad_c', 'stam', 'haag', 'bloem', 'kei', 'lamp', 'bos')]   # nooit deel van een auto of pop
weg_r, weg_v, weg_l = np.zeros(len(rm), bool), np.zeros(len(vm), bool), np.zeros(len(lm), bool)

# ---- 1. Auto's: groepen wielen en ruiten (binnen 2,5 m van elkaar) geven de plek; alles van een auto binnen het vak
# eromheen gaat weg. Alleen op wielen zoeken miste een stuk of zes auto's: die hebben hun banden in een ander vak.
wiel = rm[np.isin(rs, [I('autowiel'), I('autoraam')])][:, [0, 2]]
cellen = set(map(tuple, np.unique(np.round(wiel / 0.5).astype(int), axis=0)))
gezien, groepen = set(), []
for c in cellen:
    if c in gezien: continue
    stapel, groep = [c], []
    gezien.add(c)
    while stapel:
        a = stapel.pop(); groep.append(a)
        for dx in range(-5, 6):
            for dz in range(-5, 6):
                b = (a[0] + dx, a[1] + dz)
                if b in cellen and b not in gezien: gezien.add(b); stapel.append(b)
    groepen.append(np.array(groep) * 0.5)
PARKEERPLAATS_SCHUTTE = lambda x, z: x < -45 and z > 38          # de drie auto's waar de eigenaar om vroeg
autos_weg = autos_blijven = 0
for g in groepen:
    mid = g.mean(0)
    if PARKEERPLAATS_SCHUTTE(*mid): autos_blijven += 1; continue
    autos_weg += 1
    as_ = np.linalg.svd(g - mid)[2][0] if len(g) > 2 else np.array([1.0, 0.0])
    dw = np.array([-as_[1], as_[0]])
    l, w = (g - mid) @ as_, (g - mid) @ dw
    def binnen(p, marge_l=1.0, marge_w=0.5):
        a, b = (p - mid) @ as_, (p - mid) @ dw
        return (a > l.min() - marge_l) & (a < l.max() + marge_l) & (b > w.min() - marge_w) & (b < w.max() + marge_w)
    weg_r |= binnen(rm[:, [0, 2]]) & (rm[:, 1] < 2.4) & ~np.isin(rs, BLIJFT)
    weg_v |= binnen(vm[:, [0, 2]]) & (vm[:, 1] < 1.3) & np.isin(vs, [I('geel'), I('blauw'), I('zwart'), I('wit')])   # kenteken en de vlek op straat
    weg_l |= binnen(n['lPos'][:, 0][:, [0, 2]]) & binnen(n['lPos'][:, 1][:, [0, 2]]) & (lm[:, 1] > 0.06) & (lm[:, 1] < 2.4)

# ---- 2. Figuren: de huid (vak `figuur`) geeft de plek; alles binnen 80 cm daarvan en lager dan 2,2 m gaat weg.
huid = rm[rs == I('figuur')][:, [0, 2]]
poppen = []
hoeden = 0
laag = set(map(tuple, np.round(rm[(rs == I('stam')) & (rm[:, 1] < 1.0)][:, [0, 2]] / 0.5).astype(int)))
cel = np.round(rm[:, [0, 2]] / 0.5).astype(int)
echte_stam = np.array([False] * len(rm))
kandidaat = np.where((rs == I('stam')) & (rm[:, 1] > 1.35) & (rm[:, 1] < 2.2))[0]
echte_stam[kandidaat] = [any((cx + dx, cz + dz) in laag for dx in (-1, 0, 1) for dz in (-1, 0, 1)) for cx, cz in cel[kandidaat]]
over = np.ones(len(huid), bool)
while over.any():
    c = huid[np.where(over)[0][0]]
    for _ in range(4): c = huid[np.hypot(*(huid - c).T) < 0.9].mean(0)
    over &= np.hypot(*(huid - c).T) >= 0.9
    poppen.append(c)
for c in poppen:
    bij = lambda p, r=0.85: np.hypot(p[:, 0] - c[0], p[:, 1] - c[1]) < r
    weg_r |= bij(rm[:, [0, 2]]) & (rm[:, 1] < 2.2) & ~np.isin(rs, BLIJFT)
    # Een hoed zit in het vak `stam` (bruin), dat hierboven blijft staan omdat het ook boomstammen zijn. Zonder
    # deze regel bleef de hoed van een weggehaalde pop in de lucht hangen (de eigenaar zag er een bij de stoep
    # ten noorden van Chapeau). Op hoofdhoogte bij een pop is het vak `stam` een hoed, tenzij er op die plek ook
    # onder de meter `stam` staat: dan is het een boom.
    hoed = bij(rm[:, [0, 2]]) & (rm[:, 1] > 1.35) & (rm[:, 1] < 2.2) & (rs == I('stam')) & ~echte_stam
    hoeden += int(hoed.any()); weg_r |= hoed
    weg_v |= bij(vm[:, [0, 2]]) & (vm[:, 1] < 0.12) & (vs == I('zwart'))
    weg_l |= bij(n['lPos'][:, 0][:, [0, 2]]) & bij(n['lPos'][:, 1][:, [0, 2]]) & (lm[:, 1] > 0.05) & (lm[:, 1] < 2.2)

# ---- 3. De Porsche van het verhaal, uit het vorige model van de demo (het vak dat splitsPorsche in app.js gebruikt).
o = laad(OUD)
in_vak = lambda p: (p[..., 0] > -27.32) & (p[..., 0] < -24.35) & (p[..., 2] > 19.55) & (p[..., 2] < 24.05) & (p[..., 1] > 0.02) & (p[..., 1] < 1.85)
p_r = in_vak(o['rPos'].mean(1))
lengte = np.linalg.norm(o['lPos'][:, 1] - o['lPos'][:, 0], axis=1)
p_l = in_vak(o['lPos'][:, 0]) & in_vak(o['lPos'][:, 1]) & (lengte < 1.6)
in_de_weg = in_vak(rm) & ~weg_r
in_de_weg_l = in_vak(n['lPos'][:, 0]) & in_vak(n['lPos'][:, 1]) & ~weg_l
print('auto\'s weg', autos_weg, '| blijven (parkeerplaats Schutte)', autos_blijven, '| figuren weg', len(poppen), '| waarvan met hoed', hoeden)
print('Porsche uit het oude model:', int(p_r.sum()), 'driehoeken,', int(p_l.sum()), 'lijnen')
print('op de plek van de Porsche stond in het nieuwe model nog:', int(in_de_weg.sum()), 'driehoeken,', int(in_de_weg_l.sum()), 'lijnen (gaan weg)')
weg_r |= in_de_weg; weg_l |= in_de_weg_l

uit = dict(
    vPos=n['vPos'][~weg_v], vVak=n['vVak'][~weg_v],
    rPos=np.concatenate([n['rPos'][~weg_r], o['rPos'][p_r]]), rNor=np.concatenate([n['rNor'][~weg_r], o['rNor'][p_r]]), rVak=np.concatenate([n['rVak'][~weg_r], o['rVak'][p_r]]),
    lPos=np.concatenate([n['lPos'][~weg_l], o['lPos'][p_l]]), lN=np.concatenate([n['lN'][~weg_l], o['lN'][p_l]]), lEig=np.concatenate([n['lEig'][~weg_l], o['lEig'][p_l]]))
for naam, bestand in (('vPos', 'vlak-pos.bin'), ('vVak', 'vlak-slot.bin'), ('rPos', 'romp-pos.bin'), ('rNor', 'romp-normaal.bin'), ('rVak', 'romp-slot.bin'),
                      ('lPos', 'lijn-pos.bin'), ('lN', 'lijn-n.bin'), ('lEig', 'lijn-eig.bin')):
    uit[naam].tofile(UIT + bestand)
info.update(driehoeken=int(len(uit['vPos'])), romp=int(len(uit['rPos'])), lijnen=int(len(uit['lPos'])))
info['overgenomen'] = "export van de bron, zonder auto's (behalve de parkeerplaats van Schutte) en figuren, met de Porsche van het verhaal; zie gereedschap/neem-model-over.py"
# de maten van de bestanden: daarmee toont de voorlader van de pagina hoe ver het laden is
info['grootte'] = {b: os.path.getsize(UIT + b) for b in ('vlak-pos.bin', 'vlak-slot.bin', 'romp-pos.bin', 'romp-normaal.bin', 'romp-slot.bin', 'lijn-pos.bin', 'lijn-n.bin', 'lijn-eig.bin')}
# en ingepakt (gzip, als .pak): de pagina haalt die en pakt ze in de browser uit; de onverpakte bestanden blijven
# staan voor oudere versies van de pagina en voor browsers die niet kunnen uitpakken
import gzip
for b in info['grootte']: open(UIT + b + '.pak', 'wb').write(gzip.compress(open(UIT + b, 'rb').read(), 9, mtime=0))
info['pak'] = True
json.dump(info, open(UIT + 'model.json', 'w'), ensure_ascii=False, indent=1)
print('vlakken', len(n['vPos']), '->', len(uit['vPos']), '| ronde vormen', len(n['rPos']), '->', len(uit['rPos']), '| lijnen', len(n['lPos']), '->', len(uit['lPos']))

# ---- 4. De hoogtekaart: per cel van 0,5 m de hoogste muur, dak of haag, in decimeters (280 x 240, vanaf x -80, z -40).
p, s = uit['vPos'], uit['vVak'][:, 0]
vast = [i for i, naam in enumerate(vak) if naam.startswith(('baksteen', 'pleister', 'kalkwit', 'zwarthout', 'dak_', 'ruit', 'kozijn', 'deur', 'luik', 'paneel', 'overkapping', 'raamlicht'))] + [I('haag')]
X0, X1, Z0, Z1, R = -80, 60, -40, 80, 0.25
W, H = int((X1 - X0) / R), int((Z1 - Z0) / R)
t = p[np.isin(s, vast)]
c = t.mean(1); t = t[(c[:, 0] > X0 - 5) & (c[:, 0] < X1 + 5) & (c[:, 2] > Z0 - 5) & (c[:, 2] < Z1 + 5)]
g = np.zeros((H, W), np.float32)
a, b, c2 = t[:, 0], t[:, 1], t[:, 2]
opp = np.linalg.norm(np.cross(b - a, c2 - a), axis=1) / 2
for aantal, (lo, hi) in [(6, (0, 0.3)), (40, (0.3, 3)), (300, (3, 30)), (3000, (30, 1e9))]:      # punten strooien over elke driehoek
    k = (opp >= lo) & (opp < hi)
    if not k.any(): continue
    rng = np.random.default_rng(1); u = rng.random((aantal, 1, 1)); v = rng.random((aantal, 1, 1)); f = u + v > 1; u = np.where(f, 1 - u, u); v = np.where(f, 1 - v, v)
    q = (a[k][None] + u * (b[k] - a[k])[None] + v * (c2[k] - a[k])[None]).reshape(-1, 3)
    ix, iz = ((q[:, 0] - X0) / R).astype(int), ((q[:, 2] - Z0) / R).astype(int)
    ok = (ix >= 0) & (ix < W) & (iz >= 0) & (iz < H)
    np.maximum.at(g, (iz[ok], ix[ok]), q[ok, 1])
g = g.reshape(H // 2, 2, W // 2, 2).max((1, 3)); g[g < 0.8] = 0
np.clip(g * 10, 0, 255).astype(np.uint8).tofile(UIT + 'hoogte.bin')
print('hoogtekaart', g.shape, 'hoogste', float(g.max()))
