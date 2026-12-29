import React from "react";
import { Icon } from "../../components/Icon.jsx";

const { useState } = React;

/** «Scarica» in PDF o in Excel quello che si sta guardando, con i filtri scelti.
 *  `foglio`: la funzione che lo descrive (foglio.js). `pronto`: i numeri sullo schermo sono quelli dei filtri. */
export default function Scarica({ foglio, pronto = true }) {
  const [quale, setQuale] = useState(null);
  const [errore, setErrore] = useState(false);
  const vai = async (formato) => {
    setQuale(formato); setErrore(false);
    try { await (await import("./esporta.js")).esporta(formato, foglio()); } catch (e) { console.error(e); setErrore(true); }
    setQuale(null);
  };
  const pulsante = (formato, nome) => (
    <button type="button" className="and-btn leggero" aria-label={`Scarica in ${nome}`} disabled={!pronto || !!quale} onClick={() => vai(formato)}>{quale === formato ? "Preparo…" : nome}</button>
  );
  return (
    <div className="and-scarica" role="group" aria-label="Scarica quello che vedi">
      <span aria-hidden="true"><Icon name="download" size={17} /> Scarica</span>
      {pulsante("pdf", "PDF")}{pulsante("excel", "Excel")}
      {errore && <p className="and-errore" role="alert"><Icon name="alert-circle" size={15} /> Il file non è riuscito. Ricarica la pagina e riprova.</p>}
    </div>
  );
}
