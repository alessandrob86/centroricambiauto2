import React from "react";
import { Container, Eyebrow, Reveal } from "../components/shared.jsx";
import { Button } from "../components/ds/Button.jsx";
import { Input } from "../components/ds/Input.jsx";
import { Icon } from "../components/Icon.jsx";
import { useAuth, rottaDiAvvio, controllaInvito } from "../lib/auth.jsx";

const { useState, useEffect } = React;

/* I ruoli come si chiamano in azienda: «rappresentante» detto per esteso
   suona come un riconoscimento, «dipendente» secco no. */
const RUOLO_ESTESO = {
  admin: "amministratore",
  manager: "manager",
  finanza: "amministrazione",
  rappresentante: "rappresentante",
  centralino: "centralino",
  dipendente: "parte della squadra",
};

/** Traduce i messaggi più comuni di Supabase Auth in italiano. */
function traduciErrore(msg) {
  const m = (msg || "").toLowerCase();
  if (m.includes("invalid login")) return "Email o password non corretti.";
  if (m.includes("already registered") || m.includes("already been registered")) return "Questa email è già registrata. Prova ad accedere.";
  if (m.includes("email not confirmed")) return "Devi prima confermare la tua email.";
  if (m.includes("password")) return "Password non valida (minimo 8 caratteri).";
  if (m.includes("rate limit") || m.includes("seconds")) return "Troppi tentativi. Riprova tra qualche minuto.";
  /* Quando il server di posta rifiuta, la registrazione viene annullata per
     intero e chi sta davanti allo schermo non ha nessuna colpa: dirgli di
     riprovare lo manderebbe in un giro a vuoto. Meglio mandarlo da noi. */
  if (m.includes("sending") || m.includes("smtp") || m.includes("mail"))
    return "Non siamo riusciti a mandare l'email di conferma. Non dipende da te: "
      + "riprova fra poco o scrivici, sistemiamo noi.";
  /* Rete di sicurezza: un errore senza testo — o con un testo che non dice
     niente, come «{}» — riempiva il riquadro rosso di parentesi graffe.
     Meglio una frase vera che una cosa che sembra un guasto del sito. */
  const pulito = (msg || "").trim();
  if (!pulito || pulito === "{}" || pulito === "[object Object]" || pulito.length < 4)
    return "Qualcosa non ha funzionato. Riprova fra poco: se continua, scrivici.";
  return pulito;
}

/* L'invito su WhatsApp porta il codice nel collegamento: #/login/ABCD-1234. */
const codiceDalLink = () => {
  const m = /^#\/login\/([0-9a-f]{4})-?([0-9a-f]{4})$/i.exec(window.location.hash);
  return m ? `${m[1]}-${m[2]}`.toUpperCase() : "";
};

const card = {
  maxWidth: "520px",
  margin: "0 auto",
  background: "var(--surface-card)",
  border: "var(--border-w-2) solid var(--border-strong)",
  boxShadow: "var(--shadow-lg)",
  padding: "var(--space-7) clamp(20px, 7vw, var(--space-6))",   // sui telefoni stretti il posto serve ai campi
};

/* Le spiegazioni sotto i campi: frasi intere, quindi minuscole e ben leggibili. */
const nota = { textTransform: "none", letterSpacing: "normal", fontSize: "var(--fs-sm)", fontWeight: "var(--fw-regular, 400)", lineHeight: 1.45 };

const tabBase = {
  flex: 1,
  minWidth: 0,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "8px",
  padding: "12px 6px",
  cursor: "pointer",
  fontFamily: "var(--font-brand)",
  fontWeight: "var(--fw-bold)",
  fontSize: "var(--fs-xs)",
  textTransform: "uppercase",
  letterSpacing: "var(--ls-caps)",
  border: "var(--border-w-2) solid var(--border-strong)",
  background: "transparent",
  color: "var(--text-muted)",
  transition: "background var(--dur-base) var(--ease-standard), color var(--dur-base) var(--ease-standard)",
};

const StatusBox = ({ icon, iconColor, title, children }) => (
  <div style={{ textAlign: "center", display: "flex", flexDirection: "column", gap: "var(--space-3)", alignItems: "center" }}>
    <Icon name={icon} size={42} color={iconColor} />
    <h2 className="cra-h3" style={{ margin: 0 }}>{title}</h2>
    {children}
  </div>
);

export function Accedi({ onNavigate }) {
  const { session, officina, dipendente, loading, isActive, isAdmin, signIn, signUp, rimandaConferma, signOut } = useAuth();
  const [mode, setMode] = useState(() => (codiceDalLink() ? "register" : "login"));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [confirmSent, setConfirmSent] = useState(false);
  /* Registrato ma con l'email da confermare: gliela si rimanda da qui. */
  const [daConfermare, setDaConfermare] = useState(false);
  const [rimandata, setRimandata] = useState(false);

  // campi
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [ragioneSociale, setRagioneSociale] = useState("");
  const [piva, setPiva] = useState("");
  const [invito, setInvito] = useState(codiceDalLink);
  /* null = non ancora controllato · "controllo" · { valido, per, muto } */
  const [esitoInvito, setEsitoInvito] = useState(null);
  const [telefono, setTelefono] = useState("");
  const [citta, setCitta] = useState("");

  /* Chi è già dentro NON viene più rimbalzato via da qui.
     Prima sì, e quel rimbalzo rendeva irraggiungibili quattro schermate già
     scritte: «account in attesa di attivazione», «non ancora abilitato al
     CRA Store», «account sospeso», «bentornato». Il risultato era che un
     cliente registrato e non ancora abilitato veniva sbattuto in home senza
     una riga di spiegazione, e non aveva nessun posto dove leggere perché
     non riusciva a fare niente. Adesso questa pagina è anche il posto dove
     uno vede a che punto è.
     Il salto dopo il login resta: lo fa `onLogin`, che porta ognuno dove
     deve andare appena inserita la password. */

  const onLogin = async (e) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    const { error, avvio: dove } = await signIn(email.trim(), password);
    setBusy(false);
    if (error) { setDaConfermare(/not confirmed/i.test(error)); setRimandata(false); setErr(traduciErrore(error)); return; }
    /* Ognuno dove gli serve: il cliente in home, dove trova lo Store; chi è
       interno dove ha scelto lui o il suo ruolo — di solito il Desk o
       il Card Center, che è la prima cosa che apre la mattina. Restare qui
       non è mai giusto: un dipendente non ha una riga officine e si vedeva
       ricomparire il modulo di accesso come se il login fosse fallito. */
    onNavigate(rottaDiAvvio(dove));
  };

  const rimanda = async () => {
    setBusy(true); setErr(null);
    const { error } = await rimandaConferma(email.trim());
    setBusy(false);
    if (error) setErr(traduciErrore(error)); else { setRimandata(true); setDaConfermare(false); }
  };

  /* Il codice si scrive a gruppi di quattro: il trattino lo mettiamo noi,
     e le lettere si alzano da sole. Chi lo detta al telefono non deve
     ricordarsi la forma. */
  const scriviInvito = (v) => {
    /* Nel codice non ci sono né O né I né L: chi le scrive intende 0 e 1. */
    const pulito = v.toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1").replace(/[^0-9A-F]/g, "").slice(0, 8);
    setInvito(pulito.length > 4 ? `${pulito.slice(0, 4)}-${pulito.slice(4)}` : pulito);
  };

  /* Si controlla mentre si scrive, ma non a ogni tasto: mezzo secondo di
     silenzio e poi si chiede. Il ritorno dice anche PER CHI è il codice, ed
     è la conferma che serve a chi lo sta usando: se legge il nome della sua
     officina sa di aver digitato giusto. */
  useEffect(() => {
    if (invito.length < 9) { setEsitoInvito(null); return undefined; }
    setEsitoInvito("controllo");
    const t = setTimeout(() => {
      controllaInvito(invito).then(setEsitoInvito).catch(() => setEsitoInvito(null));
    }, 500);
    return () => clearTimeout(t);
  }, [invito]);

  /* Un codice può essere di due specie, e cambiano il modulo. Se è di un
     CLIENTE, la ragione sociale si scrive da sola: è quella del gestionale,
     ed è quella che conta. Se è di un COLLEGA, la ragione sociale non c'entra
     nulla — si chiede solo la password, perché nome, ruolo e filiale sono
     già nella sua scheda. */
  const codiceBuono = esitoInvito?.valido === true;
  const perCollega = codiceBuono && esitoInvito.tipo === "dipendente";
  const emailFissa = codiceBuono ? esitoInvito.vincolato_a || null : null;

  useEffect(() => {
    if (esitoInvito?.valido && esitoInvito.tipo === "officina"
        && esitoInvito.per && !ragioneSociale.trim()) {
      setRagioneSociale(esitoInvito.per);
    }
  }, [esitoInvito, ragioneSociale]);

  /* Il codice del personale (e quello di un cliente, se si vuole) è legato a
     un indirizzo preciso: scriverne un altro lo farebbe rifiutare dal
     database, quindi qui l'email si compila da sola e non si tocca. */
  useEffect(() => { if (emailFissa) setEmail(emailFissa); }, [emailFissa]);

  /* Il modulo è lungo e il pulsante sta in fondo: la risposta esce in alto, e
     da telefono non si vedrebbe. Se è fuori dallo schermo ci si torna sopra. */
  const riquadro = React.useRef(null);
  useEffect(() => {
    const quale = riquadro.current && (confirmSent && !err && !rimandata ? riquadro.current : riquadro.current.querySelector("[role=alert], [role=status]"));
    if (!quale) return;
    const testata = (document.querySelector("header")?.offsetHeight ?? 0) + 16;
    const { top, bottom } = quale.getBoundingClientRect();
    if (top < testata || bottom > window.innerHeight) window.scrollTo({ top: Math.max(0, window.scrollY + top - testata), behavior: "auto" });
  }, [err, confirmSent, rimandata]);

  const onRegister = async (e) => {
    e.preventDefault();
    if (!codiceBuono) return;
    setErr(null);
    if (password.length < 8) {
      setErr("La password deve avere almeno 8 caratteri.");
      return;
    }
    setBusy(true);
    const { error, stato, needsConfirm } = await signUp({
      email: email.trim(),
      password,
      ragione_sociale: ragioneSociale.trim(),
      piva: piva.trim(),
      telefono: telefono.trim(),
      citta: citta.trim(),
      invito: invito.trim(),
    });
    /* Rifiutata dal database: o il codice è stato usato o annullato mentre si
       riempiva il modulo, o l'email di conferma non è partita. Si richiede. */
    const adesso = error && stato >= 500 ? await controllaInvito(invito).catch(() => null) : null;
    setBusy(false);
    if (error) {
      if (adesso && !adesso.valido && !adesso.muto) {
        setEsitoInvito(adesso);
        setErr("Il codice non è più valido. Chiedicene uno nuovo.");
      } else setErr(traduciErrore(adesso?.valido ? "sending" : error));
      return;
    }
    if (needsConfirm) setConfirmSent(true);
  };

  /* ---- stati schermata ---- */
  let body;

  if (loading) {
    body = <p className="cra-body" style={{ textAlign: "center" }}>Caricamento…</p>;
  } else if (confirmSent && !session) {
    body = (
      <StatusBox icon="mail" iconColor="var(--cra-gold)" title="Conferma la tua email">
        <p className="cra-body">
          Ti abbiamo inviato un link di conferma a <strong>{email}</strong>.
          {perCollega
            ? " Aprila e premi sul collegamento: poi entri con la tua password."
            : " Confermala, poi attendi l'attivazione dell'account da parte nostra."}
        </p>
        {err && <p role="alert" className="cra-body" style={{ color: "var(--cra-red)" }}>{err}</p>}
        {rimandata
          ? <p role="status" className="cra-meta" style={{ ...nota, color: "#2E7D4F" }}>Fatto, l'abbiamo mandata di nuovo. Guarda anche nella posta indesiderata.</p>
          : <Button variant="ghost" size="sm" style={{ minHeight: "44px" }} disabled={busy} onClick={rimanda}>{busy ? "Un momento…" : "Non arriva? Mandala di nuovo"}</Button>}
        <Button variant="secondary" onClick={() => { setConfirmSent(false); setRimandata(false); setErr(null); setMode("login"); }}>
          Torna al login
        </Button>
      </StatusBox>
    );
  } else if (session && dipendente) {
    const nome = `${dipendente.nome ?? ""} ${dipendente.cognome ?? ""}`.trim() || "collega";
    body = (
      <StatusBox icon="users" iconColor="#2e7d4f" title={`Ciao ${nome}`}>
        <p className="cra-body">
          Il tuo accesso all'area interna è <strong>attivo</strong>
          {RUOLO_ESTESO[dipendente.ruolo] ? ` come ${RUOLO_ESTESO[dipendente.ruolo]}` : ""}
          {dipendente.zone?.nome ? `, filiale di ${dipendente.zone.nome}` : ""}.
        </p>
        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", justifyContent: "center" }}>
          <Button variant="accent" style={{ lineHeight: 1.15, minHeight: "48px" }} iconRight={<Icon name="arrow-right" size={16} />} onClick={() => onNavigate("interno")}>
            Entra nell'area interna
          </Button>
          <Button variant="secondary" onClick={() => onNavigate("home")}>
            Vai al sito
          </Button>
        </div>
        <Button variant="ghost" size="sm" style={{ minHeight: "44px" }} iconLeft={<Icon name="log-out" size={14} />} onClick={signOut}>
          Esci
        </Button>
      </StatusBox>
    );
  } else if (session && officina) {
    if (isActive) {
      body = (
        <StatusBox icon="check-circle-2" iconColor="#2e7d4f" title={`Bentornato, ${officina.ragione_sociale}`}>
          <p className="cra-body">
            Il tuo account è <strong>attivo</strong>: puoi consultare il catalogo e inviare proposte d'ordine.
          </p>
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", justifyContent: "center" }}>
            <Button variant="accent" iconRight={<Icon name="arrow-right" size={16} />} onClick={() => onNavigate("store")}>
              Vai al CRA Store
            </Button>
            {isAdmin && (
              <Button variant="dark" iconLeft={<Icon name="shield-check" size={16} color="var(--cra-gold)" />} onClick={() => onNavigate("admin")}>
                Back-office
              </Button>
            )}
          </div>
          <Button variant="ghost" size="sm" style={{ minHeight: "44px" }} iconLeft={<Icon name="log-out" size={14} />} onClick={signOut}>
            Esci
          </Button>
        </StatusBox>
      );
    } else if (officina.stato === "attiva" && !officina.cra_abilitata) {
      body = (
        <StatusBox icon="lock" iconColor="var(--cra-gold)" title="Account non ancora abilitato al CRA Store">
          <p className="cra-body">
            Il tuo account <strong>{officina.ragione_sociale}</strong> è attivo ma non è ancora
            abilitato agli ordini su CRA Store. Contattaci per richiedere l'abilitazione.
          </p>
          <Button variant="ghost" size="sm" style={{ minHeight: "44px" }} iconLeft={<Icon name="log-out" size={14} />} onClick={signOut}>
            Esci
          </Button>
        </StatusBox>
      );
    } else if (officina.stato === "sospesa") {
      body = (
        <StatusBox icon="alert-circle" iconColor="var(--cra-red)" title="Account sospeso">
          <p className="cra-body">
            L'accesso di <strong>{officina.ragione_sociale}</strong> è momentaneamente sospeso.
            Contattaci per maggiori informazioni.
          </p>
          <Button variant="ghost" size="sm" style={{ minHeight: "44px" }} iconLeft={<Icon name="log-out" size={14} />} onClick={signOut}>
            Esci
          </Button>
        </StatusBox>
      );
    } else {
      body = (
        <StatusBox icon="clock" iconColor="var(--cra-gold)" title="Account in attesa di attivazione">
          <p className="cra-body">
            Grazie <strong>{officina.ragione_sociale}</strong>. La tua richiesta è stata registrata.
            Verifichiamo i dati e ti abilitiamo noi: fino ad allora il catalogo con i tuoi prezzi
            e le proposte d'ordine restano chiusi. Ti avvisiamo via email appena è fatta.
          </p>
          <Button variant="ghost" size="sm" style={{ minHeight: "44px" }} iconLeft={<Icon name="log-out" size={14} />} onClick={signOut}>
            Esci
          </Button>
        </StatusBox>
      );
    }
  } else {
    body = (
      <React.Fragment>
        <div role="tablist" style={{ display: "flex", marginBottom: "var(--space-4)" }}>
          <button
            role="tab"
            aria-selected={mode === "login"}
            style={{
              ...tabBase,
              background: mode === "login" ? "var(--cra-charcoal)" : "transparent",
              color: mode === "login" ? "var(--cra-white)" : "var(--text-muted)",
              borderRight: "none",
            }}
            onClick={() => { setMode("login"); setErr(null); setDaConfermare(false); }}
          >
            <Icon name="log-in" size={15} /> Accedi
          </button>
          <button
            role="tab"
            aria-selected={mode === "register"}
            style={{
              ...tabBase,
              background: mode === "register" ? "var(--cra-charcoal)" : "transparent",
              color: mode === "register" ? "var(--cra-white)" : "var(--text-muted)",
            }}
            onClick={() => { setMode("register"); setErr(null); setDaConfermare(false); setRimandata(false); }}
          >
            {/* «Registrati» e non «Registra officina»: da qui passa anche il
                personale, e a un collega che sta attivando il suo accesso la
                parola «officina» dice la cosa sbagliata. */}
            <Icon name="user-plus" size={15} /> Registrati
          </button>
        </div>

        {err && (
          <div
            role="alert"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              background: "var(--red-50)",
              color: "var(--cra-red)",
              border: "1px solid var(--red-100, #f3d5d4)",
              padding: "10px 14px",
              marginBottom: "var(--space-4)",
              fontFamily: "var(--font-body)",
              fontSize: "var(--fs-sm)",
              fontWeight: "var(--fw-semibold)",
            }}
          >
            <Icon name="alert-circle" size={16} /> {err}
          </div>
        )}
        {mode === "login" && daConfermare && (
          <Button variant="secondary" fullWidth disabled={busy} style={{ marginBottom: "var(--space-4)" }} iconLeft={<Icon name="mail" size={16} />} onClick={rimanda}>
            Mandami di nuovo l'email
          </Button>
        )}
        {mode === "login" && rimandata && (
          <p role="status" className="cra-meta" style={{ ...nota, margin: "0 0 var(--space-4)", color: "#2E7D4F" }}>
            Email mandata a {email.trim()}. Aprila, premi sul collegamento e poi accedi. Guarda anche nella posta indesiderata.
          </p>
        )}

        {mode === "login" ? (
          <form onSubmit={onLogin} style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <Input label="Email" type="email" autoComplete="email" required value={email}
              onChange={(e) => setEmail(e.target.value)} placeholder="officina@email.it" />
            <Input label="Password" type="password" autoComplete="current-password" required value={password}
              onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
            <Button type="submit" variant="primary" fullWidth disabled={busy}
              iconRight={<Icon name="log-in" size={16} />}>
              {busy ? "Accesso…" : "Accedi"}
            </Button>
          </form>
        ) : (
          <form onSubmit={onRegister} style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            {/* Prima il codice, da solo: senza non ci si registra, e lo dice
                anche il database. Il resto del modulo compare quando è buono. */}
            <div>
              <Input label="Codice" required value={invito} inputMode="text"
                autoComplete="off" autoCapitalize="characters" spellCheck={false}
                onChange={(e) => scriviInvito(e.target.value)} placeholder="ABCD-1234" />
              <p className="cra-meta" style={{ ...nota, margin: "6px 0 0", display: "flex", alignItems: "center", gap: "6px" }}>
                {esitoInvito === "controllo" ? "Controllo il codice…"
                  : esitoInvito?.valido ? (
                    <React.Fragment>
                      <Icon name="check" size={14} color="#2E7D4F" />
                      <span style={{ color: "#2E7D4F" }}>
                        {perCollega
                          ? <React.Fragment>
                              Stai attivando l'accesso di <strong>{esitoInvito.per ?? "un collega"}</strong>
                              {esitoInvito.ruolo ? ` — ${esitoInvito.ruolo}` : ""}
                            </React.Fragment>
                          : <React.Fragment>
                              Attiverai l'accesso per <strong>{esitoInvito.per ?? "la tua officina"}</strong>
                            </React.Fragment>}
                      </span>
                    </React.Fragment>
                  ) : esitoInvito?.muto ? (
                    <span style={{ color: "var(--cra-red)" }}>Non riesco a controllare il codice. Guarda se internet funziona e riscrivilo.</span>
                  ) : invito.length >= 9 && esitoInvito ? (
                    <React.Fragment>
                      <Icon name="alert-circle" size={14} color="var(--cra-red)" />
                      <span style={{ color: "var(--cra-red)" }}>
                        Questo codice non è valido, è scaduto o è già stato usato.
                      </span>
                    </React.Fragment>
                  ) : "Scrivi il codice di 8 caratteri che ti abbiamo dato. Vale una volta sola."}
              </p>
            </div>
            {!codiceBuono && (
              <p className="cra-body" style={{ margin: 0, paddingTop: "var(--space-4)", borderTop: "1px solid var(--border-subtle, #e2e0da)", color: "var(--text-muted)" }}>
                <strong>Non hai un codice?</strong> Chiedilo al tuo rappresentante o alla filiale, oppure{" "}
                <button type="button" onClick={() => onNavigate("contatti")}
                  style={{ background: "none", border: 0, padding: "10px 0", margin: "-10px 0", font: "inherit", color: "var(--cra-red)", textDecoration: "underline", cursor: "pointer" }}>
                  scrivici
                </button>.
              </p>
            )}
            {codiceBuono && (<React.Fragment>
            {!perCollega && (
              <Input label="Ragione sociale *" required value={ragioneSociale}
                onChange={(e) => setRagioneSociale(e.target.value)} placeholder="Officina Rossi S.r.l." />
            )}
            <Input label="Email *" type="email" autoComplete="email" required value={email}
              disabled={!!emailFissa}
              title={emailFissa ? "Il codice è legato a questo indirizzo" : undefined}
              onChange={(e) => setEmail(e.target.value)} placeholder="officina@email.it" />
            <Input label="Password * (min 8 caratteri)" type="password" autoComplete="new-password" required minLength={8} value={password}
              onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
            {!perCollega && (
              <React.Fragment>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "var(--space-4)" }}>
                  <Input label="Partita IVA" value={piva}
                    onChange={(e) => setPiva(e.target.value)} placeholder="IT01234567890" />
                  <Input label="Telefono" type="tel" value={telefono}
                    onChange={(e) => setTelefono(e.target.value)} placeholder="081 …" />
                </div>
                <Input label="Città" value={citta}
                  onChange={(e) => setCitta(e.target.value)} placeholder="Napoli" />
              </React.Fragment>
            )}
            <Button type="submit" variant="primary" fullWidth disabled={busy}
              iconRight={<Icon name="user-plus" size={16} />}>
              {busy ? "Invio…" : perCollega ? "Crea il tuo accesso" : "Registra officina"}
            </Button>
            <p className="cra-meta" style={{ ...nota, margin: 0 }}>
              {perCollega
                ? <React.Fragment>
                    Dopo la registrazione ti arriva un'email di conferma: <strong>è quel clic</strong> che
                    collega la tua scheda — ruolo e filiale ci sono già.
                  </React.Fragment>
                : <React.Fragment>
                    La registrazione è soggetta ad approvazione: dopo la verifica dei dati
                    attiveremo l'invio delle <strong>proposte d'ordine</strong> sul CRA Store.
                  </React.Fragment>}
            </p>
            </React.Fragment>)}
          </form>
        )}
      </React.Fragment>
    );
  }

  return (
    <section style={{ background: "var(--surface-page)", padding: "var(--space-9) 0 var(--space-10)", minHeight: "60vh" }}>
      <Container>
        <Reveal>
          <div ref={riquadro} style={card}>
            <header style={{ marginBottom: "var(--space-5)" }}>
              <Eyebrow>Area Officine</Eyebrow>
              <h1 className="cra-h2" style={{ margin: 0 }}>Accedi o registrati</h1>
              <p className="cra-body" style={{ marginTop: "8px", color: "var(--text-muted)" }}>
                Un unico account per il CRA Store e i servizi riservati alle officine.
              </p>
            </header>
            {body}
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
