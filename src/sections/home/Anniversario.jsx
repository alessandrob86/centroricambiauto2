import React from "react";
import { Button } from "../../components/ds/Button.jsx";
import { Magnetic } from "../../components/shared.jsx";
import { Icon } from "../../components/Icon.jsx";
import { useScena, useFermo, rampa } from "./motore.js";
import cifra from "../../assets/logos/cra35-cifra-oro.svg?raw";

/* La chiusura: si parte dentro il triangolo rosso del «35», si indietreggia e
   appare la cifra intera. 1480 × 1061 sono le misure del disegno. */
const L = 1480, A = 1061, CUORE = [1330, 671];   // un punto in mezzo al triangolo rosso
const TAPPE = [["1992", "Nasce a Napoli"], ["2005", "Cresce la rete"], ["2018", "Verso il Nord, in Emilia-Romagna"], ["2026", "5 sedi attive, da Milano a Napoli"], ["2027", "35 anni al tuo fianco"]];

function arrivo(W, H, testo) {   // il riquadro finale: a sinistra su computer; su telefono sopra il testo
  if (W / H < 0.95) { const su = 84, posto = Math.max(90, testo - su - 18), px = Math.min(W * 0.78, posto * (L / A)), w = (L * W) / px; return { w, cx: L / 2, cy: A / 2 + ((H / 2 - su - posto / 2) * w) / W }; }
  const w = Math.max(L / 0.40, (A / 0.62) * (W / H)); return { w, cx: L / 2 + (0.5 - 0.27) * w, cy: A / 2 - 0.02 * w };
}
function Testo({ onNavigate, righe }) {
  return (
    <React.Fragment>
      <h2 className="hm-h">Da 35 anni il ricambio giusto, subito</h2>
      <ol className="hm-tappe">{TAPPE.map(([y, t], i) => <li key={y} ref={righe ? (e) => { righe.current[i] = e; } : undefined}><b>{y}</b><span>{t}</span></li>)}</ol>
      <div className="hm-azioni">
        <Magnetic><Button variant="primary" size="lg" onClick={() => onNavigate("contatti")}>Richiedi un preventivo</Button></Magnetic>
        <div className="hm-contatti">
        <a className="hm-contatto" href="https://wa.me/39028463035" target="_blank" rel="noopener noreferrer"><Icon name="message-circle" size={18} />WhatsApp <span>+39 02 846 3035</span></a>
        <a className="hm-contatto" href="tel:+39081281732"><Icon name="phone" size={18} />Centralino <span>+39 081 281732</span></a>
        </div>
      </div>
    </React.Fragment>
  );
}
export function Anniversario({ onNavigate }) {
  const fermo = useFermo();
  if (fermo) return <section className="hm-35 ferma"><div className="hm-35-cifra" aria-hidden="true" dangerouslySetInnerHTML={{ __html: cifra }} /><div className="hm-35-testo"><Testo onNavigate={onNavigate} /></div></section>;
  return <Zoom onNavigate={onNavigate} />;
}
function Zoom({ onNavigate }) {
  const binario = React.useRef(null), disegno = React.useRef(null), testo = React.useRef(null), righe = React.useRef([]), cima = React.useRef(300);
  React.useEffect(() => { const o = new ResizeObserver(() => { cima.current = testo.current?.offsetTop ?? 300; }); o.observe(testo.current); o.observe(binario.current); return () => o.disconnect(); }, []);
  useScena(binario, (p, { vw, vh, mouse }) => {
    const svg = disegno.current?.firstElementChild; if (!svg) return;
    const k = 1 - Math.pow(1 - Math.min(1, p / 0.66), 2.2), f = arrivo(vw, vh, cima.current), w0 = Math.min(90, 90 * (vw / vh)), w = w0 * Math.pow(f.w / w0, k);
    /* il punto guardato si sposta in proporzione a quanto si è già indietreggiato */
    const s = (w - w0) / (f.w - w0), cx = CUORE[0] + (f.cx - CUORE[0]) * s + mouse.x * w * 0.006, cy = CUORE[1] + (f.cy - CUORE[1]) * s + mouse.y * w * 0.006, h = w * (vh / vw);
    svg.setAttribute("viewBox", `${cx - w / 2} ${cy - h / 2} ${w} ${h}`);
    const o = rampa(p, 0.44, 0.62); testo.current.style.opacity = o; testo.current.style.transform = `translate3d(${(1 - o) * 70}px,0,0)`; testo.current.style.pointerEvents = o > 0.6 ? "auto" : "none";
    righe.current.forEach((el, i) => { if (el) el.style.setProperty("--k", rampa(p, 0.52 + i * 0.05, 0.66 + i * 0.05).toFixed(3)); });
  }, { morbido: 8 });
  /* col tasto Tab si arriva ai pulsanti quando la scena è ancora all'inizio: si va dove si vedono */
  const mostra = () => { if (Number(testo.current.style.opacity) < 0.6) window.scrollTo({ top: binario.current.getBoundingClientRect().bottom + window.scrollY - window.innerHeight }); };
  return (
    <section ref={binario} className="hm-35">
      <div className="hm-35-palco">
        <div ref={disegno} className="hm-35-cifra" aria-hidden="true" dangerouslySetInnerHTML={{ __html: cifra.replace("<svg ", '<svg preserveAspectRatio="xMidYMid slice" ') }} />
        <div ref={testo} className="hm-35-testo" onFocus={mostra}><Testo onNavigate={onNavigate} righe={righe} /></div>
      </div>
    </section>
  );
}
