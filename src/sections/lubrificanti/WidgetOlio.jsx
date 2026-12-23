import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { CodiceCopia } from "../ricambi/CodiceCopia.jsx";
import "../ricambi/widget.css";

const { useMemo, useRef, useState } = React;

/* Il riquadro «Trova l'olio»: gradazione, codice o omologazione, e gli oli
   compaiono qui sotto. Grande: più esempi a sinistra, e a destra gli oli con
   le specifiche e i codici dei formati da copiare. Il catalogo è grande,
   quindi si legge solo quando si tocca la casella. I prezzi qui non ci sono:
   stanno nella pagina, accanto ai formati. */
let memoria = null;
function catalogoOli() {
  memoria ??= Promise.all([import("./api.js"), import("./dati.js")])
    .then(async ([api, dati]) => ({ indici: dati.costruisciIndici(await api.caricaCatalogo(), null), cerca: dati.cerca }))
    .catch((e) => { memoria = null; throw e; });
  return memoria;
}

const ESEMPI = { piccolo: ["5W-30 C3", "VW 504.00", "0W-20"], grande: ["5W-30 C3", "5W-40", "0W-20", "10W-40", "VW 504.00", "MB 229.51"] };
const litri = (l) => `${String(l).replace(".", ",")} L`;

export default function WidgetOlio({ taglia, vaiA }) {
  const grande = taglia !== "1x1";
  const [testo, setTesto] = useState("");
  const [dati, setDati] = useState(null);
  const [errore, setErrore] = useState(null);
  const chiesto = useRef(false);

  const prepara = () => {
    if (chiesto.current) return;
    chiesto.current = true;
    setErrore(null);
    catalogoOli().then(setDati).catch((e) => { chiesto.current = false; setErrore(e.message); });
  };
  const scrivi = (t) => { setTesto(t); prepara(); };

  const t = testo.trim();
  const trovati = useMemo(() => (dati && t.length >= 2 ? dati.cerca(dati.indici, t) : []), [dati, t]);
  const apri = (q) => vaiA?.("lub", q ? `q=${encodeURIComponent(q)}` : null);
  const quanti = grande ? 4 : 2;

  const cerca = (
    <form onSubmit={(e) => { e.preventDefault(); apri(t); }}>
      <input className="ric-widget-campo" type="search" value={testo} onFocus={prepara} onChange={(e) => scrivi(e.target.value)}
        placeholder="Gradazione, codice o omologazione" aria-label="Gradazione, codice o omologazione dell'olio" autoComplete="off" />
    </form>
  );
  const esempi = (
    <div className="ric-widget-esempi">
      <span>Prova:</span>
      {ESEMPI[grande ? "grande" : "piccolo"].map((e) => <button key={e} type="button" onClick={() => scrivi(e)}>{e}</button>)}
    </div>
  );

  const risposta = t.length < 2 ? null : errore ? (
    <p className="ric-widget-nota">{errore} <button type="button" onClick={prepara}>Riprova</button></p>
  ) : !dati ? (
    <p className="ric-widget-nota">Cerco…</p>
  ) : trovati.length === 0 ? (
    <p className="ric-widget-nota">Nessun olio per «{t}».</p>
  ) : (
    <ul className="ric-w-righe">
      {trovati.slice(0, quanti).map((o) => {
        const n = dati.indici.equivalentiDi(o).length;
        const formati = (o.formati ?? []).filter((f) => f.attivo !== false);
        return (
          <li key={o.id} className={`ric-w-riga ${grande ? "alta" : ""}`}>
            <button type="button" className="ric-w-apri" onClick={() => apri(formati[0]?.codice ?? o.nome)}>
              <b>{o.nome}</b>
              <span>
                <i className="ric-w-luce">{[dati.indici.marchi.get(o.marchio_id)?.nome, o.sae].filter(Boolean).join(" · ")}</i>
                {n > 0 && <i className="ric-w-strada si">{n === 1 ? "1 alternativa" : `${n} alternative`}</i>}
              </span>
              {grande && (o.norme || o.omologazioni) && <small>{[o.norme, o.omologazioni].filter(Boolean).join(" · ")}</small>}
            </button>
            {grande ? (
              <span className="ric-w-formati">
                {formati.slice(0, 3).map((f) => (
                  <span key={f.id} className="ric-w-formato"><em>{litri(f.litri)}</em><CodiceCopia codice={f.codice} /></span>
                ))}
              </span>
            ) : <CodiceCopia codice={formati[0]?.codice} />}
          </li>
        );
      })}
    </ul>
  );

  const tutti = (
    <button type="button" className="ric-widget-tutti" onClick={() => apri(t)}>
      {trovati.length > quanti ? `Vedi tutti i ${trovati.length} oli` : "Apri «Trova l'olio»"} <Icon name="chevron-right" size={14} />
    </button>
  );

  if (!grande) return <div className="ric-widget">{cerca}{risposta ?? esempi}{tutti}</div>;
  return (
    <div className="ric-widget">
      <div className="ric-w-due">
        <div className="ric-w-colonna">{cerca}{esempi}</div>
        <div className="ric-w-colonna">
          {risposta ?? <p className="ric-w-spiega">Cerca per gradazione, omologazione o codice: trovi gli oli, i codici dei formati e le alternative.</p>}
          {tutti}
        </div>
      </div>
    </div>
  );
}
