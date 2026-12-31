import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { MODI, STANDARD, nomiDi } from "./conti.js";
import * as api from "./api.js";

const { useEffect, useRef, useState } = React;

/** Una figura del deposito, chiesta quando serve. */
export function Figura({ via, url, alt = "" }) {
  const [u, setU] = useState(url ?? null);
  useEffect(() => { let vivo = true; if (via) api.fileDeposito(via).then((x) => { if (vivo) setU(x); }).catch(() => {}); else setU(url ?? null); return () => { vivo = false; }; }, [via, url]);
  return u ? <img src={u} alt={alt} crossOrigin={/^(blob|data):/.test(u) ? undefined : "anonymous"} loading="lazy" /> : null;
}

export function Attesa({ inCorso }) {
  const [passati, setPassati] = useState(0);
  useEffect(() => { const guarda = () => setPassati(Math.max(0, Math.round((Date.now() - inCorso.da) / 1000))), t = setInterval(guarda, 1000); guarda(); return () => clearInterval(t); }, [inCorso.da]);
  return (
    <div className="pi-attesa" role="status"><span className="pi-barra" aria-hidden="true" />
      <b>{inCorso.quante > 1 ? `ChatGPT prepara ${inCorso.quante} proposte…` : "ChatGPT sta disegnando…"}</b>
      <span>{passati < 25 ? "Ci vuole un minuto o due." : `Sono passati ${passati} secondi. Se chiudi non perdi niente: le ritrovi fra gli ultimi disegni.`}</span></div>
  );
}

/** La fila da cui si sceglie: la standard, le proposte arrivate e il posto di quelle in arrivo. */
export function Proposte({ proposte, scelta, standard, inArrivo, forma, onScegli }) {
  const nomi = nomiDi([...proposte, ...inArrivo.map((modo) => ({ modo }))]), stile = { aspectRatio: `${forma.w}/${forma.h}` };
  /* la fila scorre di lato: quella scelta resta in vista, senza muovere il resto della pagina */
  const fila = useRef(null);
  useEffect(() => {
    const f = fila.current, x = f?.querySelector(".si"); if (!x) return;
    f.scrollTo({ left: x.offsetLeft - f.offsetLeft - (f.clientWidth - x.offsetWidth) / 2, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [scelta, proposte.length]);
  const uno = (id, nome, figura) => (
    <button key={id} type="button" className={id === scelta ? "si" : ""} aria-pressed={id === scelta} onClick={() => onScegli(id)}>
      <span className="pi-fig" style={stile}>{figura}{id === scelta && <i><Icon name="check" size={15} /></i>}</span><b>{nome}</b></button>
  );
  return (
    <div className="pi-proposte" role="group" aria-label="Le proposte" ref={fila}>
      {uno(STANDARD, "Standard", standard && <img src={standard} alt="" />)}
      {proposte.map((x, i) => uno(x.id, nomi[i], <Figura via={x.via} />))}
      {inArrivo.map((modo, i) => <span key={`arriva-${i}`} className="pi-arriva"><span className="pi-fig" style={stile} /><b>{nomi[proposte.length + i]}</b></span>)}
    </div>
  );
}

/** Quali proposte preparare: ne resta accesa almeno una. */
export function Modi({ modi, cambia }) {
  return (
    <section className="pi-parte">
      <h3>Cosa prepara ChatGPT?</h3>
      <div className="pi-modi" role="group" aria-label="Le proposte da preparare">
        {MODI.map((m) => { const si = modi.includes(m.id); return (
          <button key={m.id} type="button" className={si ? "si" : ""} aria-pressed={si} disabled={si && modi.length === 1} onClick={() => cambia(si ? modi.filter((x) => x !== m.id) : [...modi, m.id])}>
            <i>{si && <Icon name="check" size={18} />}</i><span><b>{m.nome}</b><span>{m.nota}</span></span></button>
        ); })}
      </div>
      <p className="pi-nota">Una proposta per ogni voce accesa. Ognuna costa pochi centesimi sul conto OpenAI. La standard e gli ultimi disegni sono gratis.</p>
    </section>
  );
}
