// Een stilstaand beeld van de pagina, voor wie geen scherm heeft (een sessie in de cloud).
//
//   npx http-server . -p 4570 -c-1 &                       (vanuit de map van de repo)
//   node gereedschap/afdruk.mjs uit.png "?krant&sfeer=strip&afdruk&u=0.62" 1280 720
//
// `afdruk` laat de pagina één beeld tekenen en stilstaan; `u` is de scrollstand van de film (0..1). Zonder
// videokaart tekent Chromium met SwiftShader: reken op twee minuten per beeld, vier tegelijk gaat goed.
// Playwright en Chromium staan in een cloudsessie al klaar (`require('playwright')`).
import { chromium } from 'playwright';
const [uit, vraag = '', breed = '1280', hoog = '720', wacht = '90000'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pagina = await browser.newPage({ viewport: { width: +breed, height: +hoog }, deviceScaleFactor: 1 });
pagina.on('pageerror', (fout) => console.log('FOUT', fout.message));
pagina.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 400)); });
await pagina.goto('http://localhost:4570/' + vraag, { waitUntil: 'load' });
// klaar met laden: de melding (oude versies) of de voorlader (beeldvullende versies) is weg
await pagina.waitForFunction(() => { const m = document.getElementById('melding'), v = document.getElementById('voorlader'); return (m && m.hidden) || (v && v.hidden); }, null, { timeout: 1500000 }).catch(() => console.log('het laden kwam niet klaar'));
await pagina.waitForTimeout(+wacht);          // SwiftShader heeft na het laden nog ruim een minuut nodig voor het eerste beeld
await pagina.screenshot({ path: uit, timeout: 900000 });
console.log('klaar', uit);
await browser.close();
