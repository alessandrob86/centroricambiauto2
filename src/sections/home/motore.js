/* Il motore dello scorrimento della home.
   Un solo ciclo per tutta la pagina: gira quando si scorre o si muove il
   mouse, poi si ferma. Ogni scena riceve quanta strada ha fatto (0 → 1). */
import React from "react";

const scene = new Set();
let ciclo = 0, prima = 0, ultimaY = 0, veloce = 0;
const mouse = { x: 0, y: 0, tx: 0, ty: 0 };

export const fermo = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const stringi = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mescola = (a, b, k) => a + (b - a) * k;
/** 0 prima di a, 1 dopo b, morbido in mezzo */
export const rampa = (v, a, b) => { const x = stringi((v - a) / (b - a)); return x * x * (3 - 2 * x); };
/** una linea spezzata: [[ingresso, uscita], …] */
export function spezzata(v, punti) {
  for (let i = 1; i < punti.length; i++) {
    const [x1, y1] = punti[i];
    if (v <= x1) { const [x0, y0] = punti[i - 1]; return x1 === x0 ? y1 : mescola(y0, y1, stringi((v - x0) / (x1 - x0))); }
  }
  return punti[punti.length - 1][1];
}

function passo(t) {
  const dt = Math.min(0.05, prima ? (t - prima) / 1000 : 0.016); prima = t;
  const y = window.scrollY, vh = window.innerHeight;
  veloce += ((y - ultimaY) / Math.max(dt, 0.001) - veloce) * Math.min(1, dt * 8); ultimaY = y;
  const km = 1 - Math.exp(-dt * 5); mouse.x += (mouse.tx - mouse.x) * km; mouse.y += (mouse.ty - mouse.y) * km;
  let vivo = Math.abs(veloce) > 4 || Math.abs(mouse.tx - mouse.x) + Math.abs(mouse.ty - mouse.y) > 0.002;
  /* prima si misura tutto, poi si scrive: il browser impagina una volta sola */
  const giro = []; for (const s of scene) if (s.ref.current) giro.push([s, s.ref.current.getBoundingClientRect()]);
  const vw = document.documentElement.clientWidth;
  for (const [s, r] of giro) {
    const corsa = s.modo === "vista" ? r.height + vh : Math.max(1, r.height - vh);
    const vero = stringi((s.modo === "vista" ? vh - r.top : -r.top) / corsa);
    const vicina = r.bottom > -vh * 0.5 && r.top < vh * 1.5;
    if (s.p === null || !vicina) s.p = vero; else s.p += (vero - s.p) * (1 - Math.exp(-dt * s.morbido));
    if (Math.abs(vero - s.p) > 0.00004) vivo = true; else s.p = vero;
    if (vicina || !s.fatta) { s.fatta = !vicina; if (s.fai(s.p, { vh, vw, veloce, mouse, dt, r }) === true) vivo = true; }
  }
  if (vivo) ciclo = requestAnimationFrame(passo); else { ciclo = 0; prima = 0; veloce = 0; }
}
export function sveglia() { if (!ciclo && scene.size) ciclo = requestAnimationFrame(passo); }
const muovi = (e) => { if (e.pointerType === "touch") return; mouse.tx = (e.clientX / window.innerWidth) * 2 - 1; mouse.ty = (e.clientY / window.innerHeight) * 2 - 1; sveglia(); };

/** Registra una scena. modo «fissa»: 0 quando la cima tocca il bordo alto, 1
    quando il fondo tocca quello basso. «vista»: da quando entra a quando esce. */
export function useScena(ref, fai, { modo = "fissa", morbido = 9, attiva = true } = {}) {
  const ultima = React.useRef(fai); ultima.current = fai;
  React.useEffect(() => {
    if (!attiva) return undefined;
    const s = { ref, modo, morbido, p: null, fatta: false, fai: (...a) => ultima.current(...a) };
    if (!scene.size) { ultimaY = window.scrollY; window.addEventListener("scroll", sveglia, { passive: true }); window.addEventListener("resize", sveglia); window.addEventListener("pointermove", muovi, { passive: true }); }
    scene.add(s); sveglia();
    return () => {
      scene.delete(s);
      if (!scene.size) { window.removeEventListener("scroll", sveglia); window.removeEventListener("resize", sveglia); window.removeEventListener("pointermove", muovi); cancelAnimationFrame(ciclo); ciclo = 0; prima = 0; }
    };
  }, [ref, modo, morbido, attiva]);
}

/** Vero quando chi guarda ha chiesto meno movimento (segue il cambio dal vivo). */
export function useFermo() {
  const [v, setV] = React.useState(fermo);
  React.useEffect(() => { const m = window.matchMedia("(prefers-reduced-motion: reduce)"); const f = () => setV(m.matches); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);
  return v;
}
