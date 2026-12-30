import React from "react";
import { sposta, festa, lunediDi, settimanaGiusta } from "./giro.js";
import { nomeSettimana, visiteDette } from "./parole.js";
import { daAdesso } from "./suggerisci.js";
import { LONTANO } from "./useGiro.js";

const { useState } = React;
const SUBITO = 4;                       // quante si vedono senza toccare «Più avanti»

/** Che settimana? Dalla prima in cui si può ancora girare fino a tre mesi avanti. Di ognuna si vede se c'è già un giro. */
export default function Settimane({ g, lunedi, onScegli }) {
  const prima = settimanaGiusta(), ultima = sposta(lunediDi(new Date()), 7 * LONTANO), tutte = [];
  for (let l = prima; l <= ultima; l = sposta(l, 7)) tutte.push(l);
  const [altre, setAltre] = useState(tutte.indexOf(lunedi) >= SUBITO);
  const com = (l, i) => {
    const n = l === lunedi && g.pronto ? g.giorni.reduce((a, d) => a + d.tappe.length, 0) : g.piano?.get(l)?.visite ?? 0; if (n) return visiteDette(n);
    if (l > g.oggi) return l === sposta(lunediDi(new Date()), 7) ? "La prossima" : "Libera";
    const restano = [0, 1, 2, 3, 4].filter((k) => { const d = sposta(l, k); return d >= g.oggi && !festa(d) && !(d === g.oggi && !daAdesso(g.opzioni)); }).length;
    return restano === 5 || i ? "Questa" : restano === 1 ? "Resta un giorno" : restano ? `Restano ${restano} giorni` : "È finita";
  };
  return (
    <div className="rv-quale">
      {(altre ? tutte : tutte.slice(0, SUBITO)).map((l, i) => <button key={l} type="button" aria-pressed={l === lunedi} onClick={() => { if (l !== lunedi) onScegli(l); }}><b>{nomeSettimana(l, sposta(l, 4))}</b><small>{com(l, i)}</small></button>)}
      {!altre && <button type="button" className="altre" onClick={() => setAltre(true)}>Più avanti</button>}
    </div>
  );
}
