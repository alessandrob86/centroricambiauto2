import * as api from "./api.js";

/* I comandi della barra dell'ordine (nuovo, titolo, invio, copia, annulla…),
   uguali per filtri e lubrificanti. Dopo ogni comando si rilegge quello che serve.
   `prezziLub()` dà i prezzi al pezzo da fissare all'invio (solo lubrificanti). */
export function azioniOrdine({ fornitore, ordine, apri, ricaricaElenco, rileggi, avvisa, prezziLub }) {
  const fai = async (lavoro, fatto) => {
    try {
      const r = await lavoro();
      if (fatto) avvisa(fatto);
      return r;
    } catch (e) {
      avvisa(e.message, true);
      return undefined;
    }
  };
  const tutto = () => Promise.all([rileggi(), ricaricaElenco()]);
  return {
    apri,
    aggiorna: () => fai(tutto, "Aggiornato."),
    crea: (titolo) => fai(async () => {
      const o = await api.nuovoOrdine(fornitore.id, titolo);
      await ricaricaElenco();
      apri(o.id);
    }, "Nuovo ordine creato."),
    rinomina: (titolo) => fai(async () => { await api.rinominaOrdine(ordine.id, titolo); await tutto(); }, "Nome aggiornato."),
    invia: () => fai(async () => { await api.invia(ordine.id, prezziLub ? prezziLub() : {}); await tutto(); }, "Ordine segnato come inviato."),
    riapri: () => fai(async () => { await api.riapri(ordine.id); await tutto(); }, "Ordine riaperto: è tornato in bozza."),
    duplica: () => fai(async () => {
      const id = await api.duplica(ordine.id, null);
      await ricaricaElenco();
      apri(id);
    }, "Ordine duplicato come nuova bozza."),
    annulla: () => fai(async () => { await api.annullaOrdine(ordine.id); await tutto(); }, "Ordine annullato."),
    elimina: () => fai(async () => {
      await api.eliminaOrdine(ordine.id);
      await ricaricaElenco();
      apri(null);
    }, "Ordine eliminato."),
  };
}
