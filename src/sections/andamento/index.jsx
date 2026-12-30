import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { Container } from "../../components/shared.jsx";
import { useAuth } from "../../lib/auth.jsx";
import * as api from "./api.js";
import { ora } from "./conti.js";
import { Porta, CampoPassword, Attesa, Guasto } from "./comuni.jsx";
import Quadro from "./Quadro.jsx";
import Clienti from "./Clienti.jsx";
import Cliente from "./Cliente.jsx";
import Carica from "./Carica.jsx";
import Accessi from "./Accessi.jsx";
import { TUTTO } from "./Periodo.jsx";
import { useSenzaPassword, Proposta, SenzaPassword } from "./Impronta.jsx";
import { dispositivo } from "./impronta.js";
import "./stile.css";

const { useState, useEffect, useCallback, useRef } = React;

/* ============================================================
   ANDAMENTO — il fatturato e i clienti, dietro una seconda password.

   Il blocco vero sta nel database: ogni risposta ricontrolla chi chiede e se
   la password è stata scritta in questo accesso. Questa pagina fa il resto:
   chiede la password, e quando l'area si chiude smonta tutto, così sullo
   schermo e in memoria non resta nessun numero.
   ============================================================ */

const FERMO_MS = 15 * 60_000;     // come nel database
const RINFRESCO_MS = 4 * 60_000;

/* `nonAncora`: cosa mostrare a chi non ha l'accesso (la pagina a parte dei rappresentanti ha il suo avviso). */
export default function Andamento({ onNavigate, tab, nonAncora }) {
  const { user, loading } = useAuth();
  const [stato, setStato] = useState(undefined);   // undefined = sto chiedendo; null = non è per te
  const [errore, setErrore] = useState(null);
  const [motivo, setMotivo] = useState(null);

  const chiedi = useCallback(async () => {
    setErrore(null);
    try { setStato(await api.stato()); } catch (e) { setErrore(e.message); }
  }, []);
  useEffect(() => {
    if (loading) return;
    if (user?.id) chiedi(); else setStato(null);
  }, [user?.id, loading, chiedi]);

  const chiudi = useCallback((perche) => {
    setMotivo(perche);
    setStato((s) => (s ? { ...s, aperta: false } : s));
    /* Solo chi preme «Chiudi» chiude anche nel database. Una scheda dimenticata aperta si svuota e
       basta: se la persona sta lavorando in un'altra scheda, lì l'area deve restare aperta. */
    if (perche === "uscito") api.esci().catch(() => {});
  }, []);
  const aperto = useCallback((s) => { setMotivo(null); setStato(s); }, []);

  if (errore) return <Cornice><Guasto testo={errore} riprova={chiedi} /></Cornice>;
  if (stato === undefined) return <Cornice><Attesa testo="Un momento…" /></Cornice>;
  if (!stato) {
    return nonAncora ? nonAncora(chiedi) : (
      <Cornice>
        <div className="and-scheda and-vuoto">
          <strong>Questa pagina non è disponibile.</strong>
          <button type="button" className="and-btn" onClick={() => onNavigate("home")}>Torna alla home</button>
        </div>
      </Cornice>
    );
  }
  if (stato.prima_volta) return <Cornice><PrimaVolta user={user} onFatto={aperto} /></Cornice>;
  if (!stato.aperta) return <Cornice><Ingresso utente={user.id} stato={stato} motivo={motivo} onAperta={aperto} /></Cornice>;
  return <Porta.Provider value={chiudi}><Dentro utente={user.id} stato={stato} chiudi={chiudi} onNavigate={onNavigate} tab={tab} /></Porta.Provider>;
}

function Cornice({ children }) {
  return <section className="and-radice and-porta"><Container>{children}</Container></section>;
}

/* ---------- la porta ---------- */
/* `dentro`: aperta in mezzo a un'altra pagina (il giro suggerito), senza la sua cornice. */
export function Ingresso({ utente, stato, motivo = null, onAperta, dentro = false }) {
  const [parola, setParola] = useState("");
  const [detto, setDetto] = useState(null);
  const [fino, setFino] = useState(stato.bloccata_fino);
  const [occupato, setOccupato] = useState(false);
  const senza = useSenzaPassword(utente, !!stato.bloccata_fino), come = dispositivo().come;
  const riconosci = async () => {
    setOccupato("senza"); setDetto(null);
    try { const s = await senza.prova(); if (s) { onAperta(s); return; } } catch (x) { setDetto(x.message); }
    setOccupato(false);
  };
  const manda = async (e) => {
    e.preventDefault();
    if (!parola || occupato) return;
    setOccupato(true); setDetto(null);
    try {
      const s = await api.entra(parola);
      if (s?.aperta) { onAperta(s); return; }
      setParola("");
      if (!s) setDetto("La tua password non è più valida. Chiedine una nuova all'amministratore.");
      else if (s.bloccata_fino) setFino(s.bloccata_fino);
      else setDetto(`Password sbagliata. ${s.restano === 1 ? "Hai ancora un tentativo." : `Hai ancora ${s.restano} tentativi.`}`);
    } catch (x) { setDetto(x.message); } finally { setOccupato(false); }
  };
  return (
    <form className={dentro ? "and-ingresso dentro" : "and-scheda and-ingresso"} onSubmit={manda}>
      {!dentro && <><span className="and-lucchetto"><Icon name="lock" size={26} color="var(--cra-gold)" /></span><h1>Andamento</h1></>}
      {fino ? (
        <p role="alert">Troppi tentativi sbagliati. Riprova dopo le {ora(fino)}, oppure chiedi all'amministratore di sbloccarti.</p>
      ) : (
        <>
          {senza.pronta ? (
            <>
              {motivo && motivo !== "uscito" && <p>L'area si è chiusa da sola.</p>}
              <button type="button" className="and-btn pieno grande and-tocca" disabled={!!occupato} onClick={riconosci}><Icon name="fingerprint" size={24} /> {occupato === "senza" ? "Un momento…" : `Entra con ${come}`}</button>
              <p className="and-oppure">oppure scrivi la password</p>
            </>
          ) : (
            <p>{senza.spentaQui ? `Scrivi la password. Poi, da dentro, puoi riattivare ${come}.` : motivo && motivo !== "uscito" ? "L'area si è chiusa da sola. Scrivi di nuovo la password." : "Scrivi la password di Andamento. È diversa da quella con cui entri."}</p>
          )}
          <CampoPassword id="and-parola" etichetta="Password" valore={parola} onCambia={setParola} autoFocus={!senza.pronta} />
          {detto && <p className="and-errore" role="alert"><Icon name="alert-circle" size={15} /> {detto}</p>}
          <button type="submit" className={`and-btn${senza.pronta ? "" : " pieno"}`} disabled={!parola || !!occupato}>{occupato === true ? "Controllo…" : "Entra"}</button>
        </>
      )}
    </form>
  );
}

/* Il primo amministratore si sceglie la password: succede una volta sola. */
function PrimaVolta({ onFatto }) {
  const { dipendente } = useAuth();
  const [parola, setParola] = useState("");
  const [ancora, setAncora] = useState("");
  const [detto, setDetto] = useState(null);
  const [occupato, setOccupato] = useState(false);
  const manda = async (e) => {
    e.preventDefault();
    if (parola.length < 8) { setDetto("Servono almeno 8 caratteri."); return; }
    if (parola !== ancora) { setDetto("Le due password non sono uguali."); return; }
    setOccupato(true); setDetto(null);
    try {
      await api.password(dipendente.id, parola);
      const s = await api.entra(parola);
      if (s?.aperta) onFatto(s); else setDetto("Password salvata. Ricarica la pagina ed entra.");
    } catch (x) { setDetto(x.message); } finally { setOccupato(false); }
  };
  return (
    <form className="and-scheda and-ingresso" onSubmit={manda}>
      <span className="and-lucchetto"><Icon name="key-round" size={26} color="var(--cra-gold)" /></span>
      <h1>Scegli la tua password</h1>
      <p>Serve solo per quest'area. Usane una diversa da quella del sito e segnatela in un posto sicuro: nessuno può recuperarla.</p>
      <CampoPassword id="and-nuova" etichetta="Password (almeno 8 caratteri)" valore={parola} onCambia={setParola} autoFocus />
      <CampoPassword id="and-ancora" etichetta="Scrivila di nuovo" valore={ancora} onCambia={setAncora} />
      {detto && <p className="and-errore" role="alert"><Icon name="alert-circle" size={15} /> {detto}</p>}
      <button type="submit" className="and-btn pieno" disabled={!parola || !ancora || occupato}>{occupato ? "Salvo…" : "Salva ed entra"}</button>
    </form>
  );
}

/* ---------- dentro ---------- */
/* `contro`: con che cosa si confronta un periodo, i mesi subito prima o gli stessi dell'anno prima. */
const NIENTE = { ...TUTTO, anno: null, contro: "prima", zona: "", agente: "" };

function Dentro({ utente, stato, chiudi, onNavigate, tab }) {
  const admin = stato.ruolo === "admin";
  const { dipendente } = useAuth();
  const [filtri, setFiltri] = useState(NIENTE);
  /* Chi vede tutto ma segue anche dei clienti suoi: { id, nome }. null = non ne segue; undefined = sto chiedendo. */
  const [mio, setMio] = useState(stato.vede_tutto && dipendente?.id ? undefined : null);
  useEffect(() => {
    if (mio !== undefined) return undefined;
    let vivo = true;
    api.seguoClienti().catch(() => false).then((si) => {
      if (!vivo) return;
      setMio(si ? { id: dipendente.id, nome: [dipendente.nome, dipendente.cognome].filter(Boolean).join(" ") } : null);
      if (si && !admin) setFiltri((f) => ({ ...f, agente: dipendente.id }));   // un manager parte dai suoi, l'amministratore da tutti
    });
    return () => { vivo = false; };
  }, [mio, dipendente, admin]);
  const [vista, setVista] = useState({ scelto: "tutti", ordine: "tanto" });   // quali clienti si guardano nell'elenco
  const [versione, setVersione] = useState(0);      // cresce quando si caricano dati nuovi
  useSorveglia(chiudi);
  /* I mesi fra cui si può scegliere. Se non si riesce a saperli, si guarda l'anno intero come sempre. */
  const [caricati, setCaricati] = useState([]);
  useEffect(() => {
    let vivo = true;
    api.mesi().then((m) => { if (vivo) setCaricati(m ?? []); }).catch(() => {});
    return () => { vivo = false; };
  }, [versione]);

  const [pagina, codice] = String(tab ?? "").split("/");
  const pagine = [
    { id: "", nome: stato.vede_tutto && !(mio && filtri.agente === mio.id) ? "Azienda" : "I miei numeri" },
    { id: "clienti", nome: "Clienti" },
    ...(admin ? [{ id: "carica", nome: "Carica i dati" }, { id: "accessi", nome: "Chi può entrare" }] : []),
  ];
  const qui = pagine.some((p) => p.id === pagina) ? pagina : "";
  const vai = (id) => onNavigate(id ? `andamento/${id}` : "andamento");
  const comuni = { filtri, setFiltri, caricati, vista, setVista, versione, vedeTutto: stato.vede_tutto, mio, admin, vai };

  return (
    <section className="and-radice">
      <Container className="and-largo">
        <header className="and-testata">
          <div className="and-testata-riga">
            <h1><Icon name="lock" size={17} color="var(--cra-gold)" /> Andamento</h1>
            <button type="button" className="and-chiudi" onClick={() => { chiudi("uscito"); }}><Icon name="log-out" size={15} /> <span>Chiudi<b> l'area</b></span></button>
          </div>
          <nav className="and-pagine" aria-label="Pagine di Andamento">
            {pagine.map((p) => <button key={p.id} type="button" className={qui === p.id ? "on" : ""} aria-current={qui === p.id ? "page" : undefined} onClick={() => vai(p.id)}>{p.nome}</button>)}
          </nav>
        </header>
        <Proposta utente={utente} />
        {mio === undefined && qui !== "accessi" && qui !== "carica" && <Attesa />}
        {mio !== undefined && qui === "" && <Quadro {...comuni} />}
        {mio !== undefined && qui === "clienti" && (codice ? <Cliente codice={codice} {...comuni} /> : <Clienti {...comuni} />)}
        {qui === "carica" && <Carica {...comuni} onCaricato={() => { setVersione((v) => v + 1); setFiltri(NIENTE); }} />}
        {qui === "accessi" && <Accessi />}
        <SenzaPassword utente={utente} />
      </Container>
    </section>
  );
}

/** Chi si allontana dal computer lascia l'area chiusa; chi sta leggendo resta dentro. */
function useSorveglia(chiudi) {
  const ultimo = useRef(Date.now());
  useEffect(() => {
    ultimo.current = Date.now();
    let rinfresco = Date.now();
    const vivo = () => { ultimo.current = Date.now(); };
    const eventi = ["pointerdown", "pointermove", "keydown", "scroll", "touchstart"];
    eventi.forEach((e) => window.addEventListener(e, vivo, { passive: true }));
    const controlla = () => {
      const adesso = Date.now();
      if (adesso - ultimo.current >= FERMO_MS) { chiudi("fermo"); return; }
      if (adesso - rinfresco >= RINFRESCO_MS && ultimo.current > rinfresco) {
        rinfresco = adesso;
        api.resta().catch((e) => { if (e instanceof api.AreaChiusa) chiudi("tempo"); });
      }
    };
    const t = setInterval(controlla, 15_000);
    // un portatile che si riapre dopo un'ora: si chiude subito, prima che si veda qualcosa
    document.addEventListener("visibilitychange", controlla);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", controlla); eventi.forEach((e) => window.removeEventListener(e, vivo)); };
  }, [chiudi]);
}
