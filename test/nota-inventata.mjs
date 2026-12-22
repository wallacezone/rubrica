// Nota di prova: reparti e numeri sono inventati (1001-1999).
const REPARTI = ['Reparto', 'Sala gessi', 'Unità azzurra', 'Day-hospital', 'Ambulatori nord',
  'Magazzino', '2° piano', 'Accettazione', 'Laboratorio prove', 'Cucina', 'Perché no',
  'Sala riunioni', 'Officina', 'Portineria finta', 'Archivio', 'Deposito letti'];
const NOMI = ['giallo 3-16', 'verde 17-26', 'trasversale', 'ambu 1', 'ambu 2', 'caposala'];

export function notaRegolare() {
  const uscita = [];
  let voci = 0;
  REPARTI.forEach((reparto, r) => {
    uscita.push(reparto);
    NOMI.forEach((nome, n) => {
      uscita.push(`- ${1001 + r * 10 + n} ${nome}`);
      voci += 1;
    });
    uscita.push('');
  });
  return { testo: uscita.join('\n'), reparti: REPARTI.length, voci };
}
