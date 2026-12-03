import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { getPersoneAttive } from "../../lib/adminApi.js";
import { cambiaChiSegue } from "./api.js";
import { aperte, DURA_ANNULLA, elenco, miaAperta, nomeDi, perAssegnare, perche } from "./conti.js";
import { Chiedi } from "./Chiedi.jsx";
import { Richiesta } from "./Richiesta.jsx";
import { Detto, dataIt } from "./Detto.jsx";

const { useEffect, useMemo, useState } = React;

/* Chi segue il cliente. È da qui che nasce tutto il resto: chi lo segue lo trova
   fra i suoi, e gli può mandare le promozioni.

   Chi gestisce assegna e toglie con un tocco, senza domande: accanto all'esito
   c'è «Annulla». Gli altri chiedono, e aspettano la risposta. */
export function ChiLoSegue({ cliente, agenti, puo, dipendente, richieste, ricarica }) {
  const [persone, setPersone] = useState([]);
  const [tutte, setTutte] = useState(false);
  const [busy, setBusy] = useState(false);
  const [detto, setDetto] = useState(null);

  useEffect(() => {
    if (puo.gestisce) getPersoneAttive().then(setPersone).catch(() => setPersone([]));
  }, [puo.gestisce]);

  const chi = useMemo(() => agenti ?? [], [agenti]);
  const io = chi.find((r) => r.dipendente_id === dipendente?.id);
  const daDecidere = puo.gestisce ? aperte(richieste).filter((r) => r.officina_id === cliente.id) : [];
  const { primi, altri } = useMemo(
    () => perAssegnare(persone.filter((p) => !chi.some((c) => c.dipendente_id === p.id)), dipendente?.id),
    [persone, chi, dipendente?.id],
  );

  /* `da` e `a` sono elenchi di persone: «Annulla» è lo stesso gesto al contrario. */
  const cambia = async (da, a, dice, annulla = true) => {
    setBusy(true); setDetto(null);
    try {
      await cambiaChiSegue(cliente.id, da, a);
      await ricarica();
      const d = { testo: dice, rimedio: annulla ? { testo: "Annulla", etichetta: `Annulla: ${cliente.ragione_sociale}`, fai: () => cambia(a, da, "Fatto: è come prima.", false) } : null };
      setDetto(d);
      if (annulla) setTimeout(() => setDetto((x) => (x === d ? { testo: dice } : x)), DURA_ANNULLA);
    } catch (e) {
      await ricarica();
      setDetto({ testo: perche(e, "Modifica non salvata. Controlla la connessione e riprova."), tono: "male" });
    } finally { setBusy(false); }
  };
  const adesso = chi.map((x) => x.dipendente_id);
  const assegna = (p) => cambia(adesso, [...adesso, p.id], chi.length
    ? `Adesso lo segue anche ${nomeDi(p)}. Se volevi passarlo, premi «Togli» accanto a ${elenco(chi.map((x) => x.persona))}.`
    : `Adesso lo segue ${nomeDi(p)}.`);
  const togli = (r) => cambia(adesso, adesso.filter((id) => id !== r.dipendente_id), r === io ? "Non lo segui più." : `${r.persona} non lo segue più.`);

  return (
    <section className="cl-blocco">
      <h3 className="cl-blocco-titolo"><Icon name="users" size={18} /> Chi lo segue</h3>
      {daDecidere.length > 0 && (
        <ul className="cl-richieste">{daDecidere.map((r) => <Richiesta key={r.id} r={r} onFatto={ricarica} onDetto={setDetto} />)}</ul>
      )}
      {agenti === null ? <p className="cl-nota">Carico…</p> : chi.length === 0 ? (
        <p className="cl-nota">Nessuno, per ora.</p>
      ) : (
        <ul className="cl-persone">
          {chi.map((r) => (
            <li key={r.dipendente_id}>
              <span>
                <b>{r.persona}{r === io ? " (tu)" : ""}</b>
                <span className="cl-nota">{[r.filiale, r.dal ? `dal ${dataIt(r.dal)}` : null].filter(Boolean).join(" · ")}</span>
              </span>
              {puo.gestisce && (
                <button type="button" className="adm-btn ghost" disabled={busy} onClick={() => togli(r)} aria-label={`Togli il cliente a ${r.persona}`}><Icon name="x" size={16} /> Togli</button>
              )}
            </li>
          ))}
        </ul>
      )}
      <Detto {...detto} />

      {puo.gestisce && agenti !== null && persone.length > 0 && (
        <React.Fragment>
          <h4 className="cl-sotto">Assegnalo a</h4>
          <div className="cl-nomi">
            {(tutte ? [...primi, ...altri] : primi).map((p) => (
              <button key={p.id} type="button" className="cl-nome-tasto" disabled={busy} onClick={() => assegna(p)}>
                <Icon name="plus" size={16} /> {nomeDi(p)}{p.id === dipendente?.id ? " (tu)" : ""}
              </button>
            ))}
            {altri.length > 0 && (
              <button type="button" className="cl-nome-tasto altri" aria-expanded={tutte} onClick={() => setTutte((v) => !v)}>{tutte ? "Meno colleghi" : "Altri colleghi"}</button>
            )}
          </div>
        </React.Fragment>
      )}

      {!puo.gestisce && agenti !== null && dipendente && (
        <Chiedi key={io ? "mio" : "altrui"} officinaId={cliente.id} nome={cliente.ragione_sociale} tipo={io ? "togli" : "aggiungi"}
          richiesta={miaAperta(richieste, cliente.id)} onFatto={ricarica} />
      )}
    </section>
  );
}
