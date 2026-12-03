import React from "react";
import { createPortal } from "react-dom";
import { AnimatePresence } from "framer-motion";
import { Icon } from "../../components/Icon.jsx";
import * as interno from "../../lib/internoApi.js";
import { formatEuro } from "../../lib/craCatalog.js";
import { FinestraInvio } from "../interno/FinestraInvio.jsx";
import { proposteDi } from "./api.js";
import { contaStorico, perCliente, quantoManca, storico } from "./conti.js";
import { Detto, dataIt } from "./Detto.jsx";

const { useCallback, useEffect, useMemo, useState } = React;

const PRIME = 5;

/* Le promozioni di UN cliente: che cosa gli si può proporre adesso, che cosa
   ha già risposto, e tutto quello che è successo prima. È lo stesso gesto di
   «Materiale e promozioni» visto dall'altra parte: là si parte dalla
   promozione e si sceglie il cliente, qui si parte dal cliente. */
export function Promozioni({ cliente, puo, dipendente, vaiA, onCambia }) {
  const [dati, setDati] = useState(null);
  const [guasto, setGuasto] = useState(false);
  const [tipi, setTipi] = useState([]);
  const [finestra, setFinestra] = useState(null);      // la promozione che si sta proponendo
  const [rifiuto, setRifiuto] = useState(null);        // { id, note }
  const [busy, setBusy] = useState(false);
  const [detto, setDetto] = useState(null);
  const [erroreInvio, setErroreInvio] = useState(null);
  const [tutte, setTutte] = useState(false);

  const carica = useCallback(async () => {
    try {
      const [schede, p] = await Promise.all([interno.getSchede(), proposteDi(cliente.id)]);
      setDati({ schede, ...p }); setGuasto(false);
    } catch { setGuasto(true); }
  }, [cliente.id]);
  useEffect(() => { carica(); }, [carica]);
  useEffect(() => { interno.getTipiDocumento().then(setTipi).catch(() => setTipi([])); }, []);

  const { daProporre, fatte } = useMemo(() => perCliente(dati?.schede, dati?.esiti), [dati]);
  const righe = useMemo(() => storico(dati?.ordini, dati?.esiti), [dati]);
  const conta = useMemo(() => contaStorico(righe), [righe]);

  const dopo = async (testo) => { setDetto({ testo }); await carica(); onCambia?.(); };

  const invia = async ({ quantita, note, documento }) => {
    setBusy(true); setDetto(null); setErroreInvio(null);
    try {
      const r = await interno.inviaProposta({ schedaId: finestra.id, officinaId: cliente.id, quantita, note, documento });
      setFinestra(null);
      await dopo(r?.emailed === false
        ? "Proposta salvata, ma l'email non è partita: avvisa l'ufficio ordini."
        : "Proposta inviata all'ufficio ordini.");
    } catch (e) { setErroreInvio(String(e?.message || "Proposta non inviata. Riprova.")); }
    finally { setBusy(false); }
  };

  const segnaNo = async () => {
    setBusy(true); setDetto(null);
    try { await interno.rifiuta(rifiuto.id, cliente.id, rifiuto.note, dipendente?.id); setRifiuto(null); await dopo("Segnato: ha detto no."); }
    catch { setDetto({ testo: "Non riesco a segnare il no. Riprova.", tono: "male" }); }
    finally { setBusy(false); }
  };

  const riapri = async ({ scheda, esito }) => {
    if (esito.esito === "accettata" && !window.confirm(
      `Riapri «${scheda.titolo}» per ${cliente.ragione_sociale}?\n\n`
      + "La proposta è già arrivata all'ufficio ordini: riaprendola puoi mandarla di nuovo, ma quella già inviata non si annulla da qui.",
    )) return;
    setBusy(true); setDetto(null);
    try { await interno.annullaEsito(scheda.id, cliente.id); await dopo("Riaperta: la trovi di nuovo fra quelle da proporre."); }
    catch { setDetto({ testo: "Non riesco a riaprirla. Riprova.", tono: "male" }); }
    finally { setBusy(false); }
  };

  if (guasto) {
    return (
      <section className="cl-blocco">
        <h3 className="cl-blocco-titolo"><Icon name="tag" size={18} /> Promozioni</h3>
        <p className="cl-nota">Non riesco a leggere le promozioni di questo cliente.</p>
        <button type="button" className="adm-btn ghost" onClick={carica}>Riprova</button>
      </section>
    );
  }

  return (
    <section className="cl-blocco">
      <h3 className="cl-blocco-titolo"><Icon name="tag" size={18} /> Promozioni</h3>
      <Detto {...detto} />

      {!dati ? <p className="cl-nota">Carico le promozioni…</p> : (
        <React.Fragment>
          {daProporre.length === 0 ? (
            <p className="cl-nota">
              {fatte.length ? "Gli hai già proposto tutte le promozioni in corso." : "Non ci sono promozioni in corso da proporre."}
            </p>
          ) : (
            <React.Fragment>
              <h4 className="cl-sotto">Da proporre <span className="cl-conta">{daProporre.length}</span></h4>
              <ul className="cl-promo">
                {daProporre.map((s) => {
                  const m = quantoManca(s.valida_a);
                  const aperto = rifiuto?.id === s.id;
                  return (
                    <li key={s.id}>
                      <button type="button" className="cl-promo-titolo" onClick={() => vaiA?.("schede", s.id)} title="Apri la promozione">
                        <b>{s.titolo}</b>
                        <span className={m.urge ? "urge" : undefined}>{m.testo}{s.valida_a && m.giorni > 0 ? ` · fino al ${dataIt(s.valida_a)}` : ""}</span>
                      </button>
                      {aperto ? (
                        <form className="cl-no" onSubmit={(e) => { e.preventDefault(); segnaNo(); }}>
                          <label className="adm-fld">
                            <span>Perché ha detto no? (facoltativo)</span>
                            <input type="text" value={rifiuto.note} autoFocus onChange={(e) => setRifiuto({ ...rifiuto, note: e.target.value })} />
                          </label>
                          <span className="cl-tasti">
                            <button type="submit" className="adm-btn" disabled={busy}>{busy ? "Segno…" : "Conferma il no"}</button>
                            <button type="button" className="adm-btn ghost" onClick={() => setRifiuto(null)}>Annulla</button>
                          </span>
                        </form>
                      ) : (puo.propone || puo.segnaRifiuto) && (
                        <span className="cl-tasti">
                          {puo.propone && (
                            <button type="button" className="adm-btn" disabled={busy} onClick={() => { setDetto(null); setErroreInvio(null); setRifiuto(null); setFinestra(s); }}>
                              <Icon name="mail" size={16} /> Invia proposta
                            </button>
                          )}
                          {puo.segnaRifiuto && (
                            <button type="button" className="adm-btn ghost" disabled={busy} onClick={() => { setDetto(null); setRifiuto({ id: s.id, note: "" }); }}>
                              Ha detto no
                            </button>
                          )}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
              {!puo.propone && <p className="cl-nota">Per proporle devi prima seguirlo: trovi il pulsante qui sotto, in «Chi lo segue».</p>}
            </React.Fragment>
          )}

          {fatte.length > 0 && (
            <React.Fragment>
              <h4 className="cl-sotto">Già proposte</h4>
              <ul className="cl-promo fatte">
                {fatte.map(({ scheda, esito }) => (
                  <li key={scheda.id}>
                    <span className="cl-promo-titolo">
                      <b>{scheda.titolo}</b>
                      <span>
                        <span className={`dip-esito ${esito.esito}`}>{esito.esito === "accettata" ? "ha detto sì" : "ha detto no"}</span>
                        {esito.esito === "accettata" && esito.quantita ? ` ${esito.quantita} pz` : ""}
                        {esito.note ? ` · ${esito.note}` : ""}
                      </span>
                    </span>
                    {puo.segnaRifiuto && (
                      <button type="button" className="adm-btn ghost mini" disabled={busy} onClick={() => riapri({ scheda, esito })}>
                        <Icon name="refresh-cw" size={14} /> Riapri
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </React.Fragment>
          )}

          <h4 className="cl-sotto">
            Storico
            {righe.length > 0 && (
              <span className="cl-sotto-dati">
                {conta.accettate} sì · {conta.rifiutate} no{conta.valore ? ` · ${formatEuro(conta.valore)}` : ""}
              </span>
            )}
          </h4>
          {righe.length === 0 ? <p className="cl-nota">Nessuna promozione proposta finora.</p> : (
            <React.Fragment>
              <ul className="cl-storico">
                {(tutte ? righe : righe.slice(0, PRIME)).map((r) => (
                  <li key={r.id} className={r.esito}>
                    <span className="cl-storico-segno" aria-hidden="true"><Icon name={r.esito === "accettata" ? "check" : "x"} size={16} /></span>
                    <span className="cl-storico-testo">
                      <b>{r.titolo ?? "Promozione non più visibile"}</b>
                      <span>
                        {r.esito === "accettata" ? "Sì" : "No"}
                        {r.esito === "accettata" && r.quantita ? ` · ${r.quantita} pz` : ""}
                        {r.esito === "accettata" && r.valore ? ` · ${formatEuro(r.valore)}` : ""}
                        {` · ${dataIt(r.quando)}`}{r.chi ? ` · ${r.chi}` : ""}
                      </span>
                      {r.note && <em>{r.note}</em>}
                    </span>
                  </li>
                ))}
              </ul>
              {righe.length > PRIME && (
                <button type="button" className="adm-btn ghost" onClick={() => setTutte((v) => !v)}>
                  {tutte ? "Mostra solo le ultime" : `Mostra tutte (${righe.length})`}
                </button>
              )}
            </React.Fragment>
          )}
        </React.Fragment>
      )}

      {/* Fuori dalla pagina, sopra a tutto: dentro una scheda che si muove una
          finestra «fissa» smette di esserlo. */}
      {createPortal(<AnimatePresence>
        {finestra && (
          <FinestraInvio key="invio" scheda={finestra} tipi={tipi} busy={busy} errore={erroreInvio}
            cliente={{ officina_id: cliente.id, ragione_sociale: cliente.ragione_sociale, codice_cliente: cliente.codice_cliente, documento_predefinito: cliente.documento_predefinito }}
            onAnnulla={() => setFinestra(null)} onInvia={invia} />
        )}
      </AnimatePresence>, document.body)}
    </section>
  );
}
