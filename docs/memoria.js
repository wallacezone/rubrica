// Il testo della rubrica, in IndexedDB. L'origine è condivisa con gli altri siti dello
// stesso account GitHub Pages: il nome del database distingue questa app.
const DATABASE = 'rubrica-telefonica';
const ARCHIVIO = 'note';
const CHIAVE = 'testo';

function apri() {
  return new Promise((si, no) => {
    const richiesta = indexedDB.open(DATABASE, 1);
    richiesta.onupgradeneeded = () => richiesta.result.createObjectStore(ARCHIVIO);
    richiesta.onsuccess = () => si(richiesta.result);
    richiesta.onerror = () => no(richiesta.error);
  });
}

async function transazione(modo, lavoro) {
  const db = await apri();
  try {
    return await new Promise((si, no) => {
      // "strict": la scrittura è conclusa solo quando è arrivata al disco.
      const tx = db.transaction(ARCHIVIO, modo, { durability: 'strict' });
      const richiesta = lavoro(tx.objectStore(ARCHIVIO));
      tx.oncomplete = () => si(richiesta.result);
      tx.onabort = () => no(tx.error);
    });
  } finally {
    db.close();
  }
}

/** Il testo salvato, '' se non c'è. Un errore di lettura non viene scambiato per "vuoto". */
export async function leggiTesto() {
  return (await transazione('readonly', (a) => a.get(CHIAVE))) ?? '';
}

export async function scriviTesto(testo) {
  await transazione('readwrite', (a) => a.put(testo, CHIAVE));
  if ((await leggiTesto()) !== testo) throw new Error('Il testo riletto è diverso');
  // Chiede al browser di non eliminare i dati quando lo spazio scarseggia.
  navigator.storage?.persist?.().catch(() => {});
}
