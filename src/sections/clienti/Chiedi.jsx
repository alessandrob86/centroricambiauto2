import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { chiedi, ritira } from "./api.js";
import { perche } from "./conti.js";
import { Detto, dataIt } from "./Detto.jsx";
import { useFuoco } from "./fuoco.js";

const { useState } = React;

const PAROLE = {
  aggiungi: { bottone: "Chiedi di seguirlo", icona: "plus", fatta: "Hai chiesto di seguirlo" },
  togli: { bottone: "Chiedi di non seguirlo più", icona: "x", fatta: "Hai chiesto di non seguirlo più" },
};

/* Chi non gestisce non si prende un cliente e non lo lascia: lo chiede, e un
   amministratore o un manager risponde. Due tocchi: «Chiedi», «Manda».
   `onDetto`: se la riga sta per sparire, l'esito lo mostra chi la contiene. */
export function Chiedi({ officinaId, nome, tipo, richiesta = null, onFatto, onDetto = null }) {
  const [aperto, setAperto] = useState(false);
  const [nota, setNota] = useState("");
  const [busy, setBusy] = useState(false);
  const [mio, setMio] = useState(null);
  const { modulo, casella, pulsante } = useFuoco(aperto);
  const p = PAROLE[richiesta?.tipo ?? tipo];
  const dico = (x) => (onDetto && x?.tono !== "male" ? onDetto(x) : setMio(x));

  const fai = async (gesto, riuscito) => {
    setBusy(true); setMio(null); onDetto?.(null);
    try { await gesto(); setAperto(false); setNota(""); await onFatto?.(); dico({ testo: riuscito }); }
    catch (e) { dico({ testo: perche(e, "La richiesta non è partita. Controlla la connessione e riprova."), tono: "male" }); }
    finally { setBusy(false); }
  };
  const manda = (e) => {
    e.preventDefault();
    fai(() => chiedi(officinaId, tipo, nota), "Richiesta mandata. Quando rispondono te lo dice la campanella.");
  };

  return (
    <div className="cl-chiedi">
      <Detto {...mio} />
      {richiesta ? (
        <React.Fragment>
          <p className="cl-aspetta"><Icon name="clock" size={18} /> <span><b>{p.fatta}.</b> In attesa di risposta dal {dataIt(richiesta.creata_il)}.</span></p>
          <button type="button" className="adm-btn ghost" disabled={busy} aria-label={`Ritira la richiesta per ${nome}`}
            onClick={() => fai(() => ritira(richiesta.id), "Richiesta ritirata.")}>{busy ? "Un attimo…" : "Ritira la richiesta"}</button>
        </React.Fragment>
      ) : !aperto ? (
        <button type="button" ref={pulsante} className={`adm-btn ${tipo === "togli" ? "ghost" : ""}`} aria-label={`${p.bottone}: ${nome}`} onClick={() => { setMio(null); setAperto(true); }}>
          <Icon name={p.icona} size={16} /> {p.bottone}
        </button>
      ) : (
        <form className="cl-chiedi-modulo" ref={modulo} tabIndex={-1} onSubmit={manda}>
          <label className="adm-fld">
            <span>Perché? <span className="cl-aiuto">Se vuoi scrivilo: lo legge chi risponde.</span></span>
            <textarea ref={casella} rows={2} maxLength={300} value={nota} onChange={(e) => setNota(e.target.value)} />
          </label>
          <div className="cl-tasti">
            <button type="submit" className="adm-btn" disabled={busy} aria-label={`Manda la richiesta per ${nome}`}>{busy ? "Mando…" : "Manda la richiesta"}</button>
            <button type="button" className="adm-btn ghost" disabled={busy} onClick={() => setAperto(false)}>Annulla</button>
          </div>
        </form>
      )}
    </div>
  );
}
