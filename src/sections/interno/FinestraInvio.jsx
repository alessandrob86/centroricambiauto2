import React from "react";
import { motion } from "framer-motion";
import { Icon } from "../../components/Icon.jsx";

const { useEffect, useState } = React;

/* ============================================================
   FINESTRA D'INVIO — quantità, documento, note.

   Sostituisce il modulo che stava schiacciato dentro la cella della tabella:
   là i campi erano larghi due centimetri e sul telefono non si toccavano.
   Su schermo grande è una finestra al centro, sul telefono un foglio che
   sale dal basso — stesso codice, perché è lo stesso gesto.

   Il documento ha quattro scelte: la prima è quella abituale del cliente,
   già selezionata. Chi non ha niente da cambiare preme invia e basta.
   ============================================================ */
export function FinestraInvio({ cliente, scheda, tipi, busy, errore = null, onAnnulla, onInvia }) {
  const [q, setQ] = useState(String(cliente.quantita || 1));
  const [note, setNote] = useState(cliente.note ?? "");
  /* Parte già sul documento del cliente: quasi sempre è quello giusto e non
     serve toccare niente. È un tipo vero come gli altri — «predefinito»
     significa «quello che il gestionale ha su questo cliente», che noi non
     abbiamo importato e quindi non fingiamo di sapere. */
  const [doc, setDoc] = useState(cliente.documento_predefinito || "");

  /* Esc chiude, come ci si aspetta da qualunque finestra. */
  useEffect(() => {
    const tasto = (e) => { if (e.key === "Escape") onAnnulla(); };
    window.addEventListener("keydown", tasto);
    return () => window.removeEventListener("keydown", tasto);
  }, [onAnnulla]);

  const passo = (d) => setQ((v) => String(Math.max(1, (Number(v) || 1) + d)));

  return (
    <React.Fragment>
      <motion.div className="dip-velo" onClick={onAnnulla}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.div className="dip-finestra" role="dialog" aria-modal="true"
        aria-label={`Proposta a ${cliente.ragione_sociale}`}
        initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}>

        <header className="dip-fin-testa">
          <div>
            <span className="dip-sub">Proposta d'ordine</span>
            <h2>{cliente.ragione_sociale}</h2>
            <span className="dip-sub">
              {cliente.codice_cliente ? `${cliente.codice_cliente} · ` : ""}{scheda.titolo}
            </span>
          </div>
          <button type="button" className="adm-btn ghost mini" onClick={onAnnulla} aria-label="Chiudi">
            <Icon name="x" size={14} />
          </button>
        </header>

        <div className="dip-fin-corpo">
          <div className="dip-campo">
            <span className="dip-campo-nome">Quantità</span>
            {/* I due pulsanti non sono un vezzo: su un telefono azzeccare
                le frecciette di un campo numerico è impossibile. */}
            <div className="dip-quantita">
              <button type="button" onClick={() => passo(-1)} aria-label="Diminuisci">
                <Icon name="minus" size={16} />
              </button>
              <input type="number" inputMode="numeric" min="1" step="1" value={q}
                onChange={(e) => setQ(e.target.value)} aria-label="Quantità" />
              <button type="button" onClick={() => passo(1)} aria-label="Aumenta">
                <Icon name="plus" size={16} />
              </button>
            </div>
          </div>

          <div className="dip-campo">
            <span className="dip-campo-nome">Documento da emettere</span>
            <div className="dip-scelte">
              {tipi.map((t) => (
                <button key={t.codice} type="button"
                  className={`dip-scelta ${doc === t.codice ? "on" : ""}`}
                  onClick={() => setDoc(t.codice)}>
                  <b>{t.nome}</b>
                  <span>
                    {t.codice}
                    {t.codice === cliente.documento_predefinito ? " · abituale di questo cliente" : ""}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="dip-campo">
            <span className="dip-campo-nome">Note</span>
            <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)}
              placeholder="Consegna, riferimenti, accordi presi… (facoltativo)" />
          </div>
        </div>

        {/* L'errore sta qui, sopra i pulsanti: in cima alla pagina lo coprirebbe la
            finestra. E la finestra resta aperta, con quello che si è scritto. */}
        {errore && <p className="dip-fin-errore" role="alert"><Icon name="alert-circle" size={17} /> <span>{errore}</span></p>}
        <footer className="dip-fin-piede">
          <button type="button" className="adm-btn ghost" onClick={onAnnulla}>Annulla</button>
          <button type="button" className="adm-btn" disabled={busy}
            onClick={() => onInvia({ quantita: Number(q) || 1, note: note || null, documento: doc || null })}>
            <Icon name="mail" size={15} /> {busy ? "Invio…" : "Conferma e invia"}
          </button>
        </footer>
      </motion.div>
    </React.Fragment>
  );
}
