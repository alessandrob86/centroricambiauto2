import React from "react";
import { useScena, useFermo, rampa } from "./motore.js";
import scie from "../../assets/backgrounds/cra-sfondo-2.webp";

/* I numeri come su un contachilometri: le cifre girano mentre si scorre e la
   riga che si sta leggendo si accende. */
const NUMERI = [
  { n: "3.000", t: "clienti totali" },
  { n: "600", t: "clienti fidelizzati" },
  { n: "700", t: "preventivi al giorno" },
  { n: "450", t: "ordini evasi al giorno" },
  { n: "2.000", t: "conversazioni gestite al mese" },
  { n: "<10", t: "minuti per avere una risposta" },
];
const CIFRE = "01234567890123456789".split("");

function Rulli({ testo }) {
  return (
    <span className="hm-odo" aria-hidden="true">
      {testo.split("").map((c, i) => (/\d/.test(c)
        ? <span key={i} className="hm-odo-c"><span style={{ "--n": 10 + Number(c), "--r": i * 0.06 }}>{CIFRE.map((x, j) => <i key={j}>{x}</i>)}</span></span>
        : <span key={i} className="hm-odo-s">{c}</span>))}
    </span>
  );
}
function Riga({ n, t, attiva }) {
  const ref = React.useRef(null);
  useScena(ref, (p) => {
    const el = ref.current; if (!el) return;
    el.style.setProperty("--k", rampa(p, 0.06, 0.42).toFixed(4));
    el.style.setProperty("--acceso", (rampa(p, 0.2, 0.42) * (1 - rampa(p, 0.66, 0.86))).toFixed(3));
  }, { modo: "vista", attiva });
  return (
    <li ref={ref} className="hm-num">
      <Rulli testo={n} /><span className="hm-solo-voce">{n.replace("<", "meno di ")} </span><span className="hm-num-t">{t}</span>
    </li>
  );
}
export function Numeri() {
  const fermo = useFermo(), sez = React.useRef(null), sfondo = React.useRef(null);
  useScena(sez, (p) => { if (sfondo.current) sfondo.current.style.transform = `translate3d(0, ${(p - 0.5) * 26}%, 0) scale(1.35)`; }, { modo: "vista", attiva: !fermo });
  return (
    <section ref={sez} className="hm-numeri">
      <div className="hm-scie" aria-hidden="true"><img ref={sfondo} src={scie} alt="" loading="lazy" /></div>
      <div className="hm-largo">
        <div className="hm-num-testa">
          <h2 className="hm-h">Insieme a te con i fatti</h2>
          <p className="hm-motto">#Andiamo<b>Insieme</b>Oltre</p>
        </div>
        <ul className="hm-num-lista">{NUMERI.map((r) => <Riga key={r.t} {...r} attiva={!fermo} />)}</ul>
      </div>
    </section>
  );
}
