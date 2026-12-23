import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { catalogoVeloce } from "./cache.js";
import { cercaInFamiglia, misureDelTipo, scartoPeggiore, scartoTesto, valoreMisura } from "./misure.js";
import { DisegnoCardanica, DisegnoPezzo } from "./Disegni.jsx";
import { CodiceCopia } from "./CodiceCopia.jsx";
import "./widget.css";

const { useMemo, useRef, useState } = React;

/* Il riquadro «Crociere per misura»: si scrive e i pezzi compaiono qui sotto,
   ognuno col suo codice da copiare. Grande: accanto c'è il disegno con le
   misure del primo pezzo trovato (o, prima di cercare, dove si misura).
   Il catalogo si legge solo quando si tocca la casella: chi non cerca crociere
   non scarica niente. */
const ESEMPI = ["43,2 26", "27x82", "46308125"];

export default function WidgetCrociere({ taglia, vaiA }) {
  const grande = taglia !== "1x1";
  const [testo, setTesto] = useState("");
  const [dati, setDati] = useState(null);
  const [errore, setErrore] = useState(null);
  const chiesto = useRef(false);

  const prepara = () => {
    if (chiesto.current) return;
    chiesto.current = true;
    setErrore(null);
    catalogoVeloce("crociere").then(setDati).catch((e) => { chiesto.current = false; setErrore(e.message); });
  };
  const scrivi = (t) => { setTesto(t); prepara(); };

  const t = testo.trim();
  const risultati = useMemo(
    () => (dati && t ? cercaInFamiglia(dati.articoli, dati.famiglia, t).risultati : []),
    [dati, t]);
  const quanti = grande ? 5 : 2;
  const apriTutte = () => vaiA?.("ricambi", t ? `crociere:q=${encodeURIComponent(t)}` : "crociere:");

  const misureDi = (a) => misureDelTipo(dati.famiglia, a.tipo).filter((m) => a.misure?.[m.chiave] != null);
  const primo = risultati[0]?.articolo ?? null;

  const cerca = (
    <form onSubmit={(e) => { e.preventDefault(); apriTutte(); }}>
      <input className="ric-widget-campo" type="search" value={testo} onFocus={prepara} onChange={(e) => scrivi(e.target.value)}
        placeholder="Misure, codice o auto" aria-label="Misure, codice o auto della crociera" autoComplete="off" />
    </form>
  );

  const sotto = !t ? (
    <div className="ric-widget-esempi">
      <span>Prova:</span>
      {ESEMPI.map((e) => <button key={e} type="button" onClick={() => scrivi(e)}>{e}</button>)}
    </div>
  ) : errore ? (
    <p className="ric-widget-nota">{errore} <button type="button" onClick={prepara}>Riprova</button></p>
  ) : !dati ? (
    <p className="ric-widget-nota">Cerco…</p>
  ) : risultati.length === 0 ? (
    <p className="ric-widget-nota">Nessuna crociera trovata. Controlla le misure o apri il catalogo e allarga la tolleranza.</p>
  ) : (
    <ul className="ric-w-righe">
      {risultati.slice(0, quanti).map((r) => {
        const a = r.articolo;
        const tipo = dati.famiglia.tipi?.find((x) => x.codice === a.tipo)?.nome ?? a.tipo;
        /* Nel titolo le due misure che si prendono per prime; sotto le altre. */
        const ms = misureDi(a);
        const principali = ms.slice(0, 2).map((m) => valoreMisura(a.misure[m.chiave])).join(" × ");
        const misure = ms.slice(2, grande ? 4 : 3).map((m) => `${m.nome} ${valoreMisura(a.misure[m.chiave])}`).join(" · ");
        const scarto = r.righe ? scartoPeggiore(r.righe) : null;
        return (
          <li key={a.id} className="ric-w-riga">
            <button type="button" className="ric-w-apri" onClick={() => vaiA?.("ricambi", `crociere:id=${a.id}`)}>
              <b>{tipo}{principali ? ` ${principali}` : ""}{a.marca && a.marca !== "Japanparts" ? ` · ${a.marca}` : ""}</b>
              <span>
                {misure && <i className="ric-w-luce">{misure}</i>}
                {scarto != null && <i className={`ric-w-strada ${Math.abs(scarto) < 0.005 ? "si" : "boh"}`}>{Math.abs(scarto) < 0.005 ? "misure uguali" : `scarto ${scartoTesto(scarto)} mm`}</i>}
                {a.stato === "obsoleto" && <i className="ric-w-strada no">non più in vendita</i>}
              </span>
            </button>
            <CodiceCopia codice={a.codice} />
          </li>
        );
      })}
    </ul>
  );

  const tutti = (
    <button type="button" className="ric-widget-tutti" onClick={apriTutte}>
      {risultati.length > quanti ? `Vedi tutte le ${risultati.length} crociere` : "Apri il catalogo crociere"} <Icon name="chevron-right" size={14} />
    </button>
  );

  if (!grande) return <div className="ric-widget">{cerca}{sotto}{tutti}</div>;

  /* Il disegno: col primo pezzo trovato porta le sue misure; prima di cercare
     dice dove si prendono col calibro. */
  const valori = primo && dati ? Object.fromEntries(misureDi(primo).map((m) => [m.chiave, valoreMisura(primo.misure[m.chiave])])) : {};
  const disegno = primo ? <DisegnoPezzo tipo={primo.tipo} valori={valori} /> : null;
  return (
    <div className="ric-widget">
      <div className="ric-w-due">
        <div className="ric-w-colonna">{cerca}{sotto}{tutti}</div>
        <figure className="ric-w-disegno">
          {disegno ?? <DisegnoCardanica />}
          <figcaption>{disegno ? `Le misure di ${primo.codice}` : "Misura col calibro: il diametro della bussola e le due larghezze (L1, L2)."}</figcaption>
        </figure>
      </div>
    </div>
  );
}
