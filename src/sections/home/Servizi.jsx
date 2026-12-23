import React from "react";
import { useScena, useFermo, rampa, mescola } from "./motore.js";
import auto from "../../assets/home/oggetti/auto.webp";
import moto from "../../assets/home/oggetti/moto.webp";
import noleggio from "../../assets/home/oggetti/noleggio.webp";
import cortesia from "../../assets/home/oggetti/cortesia.webp";
import elettrica from "../../assets/home/oggetti/elettrica.webp";
import centralino from "../../assets/home/oggetti/centralino.webp";

/* Gli id sono le ancore usate dal piè di pagina: non cambiarli. */
const SERVIZI = [
  { id: "srv-auto", img: auto, tono: "rosso", t: "Ricambi auto", d: "Ampia disponibilità per ogni marca e modello, microcar comprese." },
  { id: "srv-moto", img: moto, tono: "nero", t: "Ricambi moto", d: "Componenti e consumabili per le due ruote, sempre disponibili." },
  { id: "srv-noleggio", img: noleggio, tono: "bianco", t: "Noleggio messa in fase", d: "Attrezzi professionali per la messa in fase, quando ti servono." },
  { id: "srv-cortesia", img: cortesia, tono: "oro", t: "Auto di cortesia", d: "I tuoi clienti non restano a piedi durante gli interventi." },
  { id: "srv-elettrica", img: elettrica, tono: "rosso", t: "Divisione elettrica", d: "Una divisione dedicata ai ricambi per auto elettriche.", tag: "In arrivo" },
  { id: "srv-centralino", img: centralino, tono: "grigio", t: "Centralino dedicato", d: "Oltre 2.000 conversazioni gestite al mese, risposta in meno di 10 minuti." },
];
const N = SERVIZI.length, TAN = Math.tan((31 * Math.PI) / 180);
const dove = (i) => (i + 0.8) / N;   // il punto della corsa in cui il servizio i è fermo davanti

function Intro() {
  return (
    <React.Fragment>
      <h2 className="hm-h hm-h-xl">Cosa facciamo</h2>
      <p className="hm-lead">Dai ricambi auto e moto ai servizi per l&rsquo;officina: un unico fornitore per tutto quello che ti serve.</p>
    </React.Fragment>
  );
}
function Testo({ s }) {
  return <React.Fragment>{s.tag && <span className="hm-tag">{s.tag}</span>}<h3 className="hm-h">{s.t}</h3><p className="hm-lead">{s.d}</p></React.Fragment>;
}

/* Ogni servizio entra col triangolo rosso del marchio: la stessa mossa
   dell'apertura, che taglia via quello di prima. */
export function Servizi() {
  const fermo = useFermo();
  return fermo ? <Fermi /> : <Palco />;
}
function Palco() {
  const binario = React.useRef(null), strati = React.useRef([]), oggetti = React.useRef([]), testi = React.useRef([]), intro = React.useRef(null);
  const [qui, setQui] = React.useState(-1), ultimo = React.useRef(-1);

  useScena(binario, (p, { vw, vh, mouse }) => {
    const q = p * N, fine = -(vh * 0.62) / TAN; let davanti = -1;
    SERVIZI.forEach((s, i) => {
      const k = rampa(q, i + 0.04, i + 0.6), el = strati.current[i], og = oggetti.current[i], te = testi.current[i]; if (!el) return;
      const dopo = i < N - 1 ? rampa(q, i + 1.04, i + 1.6) : 0;
      if (k > 0.5) davanti = i;
      if (k <= 0 || dopo >= 1) { if (el.dataset.v !== "no") { el.dataset.v = "no"; el.style.clipPath = "polygon(0 0,0 0,0 0)"; } return; }
      el.dataset.v = "si"; const ax = mescola(vw * 1.04, fine, k), m = (vw * 1.03 - ax) * TAN;
      el.style.clipPath = k >= 1 ? "none" : `polygon(${ax}px 50%, 103% calc(50% - ${m}px), 103% calc(50% + ${m}px))`;
      const vivo = q - i - 0.6;
      og.style.transform = `translate3d(${(1 - k) * vw * 0.42 + dopo * -vw * 0.10 - mouse.x * 16}px, ${-vivo * vh * 0.035 - mouse.y * 12}px, 0) rotate(${(1 - k) * 26 - vivo * 3}deg) scale(${1 + Math.max(0, vivo) * 0.07})`;
      te.style.transform = `translate3d(${(1 - k) * vw * 0.16 - dopo * vw * 0.06}px, 0, 0)`;
    });
    if (intro.current) { const v = rampa(q, 0.04, 0.6); intro.current.style.transform = `translate3d(${-v * vw * 0.12}px,0,0)`; }
    if (davanti !== ultimo.current) { ultimo.current = davanti; setQui(davanti); }
  }, { morbido: 9 });

  const vai = (i) => {
    const el = binario.current, cima = window.scrollY + el.getBoundingClientRect().top;
    window.scrollTo({ top: cima + dove(i) * (el.offsetHeight - window.innerHeight), behavior: "smooth" });
  };
  return (
    <section id="servizi" data-filo="" ref={binario} className="hm-srv">
      {SERVIZI.map((s, i) => <span key={s.id} id={s.id} data-filo="" className="hm-segnaposto" style={{ top: `calc((100% - 100vh) * ${dove(i)})` }} />)}
      <div className="hm-srv-palco">
        <div className="hm-srv-strato bianco"><div ref={intro} className="hm-srv-intro"><Intro /></div></div>
        {SERVIZI.map((s, i) => (
          <article key={s.id} ref={(e) => { strati.current[i] = e; }} className={"hm-srv-strato " + s.tono} style={{ clipPath: "polygon(0 0,0 0,0 0)" }}>
            <img ref={(e) => { oggetti.current[i] = e; }} className="hm-srv-img" src={s.img} alt="" loading="lazy" decoding="async" width="900" height="900" />
            <div ref={(e) => { testi.current[i] = e; }} className="hm-srv-testo"><Testo s={s} /></div>
            <div className="hm-srv-nomi" aria-hidden="true">{SERVIZI.map((x, j) => <span key={x.id} className={j === i ? "qui" : ""}>{x.t}</span>)}</div>
          </article>
        ))}
        {/* i pulsanti veri stanno sopra le scritte di ogni strato, che si tagliano col triangolo */}
        <nav className={"hm-srv-nomi hm-srv-nav" + (qui < 0 ? " via" : "")} aria-label="Servizi">
          {SERVIZI.map((s, i) => <button key={s.id} type="button" aria-current={qui === i ? "true" : undefined} onClick={() => vai(i)}>{s.t}</button>)}
        </nav>
      </div>
    </section>
  );
}
function Fermi() {
  return (
    <section id="servizi" data-filo="" className="hm-srv-fermi">
      <div className="hm-largo"><div className="hm-srv-intro"><Intro /></div></div>
      {SERVIZI.map((s) => (
        <article key={s.id} id={s.id} data-filo="" className={"hm-srv-fermo " + s.tono}><div className="hm-srv-testo"><Testo s={s} /></div><img src={s.img} alt="" loading="lazy" width="900" height="900" /></article>
      ))}
    </section>
  );
}
