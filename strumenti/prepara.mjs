// Scrive in sw.js le impronte dei file dell'app. Va eseguito prima di ogni pubblicazione:
// un file cambiato dà una versione nuova, che i telefoni scaricano da soli.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function swAggiornato(cartella) {
  const nomi = readdirSync(cartella, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && f.name !== 'sw.js' && !f.name.startsWith('.'))
    .map((f) => join(f.parentPath, f.name).slice(cartella.length).replace(/^[\\/]/, '').replaceAll('\\', '/'))
    .sort();
  const impronte = nomi.map((nome) => {
    const sha = createHash('sha256').update(readFileSync(join(cartella, nome))).digest('base64');
    return [nome === 'index.html' ? './' : nome, `sha256-${sha}`];
  });
  const versione = createHash('sha256').update(JSON.stringify(impronte)).digest('hex').slice(0, 12);
  const blocco = `// <file>\nconst VERSIONE = '${versione}';\nconst FILE = ${JSON.stringify(Object.fromEntries(impronte), null, 2)};\n// </file>`;
  return readFileSync(join(cartella, 'sw.js'), 'utf8').replace(/\/\/ <file>[\s\S]*\/\/ <\/file>/, () => blocco);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cartella = process.argv[2] ?? fileURLToPath(new URL('../docs', import.meta.url));
  writeFileSync(join(cartella, 'sw.js'), swAggiornato(cartella));
}
