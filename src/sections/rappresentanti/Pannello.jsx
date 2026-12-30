import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { corto, dove, visiteDette, tempoDetto, nomeGiorno, daControllare } from "./parole.js";
import { googleMaps, daIso, sposta } from "./giro.js";
import { delGiorno } from "./suggerisci.js";

const { useState, useEffect, useRef } = React;

/** Il giro di quel giorno si può ancora spostare? Fino a una settimana dopo: chi venerdì non ha girato lo sistema lunedì. */
export function siPuoSaltare(g, d) {
  if (!d.tappe.some((t) => !g.visite.has(`${t.officina}|${d.data}`)) || d.data < sposta(g.oggi, -7)) return null;
  return d.data < g.oggi ? "Visite non fatte" : g.mio ? "Non posso girare" : "Non può girare";
}
/** Che cosa è stato spostato, e il tasto per tornare indietro. */
export function Disfa({ g }) {
  if (!g.disfa) return null;
  return <div className="rv-avviso rv-disfa" role="status"><b>{g.disfa.testo}</b><button type="button" className="rv-btn piccolo" disabled={!!g.lavoro} onClick={g.annulla}>Annulla</button></div>;
}

/* La settimana, giorno per giorno: sul computer sta sopra la mappa, sul telefono è la pagina per cambiare il giro. */
export default function Pannello({ g, sel, setSel, tappa, setTappa, titolo, onIndirizzo, onAggiungi, onOrari, onSalva, onSuggerisci, onDaZero, onNonPosso, onRimanda, onGiornata, mano, telefono = false }) {
  const { giorni, perId, visite, oggi, vecchia } = g;
  const [svuota, setSvuota] = useState(false);
  const elenco = useRef(null);
  const tot = giorni.reduce((a, d) => ({ visite: a.visite + d.tappe.length, km: a.km + (d.km || 0), guida: a.guida + (d.guida || 0) }), { visite: 0, km: 0, guida: 0 });
  const conti = giorni.some((d) => d.conti);
  /* chi tocca una tappa sulla mappa la ritrova aperta nell'elenco */
  useEffect(() => { if (tappa) elenco.current?.querySelector(".rv-tappa-riga.su")?.scrollIntoView({ block: "nearest" }); }, [tappa]);
  const scelto = sel == null ? null : giorni[sel], mete = scelto?.tappe.map((t) => perId.get(t.officina)).filter(Boolean) ?? [];
  const link = scelto?.tappe.length ? googleMaps({ lat: g.partenza.lat, lon: g.partenza.lon }, mete) : [];

  const avviso = g.avviso && <p className="rv-avviso" role="status">{g.avviso.titolo ? <>{g.avviso.titolo}{g.avviso.perche.length > 0 && <span>{g.avviso.perche.map(([nome, n]) => `${nome} ${n}`).join(" · ")}</span>}</> : g.avviso}</p>;

  const avvisi = <>{avviso}<Disfa g={g} /></>;

  return (
    <section className={`rv-pannello${telefono ? " telefono" : ""}`} aria-label="La settimana">
      <header>
        <h2>{titolo}</h2>
        {!telefono && tot.visite > 0 && <button type="button" className="rv-btn piccolo" aria-pressed={sel == null} onClick={() => { setSel(null); setTappa(null); }}>Vedi tutto</button>}
      </header>
      {!vecchia && (
        <div className="rv-attrezzi">
          <button type="button" onClick={onOrari}><Icon name="clock" size={16} /> Orari e partenza</button>
          {tot.visite > 0 && <button type="button" onClick={onSuggerisci} disabled={!!g.lavoro}><Icon name="route" size={16} /> Suggerisci un giro</button>}
          {tot.visite > 0 && (svuota
            ? <span className="rv-sicuro">Tolgo tutto? <button type="button" onClick={() => { g.svuota(); setSvuota(false); setTappa(null); }}>Sì</button><button type="button" onClick={() => setSvuota(false)}>No</button></span>
            : <button type="button" onClick={() => setSvuota(true)}><Icon name="trash-2" size={16} /> Svuota</button>)}
        </div>
      )}
      {telefono && avvisi}
      <div className="rv-giorni" ref={elenco}>
        {giorni.map((d, k) => {
          const su = k === sel, n = d.tappe.length, daVedere = d.tappe.filter((t) => daControllare(perId.get(t.officina))?.forte).length, salta = siPuoSaltare(g, d);
          return (
            <div key={d.data} className={`rv-giorno-blocco${su ? " su" : ""}`}>
              <button type="button" className="rv-giorno-testa" aria-expanded={su} onClick={() => { setSel(su ? null : k); setTappa(null); }}>
                <span className="data"><b>{daIso(d.data).getDate()}</b>{corto(d.data)}</span>
                <span className="che">
                  <b>{!g.pronto ? nomeGiorno(d.data).replace(/^./, (x) => x.toUpperCase()) : n ? dove(d.tappe.map((t) => perId.get(t.officina)?.citta)) : d.festa && !d.gira ? d.festa : d.gira ? "Libero" : "Non giro"}</b>
                  <span className={d.tardi && !vecchia ? "tardi" : ""}>{!g.pronto ? "…" : n ? (d.conti ? `${visiteDette(n)} · faccio i conti…` : d.fine ? `${visiteDette(n)} · ${d.km} km · rientro ${d.fine}` : visiteDette(n)) : d.gira ? (d.dalle ? `Dalle ${d.dalle.replace(/^0/, "")} alle ${d.alle.replace(/^0/, "")}` : "Nessuna visita") : "Giorno libero dal giro"}</span>
                </span>
                {daVedere > 0 && !su && !vecchia && <span className="rv-bollo" title={daVedere === 1 ? "Un indirizzo da controllare" : `${daVedere} indirizzi da controllare`}><Icon name="map-pin" size={13} /> {daVedere}</span>}
                <Icon name={su ? "chevron-up" : "chevron-down"} size={18} />
              </button>
              {su && (
                <div className="rv-giorno-corpo">
                  {d.tardi && !vecchia && <p className="rv-tardi"><Icon name="clock" size={15} /> Torneresti alle {d.fine}, dopo le {delGiorno(g.opzioni, d).rientro.replace(/^0/, "")}. Togli o sposta una visita.</p>}
                  <ol>
                    {d.tappe.map((t, i) => {
                      const c = perId.get(t.officina), motivo = g.urgenze.get(t.officina)?.motivo, dub = daControllare(c), aperta = tappa === t.officina, fatta = visite.has(`${t.officina}|${d.data}`);
                      return (
                        <li key={t.officina} className={`rv-tappa-riga${aperta ? " su" : ""}`}>
                          <button type="button" className="rv-tappa-testa" aria-expanded={aperta} onClick={() => setTappa(aperta ? null : t.officina)}>
                            <span className={`num${fatta ? " fatta" : ""}`}>{fatta ? <Icon name="check" size={15} strokeWidth={3} /> : i + 1}</span>
                            <span className="chi"><b>{c?.nome ?? "Cliente"}</b>{dub?.forte && !fatta ? <span className="allerta">{dub.testo}</span> : <span>{c?.citta}{fatta ? " · fatta" : motivo ? ` · ${motivo}` : ""}</span>}</span>
                            <span className="ora">{t.ora ?? "—"}</span>
                          </button>
                          {aperta && (
                            <div className="rv-tappa-cose">
                              <p>{[c?.via, c?.citta].filter(Boolean).join(", ") || "Senza indirizzo"}{c?.telefono && <><br /><a href={`tel:${c.telefono.replace(/[^\d+]/g, "")}`}>{c.telefono}</a></>}</p>
                              {!vecchia && (
                                <div>
                                  <button type="button" className="rv-btn piccolo" onClick={() => onIndirizzo(t.officina)}><Icon name="map-pin" size={15} /> {c?.controllato ? "Cambia indirizzo" : "Controlla l'indirizzo"}</button>
                                  <span className="rv-frecce">
                                    <button type="button" aria-label="Prima" title="Prima" disabled={i === 0} onClick={() => g.muovi(t.officina, k, -1)}><Icon name="chevron-up" size={17} /></button>
                                    <button type="button" aria-label="Dopo" title="Dopo" disabled={i === n - 1} onClick={() => g.muovi(t.officina, k, 1)}><Icon name="chevron-down" size={17} /></button>
                                  </span>
                                  <select aria-label="Sposta a un altro giorno" value="" onChange={(e) => { if (e.target.value === "altra") { onRimanda(t.officina, k); return; } const a = Number(e.target.value); g.passaA(t.officina, k, a); setSel(a); }}>
                                    <option value="" disabled>Sposta a…</option>
                                    {giorni.map((x, j) => (j !== k && x.data >= oggi ? <option key={x.data} value={j}>{nomeGiorno(x.data)} {daIso(x.data).getDate()}</option> : null))}
                                    <option value="altra">Un'altra settimana…</option>
                                  </select>
                                  <button type="button" className="rv-btn piccolo allerta" onClick={() => { setTappa(null); g.togli(t.officina, k); }}>Togli</button>
                                </div>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                  {g.pronto && (n > 0 || (!vecchia && d.data >= oggi)) && (
                    <div className="rv-giorno-cose">
                      {!vecchia && d.data >= oggi && <button type="button" onClick={() => onAggiungi(k)}><Icon name="plus" size={16} /> Aggiungi un cliente</button>}
                      {n > 0 && <button type="button" onClick={() => onGiornata(k)}><Icon name="chart" size={16} /> Riepilogo della giornata</button>}
                      {!vecchia && d.data >= oggi && n > 2 && <button type="button" onClick={() => g.metteInOrdine(k)}><Icon name="route" size={16} /> Metti in ordine</button>}
                      {salta && <button type="button" disabled={!!g.lavoro || conti} onClick={() => onNonPosso(k)}><Icon name="calendar-x" size={16} /> {salta}</button>}
                      {n === 0 && <button type="button" onClick={() => g.giornoLibero(k, !d.gira)}>{d.gira ? "Questo giorno non giro" : "Questo giorno giro"}</button>}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <footer>
        {g.errore && <p className="rv-errore" role="alert"><Icon name="alert-circle" size={16} /> <span>{g.errore}</span></p>}
        {!telefono && avvisi}
        {tot.visite === 0 && !vecchia ? (
          <>
            <p>{g.lavoro ?? (g.sporco ? "La settimana è vuota. Salvala così, oppure prepara un altro giro." : mano ? (telefono ? "Apri un giorno e tocca «Aggiungi un cliente»." : "Tocca un cliente sulla mappa, o scrivi il suo nome nella casella in alto.") : "Ti propongo io chi andare a trovare, oppure scegli tu i clienti uno per uno.")}</p>
            <button type="button" className="rv-btn oro grande" disabled={!!g.lavoro} onClick={onSuggerisci}><Icon name="route" size={19} /> Suggerisci un giro</button>
            {!mano && <button type="button" className="rv-btn grande" disabled={!!g.lavoro} onClick={onDaZero}><Icon name="pencil" size={17} /> Crea da zero</button>}
            {g.sporco && <button type="button" className="rv-btn grande" disabled={!!g.lavoro || conti} onClick={onSalva}>Salva la settimana</button>}
          </>
        ) : (
          <>
            <p><b>{visiteDette(tot.visite)}</b> · {tot.km} km · {tempoDetto(tot.guida)} in auto</p>
            {!vecchia && (
              <div className="rv-salva">
                {g.sporco || g.lavoro ? <button type="button" className="rv-btn oro grande" disabled={!!g.lavoro || conti} onClick={onSalva}>{g.lavoro ?? "Salva la settimana"}</button>
                  : <span className="rv-salvata" role="status"><Icon name="check" size={18} strokeWidth={3} /> Salvata</span>}
                {!g.sporco && !g.lavoro && link.length === 1 && <a className="rv-btn grande" href={link[0]} target="_blank" rel="noopener noreferrer"><Icon name="external-link" size={16} /> Google Maps</a>}
              </div>
            )}
            {!vecchia && !g.sporco && !g.lavoro && link.length > 1 && <div className="rv-salva">{link.map((l, i) => <a key={l} className="rv-btn grande" href={l} target="_blank" rel="noopener noreferrer"><Icon name="external-link" size={16} /> Google Maps {i + 1}</a>)}</div>}
            {!vecchia && !g.sporco && !g.lavoro && sel == null && <p className="piccolo">Apri un giorno per portarlo in Google Maps.</p>}
          </>
        )}
      </footer>
    </section>
  );
}
