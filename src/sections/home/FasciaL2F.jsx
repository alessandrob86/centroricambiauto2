import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { useScena, useFermo, mescola } from "./motore.js";
import logo from "../../assets/brands/l2f-fascia.webp";
import officina from "../../assets/photos/l2f-officina.webp";
import fusto from "../../assets/home/prodotti/fusto.webp";
import tanica from "../../assets/home/prodotti/tanica.webp";
import batteria from "../../assets/home/prodotti/batteria.webp";
import pulitore from "../../assets/home/prodotti/pulitore.webp";
import commonrail from "../../assets/home/prodotti/commonrail1.webp";

/* L2F è il marchio di Centro Ricambi Auto: i prodotti galleggiano davanti
   all'officina, ognuno alla sua distanza. */
const PUNTI = ["Ricambi a marchio L2F selezionati per le officine", "Formazione dedicata con L2F Academy", "Area riservata: prezzi e vantaggi per le officine aderenti"];
const PRODOTTI = [
  { src: fusto, c: "fusto", corsa: 0.18, gira: 2 }, { src: tanica, c: "tanica", corsa: 0.46, gira: -5 }, { src: batteria, c: "batteria", corsa: 0.72, gira: 5 },
  { src: pulitore, c: "pulitore", corsa: 0.95, gira: -9 }, { src: commonrail, c: "rail", corsa: 1.25, gira: 12 },
];
export function FasciaL2F() {
  const fermo = useFermo(), sez = React.useRef(null), sfondo = React.useRef(null), pezzi = React.useRef([]);
  useScena(sez, (p, { vh, vw, mouse }) => {
    sfondo.current.style.transform = `translate3d(0, ${(p - 0.5) * 12}%, 0) scale(${mescola(1.12, 1.34, p)})`;
    const forza = vw < 820 ? 0.4 : 1;
    PRODOTTI.forEach((x, i) => { const el = pezzi.current[i]; if (el) el.style.transform = `translate3d(${-mouse.x * 26 * x.corsa}px, ${(0.52 - p) * x.corsa * vh * forza - mouse.y * 14 * x.corsa}px, 0) rotate(${(p - 0.5) * x.gira * 2.4}deg)`; });
  }, { modo: "vista", attiva: !fermo });
  return (
    <section ref={sez} className="hm-l2f">
      <div className="hm-l2f-sfondo" aria-hidden="true"><img ref={sfondo} src={officina} alt="" loading="lazy" decoding="async" /></div>
      <div className="hm-largo">
        <div className="hm-l2f-testo">
          <img src={logo} alt="L2F Parts, la linea ricambi premium di Centro Ricambi Auto" width={330} height={184} loading="lazy" className="hm-l2f-logo" />
          <h2 className="hm-h">L2F, i nostri ricambi per la tua officina</h2>
          <p className="hm-lead">L2F è la linea di ricambi a marchio Centro Ricambi Auto: un programma per le officine aderenti con prodotti selezionati, formazione e servizi per il lavoro di ogni giorno.</p>
          <ul>{PUNTI.map((t) => <li key={t}><Icon name="check" size={18} color="var(--cra-gold)" />{t}</li>)}</ul>
          <a className="hm-tasto rosso" href="https://www.l2f.it" target="_blank" rel="noopener noreferrer">Scopri L2F <Icon name="arrow-right" size={18} /></a>
        </div>
      </div>
      <div className="hm-l2f-pezzi" aria-hidden="true">{PRODOTTI.map((x, i) => <img key={x.c} ref={(e) => { pezzi.current[i] = e; }} className={x.c} src={x.src} alt="" loading="lazy" decoding="async" />)}</div>
    </section>
  );
}
