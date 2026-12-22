import test from 'node:test';
import assert from 'node:assert/strict';
import { leggi, cerca, righe, nomeCopia } from '../docs/rubrica.js';
import { notaRegolare } from './nota-inventata.mjs';

const elementi = (r) => r.gruppi.flatMap((g) => g.elementi);
const sola = (riga) => {
  const r = leggi(riga);
  const e = elementi(r)[0];
  if (!e) return r.conteggi.intestazioni ? `reparto|${r.gruppi[0].nome}` : 'vuota';
  return e.tipo === 'voce' ? `voce|${e.numero}|${e.descrizione}` : 'dubbia';
};
const numeri = (gruppi) => gruppi.flatMap((g) => g.elementi.map((e) => e.numero ?? e.testo));

function nullaPerso(testo) {
  const r = leggi(testo);
  const piene = righe(testo).filter((x) => x.replace(/[\s\u200B\uFEFF]/g, '') !== '');
  const c = r.conteggi;
  assert.equal(c.righe, piene.length);
  assert.equal(c.intestazioni + c.voci + c.dubbie, piene.length);
  assert.equal(elementi(r).length, c.voci + c.dubbie);
  for (const e of elementi(r)) assert.equal(e.testo, righe(testo)[e.riga - 1].trim());
  return r;
}

test('esempio della richiesta', () => {
  const r = nullaPerso(`Reparto
- 1001 giallo 3-16
- 1002 verde 17-26
- 1003 trasversale

Sala gessi
- 1011 ambu 1
- 1012 ambu 2`);
  assert.deepEqual(r.gruppi.map((g) => [g.nome, g.elementi.map((e) => [e.numero, e.descrizione])]), [
    ['Reparto', [['1001', 'giallo 3-16'], ['1002', 'verde 17-26'], ['1003', 'trasversale']]],
    ['Sala gessi', [['1011', 'ambu 1'], ['1012', 'ambu 2']]],
  ]);
  assert.equal(r.conteggi.dubbie, 0);
});

test('nota grande: 96 voci in 16 reparti, tutte certe', () => {
  const nota = notaRegolare();
  const r = nullaPerso(nota.testo);
  assert.ok(nota.voci >= 80);
  assert.equal(r.conteggi.voci, nota.voci);
  assert.equal(r.conteggi.reparti, nota.reparti);
  assert.equal(r.conteggi.dubbie, 0);
  assert.equal(new Set(elementi(r).map((e) => e.numero)).size, nota.voci);
});

const CASI = {
  // segni di elenco e spazi
  '-1001 giallo': 'voce|1001|giallo',
  '   -   1001    giallo   3-16  ': 'voce|1001|giallo 3-16',
  '\t–\t1001\tgiallo': 'voce|1001|giallo',
  '— 1001 giallo': 'voce|1001|giallo',
  '• 1001 giallo': 'voce|1001|giallo',
  '•1001 giallo': 'voce|1001|giallo',
  '* 1001 giallo': 'voce|1001|giallo',
  '+ 1001 giallo': 'voce|1001|giallo',
  '· 1001 giallo': 'voce|1001|giallo',
  '▪ 1001 giallo': 'voce|1001|giallo',
  '☐ 1001 giallo': 'voce|1001|giallo',
  '- [ ] 1001 giallo': 'voce|1001|giallo',
  '[x] 1001 giallo': 'voce|1001|giallo',
  '\u00A0-\u00A01001\u00A0giallo': 'voce|1001|giallo',
  '\uFEFF- 1001\u200B giallo': 'voce|1001|giallo',
  // separatori
  '- 1001: giallo': 'voce|1001|giallo',
  '- 1001 – giallo': 'voce|1001|giallo',
  '1001 - giallo': 'voce|1001|giallo',
  '- 1001 (giallo)': 'voce|1001|(giallo)',
  '- 1001 2° piano': 'voce|1001|2° piano',
  '- 1001 stanza 214': 'voce|1001|stanza 214',
  '- +390000001001 esterno': 'voce|+390000001001|esterno',
  // più numeri, nessun numero
  '- 1001/1002/1003: giallo': 'voce|1001/1002/1003|giallo',
  '- 1001/02 giallo': 'voce|1001/02|giallo',
  '- 1001 e 1002 giallo': 'voce|1001 e 1002|giallo',
  '1001/1002 - giallo': 'voce|1001/1002|giallo',
  '- giallo 3-16': 'voce||giallo 3-16',
  '- 2° piano': 'voce||2° piano',
  '- 1001 1002': 'dubbia',
  '- 1001 1002giallo': 'dubbia',
  '- 1001 10 02 giallo': 'dubbia',
  // reparti
  'Sala gessi:': 'reparto|Sala gessi',
  '  Unità   azzurra ': 'reparto|Unità azzurra',
  'Day-hospital': 'reparto|Day-hospital',
  '3° piano': 'reparto|3° piano',
  '10° piano': 'reparto|10° piano',
  'Sala 12': 'reparto|Sala 12',
  'Ambulatorio 1950:': 'reparto|Ambulatorio 1950',
  // incerte: mostrate per intero, mai indovinate
  '1004 rosso': 'dubbia',
  'giallo 1001': 'dubbia',
  '- giallo 1001': 'dubbia',
  '- verde': 'voce||verde',
  '- 1003': 'dubbia',
  '1003': 'dubbia',
  '- 10 11 giallo': 'dubbia',
  '- 1001 1002 giallo': 'voce|1001 1002|giallo',
  '- 1001/1002 giallo': 'voce|1001/1002|giallo',
  '- 1001 / 1002 giallo': 'voce|1001 / 1002|giallo',
  '- 1001-1002 giallo': 'voce|1001-1002|giallo',
  '- 1001 - 1002 giallo': 'voce|1001 - 1002|giallo',
  '- 1001, 1002 giallo': 'voce|1001, 1002|giallo',
  '- 1001 giallo / 1002 verde': 'voce|1001|giallo / 1002 verde',
  '- 1001 giallo - 1002 verde': 'voce|1001|giallo - 1002 verde',
  '- 1001 3-16': 'dubbia',
  '- 10.01 giallo': 'dubbia',
  '- 1O01 giallo': 'dubbia',
  '- 1001giallo': 'dubbia',
  '- 12 giallo': 'dubbia',
  '- ?1001 giallo': 'dubbia',
  '*1001 giallo': 'dubbia',
  '1. 1001 giallo': 'dubbia',
  'Sala gessi - piano nuovo': 'reparto|Sala gessi - piano nuovo',
  '-': 'dubbia',
  '-----': 'dubbia',
  '***': 'dubbia',
  '😀': 'dubbia',
  // vuote
  '': 'vuota',
  ' \t\u00A0 ': 'vuota',
  '\u200B': 'vuota',
};
for (const [riga, atteso] of Object.entries(CASI)) {
  test(`riga ${JSON.stringify(riga)} → ${atteso}`, () => assert.equal(sola(riga), atteso));
}

test('80+ voci mescolate a tutte le righe irregolari: nessuna riga persa', () => {
  const buone = notaRegolare().testo.split('\n');
  const strane = Object.keys(CASI);
  const miste = buone.flatMap((r, i) => (i % 2 ? [r, strane[(i >> 1) % strane.length]] : [r]));
  for (const acapo of ['\n', '\r\n', '\r']) {
    const r = nullaPerso([...miste, ...strane].join(acapo));
    assert.ok(r.conteggi.voci >= 96);
    assert.ok(r.conteggi.dubbie >= 15);
  }
});

test('righe casuali: ogni riga non vuota viene classificata', () => {
  const pezzi = ['-', '–', '•', '*', ' ', '  ', '\t', '1001', '10', '2', 'giallo', 'è', ':', '/', '.', '(', '°', '😀', '+', '[ ]'];
  let seme = 7;
  const caso = (n) => (seme = (seme * 48271) % 2147483647) % n;
  const testo = Array.from({ length: 20000 }, () =>
    Array.from({ length: caso(7) }, () => pezzi[caso(pezzi.length)]).join('')).join('\n');
  const r = nullaPerso(testo);
  // Una voce riporta per intero numero e descrizione: nessuna cifra della riga sparisce.
  for (const e of elementi(r)) {
    if (e.tipo !== 'voce') continue;
    assert.equal((e.numero + e.descrizione).replace(/\D/g, ''), e.testo.replace(/\D/g, ''));
  }
});

test('dopo un possibile reparto le voci non finiscono sotto quello di prima', () => {
  const r = nullaPerso('Reparto\n- 1001 giallo\nSala gessi 1999\n- 1011 ambu 1\nCucina\n- 1021 cuoco');
  assert.deepEqual(r.gruppi.map((g) => [g.id, g.elementi.length]), [['reparto', 1], [null, 2], ['cucina', 1]]);
  assert.deepEqual(numeri(cerca(r.gruppi, 'gessi ambu')), ['1011']);
});

test('voci prima del primo reparto e reparti ripetuti', () => {
  const r = nullaPerso('- 1001 giallo\nUnità\n- 1002 verde\nCucina\n- 1003 cuoco\nUNITA\n- 1004 rosso');
  assert.deepEqual(r.gruppi.map((g) => [g.nome, g.elementi.map((e) => e.numero)]), [
    ['Senza reparto', ['1001']], ['Unità', ['1002', '1004']], ['Cucina', ['1003']]]);
});

test('ricerca', () => {
  const { gruppi } = leggi(`${notaRegolare().testo}\nCorridoio\n1999 senza trattino`);
  const c = (d) => numeri(cerca(gruppi, d));
  assert.deepEqual(c('gessi 2'), ['1012', '1015']); // verde 17-26 (26) e ambu 2
  assert.deepEqual(c('gessi ambu 2'), ['1015']);
  assert.deepEqual(c('2 AMBU gessi'), ['1015']);
  assert.deepEqual(c('1015'), ['1015']);
  assert.deepEqual(c('101'), ['1011', '1012', '1013', '1014', '1015', '1016', '1101']);
  assert.deepEqual(c('perche caposala'), c('PERCHÉ Caposala'));
  assert.equal(c('unita').length, 6);
  assert.deepEqual(c('1999'), ['1999 senza trattino']);
  assert.deepEqual(c('zzz'), []);
  const multipla = leggi('Cucina\n- 1001/1002 cuoco\n- dispensa').gruppi;
  assert.deepEqual(numeri(cerca(multipla, '1002')), ['1001/1002']);
  assert.deepEqual(numeri(cerca(multipla, 'dispensa')), ['']);
  assert.equal(c('  ').length, 97);
  assert.equal(c('3–16').length, 16);
});

test('nome della copia', () => {
  assert.equal(nomeCopia(new Date(2026, 0, 31, 9, 30)), 'rubrica-2026-01-31-0930.txt');
});
