import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { catalogoVeloce } from "./cache.js";
import { cercaInFamiglia, misureDelTipo, scartoPeggiore, scartoTesto, valoreMisura } from "./misure.js";
import "./widget.css";

const { useMemo, useRef, useState } = React;

/* Il riquadro «Crociere per misura»: si scrive e i pezzi compaiono qui sotto,
   senza aprire la sezione. Il catalogo si legge solo quando si tocca la
   casella (poi resta in memoria): la pagina si apre subito per tutti, e chi
   non cerca crociere non scarica niente. */
const ESEMPI = ["43,2 26", "27x82", "46308125"];

export default function WidgetCrociere({ taglia, vaiA }) {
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
  const quanti = taglia === "1x1" ? 2 : 3;
  const apriTutte = () => vaiA?.("ricambi", t ? `crociere:q=${encodeURIComponent(t)}` : "crociere:");

  return (
    <div className="ric-widget">
      <form onSubmit={(e) => { e.preventDefault(); apriTutte(); }}>
        <input className="ric-widget-campo" type="search" value={testo} onFocus={prepara} onChange={(e) => scrivi(e.target.value)}
          placeholder="Misure, codice o auto" aria-label="Misure, codice o auto della crociera" autoComplete="off" />
      </form>

      {!t ? (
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
        <div className="ric-widget-righe">
          {risultati.slice(0, quanti).map((r) => {
            const a = r.articolo;
            const tipo = dati.famiglia.tipi?.find((x) => x.codice === a.tipo)?.nome ?? a.tipo;
            const misure = misureDelTipo(dati.famiglia, a.tipo).filter((m) => a.misure?.[m.chiave] != null).slice(0, 2)
              .map((m) => `${m.nome} ${valoreMisura(a.misure[m.chiave])}`).join(" · ");
            const scarto = r.righe ? scartoPeggiore(r.righe) : null;
            return (
              <button key={a.id} type="button" className="ric-widget-riga" onClick={() => vaiA?.("ricambi", `crociere:id=${a.id}`)}>
                <b>{a.marca && a.marca !== "Japanparts" ? `${a.marca} ` : ""}{a.codice}</b>
                <span>{tipo}{misure ? ` · ${misure}` : ""}</span>
                {scarto != null && <em className={Math.abs(scarto) < 0.005 ? "uguale" : ""}>{scartoTesto(scarto)}</em>}
                {a.stato === "obsoleto" && <em className="vecchio">non più in vendita</em>}
              </button>
            );
          })}
        </div>
      )}

      <button type="button" className="ric-widget-tutti" onClick={apriTutte}>
        {risultati.length > 1 ? `Vedi le ${risultati.length} crociere` : "Apri il catalogo crociere"} <Icon name="chevron-right" size={14} />
      </button>
    </div>
  );
}
