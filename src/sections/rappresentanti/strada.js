/* Il lavoratore che conosce le strade, visto dalla pagina: ogni domanda torna come una promessa. */
let operaio = null, n = 0, aperte = new Map(), zona = null, strade = null, indirizzi = null;
const dove = (f) => new URL(`strade/${f}`, document.baseURI).href;

function chiedi(cosa, dati) {
  if (!operaio) {
    operaio = new Worker(new URL("./lavoratore.js", import.meta.url), { type: "module" });
    operaio.onmessage = ({ data }) => { const a = aperte.get(data.n); aperte.delete(data.n); if (data.errore) a?.no(new Error(data.errore)); else a?.si(data.esito); };
    operaio.onerror = () => { for (const a of aperte.values()) a.no(new Error("Il calcolo delle strade si è fermato. Ricarica la pagina.")); spegni(); };
  }
  n += 1; const mio = n;
  return new Promise((si, no) => { aperte.set(mio, { si, no }); operaio.postMessage({ n: mio, cosa, dati }); });
}
export function spegni() { operaio?.terminate(); operaio = null; aperte = new Map(); zona = strade = indirizzi = null; }

function cambia(z) { if (zona !== z) { zona = z; strade = indirizzi = null; } }
const riprovabile = (p, azzera) => { p.catch(azzera); return p; };
/** Carica le strade di una zona (una volta sola). */
export const serveStrade = (z) => { cambia(z); return (strade ??= riprovabile(chiedi("zona", { strade: dove(`${z}.strade.gz`) }), () => { strade = null; })); };
export const serveIndirizzi = (z) => { cambia(z); return (indirizzi ??= riprovabile(chiedi("zona", { indirizzi: dove(`${z}.indirizzi.gz`) }), () => { indirizzi = null; })); };
export const trova = (lista) => chiedi("trova", lista);
export const clienti = (partenza, lista) => chiedi("clienti", { partenza, clienti: lista });
export const giornata = (x) => chiedi("giornata", x);
export const settimana = (x) => chiedi("settimana", x);
export const inPiu = (x) => chiedi("inPiu", x);
