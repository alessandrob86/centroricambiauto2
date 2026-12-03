import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { lampadeVeloci } from "./cache.js";
import { riepilogoAttacco } from "./lampade.js";
import "./widget.css";

const { useEffect, useMemo, useState } = React;

/* Il riquadro «LED o alogena?»: si tocca un attacco e si vede subito cosa
   c'è — quante si montano su strada, quante solo fuori strada, quante L2F.
   Gli attacchi compaiono subito; i numeri arrivano appena risponde il
   database, e se non risponde i bottoni funzionano lo stesso. */
const ATTACCHI = { "1x1": ["H7", "H4", "H1", "W5W"], "2x1": ["H7", "H4", "H1", "H11", "H15", "W5W"] };

export default function WidgetLampade({ taglia, vaiA }) {
  const [attacco, setAttacco] = useState("H7");
  const [lampade, setLampade] = useState(null);

  useEffect(() => {
    let vivo = true;
    lampadeVeloci().then((d) => { if (vivo) setLampade(d.lampade); }).catch((e) => console.warn("riquadro lampade:", e));
    return () => { vivo = false; };
  }, []);

  const r = useMemo(() => (lampade ? riepilogoAttacco(lampade, attacco) : null), [lampade, attacco]);
  const apri = () => vaiA?.("ricambi", `lampade:${attacco}`);
  const elenco = ATTACCHI[taglia] ?? ATTACCHI["1x1"];

  return (
    <div className="ric-widget">
      <div className={`ric-widget-attacchi ${elenco.length === 6 ? "sei" : ""}`} style={{ "--n": elenco.length }} role="group" aria-label="Attacco">
        {elenco.map((a) => (
          <button key={a} type="button" className={`ric-widget-attacco ${a === attacco ? "on" : ""}`}
            aria-pressed={a === attacco} onClick={() => setAttacco(a)}>{a}</button>
        ))}
      </div>
      {r && (
        <React.Fragment>
          <dl className="ric-widget-numeri">
            <div className="lista"><dd>{r.strada}</dd><dt>su strada, solo auto in lista</dt></div>
            <div className="no"><dd>{r.fuori}</dd><dt>solo fuori strada</dt></div>
            <div><dd>{r.l2f}</dd><dt>L2F</dt></div>
          </dl>
          {r.esaurimento > 0 && <p className="ric-widget-nota">{r.esaurimento} fino a esaurimento</p>}
        </React.Fragment>
      )}
      <button type="button" className="ric-widget-tutti" onClick={apri}>
        {r && r.totale > 1 ? `Confronta le ${r.totale} lampade ${attacco}` : `Vedi le lampade ${attacco}`} <Icon name="chevron-right" size={14} />
      </button>
    </div>
  );
}
