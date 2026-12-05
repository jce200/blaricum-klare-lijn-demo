# Overdracht: de ochtendfilm van Monastic (stand 5 december 2026)

Voor een nieuwe sessie die verdergaat met deze site. Geschreven aan het eind van een lange sessie; lees dit
helemaal voordat je iets verandert. De eigenaar is de eigenaar van Monastic, een eenmanswebbureau in Blaricum.
Antwoord hem **altijd in het Nederlands**.

## Wat dit is

Een scrollfilm in klare lijn (ligne claire) van een ochtend in Blaricum, live getekend in de browser (three.js),
die eindigt op een krant op een terrastafel. Die krant is de pagina met wat Monastic doet en kost. De eigenaar
wil dit als nieuwe monastic.nl, "volledig in deze stijl".

- Demo (GitHub Pages): https://jce200.github.io/blaricum-klare-lijn-demo/
- Deze repo: `jce200/blaricum-klare-lijn-demo`. **Werkbranch `ochtend`**; `gh-pages` is wat online staat.
- De bron van het dorp en de echte site: repo `jce200/monastic` (branch `g-klare-lijn`). Zie daar
  `docs/overdracht-terrassen-2026-12-02.md` voor alles over het dorpsmodel en de Blender-kant.

Op `gh-pages`: de hoofdpagina (de krantfilm), `dorp/` (het model), `ochtend/` (oudere proef met kader, zelfde
code), archief `v1` tot `v18`, `herge/`, `art-deco/`, `versies/` (overzicht). `krant/` en `volbeeld/` verwijzen
door naar de hoofdpagina. De archiefmappen hebben elk hun eigen kopie van de code; laat ze met rust.

## De film (versie "krant")

Aan met `data-krant` op `<html>` (de hoofdpagina) of `?krant`. Het scrollen is de tijd: `u` loopt van 0 naar 1
over het scrollspoor (`#dag-spoor`); wat daaronder staat telt niet mee.

| u | Wat er gebeurt |
|---|---|
| vóór 0 | Voorlader: logo, een inktlijn die het silhouet van het dorp tekent, percentage |
| 0 | Bovenaanzicht van het zebrapad bij Moeke. Titel "Blaricum 8:45" (Theodosia), klok loopt, scrolwenk |
| 0,07–0,16 | Camera zakt naar de klinkers |
| 0,16–0,25 | Porsche 930 rijdt over de camera, blaadjes vliegen op |
| 0,25–0,585 | Camera volgt de Porsche van achteren |
| 0,50–0,60 | Hard remmen (remlichten) voor de vluchtheuvel |
| 0,585–0,675 | Zwiep naar links: de dame zet twee stappen op de oversteek |
| 0,60–0,90 | Eén blad waait verder; de camera volgt het over de stoep en schuin over de heg |
| 0,885–0,95 | Camera zakt recht boven de krant op de tafel van de man met de espresso |
| 0,95–1 | De krant is de pagina; daarna scrolt de bezoeker gewoon verder |

Er staat **geen tekst in de film**, alleen de titel aan het begin. Dat is een bewuste keuze, zie "Smaak".

### Bestanden (branch `ochtend`)

- `index.html`: voorlader, kop, het podium met het doek, de (oude) tekstblokken, de krantenpagina
  (`#krant-plek` / `#krant-pagina`). Eén bestand voor alle versies; de versie volgt uit `data-krant`,
  `data-volbeeld` of niets. Een klein script direct na `<body>` zet de klassen vóór het eerste beeld.
- `app.js` (3250 regels): alles van three.js. Zoek op: `OCHTEND_CAMERA` (camerasleutels), `ochtendCamera`
  (volgen van auto en blad, het zakken boven de krant), `OCHTEND_ROUTE` en `AUTO_SLEUTELS` (de Porsche),
  `FIGUREN` (de getekende dame en man), `KRANT_*` en `BLAD_PAD` (krant, tafel, pad van het blad), `laad`
  (laden met voortgang, uitpakken, opnieuw proberen), `pasDagScrollToe` (alles per scrollstand).
- `krant.js`: de krant. Lees het commentaar bovenin: de echte pagina ligt met een CSS-perspectief op het vlak
  in het dorp en draait mee tot ze recht is. De tekening van ver wordt van de pagina zelf afgenomen.
- `kantoor.js`: het zolderkantoor van de vorige versie (`data-volbeeld`, archief v18). Niet meer in gebruik op
  de hoofdpagina; de eigenaar vond het interieur lelijk.
- `verhaal.js`, `stemmingen.js`, `stijlen.js`: ouder werk (intercom, sferen, paletten). De sfeer is **Strip**:
  drie inkten (#0d2731, #1d4753, #4f8480, bleek #dfe0aa, accent #f3a83c, inkt #0a1d26).
- `figuren/`: `dame-loop.webp` (18 standen, 6x3) en `espresso.webp` (32 standen, 8x4), uit video's die de
  eigenaar met Google Flow liet maken van zijn eigen tekeningen op groen.
- `woordmerk-site.svg`: het woordmerk van monastic.nl (stencilletter). `woordmerk.svg` is het oude.
- `gereedschap/neem-model-over.py`, `gereedschap/afdruk.mjs`: zie hieronder.

### De man met de espresso

Zijn tekening is plat. Ze staat vast (draait niet mee) met de voorkant naar het zuidoosten, waar de camera
vandaan komt. Op de plek van zijn getekende tafel ligt een echt tafelblad (`KRANT_TAFEL`, 83 cm hoog: de hoogte
in de tekening), waar het getekende blad in verdwijnt; daarop de krant. Als je de camera of de tafel verplaatst:
controleer dat je hem nergens schuin van opzij of van boven ziet.

## Het dorpsmodel

**Het dorp heeft één bron: Blender, op de pc van de eigenaar.** Een cloudsessie kan daar niet bij. Afspraak:
wat niet klopt aan een pand, boom, heg of straat herstel je **niet** in de demo. Schrijf het op in
`docs/overdracht-terrassen-2026-12-02.md` (monastic-repo), met coördinaten, voor de sessie op de pc. Wat bij
het verhaal hoort (camera, figuren, krant, de Porsche) mag hier.

- De exporter schrijft naar `splash/g-klare-lijn/web/model/` in de monastic-repo.
- `python3 gereedschap/neem-model-over.py <export> <vorig model> <uit>` maakt daarvan het model van de demo:
  auto's eruit (behalve de parkeerplaats van Schutte), figuren en hun hoeden eruit, de Porsche van het verhaal
  uit het vorige model erin, `hoogte.bin`, de maten voor de voorlader, en de ingepakte `.pak`-bestanden.
- Coördinaten: meters, x oost, y omhoog, z zuid, het kantoor (Meentweg 1-a) in de oorsprong. Blender: (x, -z).
- Op `gh-pages` staat het model in `dorp/` (158 MB uitgepakt, 36 MB als `.pak`). De map `model/` daar is het
  oude model voor de archiefversies.

## Werkwijze

- **Eerst afdrukken, dan pas iets beweren.** Je hebt geen scherm: `gereedschap/afdruk.mjs` maakt stilstaande
  beelden (uitleg bovenin het bestand). Zeg er in je verslag altijd bij wat je wel en niet hebt gezien.
  Beweging kun je niet beoordelen; dat doet de eigenaar.
- **Publiceren alleen als hij het vraagt.** Werk en commit op `ochtend`. Naar `gh-pages`: de bestanden van
  `ochtend` naar de root kopiëren, met in `index.html` de regel `<html lang="nl">` vervangen door
  `<html lang="nl" data-krant data-model="dorp/" data-sfeer="strip">` en een `noindex`-meta erbij; dezelfde
  `app.js` en `krant.js` ook naar `ochtend/`. Nooit force-pushen: een andere sessie van de eigenaar pusht soms
  ook naar `gh-pages`. Haal altijd eerst `origin/gh-pages` op en bouw daarop.
- De kloon is ondiep. Push met `git -c push.negotiate=true push` en haal daarna de branch opnieuw op.
- Commits in het Nederlands, zeggen waarom, en eerlijk melden wat is nagekeken.
- Zet het mailadres van de eigenaar niet in een `.js`-bestand: een privacycontrole weigert dan de opdrachten.
  Het staat in `index.html`; de krant leest het daaruit.
- Na een lange render-opdracht staat de werkmap soms weer op de vorige plek; begin opdrachten met `cd`.

## Smaak van de eigenaar

Wat hij wil: een unieke klare-lijnstijl, "echt niets dat op een computer generated model lijkt", stijlvol en
filmisch. Dicht bij: Floc'h (stijl) en Taniguchi's *De wandelende man* (toon). Hij let op details (de klok
die verspringt, een lok haar) en op of het dorp klopt met de werkelijkheid.

Wat hij goed vond: de drie inkten met verfgevoel; de titel in Theodosia met de lopende klok; de getekende
figuren met een kleine, echte beweging; de krant als slot en als pagina ("die mag wel online gezet worden").

Wat hij afkeurde, en waarom:
- **Tekst over de film heen, in elke vorm.** Tekstblokken ("klein, kinderachtig"), tijdstippen ("suf"),
  teksten over wat in beeld is, de drie disciplines Websites/AI/3D ("suf, een klant heeft er niets aan"),
  vragen van dorpelingen ("heel suf"), vertelkaders ("ook niet goed"). Stel dit niet opnieuw voor.
- De Porsche als hoofdrol ("ik wil niet de indruk dat al mijn klanten rijk zijn").
- Houterige animatie; stilstaande figuren lang in beeld; figuren die zichtbaar plat zijn.
- Het zolderkantoor als interieur ("ziet er heel slecht uit").
- Knotlindes ("lelijk"): de lindes bij de bakker blijven bolle kruinen.
- De oude hoofdpagina met vier zinnen (archief v17).
- In de voorlader: een grote zin ("klinkt wat suf") en een klok als voortgang ("begrijpt niemand").

## Wat openstaat

1. **Een kleiner model voor de film.** Voorgesteld, nog niet gedaan en nog niet door hem bevestigd: lijnen weg
   die te ver van de vaste route liggen om ooit getekend te worden (`lijn-eig`, tweede getal = zichtafstand;
   een derde van de lijnen), en het dorp inkorten tot wat de film ziet. Als apart model naast `dorp/`, want
   het archief kijkt vrij rond. Grovere boomkruinen (65% van de ronde vormen) horen in de exporter.
2. **De fout op zijn telefoon** ("Het dorp kon niet geladen worden" bij 41%). Het laden probeert nu opnieuw en
   de voorlader toont de reden; de oorzaak (verbinding of geheugen) is niet vastgesteld. Geheugen is niet
   kleiner geworden door het inpakken.
3. **monastic.nl vervangen.** Kan alleen vanaf zijn pc (Hostnet, upload met SSH; zie `AGENTS.md` in de
   monastic-repo). Daarbij verdwijnen het contactformulier, de cookiemelding met statistieken en het menu van
   de huidige site, tenzij die worden teruggezet. De krant linkt naar `/websites/` en `/wordpress/`.
4. **Paard-en-wagen en moeder op bakfiets.** De prompts heeft hij; hij maakt de video's zelf (staand formaat,
   onderwerp beeldvullend, groen, camera stil). Waar ze in de film komen is niet besloten.
5. **Theodosia.** Het webfont staat in de openbare repo (`letters/theodosia-condensed.woff2`); de licentie van
   Adobe Fonts staat dat niet toe. Hij zou de insluitcode van Adobe sturen; dat is niet gebeurd.
6. **Inhoud van de krant.** De naam "De Ochtend" en de koppen van de berichten zijn verzonnen. De prijzen
   (Compact € 1.450, Bedrijfssite € 2.950, Op maat vanaf € 5.950, AI-kansenscan € 495, WordPress-check € 249)
   komen uit zijn notitie van 24 november en zijn niet opnieuw bij hem nagevraagd.
7. **In het dorp, voor de sessie op de pc** (staat in de overdracht in de monastic-repo): een schuine witte
   balk aan het pand van de bakker, de kleur van het riet, de selectie zonder auto's in de exporter.

## Wat niet is getest

- De film in beweging, door mij: alleen stilstaande beelden.
- Safari en iPhone. De overgang naar de pagina gebruikt `matrix3d` en `clip-path` op een lange pagina; het
  uitpakken gebruikt `DecompressionStream` (met een terugval naar de onverpakte bestanden).
- Het moment dat de hand van de man groot in beeld komt (u rond 0,93): de tekening is daar niet scherp.
- De nachtstanden en het vrij rondkijken met het nieuwe model (alleen nog in het archief).
