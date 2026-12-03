import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { getCategorieCliente } from "../../lib/adminApi.js";
import { getTipiDocumento } from "../../lib/internoApi.js";
import { leggiRichieste } from "./api.js";
import { permessi } from "./conti.js";
import { Assegna } from "./Assegna.jsx";
import { Elenco } from "./Elenco.jsx";
import { Nuovo } from "./Nuovo.jsx";
import { Richieste } from "./Richieste.jsx";
import { Scheda } from "./Scheda.jsx";
import "./stile.css";

const { useCallback, useEffect, useRef, useState } = React;

/* I clienti, in un posto solo. A sinistra l'elenco, a destra la scheda di quello
   aperto; sul telefono e sul tablet una cosa per volta. L'indirizzo dice quale
   cliente è aperto (#/interno/clienti/<id>): il tasto Indietro torna all'elenco,
   e una notifica o un riquadro portano dritti alla scheda. Nello stesso posto
   dell'id stanno anche «nuovo», «assegna» e «richieste». */
export default function Clienti({ aperto = null, onNavigate, base = "interno/clienti", dipendente, ruolo, isAdmin, vaiA }) {
  const puo = permessi({ isAdmin, ruolo });
  const [giro, setGiro] = useState(0);               // +1 = l'elenco si rilegge
  const [categorie, setCategorie] = useState([]);
  const [tipiDoc, setTipiDoc] = useState([]);
  const [richieste, setRichieste] = useState({ righe: null, guasto: false });

  useEffect(() => {
    if (puo.gestisce) getCategorieCliente().then(setCategorie).catch(() => setCategorie([]));
    getTipiDocumento().then(setTipiDoc).catch(() => setTipiDoc([]));
  }, [puo.gestisce]);

  /* Chi risponde per ultimo vince, anche se la rete rimescola le risposte. */
  const turno = useRef(0);
  const rileggiRichieste = useCallback(async () => {
    const mio = ++turno.current;
    try { const righe = await leggiRichieste(); if (mio === turno.current) setRichieste({ righe, guasto: false }); }
    catch { if (mio === turno.current) setRichieste((r) => ({ ...r, guasto: true })); }
  }, []);
  useEffect(() => { rileggiRichieste(); }, [rileggiRichieste, aperto]);

  /* «Torna all'elenco» e il tasto Indietro devono fare la stessa cosa. Se alla
     scheda ci si è arrivati dall'elenco si torna indietro davvero; altrimenti
     (un avviso, un riquadro) si apre l'elenco. */
  const dallElenco = useRef(false);
  useEffect(() => { if (!aperto) dallElenco.current = false; }, [aperto]);
  const apri = (id) => { dallElenco.current = !aperto; onNavigate(`${base}/${id}`); };
  const indietro = () => { if (dallElenco.current) window.history.back(); else onNavigate(base); };
  const cambiato = useCallback(() => setGiro((n) => n + 1), []);
  const richiesteCambiate = useCallback(async () => { await rileggiRichieste(); cambiato(); }, [rileggiRichieste, cambiato]);

  const nuovo = aperto === "nuovo" && puo.gestisce;
  const assegna = aperto === "assegna" && puo.gestisce;
  const domande = aperto === "richieste";
  const scheda = !!aperto && !["nuovo", "assegna", "richieste"].includes(aperto);
  return (
    <div className={`cl ${nuovo || assegna || domande || scheda ? "con-scheda" : ""}`}>
      <Elenco aperto={aperto} apri={apri} puo={puo} categorie={categorie} giro={giro} onCambia={cambiato}
        richieste={richieste.righe} onRichiesta={richiesteCambiate} />
      {nuovo ? (
        <Nuovo categorie={categorie} indietro={indietro} creato={(id) => { cambiato(); apri(id); }} />
      ) : assegna ? (
        <Assegna indietro={indietro} apri={apri} mioId={dipendente?.id} onCambia={richiesteCambiate} />
      ) : domande ? (
        <Richieste richieste={richieste.righe} guasto={richieste.guasto} puo={puo} indietro={indietro} apri={apri} rileggi={richiesteCambiate} />
      ) : scheda ? (
        <Scheda key={aperto} id={aperto} indietro={indietro} apri={apri} dipendente={dipendente} ruolo={ruolo} isAdmin={isAdmin}
          categorie={categorie} tipiDoc={tipiDoc} vaiA={vaiA} richieste={richieste.righe} rileggiRichieste={rileggiRichieste} onCambia={cambiato} />
      ) : (
        <div className="cl-scheda cl-niente">
          <Icon name="building-2" size={40} />
          <p>Scegli un cliente dall'elenco: qui trovi promozioni, chi lo segue e tutti i suoi dati.</p>
        </div>
      )}
    </div>
  );
}
