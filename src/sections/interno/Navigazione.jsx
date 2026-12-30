import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Icon } from "../../components/Icon.jsx";
import { useAvvisi, apriAvvisi, giraAvvisi, giraAvvisiDa, cambiaAvvisi } from "../../components/avvisi.js";
import { barraTelefono, doveSono, rotta } from "./sezioni.js";
import "./navigazione.css";

const { useEffect, useRef, useState } = React;

/* La barra dell'area interna, uguale nelle schede del personale e nel
   back-office. Sopra le sezioni (il mestiere), sotto le voci della sezione
   aperta, solo se sono più di una. A destra la propria foto: porta al
   profilo, che così non occupa una scheda.

   `qui`     = { pagina, codice } della pagina aperta
   `vai(v)`  = apre una voce
   `bollo`   = annunci ancora da leggere
   `faccia`  = la foto già disegnata, o null per chi non è personale */
export function TestataInterna({ sezioni, qui, vai, bollo = 0, persona = null, sotto = "", faccia = null, vaiProfilo, mobile, titolo }) {
  const dove = doveSono(sezioni, qui);
  const nome = titolo ?? dove?.voce.nome ?? "Area interna";
  const avvisi = useAvvisi();
  const conBollo = (s) => bollo > 0 && s.voci.some((v) => v.codice === "bacheca");

  /* Sul telefono le voci scorrono di lato: quella aperta si porta in vista da
     sola, altrimenti si guarda una pagina senza sapere quale. Si muove la
     striscia, non la pagina. */
  const striscia = useRef(null);
  const quante = dove?.sezione.voci.length ?? 0;
  useEffect(() => {
    const centra = () => {
      const s = striscia.current, on = s?.querySelector(".nav-int-voce.on");
      if (on) s.scrollLeft = on.offsetLeft - s.offsetLeft - (s.clientWidth - on.offsetWidth) / 2;
    };
    centra();
    // i caratteri del sito arrivano dopo, e allargano le voci
    document.fonts?.ready?.then(centra).catch(() => {});
  }, [qui?.pagina, qui?.codice, mobile, quante]);

  return (
    <header className="nav-int">
      <div className="nav-int-riga">
        {mobile ? <h1 className="nav-int-titolo">{nome}</h1> : (
          <React.Fragment>
            <h1 className="nav-int-nascosto">Area interna: {nome}</h1>
            <nav className="nav-int-sezioni" aria-label="Sezioni" data-giro="nav">
              {sezioni.map((s) => (
                <button key={s.codice} type="button" className={`nav-int-sezione ${dove?.sezione.codice === s.codice ? "on" : ""}`}
                  aria-current={dove?.sezione.codice === s.codice ? "true" : undefined} onClick={() => vai(s.voci[0])}>
                  {s.nome}
                  {conBollo(s) && <span className="dip-tab-badge" aria-label={`${bollo} annunci da leggere`}>{bollo}</span>}
                </button>
              ))}
            </nav>
          </React.Fragment>
        )}
        {/* Da computer avvisi e suggerimenti stanno qui; sul telefono nella barra
            in basso. I tondi sospesi coprivano i pulsanti delle righe. */}
        {!mobile && (
          <span className="nav-int-tasti">
            <button type="button" className="nav-int-tasto" data-giro="feedback" data-apre-avvisi="" aria-expanded={avvisi.aperto === "suggerimenti"}
              aria-label="Manda un suggerimento" title="Manda un suggerimento" onClick={(e) => giraAvvisiDa("suggerimenti", e.currentTarget)}>
              <Icon name="message-circle" size={20} />
            </button>
            <button type="button" className="nav-int-tasto" data-giro="campanella" data-apre-avvisi="" aria-expanded={avvisi.aperto === "notifiche"}
              aria-label={avvisi.daLeggere ? `Avvisi: ${avvisi.daLeggere} da leggere` : "Avvisi"} title="Avvisi" onClick={(e) => giraAvvisiDa("notifiche", e.currentTarget)}>
              <Icon name="bell" size={20} />
              {avvisi.daLeggere > 0 && <span className="dip-giu-bollo">{avvisi.daLeggere > 9 ? "9+" : avvisi.daLeggere}</span>}
            </button>
          </span>
        )}
        {faccia && (
          <button type="button" className={`nav-int-io ${qui?.codice === "profilo" ? "on" : ""}`} onClick={vaiProfilo}
            title="Il mio profilo" aria-label="Il mio profilo">
            {!mobile && <span><b>{persona}</b>{sotto}</span>}
            {faccia}
          </button>
        )}
      </div>
      {dove && dove.sezione.voci.length > 1 && (
        <nav className="nav-int-voci" aria-label={dove.sezione.nome} ref={striscia}>
          {dove.sezione.voci.map((v) => (
            <button key={rotta(v)} type="button" className={`nav-int-voce ${dove.voce === v ? "on" : ""}`}
              aria-current={dove.voce === v ? "page" : undefined} onClick={() => vai(v)}>
              {v.nome}
              {v.codice === "bacheca" && bollo > 0 && <span className="dip-tab-badge">{bollo}</span>}
            </button>
          ))}
        </nav>
      )}
    </header>
  );
}

/* Sul telefono la navigazione sta in basso, dove arriva il pollice: poche
   voci sempre uguali, e «Menu» che apre un elenco grande con tutto il resto. */
export function BarraGiu({ sezioni, qui, vai, vaiProfilo = null, bollo = 0 }) {
  const [altro, setAltro] = useState(false);
  const { fisse, altre } = barraTelefono(sezioni);
  const dove = doveSono(sezioni, qui);
  const inAltro = !dove || altre.some((s) => s.codice === dove.sezione.codice);
  const avvisi = useAvvisi();

  // il tasto Esc chiude l'elenco, e cambiando pagina non resta aperto
  useEffect(() => { setAltro(false); }, [qui?.pagina, qui?.codice]);
  useEffect(() => {
    if (!altro) return undefined;
    const esc = (e) => { if (e.key === "Escape") setAltro(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [altro]);

  const scegli = (v) => { setAltro(false); cambiaAvvisi({ aperto: null }); vai(v); };

  return (
    <React.Fragment>
      <AnimatePresence>
        {altro && (
          <React.Fragment>
            <motion.div className="dip-velo" onClick={() => setAltro(false)}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            <motion.div className="nav-int-foglio" id="nav-int-altro"
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}>
              {altre.map((s) => (
                <div key={s.codice} className="nav-int-foglio-gruppo">
                  {/* una sezione con una voce sola che si chiama uguale: il nome si scrive una volta */}
                  {(s.voci.length > 1 || s.voci[0].nome !== s.nome) && <span className="nav-int-foglio-titolo"><Icon name={s.icona} size={15} /> {s.nome}</span>}
                  {s.voci.map((v) => (
                    <button key={rotta(v)} type="button" className={`nav-int-foglio-voce ${dove?.voce === v ? "on" : ""}`} onClick={() => scegli(v)}>
                      {v.nome}
                      {v.codice === "bacheca" && bollo > 0 && <span className="dip-tab-badge">{bollo}</span>}
                    </button>
                  ))}
                </div>
              ))}
              {vaiProfilo && (
                <button type="button" className={`nav-int-foglio-voce ${qui?.codice === "profilo" ? "on" : ""}`}
                  onClick={() => { setAltro(false); vaiProfilo(); }}>Il mio profilo</button>
              )}
              <button type="button" className="nav-int-foglio-voce" data-apre-avvisi=""
                onClick={() => { setAltro(false); apriAvvisi("suggerimenti"); }}>
                Manda un suggerimento <Icon name="message-circle" size={18} />
              </button>
            </motion.div>
          </React.Fragment>
        )}
      </AnimatePresence>

      <nav className="dip-giu" aria-label="Sezioni" data-giro="nav">
        {fisse.map((s) => {
          const on = dove?.sezione.codice === s.codice && !altro;
          return (
            <button key={s.codice} type="button" className={`dip-giu-voce ${on ? "on" : ""}`}
              aria-current={on ? "page" : undefined} onClick={() => scegli(s.voci[0])}>
              <span className="dip-giu-icona"><Icon name={s.icona} size={20} /></span>
              <span className="dip-giu-nome">{s.corto ?? s.nome}</span>
            </button>
          );
        })}
        {/* Le notifiche stanno qui, sotto il pollice, e non in un tondo sospeso
            sopra la pagina: copriva i pulsanti che si volevano premere. */}
        <button type="button" className={`dip-giu-voce ${avvisi.aperto === "notifiche" ? "on" : ""}`}
          data-giro="campanella" data-apre-avvisi="" aria-expanded={avvisi.aperto === "notifiche"}
          aria-label={avvisi.daLeggere ? `Avvisi: ${avvisi.daLeggere} da leggere` : "Avvisi"}
          onClick={() => { setAltro(false); giraAvvisi("notifiche"); }}>
          <span className="dip-giu-icona">
            <Icon name="bell" size={20} />
            {avvisi.daLeggere > 0 && <span className="dip-giu-bollo">{avvisi.daLeggere > 9 ? "9+" : avvisi.daLeggere}</span>}
          </span>
          <span className="dip-giu-nome">Avvisi</span>
        </button>
        <button type="button" className={`dip-giu-voce ${altro || inAltro ? "on" : ""}`}
          onClick={() => { cambiaAvvisi({ aperto: null }); setAltro((v) => !v); }} aria-expanded={altro} aria-controls="nav-int-altro">
          <span className="dip-giu-icona">
            <Icon name="menu" size={20} />
            {bollo > 0 && <span className="dip-giu-bollo">{bollo}</span>}
          </span>
          <span className="dip-giu-nome">Menu</span>
        </button>
      </nav>
    </React.Fragment>
  );
}
