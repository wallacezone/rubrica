import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { swAggiornato } from '../strumenti/prepara.mjs';

const docs = fileURLToPath(new URL('../docs', import.meta.url));

test('sw.js descrive i file attuali (altrimenti: npm run prepara)', () => {
  assert.equal(readFileSync(`${docs}/sw.js`, 'utf8'), swAggiornato(docs));
});

test('nessuna risorsa da altri siti e nessun percorso che parte dalla radice', () => {
  for (const nome of readdirSync(docs).filter((n) => /\.(html|css|js|webmanifest)$/.test(n))) {
    const testo = readFileSync(`${docs}/${nome}`, 'utf8');
    assert.doesNotMatch(testo, /https?:\/\/|(?:src|href)="\/|url\(/, nome);
  }
});
