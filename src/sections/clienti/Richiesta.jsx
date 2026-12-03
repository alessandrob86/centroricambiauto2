import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { rispondi } from "./api.js";
import { citta, elenco, perche } from "./conti.js";
import { Detto, dataIt } from "./Detto.jsx";
import { useFuoco } from "./fuoco.js";

const { useState } = React;

/* Una richiesta da decidere. Tutto quello che serve per rispondere sta qui:
   chi chiede, quale cliente, chi lo segue già e che cosa succede col sì.
   `chiusa`: intanto ha risposto un altro, o l'hanno ritirata.
   `onDetto`: se col sì la carta sparisce, l'esito lo mostra chi la contiene. */
export function Richiesta({ r, onFatto, onDetto = null, apriCliente = null, chiusa = false, esito = null }) {
  const [no, setNo] = useState(false);
  const [risposta, setRisposta] = useState("");
  const [busy, setBusy] = useState(false);
  const [detto, setDetto] = useState(null);
  const [fatta, setFatta] = useState(false);
  const { modulo, casella, pulsante } = useFuoco(no);
  const altri = r.seguito_da ?? [];
  const aggiungi = r.tipo === "aggiungi";
  const su = `${r.ragione_sociale}, ${r.persona}`;      // per chi la pagina la ascolta: di quale richiesta si parla

  const decidi = async (si, dice, opzioni = {}) => {
    setBusy(true); setDetto(null);
    try {
      await rispondi(r, si, opzioni);
      setFatta(true); setNo(false); setDetto({ testo: dice });
      await onFatto?.();
      onDetto?.({ testo: dice });
    } catch (e) {
      setDetto({ testo: perche(e, "La risposta non è partita. Controlla la connessione e riprova."), tono: "male" });
      await onFatto?.();      // se intanto è cambiato qualcosa, la carta si aggiorna
    } finally { setBusy(false); }
  };

  return (
    <li className={`cl-richiesta ${fatta || chiusa ? "fatta" : ""}`}>
      <p className="cl-richiesta-chi"><b>{r.persona}</b> chiede di {aggiungi ? "seguire" : "non seguire più"}</p>
      {apriCliente ? (
        <button type="button" className="cl-richiesta-cliente" onClick={() => apriCliente(r.officina_id)}>{r.ragione_sociale} <Icon name="chevron-right" size={18} /></button>
      ) : null}
      <p className="cl-nota">{[apriCliente ? r.codice_cliente : null, apriCliente ? citta(r) : null, `chiesto il ${dataIt(r.creata_il)}`].filter(Boolean).join(" · ")}</p>
      {r.nota && <p className="cl-richiesta-nota">«{r.nota}»</p>}
      {chiusa && !fatta && (
        <p className="cl-richiesta-ora">{esito ? `${esito.decisa_da ?? "Un collega"} ha già detto di ${esito.stato === "approvata" ? "sì" : "no"}.` : "Questa richiesta è già chiusa."}</p>
      )}
      {!fatta && !chiusa && (
        <p className="cl-richiesta-ora">
          {altri.length === 0
            ? (aggiungi ? "Ora non lo segue nessuno." : "Se dici di sì non lo segue più nessuno.")
            : <React.Fragment>{aggiungi ? `Ora lo ${altri.length > 1 ? "seguono" : "segue"} ` : "Se dici di sì resta a "}<b>{elenco(altri)}</b>.</React.Fragment>}
        </p>
      )}
      <Detto {...detto} />
      {!fatta && !chiusa && (no ? (
        <div className="cl-chiedi-modulo" ref={modulo} tabIndex={-1}>
          <label className="adm-fld">
            <span>Perché no? <span className="cl-aiuto">Se vuoi scrivilo: lo legge {r.persona}.</span></span>
            <textarea ref={casella} rows={2} maxLength={300} value={risposta} onChange={(e) => setRisposta(e.target.value)} />
          </label>
          <div className="cl-tasti">
            <button type="button" className="adm-btn rosso" disabled={busy} aria-label={`Rispondi di no: ${su}`} onClick={() => decidi(false, `Hai detto no a ${r.persona}.`, { risposta })}>{busy ? "Un attimo…" : "Rispondi di no"}</button>
            <button type="button" className="adm-btn ghost" disabled={busy} onClick={() => setNo(false)}>Annulla</button>
          </div>
        </div>
      ) : (
        <div className="cl-tasti">
          {!aggiungi ? (
            <button type="button" className="adm-btn" disabled={busy} aria-label={`Sì, toglilo: ${su}`} onClick={() => decidi(true, `${r.persona} non lo segue più.`)}>Sì, toglilo</button>
          ) : altri.length === 0 ? (
            <button type="button" className="adm-btn" disabled={busy} aria-label={`Sì, assegnalo: ${su}`} onClick={() => decidi(true, `Adesso lo segue ${r.persona}.`)}>Sì, assegnalo</button>
          ) : (
            <React.Fragment>
              <button type="button" className="adm-btn" disabled={busy} aria-label={`Sì, insieme ${altri.length > 1 ? "a loro" : `a ${altri[0]}`}: ${su}`} onClick={() => decidi(true, `Adesso lo seguono ${elenco([...altri, r.persona])}.`)}>Sì, insieme {altri.length > 1 ? "a loro" : `a ${altri[0]}`}</button>
              <button type="button" className="adm-btn" disabled={busy} aria-label={`Sì, al posto ${altri.length > 1 ? "loro" : `di ${altri[0]}`}: ${su}`} onClick={() => decidi(true, `Adesso lo segue ${r.persona}, al posto di ${elenco(altri)}.`, { alPosto: true })}>Sì, al posto {altri.length > 1 ? "loro" : `di ${altri[0]}`}</button>
            </React.Fragment>
          )}
          <button type="button" ref={pulsante} className="adm-btn ghost" disabled={busy} aria-label={`No: ${su}`} onClick={() => { setDetto(null); setNo(true); }}>No</button>
        </div>
      ))}
    </li>
  );
}
