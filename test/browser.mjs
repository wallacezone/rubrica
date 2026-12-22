// Prove in Chromium con schermo da telefono. Richiede Playwright.
// Uso: node test/browser.mjs [cartella per le schermate]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { notaRegolare } from './nota-inventata.mjs';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const DOCS = fileURLToPath(new URL('../docs', import.meta.url));
const PREPARA = fileURLToPath(new URL('../strumenti/prepara.mjs', import.meta.url));
const SCHERMATE = process.argv[2];
const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

const NOTA = `${notaRegolare().testo}
Corridoio
- 1901 àncora “speciale” 😀
1902 senza trattino
  •   1903   spazi   in più
- 1904`;

// Come GitHub Pages: il progetto sta in /rubrica/, alla radice c'è un altro sito.
async function pubblica(cartella) {
  const richieste = [];
  const server = createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://x');
    richieste.push(pathname);
    if (pathname === '/') return res.setHeader('content-type', 'text/html').end('<title>Altro sito</title>');
    if (pathname === '/rubrica') return res.writeHead(301, { location: '/rubrica/' }).end();
    try {
      if (!pathname.startsWith('/rubrica/')) throw new Error();
      let file = join(cartella, pathname.slice(9));
      if (statSync(file).isDirectory()) file = join(file, 'index.html');
      const corpo = readFileSync(file);
      res.writeHead(200, { 'content-type': TIPI[extname(file)] ?? 'application/octet-stream', 'cache-control': 'max-age=600' }).end(corpo);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const porta = server.address().port;
  return {
    richieste,
    radice: `http://127.0.0.1:${porta}/`,
    url: `http://127.0.0.1:${porta}/rubrica/`,
    spegni: () => { server.closeAllConnections(); return new Promise((ok) => server.close(ok)); },
  };
}

async function ambiente(nome, prova) {
  const temp = mkdtempSync(join(tmpdir(), 'rubrica-'));
  const cartella = join(temp, 'docs');
  cpSync(DOCS, cartella, { recursive: true });
  const sito = await pubblica(cartella);
  const errori = [];
  let contesto;
  const apri = async () => {
    contesto = await chromium.launchPersistentContext(join(temp, 'profilo'), { ...devices['Pixel 7'], locale: 'it-IT', acceptDownloads: true });
    const pagina = contesto.pages()[0];
    pagina.setDefaultTimeout(10_000);
    pagina.on('pageerror', (e) => errori.push(String(e)));
    pagina.on('console', (m) => { if (m.type() === 'error') errori.push(m.text()); });
    contesto.on('request', (r) => { if (!/^(blob|data):/.test(r.url()) && !r.url().startsWith(sito.radice)) errori.push(`richiesta esterna: ${r.url()}`); });
    return pagina;
  };
  try {
    await prova({ temp, cartella, sito, apri, chiudi: () => contesto.close(), errori });
    return `ok    ${nome}`;
  } catch (errore) {
    process.exitCode = 1;
    return `ERRORE ${nome}\n${errore.stack}\n${errori.join('\n')}`;
  } finally {
    await contesto?.close().catch(() => {});
    await sito.spegni().catch(() => {});
    rmSync(temp, { recursive: true, force: true });
  }
}

const foto = async (p, nome) => { if (SCHERMATE) await p.screenshot({ path: join(SCHERMATE, `${nome}.png`) }); };
// Se i dati mancassero comparirebbe la schermata vuota e l'attesa fallirebbe.
const numeri = async (p) => {
  await p.locator('#vista-elenco').waitFor();
  return p.locator('#elenco .numero').allTextContents();
};
const nelDatabase = (p) => p.evaluate(async () => (await import('./memoria.js')).leggiTesto());
const pronta = (p) => p.evaluate(() => navigator.serviceWorker.ready.then(() => true));

async function salva(p, testo) {
  await p.locator('#vista-elenco, #vista-vuota').filter({ visible: true }).waitFor();
  if (await p.locator('#vista-vuota').isVisible()) await p.click('#incolla'); else await p.click('#modifica');
  await p.fill('#testo', testo);
  const [scaricato] = await Promise.all([p.waitForEvent('download'), p.click('#salva')]);
  await p.locator('#vista-elenco, #vista-vuota').filter({ visible: true }).waitFor();
  return scaricato;
}
async function scegliFile(p, bottone, file) {
  const [scelta] = await Promise.all([p.waitForEvent('filechooser'), p.locator(bottone).filter({ visible: true }).click()]);
  await scelta.setFiles(file);
  await p.locator('#domanda').waitFor();
  return p.locator('#domanda-testo').textContent();
}

const prove = {
  'primo uso, elenco, ricerca e filtro per reparto': async ({ apri, sito, errori }) => {
    const p = await apri();
    await p.goto(sito.url);
    await p.locator('#vista-vuota').waitFor();
    assert.ok(await p.locator('#vista-vuota .ripristina').isVisible());
    await foto(p, '1-vuota');
    const copia = await salva(p, NOTA);
    assert.match(copia.suggestedFilename(), /^rubrica-\d{4}-\d\d-\d\d-\d{4}\.txt$/);
    assert.match(await p.locator('#esito').textContent(), /98 voci in 17 reparti.*2 righe da controllare/);
    await foto(p, '2-dopo-salvataggio');
    const stileRiquadro = await p.locator('#esito li strong').first().evaluate((x) => `${getComputedStyle(x).fontSize} ${getComputedStyle(x).fontWeight}`);
    await p.click('#esito .chiudi');
    assert.equal((await numeri(p)).length, 98);
    assert.deepEqual(await p.locator('.dubbia .riga').allTextContents(), ['1902 senza trattino', '- 1904']);
    await foto(p, '3-elenco');

    const testata = await p.locator('#vista-elenco header').boundingBox();
    assert.ok(testata.height < p.viewportSize().height * 0.25, `testata alta ${testata.height}`);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const stili = await p.evaluate(() => ['.numero', '.descrizione', '.dubbia .riga'].map((s) => {
      const { fontSize, fontWeight } = getComputedStyle(document.querySelector(s));
      return `${fontSize} ${fontWeight}`;
    }));
    assert.equal(stileRiquadro, '18px 700');
    assert.deepEqual(stili, ['18px 700', '18px 400', '18px 700']);

    const tagliati = await p.locator('#reparti button').evaluateAll((b) => b.filter((x) => x.scrollWidth > x.clientWidth).map((x) => x.textContent));
    assert.deepEqual(tagliati, []);

    await p.fill('#cerca', 'GESSI ambu 2');
    assert.deepEqual(await numeri(p), ['1015']);
    await foto(p, '4-ricerca');
    await p.fill('#cerca', 'perche caposala');
    assert.deepEqual(await numeri(p), ['1106']);
    await p.fill('#cerca', '1903');
    assert.deepEqual(await numeri(p), ['1903']);
    await p.fill('#cerca', '1902');
    assert.equal(await p.locator('.dubbia').count(), 1);
    await p.fill('#cerca', 'inesistente');
    assert.match(await p.locator('#elenco').textContent(), /Nessun risultato/);
    await p.click('#svuota');
    assert.equal((await numeri(p)).length, 98);

    await p.evaluate(() => { document.getElementById('scorrimento').scrollTop = 3000; });
    await p.locator('#reparti button', { hasText: 'Corridoio' }).click();
    assert.deepEqual(await numeri(p), ['1901', '1903']);
    assert.ok(await p.locator('#tutti').isVisible());
    await foto(p, '5-filtro');
    await p.click('#tutti');
    assert.equal((await numeri(p)).length, 98);
    await p.locator('#reparti button', { hasText: 'Cucina' }).click();
    await p.fill('#cerca', '1901'); // la ricerca guarda in tutta la rubrica
    assert.deepEqual(await numeri(p), ['1901']);
    assert.deepEqual(errori, []);
  },

  'installabile e confinata nella sottocartella': async ({ apri, sito }) => {
    const p = await apri();
    await p.goto(sito.url.slice(0, -1)); // senza barra finale
    await pronta(p);
    const cdp = await p.context().newCDPSession(p);
    const manifest = await cdp.send('Page.getAppManifest');
    assert.deepEqual(manifest.errors, []);
    assert.equal(manifest.url, `${sito.url}manifest.webmanifest`);
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    assert.deepEqual(installabilityErrors, []);
    const { id, start_url: avvio, scope } = JSON.parse(manifest.data);
    assert.deepEqual([id, avvio, scope].map((x) => new URL(x, manifest.url).href), [sito.url, sito.url, sito.url]);
    assert.equal(await p.evaluate(async () => (await navigator.serviceWorker.getRegistration()).scope), sito.url);
    // Il service worker non tocca il resto del dominio.
    await p.goto(sito.radice);
    assert.equal(await p.evaluate(() => navigator.serviceWorker.controller), null);
    assert.equal(await p.title(), 'Altro sito');
  },

  'rete spenta: riapertura, ricerca, filtro e modifica': async ({ apri, chiudi, sito, errori }) => {
    let p = await apri();
    await p.goto(sito.url);
    await salva(p, NOTA);
    await pronta(p);
    await chiudi();
    await sito.spegni();
    await assert.rejects(fetch(sito.url));

    p = await apri();
    await p.context().setOffline(true);
    await p.goto(sito.url);
    assert.equal((await numeri(p)).length, 98);
    await p.fill('#cerca', 'gessi ambu 1');
    assert.deepEqual(await numeri(p), ['1014']);
    await p.locator('#reparti button', { hasText: 'Cucina' }).click();
    assert.equal((await numeri(p)).length, 6);
    const copia = await salva(p, NOTA.replace('1014', '1777'));
    assert.match(readFileSync(await copia.path(), 'utf8'), /1777 ambu 1/);
    await chiudi();

    p = await apri();
    await p.context().setOffline(true);
    await p.goto(`${sito.url}index.html`);
    await p.fill('#cerca', 'gessi ambu 1');
    assert.deepEqual(await numeri(p), ['1777']);
    // Unico errore ammesso: il controllo degli aggiornamenti che non trova la rete.
    assert.deepEqual(errori.filter((e) => !/sw\.js|service ?worker|ERR_/i.test(e)), []);
  },

  'salva, cancella i dati del sito, ripristina: testo identico': async ({ apri, sito, temp }) => {
    const p = await apri();
    await p.goto(sito.url);
    const copia = await salva(p, NOTA);
    const file = join(temp, copia.suggestedFilename());
    await copia.saveAs(file);
    assert.equal(readFileSync(file, 'utf8'), NOTA);

    const cancella = async () => {
      const cdp = await p.context().newCDPSession(p);
      await cdp.send('Storage.clearDataForOrigin', { origin: new URL(sito.url).origin, storageTypes: 'all' });
      await p.goto(sito.url);
      await p.locator('#vista-vuota').waitFor();
      assert.equal(await nelDatabase(p), '');
    };
    await cancella();
    assert.match(await scegliFile(p, '.ripristina', file), /98 voci in 17 reparti e 2 righe da controllare/);
    await foto(p, '7-ripristina');
    await p.click('#domanda-no');
    assert.equal(await nelDatabase(p), '');
    await scegliFile(p, '.ripristina', file);
    await p.click('#domanda-si');
    await p.locator('#esito strong').first().waitFor();
    assert.equal(await nelDatabase(p), NOTA);
    await p.reload();
    await p.click('#modifica');
    await p.locator('#vista-modifica').waitFor();
    assert.equal(await p.inputValue('#testo'), NOTA);

    // Copia con "a capo" di Windows: resta identica anche lei.
    const windows = join(temp, 'windows.txt');
    writeFileSync(windows, NOTA.replaceAll('\n', '\r\n'));
    assert.match(await scegliFile(p, '.ripristina', windows), /Sostituirà la rubrica che hai ora \(98 voci\)/);
    await p.click('#domanda-si');
    await p.locator('#esito strong').first().waitFor();
    assert.equal(await nelDatabase(p), readFileSync(windows, 'utf8'));
  },

  'file sbagliati e salvataggi falliti non cambiano i dati': async ({ apri, sito, temp }) => {
    const p = await apri();
    await p.goto(sito.url);
    await salva(p, NOTA);
    await p.click('#modifica');
    const file = (nome, corpo) => { writeFileSync(join(temp, nome), corpo); return join(temp, nome); };
    for (const f of [file('foto.txt', Buffer.from([0xff, 0xd8, 0, 1])), file('vuoto.txt', ' \n')]) {
      assert.match(await scegliFile(p, '.ripristina', f), /Non ho cambiato nulla/);
      await p.click('#domanda-si');
    }
    assert.match(await scegliFile(p, '.ripristina', file('altro.txt', 'lista\nspesa')), /0 voci.*non sembra una copia/s);
    await p.click('#domanda-no');
    assert.equal(await nelDatabase(p), NOTA);

    await p.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('pieno', 'QuotaExceededError'); }; });
    await p.fill('#testo', `${NOTA}\n- 1905 nuovo`);
    const [copia] = await Promise.all([p.waitForEvent('download'), p.click('#salva')]);
    assert.match(readFileSync(await copia.path(), 'utf8'), /1905 nuovo/);
    assert.match(await p.locator('#domanda-testo').textContent(), /NON salvato/);
    await p.click('#domanda-si');
    assert.match(await p.inputValue('#testo'), /1905 nuovo/);
    assert.equal(await nelDatabase(p), NOTA);
  },

  'schermo stretto: nessun testo tagliato': async ({ apri, sito }) => {
    const p = await apri();
    await p.setViewportSize({ width: 320, height: 600 });
    await p.goto(sito.url);
    await salva(p, 'Reparto con un nome lunghissimo per prova\n- 1001 descrizione lunga che va a capo senza essere tagliata\n- +39000000100123 esterno finto\n- 1001/1002/1003/1004/1005/1006 giallo\n- senza numero\n- 1007 rosso stanza 214 / 1008 blu\n123456789012345678901234567890');
    const fuori = await p.locator('#elenco h2, #elenco span').evaluateAll((n) => n
      .filter((x) => { const a = document.createRange(); a.selectNodeContents(x); return a.getBoundingClientRect().right > innerWidth; })
      .map((x) => x.textContent));
    assert.deepEqual(fuori, []);
    const spezzati = await p.locator('#elenco .numero').evaluateAll((n) => n.flatMap((x) => [...x.childNodes])
      .filter((x) => { const a = document.createRange(); a.selectNodeContents(x); return a.getClientRects().length > 1; })
      .map((x) => x.textContent));
    assert.deepEqual(spezzati, []);
    assert.deepEqual(await p.locator('.descrizione b').allTextContents(), ['1008']);
    assert.equal(await p.locator('.descrizione').last().textContent(), 'rosso stanza 214 / 1008 blu');
    assert.equal(await p.locator('.dubbia').count(), 1);
    await p.click('#esito .chiudi');
    await foto(p, '8-stretto');
  },

  'modifica: riga segnalata, tasto Indietro, casella vuota': async ({ apri, sito }) => {
    const p = await apri();
    await p.goto(sito.url);
    await salva(p, NOTA);
    await p.locator('#esito li button', { hasText: '1902' }).click();
    const selezione = () => p.evaluate(() => { const t = document.getElementById('testo'); return { testo: t.value.slice(0, t.selectionStart).split('\n').at(-1), selezionati: t.selectionEnd - t.selectionStart, alto: t.scrollTop }; });
    await p.locator('#vista-modifica').waitFor();
    assert.equal((await selezione()).testo, '1902 senza trattino');
    assert.ok((await selezione()).alto > 500, 'la riga da correggere deve essere visibile');
    await foto(p, '6-modifica');

    // Anche la riga gialla nell'elenco, dopo una ricerca, porta al punto giusto.
    await p.goBack();
    await p.fill('#cerca', '1904');
    await p.locator('.dubbia button').click();
    await p.locator('#vista-modifica').waitFor();
    assert.equal((await selezione()).testo, '- 1904');
    assert.equal((await selezione()).selezionati, 0);
    await p.keyboard.type(' corretto');
    const [corretta] = await Promise.all([p.waitForEvent('download'), p.click('#salva')]);
    assert.equal(readFileSync(await corretta.path(), 'utf8'), `${NOTA} corretto`);
    await p.locator('#vista-elenco').waitFor();
    assert.equal(await p.locator('.dubbia').count(), 1);
    await salva(p, NOTA);
    await p.click('#modifica');
    await p.locator('#vista-modifica').waitFor();

    await p.goBack();
    assert.ok(await p.locator('#vista-elenco').isVisible());
    await p.click('#modifica');
    await p.locator('#vista-modifica').waitFor();
    await p.locator('#testo').pressSequentially('X');
    assert.match(await p.inputValue('#testo'), /^X/);
    await p.evaluate(() => history.back());
    await p.locator('#domanda').waitFor();
    await p.click('#domanda-no');
    assert.match(await p.inputValue('#testo'), /^X/);
    await p.click('#indietro');
    await p.click('#domanda-si');
    await p.locator('#vista-elenco').waitFor();
    assert.equal(await nelDatabase(p), NOTA);

    await p.click('#modifica');
    await p.fill('#testo', '');
    await p.click('#salva');
    assert.match(await p.locator('#domanda-testo').textContent(), /cancelli tutta la rubrica \(98 voci\)/);
    await p.click('#domanda-no');
    assert.equal(await nelDatabase(p), NOTA);
  },

  'versione nuova: l’app cambia, i numeri no': async ({ apri, chiudi, sito, cartella }) => {
    let p = await apri();
    await p.goto(sito.url);
    await salva(p, NOTA);
    await pronta(p);
    await p.evaluate(() => caches.open('cache-di-un-altro-sito'));
    const html = readFileSync(join(cartella, 'index.html'), 'utf8');
    const attendi = () => p.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); await new Promise((ok) => setTimeout(ok, 1500)); });
    const cache = () => p.evaluate(async () => (await caches.keys()).filter((n) => n.startsWith('rubrica-app-')));

    // Pubblicazione incompleta: sw.js nuovo, file vecchi. Deve restare la versione attuale.
    const prima = await cache();
    writeFileSync(join(cartella, 'index.html'), html.replace('placeholder="Cerca"', 'placeholder="Cerca v2"'));
    execFileSync(process.execPath, [PREPARA, cartella]);
    writeFileSync(join(cartella, 'index.html'), html);
    await attendi().catch(() => {});
    await p.reload();
    assert.equal(await p.getAttribute('#cerca', 'placeholder'), 'Cerca');
    assert.equal((await numeri(p)).length, 98);
    assert.ok((await cache()).includes(prima[0]));

    // Pubblicazione completa.
    writeFileSync(join(cartella, 'index.html'), html.replace('placeholder="Cerca"', 'placeholder="Cerca v2"'));
    await attendi();
    assert.equal((await cache()).length, 1);
    assert.notDeepEqual(await cache(), prima);
    assert.ok(await p.evaluate(() => caches.has('cache-di-un-altro-sito')));
    // Con l'app aperta in secondo piano la pagina passa da sola alla versione nuova.
    await Promise.all([p.waitForEvent('load'), p.evaluate(() => {
      Object.defineProperty(document, 'hidden', { get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    })]);
    assert.equal(await p.getAttribute('#cerca', 'placeholder'), 'Cerca v2');
    assert.equal(await nelDatabase(p), NOTA);
    await chiudi();
    await sito.spegni();
    p = await apri();
    await p.goto(sito.url);
    assert.equal(await p.getAttribute('#cerca', 'placeholder'), 'Cerca v2');
    assert.equal((await numeri(p)).length, 98);
  },
};

const esiti = await Promise.all(Object.entries(prove).map(([nome, prova]) => ambiente(nome, prova)));
console.log(esiti.join('\n'));
