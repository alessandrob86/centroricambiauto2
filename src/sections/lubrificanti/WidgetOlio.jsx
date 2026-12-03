import React from "react";
import { Icon } from "../../components/Icon.jsx";
import "../ricambi/widget.css";

const { useMemo, useRef, useState } = React;

/* Il riquadro «Trova l'olio»: gradazione, codice o omologazione, e gli oli
   compaiono qui sotto. Il catalogo è grande, quindi si legge (e si scarica il
   codice che lo interroga) solo quando si tocca la casella. I prezzi qui non
   ci sono: stanno nella pagina, accanto ai formati. */
let memoria = null;
function catalogoOli() {
  memoria ??= Promise.all([import("./api.js"), import("./dati.js")])
    .then(async ([api, dati]) => ({ indici: dati.costruisciIndici(await api.caricaCatalogo(), null), cerca: dati.cerca }))
    .catch((e) => { memoria = null; throw e; });
  return memoria;
}

const ESEMPI = ["5W-30 C3", "VW 504.00", "0W-20"];

export default function WidgetOlio({ taglia, vaiA }) {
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
  const quanti = taglia === "1x1" ? 2 : 3;

  return (
    <div className="ric-widget">
      <form onSubmit={(e) => { e.preventDefault(); apri(t); }}>
        <input className="ric-widget-campo" type="search" value={testo} onFocus={prepara} onChange={(e) => scrivi(e.target.value)}
          placeholder="Gradazione, codice o omologazione" aria-label="Gradazione, codice o omologazione dell'olio" autoComplete="off" />
      </form>

      {t.length < 2 ? (
        <div className="ric-widget-esempi">
          <span>Prova:</span>
          {ESEMPI.map((e) => <button key={e} type="button" onClick={() => scrivi(e)}>{e}</button>)}
        </div>
      ) : errore ? (
        <p className="ric-widget-nota">{errore} <button type="button" onClick={prepara}>Riprova</button></p>
      ) : !dati ? (
        <p className="ric-widget-nota">Cerco…</p>
      ) : trovati.length === 0 ? (
        <p className="ric-widget-nota">Nessun olio per «{t}».</p>
      ) : (
        <div className="ric-widget-righe">
          {trovati.slice(0, quanti).map((o) => {
            const n = dati.indici.equivalentiDi(o).length;
            return (
              <button key={o.id} type="button" className="ric-widget-riga" onClick={() => apri(o.formati[0]?.codice ?? o.nome)}>
                <b>{o.nome}</b>
                <span>{[dati.indici.marchi.get(o.marchio_id)?.nome, o.sae].filter(Boolean).join(" · ")}</span>
                {n > 0 && <em>{n === 1 ? "1 alternativa" : `${n} alternative`}</em>}
              </button>
            );
          })}
        </div>
      )}

      <button type="button" className="ric-widget-tutti" onClick={() => apri(t)}>
        {trovati.length > 1 ? `Vedi ${trovati.length} oli` : "Apri «Trova l'olio»"} <Icon name="chevron-right" size={14} />
      </button>
    </div>
  );
}
