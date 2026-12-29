import React from "react";
import { motion, AnimatePresence, MotionConfig, useReducedMotion } from "framer-motion";
import { Container } from "../components/shared.jsx";
import { Button } from "../components/ds/Button.jsx";
import { Icon } from "../components/Icon.jsx";
import { useAuth } from "../lib/auth.jsx";
import { useCart } from "../lib/cart.jsx";
import {
  getCatalog, buildTree, matchProduct, formatEuro, prezzoVisibile, PLACEHOLDER_IMG,
  adesso, tagliaEffettiva, statoOfferta, MAX_HERO, MAX_GRANDE, prezzoFormato, rigaProposta,
} from "../lib/craCatalog.js";
import { tracciaCarrello, tracciaRicerca } from "../lib/traccia.js";
import { Proposta } from "./store/Proposta.jsx";
import { BarraProposta } from "./store/BarraProposta.jsx";

const { useEffect, useState, useMemo, useCallback, useRef } = React;

/* Curva "ease-out-expo": decelerazione decisa e meccanica, niente rimbalzi. */
const EASE = [0.16, 1, 0.3, 1];

/* ---------- un solo orologio per tutta la pagina ----------
   Con 40 offerte a video servono 1 timer e 40 letture, non 40 timer. E se la
   scheda del browser è in secondo piano non si lavora affatto. */
const iscrittiTick = new Set();
let handleTick = null;
function tick() {
  if (typeof document !== "undefined" && document.hidden) return;
  for (const f of iscrittiTick) f();
}
function iscriviTick(fn) {
  iscrittiTick.add(fn);
  if (!handleTick) handleTick = setInterval(tick, 1000);
  return () => {
    iscrittiTick.delete(fn);
    if (!iscrittiTick.size) { clearInterval(handleTick); handleTick = null; }
  };
}

/** Una cifra in un cassetto: quando cambia, la vecchia scorre via verso l'alto
 *  e la nuova entra dal basso. È il gesto di un tabellone meccanico — lo stesso
 *  linguaggio "elegante e meccanico" del resto dello store. */
function Cifra({ valore, ridotto }) {
  return (
    <span className="store-timer-cassetto">
      {/* Le due cifre convivono per un attimo, sovrapposte: sono entrambe in
          posizione assoluta, quindi nessun ricalcolo di layout. */}
      <AnimatePresence initial={false}>
        <motion.span
          key={valore}
          className="store-timer-cifra"
          initial={ridotto ? false : { y: "-100%", opacity: 0 }}
          animate={{ y: "0%", opacity: 1 }}
          exit={ridotto ? { opacity: 0 } : { y: "100%", opacity: 0 }}
          transition={{ duration: 0.32, ease: EASE }}>
          {valore}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/** Gruppo di due cifre con la sua etichetta (GIORNI / ORE / MIN / SEC). */
function Gruppo({ n, eti, ridotto }) {
  const [d, u] = String(n).padStart(2, "0");
  return (
    <span className="store-timer-gruppo">
      <span className="store-timer-cifre">
        <Cifra valore={d} ridotto={ridotto} />
        <Cifra valore={u} ridotto={ridotto} />
      </span>
      <span className="store-timer-eti">{eti}</span>
    </span>
  );
}

/** Conto alla rovescia. Tiene il proprio stato: quando batte si ridisegna solo
 *  lui, non tutto il catalogo. Le unità mostrate cambiano con la distanza,
 *  perché "00:00:00 per 6 giorni" è illeggibile. */
function Countdown({ fine, onScaduto, id }) {
  const ridotto = useReducedMotion();
  const [resta, setResta] = useState(() => fine - adesso());
  useEffect(() => {
    setResta(fine - adesso());
    return iscriviTick(() => setResta(fine - adesso()));
  }, [fine]);
  useEffect(() => {
    if (resta <= 0 && onScaduto) onScaduto(id);
  }, [resta <= 0, id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (resta <= 0) return <span className="store-timer">Offerta conclusa</span>;

  const sec = Math.floor(resta / 1000);
  const g = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;

  // Oltre le 24 ore i secondi non dicono nulla: meglio giorni, ore e minuti.
  const gruppi = sec >= 86400
    ? [{ n: g, eti: g === 1 ? "giorno" : "giorni" }, { n: h, eti: "ore" }, { n: m, eti: "min" }]
    : [{ n: h, eti: "ore" }, { n: m, eti: "min" }, { n: s, eti: "sec" }];

  return (
    <span className="store-timer" aria-hidden="true">
      {gruppi.map((gr, i) => (
        <React.Fragment key={gr.eti}>
          {i > 0 && <span className="store-timer-sep">:</span>}
          <Gruppo n={gr.n} eti={gr.eti} ridotto={ridotto} />
        </React.Fragment>
      ))}
    </span>
  );
}

/** Quanto resta della finestra, da 1 a 0. Serve alla barra che si svuota. */
function frazioneResidua(inizio, fine, ora) {
  if (!inizio) return null;
  const tot = fine - inizio;
  if (!(tot > 0)) return null;
  return Math.max(0, Math.min(1, (fine - ora) / tot));
}

/** Nastro dell'offerta: primo figlio dell'articolo, mai dentro il bottone
 *  (sarebbe un bottone dentro un bottone) né dentro il riquadro foto (che ha
 *  overflow:hidden e lo taglierebbe). */
export function NastroOfferta({ offerta, prodottoId, onScaduto, isoFine, isoInizio }) {
  if (!offerta) return null;
  const urgente = !offerta.conclusa && offerta.fine - adesso() <= 2 * 3600e3;
  const classe = offerta.conclusa ? "store-nastro store-nastro--conclusa"
    : urgente ? "store-nastro store-nastro--urgente" : "store-nastro";
  const frazione = offerta.conclusa
    ? 0
    : frazioneResidua(isoInizio ? Date.parse(isoInizio) : null, offerta.fine, adesso());
  return (
    <div className={classe}>
      <span className="store-nastro-eyebrow">
        {offerta.conclusa ? "Offerta conclusa" : urgente ? "Ultime ore" : offerta.etichetta}
      </span>
      {!offerta.conclusa && <Countdown fine={offerta.fine} onScaduto={onScaduto} id={prodottoId} />}
      {frazione != null && (
        <span className="store-nastro-barra"><i style={{ width: `${frazione * 100}%` }} /></span>
      )}
      {isoFine && (
        <time dateTime={isoFine}>
          Offerta valida fino al {new Date(isoFine).toLocaleString("it-IT", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })}
        </time>
      )}
    </div>
  );
}

/* ---------- disposizione della vetrina ----------
   Niente algoritmo di impacchettamento: una quota fissa e un riordino in testa
   nell'ordine vetrina → grande → grande. Con questa regola l'assenza di buchi
   si verifica a tavolino per ogni numero di colonne, e l'ordine visivo resta
   uguale a quello del DOM (quindi anche a quello del TAB). */
function disponi(prodotti, attiva, scaduti, ora) {
  const base = prodotti.map((p) => ({ p, taglia: "normale" }));
  if (!attiva || prodotti.length < 12) return base;
  const hero = [], grandi = [], resto = [];
  for (const p of prodotti) {
    const t = scaduti.has(p.id) ? "normale" : tagliaEffettiva(p, ora);
    if ((t === "vetrina" || t === "vetrina_xl") && hero.length < MAX_HERO) hero.push({ p, taglia: t });
    else if (t === "grande" && grandi.length < MAX_GRANDE) grandi.push({ p, taglia: "grande" });
    else resto.push({ p, taglia: "normale" });
  }
  return [...hero, ...grandi, ...resto];
}

/* ---------- testata scura del negozio (banda industriale) ----------
   Il nome, una riga che dice cos'è, e a destra i prezzi con o senza IVA e la
   proposta. L'IVA si cambia qui e nella proposta: una volta sola, non a ogni
   prezzo. */
export function StoreHead({ subtitle, noCart = false, wide = false }) {
  const { count, open, ivaIncl, setIvaIncl } = useCart();
  const { puoProporre } = useAuth();
  const reduce = useReducedMotion();
  const inner = (
    <React.Fragment>
      <motion.div initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
        <span className="store-testa-occhiello"><i aria-hidden="true" /> Centro Ricambi Auto</span>
        <h1 className="store-testa-titolo">CRA <span>Store</span></h1>
        {subtitle && <p className="store-testa-sotto">{subtitle}</p>}
      </motion.div>
      {!noCart && (
        <div className="store-testa-azioni">
          <div role="group" className="store-iva" aria-label="Prezzi con o senza IVA">
            <button type="button" onClick={() => setIvaIncl(false)} aria-pressed={!ivaIncl}>Senza IVA</button>
            <button type="button" onClick={() => setIvaIncl(true)} aria-pressed={ivaIncl}>Con IVA</button>
          </div>
          {puoProporre && (
            <button type="button" id="cra-cart-btn" className="store-testa-proposta" onClick={open}
              aria-label={count ? `Apri la proposta: ${count} ${count === 1 ? "pezzo" : "pezzi"}` : "Apri la proposta"}>
              <Icon name="shopping-cart" size={18} /> Proposta
              {count > 0 && <span key={count} className="store-cart-badge">{count}</span>}
            </button>
          )}
        </div>
      )}
    </React.Fragment>
  );
  return (
    <section className="store-testa">
      {wide ? <div className="store-wrap store-testa-riga">{inner}</div> : <Container className="store-testa-riga">{inner}</Container>}
    </section>
  );
}

/* ---------- gate d'accesso: il catalogo è riservato alle officine abilitate.
   (La RLS applica lo stesso cancello a livello database: qui è solo UX.) ---------- */
export function StoreGate({ onNavigate, children }) {
  const { session, officina, loading, isActive } = useAuth();

  if (loading) {
    return (
      <div style={{ background: "var(--surface-page)", minHeight: "50vh" }}>
        <StoreHead noCart />
        <Container style={{ padding: "var(--space-7) var(--space-5)" }}>
          <p style={{ color: "var(--text-muted)" }}>Caricamento…</p>
        </Container>
      </div>
    );
  }
  if (isActive) return children;

  let icon = "lock";
  let title = "Riservato alle officine clienti";
  let text = "Il CRA Store è dedicato alle officine abilitate. Accedi con il tuo account oppure registrati con il codice che ti abbiamo dato: dopo la verifica dei dati attiveremo l'accesso al catalogo e alle proposte d'ordine.";
  if (session && officina) {
    if (officina.stato === "in_attesa") {
      icon = "clock";
      title = "Account in attesa di attivazione";
      text = "La tua registrazione è stata ricevuta: stiamo verificando i dati. Ti avviseremo via email appena il catalogo sarà accessibile.";
    } else if (officina.stato === "sospesa") {
      icon = "alert-circle";
      title = "Account sospeso";
      text = "L'accesso è momentaneamente sospeso. Contattaci per maggiori informazioni.";
    } else {
      title = "Account non abilitato al CRA Store";
      text = "Il tuo account è attivo ma non è ancora abilitato a questo catalogo. Contattaci per richiedere l'abilitazione.";
    }
  }

  return (
    <div style={{ background: "var(--surface-page)", minHeight: "60vh" }}>
      <StoreHead noCart subtitle="Accessori & attrezzatura per officine" />
      <Container style={{ padding: "var(--space-8) var(--space-5)" }}>
        <div style={{ maxWidth: "520px", margin: "0 auto", textAlign: "center", background: "var(--surface-card)", border: "1px solid var(--border-subtle, #e2e0da)", padding: "var(--space-7) var(--space-6)", display: "flex", flexDirection: "column", gap: "var(--space-3)", alignItems: "center" }}>
          <Icon name={icon} size={40} color={icon === "alert-circle" ? "var(--cra-red)" : "var(--cra-gold)"} />
          <h2 style={{ margin: 0, fontFamily: "var(--font-brand)", fontWeight: "var(--fw-black)", fontSize: "var(--fs-lg)", textTransform: "uppercase", color: "var(--text-strong)" }}>{title}</h2>
          <p style={{ margin: 0, fontSize: "var(--fs-sm)", color: "var(--text-muted)", lineHeight: "var(--lh-relaxed)" }}>{text}</p>
          {!session && (
            <Button variant="primary" iconLeft={<Icon name="log-in" size={16} />} onClick={() => onNavigate("login")} style={{ marginTop: "8px" }}>
              Accedi o registrati
            </Button>
          )}
        </div>
      </Container>
    </div>
  );
}

/* ---------- come funziona, in una riga ---------- */
function ComeFunziona() {
  return (
    <p className="store-come">
      <Icon name="info" size={16} />
      <span>Non paghi online: mandi la proposta d'ordine e ti confermiamo disponibilità e tempi. Ritiro nelle 5 sedi o consegna.</span>
    </p>
  );
}

/* ---------- scheda del catalogo ----------
   Un pulsante solo, che fa sempre la stessa cosa: «Aggiungi». Se il prodotto
   ha più formati, li apre qui sotto, ognuno col suo prezzo, e un tocco sul
   formato lo aggiunge. I prezzi dei formati si leggono già senza aprire niente. */
const FORMATI_IN_VISTA = 3;

function ProductCard({ p, catNome, onNavigate, taglia = "normale", offerta = null, onScaduto }) {
  const { add, ivaIncl } = useCart();
  const { puoProporre } = useAuth();
  const [scegli, setScegli] = useState(false);
  /* Aperta la scelta il fuoco va sul primo formato; chiusa, torna su «Aggiungi»:
     chi va di tastiera o col lettore di schermo non perde il punto. */
  const scelta = useRef(null);
  const aggiungiBtn = useRef(null);
  const primaVolta = useRef(true);
  useEffect(() => {
    if (primaVolta.current) { primaVolta.current = false; return; }
    if (scegli) scelta.current?.querySelector("button")?.focus({ preventScroll: true });
    else aggiungiBtn.current?.focus({ preventScroll: true });
  }, [scegli]);
  const grande = taglia !== "normale";
  const apriScheda = () => onNavigate(`store/${encodeURIComponent(p.codice)}`);
  const formati = p.conVarianti ? p.varianti : [];

  const aggiungi = (v = null) => {
    add(rigaProposta(p, v, 1));
    tracciaCarrello(v ? v.codice : p.codice, 1);
    setScegli(false);
  };
  const premi = () => {
    if (formati.length === 1) aggiungi(formati[0]);
    else if (formati.length > 1) setScegli((x) => !x);
    else aggiungi();
  };
  const euro = (n) => formatEuro(prezzoVisibile(n, ivaIncl));

  return (
    <motion.article
      className={`store-card${grande ? ` store-card--big store-card--${taglia.replace("_", "-")}` : ""}${scegli ? " sceglie" : ""}`}
      /* Una scheda in vetrina è contenuto hero: deve esserci al primo frame. */
      initial={grande ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.4, ease: EASE }}>
      {offerta && (
        <NastroOfferta offerta={offerta} prodottoId={p.id} onScaduto={onScaduto}
          isoFine={p.cra_offerta_a} isoInizio={p.cra_offerta_da} />
      )}
      <button type="button" className="store-card-apri" onClick={apriScheda} aria-label={`Apri la scheda di ${p.nome}`}>
        <div className="store-fig">
          <img className="store-fig-img"
            src={grande ? (p.immagini?.[0] ?? p.immagine ?? PLACEHOLDER_IMG) : (p.immagine || PLACEHOLDER_IMG)}
            alt="" loading={grande ? "eager" : "lazy"}
            fetchpriority={taglia === "vetrina" || taglia === "vetrina_xl" ? "high" : "auto"} />
        </div>
        <span className="store-card-eyebrow" title={catNome ?? undefined}>{[p.marchio, catNome].filter(Boolean).join(" · ") || "catalogo"}</span>
        <h3 className="store-card-titolo">{p.nome}</h3>
        <span className="store-card-codice">Cod. {p.codice}</span>
      </button>

      <div className="store-card-prezzi">
        {formati.length > 0 ? (
          <ul className="store-card-formati">
            {formati.slice(0, FORMATI_IN_VISTA).map((v) => {
              const f = prezzoFormato(v);
              return <li key={v.id}><span>{v.imballo}</span><b>{euro(f.prezzo)}{f.unita && <small>{f.unita}</small>}</b></li>;
            })}
            {formati.length > FORMATI_IN_VISTA && <li className="altri">Altri formati (+{formati.length - FORMATI_IN_VISTA})</li>}
          </ul>
        ) : (
          <span className="store-card-prezzo">
            {p.prezzoPieno != null && <s>{euro(p.prezzoPieno)}</s>}
            <b className={p.prezzoPieno != null ? "offerta" : ""}>{euro(p.prezzo)}</b>
          </span>
        )}
        <span className="store-card-iva">{ivaIncl ? "IVA inclusa" : "IVA esclusa"}</span>
      </div>

      {puoProporre ? (
        scegli ? (
          <div className="store-card-scelta" role="group" aria-label={`Scegli il formato di ${p.nome}`} ref={scelta}>
            <span className="store-card-quale">Quale formato?</span>
            {formati.map((v) => {
              const f = prezzoFormato(v);
              return (
                <button key={v.id} type="button" className="store-card-formato" onClick={() => aggiungi(v)} aria-label={`Aggiungi ${p.nome}, ${v.imballo}`}>
                  <span>{v.imballo}</span><b>{euro(f.prezzo)}{f.unita}</b><Icon name="plus" size={18} />
                </button>
              );
            })}
            <button type="button" className="store-card-annulla" onClick={() => setScegli(false)}>Chiudi</button>
          </div>
        ) : (
          <button type="button" ref={aggiungiBtn} className="store-card-aggiungi" onClick={premi}
            aria-label={formati.length > 1 ? `Aggiungi ${p.nome}: scegli il formato` : `Aggiungi ${p.nome} alla proposta`} aria-expanded={formati.length > 1 ? false : undefined}>
            <Icon name="plus" size={18} /> Aggiungi
          </button>
        )
      ) : (
        <button type="button" className="store-card-aggiungi chiaro" onClick={apriScheda}>Vedi la scheda <Icon name="chevron-right" size={16} /></button>
      )}
    </motion.article>
  );
}

/* ---------- la proposta (pannello e barra in fondo), uguale ovunque ---------- */
export function CartDrawer({ onNavigate }) {
  return (
    <React.Fragment>
      <Proposta onNavigate={onNavigate} />
      <BarraProposta />
    </React.Fragment>
  );
}

/* ---------- pagina catalogo ---------- */
export function Store({ onNavigate }) {
  return (
    <StoreGate onNavigate={onNavigate}>
      <StoreInner onNavigate={onNavigate} />
    </StoreGate>
  );
}

/* Filtri a faccette per macro categoria (pattern del Catalogo l2f, esteso).
   I valori escono dagli `attributi` dei prodotti: valgono anche per gli
   articoli futuri, basta compilare le stesse chiavi dall'admin. */
const FACETS = {
  batterie: [
    { dim: "tecnologia", label: "Tecnologia" },
    { dim: "ah", label: "Amperaggio", suffix: " Ah", numeric: true },
    { dim: "spunto", label: "Spunto", suffix: " A", numeric: true },
    { dim: "polo", label: "Polo positivo" },
    { dim: "box", label: "Box" },
    { dim: "dimensioni", label: "Dimensioni (mm)" },
  ],
  illuminazione: [
    { dim: "linea", label: "Linea" },
    { dim: "attacco", label: "Attacco" },
    { dim: "kelvin", label: "Colore" },
    { dim: "canbus", label: "CANBUS" },
  ],
  lubrificanti: [
    { dim: "gradazione", label: "Gradazione" },
    { dim: "categoria", label: "Specifica" },
    { dim: "confezione", label: "Confezione" },
  ],
};

function useMediaQuery(q) {
  const [match, setMatch] = useState(() => (typeof window !== "undefined" ? window.matchMedia(q).matches : false));
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [q]);
  return match;
}

function StoreInner({ onNavigate }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(false);
  const [macro, setMacro] = useState("tutti");
  const [sub, setSub] = useState(null);
  const [query, setQuery] = useState("");
  const [facetVals, setFacetVals] = useState({});
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [soloPromo, setSoloPromo] = useState(false);
  const [giro, setGiro] = useState(0);
  const [marchio, setMarchio] = useState(null);
  /** Offerte scadute a pagina aperta: la scheda torna normale al prossimo
   *  ricalcolo, non sotto il dito di chi sta scorrendo. */
  const [scaduti, setScaduti] = useState(() => new Set());
  const segnalaScaduto = useCallback((id) => {
    setScaduti((s) => (s.has(id) ? s : new Set(s).add(id)));
    setTimeout(() => setGiro((n) => n + 1), 1500);   // il prezzo scontato non resta sul pulsante
  }, []);
  const narrow = useMediaQuery("(max-width: 900px)");

  useEffect(() => {
    setErr(false);
    getCatalog().then(setData).catch(() => setErr(true));
  }, [giro]);

  /* Il portatile chiuso in officina e riaperto tre giorni dopo mostrerebbe un
     catalogo fermo: i browser strozzano i timer in secondo piano. */
  useEffect(() => {
    const alRitorno = () => {
      if (document.visibilityState === "visible") {
        getCatalog().then(setData).catch(() => { /* si tiene quello che c'è */ });
      }
    };
    document.addEventListener("visibilitychange", alRitorno);
    return () => document.removeEventListener("visibilitychange", alRitorno);
  }, []);

  /* Tassonomia + conteggi: nel negozio compaiono SOLO le categorie con prodotti. */
  const categorie = data?.categorie ?? [];
  const byId = Object.fromEntries(categorie.map((c) => [c.id, c]));
  const macroOf = (catId) => (byId[catId]?.parent_id ?? catId);
  const countByCat = {};
  for (const p of data?.prodotti ?? []) {
    if (!p.categoria) continue;
    countByCat[p.categoria] = (countByCat[p.categoria] ?? 0) + 1;
  }
  const tree = buildTree(categorie)
    .map((m) => ({
      ...m,
      subs: m.subs.filter((s) => countByCat[s.id]),
      count: (countByCat[m.id] ?? 0) + m.subs.reduce((sum, s) => sum + (countByCat[s.id] ?? 0), 0),
    }))
    .filter((m) => m.count > 0);

  const pickMacro = (id) => { setMacro(id); setSub(null); setFacetVals({}); };
  const pickSub = (id) => { setSub(id); setFacetVals({}); };

  /* prodotti nel perimetro macro/sub/ricerca: da qui escono i valori faccetta */
  const scope = (data?.prodotti ?? []).filter((p) =>
    matchProduct(p, query, [byId[p.categoria]?.nome, byId[macroOf(p.categoria)]?.nome]) &&
    (macro === "tutti" || macroOf(p.categoria) === macro) &&
    (!sub || p.categoria === sub),
  );

  /* Le ricerche senza risultati sono l'informazione più utile del catalogo:
     dicono cosa i clienti cercano e noi non abbiamo. Si registra a digitazione
     ferma, non a ogni lettera. */
  useEffect(() => {
    const t = query.trim();
    if (t.length < 3) return undefined;
    const attesa = setTimeout(() => tracciaRicerca(t, scope.length), 900);
    return () => clearTimeout(attesa);
  }, [query, scope.length]);

  const facets = (FACETS[macro] ?? [])
    .map((f) => {
      const values = [...new Set(
        scope.map((p) => p.attributi?.[f.dim]).filter((v) => v != null && v !== "").map(String),
      )];
      values.sort(f.numeric
        ? (a, b) => Number(a) - Number(b)
        : (a, b) => a.localeCompare(b, "it", { numeric: true }));
      return { ...f, values };
    })
    .filter((f) => f.values.length > 1);

  /** In promozione = offerta a tempo attiva OPPURE tag "promozioni" scritto a
   *  mano sull'articolo. Le due strade convivono: la finestra si spegne da
   *  sola, il tag dà libertà su tutto il resto. */
  const inPromozione = (p) =>
    !!statoOfferta(p, scaduti, adesso())
    || (p.tags ?? []).some((t) => String(t).toLowerCase().includes("promozion"));

  /* I marchi: compaiono come filtro solo se ce n'è più d'uno nel perimetro. */
  const marchi = Object.entries(scope.reduce((m, p) => (p.marchio ? { ...m, [p.marchio]: (m[p.marchio] ?? 0) + 1 } : m), {}))
    .sort((a, b) => b[1] - a[1]);
  const prodotti = scope.filter((p) =>
    Object.entries(facetVals).every(([dim, v]) => !v || String(p.attributi?.[dim] ?? "") === v)
    && (!soloPromo || inPromozione(p))
    && (!marchio || p.marchio === marchio),
  );

  const nPromo = (data?.prodotti ?? []).filter(inPromozione).length;

  const anyFacet = Object.values(facetVals).some(Boolean);
  const activeCount = (macro !== "tutti" ? 1 : 0) + (sub ? 1 : 0) + (soloPromo ? 1 : 0) + (marchio ? 1 : 0)
    + Object.values(facetVals).filter(Boolean).length;

  /* La griglia modulare vale SOLO nel catalogo generico. `activeCount` non
     conta la ricerca testuale: senza `!query.trim()` basterebbe digitare una
     lettera per ritrovarsi tre risultati con una vetrina gigante in mezzo. */
  const catalogoGenerico = activeCount === 0 && !query.trim();
  const inGriglia = useMemo(
    () => disponi(prodotti, catalogoGenerico, scaduti, adesso()),
    [prodotti, catalogoGenerico, scaduti],
  );
  const showSidebar = !narrow || filtersOpen;
  const totale = (data?.prodotti ?? []).length;

  /* chip dei filtri attivi, ognuno rimovibile */
  const activeChips = [];
  if (macro !== "tutti") activeChips.push({ key: "m", label: byId[macro]?.nome ?? macro, remove: () => pickMacro("tutti") });
  if (sub) activeChips.push({ key: "s", label: byId[sub]?.nome ?? sub, remove: () => pickSub(null) });
  if (soloPromo) activeChips.push({ key: "promo", label: "Promozioni", remove: () => setSoloPromo(false) });
  if (marchio) activeChips.push({ key: "marchio", label: `Marchio: ${marchio}`, remove: () => setMarchio(null) });
  for (const f of facets) {
    const v = facetVals[f.dim];
    if (v) activeChips.push({ key: f.dim, label: `${f.label}: ${v}${f.suffix ?? ""}`, remove: () => setFacetVals((prev) => ({ ...prev, [f.dim]: null })) });
  }
  const resetAll = () => { setMacro("tutti"); setSub(null); setFacetVals({}); setSoloPromo(false); setMarchio(null); };

  return (
    <MotionConfig reducedMotion="user">
    <div style={{ background: "var(--surface-page)" }}>
      <StoreHead wide subtitle="Accessori e attrezzatura per officine" />

      <div className="store-wrap store-pagina">
        <ComeFunziona />
        {err && !data && (
          <div className="store-errore" role="alert">
            <p><Icon name="alert-circle" size={18} /> Il catalogo non si carica. Controlla la connessione e riprova.</p>
            <button type="button" className="store-btn" onClick={() => setGiro((n) => n + 1)}><Icon name="refresh-cw" size={16} /> Riprova</button>
          </div>
        )}
        {!data && !err && <p className="store-carico">Carico il catalogo…</p>}

        {data && (
          <div className="store-layout">
            {/* ---------- SIDEBAR: categorie + filtri ---------- */}
            {showSidebar && (
              <aside className="store-sidebar">
                <div className="store-panel">
                  <div className="store-panel-head">Categorie</div>
                  <button className={`store-cat ${macro === "tutti" ? "active" : ""}`} onClick={() => pickMacro("tutti")}>
                    <span>Tutti i prodotti</span><span className="store-cat-n">{totale}</span>
                  </button>
                  {tree.map((m) => (
                    <React.Fragment key={m.id}>
                      <button className={`store-cat ${macro === m.id ? "active" : ""}`} onClick={() => pickMacro(m.id)}>
                        <span>{m.nome}</span><span className="store-cat-n">{m.count}</span>
                      </button>
                      {macro === m.id && m.subs.length > 0 && (
                        <div className="store-subs">
                          <button className={`store-sub ${!sub ? "active" : ""}`} onClick={() => pickSub(null)}>
                            <span>Tutte</span><span className="store-sub-n">{m.count}</span>
                          </button>
                          {m.subs.map((s) => (
                            <button key={s.id} className={`store-sub ${sub === s.id ? "active" : ""}`} onClick={() => pickSub(s.id)}>
                              <span>{s.nome}</span><span className="store-sub-n">{countByCat[s.id]}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </React.Fragment>
                  ))}
                </div>

                {marchi.length > 1 && (
                  <div className="store-panel">
                    <div className="store-panel-head">Marchio</div>
                    <div className="store-facet">
                      <div className="store-pills">
                        {marchi.map(([m, n]) => (
                          <button key={m} type="button" className={`store-pill ${marchio === m ? "active" : ""}`} aria-pressed={marchio === m}
                            onClick={() => setMarchio(marchio === m ? null : m)}>{m} <span className="store-pill-n">{n}</span></button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {facets.length > 0 && (
                  <div className="store-panel">
                    <div className="store-panel-head">
                      Filtri
                      {anyFacet && (
                        <button className="store-reset" onClick={() => setFacetVals({})}>
                          <Icon name="x" size={11} color="var(--cra-gold)" /> Azzera
                        </button>
                      )}
                    </div>
                    {facets.map((f) => (
                      <div key={f.dim} className="store-facet">
                        <div className="store-facet-label">{f.label}</div>
                        <div className="store-pills">
                          {f.values.map((v) => {
                            const active = facetVals[f.dim] === v;
                            return (
                              <button key={v} className={`store-pill ${active ? "active" : ""}`}
                                onClick={() => setFacetVals((prev) => ({ ...prev, [f.dim]: active ? null : v }))}>
                                {v}{f.suffix ?? ""}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </aside>
            )}

            {/* ---------- MAIN: ricerca + risultati ---------- */}
            <div>
              <div className="store-toolbar">
                <div className="store-search">
                  <Icon name="package-search" size={17} color="var(--text-muted, #5c6462)" />
                  <input type="search" value={query} onChange={(e) => setQuery(e.target.value)}
                    placeholder="Cerca: nome, codice, marchio…" aria-label="Cerca nel catalogo: nome, codice, marchio o dato tecnico" />
                  {query && (
                    <button onClick={() => setQuery("")} aria-label="Pulisci ricerca" style={{ background: "none", border: "none", cursor: "pointer", display: "inline-flex" }}>
                      <Icon name="x" size={15} color="var(--text-muted, #5c6462)" />
                    </button>
                  )}
                </div>
                {nPromo > 0 && (
                  <button className={`store-pill${soloPromo ? " active" : ""}`}
                    onClick={() => setSoloPromo((v) => !v)}
                    aria-pressed={soloPromo}
                    title="Prodotti in offerta a tempo o contrassegnati come promozione">
                    <Icon name="tag" size={13} /> Promozioni ({nPromo})
                  </button>
                )}
                {narrow && (
                  <button className="store-filters-toggle" onClick={() => setFiltersOpen((o) => !o)}>
                    <Icon name="cog" size={15} color="var(--cra-gold)" />
                    {filtersOpen ? "Chiudi filtri" : "Filtri e categorie"}{activeCount ? ` (${activeCount})` : ""}
                  </button>
                )}
                <span className="store-count">{prodotti.length} {prodotti.length === 1 ? "prodotto" : "prodotti"}</span>
              </div>

              {activeChips.length > 0 && (
                <div className="store-active">
                  {activeChips.map((c) => (
                    <button key={c.key} className="store-active-chip" onClick={c.remove}>
                      {c.label} <Icon name="x" size={12} />
                    </button>
                  ))}
                  <button className="store-active-chip" style={{ background: "transparent", color: "var(--text-muted)", borderColor: "var(--border-strong)" }} onClick={resetAll}>
                    Azzera tutto
                  </button>
                </div>
              )}

              {prodotti.length === 0 ? (
                <div style={{ textAlign: "center", padding: "var(--space-8) 0", color: "var(--text-muted)" }}>
                  <Icon name="package-search" size={40} color="var(--cra-gold)" />
                  <p style={{ fontFamily: "var(--font-brand)", fontWeight: "var(--fw-bold)", textTransform: "uppercase", letterSpacing: "var(--ls-caps)", margin: "12px 0 4px" }}>
                    {query || activeCount ? "Nessun risultato" : "Catalogo in allestimento"}
                  </p>
                  <p style={{ margin: 0, fontSize: "var(--fs-sm)" }}>
                    {query || activeCount
                      ? "Prova con meno parole, o togli i filtri."
                      : <React.Fragment>I primi articoli arrivano a breve. Per richieste urgenti: <a href="mailto:ordini@centroricambiautosrl.it">ordini@centroricambiautosrl.it</a></React.Fragment>}
                  </p>
                </div>
              ) : (
                <div className={`store-grid${catalogoGenerico ? " store-grid--modulare" : ""}`}>
                  {inGriglia.map(({ p, taglia }) => (
                    <ProductCard key={p.id} p={p} taglia={taglia}
                      offerta={statoOfferta(p, scaduti, adesso())}
                      onScaduto={segnalaScaduto}
                      catNome={byId[p.categoria]?.nome} onNavigate={onNavigate} />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <CartDrawer onNavigate={onNavigate} />
    </div>
    </MotionConfig>
  );
}
