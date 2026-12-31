import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { allarga, altezza, COLONNE, MINIMO, muovi, PASSO, rettangolo, SPAZIO } from "./griglia.js";
import "./desk.css";

const { useCallback, useEffect, useLayoutEffect, useRef, useState } = React;

/* ============================================================
   LA GRIGLIA DEI RIQUADRI — si prendono dal titolo per spostarli e
   dall'angolo per farli grandi quanto serve.

   Col mouse funziona sempre, senza accendere niente. Col dito solo dopo
   «Personalizza», se no scorrendo la pagina si sposterebbero da soli. Con la
   tastiera: le frecce sull'angolo cambiano la misura, quelle sulla maniglia
   spostano.
   Il riquadro in mano segue il puntatore; la sagoma tratteggiata dice dove
   finirà. Il contenuto riceve lo spazio vero (`posto`) e si adatta mentre si tira.
   ============================================================ */
const SOGLIA = 6;   // punti: sotto, è un clic e non un trascinamento

export default function Griglia({ riquadri, disposizione, formato, minimi = {}, modifica, onCambia, comandi, children, largo }) {
  const colonne = COLONNE[formato], minimo = (c) => minimi[c] ?? MINIMO;
  const [mossa, setMossa] = useState(null);   // { codice, tipo, lista, libero }
  const presa = useRef(null), viva = useRef(null);
  const [pronta, setPronta] = useState(false);
  const lista = mossa?.lista ?? disposizione;
  const di = new Map(lista.map((r) => [r.codice, r]));
  useEffect(() => { const t = requestAnimationFrame(() => setPronta(true)); return () => cancelAnimationFrame(t); }, []);

  const calcola = useCallback(() => {
    const p = presa.current; if (!p) return;
    const dx = p.x - p.x0, dy = p.y + window.scrollY - p.y0;
    if (!p.via && Math.hypot(dx, dy) < SOGLIA) return;
    p.via = true;
    const r = p.da, passoX = (p.largo + SPAZIO) / p.colonne;
    let libero, nuova;
    if (p.tipo === "sposta") {
      libero = { ...r, left: Math.max(-20, Math.min(p.largo - r.width + 20, r.left + dx)), top: Math.max(-20, r.top + dy) };
      nuova = muovi(p.base, p.codice, Math.round(libero.left / passoX), Math.round(libero.top / PASSO), p.colonne);
    } else {
      const w = p.tipo === "giu" ? r.width : r.width + dx, h = p.tipo === "lato" ? r.height : r.height + dy;
      libero = { ...r, width: Math.max(passoX * p.minimo.w - SPAZIO, Math.min(p.largo - r.left, w)), height: Math.max(PASSO * p.minimo.h - SPAZIO, h) };
      nuova = allarga(p.base, p.codice, Math.round((libero.width + SPAZIO) / passoX), Math.round((libero.height + SPAZIO) / PASSO), p.colonne, p.minimo);
    }
    viva.current = nuova;
    setMossa({ codice: p.codice, tipo: p.tipo, lista: nuova, libero });
  }, []);

  const fine = useCallback((conferma) => {
    const p = presa.current; if (!p) return;
    presa.current = null;
    cancelAnimationFrame(p.giro);
    if (p.via && conferma && viva.current) p.onCambia(viva.current);
    if (p.via) { const ferma = (e) => { e.stopPropagation(); e.preventDefault(); }; window.addEventListener("click", ferma, { capture: true, once: true }); setTimeout(() => window.removeEventListener("click", ferma, { capture: true }), 60); }
    viva.current = null;
    setMossa(null);
  }, []);

  useEffect(() => {
    const muove = (e) => { const p = presa.current; if (!p || e.pointerId !== p.id) return; if (p.via) e.preventDefault(); p.x = e.clientX; p.y = e.clientY; calcola(); };
    const su = (e) => { if (presa.current?.id === e.pointerId) fine(true); };
    const via = (e) => { if (presa.current?.id === e.pointerId) fine(false); };
    const esc = (e) => { if (e.key === "Escape" && presa.current) { e.preventDefault(); fine(false); } };
    window.addEventListener("pointermove", muove, { passive: false }); window.addEventListener("pointerup", su); window.addEventListener("pointercancel", via); window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("pointermove", muove); window.removeEventListener("pointerup", su); window.removeEventListener("pointercancel", via); window.removeEventListener("keydown", esc); };
  }, [calcola, fine]);
  useEffect(() => () => { if (presa.current) cancelAnimationFrame(presa.current.giro); presa.current = null; }, []);

  const prendi = (e, codice, tipo, maniglia = false) => {
    if (e.button !== 0 || presa.current) return;
    if (e.pointerType !== "mouse" && !modifica) return;
    if (tipo === "sposta" && !maniglia && e.target.closest("button, a, input, select")) return;
    e.preventDefault();
    const r = di.get(codice);
    const p = presa.current = {
      id: e.pointerId, codice, tipo, colonne, largo, base: disposizione, da: rettangolo(r, largo, colonne), minimo: minimo(codice), onCambia,
      x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY + window.scrollY, via: false, giro: 0,
    };
    /* vicino ai bordi dello schermo la pagina scorre da sola */
    const scorri = () => {
      if (presa.current !== p) return;
      const v = !p.via ? 0 : p.y < 110 ? -(110 - p.y) / 6 : p.y > window.innerHeight - 70 ? (p.y - window.innerHeight + 70) / 6 : 0;
      if (v) { const prima = window.scrollY; window.scrollBy(0, v); if (window.scrollY !== prima) calcola(); }
      p.giro = requestAnimationFrame(scorri);
    };
    p.giro = requestAnimationFrame(scorri);
  };

  const conTasti = (e, codice, tipo) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    const r = di.get(codice);
    if (tipo === "misura") { onCambia(allarga(disposizione, codice, r.w + d[0], r.h + d[1], colonne, minimo(codice))); return; }
    /* si va avanti finché il riquadro non cambia davvero posto */
    for (let n = 1; n <= 40; n += 1) {
      const nuova = muovi(disposizione, codice, r.x + d[0] * n, r.y + d[1] * n, colonne), ora = nuova.find((x) => x.codice === codice);
      if (ora.x !== r.x || ora.y !== r.y) { onCambia(nuova); return; }
      if (d[0] && (r.x + d[0] * n <= 0 || r.x + r.w + d[0] * n >= colonne)) return;
    }
  };

  return (
    <div className={`dk-griglia ${modifica ? "modifica" : ""} ${mossa ? "in-moto" : ""} ${pronta ? "pronta" : ""}`} data-giro="desk"
      style={{ height: Math.max(altezza(lista), mossa ? mossa.libero.top + mossa.libero.height : 0) }}>
      {mossa && di.has(mossa.codice) && <Sagoma r={rettangolo(di.get(mossa.codice), largo, colonne)} />}
      {riquadri.map((r) => {
        const g = di.get(r.codice); if (!g) return null;
        const mio = mossa?.codice === r.codice, q = mio ? mossa.libero : rettangolo(g, largo, colonne);
        return (
          <section key={r.codice} className={`dk-riquadro ${mio ? "in-mano" : ""}`} data-riquadro={r.codice} aria-label={r.nome}
            style={{ width: q.width, height: q.height, transform: `translate3d(${q.left}px, ${q.top}px, 0)` }}>
            <header className="dk-testa" onPointerDown={(e) => prendi(e, r.codice, "sposta")} title={modifica ? undefined : "Trascina per spostare"}>
              {modifica && (
                <button type="button" className="dk-maniglia" aria-label={`Sposta ${r.nome}: usa le frecce`} onKeyDown={(e) => conTasti(e, r.codice, "sposta")}
                  onPointerDown={(e) => { e.stopPropagation(); prendi(e, r.codice, "sposta", true); }}><span aria-hidden="true">⠿</span></button>
              )}
              <Icon name={r.icona || "chevron-right"} size={15} color="var(--cra-red)" />
              <h2>{r.nome}</h2>
              {modifica && comandi?.(r)}
            </header>
            <Corpo>{(posto) => children(r, posto)}</Corpo>
            <span className="dk-bordo lato" onPointerDown={(e) => prendi(e, r.codice, "lato")} />
            <span className="dk-bordo giu" onPointerDown={(e) => prendi(e, r.codice, "giu")} />
            <button type="button" className="dk-angolo" aria-label={`Cambia la misura di ${r.nome}: trascina, o usa le frecce`} title="Trascina per ingrandire o rimpicciolire"
              onPointerDown={(e) => { e.stopPropagation(); prendi(e, r.codice, "misura"); }} onKeyDown={(e) => conTasti(e, r.codice, "misura")}>
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M14 4v10H4" fill="none" stroke="currentColor" strokeWidth="2.5" /></svg>
            </button>
          </section>
        );
      })}
    </div>
  );
}

function Sagoma({ r }) {
  return <div className="dk-sagoma" aria-hidden="true" style={{ width: r.width, height: r.height, transform: `translate3d(${r.left}px, ${r.top}px, 0)` }} />;
}

/* Il corpo dice al contenuto quanto posto ha davvero, in punti. */
function Corpo({ children }) {
  const rif = useRef(null);
  const [posto, setPosto] = useState(null);
  useLayoutEffect(() => {
    const el = rif.current;
    const leggi = () => setPosto((p) => { const w = el.clientWidth, h = el.clientHeight; return p && p.w === w && p.h === h ? p : { w, h }; });
    leggi();
    const o = new ResizeObserver(leggi);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return <div ref={rif} className="dk-corpo">{posto && children(posto)}</div>;
}
