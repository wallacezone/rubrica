import { leggi, cerca, nomeCopia } from './rubrica.js';
import { leggiTesto, scriviTesto } from './memoria.js';

const $ = (id) => document.getElementById(id);
const VISTE = ['elenco', 'vuota', 'modifica', 'errore'];
const DIMENSIONE_MASSIMA = 1_000_000;
const PAUSA_LUNGA = 60_000;

let testoSalvato = '';
let rubrica = leggi('');
let filtro = null;
let vista = '';
let testoAperto = ''; // contenuto della casella quando si entra in Modifica
let sceltaFileAperta = false;
let versioneNuova = false;
let nascostaDa = 0;
let ultimaCopia = { nome: '', volte: 0 };

function crea(tag, proprieta = {}, ...figli) {
  const nodo = Object.assign(document.createElement(tag), proprieta);
  nodo.append(...figli);
  return nodo;
}

const conta = (n, singolare, plurale) => `${n} ${n === 1 ? singolare : plurale}`;
const contaVoci = (n) => conta(n, 'voce', 'voci');

function mostra(nome) {
  vista = nome;
  for (const v of VISTE) $(`vista-${v}`).hidden = v !== nome;
}

function chiedi(testo, si, no = 'Annulla') {
  const finestra = $('domanda');
  $('domanda-testo').textContent = testo;
  $('domanda-si').textContent = si;
  $('domanda-no').textContent = no;
  $('domanda-no').hidden = no === null;
  finestra.returnValue = '';
  finestra.showModal();
  return new Promise((risposta) => {
    finestra.addEventListener('close', () => risposta(finestra.returnValue === 'si'), { once: true });
  });
}
$('domanda-si').onclick = () => $('domanda').close('si');
$('domanda-no').onclick = () => $('domanda').close('');

// ---------- Elenco ----------

function disegnaReparti() {
  const reparti = rubrica.gruppi.filter((g) => g.id !== null);
  $('filtri').hidden = reparti.length === 0;
  $('reparti').classList.toggle('due-file', reparti.length > 4);
  $('reparti').replaceChildren(...reparti.map((g) => {
    const bottone = crea('button', { type: 'button', textContent: g.nome });
    bottone.dataset.id = g.id;
    bottone.onclick = () => scegliReparto(filtro === g.id ? null : g.id);
    return bottone;
  }));
}

function disegnaElemento(e) {
  if (e.tipo === 'voce') {
    // In "1001 giallo / 1002 verde" anche il secondo numero va in grassetto; "stanza 214" no.
    const cifre = e.numero.match(/\d+/)?.[0].length ?? Infinity;
    const descrizione = crea('span', { className: 'descrizione' }, ...e.descrizione.split(/(\d{3,})/)
      .map((p) => (/^\d{3,}$/.test(p) && p.length >= cifre ? crea('b', { textContent: p }) : p)));
    if (e.numero === '') return crea('li', {}, descrizione);
    // Più numeri vanno a capo dopo il separatore, mai in mezzo a un numero.
    const pezzi = e.numero.split(/(?<=[/,;-])/).flatMap((n) => [n, crea('wbr')]);
    return crea('li', {}, crea('span', { className: 'numero' }, ...pezzi), descrizione);
  }
  const bottone = crea('button', { type: 'button' },
    crea('span', { className: 'riga', textContent: e.testo }),
    crea('span', { className: 'motivo', textContent: `Da controllare: ${e.motivo}. Tocca per correggere` }));
  bottone.onclick = () => apriModifica(e.riga);
  return crea('li', { className: 'dubbia' }, bottone);
}

function disegnaElenco() {
  const domanda = $('cerca').value;
  const gruppi = filtro === null
    ? cerca(rubrica.gruppi, domanda)
    : rubrica.gruppi.filter((g) => g.id === filtro);

  $('svuota').hidden = domanda === '';
  $('tutti').setAttribute('aria-pressed', filtro === null);
  for (const b of $('reparti').children) b.setAttribute('aria-pressed', b.dataset.id === filtro);

  $('elenco').replaceChildren(...gruppi.map((g) => crea('section', {},
    crea('h2', { textContent: g.nome }),
    g.elementi.length > 0
      ? crea('ul', {}, ...g.elementi.map(disegnaElemento))
      : crea('p', { className: 'nessuno', textContent: 'Nessun numero in questo reparto.' }))));
  if (gruppi.length === 0) {
    $('elenco').append(crea('p', { className: 'nessuno', textContent: `Nessun risultato per “${domanda.trim()}”.` }));
  }
  $('scorrimento').scrollTop = 0;
}

// Ricerca e reparto si escludono: una ricerca guarda sempre in tutta la rubrica,
// così un numero non sembra mancante solo perché è attivo un filtro.
function scegliReparto(id) {
  filtro = id;
  $('cerca').value = '';
  $('cerca').blur();
  chiudiEsito();
  disegnaElenco();
}

$('tutti').onclick = () => scegliReparto(null);
$('cerca').oninput = () => {
  filtro = null;
  chiudiEsito();
  disegnaElenco();
};
$('cerca').onkeydown = (e) => { if (e.key === 'Enter') $('cerca').blur(); };
$('svuota').onclick = () => {
  $('cerca').value = '';
  disegnaElenco();
  $('cerca').focus();
};

function chiudiEsito() { $('esito').replaceChildren(); }

function mostraEsito(titolo, dettagli) {
  const { dubbie } = rubrica;
  const chiudi = crea('button', { type: 'button', className: 'chiudi', textContent: 'Ho letto' });
  chiudi.onclick = chiudiEsito;
  const riquadro = crea('div', { className: dubbie.length ? 'attenzione' : '' },
    crea('p', {}, crea('strong', { textContent: titolo })));
  if (dettagli) riquadro.append(crea('p', { textContent: dettagli }));
  if (dubbie.length > 0) {
    riquadro.append(
      crea('p', { textContent: `${conta(dubbie.length, 'riga da controllare', 'righe da controllare')}. Tocca per correggere:` }),
      crea('ul', {}, ...dubbie.map((d) => {
        const bottone = crea('button', { type: 'button' },
          crea('strong', { textContent: d.testo }), crea('br'), `riga ${d.riga}: ${d.motivo}`);
        bottone.onclick = () => apriModifica(d.riga);
        return crea('li', {}, bottone);
      })));
  }
  riquadro.append(chiudi);
  $('esito').replaceChildren(riquadro);
  $('scorrimento').scrollTop = 0;
}

function usaTesto(testo) {
  testoSalvato = testo;
  rubrica = leggi(testo);
  if (!rubrica.gruppi.some((g) => g.id === filtro)) filtro = null;
  disegnaReparti();
  disegnaElenco();
}

function mostraRubrica() {
  mostra(testoSalvato.trim() === '' ? 'vuota' : 'elenco');
}

async function ricarica() {
  try {
    const testo = await leggiTesto();
    if (testo !== testoSalvato || vista === '' || vista === 'errore') {
      usaTesto(testo);
      mostraRubrica();
    }
    return true;
  } catch (errore) {
    console.error(errore);
    mostra('errore');
    return false;
  }
}

function riassunto(r) {
  return `${contaVoci(r.conteggi.voci)} in ${conta(r.conteggi.reparti, 'reparto', 'reparti')}`;
}

// ---------- Modifica ----------

const modificato = () => vista === 'modifica' && $('testo').value !== testoAperto;

async function apriModifica(riga = 0) {
  // Rilegge: l'app può essere aperta anche in una scheda di Chrome. Un doppio tocco apre una volta sola.
  if (!await ricarica() || vista === 'modifica') return;
  const casella = $('testo');
  casella.value = testoSalvato;
  testoAperto = casella.value;
  chiudiEsito();
  mostra('modifica');
  history.pushState({ modifica: true }, '');
  controllaOffline();
  if (riga > 0) {
    const precedenti = casella.value.split('\n').slice(0, riga - 1).join('\n');
    const inizio = precedenti.length + (riga > 1 ? 1 : 0);
    const fine = casella.value.indexOf('\n', inizio);
    // Cursore a fine riga, senza selezionarla: scrivendo non si cancella il numero.
    const cursore = fine < 0 ? casella.value.length : fine;
    casella.setSelectionRange(cursore, cursore);
    casella.focus();
  } else {
    casella.setSelectionRange(0, 0);
    casella.scrollTop = 0;
    if (casella.value === '') casella.focus();
  }
}

// L'elenco ricompare quando la cronologia è davvero tornata indietro (vedi popstate).
async function esciDaModifica() {
  testoAperto = $('testo').value;
  if (history.state?.modifica) {
    history.back();
    await new Promise((ok) => addEventListener('popstate', ok, { once: true }));
  }
  mostraRubrica();
}

async function chiediUscita() {
  if (!modificato() || await chiedi('Le modifiche non sono state salvate.', 'Esci senza salvare', 'Continua a modificare')) {
    await esciDaModifica();
  }
}

// Tasto Indietro di Android: torna all'elenco invece di chiudere l'app.
addEventListener('popstate', () => {
  if (vista !== 'modifica') return;
  if (modificato()) {
    history.pushState({ modifica: true }, '');
    if (!$('domanda').open) chiediUscita();
  } else {
    mostraRubrica();
  }
});
addEventListener('beforeunload', (e) => { if (modificato()) e.preventDefault(); });

function scaricaCopia(testo) {
  let nome = nomeCopia(new Date());
  const volte = nome === ultimaCopia.nome ? ultimaCopia.volte + 1 : 1;
  ultimaCopia = { nome, volte };
  if (volte > 1) nome = nome.replace('.txt', `-${volte}.txt`);
  const url = URL.createObjectURL(new Blob([testo], { type: 'text/plain' }));
  const collegamento = crea('a', { href: url, download: nome });
  document.body.append(collegamento);
  collegamento.click();
  collegamento.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return nome;
}

async function salva() {
  const testo = $('testo').value;
  if (testo.trim() === '') {
    if (testoSalvato.trim() === '') {
      await chiedi('La casella è vuota: incolla prima la nota.', 'Va bene', null);
      return;
    }
    const voci = contaVoci(rubrica.conteggi.voci);
    if (!await chiedi(`La casella è vuota. Salvando cancelli tutta la rubrica (${voci}).`, 'Cancella tutto')) return;
  }

  $('salva').disabled = true;
  try {
    await scriviTesto(testo);
  } catch (errore) {
    console.error(errore);
    const nome = scaricaCopia(testo);
    await chiedi(`NON salvato nell’app: la memoria del telefono non ha accettato il testo.\n\nHo comunque avviato lo scaricamento della copia ${nome}. Non chiudere questa schermata prima di averla trovata nella cartella Download.`, 'Ho capito', null);
    return;
  } finally {
    $('salva').disabled = false;
  }

  const nome = scaricaCopia(testo);
  filtro = null;
  $('cerca').value = '';
  usaTesto(testo);
  await esciDaModifica();
  mostraEsito(`Salvato: ${riassunto(rubrica)}.`, `Copia nella cartella Download: ${nome}`);
}

$('modifica').onclick = () => apriModifica();
$('incolla').onclick = () => apriModifica();
$('indietro').onclick = chiediUscita;
$('salva').onclick = salva;
$('riprova').onclick = () => location.reload();

// ---------- Ripristina ----------

for (const bottone of document.querySelectorAll('.ripristina')) {
  bottone.onclick = () => {
    sceltaFileAperta = true;
    $('file').value = '';
    $('file').click();
  };
}
$('file').oncancel = () => { sceltaFileAperta = false; };
$('file').onchange = async () => {
  try {
    const [file] = $('file').files;
    if (file) await ripristina(file);
  } finally {
    sceltaFileAperta = false;
  }
};

async function ripristina(file) {
  let testo;
  try {
    if (file.size > DIMENSIONE_MASSIMA) throw new Error('File troppo grande');
    testo = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    if (testo.includes('\0')) throw new Error('Non è un testo');
  } catch (errore) {
    console.error(errore);
    await chiedi(`“${file.name}” non è una copia della rubrica. Non ho cambiato nulla.`, 'Va bene', null);
    return;
  }
  if (testo.trim() === '') {
    await chiedi(`“${file.name}” è vuoto. Non ho cambiato nulla.`, 'Va bene', null);
    return;
  }

  const nuova = leggi(testo);
  const { dubbie } = nuova.conteggi;
  const frasi = [`“${file.name}” contiene ${riassunto(nuova)}${dubbie ? ` e ${conta(dubbie, 'riga', 'righe')} da controllare` : ''}.`];
  if (nuova.conteggi.voci === 0) frasi.push('Attenzione: non sembra una copia della rubrica.');
  if (testoSalvato.trim() !== '') {
    frasi.push(`Sostituirà la rubrica che hai ora (${contaVoci(rubrica.conteggi.voci)}).`);
  }
  if (modificato()) frasi.push('Perderai anche le modifiche non salvate.');
  if (!await chiedi(frasi.join('\n\n'), 'Ripristina')) return;

  try {
    await scriviTesto(testo);
  } catch (errore) {
    console.error(errore);
    await chiedi('Non sono riuscito a salvare la copia nell’app. Riprova.', 'Va bene', null);
    return;
  }
  filtro = null;
  $('cerca').value = '';
  usaTesto(testo);
  if (vista === 'modifica') await esciDaModifica(); else mostraRubrica();
  mostraEsito(`Ripristinato: ${riassunto(rubrica)}.`, `Dalla copia ${file.name}`);
}

// ---------- Senza internet e aggiornamenti ----------

const serviceWorker = navigator.serviceWorker;

async function controllaOffline() {
  const pronto = Boolean((await serviceWorker?.getRegistration())?.active);
  $('offline').textContent = pronto ? 'Pronta per l’uso senza internet' : 'Non ancora pronta per l’uso senza internet';
}

// La versione nuova entra in uso quando l'app non è davanti agli occhi, mai mentre
// si legge un numero, si scrive o si sceglie un file.
function forseAggiorna() {
  if (versioneNuova && document.hidden && vista !== 'modifica' && !sceltaFileAperta && !$('domanda').open) {
    versioneNuova = false;
    location.reload();
  }
}

if (serviceWorker) {
  if (serviceWorker.controller) {
    serviceWorker.addEventListener('controllerchange', () => {
      versioneNuova = true;
      forseAggiorna();
    });
  }
  serviceWorker.register('./sw.js').catch((errore) => console.error(errore));
  serviceWorker.ready.then(controllaOffline);
}

document.addEventListener('visibilitychange', async () => {
  if (document.hidden) {
    nascostaDa = Date.now();
    forseAggiorna();
    return;
  }
  serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {});
  if (vista === 'modifica' || sceltaFileAperta || $('domanda').open) return;
  await ricarica();
  // Riaprendo dopo un po' si riparte dall'elenco completo, non dall'ultima ricerca.
  if (vista === 'elenco' && Date.now() - nascostaDa > PAUSA_LUNGA && (filtro !== null || $('cerca').value !== '')) {
    scegliReparto(null);
  }
});

if (history.state?.modifica) history.replaceState(null, '');
ricarica();
