/* Quando un giorno salta: dove finiscono i suoi giri. Senza React e senza rete.
   `giorni`: tutti i giorni in fila, anche di settimane diverse: { data, visite, buono, assente }.
   `visite` sono quelle ancora da fare; `buono`: quel giorno si gira e non è ancora cominciato. */

/** Tutto scivola in avanti: ogni giro prende il posto di quello dopo, finché si trova un giorno libero. */
export function inAvanti(giorni) {
  const mosse = [], coda = [], ultimo = giorni.findLastIndex((g) => g.assente);
  for (const [i, g] of giorni.entries()) {
    if (g.assente) { if (g.visite) coda.push(g.data); continue; }
    if (!coda.length) { if (i > ultimo) break; continue; }
    if (!g.buono) continue;
    if (g.visite) coda.push(g.data);
    mosse.push({ da: coda.shift(), a: g.data });
  }
  return { mosse, restano: coda };
}

/** In coda: i giri che saltano vanno dopo l'ultimo già pronto, e gli altri non si toccano. */
export function inCoda(giorni) {
  const coda = giorni.filter((g) => g.assente && g.visite).map((g) => g.data), ultimo = giorni.findLastIndex((g) => g.assente || g.visite), mosse = [];
  for (const g of giorni.slice(ultimo + 1)) { if (!coda.length) break; if (g.buono) mosse.push({ da: coda.shift(), a: g.data }); }
  return { mosse, restano: coda };
}
