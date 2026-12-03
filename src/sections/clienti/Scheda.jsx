import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { useAuth } from "../../lib/auth.jsx";
import { agentiDelCliente } from "../../lib/adminApi.js";
import { leggiCliente } from "./api.js";
import { citta, mappa, permessi, telefonoLink } from "./conti.js";
import { Promozioni } from "./Promozioni.jsx";
import { ChiLoSegue } from "./ChiLoSegue.jsx";
import { Negozio } from "./Negozio.jsx";
import { Dati } from "./Dati.jsx";
import { Prezzi } from "./Prezzi.jsx";

const { useCallback, useEffect, useState } = React;

/* La scheda di un cliente: tutto quello che lo riguarda, in una pagina sola.
   In cima quello che si fa in piedi — chiamare, scrivere, farsi portare lì,
   proporre una promozione — e sotto il resto. */
export function Scheda({ id, indietro, apri, dipendente, ruolo, isAdmin, categorie, tipiDoc, vaiA, richieste, rileggiRichieste, onCambia }) {
  const { officina: mia, refreshOfficina } = useAuth();
  const [cliente, setCliente] = useState(undefined);   // undefined = carico · null = non si vede
  const [agenti, setAgenti] = useState(null);
  const [guasto, setGuasto] = useState(false);
  const [copiato, setCopiato] = useState(false);
  const { vedeTutti } = permessi({ isAdmin, ruolo });

  const carica = useCallback(async () => {
    try {
      const [c, a] = await Promise.all([leggiCliente(id), agentiDelCliente(id).catch(() => null)]);
      setCliente(c); setAgenti(a); setGuasto(false);
    } catch { setGuasto(true); }
  }, [id]);
  useEffect(() => { carica(); }, [carica]);

  const ricarica = useCallback(async () => {
    await Promise.all([carica(), rileggiRichieste?.()]);
    onCambia?.();
  }, [carica, rileggiRichieste, onCambia]);

  const testa = <button type="button" className="cl-indietro" onClick={indietro}><Icon name="chevron-left" size={20} /> Torna all'elenco</button>;

  if (guasto) {
    return (
      <div className="cl-scheda">{testa}
        <section className="cl-blocco">
          <p className="cl-nota">Non riesco a leggere questo cliente. Controlla la connessione.</p>
          <button type="button" className="adm-btn" onClick={carica}>Riprova</button>
        </section>
      </div>
    );
  }
  if (cliente === undefined) return <div className="cl-scheda">{testa}<p className="cl-nota">Carico il cliente…</p></div>;
  if (cliente === null) {
    return (
      <div className="cl-scheda">{testa}
        <section className="cl-blocco">
          <h2 className="cl-nome">{vedeTutti ? "Questo cliente non c'è" : "Questo cliente non è fra i tuoi"}</h2>
          <p className="cl-nota">{vedeTutti ? "Forse è stato unito a un'altra scheda: cercalo nell'elenco." : <React.Fragment>Questa scheda la vede solo chi segue il cliente. Cercalo nell'elenco e premi «Chiedi di seguirlo».</React.Fragment>}</p>
        </section>
      </div>
    );
  }

  const puo = permessi({ isAdmin, ruolo, segue: (agenti ?? []).some((a) => a.dipendente_id === dipendente?.id) });
  const cat = categorie.find((c) => c.id === cliente.categoria_cliente);
  const dove = mappa(cliente);
  const copia = async () => {
    try { await navigator.clipboard.writeText(cliente.codice_cliente); setCopiato(true); setTimeout(() => setCopiato(false), 1800); } catch { /* si legge comunque */ }
  };

  return (
    <div className="cl-scheda">
      {testa}
      <header className="cl-testa">
        <h2 className="cl-nome">{cliente.ragione_sociale}</h2>
        <p className="cl-meta">
          {cliente.codice_cliente && (
            <button type="button" className="cl-codice" onClick={copia} title="Copia il codice cliente">
              <b>{cliente.codice_cliente}</b> <Icon name={copiato ? "check" : "copy"} size={14} /><span className="cl-nascosto">{copiato ? "Codice copiato" : "Copia il codice"}</span>
            </button>
          )}
          {citta(cliente) && <span>{citta(cliente)}</span>}
          {puo.gestisce && <span className="adm-pill"><span className="adm-pill-punto" style={{ background: cat?.colore || "var(--border-strong)" }} />{cat?.nome ?? "prezzo base"}</span>}
          {cliente.stato === "in_attesa" && puo.gestisce && <span className="adm-pill attesa">da attivare</span>}
        </p>
        <div className="cl-azioni">
          {cliente.telefono && <a className="cl-azione" href={telefonoLink(cliente.telefono)}><Icon name="phone" size={20} /><span><b>Chiama</b><span>{cliente.telefono}</span></span></a>}
          {cliente.email && <a className="cl-azione" href={`mailto:${cliente.email}`}><Icon name="mail" size={20} /><span><b>Email</b><span>{cliente.email}</span></span></a>}
          {dove && <a className="cl-azione" href={dove} target="_blank" rel="noopener noreferrer"><Icon name="map-pin" size={20} /><span><b>Portami lì</b><span>{cliente.indirizzo}</span></span></a>}
        </div>
        {!cliente.telefono && puo.correggeRecapiti && <p className="cl-nota">Manca il telefono: se ce l'hai, aggiungilo in fondo, in «Dati del cliente».</p>}
      </header>

      <Promozioni cliente={cliente} puo={puo} dipendente={dipendente} vaiA={vaiA} onCambia={onCambia} />
      <ChiLoSegue cliente={cliente} agenti={agenti} puo={puo} dipendente={dipendente} richieste={richieste} ricarica={ricarica} />
      {puo.gestisce && <Negozio cliente={cliente} puo={puo} ricarica={ricarica} onUnito={(altra) => { onCambia?.(); apri(altra); }} />}
      <Dati cliente={cliente} puo={puo} isAdmin={isAdmin} categorie={categorie} tipiDoc={tipiDoc} mioId={mia?.id}
        onSalvato={async () => {
          await ricarica();
          /* Se ho modificato la MIA anagrafica il resto del sito la deve sapere
             subito (menu, negozio), senza ricaricare la pagina. */
          if (cliente.id === mia?.id) await refreshOfficina();
        }} />
      {puo.vedePrezzi && <Prezzi cliente={cliente} categoriaNome={cat?.nome ?? null} />}
    </div>
  );
}
