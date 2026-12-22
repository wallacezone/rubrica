// Lettura del testo e ricerca. Nessun accesso alla pagina: si può provare con Node.

const INVISIBILI = /[\u00AD\u200B-\u200F\u2060\uFE0E\uFE0F\uFEFF]/g;
const TRATTINI = /[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g;

// "-" e i pallini valgono anche attaccati al testo; "*", "+", ">" e "[ ]" solo se
// seguiti da uno spazio, perché "*1001" o "+39..." possono far parte del numero.
const SEGNO = /^(?:[-•◦▪▫●○■□∙·‣⁃–☐☑☒✓✔]\s*|[*+>]\s+|\[[ xX]?\]\s*)/;

// Uno o più numeri, riportati come sono scritti: "1001", "1001/1002", "1001 - 1002",
// "1001 e 1002", "1001/02".
const NUMERI = String.raw`\+?\d{3,15}(?:(?:\s*[/,;+-]\s*|\s+(?:(?:e|o|oppure)\s+)?)\+?\d{3,15}(?!\d)|[/-]\d{1,2}(?!\d))*`;

// Numeri, eventuale separatore, descrizione.
const VOCE = new RegExp(String.raw`^(${NUMERI})(?:\s*[:;,.]\s+|\s+-\s+|\s+)(\S.*)$`, 'i');
const SOLO_NUMERI = new RegExp(`^${NUMERI}$`, 'i');
const NUMERI_E_TRATTINO = new RegExp(`^${NUMERI} - `, 'i');

// Una descrizione certa comincia con una lettera, una parentesi seguita da lettera
// o un ordinale ("2° piano"). Se comincia con altre cifre, potrebbero essere numero.
const DESCRIZIONE = /^(?:["'“‘(]?\p{L}|\d{1,2}[°ºª])/u;

const LETTERA = /\p{L}/u;

/** Righe del testo, con qualunque tipo di "a capo". */
export function righe(testo) {
  return testo.split(/\r\n|[\n\r\u2028\u2029]/);
}

/** Minuscole, senza accenti, spazi e trattini uniformi. */
export function semplifica(testo) {
  return testo
    .replace(INVISIBILI, '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(TRATTINI, '-')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function leggiVoce(testo) {
  const trovata = VOCE.exec(testo);
  if (trovata) {
    const [, numero, descrizione] = trovata;
    return DESCRIZIONE.test(descrizione)
      ? { numero, descrizione }
      : { motivo: 'non è chiaro dove finisce il numero' };
  }
  if (SOLO_NUMERI.test(testo)) return { motivo: 'manca la descrizione' };
  if (DESCRIZIONE.test(testo)) {
    // Una voce può non avere il numero; se però c'è, deve essere all'inizio.
    return /\d{3,}/.test(testo)
      ? { motivo: 'il numero non è all’inizio' }
      : { numero: '', descrizione: testo };
  }
  return { motivo: 'il numero non è chiaro' };
}

function interpreta(originale) {
  const pulita = originale
    .replace(INVISIBILI, '')
    .replace(TRATTINI, '-')
    .replace(/\s+/g, ' ')
    .trim();
  if (pulita === '') return { tipo: 'vuota' };

  let resto = pulita;
  while (SEGNO.test(resto)) resto = resto.replace(SEGNO, '');
  const conSegno = resto !== pulita;

  if (conSegno) {
    const voce = leggiVoce(resto);
    return voce.motivo ? { tipo: 'dubbia', ...voce } : { tipo: 'voce', ...voce };
  }

  // "1001 - giallo": manca il segno iniziale, ma il trattino separa numero e descrizione.
  if (NUMERI_E_TRATTINO.test(pulita)) {
    const voce = leggiVoce(pulita);
    if (!voce.motivo) return { tipo: 'voce', ...voce };
    return { tipo: 'dubbia', ...voce };
  }

  // I due punti finali dichiarano un reparto anche quando il nome sarebbe ambiguo.
  if (LETTERA.test(pulita) && /:$/.test(pulita)) {
    return { tipo: 'reparto', nome: pulita.replace(/[\s:]+$/, '') };
  }

  const iniziaConNumero = /^\+?\d{2,}(?![°ºª\d])/.test(pulita);
  if (iniziaConNumero || /\d{3,}/.test(pulita) || /\d[ ./]\d/.test(pulita)) {
    return {
      tipo: 'dubbia',
      motivo: 'c’è un numero ma manca il trattino',
      forseReparto: !iniziaConNumero,
    };
  }
  if (!LETTERA.test(pulita)) {
    return { tipo: 'dubbia', motivo: 'non è un reparto né un numero' };
  }
  return { tipo: 'reparto', nome: pulita };
}

/**
 * Legge tutta la nota. Ogni riga non vuota finisce in uno e un solo elenco:
 * reparti (righe di intestazione), voci o dubbie.
 *
 * gruppi: { id, nome, elementi, contesto } nell'ordine della nota. `id` è null quando il
 * reparto non è certo: `contesto` conserva allora le parole utili alla ricerca.
 */
export function leggi(testo) {
  const gruppi = [];
  const conteggi = { righe: 0, intestazioni: 0, voci: 0, dubbie: 0, reparti: 0 };
  const dubbie = [];
  let corrente = null;

  const apri = (id, nome, contesto = '') => {
    const uguale = id === null ? null : gruppi.find((g) => g.id === id);
    if (uguale) return uguale;
    const gruppo = { id, nome, contesto, elementi: [] };
    gruppi.push(gruppo);
    return gruppo;
  };

  righe(testo).forEach((originale, indice) => {
    const riga = interpreta(originale);
    if (riga.tipo === 'vuota') return;
    conteggi.righe += 1;

    if (riga.tipo === 'reparto') {
      conteggi.intestazioni += 1;
      corrente = apri(semplifica(riga.nome), riga.nome);
      return;
    }

    if (riga.forseReparto) {
      // Forse comincia un altro reparto: le voci che seguono non vanno attribuite
      // con sicurezza a quello di prima.
      const prima = corrente ? `${corrente.nome} ${corrente.contesto}` : '';
      corrente = apri(null, 'Reparto da controllare', `${prima} ${originale}`);
    }
    corrente ??= apri(null, 'Senza reparto');

    const elemento = { tipo: riga.tipo, riga: indice + 1, testo: originale.trim() };
    if (riga.tipo === 'voce') {
      elemento.numero = riga.numero;
      elemento.descrizione = riga.descrizione;
      conteggi.voci += 1;
    } else {
      elemento.motivo = riga.motivo;
      conteggi.dubbie += 1;
      dubbie.push(elemento);
    }
    const contenuto = riga.tipo === 'voce' ? `${riga.descrizione} ${riga.numero}` : originale;
    elemento.indice = semplifica(`${corrente.nome} ${corrente.contesto} ${contenuto}`);
    corrente.elementi.push(elemento);
  });

  conteggi.reparti = gruppi.filter((g) => g.id !== null).length;
  return { gruppi, dubbie, conteggi };
}

function filtra(gruppi, condizione) {
  return gruppi
    .map((g) => ({ ...g, elementi: g.elementi.filter(condizione) }))
    .filter((g) => g.elementi.length > 0);
}

/** Tutte le parole devono comparire in reparto, descrizione o numero. */
export function cerca(gruppi, domanda) {
  const parole = semplifica(domanda).split(' ').filter(Boolean);
  if (parole.length === 0) return gruppi;

  // In "gessi 2" il 2 è una parola, non una cifra qualunque dentro un numero interno.
  const mista = parole.some((p) => LETTERA.test(p));
  const esatte = filtra(gruppi, ({ indice }) => {
    const singole = indice.split(/[^\p{L}\p{N}]+/u);
    return parole.every((p) =>
      mista && /^\d{1,2}$/.test(p)
        ? singole.some((s) => s.startsWith(p) && !(s.length >= 3 && /^\d+$/.test(s)))
        : indice.includes(p));
  });
  if (esatte.length > 0) return esatte;
  return filtra(gruppi, ({ indice }) => parole.every((p) => indice.includes(p)));
}

/** rubrica-2026-01-31-0930.txt, con l'ora del telefono. */
export function nomeCopia(data) {
  const due = (n) => String(n).padStart(2, '0');
  const giorno = [data.getFullYear(), due(data.getMonth() + 1), due(data.getDate())].join('-');
  return `rubrica-${giorno}-${due(data.getHours())}${due(data.getMinutes())}.txt`;
}
