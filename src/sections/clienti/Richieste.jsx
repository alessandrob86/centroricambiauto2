import React from "react";
import { aperte, elenco, risposte } from "./conti.js";
import { Chiedi } from "./Chiedi.jsx";
import { Icon } from "../../components/Icon.jsx";
import { Richiesta } from "./Richiesta.jsx";
import { Detto, dataIt } from "./Detto.jsx";

const { useEffect, useState } = React;

/* Le richieste: chi gestisce risponde, chi ha chiesto vede a che punto sono. */
export function Richieste({ richieste, guasto, puo, indietro, apri, rileggi }) {
  /* Una richiesta vista resta in vista finché non si esce dalla pagina: se la
     riga sparisse al sì, non si leggerebbe com'è andata. I dati però sono sempre
     quelli appena letti; di una che non è più aperta si tiene solo il ricordo. */
  const [viste, setViste] = useState([]);
  const [detto, setDetto] = useState(null);
  useEffect(() => {
    if (!richieste) return;
    setViste((prima) => {
      const ora = new Map(aperte(richieste).map((r) => [r.id, r]));
      const tenute = prima.map((r) => ora.get(r.id) ?? r);
      const note = new Set(prima.map((r) => r.id));
      return [...tenute, ...[...ora.values()].filter((r) => !note.has(r.id))];
    });
  }, [richieste]);

  const testa = <button type="button" className="cl-indietro" onClick={indietro}><Icon name="chevron-left" size={20} /> Torna all'elenco</button>;
  const date = risposte(richieste);
  const mie = aperte(richieste).filter((r) => r.mia);
  const inAttesa = new Set(aperte(richieste).map((r) => r.id));

  return (
    <div className="cl-scheda">
      {testa}
      <section className="cl-blocco">
        <h2 className="cl-nome">{puo.gestisce ? "Richieste in attesa" : "Le tue richieste"}</h2>
        <Detto {...detto} />
        {guasto && !richieste ? (
          <React.Fragment>
            <p className="cl-nota">Non si caricano le richieste. Controlla la connessione e riprova.</p>
            <button type="button" className="adm-btn" onClick={rileggi}>Riprova</button>
          </React.Fragment>
        ) : !richieste ? <p className="cl-nota">Carico le richieste…</p>
          : puo.gestisce ? (
            viste.length === 0 ? <p className="cl-nota">Nessuna richiesta in attesa. Quando un collega ne manda una la trovi qui, e te lo dice la campanella.</p> : (
              <ul className="cl-richieste">
                {viste.map((r) => (
                  <Richiesta key={r.id} r={r} chiusa={!inAttesa.has(r.id)} esito={date.find((x) => x.id === r.id)} apriCliente={apri} onFatto={rileggi} />
                ))}
              </ul>
            )
          ) : mie.length === 0 ? (
            <p className="cl-nota">Nessuna richiesta in attesa. Per seguire un cliente cercalo nell'elenco e premi «Chiedi di seguirlo».</p>
          ) : (
            <ul className="cl-richieste">
              {mie.map((r) => (
                <li key={r.id} className="cl-richiesta">
                  <b className="cl-richiesta-titolo">{r.ragione_sociale}</b>
                  {r.nota && <p className="cl-richiesta-nota">«{r.nota}»</p>}
                  {/* ritirata la richiesta, la riga sparisce: l'esito si dice in cima */}
                  <Chiedi officinaId={r.officina_id} nome={r.ragione_sociale} tipo={r.tipo} richiesta={r}
                    onFatto={rileggi} onDetto={(x) => setDetto(x && { ...x, testo: `${r.ragione_sociale}: ${x.testo[0].toLowerCase()}${x.testo.slice(1)}` })} />
                </li>
              ))}
            </ul>
          )}
      </section>

      {date.length > 0 && (
        <section className="cl-blocco">
          <h3 className="cl-blocco-titolo"><Icon name="check-circle-2" size={18} /> Risposte degli ultimi 30 giorni</h3>
          <ul className="cl-storico">
            {date.map((r) => {
              const si = r.stato === "approvata";
              const cosa = r.tipo === "aggiungi" ? "seguire" : "non seguire più";
              return (
                <li key={r.id} className={si ? "" : "rifiutata"}>
                  <span className="cl-storico-segno"><Icon name={si ? "check" : "x"} size={16} /></span>
                  <span className="cl-storico-testo">
                    <b>{r.ragione_sociale}</b>
                    <span>{r.mia ? "Hai chiesto" : `${r.persona} ha chiesto`} di {cosa}: {r.decisa_da ? `${r.decisa_da} ha detto ` : ""}{si ? "sì" : "no"} · {dataIt(r.decisa_il)}</span>
                    {r.risposta && <em>«{r.risposta}»</em>}
                    {si && r.mia && r.tipo === "aggiungi" && (r.seguito_da ?? []).length > 0 && <span>Lo segue anche {elenco(r.seguito_da)}.</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
