import React from "react";
import "./home.css";
import { Apertura } from "./Apertura.jsx";
import { Numeri } from "./Numeri.jsx";
import { Marchi } from "./Marchi.jsx";
import { Servizi } from "./Servizi.jsx";
import { Perche } from "./Perche.jsx";
import { FasciaL2F } from "./FasciaL2F.jsx";
import { Anniversario } from "./Anniversario.jsx";
import { Locations } from "../Locations.jsx";

/* Sotto l'apertura, che è lunga sette schermi. */
const SOTTO = [Numeri, Marchi, Servizi, Perche, FasciaL2F, Locations, Anniversario];

/* Un telefono impiega mezzo secondo a impaginare tutta la home. Chi apre il sito da qui vede subito
   l'apertura; il resto si aggiunge sotto, un pezzo alla volta, appena il carattere del marchio è arrivato.
   Tutta insieme, invece, quando c'è un punto preciso da ritrovare: pagina ricaricata, tasto Indietro,
   arrivo da un'altra pagina, un collegamento a una sezione. */
let intera = performance.getEntriesByType?.("navigation")[0]?.type !== "navigate" || !/^#?\/?(home)?\/?$/.test(window.location.hash);

export function Home({ onNavigate, tutta = false }) {
  const [quante, setQuante] = React.useState(() => (intera || tutta ? SOTTO.length : 0));
  const pronte = tutta ? SOTTO.length : quante, mancano = pronte < SOTTO.length;

  React.useEffect(() => { if (tutta) setQuante(SOTTO.length); }, [tutta]);
  React.useEffect(() => () => { intera = true; }, []);
  React.useEffect(() => {
    if (!mancano) { intera = true; return undefined; }
    let vivo = true, timer = 0;
    const avanti = () => { if (vivo) { vivo = false; setQuante((n) => n + 1); } };
    const libero = () => { if (vivo) timer = setTimeout(avanti, 30); };
    /* chi scorre in fretta trova tutto: basta avvicinarsi alla fine dell'apertura */
    const scorre = () => { if (window.scrollY > window.innerHeight * 4) { vivo = false; setQuante(SOTTO.length); } else libero(); };
    if (quante > 0 || window.scrollY > 0) libero();
    else timer = setTimeout(() => { document.fonts?.ready.then(libero); timer = setTimeout(avanti, 2500); }, 120);
    window.addEventListener("scroll", scorre, { passive: true });
    return () => { vivo = false; clearTimeout(timer); window.removeEventListener("scroll", scorre); };
  }, [quante, mancano]);

  return (
    <div className="hm">
      <Apertura onNavigate={onNavigate} />
      {SOTTO.slice(0, pronte).map((Pezzo, i) => <Pezzo key={i} onNavigate={onNavigate} />)}
    </div>
  );
}
