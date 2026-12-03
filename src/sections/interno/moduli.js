import React from "react";
import { getModuli } from "../../lib/internoApi.js";
import { useAuth } from "../../lib/auth.jsx";

const { useEffect, useState } = React;

const PICCOLO = "(max-width: 760px)";

/** Vero sul telefono: lì la barra sta in basso. */
export function useSchermoPiccolo() {
  const [piccolo, setPiccolo] = useState(() => typeof window !== "undefined" && window.matchMedia(PICCOLO).matches);
  useEffect(() => {
    const mq = window.matchMedia(PICCOLO);
    const cambia = (e) => setPiccolo(e.matches);
    setPiccolo(mq.matches);
    mq.addEventListener("change", cambia);
    return () => mq.removeEventListener("change", cambia);
  }, []);
  return piccolo;
}

/* I moduli della persona, letti una volta: area interna e back-office hanno
   la stessa barra, e passando dall'una all'altro non deve lampeggiare.
   La memoria è legata all'ACCOUNT: al banco il computer è di tutti, e chi
   entra dopo non deve vedere le voci di chi c'era prima. */
let memoria = { utente: null, schede: null };

export function ricordaSchede(utente, schede) {
  memoria = { utente: utente ?? null, schede };
}

/** Le schede della persona per la barra del back-office. Se non arrivano, la
 *  barra mostra comunque le voci del back-office: si lavora lo stesso. */
export function useSchede() {
  const { user } = useAuth();
  const utente = user?.id ?? null;
  const [stato, setStato] = useState(() => ({ utente, schede: memoria.utente === utente ? memoria.schede : null }));

  useEffect(() => {
    let vivo = true;
    if (!utente) return undefined;
    if (memoria.utente === utente && memoria.schede) {
      setStato({ utente, schede: memoria.schede });
      return undefined;
    }
    getModuli()
      .then((m) => { ricordaSchede(utente, m.schede); if (vivo) setStato({ utente, schede: m.schede }); })
      .catch((e) => console.warn("barra: schede non caricate", e));
    return () => { vivo = false; };
  }, [utente]);

  return stato.utente === utente ? stato.schede ?? [] : [];
}
