import React from "react";
import { Icon } from "../../components/Icon.jsx";
import * as api from "./api.js";
import { useAzione, Finestra } from "./comuni.jsx";

const { useState, useEffect } = React;

/* In fondo alla scheda, solo per l'amministratore: il cliente che ha cambiato
   codice diventa uno solo, e si sceglie per chi conta il suo fatturato. */
export default function Codici({ c, vai, ricarica }) {
  const az = useAzione();
  const [aperta, setAperta] = useState(false);
  const fai = async (f) => { if ((await az.fai(f)).ok) ricarica(); };
  const piu = (c.seguono?.length ?? 0) > 1;
  return (
    <section className="and-scheda and-codici">
      {piu && (
        <div>
          <h2>Per chi conta il fatturato?</h2>
          <div className="and-gruppi" role="group" aria-label="Per chi conta il fatturato">
            {c.seguono.map((p) => (
              <button key={p.id} type="button" className={p.conta ? "on" : ""} aria-pressed={p.conta} disabled={az.occupato} onClick={() => !p.conta && fai(() => api.contaPer(c.codice, p.id))}>{p.nome}</button>
            ))}
          </div>
          <p className="and-nota">Gli altri possono solo mandargli le promozioni: il fatturato non lo vedono.</p>
        </div>
      )}
      {c.vecchi?.length > 0 && (
        <div>
          <h2>Codici uniti</h2>
          <ul>
            {c.vecchi.map((v) => (
              <li key={v.codice}><span><b>{v.codice}</b> {v.nome}</span><button type="button" className="and-btn leggero piccolo" disabled={az.occupato} onClick={() => fai(() => api.dividi(v.codice))}>Separa</button></li>
            ))}
          </ul>
        </div>
      )}
      {az.errore && <p className="and-errore" role="alert"><Icon name="alert-circle" size={15} /> {az.errore}</p>}
      <button type="button" className="and-btn" onClick={() => setAperta(true)}><Icon name="refresh-cw" size={16} /> Ha cambiato codice</button>
      {aperta && <Unisci c={c} onChiudi={() => setAperta(false)} onFatto={(nuovo) => { setAperta(false); vai(`clienti/${nuovo}`); }} />}
    </section>
  );
}

function Unisci({ c, onChiudi, onFatto }) {
  const az = useAzione();
  const [testo, setTesto] = useState("");
  const [trovati, setTrovati] = useState(null);
  const [nuovo, setNuovo] = useState(null);
  const { fai } = az;
  useEffect(() => {
    if (testo.trim().length < 2) { setTrovati(null); return undefined; }
    let vivo = true;
    const t = setTimeout(async () => {
      const r = await fai(() => api.cercaCliente(testo));
      if (vivo && r.ok) setTrovati(r.esito.filter((x) => x.codice !== c.codice));
    }, 250);
    return () => { vivo = false; clearTimeout(t); };
  }, [testo, c.codice, fai]);

  const unisci = async () => { if ((await az.fai(() => api.unisci(c.codice, nuovo.codice))).ok) onFatto(nuovo.codice); };
  const errore = az.errore && <p className="and-errore" role="alert"><Icon name="alert-circle" size={15} /> {az.errore}</p>;
  if (nuovo) {
    return (
      <Finestra titolo="È lo stesso cliente?" onChiudi={onChiudi}
        piede={<><button type="button" className="and-btn leggero" onClick={() => { az.setErrore(null); setNuovo(null); }}>No, torna indietro</button><button type="button" className="and-btn pieno" disabled={az.occupato} onClick={unisci}>{az.occupato ? "Unisco…" : "Sì, unisci"}</button></>}>
        <div className="and-coppia">
          <p><small>Prima</small><b>{c.nome}</b>{c.codice}</p>
          <Icon name="chevron-down" size={24} />
          <p><small>Adesso</small><b>{nuovo.nome}</b>{nuovo.codice}{nuovo.citta && ` · ${nuovo.citta}`}</p>
        </div>
        <p>Diventano un cliente solo, con tutto lo storico. Potrai separarli quando vuoi.</p>
        {errore}
      </Finestra>
    );
  }
  return (
    <Finestra titolo="Qual è il codice nuovo?" onChiudi={onChiudi}>
      <label className="and-cerca-nuovo"><span>Nuovo codice o nome del cliente</span>
        <input type="text" value={testo} autoComplete="off" autoFocus onChange={(e) => setTesto(e.target.value)} />
      </label>
      {errore}
      {trovati && !trovati.length && <p>Nessun cliente trovato.</p>}
      {trovati?.length > 0 && (
        <ul className="and-trovati">
          {trovati.map((x) => <li key={x.codice}><button type="button" onClick={() => setNuovo(x)}><b>{x.nome}</b><small>{[x.codice, x.citta].filter(Boolean).join(" · ")}</small></button></li>)}
        </ul>
      )}
    </Finestra>
  );
}
