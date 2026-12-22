# Rubrica

Rubrica telefonica personale: app web installabile che funziona senza internet.
I numeri si incollano nell'app e restano sul telefono. **In questo repository non ci sono e non
devono esserci numeri veri**: esempi e test usano solo numeri inventati.

- `docs/` è l'app pubblicata (GitHub Pages, ramo `main`, cartella `/docs`).
- `strumenti/prepara.mjs` aggiorna l'elenco dei file in `docs/sw.js`.
- `test/` contiene le prove.

## Pubblicare una versione nuova

```
npm run prepara
npm test
npm run test:browser   # richiede Playwright
```

Poi commit e push su `main`. I telefoni si aggiornano da soli e i numeri non vengono toccati.
Senza `npm run prepara` l'app installata non si aggiorna; `npm test` lo segnala.

## Formato del testo

```
Reparto
- 1001 giallo 3-16
- 1002 verde 17-26
```

Una voce può avere più numeri (`- 1001/1002 giallo`) o nessuno (`- verde`). Un reparto il cui nome contiene un numero lungo si scrive con i due punti finali: `Ambulatorio 1950:`.
