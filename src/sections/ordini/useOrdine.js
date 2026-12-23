import React from "react";
import * as api from "./api.js";
import { quantitaPerArticolo } from "./calcolo.js";

const { useState, useEffect, useRef, useCallback } = React;

const OGNI = 10000;   // ogni quanto si rilegge l'ordine aperto (millisecondi)

/* Sto scrivendo in una casella di questa sezione? Allora non si rilegge (si perderebbe quello che scrivo). */
const staScrivendo = () => {
  const a = document.activeElement;
  return !!a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA") && !!a.closest?.(".ord-radice");
};

/* L'ordine aperto: testata, righe e quantità. Ogni clic si vede subito e si salva
   subito; il database risponde con il numero giusto. Ogni 10 secondi (con la pagina
   in vista) si rilegge, per vedere quello che fanno gli altri. */
export function useOrdine(ordineId, { onErrore } = {}) {
  const [stato, setStato] = useState({ ordine: null, q: null, caricato: null });
  const [errore, setErrore] = useState(null);
  const inCorso = useRef(new Map());   // chiave → quante scritture aspettano risposta
  const versione = useRef(0);

  const leggi = useCallback(async (silenzioso = false) => {
    if (!ordineId) { setStato({ ordine: null, q: null, caricato: null }); return; }
    const v = ++versione.current;
    try {
      const { ordine, righe } = await api.apriOrdine(ordineId);
      if (v !== versione.current) return;   // nel frattempo è arrivata una lettura più nuova
      if (inCorso.current.size) return;     // una scrittura sta per cambiare tutto: aspetto il giro dopo
      setStato({ ordine, q: quantitaPerArticolo(righe), caricato: ordineId });
      setErrore(null);
    } catch (e) {
      if (!silenzioso) setErrore(e.message);
    }
  }, [ordineId]);

  useEffect(() => { setStato((s) => (s.caricato === ordineId ? s : { ordine: null, q: null, caricato: null })); leggi(); }, [leggi, ordineId]);

  /* Il giro di controllo: solo con la pagina in vista e senza nessuno che scrive. */
  useEffect(() => {
    if (!ordineId) return undefined;
    const giro = () => {
      if (document.visibilityState !== "visible" || staScrivendo() || inCorso.current.size) return;
      leggi(true);
    };
    const t = setInterval(giro, OGNI);
    const torna = () => { if (document.visibilityState === "visible") giro(); };
    document.addEventListener("visibilitychange", torna);
    window.addEventListener("focus", torna);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", torna); window.removeEventListener("focus", torna); };
  }, [ordineId, leggi]);

  /* Cambia una quantità: tipo «filtro» | «kit» | «formato». somma = true aggiunge (anche in meno). */
  const cambia = useCallback(async (tipo, articoloId, polo, valore, somma) => {
    const chiave = `${tipo}:${articoloId}:${polo}`;
    const mappa = tipo === "filtro" ? "filtri" : tipo === "kit" ? "kit" : "formati";
    const metti = (calcola) => setStato((s) => {
      if (!s.q) return s;
      const m = new Map(s.q[mappa]);
      const prima = m.get(articoloId) ?? { fio: 0, nap: 0 };
      const dopo = { ...prima, [polo]: Math.max(0, calcola(prima[polo])) };
      if (!dopo.fio && !dopo.nap) m.delete(articoloId); else m.set(articoloId, dopo);
      return { ...s, q: { ...s.q, [mappa]: m } };
    });
    metti((x) => (somma ? x + valore : valore));
    inCorso.current.set(chiave, (inCorso.current.get(chiave) ?? 0) + 1);
    try {
      const giusto = await api.quantita(ordineId, tipo, articoloId, polo, valore, somma);
      const resta = inCorso.current.get(chiave) - 1;
      if (resta > 0) inCorso.current.set(chiave, resta);
      else { inCorso.current.delete(chiave); metti(() => Number(giusto) || 0); }
    } catch (e) {
      inCorso.current.delete(chiave);
      onErrore?.(e.message);
      leggi(true);
    }
  }, [ordineId, leggi, onErrore]);

  return { ...stato, pronto: stato.caricato === ordineId && !!stato.ordine, errore, rileggi: leggi, cambia };
}
