import React from "react";
import { Header } from "./sections/Header.jsx";
import { Home } from "./sections/home/index.jsx";
import { Footer } from "./sections/Locations.jsx";
import { ScrollProgress, BackToTop, Container } from "./components/shared.jsx";
import { useAuth } from "./lib/auth.jsx";
import { tracciaVisita } from "./lib/traccia.js";
import { puoUscire } from "./lib/guardia.js";

/* Sezioni ecommerce e back-office: lazy per non appesantire la vetrina. */
const Store = React.lazy(() => import("./sections/Store.jsx").then((m) => ({ default: m.Store })));
const StoreProduct = React.lazy(() => import("./sections/StoreProduct.jsx").then((m) => ({ default: m.StoreProduct })));
const Admin = React.lazy(() => import("./sections/Admin.jsx").then((m) => ({ default: m.Admin })));
const Interno = React.lazy(() => import("./sections/Interno.jsx").then((m) => ({ default: m.Interno })));
const Rappresentanti = React.lazy(() => import("./sections/rappresentanti/index.jsx"));

/* Le altre pagine pubbliche: non pesano sull'apertura della home, ma si prendono
   appena il telefono è libero, così toccandole sono già lì. */
const PUBBLICHE = {
  contatti: () => import("./sections/Contact.jsx"), chisiamo: () => import("./sections/About.jsx"),
  legali: () => import("./sections/Legal.jsx"), login: () => import("./sections/Accedi.jsx"),
};
const Contact = React.lazy(() => PUBBLICHE.contatti().then((m) => ({ default: m.Contact })));
const About = React.lazy(() => PUBBLICHE.chisiamo().then((m) => ({ default: m.About })));
const Privacy = React.lazy(() => PUBBLICHE.legali().then((m) => ({ default: m.Privacy })));
const Cookie = React.lazy(() => PUBBLICHE.legali().then((m) => ({ default: m.Cookie })));
const Accedi = React.lazy(() => PUBBLICHE.login().then((m) => ({ default: m.Accedi })));

/* Gli strumenti del personale: chi passa di qui da cliente non li scarica nemmeno. */
const BarraAnnunci = React.lazy(() => import("./components/BarraAnnunci.jsx").then((m) => ({ default: m.BarraAnnunci })));
const Campanella = React.lazy(() => import("./components/Campanella.jsx").then((m) => ({ default: m.Campanella })));
const Feedback = React.lazy(() => import("./components/Feedback.jsx").then((m) => ({ default: m.Feedback })));

function SoloPersonale({ children }) {
  return useAuth().isStaff ? <React.Suspense fallback={null}>{children}</React.Suspense> : null;
}
/* Tiene il posto della pagina che arriva: senza, il fondo del sito salterebbe su e poi giù. */
const Vuota = () => <section style={{ minHeight: "100vh" }} aria-busy="true" />;

const { useState, useEffect, useRef } = React;

const PAGES = ["home", "contatti", "chisiamo", "privacy", "cookie", "login", "store", "admin", "interno", "rappresentanti"];

/* Route = { page, param }: tre pagine portano un segmento parametro
   (#/admin/<pannello> apre il back-office già sul pannello giusto).
   #/store/<codice> è il dettaglio prodotto; #/interno/<modulo> apre l'area
   interna già sulla scheda giusta — serve ai segnalibri, alle notifiche
   push e all'atterraggio scelto da ciascuno. Un hash non-rotta (es. il
   callback auth di Supabase "#access_token=…") ricade su home: innocuo,
   supabase-js consuma i token dal fragment per conto suo. */
function routeFromHash() {
  const h = window.location.hash.replace(/^#\/?/, "");
  const [prima, ...rest] = h.split("/");
  /* «Andamento» oggi sta dentro «Rappresentanti»: i collegamenti di prima valgono ancora. */
  const base = prima === "andamento" ? "rappresentanti" : prima;
  if (prima === "andamento") rest.unshift("andamento");
  if ((base === "store" || base === "interno" || base === "admin" || base === "rappresentanti") && rest.length) {
    return { page: base, param: decodeURIComponent(rest.join("/")) };
  }
  return { page: PAGES.includes(base) ? base : "home", param: null };
}

const routeKey = (r) => r.page + (r.param ? "/" + r.param : "");

/* Placeholder: fallback dei lazy-load e sezioni non ancora costruite. */
function ComingSoon({ title, loading = false }) {
  return (
    <section style={{ padding: "var(--space-10) 0", minHeight: "40vh" }}>
      <Container>
        <h1 className="cra-h2">{title}</h1>
        <p className="cra-body" style={{ color: "var(--text-muted)" }}>
          {loading ? "Caricamento…" : "Sezione in costruzione."}
        </p>
      </Container>
    </section>
  );
}

export default function App() {
  const [route, setRoute] = useState(routeFromHash);
  /* L'indirizzo della pagina che si sta guardando: se chi ha modifiche non
     salvate risponde «resta», col tasto Indietro si torna qui. */
  const hashQui = useRef(typeof window !== "undefined" ? window.location.hash : "");
  const [pendingAnchor, setPendingAnchor] = useState(null);
  const page = route.page;

  const scrollToAnchor = (id) => {
    const el = document.getElementById(id);
    if (!el) return false;
    /* offset = altezza reale dell'header sticky, non un numero fisso */
    const header = document.querySelector("header");
    /* le scene a tutto schermo della home (data-filo) vogliono il bordo esatto */
    const offset = el.hasAttribute("data-filo") ? 0 : (header ? header.offsetHeight : 113) + 8;
    const top = window.scrollY + el.getBoundingClientRect().top - offset;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    el.classList.add("anchor-flash");
    setTimeout(() => el.classList.remove("anchor-flash"), 1400);
    return true;
  };

  /* A pagina aperta e ferma si prendono le altre. Se la rete manca, pazienza: si riprova al tocco. */
  useEffect(() => {
    let sveglia;
    const prendi = () => { sveglia = setTimeout(() => Object.values(PUBBLICHE).forEach((f) => f().catch(() => {})), 2500); };
    if (document.readyState === "complete") prendi(); else window.addEventListener("load", prendi, { once: true });
    return () => { clearTimeout(sveglia); window.removeEventListener("load", prendi); };
  }, []);

  /* Posizioni di scroll per pagina: il tasto Indietro riporta dov'eri. */
  const scrollPos = React.useRef({});

  /* Traccia la pagina, ma solo per chi è loggato: per chi non ha fatto
     l'accesso tracciaVisita non chiama proprio il database, che lo
     rifiuterebbe (401). Store, area interna e vetrina si distinguono,
     perché rispondono a domande diverse. */
  useEffect(() => {
    /* L'area privata ha il suo registro: qui non lascia traccia. */
    if (page === "rappresentanti") return;
    const dove = page === "store" ? "cra" : page === "interno" ? "interno" : "vetrina";
    /* Nell'area interna si segna la pagina, non quale cliente si è aperto. */
    tracciaVisita(dove, page === "interno" || page === "admin" ? routeKey(route).split("/").slice(0, 2).join("/") : routeKey(route));
  }, [route, page]);

  /* Esegue lo scroll all'ancora SOLO dopo che la home è montata e impaginata. */
  useEffect(() => {
    if (page !== "home" || !pendingAnchor) return undefined;
    let raf;
    const tryScroll = (tries = 0) => {
      if (scrollToAnchor(pendingAnchor) || tries > 30) {
        setPendingAnchor(null);
      } else {
        raf = requestAnimationFrame(() => tryScroll(tries + 1));
      }
    };
    raf = requestAnimationFrame(() => tryScroll());
    return () => cancelAnimationFrame(raf);
  }, [page, pendingAnchor]);

  /* Back/forward del browser (popstate copre anche le voci create con pushState):
     ripristina la posizione di scroll salvata per la pagina di destinazione. */
  useEffect(() => {
    const onHash = () => {
      const qui = window.location.hash;
      if (qui !== hashQui.current && !puoUscire()) { window.history.pushState(null, "", hashQui.current); return; }
      hashQui.current = qui;
      const target = routeFromHash();
      setRoute(target);
      const saved = scrollPos.current[routeKey(target)] || 0;
      requestAnimationFrame(() => requestAnimationFrame(() =>
        window.scrollTo({ top: saved, behavior: "auto" })
      ));
    };
    window.addEventListener("hashchange", onHash);
    window.addEventListener("popstate", onHash);
    return () => { window.removeEventListener("hashchange", onHash); window.removeEventListener("popstate", onHash); };
  }, []);

  /* Cambia hash creando una voce di cronologia: il tasto Indietro funziona
     (l'evento hashchange al ritorno fa il resto). */
  const setHash = (id) => {
    if (window.location.hash !== "#/" + id) window.history.pushState(null, "", "#/" + id);
  };

  /* Le rotte non arrivano solo dai bottoni del sito: le notifiche se le
     portano dal database, dove possono avere la forma dell'indirizzo
     ("/#/interno/profilo") invece di quella della rotta. Ripulire il davanti
     costa una riga e toglie un modo di sbagliare in silenzio: una rotta non
     riconosciuta non dà errore, scivola in home — ed è esattamente quello
     che faceva la campanella. */
  const navigate = (grezzo) => {
    if (!puoUscire()) return;
    const id = String(grezzo ?? "").replace(/^\/?#?\/?/, "");
    scrollPos.current[routeKey(route)] = window.scrollY;
    const [base, ...rest] = id.split("/");
    if (!PAGES.includes(base)) {
      /* ancora sulla home: se siamo già in home scrolla subito, altrimenti
         passa in home e lascia che l'effetto esegua lo scroll dopo il mount */
      if (page === "home") {
        /* se la sezione non c'è ancora (la home si completa poco dopo l'apertura) la si fa montare e poi si scorre */
        if (document.getElementById(id)) requestAnimationFrame(() => scrollToAnchor(id)); else setPendingAnchor(id);
      } else {
        window.scrollTo({ top: 0, behavior: "auto" });
        setHash("home");
        hashQui.current = window.location.hash;
        setRoute({ page: "home", param: null });
        setPendingAnchor(id);
      }
      return;
    }
    setHash(id);
    hashQui.current = window.location.hash;
    setRoute({ page: base, param: rest.length ? decodeURIComponent(rest.join("/")) : null });
    setPendingAnchor(null);
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  return (
    <React.Fragment>
      <a href="#contenuto" className="skip-link">Salta al contenuto</a>
      <ScrollProgress />
      {/* Sopra l'header, su ogni pagina: gli avvisi al personale devono
          arrivare anche a chi in quel momento sta guardando la vetrina. */}
      <SoloPersonale><BarraAnnunci onNavigate={navigate} /></SoloPersonale>
      <Header current={page === "contatti" ? "" : page} onNavigate={navigate} />
      <main id="contenuto">
        {page === "home" && <Home onNavigate={navigate} tutta={!!pendingAnchor} />}
        <React.Suspense fallback={<Vuota />}>
          {page === "contatti" && <Contact />}
          {page === "chisiamo" && <About onNavigate={navigate} />}
          {page === "privacy" && <Privacy onNavigate={navigate} />}
          {page === "cookie" && <Cookie onNavigate={navigate} />}
          {page === "login" && <Accedi onNavigate={navigate} />}
        </React.Suspense>
        {page === "store" && (
          <React.Suspense fallback={<ComingSoon title="CRA Store" loading />}>
            {route.param
              ? <StoreProduct codice={route.param} onNavigate={navigate} />
              : <Store onNavigate={navigate} />}
          </React.Suspense>
        )}
        {page === "admin" && (
          <React.Suspense fallback={<ComingSoon title="Back-office" loading />}>
            <Admin onNavigate={navigate} tab={route.param} />
          </React.Suspense>
        )}
        {page === "interno" && (
          <React.Suspense fallback={<ComingSoon title="Area interna" loading />}>
            <Interno onNavigate={navigate} tab={route.param} />
          </React.Suspense>
        )}
        {page === "rappresentanti" && (
          <React.Suspense fallback={<ComingSoon title="Un momento" loading />}>
            <Rappresentanti onNavigate={navigate} tab={route.param} />
          </React.Suspense>
        )}
      </main>
      <Footer onNavigate={navigate} />
      {/* Campanella flottante, fuori dal menu: è uno strumento del personale
          e non deve sporcare la navigazione pubblica. Si nasconde da sola
          per chi non è staff. */}
      <SoloPersonale><Campanella onNavigate={navigate} /></SoloPersonale>
      {/* Sopra la campanella, stessa famiglia: la campanella porta le
          notizie dentro, questa le porta fuori. Si nasconde da sola per
          chi non e' staff. */}
      <SoloPersonale><Feedback /></SoloPersonale>
      <BackToTop />
    </React.Fragment>
  );
}
