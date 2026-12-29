import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { useAuth } from "../../lib/auth.jsx";
import { agganciaOfficina, annullaInvito, creaInvito, getInviti, getOfficine, inviaInvito, staccaOfficina } from "../../lib/adminApi.js";
import { Detto, dataIt } from "./Detto.jsx";

const { useCallback, useEffect, useState } = React;

/* ============================================================
   ACCESSO — come un cliente entra nel negozio, e a quale scheda finisce.

   Tre situazioni, tre facce diverse dello stesso riquadro:
   · l'anagrafica senza account   -> si genera un codice d'invito;
   · la registrazione senza codice cliente -> si fonde con l'anagrafica vera;
   · la scheda già a posto        -> si dice solo com'è messa.

   Il codice sostituisce la partita IVA come chiave. La P.IVA stava sulle
   fatture di tutti: bastava conoscerla per farsi consegnare la scheda di un
   cliente vero, con dentro codice cliente, fascia di prezzo e agente.
   ============================================================ */
export function Accesso({ officina, ricarica, onUnito }) {
  /* Staccare un accesso è l'unico gesto di questo riquadro che resta
     dell'amministratore: gli altri li fa anche chi gestisce i clienti. */
  const { isAdmin } = useAuth();
  const [inviti, setInviti] = useState(null);
  const [busy, setBusy] = useState(false);
  const [copiato, setCopiato] = useState(null);
  const [cerca, setCerca] = useState("");
  const [trovate, setTrovate] = useState(null);
  const [detto, setDetto] = useState(null);

  const collegata = !!officina.user_id;
  const daAgganciare = collegata && !officina.codice_cliente;

  const caricaInviti = useCallback(async () => {
    try { setInviti(await getInviti(officina.id)); } catch { setInviti([]); }
  }, [officina.id]);
  useEffect(() => { if (!collegata) caricaInviti(); }, [collegata, caricaInviti]);

  /* La ricerca dell'anagrafica: mezzo secondo di silenzio e poi si chiede,
     perché l'elenco è di tremila righe e non si filtra nel browser. */
  useEffect(() => {
    if (!daAgganciare || cerca.trim().length < 3) { setTrovate(null); return undefined; }
    let vivo = true;
    const t = setTimeout(async () => {
      try {
        const r = await getOfficine({ q: cerca.trim(), vista: "anagrafica", limit: 8 });
        if (vivo) setTrovate(r.righe ?? []);
      } catch { if (vivo) setTrovate([]); }
    }, 500);
    return () => { vivo = false; clearTimeout(t); };
  }, [cerca, daAgganciare]);

  const male = (e, testo) => setDetto({ testo: String(e?.message || testo), tono: "male" });
  const fai = async (gesto, riuscito, fallito) => {
    setBusy(true); setDetto(null);
    try { await gesto(); if (riuscito) setDetto({ testo: riuscito }); }
    catch (e) { male(e, fallito); }
    finally { setBusy(false); }
  };

  const nuovoInvito = () => fai(async () => { await creaInvito({ officinaId: officina.id }); await caricaInviti(); }, null, "Non riesco a creare l'invito.");

  /* Copiare il solo codice non basta: chi lo riceve deve sapere dove
     metterlo. Negli appunti finisce l'invito intero, pronto da incollare in
     WhatsApp. L'indirizzo si prende da dove sta girando il sito, così il
     giorno che punterai il dominio vero il testo cambia da solo. */
  const copia = async (c) => {
    try {
      await navigator.clipboard.writeText(testoInvitoCliente(officina.ragione_sociale, c));
      setCopiato(c);
      setTimeout(() => setCopiato(null), 2200);
    } catch { setDetto({ testo: "Il browser non mi lascia copiare: selezionalo a mano.", tono: "male" }); }
  };

  const manda = (c) => {
    if (!officina.email) { setDetto({ testo: "Questo cliente non ha un'email: aggiungila in «Dati del cliente».", tono: "male" }); return; }
    fai(async () => { await inviaInvito(c); await caricaInviti(); }, `Invito mandato a ${officina.email}.`, "L'email non è partita.");
  };

  const ritira = (c) => fai(async () => { await annullaInvito(c); await caricaInviti(); }, null, "Non riesco ad annullare l'invito.");

  const aggancia = (anagrafica) => {
    if (!window.confirm(
      `Unire «${officina.ragione_sociale}» alla scheda di «${anagrafica.ragione_sociale}»?\n\n`
      + "L'accesso e i recapiti passano su quella scheda; codice cliente, categoria prezzi e chi lo segue restano i suoi. "
      + "La scheda doppia viene cancellata. Non si torna indietro.",
    )) return;
    fai(async () => { await agganciaOfficina(officina.id, anagrafica.id); onUnito?.(anagrafica.id); }, null, "Non riesco a unire le due schede.");
  };

  const stacca = () => {
    if (!window.confirm(
      `Togliere l'accesso a «${officina.ragione_sociale}»?\n\n`
      + "Il cliente resta in elenco, ma non entra più nel negozio. L'account resta: per farlo rientrare servirà un invito nuovo.",
    )) return;
    fai(async () => { await staccaOfficina(officina.id); await ricarica?.(); }, "Accesso tolto.", "Non riesco a togliere l'accesso.");
  };

  const aperti = (inviti ?? []).filter((i) => !i.usato_il && new Date(i.scade_il) > new Date());

  return (
    <div className="cl-accesso">
      <h4 className="cl-sotto">Accesso</h4>
      <Detto {...detto} />

      {!collegata && (
        <React.Fragment>
          <p className="cl-nota">
            Non ha ancora l'accesso. Crea un codice d'invito e daglielo: registrandosi avrà già
            {" "}il suo codice cliente e i suoi prezzi. Vale una volta sola, per 30 giorni.
          </p>
          {aperti.map((i) => (
            <div key={i.codice} className="cl-invito">
              <span><code>{i.codice}</code><span className="cl-nota">{i.inviato_il ? `mandato il ${dataIt(i.inviato_il)}` : "non ancora mandato"} · scade il {dataIt(i.scade_il)}</span></span>
              <span className="cl-tasti">
                <button type="button" className="adm-btn mini" onClick={() => manda(i.codice)} disabled={busy}>
                  <Icon name="mail" size={14} /> {i.inviato_il ? "Rimanda per email" : "Manda per email"}
                </button>
                <button type="button" className="adm-btn ghost mini" onClick={() => copia(i.codice)}>
                  <Icon name={copiato === i.codice ? "check" : "copy"} size={14} /> {copiato === i.codice ? "Copiato" : "Copia per WhatsApp"}
                </button>
                <button type="button" className="adm-btn ghost mini" onClick={() => ritira(i.codice)} disabled={busy}>Annulla invito</button>
              </span>
            </div>
          ))}
          <button type="button" className={`adm-btn ${aperti.length ? "ghost" : ""}`} onClick={nuovoInvito} disabled={busy}>
            <Icon name="plus" size={16} /> {aperti.length ? "Crea un altro codice" : "Crea un codice d'invito"}
          </button>
        </React.Fragment>
      )}

      {daAgganciare && (
        <React.Fragment>
          <p className="cl-nota">
            Si è registrato da solo, senza invito: è una scheda nuova, senza codice cliente. Se è già un cliente CRA, cercalo qui e unisci le schede.
          </p>
          <label className="adm-fld">
            <span>Cerca la scheda che avevi già</span>
            <input type="search" value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder="nome, città, codice o partita IVA" />
          </label>
          {trovate?.length === 0 && cerca.trim().length >= 3 && <p className="cl-nota">Non trovo nessuna scheda libera con questi dati.</p>}
          {(trovate ?? []).map((a) => (
            <div key={a.id} className="cl-invito">
              <span><b>{a.ragione_sociale}</b><span className="cl-nota">{[a.codice_cliente, a.piva, a.citta].filter(Boolean).join(" · ") || "—"}</span></span>
              <button type="button" className="adm-btn mini" disabled={busy} onClick={() => aggancia(a)}><Icon name="link" size={14} /> Unisci</button>
            </div>
          ))}
        </React.Fragment>
      )}

      {collegata && !daAgganciare && (
        <React.Fragment>
          <p className="cl-nota">Ha un account collegato al codice cliente <b>{officina.codice_cliente}</b>.</p>
          {/* Il pulsante compare solo a chi il database lascerà passare: un tasto
              che risponde sempre «riservato all'amministratore» è un tasto rotto. */}
          {isAdmin && <button type="button" className="adm-btn ghost mini" disabled={busy} onClick={stacca}><Icon name="unlink" size={14} /> Togli l'accesso</button>}
        </React.Fragment>
      )}
    </div>
  );
}

/* Il testo che finisce negli appunti. Sta fuori dal componente perché è
   contenuto, non comportamento: si legge tutto insieme e si corregge senza
   entrare nella logica. Deve stare in un messaggio WhatsApp, quindi corto. */
function testoInvitoCliente(ragioneSociale, codice) {
  const dove = `${window.location.origin}/#/login/${codice}`;   // apre la pagina con il codice già scritto
  return [
    `Buongiorno${ragioneSociale ? " " + ragioneSociale : ""},`,
    "",
    "abbiamo attivato il vostro accesso al CRA Store: catalogo, i vostri",
    "prezzi e le proposte d'ordine. Nessun pagamento online.",
    "",
    `Registratevi qui: ${dove}`,
    `Codice: ${codice}`,
    "",
    "Il codice vale una volta sola. Dopo la registrazione verifichiamo i",
    "dati e attiviamo l'accesso.",
    "",
    "Centro Ricambi Auto",
  ].join("\n");
}
