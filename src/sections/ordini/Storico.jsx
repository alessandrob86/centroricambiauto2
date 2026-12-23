import React from "react";
import { Icon } from "../../components/Icon.jsx";
import * as api from "./api.js";
import { Stato } from "./comuni.jsx";
import { euro, numero, dataBreve } from "./calcolo.js";

const { useState, useMemo } = React;

/* Lo storico: tutti gli ordini, di tutti i fornitori o di quello scelto.
   Gli inviati mostrano i conti del giorno dell'invio (fotografia); le bozze
   quelli di oggi. L'importo delle bozze dei lubrificanti si vede aprendole
   (serve il conto con le condizioni del marchio). */
export default function Storico({ fornitore, fornitori, tuttiOrdini, ricaricaElenco, avvisa, chiedi, vaiAllOrdine }) {
  const [tutti, setTutti] = useState(false);
  const [stato, setStato] = useState("");
  const [lavoro, setLavoro] = useState(null);
  const nomeDi = useMemo(() => new Map(fornitori.map((f) => [f.id, f])), [fornitori]);

  const elenco = useMemo(() => (tuttiOrdini ?? [])
    .filter((o) => (tutti || o.fornitore_id === fornitore.id) && (!stato || o.stato === stato)), [tuttiOrdini, tutti, fornitore.id, stato]);

  const duplica = async (o) => {
    setLavoro(o.id);
    try {
      const id = await api.duplica(o.id, null);
      const lista = await ricaricaElenco();
      avvisa("Ordine duplicato come nuova bozza.");
      const nuovo = lista.find((x) => x.id === id);
      if (nuovo) vaiAllOrdine(nuovo);
    } catch (e) { avvisa(e.message, true); } finally { setLavoro(null); }
  };
  const cancella = async (o) => {
    const ok = await chiedi({ titolo: "Eliminare questo ordine?", testo: `«${o.titolo}» verrà eliminato con tutte le sue quantità. Non sarà possibile recuperarlo.`, si: "Sì, elimina", rosso: true });
    if (!ok) return;
    setLavoro(o.id);
    try { await api.eliminaOrdine(o.id); await ricaricaElenco(); avvisa("Ordine eliminato."); }
    catch (e) { avvisa(e.message, true); } finally { setLavoro(null); }
  };

  return (
    <div className="ord-scheda" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div className="ord-filtri-barra">
        <div className="ord-segmenti" role="group" aria-label="Filtra per fornitore">
          <button type="button" className={!tutti ? "on" : ""} onClick={() => setTutti(false)}>Solo {fornitore.nome}</button>
          <button type="button" className={tutti ? "on" : ""} onClick={() => setTutti(true)}>Tutti i fornitori</button>
        </div>
        <select className="ord-campo" style={{ flex: "0 1 200px" }} value={stato} onChange={(e) => setStato(e.target.value)} aria-label="Stato">
          <option value="">Tutti gli stati</option>
          <option value="bozza">Bozze</option>
          <option value="inviato">Inviati</option>
          <option value="annullato">Annullati</option>
        </select>
        <button type="button" className="ord-btn leggero" onClick={() => ricaricaElenco().catch((e) => avvisa(e.message, true))}><Icon name="refresh-cw" size={14} /> Aggiorna</button>
      </div>

      {elenco.length === 0 ? <p className="ord-vuoto">Nessun ordine.</p> : (
        <div className="ord-storico">
          {elenco.map((o) => {
            const f = nomeDi.get(o.fornitore_id);
            const c = o.conto;
            const importo = o.stato === "inviato" && c.importoFinito != null ? c.importoFinito : c.importo;
            return (
              <div key={o.id} className="ord-storico-riga">
                <div>
                  <div className="ord-codice" style={{ fontSize: "var(--fs-base)" }}>n. {o.numero} · {o.titolo}</div>
                  <div className="ord-cross">
                    <Stato stato={o.stato} />
                    {tutti && f && <span><b>{f.nome}</b></span>}
                    <span>{o.stato === "inviato" ? `inviato il ${dataBreve(o.inviato_il)}` : `aggiornato il ${dataBreve(o.aggiornato_il)}`}</span>
                    {o.importato && <span>dal gestionale precedente</span>}
                  </div>
                </div>
                <div className="n"><b>{numero(c.fio)}</b><small>Fiorenzuola</small></div>
                <div className="n"><b>{numero(c.nap)}</b><small>Napoli</small></div>
                <div className="n"><b>{numero(c.fio + c.nap)}</b><small>{c.litri ? `pezzi · ${numero(c.litri, 0)} L` : "pezzi"}</small></div>
                <div className="n"><b>{importo != null ? euro(importo, 0) : "—"}</b><small>{o.stato === "inviato" && c.importoFinito != null ? "costo reale" : "imponibile"}{c.senzaPrezzo ? ` · ${c.senzaPrezzo} senza prezzo` : ""}</small></div>
                <div className="ord-storico-azioni">
                  <button type="button" className="ord-btn pieno piccolo" onClick={() => vaiAllOrdine(o)}>Apri</button>
                  <button type="button" className="ord-btn leggero piccolo" disabled={lavoro === o.id} onClick={() => duplica(o)}><Icon name="copy" size={14} /> Duplica</button>
                  {o.stato !== "inviato" && (
                    <button type="button" className="ord-btn leggero piccolo" disabled={lavoro === o.id} onClick={() => cancella(o)} aria-label={`Elimina l'ordine ${o.titolo}`}><Icon name="trash-2" size={14} /></button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
