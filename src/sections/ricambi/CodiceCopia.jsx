import React from "react";
import { Icon } from "../../components/Icon.jsx";

const { useRef, useState } = React;

/* Un codice da portare nel gestionale: un tocco e si copia. Se il browser non
   lo permette, il codice resta scritto e selezionabile a mano. */
export function CodiceCopia({ codice }) {
  const [copiato, setCopiato] = useState(false);
  const timer = useRef(null);
  if (!codice) return null;
  const copia = async (e) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(codice);
      setCopiato(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopiato(false), 1500);
    } catch { /* si copia a mano */ }
  };
  return (
    <button type="button" className={`ric-w-codice ${copiato ? "ok" : ""}`} onClick={copia}
      aria-label={copiato ? `Codice ${codice} copiato` : `Copia il codice ${codice}`}>
      <span>{codice}</span>
      <Icon name={copiato ? "check" : "copy"} size={14} />
    </button>
  );
}
