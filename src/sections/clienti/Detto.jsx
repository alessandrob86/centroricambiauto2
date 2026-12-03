import React from "react";
import { Icon } from "../../components/Icon.jsx";

const { useEffect, useRef } = React;

/* L'esito di un gesto, accanto al pulsante che l'ha fatto. In cima alla pagina
   sul telefono non si vedrebbe: si starebbe guardando più sotto.
   `rimedio` = { testo, fai, etichetta }: il pulsante per tornare indietro. Vale
   più di una domanda prima: chi sbaglia rimedia, chi non sbaglia non viene fermato.

   Il posto c'è sempre, anche vuoto: un lettore di schermo annuncia quello che
   compare in un posto che conosce già. E siccome il pulsante premuto spesso
   sparisce, chi va di tastiera riparte da qui e non dall'inizio della pagina. */
export function Detto({ testo, tono = "ok", rimedio = null }) {
  const posto = useRef(null);
  useEffect(() => {
    const dove = document.activeElement;
    if (testo && (!dove || dove === document.body || dove.disabled)) posto.current?.focus({ preventScroll: true });
  }, [testo]);
  return (
    <div className="cl-detto-posto" role="status" tabIndex={-1} ref={posto}>
      {testo && (
        <p className={`cl-detto ${tono}`}>
          <Icon name={tono === "male" ? "alert-circle" : "check-circle-2"} size={18} /> <span>{testo}</span>
          {rimedio && <button type="button" className="adm-btn ghost mini" aria-label={rimedio.etichetta} onClick={rimedio.fai}>{rimedio.testo}</button>}
        </p>
      )}
    </div>
  );
}

export const dataIt = (s) => (s ? new Date(s).toLocaleDateString("it-IT", { day: "2-digit", month: "short", year: "numeric" }) : "—");
