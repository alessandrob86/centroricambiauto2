import React from "react";
import { Icon } from "../../components/Icon.jsx";
import * as api from "./api.js";
import { euro } from "./calcolo.js";

const { useState, useCallback, useEffect, useRef } = React;

/* Il collegamento con il foglio Google dei prezzi. Dopo ogni salvataggio di un filtro o di
   un kit la pagina chiede al server di allineare foglio e Ordini: cosa è cambiato lo capisce
   il server. Qui si mostra solo com'è andata, e si risponde quando un prezzo è diverso
   nei due posti e nessuno può sapere da solo quale vale. */

const VUOTO = { fase: "fermo", ora: null, errore: null, attesa: 0, esito: null, problemi: [], fuori: [] };

export function useFoglio({ attivo, ricaricaBase }) {
  const [s, setS] = useState(VUOTO);
  const inCorso = useRef(false);
  const ancora = useRef(null);     // un salvataggio arrivato mentre si lavorava: si rifà il giro alla fine
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);

  const allinea = useCallback(async (scelte = []) => {
    if (inCorso.current) { ancora.current = [...(ancora.current ?? []), ...scelte]; return; }
    inCorso.current = true;
    try {
      let daFare = scelte;
      while (daFare) {
        ancora.current = null;
        if (vivo.current) setS((x) => ({ ...x, fase: "lavora", errore: null }));
        try {
          const esito = await api.allineaFoglio(daFare);
          const { problemi, fuori } = await api.statoFoglio();
          if (esito.dalFoglio.length) await ricaricaBase();
          if (vivo.current) setS({ fase: "fatto", ora: new Date(), errore: null, attesa: 0, esito, problemi, fuori });
        } catch (e) {
          const attesa = await api.attesaFoglio().catch(() => 0);
          if (vivo.current) setS((x) => ({ ...x, fase: "errore", errore: e.message, attesa }));
        }
        daFare = ancora.current;
      }
    } finally {
      inCorso.current = false;
    }
  }, [ricaricaBase]);

  /* All'apertura della sezione: recupera quello che era rimasto indietro e i prezzi cambiati nel foglio. */
  const partito = useRef(false);
  useEffect(() => {
    if (!attivo || partito.current) return;
    partito.current = true;
    allinea();
  }, [attivo, allinea]);

  return { ...s, allinea };
}

const NOME = { listino: "listino", netto: "netto" };
const quanti = (n, uno, tanti) => `${n} ${n === 1 ? uno : tanti}`;

function Problema({ p, foglio, fermo }) {
  const rispondi = (tieni) => foglio.allinea([{ tipo: p.tipo, id: p.id, campo: p.campo, tieni, foglio: p.foglio, ordini: p.ordini }]);
  const codice = <b className="ord-codice">{p.codice}</b>;
  if (p.motivo === "diversi") {
    return (
      <li>
        <span>{codice} Il {NOME[p.campo]} è diverso. Quale vale?</span>
        <span className="ord-fog-scelte">
          <button type="button" className="ord-btn leggero" disabled={fermo} onClick={() => rispondi("foglio")}><small>Foglio</small> {euro(p.foglio)}</button>
          <button type="button" className="ord-btn leggero" disabled={fermo} onClick={() => rispondi("ordini")}><small>Ordini</small> {euro(p.ordini)}</button>
        </span>
      </li>
    );
  }
  if (p.motivo === "manca") {
    return (
      <li>
        <span>{codice} Nel foglio la sua riga non c'è più.</span>
        <span className="ord-fog-scelte">
          <button type="button" className="ord-btn leggero" disabled={fermo} onClick={() => rispondi("ordini")}>Rimettila</button>
          <button type="button" className="ord-btn leggero" disabled={fermo} onClick={() => rispondi("foglio")}>Va bene così</button>
        </span>
      </li>
    );
  }
  const spiega = {
    illeggibile: `Alla riga ${p.riga} del foglio, al posto del ${NOME[p.campo]}, c'è scritto «${p.foglio}». Correggilo nel foglio.`,
    formula: `Alla riga ${p.riga} del foglio il ${NOME[p.campo]} è calcolato da una formula: non l'ho sostituito. Cambialo nel foglio.`,
    doppia: `Nel foglio compare più di una volta (righe ${(p.righe ?? []).join(" e ")}). Lasciane una sola.`,
    in_vendita: `Hai cambiato il codice da ${p.foglio} a ${p.ordini}, ma ${p.foglio} è già in vendita: foglio e sito restano con ${p.foglio}. Rimetti il codice di prima o parlane con l'amministratore.`,
    occupato: `Hai cambiato il codice da ${p.foglio} a ${p.ordini}, ma ${p.ordini} esiste già nel foglio o nel catalogo del sito.`,
    verifica: "Qualcuno stava modificando il foglio nello stesso momento. Premi «Controlla di nuovo».",
  }[p.motivo] ?? "C'è qualcosa da controllare nel foglio.";
  return <li><span>{codice} {spiega}</span></li>;
}

/* La striscia sotto il titolo di «Catalogo filtri» e «Kit». */
export function StatoFoglio({ foglio }) {
  const { fase, ora, errore, attesa, esito, problemi, fuori } = foglio;
  const lavora = fase === "lavora";
  if (fase === "fermo") return null;
  const diversi = problemi.filter((p) => p.motivo === "diversi");
  const tutti = (tieni) => foglio.allinea(diversi.map((p) => ({ tipo: p.tipo, id: p.id, campo: p.campo, tieni, foglio: p.foglio, ordini: p.ordini })));
  const cambiati = [
    esito?.nuovi.length && quanti(esito.nuovi.length, "riga aggiunta", "righe aggiunte"),
    esito?.scritti.length && quanti(esito.scritti.length, "cella aggiornata", "celle aggiornate"),
    esito?.tolti.length && quanti(esito.tolti.length, "riga barrata", "righe barrate"),
    esito?.dalFoglio.length && quanti(esito.dalFoglio.length, "prezzo ripreso dal foglio", "prezzi ripresi dal foglio"),
  ].filter(Boolean);
  const prezzi = esito?.scritti.some((x) => x.campo === "listino" || x.campo === "netto") || esito?.nuovi.length > 0;

  return (
    <div className={`ord-scheda ord-fog ${fase}`} aria-live="polite">
      <div className="ord-fog-riga">
        <Icon name={fase === "errore" ? "triangle-alert" : lavora ? "refresh-cw" : "check"} size={16} />
        <span className="testo">
          {lavora && "Aggiorno il foglio dei prezzi…"}
          {fase === "fatto" && <>Foglio dei prezzi aggiornato alle {ora.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}{cambiati.length > 0 && <>: {cambiati.join(", ")}</>}.</>}
          {fase === "errore" && <>
            {attesa > 0 ? `Le modifiche sono salvate qui, ma il foglio dei prezzi non è ancora aggiornato (${attesa} in attesa).` : "Non riesco a controllare il foglio dei prezzi."}
            <small>{errore}</small>
          </>}
        </span>
        {!lavora && (
          <button type="button" className={`ord-btn piccolo ${fase === "errore" ? "pieno" : "leggero"}`} onClick={() => foglio.allinea()}>
            {fase === "errore" ? "Riprova" : "Controlla di nuovo"}
          </button>
        )}
      </div>
      {fase === "fatto" && prezzi && <p className="ord-fog-nota">Sui siti i prezzi cambiano quando l'amministratore preme «Aggiorna dal foglio».</p>}
      {fase === "fatto" && esito?.ancoraInVendita.length > 0 && (
        <p className="ord-fog-nota forte">{esito.ancoraInVendita.join(", ")}: eliminato da qui, ma ancora in vendita. Per toglierlo, disattivalo sul sito.</p>
      )}

      {problemi.length > 0 && (
        <div className="ord-fog-domande">
          <strong>{quanti(problemi.length, "cosa da decidere", "cose da decidere")}</strong>
          <ul>{problemi.map((p) => <Problema key={`${p.tipo}${p.id}${p.campo}${p.motivo}`} p={p} foglio={foglio} fermo={lavora} />)}</ul>
          {diversi.length > 1 && (
            <div className="ord-fog-tutti">
              <button type="button" className="ord-btn leggero" disabled={lavora} onClick={() => tutti("foglio")}>Per tutti vale il foglio</button>
              <button type="button" className="ord-btn leggero" disabled={lavora} onClick={() => tutti("ordini")}>Per tutti valgono gli Ordini</button>
            </div>
          )}
        </div>
      )}
      {fuori.length > 0 && (
        <details className="ord-fog-fuori">
          <summary>{quanti(fuori.length, "articolo escluso dal foglio", "articoli esclusi dal foglio")}</summary>
          <ul>{fuori.map((x) => (
            <li key={x.tipo + x.id}><b className="ord-codice">{x.codice}</b>
              <button type="button" className="ord-btn leggero piccolo" disabled={lavora} onClick={() => foglio.allinea([{ tipo: x.tipo, id: x.id, campo: "riga", tieni: "ordini" }])}>Rimettilo</button></li>
          ))}</ul>
        </details>
      )}
    </div>
  );
}
