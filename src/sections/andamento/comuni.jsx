import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { AreaChiusa } from "./api.js";
import { MESI, MESI_CORTI } from "./leggi.js";
import { euro, euroCorto, tacche, variazione } from "./conti.js";

const { useState, useEffect, useRef, useCallback, useContext } = React;

/** Come si richiude l'area da qualunque punto: la passa index.jsx. */
export const Porta = React.createContext(() => {});

/** Legge dal database e tiene a schermo i dati di prima mentre arrivano i nuovi. */
export function useDati(leggi, chiavi) {
  const chiudi = useContext(Porta);
  const [s, setS] = useState({ dati: null, errore: null, carica: true });
  const giro = useRef(0);
  const vai = useCallback(async () => {
    const mio = ++giro.current;
    setS((x) => ({ ...x, carica: true, errore: null }));
    try {
      const dati = await leggi();
      if (mio === giro.current) setS({ dati, errore: null, carica: false });
    } catch (e) {
      if (mio !== giro.current) return;
      if (e instanceof AreaChiusa) chiudi("tempo");
      else setS((x) => ({ ...x, errore: e.message, carica: false }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `leggi` cambia a ogni disegno: contano le chiavi
  }, chiavi);
  useEffect(() => { vai(); return () => { giro.current += 1; }; }, [vai]);
  return { ...s, ricarica: vai };
}

/** Un'azione con il suo «sto lavorando» e il suo errore. */
export function useAzione() {
  const chiudi = useContext(Porta);
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState(null);
  const fai = useCallback(async (f) => {
    setOccupato(true); setErrore(null);
    try { return { ok: true, esito: await f() }; } catch (e) {
      if (e instanceof AreaChiusa) chiudi("tempo"); else setErrore(e.message);
      return { ok: false };
    } finally { setOccupato(false); }
  }, [chiudi]);
  return { fai, occupato, errore, setErrore };
}

export function Attesa({ testo = "Carico i numeri…" }) {
  return <div className="and-scheda and-vuoto" role="status">{testo}</div>;
}

export function Guasto({ testo, riprova }) {
  return (
    <div className="and-scheda and-vuoto" role="alert">
      <strong><Icon name="alert-circle" size={16} color="var(--cra-red)" /> {testo}</strong>
      {riprova && <button type="button" className="and-btn" onClick={riprova}><Icon name="refresh-cw" size={15} /> Riprova</button>}
    </div>
  );
}

/** «▲ +12%»: la freccia e il segno dicono la stessa cosa del colore. */
export function Freccia({ ora, prima, grande = false }) {
  const v = variazione(ora, prima);
  if (!v) return null;
  return (
    <span className={`and-freccia ${v.verso}${grande ? " grande" : ""}`}>
      {v.verso !== "pari" && <i aria-hidden="true">{v.verso === "su" ? "▲" : "▼"}</i>}{v.testo}
    </span>
  );
}

/** L'etichetta su chi va ripreso: rossa se non compra più, gialla se compra molto meno. */
export function Segno({ gruppo }) {
  if (gruppo === "fermi") return <em className="and-segno fermi"><Icon name="triangle-alert" size={14} /> Non compra più</em>;
  if (gruppo === "calo") return <em className="and-segno calo"><Icon name="alert-circle" size={14} /> Compra molto meno</em>;
  return null;
}

/* ---------- i mesi: quest'anno accanto all'anno prima ---------- */
export function GraficoMesi({ mesi, anno, titolo = "Mese per mese" }) {
  const [attivo, setAttivo] = useState(null);
  const [tabella, setTabella] = useState(false);
  const per = new Map(mesi.map((x) => [x.m, x]));
  const righe = MESI.map((nome, i) => ({ nome, corto: MESI_CORTI[i], ora: per.get(i + 1)?.ora ?? null, prima: per.get(i + 1)?.prima ?? null }));
  const haPrima = righe.some((r) => r.prima != null);
  const t = tacche(Math.max(0, ...righe.flatMap((r) => [Number(r.ora) || 0, Number(r.prima) || 0])));
  const cima = t[t.length - 1] || 1;
  const alto = (v) => `${Math.max(0, ((Number(v) || 0) / cima) * 100)}%`;
  const a = attivo == null ? null : righe[attivo];
  /* Sul telefono le colonne sono strette: basta scorrere il dito sul grafico. */
  const segui = (e) => { const q = e.currentTarget.getBoundingClientRect(); setAttivo(Math.min(11, Math.max(0, Math.floor(((e.clientX - q.left) / q.width) * 12)))); };
  return (
    <section className="and-scheda and-grafico">
      <header className="and-testa">
        <h2>{titolo}</h2>
        <ul className="and-legenda">
          <li><i className="ora" /> {anno}</li>
          {haPrima && <li><i className="prima" /> {anno - 1}</li>}
        </ul>
        <button type="button" className="and-btn leggero piccolo" aria-pressed={tabella} onClick={() => setTabella(!tabella)}>{tabella ? "Vedi il grafico" : "Vedi la tabella"}</button>
      </header>
      {tabella ? (
        <div className="and-scorri">
          <table className="and-tabella">
            <thead><tr><th scope="col">Mese</th><th scope="col" className="num">{anno}</th>{haPrima && <><th scope="col" className="num">{anno - 1}</th><th scope="col" className="num">Differenza</th></>}</tr></thead>
            <tbody>
              {righe.filter((r) => r.ora != null || r.prima != null).map((r) => (
                <tr key={r.nome}><th scope="row">{r.nome}</th><td className="num">{r.ora == null ? "—" : euro(r.ora)}</td>
                  {haPrima && <><td className="num">{r.prima == null ? "—" : euro(r.prima)}</td><td className="num">{r.ora != null && r.prima != null ? <Freccia ora={r.ora} prima={r.prima} /> : "—"}</td></>}</tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="and-plot" onPointerLeave={() => setAttivo(null)}>
          <div className="and-assi" aria-hidden="true">
            {t.map((v) => <div key={v} style={{ bottom: alto(v) }}><span>{euroCorto(v)}</span></div>)}
          </div>
          <div className="and-colonne" onPointerMove={segui}>
            {righe.map((r, i) => (
              <button key={r.nome} type="button" className={`and-colonna${attivo === i ? " on" : ""}`} onFocus={() => setAttivo(i)} onBlur={() => setAttivo(null)} onClick={() => setAttivo(i)}
                aria-label={`${r.nome}: ${r.ora == null ? "nessun dato" : euro(r.ora)} nel ${anno}${r.prima != null ? `, ${euro(r.prima)} nel ${anno - 1}` : ""}`}>
                <span className="barre">
                  {haPrima && <i className="prima" style={{ height: alto(r.prima) }} />}
                  <i className="ora" style={{ height: alto(r.ora) }} />
                </span>
                <span className="mese" aria-hidden="true">{r.corto[0]}<b>{r.corto.slice(1)}</b></span>
              </button>
            ))}
          </div>
          {a && (a.ora != null || a.prima != null) && (
            <div className={`and-lettura${attivo > 7 ? " destra" : attivo > 3 ? " centro" : ""}`} aria-hidden="true">
              <strong>{a.nome}</strong>
              <span><i className="ora" /><b>{a.ora == null ? "—" : euro(a.ora)}</b> {anno}</span>
              {a.prima != null && <span><i className="prima" /><b>{euro(a.prima)}</b> {anno - 1}</span>}
              {a.ora != null && a.prima != null && <Freccia ora={a.ora} prima={a.prima} />}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/* ---------- una classifica con le barre: filiali, rappresentanti ---------- */
export function Barre({ titolo, righe, onScegli, nota }) {
  const cima = Math.max(1, ...righe.map((r) => Number(r.ora) || 0));
  return (
    <section className="and-scheda">
      <header className="and-testa"><h2>{titolo}</h2></header>
      <ul className="and-barre">
        {righe.map((r) => {
          const dentro = (
            <>
              <span className="nome">{r.nome}{r.clienti != null && <small>{r.clienti === 1 ? "1 cliente" : `${r.clienti} clienti`}</small>}</span>
              <span className="valore">{euro(r.ora)} <Freccia ora={r.ora_c} prima={r.prima} /></span>
              <span className="pista" aria-hidden="true"><i style={{ width: `${Math.max(0, ((Number(r.ora) || 0) / cima) * 100)}%` }} /></span>
            </>
          );
          return <li key={r.id ?? r.nome}>{r.id && onScegli ? <button type="button" onClick={() => onScegli(r.id)} title={`Guarda solo ${r.nome}`}>{dentro}</button> : <div>{dentro}</div>}</li>;
        })}
      </ul>
      {nota && <p className="and-nota">{nota}</p>}
    </section>
  );
}

/* ---------- finestra sopra la pagina ---------- */
export function Finestra({ titolo, onChiudi, children, piede }) {
  const chiudi = useRef(onChiudi); chiudi.current = onChiudi;
  const nodo = useRef(null);
  useEffect(() => {
    const prima = document.activeElement, scorre = document.body.style.overflow;
    const tasto = (e) => {
      if (e.key === "Escape") chiudi.current();
      if (e.key !== "Tab" || !nodo.current) return;
      const f = [...nodo.current.querySelectorAll("button, input, select, textarea, a[href]")].filter((x) => !x.disabled);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener("keydown", tasto);
    document.body.style.overflow = "hidden";
    if (!nodo.current?.contains(document.activeElement)) nodo.current?.querySelector("input, button")?.focus();
    return () => { document.removeEventListener("keydown", tasto); document.body.style.overflow = scorre; prima?.focus?.(); };
  }, []);
  return (
    <div className="and-velo" onMouseDown={(e) => { if (e.target === e.currentTarget) onChiudi(); }}>
      <section ref={nodo} className="and-finestra" role="dialog" aria-modal="true" aria-label={titolo}>
        <header><h3>{titolo}</h3><button type="button" className="and-btn leggero piccolo" onClick={onChiudi} aria-label="Chiudi"><Icon name="x" size={17} /></button></header>
        <div className="corpo">{children}</div>
        {piede && <footer>{piede}</footer>}
      </section>
    </div>
  );
}

/** Una password che si può guardare mentre si scrive. È una casella di testo coperta dai pallini, non
 *  una casella «password»: così il browser non propone di salvarla, e chi usa lo stesso computer non la trova. */
export function CampoPassword({ valore, onCambia, etichetta, id, autoFocus = false, inChiaro = false }) {
  const [vedi, setVedi] = useState(inChiaro);
  return (
    <div className="and-etichetta">
      <label htmlFor={id}>{etichetta}</label>
      <span className="and-password">
        <input id={id} className={`and-campo${vedi ? "" : " coperto"}`} type="text" value={valore} onChange={(e) => onCambia(e.target.value)}
          autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={72} autoFocus={autoFocus} />
        <button type="button" className="and-btn leggero" onClick={() => setVedi(!vedi)} aria-pressed={vedi}>{vedi ? "Nascondi" : "Mostra"}</button>
      </span>
    </div>
  );
}
