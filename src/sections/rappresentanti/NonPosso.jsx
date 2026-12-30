import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { Finestra } from "../andamento/comuni.jsx";
import { sposta } from "./giro.js";
import { giornoNumero, visiteDette, dove as zona } from "./parole.js";

const { useState, useEffect } = React;

/* ============================================================
   QUANDO UN GIORNO SALTA — la persona dice in che giorni non gira e che cosa fare dei suoi giri.
   Prima di premere vede già dove vanno a finire; dopo può sempre tornare indietro.
   ============================================================ */

const maiuscola = (t) => t[0].toUpperCase() + t.slice(1);
const cambia = (insieme, x) => { const n = new Set(insieme); if (n.has(x)) n.delete(x); else n.add(x); return n; };

export function NonPosso({ g, data, lunedi, onChiudi, onFatto }) {
  const passato = data < g.oggi;
  const [fila, setFila] = useState(null), [errore, setErrore] = useState(null), [volta, setVolta] = useState(0);
  const [assenti, setAssenti] = useState(() => new Set([data])), [come, setCome] = useState("avanti"), [altra, setAltra] = useState(false);
  useEffect(() => {
    let vivo = true; setErrore(null); g.prossime().then((f) => { if (!vivo) return; if (f) setFila(f); else setErrore("Il giro non è ancora pronto. Aspetta un momento e riprova."); }, (e) => { if (vivo) setErrore(e.message); });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- si legge una volta, all'apertura
  }, [volta]);
  const nome = (d) => giornoNumero(d, d > sposta(lunedi, 6));
  const giorni = (fila ?? []).flatMap((w) => w.stato), scelti = giorni.filter((x) => assenti.has(x.data)), quante = scelti.reduce((a, x) => a + x.visite, 0), fatte = scelti.some((x) => x.iniziato && x.visite);
  /* si sceglie fra i giorni ancora da fare; di quelli passati solo quello da cui si è partiti */
  const elenco = fila ? [...fila[0].stato.filter((x) => x.data >= g.oggi || x.data === data), ...(altra ? fila[1].stato : [])].filter((x) => x.gira || x.visite) : [];

  const mosse = (c) => {
    if (!quante) return "";
    const { mosse: m, restano } = g.dove(fila, assenti, c); if (restano.length || !m.length) return "Il posto lo cerco nelle settimane dopo.";
    const u = m.at(-1), una = ({ da, a }) => `${nome(da)} va a ${nome(a)}`;
    if (c === "coda") return m.length === 1 ? `Il giro di ${nome(u.da)} va a ${nome(u.a)}. Gli altri restano dove sono.` : `I giri vanno a ${m.map((x) => nome(x.a)).join(" e a ")}. Gli altri restano dove sono.`;
    return m.length <= 3 ? `${maiuscola(m.map(una).join(", "))}.` : `${maiuscola(una(m[0]))}, e così via: l'ultimo giro arriva a ${nome(u.a)}.`;
  };
  const scelte = fila && [
    { id: "avanti", nome: scelti.length > 1 || passato ? "Sposta tutto in avanti" : "Sposta tutto di un giorno", spiega: mosse("avanti"), fai: "Sposta i giri" },
    { id: "coda", nome: scelti.length > 1 ? "Metti i giri in coda" : "Metti il giro in coda", spiega: mosse("coda"), fai: "Metti in coda" },
    { id: "dividi", nome: "Riprogramma le visite", spiega: "Le metto nei posti liberi dei prossimi giorni, dove si allunga meno la strada.", fai: "Riprogramma" },
    { id: "cancella", nome: scelti.length > 1 ? "Cancella i giri" : "Cancella il giro", spiega: "Tolgo le visite. I clienti tornano fra quelli da proporre.", fai: scelti.length > 1 ? "Cancella i giri" : "Cancella il giro" },
  ];
  const conto = errore ? null : !fila ? "Guardo i prossimi giri…" : g.lavoro ?? (!scelti.length ? "Scegli almeno un giorno." : !quante ? "In questi giorni non ci sono visite da spostare." : `${maiuscola(visiteDette(quante))} da sistemare.${fatte ? " Quelle già fatte restano segnate." : ""}`);
  const vai = async () => { if (await g.nonPosso({ fila, assenti, come })) onFatto(); };
  const guasto = errore ?? g.errore;

  return (
    <Finestra titolo={passato ? "Visite non fatte" : g.mio ? "Non posso girare" : "Non può girare"} onChiudi={onChiudi} piede={(
      <div className="rv-sug-piede">
        {guasto && <p className="rv-errore" role="alert"><Icon name="alert-circle" size={16} /> <span>{guasto}</span></p>}
        {conto && <p role="status">{conto}</p>}
        <div>{errore ? <button type="button" className="rv-btn grande" onClick={() => setVolta(volta + 1)}><Icon name="refresh-cw" size={17} /> Riprova</button>
          : <button type="button" className={`rv-btn grande ${come === "cancella" ? "rosso" : "oro"}`} disabled={!fila || !quante || !!g.lavoro} onClick={vai}>{scelte?.find((s) => s.id === come).fai ?? "Sposta i giri"}</button>}</div>
      </div>
    )}>
      <div className="rv-sug rv-foglio alto">
        {fila ? (
          <>
            <section>
              <h4>{passato ? `In che giorni non ${g.mio ? "hai" : "ha"} girato?` : `In che giorni non ${g.mio ? "ci sei" : "c'è"}?`}</h4>
              <ul className="rv-sug-chi">
                {elenco.map((x) => (
                  <li key={x.data}><label>
                    <input type="checkbox" checked={assenti.has(x.data)} onChange={() => setAssenti(cambia(assenti, x.data))} />
                    <span>{maiuscola(nome(x.data))}</span><small>{x.visite ? visiteDette(x.visite) : "Nessuna visita"}</small>
                  </label></li>
                ))}
              </ul>
              {!altra && <button type="button" className="rv-testo" onClick={() => setAltra(true)}>Aggiungi la settimana dopo</button>}
            </section>
            <section>
              <h4 id="rv-salta-che">Che cosa faccio con le visite?</h4>
              <ul className="rv-salta" role="radiogroup" aria-labelledby="rv-salta-che">
                {scelte.map((s) => (
                  <li key={s.id}><label className={come === s.id ? "su" : ""}>
                    <input type="radio" name="rv-salta" checked={come === s.id} onChange={() => setCome(s.id)} />
                    <span><b>{s.nome}</b>{s.spiega && <small>{s.spiega}</small>}</span>
                  </label></li>
                ))}
              </ul>
            </section>
          </>
        ) : !errore && <p role="status">Guardo i prossimi giri…</p>}
      </div>
    </Finestra>
  );
}

/** Una visita sola: il cliente non c'era, o non si fa in tempo. */
export function Rimanda({ g, id, data, lunedi, onChiudi, onFatto }) {
  const c = g.perId.get(id), [dati, setDati] = useState(null), [errore, setErrore] = useState(null), [volta, setVolta] = useState(0);
  useEffect(() => {
    let vivo = true; setErrore(null); g.postiPer(id, data).then((r) => { if (!vivo) return; if (r) setDati(r); else setErrore("Il giro non è ancora pronto. Aspetta un momento e riprova."); }, (e) => { if (vivo) setErrore(e.message); });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- si cerca una volta, all'apertura
  }, [volta]);
  const posti = dati?.posti ?? [], buoni = posti.filter((p) => p.visite && !p.pieno && p.piu != null), meglio = buoni.sort((a, b) => a.piu - b.piu)[0] ?? posti.find((p) => !p.pieno) ?? null;
  const vai = async (a) => { if (await g.rimanda({ fila: dati.fila, id, da: data, a })) onFatto(); };
  const strada = (p) => (!p.visite ? "Giorno libero" : `${visiteDette(p.visite)} · ${zona(p.citta)}`), piu = (p) => (!p.visite || p.piu == null ? null : p.piu < 1 ? "di strada" : `+${p.piu} min`);
  const guasto = errore ?? g.errore;
  return (
    <Finestra titolo={g.mio ? "Quando ci torni?" : "Quando ci torna?"} onChiudi={onChiudi}>
      <div className="rv-sug rv-foglio alto stretto">
        <p>{c?.nome}{c?.citta ? `, ${c.citta}` : ""}</p>
        {guasto && <p className="rv-errore" role="alert"><Icon name="alert-circle" size={16} /> <span>{guasto}</span></p>}
        {errore ? <button type="button" className="rv-btn" onClick={() => setVolta(volta + 1)}><Icon name="refresh-cw" size={16} /> Riprova</button> : !dati ? <p role="status">Guardo i prossimi giri…</p> : (
          <>
            {meglio && <button type="button" className="rv-btn oro grande" disabled={!!g.lavoro} onClick={() => vai(meglio.data)}><Icon name="calendar-clock" size={19} /> {maiuscola(giornoNumero(meglio.data, meglio.data > sposta(lunedi, 6)))}</button>}
            {meglio && <p>{meglio.visite ? (meglio.piu < 1 ? "È il giorno migliore: è già di strada." : `È il giorno migliore: la strada si allunga di ${meglio.piu === 1 ? "un minuto" : `${meglio.piu} minuti`}.`) : "È il primo giorno libero."}</p>}
            {posti.length > 1 && <h4>Oppure scegli tu</h4>}
            <ul className="rv-lista">
              {posti.filter((p) => p !== meglio).map((p) => <li key={p.data}><button type="button" disabled={!!g.lavoro} onClick={() => vai(p.data)}><span><b>{maiuscola(giornoNumero(p.data, p.data > sposta(lunedi, 6)))}</b><small>{strada(p)}{p.pieno ? " · già pieno" : ""}</small></span>{piu(p) && <em>{piu(p)}</em>}</button></li>)}
              {!posti.length && <li className="nessuno">Nelle prossime settimane non ci sono giorni liberi.</li>}
            </ul>
            <button type="button" className="rv-btn allerta" disabled={!!g.lavoro} onClick={() => vai(null)}>Togli dal giro</button>
          </>
        )}
      </div>
    </Finestra>
  );
}
