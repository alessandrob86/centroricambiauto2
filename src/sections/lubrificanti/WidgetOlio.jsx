import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { CodiceCopia } from "../ricambi/CodiceCopia.jsx";
import { CheCiSta } from "../desk/CheCiSta.jsx";
import { rinnova, useDispensa } from "../../lib/dispensa.js";
import { CATALOGO } from "./cache.js";
import "../ricambi/widget.css";

const { useEffect, useMemo, useState } = React;

/* Il riquadro «Trova l'olio»: gradazione, codice o omologazione, e gli oli
   compaiono qui sotto, quanti ne entrano e su più colonne se c'è larghezza. Con
   più posto ogni olio porta le specifiche e i codici dei formati. Il catalogo è grande,
   quindi si legge solo quando si tocca la casella. I prezzi qui non ci sono:
   stanno nella pagina, accanto ai formati. */
const ESEMPI = ["5W-30 C3", "VW 504.00", "0W-20", "5W-40", "10W-40", "MB 229.51"];
const litri = (l) => `${String(l).replace(".", ",")} L`;

export default function WidgetOlio({ posto, vaiA }) {
  const w = posto?.w ?? 340, h = posto?.h ?? Infinity;
  const colonne = Math.max(1, Math.floor((w + 8) / 420)), grande = h >= 250 && w / colonne >= 330;
  const [testo, setTesto] = useState("");
  const [serve, setServe] = useState(false), [conti, setConti] = useState(null);
  const voce = useDispensa(serve ? CATALOGO : null, 10 * 60 * 1000);
  useEffect(() => { if (serve) import("./dati.js").then(setConti).catch(() => {}); }, [serve]);
  const dati = useMemo(() => (conti && voce.dati ? { indici: conti.costruisciIndici(voce.dati, null), cerca: conti.cerca } : null), [conti, voce.dati]);
  const errore = dati ? null : voce.errore?.message ?? null;
  const prepara = () => setServe(true);
  const scrivi = (t) => { setTesto(t); prepara(); };

  const t = testo.trim();
  const trovati = useMemo(() => (dati && t.length >= 2 ? dati.cerca(dati.indici, t) : []), [dati, t]);
  const apri = (q) => vaiA?.("lub", q ? `q=${encodeURIComponent(q)}` : null);
  const pagina = (visti = 0) => (
    <button type="button" className="dk-altri" onClick={() => apri(t)}>
      {t.length >= 2 && trovati.length > visti ? `Vedi tutti gli oli trovati (${trovati.length})` : "Apri «Trova l'olio»"} <Icon name="chevron-right" size={14} />
    </button>
  );

  const cerca = (
    <form onSubmit={(e) => { e.preventDefault(); apri(t); }}>
      <input className="ric-widget-campo" type="search" value={testo} onFocus={prepara} onChange={(e) => scrivi(e.target.value)}
        placeholder={w <= 360 ? "Gradazione o codice" : "Gradazione, codice o omologazione"} aria-label="Gradazione, codice o omologazione dell'olio" autoComplete="off" />
    </form>
  );
  const esempi = (
    <CheCiSta className="ric-widget-esempi" libero={!posto} massimo={posto ? 20 : 4}>
      <span>Prova:</span>
      {ESEMPI.map((e) => <button key={e} type="button" onClick={() => scrivi(e)}>{e}</button>)}
    </CheCiSta>
  );

  const risposta = t.length < 2 ? null : errore ? (
    <p className="ric-widget-nota">{errore} <button type="button" onClick={() => rinnova(CATALOGO).catch(() => {})}>Riprova</button></p>
  ) : !dati ? (
    <p className="ric-widget-nota">Cerco…</p>
  ) : trovati.length === 0 ? (
    <p className="ric-widget-nota">Nessun olio per «{t}».</p>
  ) : (
    <CheCiSta come="ul" className="ric-w-righe" libero={!posto} massimo={posto ? 40 : 3} stile={{ "--colonne": colonne }} dopo={pagina}>
      {trovati.map((o) => {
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
    </CheCiSta>
  );

  const conElenco = t.length >= 2 && dati && !errore && trovati.length > 0;
  return <div className="ric-widget">{cerca}{risposta ?? esempi}{!conElenco && pagina()}</div>;
}
