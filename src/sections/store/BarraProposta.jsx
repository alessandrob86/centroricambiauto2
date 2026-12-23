import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { useAuth } from "../../lib/auth.jsx";
import { useCart } from "../../lib/cart.jsx";
import { formatEuro, prezzoVisibile } from "../../lib/craCatalog.js";

const { useEffect, useRef, useState } = React;

/* La barra in fondo allo schermo: dice cosa c'è nella proposta e la apre.
   Appena si aggiunge qualcosa lo dice («Aggiunto: …») con «Annulla» accanto,
   per dieci secondi, che si fermano finché il dito o il mouse ci stanno sopra.
   Sta sempre sotto il pollice, anche a metà catalogo: il pulsante in
   testata, scorrendo, non si vede più. */
const DURA = 10000;

export function BarraProposta() {
  const { count, totale, ivaIncl, open, ultimo, annullaUltimo, isOpen } = useCart();
  const { puoProporre } = useAuth();
  const [fresco, setFresco] = useState(false);
  const fermo = useRef(false);
  const timer = useRef(null);

  const parti = (ms) => { clearTimeout(timer.current); timer.current = setTimeout(() => { if (!fermo.current) setFresco(false); }, ms); };
  useEffect(() => {
    if (!ultimo) { setFresco(false); return undefined; }
    setFresco(true);
    parti(Math.max(0, DURA - (Date.now() - ultimo.quando)));
    return () => clearTimeout(timer.current);
  }, [ultimo]);
  const ferma = () => { fermo.current = true; clearTimeout(timer.current); };
  const riparti = () => { fermo.current = false; if (fresco) parti(4000); };

  if (!puoProporre || isOpen || (count === 0 && !fresco)) return null;
  return (
    <div className="store-barra" onMouseEnter={ferma} onMouseLeave={riparti} onFocus={ferma} onBlur={riparti}>
      <div className="store-barra-dentro">
        <p className="store-barra-detto" aria-live="polite">
          {fresco && ultimo ? (
            <React.Fragment>
              <Icon name="check-circle-2" size={18} />
              <span><b>Aggiunto:</b> {ultimo.quantita > 1 ? `${ultimo.quantita} × ` : ""}{ultimo.nome}</span>
              <button type="button" className="store-barra-annulla" onClick={annullaUltimo} aria-label={`Annulla: togli ${ultimo.nome}`}>Annulla</button>
            </React.Fragment>
          ) : (
            <span>
              <b>{count === 1 ? "1 pezzo" : `${count} pezzi`}</b> · {formatEuro(prezzoVisibile(totale, ivaIncl))}
              <span className="store-barra-iva"> {ivaIncl ? "IVA inclusa" : "IVA esclusa"}</span>
            </span>
          )}
        </p>
        {count > 0 && (
          <button type="button" className="store-barra-apri" onClick={open}>
            <Icon name="shopping-cart" size={18} /> Vedi la proposta
          </button>
        )}
      </div>
    </div>
  );
}
