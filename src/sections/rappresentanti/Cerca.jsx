import React from "react";
import { Icon } from "../../components/Icon.jsx";

/* La casella per cercare un cliente e l'elenco di chi è stato trovato. Come si cerca sta in lib/trovaClienti.js. */

/** La tastiera del telefono qui non corregge e non mette maiuscole: rovinerebbe i nomi. «Cerca» sulla tastiera la chiude. */
export function Casella({ testo, setTesto, onFuoco }) {
  const campo = React.useRef(null);
  return (
    <form className="rv-casella" role="search" onSubmit={(e) => { e.preventDefault(); campo.current?.blur(); }}>
      <Icon name="search" size={20} />
      <input ref={campo} type="text" inputMode="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} placeholder="Nome o numero cliente" aria-label="Cerca un cliente" value={testo} onFocus={onFuoco} onChange={(e) => setTesto(e.target.value)} />
      {testo && <button type="button" aria-label="Cancella" onClick={() => { setTesto(""); campo.current?.focus(); }}><Icon name="x" size={20} /></button>}
    </form>
  );
}

/** Le righe trovate: prima chi è scritto così, poi (e si dice) chi gli somiglia. */
export function righeTrovate({ lista, esatti }, riga, quante = 30) {
  const su = lista.slice(0, quante).map(riga);
  if (esatti < su.length) su.splice(esatti, 0, <li key="simili" className="rv-simili">{esatti ? "Forse cercavi:" : "Nessuno è scritto così. Forse cercavi:"}</li>);
  return su;
}
export const nessunCliente = (testo) => { const n = testo.replace(/[\s.,'\-/#]/g, ""); return /^\d+$/.test(n) ? `Nessun cliente con il numero ${n}.` : "Nessun cliente trovato."; };
