// Tiene sul telefono i file dell'app. Non legge e non tocca i numeri, che stanno in IndexedDB.
// L'elenco qui sotto è scritto da strumenti/prepara.mjs: non modificarlo a mano.
// <file>
const VERSIONE = 'a4a9977949f2';
const FILE = {
  "app.js": "sha256-JyAxaAxfyACh6Yxgh62CcMHwkIm5fWqA40ddr0vYjB0=",
  "icone/icona-192.png": "sha256-mUmgwb3ClQ5Usp/+dZRHEjHbsHfCFgX9purjpmGgfeg=",
  "icone/icona-512.png": "sha256-y6D1WcOH0mJtBF5O4HLAed7ednJ5CGLU5lRfdn7bzcU=",
  "icone/icona-maskable-512.png": "sha256-GO0okWopdRPKI0YA7jcp9n/672sZE0jdkeS7A8PSX/o=",
  "./": "sha256-5tMUA97gQrrVER9LeETCUJ5QmF2/1bx5h3cS5BxrIM8=",
  "manifest.webmanifest": "sha256-z5XwOixHMYETDw6UVB1Kw4jJDqNHZDgfhGXr+XkUL6A=",
  "memoria.js": "sha256-iMM/WnUFhYnHHyRHBXE5ZXq02Q5ZOohKdxMm7c0xt4A=",
  "rubrica.js": "sha256-0zjIjNvw2h2qhbY6yZ1lE4J+SKDpa1Hw3LxCUVp/fhM=",
  "style.css": "sha256-N9OlkunQ5g3gFJjzgfwKWnpCOIqllYNj9VNFYiMpQiA="
};
// </file>

const PREFISSO = 'rubrica-app-';
const CACHE = PREFISSO + VERSIONE;

self.addEventListener('install', (evento) => {
  // Con "integrity" l'installazione riesce solo se ogni file è quello di questa versione:
  // altrimenti resta in uso quella vecchia, completa. "reload" salta la cache HTTP.
  const richieste = Object.entries(FILE).map(([percorso, integrity]) =>
    new Request(percorso, { integrity, cache: 'reload' }));
  evento.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(richieste))
      .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (evento) => {
  // Le cache appartengono a tutto il dominio: si eliminano solo quelle di questa app.
  evento.waitUntil(
    caches.keys()
      .then((nomi) => Promise.all(nomi
        .filter((nome) => nome.startsWith(PREFISSO) && nome !== CACHE)
        .map((nome) => caches.delete(nome))))
      .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (evento) => {
  const { request } = evento;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const chiave = request.mode === 'navigate' ? './' : request;
  evento.respondWith(
    caches.open(CACHE)
      .then((cache) => cache.match(chiave, { ignoreSearch: true }))
      .then((risposta) => risposta ?? fetch(request)));
});
