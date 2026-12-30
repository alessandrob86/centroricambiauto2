import React from "react";
import { useAuth } from "../../lib/auth.jsx";
import Andamento from "../andamento/index.jsx";
import * as api from "./api.js";
import Giro from "./Giro.jsx";
import Promozioni from "./Promozioni.jsx";
import "./stile.css";

const { useState, useEffect, useCallback } = React;

/* ============================================================
   RAPPRESENTANTI — Andamento, promozioni e giro visite di chi segue i clienti.

   Ci entra chi ha ricevuto la password di Andamento, ma quella password serve solo per il
   fatturato: promozioni e giro si aprono col normale accesso, sennò sul telefono si
   richiuderebbero ogni quarto d'ora. A decidere chi vede cosa è il database.
   ============================================================ */

const PAGINE = [["andamento", "Andamento"], ["promozioni", "Promozioni"], ["giro", "Giro visite"]];

/* `prima` e `dopo`: il marchio e «Esci», nella pagina a parte che non ha il menu del sito. */
export default function Rappresentanti({ onNavigate, tab, nonAncora, prima = null, dopo = null }) {
  const { user, loading } = useAuth();
  const [io, setIo] = useState(undefined), [errore, setErrore] = useState(null);
  const [pagina, ...resto] = String(tab ?? "").split("/"), qui = PAGINE.some(([id]) => id === pagina) ? pagina : "andamento";
  const chiedi = useCallback(async () => { setErrore(null); try { setIo(await api.inizio()); } catch (e) { if (/accesso/.test(e.message)) setIo(null); else setErrore(e.message); } }, []);
  useEffect(() => { if (loading) return; if (user?.id) chiedi(); else setIo(null); }, [user?.id, loading, chiedi]);

  /* le pagine di dentro ad Andamento parlano ancora con i loro indirizzi */
  const daAndamento = useCallback((d) => onNavigate(/^andamento/.test(d) ? `rappresentanti/${d}` : d), [onNavigate]);
  const barra = (destra) => (
    <nav className="rv-barra" aria-label="Rappresentanti">
      <div>
        {prima}
        <span className="rv-schede">{PAGINE.map(([id, nome]) => <button key={id} type="button" className={qui === id ? "su" : ""} aria-current={qui === id ? "page" : undefined} onClick={() => onNavigate(`rappresentanti/${id}`)}>{nome}</button>)}</span>
        {destra}
        {dopo}
      </div>
    </nav>
  );
  /* chi non ha la password vede il solito avviso; il primo amministratore di sempre sceglie la sua */
  if (io === null) return <Andamento onNavigate={daAndamento} tab={resto.join("/")} nonAncora={nonAncora} />;
  if (qui === "andamento") return <div className="rv-radice">{barra(null)}<Andamento onNavigate={daAndamento} tab={resto.join("/")} nonAncora={nonAncora} /></div>;
  if (errore) return <div className="rv-radice">{barra(null)}<div className="rv-vuota" role="alert"><p>{errore}</p><button type="button" className="rv-btn" onClick={chiedi}>Riprova</button></div></div>;
  if (!io) return <div className="rv-radice">{barra(null)}<div className="rv-vuota" role="status"><p>Un momento…</p></div></div>;
  return (
    <div className={`rv-radice ${qui}`}>
      {qui === "giro" ? <Giro io={io} barra={barra} onNavigate={onNavigate} />
        : <>{barra(null)}<Promozioni scelta={resto[0]} onApri={(id) => onNavigate(id ? `rappresentanti/promozioni/${id}` : "rappresentanti/promozioni")} /></>}
    </div>
  );
}
