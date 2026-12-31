/* ============================================================
   LA GRIGLIA DELLA PROPRIA PAGINA — solo conti, niente schermo.

   Dodici colonne e righe da 40 punti: ogni riquadro occupa un rettangolo
   preciso {x, y, w, h} e non ne esce mai. Si dispongono «per gravità»: si
   mettono in ordine e ognuno sale finché non tocca chi ha sopra. Così non
   restano buchi e due riquadri non si coprono mai, comunque li si tiri.

   Dove si salva: in `config.g` del riquadro (schermo grande) e `config.m`
   (schermo medio). La vecchia misura («2x1») resta scritta accanto: serve a
   chi non ha ancora toccato niente.
   ============================================================ */
export const COLONNE = { grande: 12, medio: 6 };
export const RIGA = 40, SPAZIO = 14, PASSO = RIGA + SPAZIO;
export const MINIMO = { w: 2, h: 3 }, MASSIMO_H = 24;

const DA_TAGLIA = { "1x1": [3, 5], "2x1": [6, 5], "4x1": [12, 5], "2x2": [6, 10], "3x2": [9, 10] };
const intero = (n, min, max) => Math.min(max, Math.max(min, Math.round(Number(n))));
const valido = (g) => g && ["x", "y", "w", "h"].every((k) => Number.isFinite(Number(g[k])));

/** Una misura entro i limiti del riquadro e della griglia. */
export function limita({ x = 0, y = 0, w, h }, colonne, minimo = MINIMO) {
  const largo = intero(w, Math.min(minimo.w, colonne), colonne);
  return { x: intero(x, 0, colonne - largo), y: Math.max(0, Math.round(y)), w: largo, h: intero(h, minimo.h, MASSIMO_H) };
}

const accanto = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w;
export const siToccano = (a, b) => accanto(a, b) && a.y < b.y + b.h && b.y < a.y + a.h;
const inOrdine = (a, b) => a.y - b.y || a.x - b.x;

/** Fa cadere i riquadri nell'ordine dato: ognuno si ferma sotto chi ha già sopra. */
function cadi(lista) {
  const fatti = [];
  for (const r of lista) fatti.push({ ...r, y: fatti.reduce((y, f) => (accanto(r, f) ? Math.max(y, f.y + f.h) : y), 0) });
  return fatti;
}

/** La disposizione senza buchi né sovrapposizioni. */
export const sistema = (lista) => cadi([...lista].sort(inOrdine));

/** Il primo posto libero più in alto per un riquadro nuovo. */
export function posto(lista, { w, h }, colonne) {
  let meglio = { x: 0, y: Infinity };
  for (let x = 0; x + w <= colonne; x += 1) {
    const y = lista.reduce((v, f) => (accanto({ x, w }, f) ? Math.max(v, f.y + f.h) : v), 0);
    if (y < meglio.y) meglio = { x, y };
  }
  return { ...meglio, w, h };
}

/** Sposta un riquadro: gli altri si chiudono dove stava e si aprono dove arriva.
 *  Passa davanti a chi ha sotto quando ne ha superato la metà. */
export function muovi(lista, codice, x, y, colonne) {
  const suo = lista.find((r) => r.codice === codice);
  if (!suo) return lista;
  const altri = sistema(lista.filter((r) => r.codice !== codice));
  const nuovo = { ...suo, ...limita({ ...suo, x, y }, colonne, { w: 1, h: 1 }) };
  const dove = altri.findIndex((r) => (accanto(nuovo, r) ? r.y + r.h / 2 > nuovo.y : r.y > nuovo.y || (r.y === nuovo.y && r.x > nuovo.x)));
  const fila = [...altri];
  fila.splice(dove < 0 ? altri.length : dove, 0, nuovo);
  return cadi(fila);
}

/** Cambia grandezza: il riquadro resta al suo posto, gli altri gli fanno spazio. */
export function allarga(lista, codice, w, h, colonne, minimo = MINIMO) {
  return sistema(lista.map((r) => (r.codice === codice ? { ...r, ...limita({ x: r.x, y: r.y, w: Math.min(w, colonne - r.x), h }, colonne, minimo) } : r)));
}

/** Dai riquadri salvati alla disposizione da disegnare. Chi non ha ancora una
 *  misura sua parte da quella vecchia e prende il primo posto libero. */
export function disponi(riquadri, formato = "grande", minimi = {}) {
  const colonne = COLONNE[formato], chiave = formato === "grande" ? "g" : "m";
  const minimo = (r) => minimi[r.codice] ?? MINIMO;
  const suoi = [], senza = [];
  for (const r of riquadri) {
    const g = r.config?.[chiave];
    if (valido(g)) suoi.push({ codice: r.codice, ...limita(g, colonne, minimo(r)) });
    else senza.push(r);
  }
  let lista = sistema(suoi);
  /* Sullo schermo medio, chi ha una misura solo per il grande la porta con sé, in proporzione. */
  const ordinati = formato === "medio"
    ? [...senza].sort((a, b) => (valido(a.config?.g) && valido(b.config?.g) ? inOrdine(a.config.g, b.config.g) : 0)) : senza;
  for (const r of ordinati) {
    const [w0, h0] = valido(r.config?.g) ? [Number(r.config.g.w), Number(r.config.g.h)] : DA_TAGLIA[r.taglia] ?? DA_TAGLIA["1x1"];
    const w = formato === "medio" ? (w0 <= 4 ? 3 : 6) : w0;
    lista = [...lista, { codice: r.codice, ...posto(lista, limita({ w, h: h0 }, colonne, minimo(r)), colonne) }];
  }
  return sistema(lista);
}

/** Scrive la disposizione nei riquadri, pronta da salvare. L'ordine segue la pagina. */
export function scrivi(riquadri, lista, formato = "grande") {
  const chiave = formato === "grande" ? "g" : "m";
  const di = new Map(lista.map(({ codice, x, y, w, h }) => [codice, { x, y, w, h }]));
  const fila = lista.map((r) => r.codice);
  const nuovi = riquadri.map((r) => (di.has(r.codice) ? { ...r, config: { ...(r.config ?? {}), [chiave]: di.get(r.codice) } } : r));
  const indice = (r) => { const i = fila.indexOf(r.codice); return i < 0 ? 1e6 : i; };
  return nuovi.sort((a, b) => indice(a) - indice(b));
}

/** Quanto è alta la griglia, in punti. */
export const altezza = (lista) => { const righe = lista.reduce((n, r) => Math.max(n, r.y + r.h), 0); return righe ? righe * PASSO - SPAZIO : 0; };

/** Da celle a punti: dove disegnare un riquadro in una griglia larga `largo`. */
export function rettangolo({ x, y, w, h }, largo, colonne) {
  const passo = (largo + SPAZIO) / colonne;
  return { left: x * passo, top: y * PASSO, width: w * passo - SPAZIO, height: h * PASSO - SPAZIO };
}
