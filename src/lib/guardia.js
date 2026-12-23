/* Una pagina con modifiche non salvate può chiedere prima di essere lasciata.
   Vale per ogni cambio di pagina dentro il sito: i pulsanti (navigate in
   App.jsx), il tasto Indietro del browser e i link con l'indirizzo.
   La chiusura della scheda del browser resta a `beforeunload`.

   Una sola guardia alla volta: la registra la pagina che ha il lavoro in
   corso e la toglie quando si smonta. `chiedi` risponde true se si può
   uscire (e, se ha chiesto, deve ricordarsi che la risposta è stata sì). */

let chiedi = null;

export function impostaGuardia(fn) {
  chiedi = fn;
  return () => { if (chiedi === fn) chiedi = null; };
}

export const puoUscire = () => !chiedi || chiedi() !== false;
