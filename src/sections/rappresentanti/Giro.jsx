import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { Finestra } from "../andamento/comuni.jsx";
import { impostaGuardia } from "../../lib/guardia.js";
import { useGiro, LONTANO } from "./useGiro.js";
import { sposta, settimanaGiusta, lunediDi } from "./giro.js";
import Settimane from "./Settimane.jsx";
import { trovaClienti } from "../../lib/trovaClienti.js";
import { Casella, righeTrovate, nessunCliente } from "./Cerca.jsx";
import { nomeSettimana, nomeGiorno, giornoNumero, daQuanto, minutiDetti, daControllare, SEGNATI } from "./parole.js";
import Mappa from "./Mappa.jsx";
import Pannello from "./Pannello.jsx";
import InViaggio from "./InViaggio.jsx";
import Sede from "./Sede.jsx";
import Orari from "./Orari.jsx";
import Suggerisci from "./Suggerisci.jsx";
import Giornata from "./Giornata.jsx";
import { NonPosso, Rimanda } from "./NonPosso.jsx";

const { useState, useEffect, useMemo, useRef } = React;

/* ============================================================
   GIRO VISITE — la settimana di un rappresentante sulla mappa.
   Sul computer si prepara; sul telefono si fa, una visita alla volta.
   ============================================================ */

const TELEFONO = "(max-width: 900px)";
function useSchermo(domanda) {
  const [si, setSi] = useState(() => window.matchMedia(domanda).matches);
  useEffect(() => { const m = window.matchMedia(domanda), f = () => setSi(m.matches); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, [domanda]);
  return si;
}
/* chi si può aggiungere al giro */

/** La scheda di un cliente toccato sulla mappa: chi è, perché conviene, e il tasto per metterlo nel giro. */
function Scheda({ g, id, sel, onChiudi, onIndirizzo, onMesso }) {
  const c = g.perId.get(id), u = g.urgenze.get(id), e = g.extra[id], gia = g.giorni.findIndex((d) => d.tappe.some((t) => t.officina === id));
  const possibili = g.giorni.map((d, k) => k).filter((k) => g.giorni[k].data >= g.oggi && k !== gia);
  const consiglio = sel != null && possibili.includes(sel) ? sel : e?.giorno ?? possibili.find((k) => g.giorni[k].gira) ?? possibili[0];
  const [altro, setAltro] = useState(null), k = altro ?? consiglio, piu = e?.minuti?.[k];
  if (!c) return null;
  const metti = () => { onMesso(k); if (gia >= 0) g.passaA(id, gia, k); else g.aggiungi(id, k); };
  return (
    <div className="rv-scheda">
      <header><h3>{c.nome}</h3><button type="button" onClick={onChiudi} aria-label="Chiudi"><Icon name="x" size={18} /></button></header>
      <p>{[c.via, c.citta].filter(Boolean).join(", ")}</p>
      {u?.motivo && <p className={`perche ${u.gruppo}`}>{u.motivo}</p>}
      <p>{daQuanto(c.vista, g.oggi)}</p>
      {gia >= 0 ? <p><b>È già nel giro di {nomeGiorno(g.giorni[gia].data)}.</b></p> : u?.altrove && <p><b>È già nel giro di {giornoNumero(u.altrove, true)}.</b></p>}
      {k != null && !g.vecchia && (
        <>
          {gia < 0 && piu != null && g.giorni[k].tappe.length > 0 && <p>{piu < 1 ? `È di strada nel giro di ${nomeGiorno(g.giorni[k].data)}` : `Il giro di ${nomeGiorno(g.giorni[k].data)} si allunga di ${minutiDetti(piu)}`}</p>}
          <button type="button" className="rv-btn pieno" onClick={metti}>{gia >= 0 ? "Sposta" : "Aggiungi"} a {nomeGiorno(g.giorni[k].data)}</button>
          {possibili.length > 1 && <div className="altri" role="group" aria-label="In che giorno">{possibili.map((j) => <button key={j} type="button" aria-pressed={j === k} onClick={() => setAltro(j)}>{nomeGiorno(g.giorni[j].data).slice(0, 3)}</button>)}</div>}
        </>
      )}
      <button type="button" className="rv-testo" onClick={() => onIndirizzo(id)}>{c.controllato ? "Cambia indirizzo" : "Controlla l'indirizzo"}</button>
    </div>
  );
}

export default function Giro({ io, barra, onNavigate }) {
  const telefono = useSchermo(TELEFONO);
  const [chi, setChi] = useState(null);                               // null = il mio giro
  const persone = io.persone?.filter((p) => p.id !== io.id) ?? [], persona = persone.find((p) => p.id === chi);
  const hoClienti = !io.vede_tutto || io.persone?.some((p) => p.id === io.id);
  useEffect(() => { if (!hoClienti && !chi && persone[0]) setChi(persone[0].id); }, [hoClienti, chi, persone]);
  const [lunedi, setLunedi] = useState(() => settimanaGiusta());
  if (!hoClienti && !chi) return <div className="rv-vuota"><p>Nessuno ha ancora clienti assegnati.</p></div>;
  return <Dentro key={`${chi}`} {...{ io, barra, onNavigate, telefono, chi, setChi, persone, persona, hoClienti, lunedi, setLunedi }} />;
}

function Dentro({ io, barra, onNavigate, telefono, chi, setChi, persone, persona, hoClienti, lunedi, setLunedi }) {
  const [prepara, setPrepara] = useState(false);                      // sul telefono: sto cambiando il giro, non lo sto facendo
  const g = useGiro({ chi, filiale: persona ? persona.filiale : io.filiale, lunedi, subito: !telefono || prepara });
  const [sel, setSel] = useState(null), [tappa, setTappa] = useState(null), [scheda, setScheda] = useState(null);
  const [sede, setSede] = useState(null), [orari, setOrari] = useState(false), [aggiungi, setAggiungi] = useState(null), [testo, setTesto] = useState(""), [lascia, setLascia] = useState(null), [quale, setQuale] = useState(false);
  const [chiede, setChiede] = useState(false), [mano, setMano] = useState(false);   // il giro suggerito, e quello fatto da zero
  const [salta, setSalta] = useState(null), [rinvia, setRinvia] = useState(null), [giornata, setGiornata] = useState(null);   // un giorno che salta, una visita da rimandare, il riepilogo di un giorno
  const casella = useRef(null), radice = useRef(null);

  /* si parte dal giorno di oggi, se è in questa settimana */
  const aperta = useRef(null), voluto = useRef(null);
  useEffect(() => {
    if (!g.pronto || aperta.current === lunedi) return;
    aperta.current = lunedi; setTappa(null); setScheda(null); setMano(false);
    const oggi = g.giorni.findIndex((d) => d.data === g.oggi), primo = g.giorni.findIndex((d) => d.tappe.length);
    if (voluto.current != null) setSel(voluto.current); else if (telefono) setSel(oggi >= 0 ? oggi : Math.max(0, primo)); else setSel(oggi >= 0 && g.giorni[oggi].tappe.length ? oggi : null);
    voluto.current = null;
  }, [g.pronto, g.giorni, g.oggi, lunedi, telefono]);
  /* mentre arriva un'altra settimana la mappa resta com'era: niente salti avanti e indietro */
  const disegno = useRef({ giorni: [], sel: null }); if (g.pronto) disegno.current = { giorni: g.giorni, sel };

  /* chi ha cambiato il giro e non l'ha salvato viene avvisato prima di andarsene */
  const sporco = useRef(false); sporco.current = g.sporco;
  useEffect(() => {
    const via = (e) => { if (sporco.current) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", via);
    const togli = impostaGuardia(() => { if (!sporco.current) return true; const si = window.confirm("Il giro non è salvato. Vuoi uscire e perdere le modifiche?"); if (si) sporco.current = false; return si; });
    return () => { window.removeEventListener("beforeunload", via); togli(); };
  }, []);
  /* in viaggio c'è sempre un giorno davanti: quello scelto, altrimenti oggi o il primo con delle visite */
  const qui = sel ?? Math.max(0, g.giorni.some((d) => d.data === g.oggi) ? g.giorni.findIndex((d) => d.data === g.oggi) : g.giorni.findIndex((d) => d.tappe.length));
  const vaiA = (f) => { if (g.sporco) setLascia(() => f); else f(); };
  const vaiAllaSettimana = (l) => vaiA(() => setLunedi(l));

  /* l'altezza: dal punto in cui comincia fino in fondo allo schermo */
  useEffect(() => {
    if (telefono) return undefined;
    const m = () => { const r = radice.current; if (r) r.style.setProperty("--rv-su", `${Math.round(r.getBoundingClientRect().top + window.scrollY)}px`); };
    m(); const o = new ResizeObserver(m); o.observe(document.body); window.addEventListener("resize", m);
    return () => { o.disconnect(); window.removeEventListener("resize", m); };
  }, [telefono, g.conClienti]);

  const suggeriti = useMemo(() => {
    if (!g.clienti || g.vecchia) return [];
    const tetto = !g.usati.size || (sel != null && !g.giorni[sel].tappe.length) ? Infinity : sel == null ? 30 : 25;   // un giorno vuoto può cominciare ovunque
    return g.clienti.filter((c) => c.lat != null && !g.usati.has(c.id) && (g.urgenze.get(c.id)?.u ?? 0) > 0).map((c) => { const gr = g.urgenze.get(c.id).gruppo, e = g.extra[c.id]; return { id: c.id, nome: c.nome, lat: c.lat, lon: c.lon, tipo: SEGNATI.has(gr) ? gr : "tempo", piu: sel != null ? e?.minuti?.[sel] : e?.minuti?.[e.giorno] }; })
      .filter((s) => tetto === Infinity || (s.piu != null && s.piu <= tetto)).sort((a, b) => (a.tipo === "tempo") - (b.tipo === "tempo") || (a.piu ?? 0) - (b.piu ?? 0)).slice(0, 90);
  }, [g.clienti, g.usati, g.urgenze, g.extra, sel, g.vecchia]);
  const fatte = g.visite;

  const preparala = async (scelte) => { setChiede(false); setScheda(null); setTappa(null); await g.prepara(scelte); if (!telefono) setSel(null); };   // e poi si guarda tutta la settimana
  /* da zero: si apre il primo giorno buono, pronto a ricevere i clienti */
  const daZero = () => {
    const buono = (k) => k != null && g.giorni[k].gira && g.giorni[k].data >= g.oggi, k = buono(sel) ? sel : g.giorni.findIndex((_, j) => buono(j)), qui = k >= 0 ? k : g.giorni.findIndex((d) => d.data >= g.oggi);
    if (qui < 0) return; setMano(true); setSel(qui); if (telefono) setAggiungi(qui); else casella.current?.focus();
  };
  const crea = { onSuggerisci: () => setChiede(true), onDaZero: daZero, mano };
  const inRitardo = { onNonPosso: (k) => { g.setErrore(null); setSalta(g.giorni[k].data); }, onRimanda: (id, k) => { g.setErrore(null); setRinvia({ id, data: g.giorni[k].data }); }, onGiornata: setGiornata };
  const sistemato = () => { setSalta(null); setRinvia(null); setTappa(null); setScheda(null); window.scrollTo({ top: 0 }); };

  /* gli indirizzi si controllano anche in fila: dopo uno si passa al prossimo dubbio dello stesso giorno */
  const prossimo = (id) => { const d = g.giorni.find((x) => x.tappe.some((t) => t.officina === id)); return d?.tappe.map((t) => t.officina).find((x) => x !== id && daControllare(g.perId.get(x))?.forte) ?? null; };
  const finestre = (
    <>
      {sede && <Sede key={sede} cliente={g.perId.get(sede)} zona={g.zona} partenza={g.partenza} telefono={telefono} prossimo={prossimo(sede)} onProssimo={setSede} onChiudi={() => setSede(null)}
        onCambiato={async () => { const rifatto = await g.indirizzoCambiato(sede); if (rifatto && telefono && !prepara) await g.salva(); }} />}
      {orari && <Orari g={g} onChiudi={() => setOrari(false)} />}
      {chiede && <Suggerisci g={g} lunedi={lunedi} onSettimana={vaiAllaSettimana} onChiudi={() => { if (!lascia) setChiede(false); }} onFatto={preparala} />}
      {quale && <Finestra titolo="Che settimana vuoi vedere?" onChiudi={() => setQuale(false)}><div className="rv-foglio"><Settimane g={g} lunedi={lunedi} onScegli={(l) => { setQuale(false); vaiAllaSettimana(l); }} /></div></Finestra>}
      {salta && <NonPosso g={g} data={salta} lunedi={lunedi} onChiudi={() => setSalta(null)} onFatto={sistemato} />}
      {rinvia && <Rimanda g={g} {...rinvia} lunedi={lunedi} onChiudi={() => setRinvia(null)} onFatto={sistemato} />}
      {giornata != null && g.giorni[giornata] && <Giornata g={g} k={giornata} onChiudi={() => setGiornata(null)} />}
      {aggiungi != null && <Aggiungi g={g} k={aggiungi} onChiudi={() => setAggiungi(null)} />}
      {lascia && (
        <Finestra titolo="Il giro non è salvato" onChiudi={() => setLascia(null)} piede={<><button type="button" className="rv-btn" onClick={() => { const f = lascia; setLascia(null); f(); }}>Non salvare</button><button type="button" className="rv-btn oro" onClick={async () => { const f = lascia; if (await g.salva()) { setLascia(null); f(); } }}>Salva e continua</button></>}>
          <p>Se vai avanti senza salvare, le modifiche si perdono.</p>
          {g.errore && <p className="rv-errore" role="alert"><Icon name="alert-circle" size={16} /> <span>{g.errore}</span></p>}
        </Finestra>
      )}
    </>
  );
  const diChi = persone.length > 0 && (
    <label className="rv-di-chi"><span>Giro di</span>
      <select value={chi ?? ""} onChange={(e) => { const v = e.target.value || null; vaiA(() => setChi(v)); }}>{hoClienti && <option value="">me</option>}{persone.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
    </label>
  );
  const settimane = (
    <div className="rv-settimane">
      <button type="button" aria-label="Settimana prima" onClick={() => vaiAllaSettimana(sposta(lunedi, -7))}><Icon name="chevron-left" size={18} /></button>
      <button type="button" className="nome" aria-haspopup="dialog" title="Scegli la settimana" onClick={() => setQuale(true)}>{nomeSettimana(lunedi, sposta(lunedi, 4))} <Icon name="chevron-down" size={16} /></button>
      <button type="button" aria-label="Settimana dopo" disabled={lunedi >= sposta(lunediDi(new Date()), 7 * LONTANO)} onClick={() => vaiAllaSettimana(sposta(lunedi, 7))}><Icon name="chevron-right" size={18} /></button>
    </div>
  );

  if (g.errore && !g.pronto) return <>{barra(telefono ? null : settimane)}<div className="rv-vuota" role="alert"><p>{g.errore}</p><button type="button" className="rv-btn" onClick={g.ricarica}><Icon name="refresh-cw" size={16} /> Riprova</button></div></>;
  if (!g.conClienti || (telefono && sel === null && !g.pronto)) return <>{barra(telefono ? null : settimane)}<div className="rv-vuota" role="status"><p>Carico il giro…</p></div></>;
  if (!g.clienti.length) return <>{barra(null)}<div className="rv-vuota">{diChi}<p>{persona ? `${persona.nome} non ha ancora clienti assegnati.` : "Non hai ancora clienti assegnati. Chiedi all'ufficio di darteli."}</p></div></>;

  if (telefono) {
    return (
      <>
        {barra(null)}
        {prepara ? (
          <div className="rv-cambia">
            <div className="rv-cambia-su"><button type="button" className="rv-btn piccolo" onClick={() => { if (g.sporco) setLascia(() => () => { setPrepara(false); g.ricarica(); }); else setPrepara(false); }}><Icon name="chevron-left" size={16} /> Torna al giro</button>{settimane}</div>
            {diChi && <div className="rv-cambia-su">{diChi}</div>}
            <Pannello g={g} sel={sel} setSel={setSel} tappa={tappa} setTappa={setTappa} titolo="Cambia il giro" telefono {...crea} {...inRitardo} onSalva={async () => { if (await g.salva()) { setPrepara(false); window.scrollTo(0, 0); } }} onIndirizzo={setSede} onAggiungi={setAggiungi} onOrari={() => setOrari(true)} />
          </div>
        ) : <InViaggio g={g} k={qui} setK={setSel} lunedi={lunedi} onSettimana={(n, k) => { voluto.current = k; setLunedi(sposta(lunedi, n)); }} mio={!chi} onIndirizzo={setSede} onNonPosso={() => inRitardo.onNonPosso(qui)} onRimanda={(id) => inRitardo.onRimanda(id, qui)} onGiornata={() => setGiornata(qui)} onCambia={(come) => { setTappa(null); setPrepara(true); if (come === "suggerito") setChiede(true); else if (come === "zero") daZero(); }} />}
        {finestre}
      </>
    );
  }
  const trovati = trovaClienti(g.clienti, testo);
  return (
    <>
      {barra(settimane)}
      <div className="rv-giro" ref={radice}>
        <Mappa giorni={disegno.current.giorni} sel={disegno.current.sel} partenza={g.partenza} perId={g.perId} suggeriti={suggeriti} fatte={fatte} scheda={scheda} margine={MARGINE}
          onTappa={(id) => { setScheda(null); setTappa(id); }} onSuggerito={(id) => { setTappa(null); setScheda(id); }} onGiorno={(k) => { setSel(k); setScheda(null); }} onChiudi={() => setScheda(null)}
          contenuto={scheda && <Scheda key={scheda} g={g} id={scheda} sel={sel} onChiudi={() => setScheda(null)} onIndirizzo={setSede} onMesso={(k) => { setScheda(null); setSel(k); }} />} />
        <Pannello g={g} sel={sel} setSel={(k) => { setSel(k); setScheda(null); }} tappa={tappa} setTappa={(t) => { setTappa(t); setScheda(null); }} titolo={diChi || "Il giro della settimana"} {...crea} {...inRitardo} onSalva={g.salva} onIndirizzo={setSede}
          onAggiungi={() => { casella.current?.focus(); }} onOrari={() => setOrari(true)} />
        {!g.vecchia && (
          <div className="rv-cerca">
            <label><Icon name="search" size={18} /><input ref={casella} type="search" autoComplete="off" spellCheck={false} value={testo} placeholder="Nome o numero da aggiungere" aria-label="Cerca un cliente da aggiungere" onChange={(e) => setTesto(e.target.value)} /></label>
            {trovati.cerca && (
              <ul>
                {righeTrovate(trovati, (c) => { const gia = g.giorni.find((d) => d.tappe.some((t) => t.officina === c.id)); return <li key={c.id}><button type="button" onClick={() => { setTesto(""); if (c.lat == null) setSede(c.id); else { setTappa(null); setScheda(c.id); } }}><b>{c.nome}</b><span>{c.citta}{gia ? ` · già ${nomeGiorno(gia.data)}` : g.urgenze.get(c.id)?.altrove ? ` · già ${giornoNumero(g.urgenze.get(c.id).altrove, true)}` : c.lat == null ? " · indirizzo da trovare" : ""}</span></button></li>; })}
                {!trovati.lista.length && <li className="nessuno">{nessunCliente(testo)}</li>}
              </ul>
            )}
          </div>
        )}
        {!g.vecchia && suggeriti.length > 0 && (
          <div className="rv-legenda">
            {g.gruppi ? <><span><i className="fermi" />Non compra più</span><span><i className="calo" />Compra molto meno</span></> : g.gruppi === null && <button type="button" onClick={() => onNavigate("rappresentanti/andamento")}>Apri Andamento per vedere chi non compra più</button>}
            <span><i className="tempo" />{g.gruppi ? "Da andare a trovare" : "Clienti da andare a trovare"}</span>
          </div>
        )}
        {g.lavoro && <p className="rv-lavoro" role="status">{g.lavoro}</p>}
      </div>
      {finestre}
    </>
  );
}
const MARGINE = { left: 440, top: 90, right: 90, bottom: 120 };

/* Sul telefono: la lista di chi si può aggiungere a un giorno, prima quelli di strada. */
function Aggiungi({ g, k, onChiudi }) {
  const [testo, setTesto] = useState("");
  const d = g.giorni[k], liberi = g.clienti.filter((c) => !g.usati.has(c.id));
  const r = trovaClienti(liberi, testo), lista = r.cerca ? r.lista : liberi.filter((c) => g.extra[c.id]?.minuti?.[k] != null).sort((a, b) => (g.extra[a.id].minuti[k] - g.urgenze.get(a.id).u / 4) - (g.extra[b.id].minuti[k] - g.urgenze.get(b.id).u / 4)).slice(0, 20);
  return (
    <Finestra titolo={`Aggiungi a ${nomeGiorno(d.data)}`} onChiudi={onChiudi}>
      <Casella testo={testo} setTesto={setTesto} />
      <ul className="rv-lista rv-foglio alto">
        {righeTrovate(r.cerca ? r : { lista, esatti: lista.length }, (c) => {
          const piu = g.extra[c.id]?.minuti?.[k], gr = g.urgenze.get(c.id)?.motivo;
          return <li key={c.id}><button type="button" onClick={() => { onChiudi(); g.aggiungi(c.id, k); }}><span><b>{c.nome}</b><small>{c.citta} · {gr ?? daQuanto(c.vista, g.oggi)}</small></span>{piu != null && d.tappe.length > 0 && <em>{piu < 1 ? "di strada" : `+${piu} min`}</em>}</button></li>;
        })}
        {!lista.length && <li className="nessuno">{r.cerca ? nessunCliente(testo) : g.lavoro ?? "Scrivi il nome di un cliente."}</li>}
      </ul>
    </Finestra>
  );
}
