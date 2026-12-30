import { motore } from "./motore.js";

/* Il lavoratore: scarica i file della zona dal nostro sito e fa i conti fuori dallo schermo. */
const m = motore();
async function apri(url) {
  const r = await fetch(url); if (!r.ok) throw new Error("Non riesco a caricare la mappa delle strade.");
  const b = await r.arrayBuffer(), u = new Uint8Array(b);
  /* certi server aprono da soli i file compressi: si guarda com'è arrivato */
  if (u[0] !== 0x1f || u[1] !== 0x8b) return b;
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}
const fatti = {
  async zona({ strade, indirizzi }) {
    const [s, i] = await Promise.all([strade && apri(strade), indirizzi && apri(indirizzi)]);
    m.carica(s ?? null, i ? new TextDecoder().decode(i) : null);
  },
  trova: (l) => m.trova(l),
  clienti: ({ partenza, clienti }) => m.clienti(partenza, clienti),
  giornata: (x) => m.giornata(x), settimana: (x) => m.settimana(x), inPiu: (x) => m.inPiu(x),
};
let fila = Promise.resolve();
self.onmessage = ({ data: { n, cosa, dati } }) => {
  fila = fila.then(async () => {
    try { self.postMessage({ n, esito: await fatti[cosa](dati) }); } catch (e) { self.postMessage({ n, errore: e?.message ?? "errore" }); }
  });
};
