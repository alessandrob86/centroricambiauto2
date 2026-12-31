import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { Container } from "../../components/shared.jsx";
import { Finestra } from "../andamento/comuni.jsx";
import { quantoManca } from "../clienti/conti.js";
import * as api from "./api.js";
import { bello } from "./zone.js";
import { trovaClienti } from "../../lib/trovaClienti.js";
import { Casella, righeTrovate, nessunCliente } from "./Cerca.jsx";
import { ChiediClienti } from "./ChiediClienti.jsx";

const { useState, useEffect, useLayoutEffect, useCallback, useRef } = React;
const LEGGI = (c) => ({ nome: c.ragione_sociale, codici: [c.codice_cliente], citta: c.citta });

/* ============================================================
   PROMOZIONI — a chi dei miei clienti le ho proposte, e che cosa ha detto.
   Quando un cliente dice sì la proposta parte per l'ufficio ordini, come dalla scheda del cliente.
   Al cliente non arriva niente. Si usa soprattutto dal telefono: si cerca il cliente e si risponde da lì.
   ============================================================ */

function useLeggi(f, chiavi) {
  const [s, setS] = useState({ dati: null, errore: null });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- contano le chiavi
  const leggi = useCallback(async () => { try { const dati = await f(); setS({ dati, errore: null }); return dati; } catch (e) { setS((x) => ({ ...x, errore: e.message })); return null; } }, chiavi);
  useEffect(() => { setS({ dati: null, errore: null }); leggi(); }, [leggi]);
  return { ...s, leggi };
}
function Locandina({ percorso, titolo, apri = false }) {
  const [url, setUrl] = useState(null);
  useEffect(() => { let vivo = true; setUrl(null); api.immagine(percorso).then((u) => { if (vivo) setUrl(u); }, () => {}); return () => { vivo = false; }; }, [percorso]);
  if (!percorso || !url) return <span className="rv-locandina vuota"><Icon name="tag" size={26} /></span>;
  const img = <img src={url} alt={`Locandina: ${titolo}`} loading="lazy" onError={() => setUrl(null)} />;
  return apri ? <a className="rv-locandina" href={url} target="_blank" rel="noopener noreferrer">{img}</a> : <span className="rv-locandina">{img}</span>;
}
const Scade = ({ quando }) => { const q = quantoManca(quando); return <span className={q.urge ? "rv-scade urge" : "rv-scade"}>{q.testo[0].toUpperCase() + q.testo.slice(1)}</span>; };
const Guasto = ({ testo, riprova }) => <div className="rv-vuota" role="alert"><p>{testo}</p>{riprova && <button type="button" className="rv-btn" onClick={riprova}><Icon name="refresh-cw" size={16} /> Riprova</button>}</div>;

/* Che cosa è appena successo, in basso dove si vede anche a metà elenco. Un «no» toccato per sbaglio si annulla da qui. */
function Detto({ detto, onVia, dentro = false }) {
  const via = useRef(onVia); via.current = onVia;
  useEffect(() => { if (!detto) return undefined; const t = setTimeout(() => via.current(), detto.annulla ? 10000 : 6000); return () => clearTimeout(t); }, [detto]);
  return <div className={dentro ? "rv-detto dentro" : "rv-detto"} role="status">{detto && <p><span>{detto.testo}</span>{detto.annulla && <button type="button" onClick={detto.annulla}>Annulla</button>}</p>}</div>;
}
/* Sul telefono, quando si comincia a scrivere, la casella sale in cima: sotto restano i clienti trovati, non la tastiera. */
function useInCima(testo) {
  const segno = useRef(null), [alto, setAlto] = useState(0);
  useEffect(() => {
    const misura = () => { const h = document.querySelector(".hdr"); setAlto(h && getComputedStyle(h).position === "sticky" ? h.offsetHeight : 0); };
    misura(); window.addEventListener("resize", misura); return () => window.removeEventListener("resize", misura);
  }, []);
  const sali = () => { if (segno.current && window.matchMedia("(max-width: 900px)").matches) window.scrollTo({ top: segno.current.getBoundingClientRect().top + window.scrollY - alto, behavior: "instant" }); };
  /* a ogni lettera l'elenco si accorcia: si riparte dal primo, sennò resterebbe nascosto sotto la casella */
  useLayoutEffect(() => { if (testo) sali(); }, [testo]); // eslint-disable-line react-hooks/exhaustive-deps -- conta solo quello che si scrive
  return { segno, sali, stile: { "--rv-alto": `${alto}px` } };
}

export default function Promozioni({ scelta, onApri }) {
  const { dati, errore, leggi } = useLeggi(api.promozioni, []);
  const { dati: clienti, errore: guasto, leggi: rileggi } = useLeggi(api.clienti, []);
  const [testo, setTesto] = useState(""), [cliente, setCliente] = useState(null), risposto = useRef(false), cima = useInCima(testo);
  const p = scelta && dati?.promozioni.find((x) => x.id === scelta);
  if (errore) return <Guasto testo={errore} riprova={leggi} />;
  if (!dati) return <div className="rv-vuota" role="status"><p>Carico le promozioni…</p></div>;
  if (p) return <Una key={p.id} p={p} documenti={dati.documenti} onIndietro={() => onApri(null)} onCambiata={leggi} />;
  if (!dati.promozioni.length) return <div className="rv-vuota"><p>Adesso non ci sono promozioni da proporre.</p><ChiediClienti /></div>;
  const r = trovaClienti(clienti ?? [], testo), cerco = testo.trim() && (r.cerca || !clienti);
  return (
    <Container className="rv-largo">
      <span ref={cima.segno} className="rv-cima" />
      {dati.promozioni[0].clienti > 0 && <div className="rv-fissa" style={cima.stile}><Casella testo={testo} setTesto={setTesto} onFuoco={cima.sali} /></div>}
      {cerco ? (
        clienti ? (r.lista.length ? <ul className="rv-lista rv-trovati">{righeTrovate(r, (c) => (
          <li key={c.id}><button type="button" onClick={() => { risposto.current = false; setCliente(c.id); }}><span><b>{c.nome}</b><small>{[c.codice, bello(c.citta)].filter(Boolean).join(" · ")}</small></span><Icon name="chevron-right" size={20} /></button></li>
        ))}</ul> : <p className="rv-nessuno" role="status">{nessunCliente(testo)}</p>)
          : guasto ? <Guasto testo={guasto} riprova={rileggi} /> : <p role="status">Carico i clienti…</p>
      ) : (
        <ul className="rv-promo">
          {dati.promozioni.map((x) => {
            const restano = x.clienti - x.si - x.no;
            return (
              <li key={x.id}><button type="button" onClick={() => onApri(x.id)}>
                <Locandina percorso={x.immagine} titolo={x.titolo} />
                <span className="che"><b>{x.titolo}</b><Scade quando={x.valida_a} />
                  <span className="conti"><strong>{restano === 0 ? "Sentiti tutti" : restano === 1 ? "1 cliente da sentire" : `${restano} clienti da sentire`}</strong>{(x.si > 0 || x.no > 0) && <span>{x.si} sì · {x.no} no</span>}</span>
                  <span className="pista" aria-hidden="true"><i className="si" style={{ width: `${(x.si / Math.max(1, x.clienti)) * 100}%` }} /><i className="no" style={{ width: `${(x.no / Math.max(1, x.clienti)) * 100}%` }} /></span></span>
                <Icon name="chevron-right" size={20} />
              </button></li>
            );
          })}
        </ul>
      )}
      {(!cerco || (clienti && !r.lista.length)) && <ChiediClienti />}
      {cliente && <PromoCliente officina={cliente} onRisposto={() => { risposto.current = true; }} onChiudi={() => { setCliente(null); if (risposto.current) { setTesto(""); leggi(); } }} />}
    </Container>
  );
}

/* La descrizione può essere lunga: sul telefono se ne vedono due righe, il resto si apre. */
function Descrizione({ testo }) {
  const p = useRef(null), [tutta, setTutta] = useState(false), [lunga, setLunga] = useState(false);
  useLayoutEffect(() => { const m = () => { if (p.current && !tutta) setLunga(p.current.scrollHeight > p.current.clientHeight + 2); }; m(); window.addEventListener("resize", m); return () => window.removeEventListener("resize", m); }, [testo, tutta]);
  return <div className="rv-descrizione"><p ref={p} className={tutta ? "tutta" : ""}>{testo}</p>{(lunga || tutta) && <button type="button" className="rv-testo" onClick={() => setTutta(!tutta)}>{tutta ? "Chiudi" : "Leggi tutto"}</button>}</div>;
}

const VISTE = [["da", "Da sentire"], ["accettata", "Hanno detto sì", "Sì"], ["rifiutata", "Hanno detto no", "No"]];
/* Un tasto con la scritta lunga e quella corta, per il telefono. */
const Scritta = ({ lunga, corta }) => <><span className="rv-lunga">{lunga}</span><span className="rv-corta">{corta}</span></>;
function Una({ p, documenti, onIndietro, onCambiata }) {
  const { dati: clienti, errore, leggi } = useLeggi(() => api.promozione(p.id), [p.id]);
  const [vista, setVista] = useState("da"), [testo, setTesto] = useState(""), [proponi, setProponi] = useState(null), [detto, setDetto] = useState(null), [quanti, setQuanti] = useState(40), cima = useInCima(testo);
  if (errore) return <Guasto testo={errore} riprova={leggi} />;
  /* chi cerca un cliente lo trova sempre, anche se ha già risposto */
  const di = (v) => (clienti ?? []).filter((c) => (c.esito ?? "da") === v), r = trovaClienti(clienti ?? [], testo, LEGGI), lista = r.cerca ? r.lista : di(vista);
  const fatto = async (d) => { setTesto(""); await leggi(); setDetto(d); onCambiata(); };
  const riga = (c) => <Risposta key={c.officina_id} c={c} scheda={p.id} onProponi={() => { setDetto(null); setProponi(c); }} onFatto={fatto} />;
  return (
    <Container className="rv-largo rv-una">
      <button type="button" className="rv-btn piccolo rv-indietro" onClick={onIndietro}><Icon name="chevron-left" size={16} /> Tutte le promozioni</button>
      <header className="rv-promo-testa"><Locandina percorso={p.immagine} titolo={p.titolo} apri /><div><h2>{p.titolo}</h2><Scade quando={p.valida_a} /></div>{p.descrizione && <Descrizione testo={p.descrizione} />}</header>
      <span ref={cima.segno} className="rv-cima" />
      <div className="rv-fissa" style={cima.stile}>
        <Casella testo={testo} setTesto={(t) => { setTesto(t); setQuanti(40); }} onFuoco={cima.sali} />
        {!r.cerca && <div className="rv-viste" role="group" aria-label="Quali clienti">{VISTE.map(([id, nome, corto]) => <button key={id} type="button" aria-label={`${nome} ${clienti ? di(id).length : ""}`.trim()} aria-pressed={vista === id} onClick={() => { setVista(id); setQuanti(40); }}><Scritta lunga={nome} corta={corto ?? nome} /> <b>{clienti ? di(id).length : "…"}</b></button>)}</div>}
      </div>
      {!clienti && <p role="status">Carico i clienti…</p>}
      <ul className="rv-clienti">{r.cerca ? righeTrovate(r, riga, quanti) : lista.slice(0, quanti).map(riga)}</ul>
      {clienti && !lista.length && <p className="rv-nessuno" role="status">{r.cerca ? nessunCliente(testo) : { da: "Li hai sentiti tutti.", accettata: "Ancora nessuno.", rifiutata: "Nessuno ha detto no." }[vista]}</p>}
      {lista.length > quanti && <button type="button" className="rv-btn" onClick={() => setQuanti(quanti + 40)}>Mostra altri {Math.min(40, lista.length - quanti)}</button>}
      {proponi && <Proponi cliente={proponi} promozione={p} documenti={documenti} onChiudi={() => setProponi(null)} onInviata={async (t) => { setProponi(null); await fatto({ testo: t }); }} />}
      <Detto detto={detto} onVia={() => setDetto(null)} />
    </Container>
  );
}

/* Una riga: il cliente (o la promozione) e i due tasti. */
function Risposta({ c, scheda, titolo, sotto, onProponi, onFatto }) {
  const [occupato, setOccupato] = useState(false), [errore, setErrore] = useState(null);
  const fai = async (f, d) => { setOccupato(true); setErrore(null); try { await f(); await onFatto(d); } catch (e) { setErrore(e.message); } finally { setOccupato(false); } };
  const riapri = () => fai(() => api.riapri(scheda, c.officina_id), { testo: `${c.ragione_sociale} è di nuovo fra quelli da sentire.` });
  const si = <button type="button" className="rv-btn piccolo pieno" aria-label="Dice sì" disabled={occupato} onClick={onProponi}><Scritta lunga="Dice sì" corta="Sì" /></button>;
  return (
    <li>
      <span className="chi"><b>{titolo ?? c.ragione_sociale}</b><small>{sotto ?? [c.codice_cliente, bello(c.citta)].filter(Boolean).join(" · ")}</small>
        {c.esito && <small className="esito">{c.esito === "accettata" ? `Proposta inviata${c.quantita ? `, quantità ${c.quantita}` : ""}` : "Ha detto no"}{c.note ? ` · ${c.note}` : ""}</small>}</span>
      <span className="tasti">
        {!c.esito && <><button type="button" className="rv-btn piccolo" aria-label="Dice no" disabled={occupato} onClick={() => fai(() => api.diceNo(scheda, c.officina_id), { testo: `${c.ragione_sociale}: segnato che non gli interessa.`, annulla: riapri })}><Scritta lunga="Dice no" corta="No" /></button>{si}</>}
        {c.esito === "rifiutata" && <><button type="button" className="rv-btn piccolo" disabled={occupato} onClick={riapri}>Togli il no</button>{si}</>}
        {c.esito === "accettata" && <button type="button" className="rv-btn piccolo" disabled={occupato} onClick={onProponi}>Mandane un'altra</button>}
      </span>
      {errore && <p className="rv-errore" role="alert"><Icon name="alert-circle" size={16} /> <span>{errore}</span></p>}
    </li>
  );
}

/** Quanti pezzi, che documento, le note: poi parte per l'ufficio ordini. */
function Proponi({ cliente, promozione, documenti, onChiudi, onInviata }) {
  const [q, setQ] = useState("1"), [note, setNote] = useState(""), [doc, setDoc] = useState(cliente.documento_predefinito || ""), [occupato, setOccupato] = useState(false), [errore, setErrore] = useState(null);
  const passo = (d) => setQ((v) => String(Math.max(1, (Number(v) || 1) + d)));
  const invia = async (e) => {
    e.preventDefault(); if (occupato) return; setOccupato(true); setErrore(null);
    try {
      const r = await api.proponi({ scheda: promozione.id, officina: cliente.officina_id, quantita: Math.max(1, Math.round(Number(q)) || 1), note: note.trim(), documento: doc });
      if (r && r.emailed === false) throw new Error("L'email all'ufficio ordini non è partita. Riprova fra poco.");
      await onInviata(`Proposta per ${cliente.ragione_sociale} inviata all'ufficio ordini.`);
    } catch (x) { setErrore(x.message); setOccupato(false); }
  };
  return (
    <Finestra titolo={cliente.ragione_sociale} onChiudi={onChiudi}>
      <form className="rv-modulo rv-foglio" onSubmit={invia}>
        <p><b>{promozione.titolo}</b></p>
        <div className="rv-quanti"><span id="rv-q">Quantità</span><div><button type="button" onClick={() => passo(-1)} aria-label="Meno"><Icon name="minus" size={18} /></button><input type="number" inputMode="numeric" min="1" step="1" value={q} aria-labelledby="rv-q" onChange={(e) => setQ(e.target.value)} /><button type="button" onClick={() => passo(1)} aria-label="Più"><Icon name="plus" size={18} /></button></div></div>
        <label>Documento<select className="rv-campo" value={doc} onChange={(e) => setDoc(e.target.value)}><option value="">Quello che usa di solito</option>{documenti.map((d) => <option key={d.codice} value={d.codice}>{d.nome}{d.codice === cliente.documento_predefinito ? " (il suo solito)" : ""}</option>)}</select></label>
        <label>Note per l'ufficio<textarea className="rv-campo" rows={2} value={note} placeholder="Consegna, accordi presi…" onChange={(e) => setNote(e.target.value)} /></label>
        {errore && <p className="rv-errore" role="alert"><Icon name="alert-circle" size={16} /> <span>{errore}</span></p>}
        <button type="submit" className="rv-btn oro grande" disabled={occupato}><Icon name="mail" size={18} /> {occupato ? "Invio…" : "Invia all'ufficio ordini"}</button>
        <p className="rv-dove">Al cliente non arriva niente.</p>
      </form>
    </Finestra>
  );
}

/** Le promozioni per un cliente solo: dalla ricerca, o durante il giro mentre si è da lui. */
export function PromoCliente({ officina, onChiudi, onRisposto }) {
  const { dati, errore, leggi } = useLeggi(() => api.promoCliente(officina), [officina]);
  const [documenti, setDocumenti] = useState([]), [proponi, setProponi] = useState(null), [detto, setDetto] = useState(null);
  useEffect(() => { api.promozioni().then((r) => setDocumenti(r.documenti), () => {}); }, []);
  const fatto = async (d) => { onRisposto?.(); await leggi(); setDetto(d); };
  if (proponi) return <Proponi cliente={dati.cliente} promozione={proponi} documenti={documenti} onChiudi={() => setProponi(null)} onInviata={async (t) => { setProponi(null); await fatto({ testo: t }); }} />;
  return (
    <Finestra titolo={dati?.cliente.ragione_sociale ?? "Promozioni"} onChiudi={onChiudi}>
      <div className="rv-foglio">
        {dati && <p className="rv-chi">{[dati.cliente.codice_cliente, bello(dati.cliente.citta)].filter(Boolean).join(" · ")}</p>}
        {errore && <p className="rv-errore" role="alert"><Icon name="alert-circle" size={16} /> <span>{errore}</span></p>}
        {!dati && !errore && <p role="status">Un momento…</p>}
        <ul className="rv-clienti stretti">{dati?.promozioni.map((p) => <Risposta key={p.id} c={{ ...dati.cliente, ...p }} scheda={p.id} titolo={p.titolo} sotto={quantoManca(p.valida_a).testo} onProponi={() => { setDetto(null); setProponi(p); }} onFatto={fatto} />)}</ul>
        <Detto detto={detto} onVia={() => setDetto(null)} dentro />
      </div>
    </Finestra>
  );
}
