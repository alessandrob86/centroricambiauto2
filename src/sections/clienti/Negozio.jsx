import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { statoLabel, ORDER_STATI, updateOrderStato } from "../../lib/adminApi.js";
import { formatEuro } from "../../lib/craCatalog.js";
import { accessiNegozio, ordiniNegozio } from "./api.js";
import { comeAccede, riassumiAccessi } from "./conti.js";
import { Accesso } from "./Accesso.jsx";
import { Detto, dataIt } from "./Detto.jsx";

const { useEffect, useState } = React;

/* Il cliente nel negozio online: come entra, che cosa ha ordinato, che cosa
   guarda. Ordini e visite li legge solo l'amministratore: è la regola del
   database, e qui non si chiede nemmeno. */
export function Negozio({ cliente, puo, ricarica, onUnito }) {
  const [ordini, setOrdini] = useState(null);
  const [visite, setVisite] = useState(null);
  const [aperto, setAperto] = useState(null);
  const [detto, setDetto] = useState(null);
  const come = comeAccede(cliente);

  useEffect(() => {
    if (!puo.vedeNegozio) return undefined;
    let vivo = true;
    ordiniNegozio(cliente.id).then((r) => vivo && setOrdini(r)).catch(() => vivo && setOrdini([]));
    accessiNegozio(cliente.id).then((r) => vivo && setVisite(riassumiAccessi(r))).catch(() => vivo && setVisite(riassumiAccessi([])));
    return () => { vivo = false; };
  }, [cliente.id, puo.vedeNegozio]);

  const cambiaStato = async (o, stato) => {
    setDetto(null);
    setOrdini((r) => r.map((x) => (x.id === o.id ? { ...x, stato } : x)));
    try { await updateOrderStato(o.id, stato); setDetto({ testo: `${o.numero}: adesso è «${statoLabel(stato).toLowerCase()}».` }); }
    catch { setOrdini((r) => r.map((x) => (x.id === o.id ? { ...x, stato: o.stato } : x))); setDetto({ testo: "Non riesco a cambiare lo stato dell'ordine.", tono: "male" }); }
  };

  return (
    <section className="cl-blocco">
      <h3 className="cl-blocco-titolo">
        <Icon name="store" size={18} /> Negozio online <span className={`adm-pill ${come.classe}`}>{come.testo}</span>
      </h3>
      <Detto {...detto} />

      {puo.vedeNegozio && (
        <React.Fragment>
          {visite?.ultima && (
            <p className="cl-nota">
              Ultima visita il {dataIt(visite.ultima)}.
              {visite.prodotti.length > 0 && <React.Fragment> Ha guardato: {visite.prodotti.map((p) => p.nome).join(" · ")}.</React.Fragment>}
            </p>
          )}
          <h4 className="cl-sotto">Ordini</h4>
          {ordini === null ? <p className="cl-nota">Carico gli ordini…</p> : ordini.length === 0 ? <p className="cl-nota">Nessun ordine dal negozio.</p> : (
            <ul className="cl-ordini">
              {ordini.map((o) => (
                <li key={o.id}>
                  <button type="button" className="cl-ordine" aria-expanded={aperto === o.id} onClick={() => setAperto(aperto === o.id ? null : o.id)}>
                    <span><b>{o.numero}</b><span className="cl-nota">{dataIt(o.created_at)} · {statoLabel(o.stato)}</span></span>
                    <b>{formatEuro(o.totale_listino)}</b>
                    <Icon name={aperto === o.id ? "chevron-up" : "chevron-down"} size={18} />
                  </button>
                  {aperto === o.id && (
                    <div className="cl-ordine-dentro">
                      {(o.order_items ?? []).map((r) => (
                        <p key={r.id}><span>{r.quantita} × {r.nome}<span className="cl-nota">{[r.codice_l2f, r.imballo].filter(Boolean).join(" · ")}</span></span><span>{formatEuro(r.prezzo_unitario * r.quantita)}</span></p>
                      ))}
                      {o.note && <p className="cl-nota">Note: {o.note}</p>}
                      <label className="adm-fld">
                        <span>Stato dell'ordine</span>
                        <select value={o.stato} onChange={(e) => cambiaStato(o, e.target.value)}>
                          {ORDER_STATI.map((s) => <option key={s} value={s}>{statoLabel(s)}</option>)}
                        </select>
                      </label>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </React.Fragment>
      )}

      <Accesso officina={cliente} ricarica={ricarica} onUnito={onUnito} />
    </section>
  );
}
