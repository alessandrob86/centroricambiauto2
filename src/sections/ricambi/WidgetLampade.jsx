import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { lampadeVeloci } from "./cache.js";
import { coloreDaKelvin, elencoAttacchi, numeroIt, perAttacco, riepilogoAttacco, rispettoAllaSerie } from "./lampade.js";
import { CodiceCopia } from "./CodiceCopia.jsx";
import "./widget.css";

const { useEffect, useMemo, useState } = React;

/* Il riquadro «LED o alogena?». Si tocca un attacco e si vede:
   - la sua carta d'identità (zoccolo, la lampada di serie, a cosa serve);
   - le lampade da proporre, ognuna col suo codice da copiare.
   Piccolo: quattro attacchi e le prime due. Grande: due colonne, sei attacchi
   più tutti gli altri nel menu, e le prime quattro. */
const VELOCI = { piccolo: ["H7", "H4", "H1", "W5W"], grande: ["H7", "H4", "H1", "H11", "H15", "W5W"] };

const STRADA = {
  si: { testo: "su strada", classe: "si" },
  lista: { testo: "su strada, solo auto in lista", classe: "lista" },
  no: { testo: "solo fuori strada", classe: "no" },
  verificare: { testo: "da verificare su strada", classe: "boh" },
};

export default function WidgetLampade({ taglia, vaiA }) {
  const grande = taglia !== "1x1";
  const [attacco, setAttacco] = useState("H7");
  const [lampade, setLampade] = useState(null);
  const [guasto, setGuasto] = useState(false);

  useEffect(() => {
    let vivo = true;
    lampadeVeloci().then((d) => { if (vivo) setLampade(d.lampade); }).catch(() => { if (vivo) setGuasto(true); });
    return () => { vivo = false; };
  }, []);

  const veloci = VELOCI[grande ? "grande" : "piccolo"];
  const altri = useMemo(() => (lampade ? elencoAttacchi(lampade).filter((a) => !veloci.includes(a)) : []), [lampade, veloci]);
  const tutte = useMemo(() => (lampade ? perAttacco(lampade, attacco) : []), [lampade, attacco]);
  const serie = tutte.find((l) => l.fonte === "serie") ?? null;
  const scelte = tutte.filter((l) => l.fonte !== "serie");
  const quante = grande ? 4 : 2;
  const apri = () => vaiA?.("ricambi", `lampade:${attacco}`);

  const attacchi = (
    <div className="ric-w-attacchi">
      <div className={`ric-widget-attacchi ${veloci.length === 6 ? "sei" : ""}`} style={{ "--n": veloci.length }} role="group" aria-label="Attacco">
        {veloci.map((a) => (
          <button key={a} type="button" className={`ric-widget-attacco ${a === attacco ? "on" : ""}`}
            aria-pressed={a === attacco} onClick={() => setAttacco(a)}>{a}</button>
        ))}
      </div>
      {altri.length > 0 && (
        <select className={`ric-w-altri ${altri.includes(attacco) ? "on" : ""}`} value={altri.includes(attacco) ? attacco : ""}
          onChange={(e) => e.target.value && setAttacco(e.target.value)} aria-label="Altri attacchi">
          <option value="">Altri attacchi…</option>
          {altri.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      )}
    </div>
  );

  /* La carta d'identità dell'attacco, presa dalla lampada di serie. */
  const diSerie = serie && [serie.tecnologia, serie.watt && `${numeroIt(serie.watt)} W`, serie.lumen && `${numeroIt(serie.lumen)} lm`].filter(Boolean).join(" · ");
  const carta = (
    <div className="ric-w-carta">
      <b>{attacco}</b>
      {serie ? (
        <dl>
          {serie.base && <div><dt>Zoccolo</dt><dd>{serie.base}</dd></div>}
          {diSerie && <div><dt>Di serie</dt><dd>{diSerie}</dd></div>}
          {serie.uso && <div><dt>Uso</dt><dd>{serie.uso}</dd></div>}
        </dl>
      ) : <p>{lampade ? "Mancano i dati della lampada di serie." : guasto ? "Le lampade non si caricano." : "Carico…"}</p>}
    </div>
  );
  /* Grande: sotto la carta, quante ce n'è di ogni genere. */
  const conti = grande && lampade ? riepilogoAttacco(lampade, attacco) : null;
  const numeri = conti && (
    <dl className="ric-widget-numeri">
      <div className="lista"><dd>{conti.strada}</dd><dt>su strada</dt></div>
      <div className="no"><dd>{conti.fuori}</dd><dt>fuori strada</dt></div>
      <div><dd>{conti.l2f}</dd><dt>L2F</dt></div>
    </dl>
  );

  const righe = !lampade ? null : scelte.length === 0 ? (
    <p className="ric-widget-nota">Ancora nessuna lampada {attacco}.</p>
  ) : (
    <ul className="ric-w-righe">
      {scelte.slice(0, quante).map((l) => {
        const s = STRADA[l.strada] ?? STRADA.verificare;
        const volte = rispettoAllaSerie(l, serie);
        return (
          <li key={l.id} className="ric-w-riga">
            <button type="button" className="ric-w-apri" onClick={apri}>
              <b>{l.nome.toUpperCase().startsWith(String(l.marca).toUpperCase()) ? l.nome : `${l.marca} ${l.nome}`}</b>
              <span>
                <i className={`ric-w-strada ${s.classe}`}>{s.testo}</i>
                {l.kelvin ? <i className="ric-w-luce"><i className="ric-w-pallino" style={{ background: coloreDaKelvin(l.kelvin) }} />{numeroIt(l.kelvin)} K</i> : null}
                {volte && volte >= 1.15 ? <i className="ric-w-luce">{numeroIt(volte, 1)}× la luce di serie</i> : null}
                {l.stato === "esaurimento" && <i className="ric-w-strada boh">a esaurimento</i>}
              </span>
            </button>
            <CodiceCopia codice={l.codice} />
          </li>
        );
      })}
    </ul>
  );

  const tutti = (
    <button type="button" className="ric-widget-tutti" onClick={apri}>
      {scelte.length > quante ? `Vedi tutte le ${scelte.length} lampade ${attacco}` : scelte.length > 1 ? `Confronta le lampade ${attacco}` : `Vedi le lampade ${attacco}`}
      <Icon name="chevron-right" size={14} />
    </button>
  );

  return (
    <div className="ric-widget">
      {grande ? (
        <div className="ric-w-due">
          <div className="ric-w-colonna">{attacchi}{carta}{numeri}</div>
          <div className="ric-w-colonna">{righe}{tutti}</div>
        </div>
      ) : (
        <React.Fragment>{attacchi}{carta}{righe}{tutti}</React.Fragment>
      )}
    </div>
  );
}
