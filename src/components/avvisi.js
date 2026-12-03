import React from "react";

/* Notifiche e suggerimenti si aprono da due posti: dal loro pulsante tondo
   (computer, e sito pubblico) e dalla barra in basso dell'area interna, sul
   telefono. Lì i tondi non ci sono: coprivano i pulsanti veri. Questo è il
   filo che li tiene insieme: chi è aperto, e quante notifiche mancano. */
let stato = { aperto: null, daLeggere: 0 };   // aperto: null | "notifiche" | "suggerimenti"
const orecchie = new Set();

const ascolta = (f) => { orecchie.add(f); return () => orecchie.delete(f); };
const leggi = () => stato;

export function cambiaAvvisi(campi) {
  if (Object.keys(campi).every((k) => stato[k] === campi[k])) return;
  stato = { ...stato, ...campi };
  orecchie.forEach((f) => f());
}

export const apriAvvisi = (quale) => cambiaAvvisi({ aperto: quale });
export const giraAvvisi = (quale) => cambiaAvvisi({ aperto: stato.aperto === quale ? null : quale });

/** Il pannello scende da sotto il pulsante che lo apre, dovunque sia: la
 *  testata cambia altezza con la striscia degli annunci e con lo schermo. */
export function giraAvvisiDa(quale, pulsante) {
  const sotto = Math.round(pulsante.getBoundingClientRect().bottom) + 8;
  document.documentElement.style.setProperty("--avvisi-alto", `${Math.max(8, sotto)}px`);
  giraAvvisi(quale);
}

export const useAvvisi = () => React.useSyncExternalStore(ascolta, leggi);

/** Un clic «fuori» che cade su un pulsante che apre non deve chiudere: ci
 *  penserà il pulsante, altrimenti chiude e riapre nello stesso gesto. */
export const suUnPulsanteAvvisi = (e) => !!e.target.closest?.("[data-apre-avvisi]");
