import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { useAuth } from "../../lib/auth.jsx";
import { formatEuro } from "../../lib/craCatalog.js";
import { proposteDi } from "./api.js";
import { contaStorico, storico } from "./conti.js";
import { dataIt } from "./Detto.jsx";

const { useCallback, useEffect, useMemo, useState } = React;

const PRIME = 5;

/* Le promozioni già proposte a UN cliente, e che cosa ha risposto. Qui si legge:
   si propone da un posto solo, «Rappresentanti». */
export function Promozioni({ cliente, onNavigate }) {
  const { andamento: rappresentanti } = useAuth();   // chi entra in «Rappresentanti»
  const [dati, setDati] = useState(null);
  const [guasto, setGuasto] = useState(false);
  const [tutte, setTutte] = useState(false);

  const carica = useCallback(async () => {
    try { setDati(await proposteDi(cliente.id)); setGuasto(false); }
    catch { setGuasto(true); }
  }, [cliente.id]);
  useEffect(() => { carica(); }, [carica]);

  const righe = useMemo(() => storico(dati?.ordini, dati?.esiti), [dati]);
  const conta = useMemo(() => contaStorico(righe), [righe]);

  return (
    <section className="cl-blocco">
      <h3 className="cl-blocco-titolo"><Icon name="tag" size={18} /> Promozioni proposte
        {righe.length > 0 && <span className="cl-sotto-dati">{conta.accettate} sì · {conta.rifiutate} no{conta.valore ? ` · ${formatEuro(conta.valore)}` : ""}</span>}
      </h3>
      {guasto ? (
        <React.Fragment>
          <p className="cl-nota">Non riesco a leggere le promozioni di questo cliente.</p>
          <button type="button" className="adm-btn ghost" onClick={carica}>Riprova</button>
        </React.Fragment>
      ) : !dati ? <p className="cl-nota">Carico le promozioni…</p> : righe.length === 0 ? <p className="cl-nota">Nessuna, finora.</p> : (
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
      {rappresentanti && (
        <button type="button" className="adm-btn ghost" onClick={() => onNavigate("rappresentanti/promozioni")}>
          Proponi una promozione <Icon name="chevron-right" size={16} />
        </button>
      )}
    </section>
  );
}
