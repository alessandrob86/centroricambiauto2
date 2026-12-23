import React from "react";
import { useScena, useFermo, mescola } from "./motore.js";
import banco from "../../assets/photos/collecchio-banco.webp";
import banco2 from "../../assets/photos/collecchio-banco-2.webp";
import muro from "../../assets/photos/collecchio-brand-wall.webp";

const MOTIVI = [
  { t: "Centralino sempre pronto", d: "Rispondiamo a ogni richiesta: oltre 2.000 conversazioni gestite al mese." },
  { t: "Preventivi chiari", d: "Sai subito quanto spendi, senza sorprese." },
  { t: "Spedizioni affidabili", d: "Consegne puntuali, per non farti perdere tempo in officina." },
];

/* Una foto in cornice: la cornice scorre alla sua profondità, dentro si avvicina. */
function Foto({ src, alt, classe, corsa, attiva }) {
  const fuori = React.useRef(null), dentro = React.useRef(null);
  useScena(fuori, (p, { vh, vw }) => {
    const c = vw < 820 ? corsa * 0.35 : corsa;
    dentro.current.parentElement.style.transform = `translate3d(0, ${(0.5 - p) * c * vh}px, 0)`;
    dentro.current.style.transform = `scale(${mescola(1.32, 1.04, p)})`;
  }, { modo: "vista", attiva });
  return <div ref={fuori} className={"hm-foto " + classe}><div><img ref={dentro} src={src} alt={alt} loading="lazy" decoding="async" width="960" height="960" /></div></div>;
}
export function Perche() {
  const attiva = !useFermo();
  return (
    <section className="hm-perche">
      <div className="hm-perche-g">
        <div className="hm-perche-testa">
          <h2 className="hm-h">Un fornitore su cui contare</h2>
          <p className="hm-lead">Con Centro Ricambi Auto hai risposte rapide, prezzi chiari e consegne puntuali, ogni giorno.</p>
        </div>
        <Foto src={banco} alt="Il banco rosso della sede di Collecchio" classe="a" corsa={0.10} attiva={attiva} />
        <Foto src={muro} alt="La parete dei marchi nella sede di Collecchio" classe="b" corsa={0.34} attiva={attiva} />
        <Foto src={banco2} alt="La sede di Collecchio vista dall'ingresso" classe="c" corsa={0.22} attiva={attiva} />
        <dl className="hm-motivi">{MOTIVI.map((m) => <div key={m.t}><dt>{m.t}</dt><dd>{m.d}</dd></div>)}</dl>
      </div>
    </section>
  );
}
