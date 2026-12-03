import * as api from "./api.js";

/* Memoria dei riquadri: i cataloghi si leggono una volta e valgono dieci
   minuti, così aprire e chiudere la propria pagina non richiama ogni volta il
   database. La pagina Ricambi invece legge sempre da capo, e quando un manager
   cambia qualcosa chiama `dimentica`. */
const DURATA = 10 * 60 * 1000;
const memoria = new Map();

function unaVolta(chiave, leggi) {
  const c = memoria.get(chiave);
  if (c && Date.now() - c.quando < DURATA) return c.promessa;
  const promessa = leggi().catch((e) => { memoria.delete(chiave); throw e; });
  memoria.set(chiave, { promessa, quando: Date.now() });
  return promessa;
}

export const lampadeVeloci = () => unaVolta("lampade", api.caricaLampade);

export const catalogoVeloce = (codice) => unaVolta(`famiglia:${codice}`, async () => {
  const [famiglie, articoli] = await Promise.all([api.caricaFamiglie(), api.caricaArticoli(codice)]);
  const famiglia = famiglie.find((f) => f.codice === codice);
  if (!famiglia) throw new Error("Questo catalogo non c'è.");
  return { famiglia, articoli };
});

export const dimentica = () => memoria.clear();
