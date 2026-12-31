import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { useDispensa } from "../../lib/dispensa.js";
import { LAMPADE } from "./cache.js";
import { coloreDaKelvin, elencoAttacchi, numeroIt, perAttacco, riepilogoAttacco, rispettoAllaSerie } from "./lampade.js";
import { CodiceCopia } from "./CodiceCopia.jsx";
import { CheCiSta } from "../desk/CheCiSta.jsx";
import "./widget.css";

const { useMemo, useState } = React;

/* Il riquadro «LED o alogena?». Si tocca un attacco e si vedono la sua carta
   d'identità (zoccolo, lampada di serie, a cosa serve) e le lampade da proporre,
   ognuna col suo codice da copiare.
   Segue lo spazio che ha (`posto`): basso, solo gli attacchi e quante lampade ci
   sono; più alto, le lampade che entrano intere; largo, la carta a sinistra e le
   lampade a destra. Gli attacchi più usati stanno in fila, gli altri nel menu accanto. */
const VELOCI = ["H7", "H4", "H1", "W5W", "H11", "H15", "H8", "HB4", "D1S"];

const STRADA = {
  si: { testo: "su strada", classe: "si" },
  lista: { testo: "su strada, solo auto in lista", classe: "lista" },
  no: { testo: "solo fuori strada", classe: "no" },
  verificare: { testo: "da verificare su strada", classe: "boh" },
};

export default function WidgetLampade({ posto, vaiA }) {
  const w = posto?.w ?? 340, h = posto?.h ?? Infinity;
  const due = w >= 560 && h >= 175;
  const [attacco, setAttacco] = useState("H7");
  const { dati, errore: guasto } = useDispensa(LAMPADE, 10 * 60 * 1000);
  const lampade = dati?.lampade ?? null;

  /* una casella è per il menu degli altri attacchi */
  const quanti = Math.max(2, Math.min(VELOCI.length, Math.floor((w - 96) / 58)));
  const veloci = VELOCI.slice(0, quanti);
  const altri = useMemo(() => (lampade ? elencoAttacchi(lampade).filter((a) => !VELOCI.slice(0, quanti).includes(a)) : []), [lampade, quanti]);
  const tutte = useMemo(() => (lampade ? perAttacco(lampade, attacco) : []), [lampade, attacco]);
  const serie = tutte.find((l) => l.fonte === "serie") ?? null;
  const scelte = tutte.filter((l) => l.fonte !== "serie");
  const apri = () => vaiA?.("ricambi", `lampade:${attacco}`);

  const attacchi = (
    <div className="ric-w-attacchi" role="group" aria-label="Attacco">
      {veloci.map((a) => (
        <button key={a} type="button" className={`ric-widget-attacco ${a === attacco ? "on" : ""}`}
          aria-pressed={a === attacco} onClick={() => setAttacco(a)}>{a}</button>
      ))}
      <select className={`ric-w-altri ${altri.includes(attacco) ? "on" : ""}`} value={altri.includes(attacco) ? attacco : ""} disabled={!altri.length}
        onChange={(e) => e.target.value && setAttacco(e.target.value)} aria-label="Altri attacchi">
        <option value="">Altri</option>
        {altri.map((a) => <option key={a} value={a}>{a}</option>)}
      </select>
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
  /* Con tanto posto: sotto la carta, quante ce n'è di ogni genere. */
  const conti = due && h >= 300 && lampade ? riepilogoAttacco(lampade, attacco) : null;
  const numeri = conti && (
    <dl className="ric-widget-numeri">
      <div className="lista"><dd>{conti.strada}</dd><dt>su strada</dt></div>
      <div className="no"><dd>{conti.fuori}</dd><dt>fuori strada</dt></div>
      <div><dd>{conti.l2f}</dd><dt>L2F</dt></div>
    </dl>
  );

  const elenco = !lampade ? <div className="dk-ci-sta" /> : scelte.length === 0 ? (
    <p className="ric-widget-nota">Ancora nessuna lampada {attacco}.</p>
  ) : (
    <CheCiSta come="ul" className="ric-w-righe" libero={!posto} massimo={posto ? 40 : 3} stile={{ "--colonne": Math.max(1, Math.floor((due ? w * 0.66 : w) / 420)) }}
      dopo={(visti) => (
        <button type="button" className="dk-altri" onClick={apri}>
          {scelte.length > visti ? `Vedi tutte le lampade ${attacco} (${scelte.length})` : `Confronta le lampade ${attacco}`}
          <Icon name="chevron-right" size={14} />
        </button>
      )}>
      {scelte.map((l) => {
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
    </CheCiSta>
  );

  if (due) {
    return (
      <div className="ric-widget lampade due">
        {attacchi}
        <div className="ric-w-colonna">{carta}{numeri}</div>
        <div className="ric-w-colonna">{elenco}</div>
      </div>
    );
  }
  return <div className="ric-widget lampade">{attacchi}{h >= 290 && carta}{elenco}</div>;
}
