import React from "react";
import { Icon } from "../../components/Icon.jsx";
import * as api from "./api.js";
import { giorno, giornoOra, ora, passwordNuova } from "./conti.js";
import { useDati, useAzione, Attesa, Guasto, Finestra, CampoPassword } from "./comuni.jsx";

const { useState } = React;
const RUOLI = { admin: "Amministratore", manager: "Manager", finanza: "Finanza", rappresentante: "Rappresentante" };
/* A chi si può dare la pagina a parte: ai rappresentanti che non entrano nel sito. */
const aParte = (p) => p.solo || (p.ruolo === "rappresentante" && !p.ha_accesso);
const INDIRIZZO = `${window.location.origin}/rappresentanti.html`;
const vede = (p) => (p.ruolo === "rappresentante" ? `Vede solo i suoi clienti (${p.clienti})` : "Vede tutta l'azienda");

export default function Accessi() {
  const { dati, errore, ricarica } = useDati(async () => {
    const [p, i] = await Promise.all([api.persone(), api.impronte().catch(() => null)]);
    return { ...p, quante: i?.quante ?? {} };
  }, []);
  const [chi, setChi] = useState(null);         // a chi sto dando la password
  const [togli, setTogli] = useState(null);
  const [pagina, setPagina] = useState(null);   // a chi sto dando la pagina a parte
  const [impronte, setImpronte] = useState(null);   // a chi sto togliendo l'ingresso senza password
  const az = useAzione();
  if (errore) return <Guasto testo={errore} riprova={ricarica} />;
  if (!dati) return <Attesa testo="Carico le persone…" />;
  const fatto = () => { setChi(null); setTogli(null); setPagina(null); setImpronte(null); ricarica(); };
  const stato = (p) => {
    if (p.bloccata_fino) return ["no", `Accesso bloccato fino alle ${ora(p.bloccata_fino)}`];
    if (p.da_ridare) return ["", "Ha cambiato ruolo: serve una password nuova"];
    if (p.solo && !p.registrato) return ["", "Pagina attiva, deve ancora registrarsi"];
    if (p.ha_password && p.ultimo_ingresso) return ["si", `Ultimo ingresso: ${giornoOra(p.ultimo_ingresso)}`];
    if (p.solo) return p.ha_password ? ["si", "Registrazione fatta, deve ancora entrare"] : ["no", "Registrazione fatta, aspetta la password"];
    if (!p.ha_accesso) return ["", "Non può ancora entrare"];
    return p.ha_password ? ["si", "Password data, mai usata"] : ["", "Senza password"];
  };

  return (
    <div className="and-pagina">
      <section className="and-scheda">
        <header className="and-testa"><h2>Chi può entrare</h2></header>
        <p>Solo chi ha una password vede il pulsante «Andamento» nel menu. La password vale per una persona sola.</p>
        <ul className="and-persone">
          {dati.persone.map((p) => (
            <li key={p.id}>
              <span className="nome">{p.nome ?? "Senza nome"}<small>{[RUOLI[p.ruolo], p.filiale, vede(p)].filter(Boolean).join(" · ")}</small></span>
              <span className={`and-stato ${stato(p)[0]}`}>{stato(p)[1]}
                {dati.quante[p.id] > 0 && <button type="button" className="and-btn leggero piccolo" onClick={() => setImpronte(p)}><Icon name="fingerprint" size={15} /> Impronta: {dati.quante[p.id]} {dati.quante[p.id] === 1 ? "dispositivo" : "dispositivi"}</button>}</span>
              <span className="azioni">
                {p.bloccata_fino && <button type="button" className="and-btn" disabled={az.occupato} onClick={() => az.fai(() => api.sblocca(p.id)).then((r) => r.ok && ricarica())}>Sblocca</button>}
                <button type="button" className={`and-btn${p.ha_password ? " leggero" : ""}`} onClick={() => setChi(p)}><Icon name="key-round" size={15} /> {p.ha_password ? "Cambia password" : "Dai la password"}</button>
                {aParte(p) && <button type="button" className={`and-btn${p.solo ? " leggero" : ""}`} onClick={() => setPagina(p)}><Icon name="external-link" size={15} /> {p.solo ? "La sua pagina" : "Attiva la pagina"}</button>}
                {(p.ha_password || p.da_ridare) && !p.solo && p.id !== dati.io && <button type="button" className="and-btn leggero rosso" onClick={() => setTogli(p)}>Togli</button>}
              </span>
            </li>
          ))}
        </ul>
        {az.errore && !togli && !impronte && <p className="and-errore" role="alert">{az.errore}</p>}
      </section>

      <section className="and-scheda">
        <header className="and-testa"><h2>Ultimi movimenti</h2></header>
        {!dati.registro.length && <p className="and-nota">Ancora nessuno.</p>}
        <ul className="and-registro">
          {dati.registro.map((r) => <li key={r.id}><time>{giornoOra(r.quando)}</time><span><b>{r.chi ?? "Persona rimossa"}</b> {r.cosa}{r.dettaglio ? `: ${r.dettaglio}` : ""}</span></li>)}
        </ul>
      </section>

      {chi && <DaiPassword persona={chi} io={chi.id === dati.io} senza={dati.quante[chi.id] > 0} onChiudi={() => setChi(null)} onFatto={fatto} />}
      {impronte && (
        <Finestra titolo={`L'impronta di ${impronte.nome}`} onChiudi={() => setImpronte(null)}
          piede={<><button type="button" className="and-btn leggero" onClick={() => setImpronte(null)}>No, torna indietro</button>
            <button type="button" className="and-btn pieno rosso" disabled={az.occupato} onClick={() => az.fai(() => api.impronteTogli(impronte.id)).then((r) => r.ok && fatto())}>Togli tutti i dispositivi</button></>}>
          <p>{impronte.id === dati.io ? "Entri" : "Entra"} con l'impronta o il volto da {dati.quante[impronte.id] === 1 ? "un dispositivo" : `${dati.quante[impronte.id]} dispositivi`}. Se un telefono è stato perso o cambiato, toglili: per rientrare servirà la password.</p>
          {az.errore && <p className="and-errore" role="alert">{az.errore}</p>}
        </Finestra>
      )}
      {pagina && <PaginaAParte persona={dati.persone.find((p) => p.id === pagina.id) ?? pagina} ricarica={ricarica} onPassword={() => { setChi(pagina); setPagina(null); }} onChiudi={() => setPagina(null)} onFatto={fatto} />}
      {togli && (
        <Finestra titolo={`Togliere l'accesso a ${togli.nome}?`} onChiudi={() => setTogli(null)}
          piede={<><button type="button" className="and-btn leggero" onClick={() => setTogli(null)}>No, torna indietro</button>
            <button type="button" className="and-btn pieno rosso" disabled={az.occupato} onClick={() => az.fai(() => api.password(togli.id, null)).then((r) => r.ok && fatto())}>Sì, togli</button></>}>
          <p>Se è dentro, esce subito. Non vedrà più il pulsante «Andamento», ma puoi ridare l'accesso quando vuoi.</p>
          {az.errore && <p className="and-errore" role="alert">{az.errore}</p>}
        </Finestra>
      )}
    </div>
  );
}

/* La pagina a parte: il rappresentante vede i suoi clienti senza entrare nel sito. */
function PaginaAParte({ persona: p, ricarica, onPassword, onChiudi, onFatto }) {
  const [chiede, setChiede] = useState(null);     // "togli" | "sito"
  const [copiato, setCopiato] = useState(false);
  const az = useAzione();
  const errore = az.errore && <p className="and-errore" role="alert">{az.errore}</p>;
  const no = <button type="button" className="and-btn leggero" onClick={() => { az.setErrore(null); setChiede(null); }}>No, torna indietro</button>;

  if (!p.solo) {
    return (
      <Finestra titolo={`Attivare la pagina per ${p.nome}?`} onChiudi={onChiudi}
        piede={<><button type="button" className="and-btn leggero" onClick={onChiudi}>Annulla</button>
          <button type="button" className="and-btn pieno" disabled={!p.email || az.occupato} onClick={() => az.fai(() => api.paginaDai(p.id)).then((r) => r.ok && ricarica())}>{az.occupato ? "Un momento…" : "Attiva la pagina"}</button></>}>
        <p>Vedrà solo l'andamento dei suoi clienti ({p.clienti}). Non entrerà nel sito.</p>
        {p.email ? <p>Dovrà registrarsi con questa email: <b className="and-lungo">{p.email}</b></p>
          : <p className="and-errore">Nella sua scheda manca l'email. Aggiungila in «Persone e permessi», poi torna qui.</p>}
        {errore}
      </Finestra>
    );
  }
  if (chiede === "togli") {
    return (
      <Finestra titolo={`Disattivare la pagina di ${p.nome}?`} onChiudi={onChiudi}
        piede={<>{no}<button type="button" className="and-btn pieno rosso" disabled={az.occupato} onClick={() => az.fai(() => api.paginaTogli(p.id)).then((r) => r.ok && onFatto())}>Sì, disattiva</button></>}>
        <p>Se è dentro, esce subito. Puoi riattivarla quando vuoi.</p>{errore}
      </Finestra>
    );
  }
  if (chiede === "sito") {
    return (
      <Finestra titolo={`Attivare anche il sito per ${p.nome}?`} onChiudi={onChiudi}
        piede={<>{no}<button type="button" className="and-btn pieno" disabled={az.occupato} onClick={() => az.fai(() => api.apriSito(p.id)).then((r) => r.ok && onFatto())}>Sì, attiva</button></>}>
        <p>Da adesso entrerà anche nel sito e nell'area interna come rappresentante, con la stessa email e la stessa password.</p>{errore}
      </Finestra>
    );
  }
  return (
    <Finestra titolo={`La pagina di ${p.nome}`} onChiudi={onFatto} piede={<button type="button" className="and-btn pieno" onClick={onFatto}>Fatto</button>}>
      {!p.registrato && <p>Manda questo indirizzo. La prima volta si registra con <b className="and-lungo">{p.email}</b></p>}
      <p className="and-parola and-indirizzo">{INDIRIZZO}</p>
      <button type="button" className="and-btn" onClick={() => navigator.clipboard?.writeText(INDIRIZZO).then(() => setCopiato(true), () => {})}><Icon name={copiato ? "check" : "copy"} size={15} /> {copiato ? "Copiato" : "Copia l'indirizzo"}</button>
      {!p.ha_password && <><p>Per vedere i numeri serve anche la password di Andamento.</p>
        <button type="button" className="and-btn" onClick={onPassword}><Icon name="key-round" size={15} /> Dai la password</button></>}
      <div className="and-altre">
        {p.registrato && <button type="button" className="and-btn leggero piccolo" onClick={() => setChiede("sito")}>Attiva anche il sito</button>}
        <button type="button" className="and-btn leggero rosso piccolo" onClick={() => setChiede("togli")}>Disattiva la pagina</button>
      </div>
    </Finestra>
  );
}

function DaiPassword({ persona, io, senza, onChiudi, onFatto }) {
  const [parola, setParola] = useState("");
  const [data, setData] = useState(false);
  const [copiata, setCopiata] = useState(false);
  const az = useAzione();
  const salva = async (e) => {
    e?.preventDefault();
    if (parola.length < 8) { az.setErrore("Servono almeno 8 caratteri."); return; }
    if ((await az.fai(() => api.password(persona.id, parola))).ok) setData(true);
  };
  if (data) {
    return (
      <Finestra titolo="Password salvata" onChiudi={onFatto} piede={<button type="button" className="and-btn pieno" onClick={onFatto}>Fatto</button>}>
        <p>{io ? "Questa è la tua nuova password." : `Questa è la password di ${persona.nome}. Dilla a voce: dopo nessuno può più vederla.`}</p>
        <p className="and-parola">{parola}</p>
        <button type="button" className="and-btn" onClick={() => navigator.clipboard?.writeText(parola).then(() => setCopiata(true), () => {})}><Icon name={copiata ? "check" : "copy"} size={15} /> {copiata ? "Copiata" : "Copia"}</button>
      </Finestra>
    );
  }
  return (
    <Finestra titolo={io ? "Cambia la tua password" : `La password di ${persona.nome}`} onChiudi={onChiudi}
      piede={<><button type="button" className="and-btn leggero" onClick={onChiudi}>Annulla</button><button type="button" className="and-btn pieno" disabled={!parola || az.occupato} onClick={salva}>{az.occupato ? "Salvo…" : "Salva"}</button></>}>
      <form onSubmit={salva}>
        <p>{io ? "Vale solo per quest'area." : `${RUOLI[persona.ruolo]}. ${vede(persona)}.`}{persona.impostata_il ? ` Quella di adesso è del ${giorno(persona.impostata_il)}.` : ""}</p>
        {senza && <p>Con la password nuova l'ingresso con l'impronta o il volto si spegne: si riattiva da dentro, su ogni dispositivo.</p>}
        <CampoPassword id="and-dai" etichetta="Password (almeno 8 caratteri)" valore={parola} onCambia={setParola} autoFocus inChiaro={!io} />
        <button type="button" className="and-btn leggero" onClick={() => setParola(passwordNuova())}><Icon name="refresh-cw" size={15} /> Crea in automatico</button>
        {az.errore && <p className="and-errore" role="alert">{az.errore}</p>}
      </form>
    </Finestra>
  );
}
