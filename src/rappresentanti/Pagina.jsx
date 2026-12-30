import React from "react";
import { Icon } from "../components/Icon.jsx";
import { Container } from "../components/shared.jsx";
import { Logo } from "../components/ds/Logo.jsx";
import { supabase } from "../lib/supabase.js";
import { useAuth } from "../lib/auth.jsx";
import { LINK, RICORDA } from "../lib/ritorno.js";
import { puoUscire } from "../lib/guardia.js";
import Rappresentanti from "../sections/rappresentanti/index.jsx";
import * as api from "../sections/andamento/api.js";
import { Attesa } from "../sections/andamento/comuni.jsx";

const { useState, useEffect, useCallback } = React;

/* ============================================================
   LA PAGINA A PARTE PER I RAPPRESENTANTI: andamento, promozioni e giro visite, solo dei loro clienti.

   L'account nato qui non è personale del sito e non è un cliente: nel database
   apre quest'area e nient'altro (team/sql/andamento_pagina_rappresentanti.sql).
   ============================================================ */

const RITORNO = `${window.location.origin}/`;   // la home rimanda qui: vedi lib/ritorno.js
/* I collegamenti salvati quando qui c'era solo l'andamento («#/cliente/…») portano ancora al posto giusto. */
const rotta = () => { const h = window.location.hash.replace(/^#\/?/, ""); return !h || /[=&]/.test(h) ? "" : /^(andamento|promozioni|giro)(\/|$)/.test(h) ? h : `andamento/${h}`; };

function inItaliano(e) {
  const m = String(e?.message ?? e ?? "").toLowerCase();
  if (m.includes("invalid login")) return "Email o password sbagliate.";
  if (m.includes("not confirmed")) return "Devi prima confermare l'email: apri il messaggio che ti abbiamo mandato e premi sul collegamento.";
  if (m.includes("already")) return GIA;
  if (m.includes("different from the old")) return "Scegli una password diversa da quella di prima.";
  if (m.includes("seconds") || m.includes("rate limit")) return "Hai provato troppe volte. Aspetta qualche minuto e riprova.";
  if (m.includes("password")) return "Questa password è troppo facile. Provane una più lunga.";
  if (m.includes("invalid") && m.includes("email")) return "Controlla l'email: sembra scritta male.";
  if (m.includes("fetch") || m.includes("network")) return "Non riesco a collegarmi. Controlla internet e riprova.";
  return "Qualcosa non ha funzionato. Riprova fra poco.";
}
const GIA = "Questa email è già registrata. Premi «Entra» e usa la tua password.";

export default function Pagina() {
  const { user, loading, signOut } = useAuth();
  const [tab, setTab] = useState(rotta);
  const [nuova, setNuova] = useState(LINK.tipo === "recovery");
  useEffect(() => {
    const cambia = () => { setTab(rotta()); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", cambia);
    return () => window.removeEventListener("hashchange", cambia);
  }, []);
  const vai = useCallback((dove) => { if (puoUscire()) window.location.hash = `/${dove.replace(/^rappresentanti\/?/, "")}`; }, []);
  const esci = async () => { if (!puoUscire()) return; await api.esci().catch(() => {}); await signOut(); setNuova(false); window.location.hash = "/"; };

  /* dentro, la testata è quella scura di «Rappresentanti», con il marchio e «Esci» */
  if (!loading && user && !nuova) {
    return (
      <main className="rap-dentro">
        <Rappresentanti key={user.id} onNavigate={vai} tab={tab} nonAncora={(riprova) => <><Testata esci={esci} /><NonAncora email={user.email} riprova={riprova} /></>}
          prima={<Logo variant="testata" fondo="scuro" height={34} />} dopo={<button type="button" className="rv-esci" onClick={esci}><Icon name="log-out" size={16} /> Esci</button>} />
      </main>
    );
  }
  return (
    <>
      <Testata esci={user ? esci : null} />
      <main>
        {loading ? <Cornice><Attesa testo="Un momento…" /></Cornice>
          : !user ? <Cornice><Accesso /></Cornice>
            : <Cornice><PasswordNuova onFatto={() => setNuova(false)} /></Cornice>}
      </main>
    </>
  );
}

const Testata = ({ esci }) => (
  <header className="rap-testata">
    <Container className="rap-riga">
      <Logo variant="testata" fondo="chiaro" height={34} />
      {esci && <button type="button" className="and-btn leggero piccolo" onClick={esci}><Icon name="log-out" size={15} /> Esci</button>}
    </Container>
  </header>
);
const Cornice = ({ children }) => <section className="and-radice and-porta"><Container>{children}</Container></section>;
const Errore = ({ children }) => (children ? <p className="and-errore" role="alert"><Icon name="alert-circle" size={15} /> <span>{children}</span></p> : null);

function Campo({ id, etichetta, tipo = "text", valore, onCambia, ...resto }) {
  const [vedi, setVedi] = useState(false);
  const segreta = tipo === "password";
  return (
    <div className="and-etichetta">
      <label htmlFor={id}>{etichetta}</label>
      <span className="and-password">
        <input id={id} name={id} className="and-campo" type={segreta && vedi ? "text" : tipo} value={valore} onChange={(e) => onCambia(e.target.value)}
          autoCapitalize="none" autoCorrect="off" spellCheck={false} required {...resto} />
        {segreta && <button type="button" className="and-btn leggero" aria-pressed={vedi} onClick={() => setVedi(!vedi)}>{vedi ? "Nascondi" : "Mostra"}</button>}
      </span>
    </div>
  );
}

/* ---------- entra · prima volta · password dimenticata ---------- */
function Accesso() {
  const { signIn } = useAuth();
  const [modo, setModo] = useState("entra");
  const [email, setEmail] = useState("");
  const [parola, setParola] = useState("");
  const [detto, setDetto] = useState(LINK.errore ? "Il collegamento nell'email è scaduto o è già stato usato. Prova a entrare: se non funziona, fattene mandare un altro." : null);
  const [daConfermare, setDaConfermare] = useState(false);
  const [spedita, setSpedita] = useState(null);       // "conferma" | "password"
  const [occupato, setOccupato] = useState(false);
  const cambia = (m) => { setModo(m); setDetto(null); setDaConfermare(false); };
  const posta = email.trim();

  const conferma = async () => {
    const { error } = await supabase.auth.resend({ type: "signup", email: posta, options: { emailRedirectTo: RITORNO } });
    if (error) throw error;
    setSpedita("conferma");
  };
  const fai = async (cosa) => {
    if (occupato) return;
    setOccupato(true); setDetto(null);
    try { await cosa(); } catch (e) { setDetto(inItaliano(e)); } finally { setOccupato(false); }
  };
  const manda = (e) => {
    e.preventDefault();
    fai(async () => {
      if (modo === "entra") {
        const { error } = await signIn(posta, parola);
        if (error) { setDaConfermare(/not confirmed/i.test(error)); throw new Error(error); }
      } else if (modo === "nuovo") {
        if (parola.length < 8) { setDetto("Servono almeno 8 caratteri."); return; }
        const { data, error } = await supabase.auth.signUp({ email: posta, password: parola, options: { emailRedirectTo: RITORNO, data: { origine: "andamento" } } });
        /* Il database accetta solo le email a cui l'ufficio ha attivato la pagina, e il rifiuto arriva come guasto 500. */
        if (error?.status >= 500) { setDetto("Registrazione non riuscita. Controlla di usare l'email che hai dato all'ufficio. Se è quella giusta, chiedi all'ufficio di attivarti la pagina."); return; }
        if (error) throw error;
        if (data.user && !data.user.identities?.length) { setModo("entra"); setDetto(GIA); return; }   // esisteva già: il servizio non lo dice con un errore
        if (!data.session) setSpedita("conferma");
      } else {
        try { localStorage.setItem(RICORDA, String(Date.now())); } catch { /* memoria spenta */ }
        const { error } = await supabase.auth.resetPasswordForEmail(posta, { redirectTo: RITORNO });
        if (error) throw error;
        setSpedita("password");
      }
    });
  };

  if (spedita) {
    return (
      <div className="and-scheda and-ingresso">
        <span className="and-lucchetto"><Icon name="mail" size={26} color="var(--cra-gold)" /></span>
        <h1>Controlla la tua email</h1>
        {spedita === "conferma"
          ? <p>Abbiamo scritto a <b className="rap-email">{posta}</b>. Apri il messaggio e premi sul collegamento: ti riporta qui, già dentro.</p>
          : <p>Se <b className="rap-email">{posta}</b> è registrata, riceverai un messaggio con il collegamento per scegliere una password nuova.</p>}
        <p className="and-nota">Non arriva? Guarda nella posta indesiderata o aspetta qualche minuto.</p>
        <Errore>{detto}</Errore>
        {spedita === "conferma" && <button type="button" className="and-btn" disabled={occupato} onClick={() => fai(conferma)}>Mandami di nuovo l'email</button>}
        <button type="button" className="and-btn leggero" onClick={() => { setSpedita(null); setParola(""); cambia("entra"); }}>Torna all'accesso</button>
      </div>
    );
  }
  return (
    <form className="and-scheda and-ingresso" onSubmit={manda}>
      <span className="and-lucchetto"><Icon name="users" size={26} color="var(--cra-gold)" /></span>
      <h1>I tuoi clienti</h1>
      {modo !== "persa" && (
        <div className="and-quali rap-modi" role="group" aria-label="Hai già un accesso?">
          <button type="button" className={modo === "entra" ? "on" : ""} aria-pressed={modo === "entra"} onClick={() => cambia("entra")}>Entra</button>
          <button type="button" className={modo === "nuovo" ? "on" : ""} aria-pressed={modo === "nuovo"} onClick={() => cambia("nuovo")}>È la prima volta</button>
        </div>
      )}
      {modo === "nuovo" && <p>Registrati con l'email che hai dato all'ufficio: solo con quella vedi i tuoi clienti.</p>}
      {modo === "persa" && <p>Scrivi la tua email: ti mandiamo un collegamento per scegliere una password nuova.</p>}
      <Campo id="rap-email" etichetta="Email" tipo="email" valore={email} onCambia={setEmail} autoComplete="email" inputMode="email" />
      {modo !== "persa" && <Campo id="rap-password" etichetta={modo === "nuovo" ? "Scegli una password (almeno 8 caratteri)" : "Password"} tipo="password" valore={parola} onCambia={setParola} autoComplete={modo === "nuovo" ? "new-password" : "current-password"} maxLength={72} />}
      <Errore>{detto}</Errore>
      {daConfermare && <button type="button" className="and-btn" disabled={occupato} onClick={() => fai(conferma)}>Mandami di nuovo l'email</button>}
      <button type="submit" className="and-btn pieno" disabled={occupato || !posta || (modo !== "persa" && !parola)}>{occupato ? "Un momento…" : { entra: "Entra", nuovo: "Registrati", persa: "Mandami l'email" }[modo]}</button>
      {modo === "entra" && <button type="button" className="rap-testo" onClick={() => cambia("persa")}>Password dimenticata?</button>}
      {modo === "persa" && <button type="button" className="rap-testo" onClick={() => cambia("entra")}>Torna indietro</button>}
    </form>
  );
}

function PasswordNuova({ onFatto }) {
  const [parola, setParola] = useState("");
  const [detto, setDetto] = useState(null);
  const [occupato, setOccupato] = useState(false);
  const salva = async (e) => {
    e.preventDefault();
    if (parola.length < 8) { setDetto("Servono almeno 8 caratteri."); return; }
    setOccupato(true); setDetto(null);
    const { error } = await supabase.auth.updateUser({ password: parola }).catch((x) => ({ error: x }));
    setOccupato(false);
    if (error) { setDetto(inItaliano(error)); return; }
    try { localStorage.removeItem(RICORDA); } catch { /* memoria spenta */ }
    onFatto();
  };
  return (
    <form className="and-scheda and-ingresso" onSubmit={salva}>
      <span className="and-lucchetto"><Icon name="key-round" size={26} color="var(--cra-gold)" /></span>
      <h1>Scegli una password nuova</h1>
      <p>Da adesso entrerai con questa.</p>
      <Campo id="rap-nuova" etichetta="Password nuova (almeno 8 caratteri)" tipo="password" valore={parola} onCambia={setParola} autoComplete="new-password" maxLength={72} autoFocus />
      <Errore>{detto}</Errore>
      <button type="submit" className="and-btn pieno" disabled={!parola || occupato}>{occupato ? "Salvo…" : "Salva ed entra"}</button>
    </form>
  );
}

/* Registrato, ma l'ufficio non gli ha ancora dato la pagina o la password: si dice la stessa cosa a tutti. */
function NonAncora({ email, riprova }) {
  return (
    <Cornice>
      <div className="and-scheda and-ingresso">
        <span className="and-lucchetto"><Icon name="clock" size={26} color="var(--cra-gold)" /></span>
        <h1>Manca solo un passo</h1>
        <p>Registrazione fatta con <b className="rap-email">{email}</b>. Chiedi all'ufficio la password di Andamento, poi premi «Riprova».</p>
        <p className="and-nota">Non è l'email che hai dato all'ufficio? Esci e registrati con quella.</p>
        <button type="button" className="and-btn pieno" onClick={riprova}>Riprova</button>
      </div>
    </Cornice>
  );
}
