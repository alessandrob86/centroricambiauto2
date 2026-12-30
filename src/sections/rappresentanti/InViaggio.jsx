import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { portami, googleMaps, giornoIso } from "./giro.js";
import { lungo, nomeGiorno, daControllare, minutiDetti } from "./parole.js";
import { PromoCliente } from "./Promozioni.jsx";
import { siPuoSaltare, Disfa } from "./Pannello.jsx";
import * as api from "./api.js";

const { useState, useEffect } = React;

/* Il telefono in viaggio: una visita alla volta, grande, e sotto tutte le altre della giornata. */
export default function InViaggio({ g, k, setK, lunedi, mio, onIndirizzo, onCambia, onNonPosso, onRimanda, onGiornata, onSettimana }) {
  const d = g.giorni[k], T = d.tappe, fatta = (id) => g.visite.has(`${id}|${d.data}`), quante = T.filter((t) => fatta(t.officina)).length;
  const prossima = T.findIndex((t) => !fatta(t.officina));
  const [scelta, setScelta] = useState(null), [promo, setPromo] = useState(null), [quantePromo, setQuantePromo] = useState(null);
  useEffect(() => setScelta(null), [k, lunedi]);
  const i = scelta != null && scelta < T.length ? scelta : prossima, t = T[i], c = t && g.perId.get(t.officina), dub = daControllare(c);
  /* si segna solo dal giorno prima in poi: quello che deve ancora venire non si può aver fatto */
  const segnabile = mio && d.data <= giornoIso(new Date());
  const idCliente = c?.id;
  useEffect(() => {
    setQuantePromo(null); if (!idCliente) return undefined; let vivo = true;
    api.promoCliente(idCliente).then((r) => { if (vivo) setQuantePromo(r.promozioni.filter((p) => !p.esito).length); }, () => {});
    return () => { vivo = false; };
  }, [idCliente, promo]);
  const salta = siPuoSaltare(g, d);
  const giorno = (n) => { const j = k + n; if (j < 0) onSettimana(-7, 4); else if (j > 4) onSettimana(7, 0); else setK(j); };
  const mete = T.map((x) => g.perId.get(x.officina)).filter(Boolean), link = mete.length > 1 ? googleMaps({ lat: g.partenza.lat, lon: g.partenza.lon }, mete) : [];
  const daDove = i > 0 ? g.perId.get(T[i - 1].officina)?.citta : g.partenza?.nome;

  return (
    <div className="rv-viaggio">
      <section className="rv-ora" aria-label="Prossima visita">
        <div className="rv-ora-su">
          <button type="button" aria-label="Giorno prima" onClick={() => giorno(-1)}><Icon name="chevron-left" size={20} /></button>
          <b>{d.data === g.oggi ? `Oggi, ${lungo(d.data).toLowerCase()}` : lungo(d.data)}</b>
          <button type="button" aria-label="Giorno dopo" onClick={() => giorno(1)}><Icon name="chevron-right" size={20} /></button>
        </div>
        {g.errore && <p className="rv-errore" role="alert"><Icon name="alert-circle" size={16} /> <span>{g.errore}</span></p>}
        {g.lavoro && <p className="rv-conto" role="status">{g.lavoro}</p>}
        {typeof g.avviso === "string" && <p className="rv-avviso" role="status">{g.avviso}</p>}
        <Disfa g={g} />
        {!g.pronto ? <p className="rv-conto" role="status">Carico il giro…</p> : !T.length ? (
          <div className="rv-niente">
            <h2>{d.gira ? "Nessuna visita" : d.festa ?? "Giorno libero dal giro"}</h2>
            {g.oggi <= d.data && (g.usati.size ? <button type="button" className="rv-btn oro grande" onClick={() => onCambia()}><Icon name="pencil" size={18} /> Cambia il giro</button> : (
              <>
                <button type="button" className="rv-btn oro grande" onClick={() => onCambia("suggerito")}><Icon name="route" size={19} /> Suggerisci un giro</button>
                <button type="button" className="rv-btn chiaro grande" onClick={() => onCambia("zero")}><Icon name="pencil" size={18} /> Crea da zero</button>
              </>
            ))}
          </div>
        ) : c ? (
          <>
            <p className="rv-conto">Visita {i + 1} di {T.length}{fatta(c.id) ? " · fatta" : ""}</p>
            {t.ora && <div className="rv-arrivo"><b>{t.ora}</b><span>{minutiDetti(t.min)}<br />da {daDove}</span></div>}
            <h2>{c.nome}</h2>
            <button type="button" className={`rv-riga${dub ? " dubbio" : ""}`} onClick={() => onIndirizzo(c.id)}>
              <Icon name="map-pin" size={20} /><span><b>{[c.via, c.citta].filter(Boolean).join(", ") || "Senza indirizzo"}</b><small>{dub ? (dub.forte ? "Da controllare prima di partire" : "Controlla che sia giusto") : c.nome_sede ? `Controllato · ${c.nome_sede}` : "Indirizzo controllato"}</small></span><Icon name="chevron-right" size={18} />
            </button>
            {c.telefono && <a className="rv-riga" href={`tel:${c.telefono.replace(/[^\d+]/g, "")}`}><Icon name="phone" size={19} /><span><b>{c.telefono}</b></span></a>}
            {quantePromo > 0 && <button type="button" className="rv-riga" onClick={() => setPromo(c.id)}><Icon name="tag" size={19} /><span><b>{quantePromo === 1 ? "Una promozione da proporre" : `${quantePromo} promozioni da proporre`}</b></span><Icon name="chevron-right" size={18} /></button>}
            <div className="rv-due">
              <a className="rv-btn oro grande" href={portami(c)} target="_blank" rel="noopener noreferrer"><Icon name="navigation" size={20} /> Portami lì</a>
              {segnabile && (fatta(c.id)
                ? <button type="button" className="rv-btn chiaro grande" onClick={() => { g.visita(c.id, d.data, false); setScelta(i); }}>Non è fatta</button>
                : <button type="button" className="rv-btn chiaro grande" onClick={() => { g.visita(c.id, d.data, true); setScelta(null); }}><Icon name="check" size={20} strokeWidth={3} /> Visita fatta</button>)}
            </div>
            {salta && !fatta(c.id) && <button type="button" className="rv-testo chiaro" disabled={!!g.lavoro} onClick={() => onRimanda(c.id)}><Icon name="calendar-clock" size={18} /> Rimanda a un altro giorno</button>}
          </>
        ) : (
          <div className="rv-niente"><h2>Giro finito</h2>{d.ritorno && <p>{quante === 1 ? "Una visita fatta" : `${quante} visite fatte`}. Rientro a {g.partenza?.nome} in {minutiDetti(d.ritorno.min)}.</p>}</div>
        )}
      </section>
      {T.length > 0 && (
        <ol aria-label={`Le visite di ${nomeGiorno(d.data)}`}>
          {T.map((x, j) => {
            const q = g.perId.get(x.officina), f = fatta(x.officina);
            return (
              <li key={x.officina} className={`${j === i ? "su" : ""}${f ? " fatta" : ""}`}>
                <button type="button" onClick={() => { setScelta(j); window.scrollTo({ top: 0, behavior: "smooth" }); }} aria-current={j === i ? "step" : undefined}>
                  <span className="filo"><b>{f ? <Icon name="check" size={16} strokeWidth={3} /> : j + 1}</b></span>
                  <span className="chi"><b>{q?.nome ?? "Cliente"}</b><small>{q?.citta}{f ? " · fatta" : ""}</small></span>
                  <span className="quando">{x.ora ?? "—"}</span>
                </button>
              </li>
            );
          })}
          {d.fine && <li className="rientro"><span className="filo"><i /></span><b>Rientro a {g.partenza?.nome}</b><span className="quando">{d.fine}</span></li>}
        </ol>
      )}
      {T.length > 0 && (
        <div className="rv-sotto">
          <button type="button" className="rv-btn grande" onClick={onGiornata}><Icon name="chart" size={18} /> Riepilogo della giornata</button>
          {d.data >= g.oggi && <button type="button" className="rv-btn grande" onClick={() => onCambia()}><Icon name="pencil" size={17} /> Cambia il giro</button>}
          {salta && <button type="button" className="rv-btn grande" disabled={!!g.lavoro} onClick={onNonPosso}><Icon name="calendar-x" size={18} /> {salta}</button>}
          {d.data >= g.oggi && link.map((l, j) => <a key={l} className="rv-btn grande" href={l} target="_blank" rel="noopener noreferrer"><Icon name="external-link" size={17} /> {link.length > 1 ? `Giro in Google Maps, parte ${j + 1}` : "Tutto il giro in Google Maps"}</a>)}
        </div>
      )}
      {promo && <PromoCliente officina={promo} onChiudi={() => setPromo(null)} />}
    </div>
  );
}
