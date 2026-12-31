import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { cambia, rinnova, useDispensa } from "../../lib/dispensa.js";
import { DatiVecchi } from "../../components/DatiVecchi.jsx";
import { ACQUISTO, CATALOGO } from "./cache.js";
import { costruisciIndici } from "./dati.js";
import TrovaOlio from "./TrovaOlio.jsx";
import PrezziVendita from "./PrezziVendita.jsx";
import Listini from "./Listini.jsx";
import "./stile.css";

const { useState, useEffect, useCallback, useMemo, useRef } = React;

/* ============================================================
   LUBRIFICANTI — «ognuno il suo banco» (proposta C, scelta il 26/11/2026).

   Si arriva sempre su «Trova l'olio», per tutti (scelta dell'utente, 27/11).
   Manager, finanza e amministratore hanno in più i Prezzi di vendita;
   l'amministratore anche Listini e condizioni. Gli altri vedono solo i prezzi di vendita.
   Gli ordini ai fornitori non stanno più qui: li fa la sezione «Ordini ai fornitori»
   (src/sections/ordini), che si apre a persona; «Ordina» porta lì, a chi la vede.
   `puoGestire` e `isAdmin` decidono soltanto cosa MOSTRARE: costi, condizioni,
   ordini e giacenze a chi non comanda non arrivano nemmeno, li ferma il database.
   ============================================================ */

export default function Lub(props) {
  const { puoGestire, isAdmin, setErr, fuoco, vaiA, schedeVisibili } = props;
  const [pagina, setPagina] = useState("trova");
  const voce = useDispensa(CATALOGO), voceAcquisto = useDispensa(puoGestire ? ACQUISTO : null);
  const catalogo = voce.dati, acquisto = voceAcquisto.dati ?? null;
  const errore = voce.errore ?? voceAcquisto.errore;

  const carica = useCallback(() => Promise.all([rinnova(CATALOGO), puoGestire ? rinnova(ACQUISTO) : null]).catch(() => {}), [puoGestire]);

  /* «Trova l'olio» si apre subito con quello che c'è. Dove si scrivono prezzi e
     condizioni invece si aspetta la prima lettura vera: si parte sempre dai numeri di adesso. */
  const [confermato, setConfermato] = useState(false), partito = useRef(false);
  const aggiorno = voce.aggiorno || voceAcquisto.aggiorno;
  useEffect(() => {
    if (aggiorno) partito.current = true;
    else if (partito.current && !errore && catalogo && (!puoGestire || acquisto)) setConfermato(true);
  }, [aggiorno, errore, catalogo, acquisto, puoGestire]);

  /* Dal riquadro della propria pagina si arriva con la ricerca già scritta («q=5W-30»). */
  const ricerca = typeof fuoco === "string" && fuoco.startsWith("q=") ? decodeURIComponent(fuoco.slice(2)) : "";
  useEffect(() => { if (ricerca) setPagina("trova"); }, [ricerca]);

  const indici = useMemo(() => (catalogo ? costruisciIndici(catalogo, acquisto) : null), [catalogo, acquisto]);

  /* Un prezzo cambiato si aggiorna subito qui, senza ricaricare tutto il catalogo. */
  const cambiaPrezzoLocale = useCallback((formatoId, prezzo) => {
    cambia(CATALOGO, (c) => {
      const altri = c.prezzi.filter((p) => p.formato_id !== formatoId);
      return { ...c, prezzi: prezzo == null ? altri : [...altri, { formato_id: formatoId, prezzo, aggiornato_il: new Date().toISOString() }] };
    });
  }, []);

  /* «Ordina» porta alla sezione degli ordini, sul fornitore di quel marchio: solo a chi la vede. */
  const vedeOrdini = (schedeVisibili ?? []).some((s) => s.codice === "ordini_fornitori") && typeof vaiA === "function";
  const apriNellOrdine = useCallback((marchioId) => vaiA("ordini_fornitori", `m=${marchioId}`), [vaiA]);

  const pagine = [
    { id: "trova", nome: "Trova l'olio" },
    puoGestire && { id: "prezzi", nome: "Prezzi di vendita" },
    isAdmin && { id: "listini", nome: "Listini e condizioni" },
  ].filter(Boolean);

  if (errore && !catalogo) {
    return (
      <div className="mod-lub-scheda mod-lub-vuoto">
        <strong><Icon name="alert-circle" size={16} /> {errore.message}</strong>
        <button type="button" className="adm-btn ghost mini" onClick={carica}><Icon name="refresh-cw" size={13} /> Riprova</button>
      </div>
    );
  }
  if (!indici) return <div className="mod-lub-scheda mod-lub-vuoto">Caricamento lubrificanti…</div>;
  if (catalogo.oli.length === 0) return <div className="mod-lub-scheda mod-lub-vuoto">Il catalogo lubrificanti è ancora vuoto.</div>;

  const comuni = { ...props, indici, catalogo, acquisto, ricarica: carica, setErr };

  return (
    <div className="mod-lub-radice">
      <header className="mod-lub-testata">
        <div className="mod-lub-testata-riga">
          <span className="mod-lub-testata-titolo">{pagine.find((p) => p.id === pagina)?.nome ?? "Lubrificanti"}</span>
          <nav className="mod-lub-nav" aria-label="Sezioni lubrificanti">
            {pagine.map((p) => (
              <button key={p.id} type="button" className={`mod-lub-nav-voce ${pagina === p.id ? "on" : ""}`}
                aria-current={pagina === p.id ? "page" : undefined} onClick={() => setPagina(p.id)}>
                <strong>{p.nome}</strong>
              </button>
            ))}
          </nav>
        </div>
        <div className="mod-lub-striscia" />
      </header>
      <DatiVecchi voce={{ ...voce, errore, aggiorno }} riprova={carica} />
      {pagina !== "trova" && !confermato && !errore && <div className="mod-lub-scheda mod-lub-vuoto">Carico gli ultimi prezzi…</div>}
      {pagina === "trova" && <TrovaOlio {...comuni} ricercaIniziale={ricerca} apriNellOrdine={vedeOrdini ? apriNellOrdine : null} />}
      {pagina === "prezzi" && puoGestire && confermato && <PrezziVendita {...comuni} cambiaPrezzoLocale={cambiaPrezzoLocale} />}
      {pagina === "listini" && isAdmin && confermato && <Listini {...comuni} />}
    </div>
  );
}
