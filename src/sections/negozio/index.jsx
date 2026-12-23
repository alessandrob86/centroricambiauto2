import React from "react";
import { Icon } from "../../components/Icon.jsx";
import {
  getAllProducts, getCategories, getCategorieCliente, getListini, getPrezziMatrice,
  getUltimoSync, getRigheCatalogo, getContaPerCategoria,
} from "../../lib/adminApi.js";
import { impostaGuardia } from "../../lib/guardia.js";
import { colonnePrezzi, filtraProdotti } from "./conti.js";
import { Elenco } from "./Elenco.jsx";
import { Scheda } from "./Scheda.jsx";
import { Tabella } from "./Tabella.jsx";
import { Foglio } from "./Foglio.jsx";
import "./stile.css";

const { useCallback, useEffect, useMemo, useRef, useState } = React;

const LARGO = "(min-width: 1025px)";
function useLargo() {
  const [largo, setLargo] = useState(() => typeof window !== "undefined" && window.matchMedia(LARGO).matches);
  useEffect(() => {
    const mq = window.matchMedia(LARGO);
    const cambia = (e) => setLargo(e.matches);
    setLargo(mq.matches);
    mq.addEventListener("change", cambia);
    return () => mq.removeEventListener("change", cambia);
  }, []);
  return largo;
}

const VUOTO = { prodotti: null, reparti: [], righe: [], categorieCli: [], listini: [], matrice: { prod: {}, var: {} }, ultimoSync: null, contaCat: {}, giro: 0 };

/* Il negozio online visto da dentro: due posti soli.
   · «Prodotti e prezzi» (#/admin/prodotti): a sinistra l'elenco, a destra la
     scheda del prodotto aperto, con TUTTO quello che lo riguarda, prezzi
     compresi, e un solo «Salva». Sul telefono una cosa per volta. Sul
     computer c'è anche la tabella di tutti i prezzi (#/admin/prezzi), da
     leggere: toccando una riga si apre la scheda.
   · «Foglio e categorie» (#/admin/impostazioni): l'unico «Aggiorna dal
     foglio», le linee L2F sul CRA Store, le categorie di clienti; in fondo,
     chiuso, quello che serve solo a chi sa.
   L'indirizzo dice quale prodotto è aperto (#/admin/prodotti/<id>): il tasto
   Indietro torna all'elenco. */
export default function Negozio({ vista, aperto = null, onNavigate, setErr }) {
  const largo = useLargo();
  const [d, setD] = useState(VUOTO);
  const [guasto, setGuasto] = useState(false);

  const rileggi = useCallback(async () => {
    try {
      const [prodotti, reparti, righe, categorieCli, listini, matrice, ultimoSync, contaCat] = await Promise.all([
        getAllProducts(), getCategories(), getRigheCatalogo(), getCategorieCliente(),
        getListini(), getPrezziMatrice(), getUltimoSync(), getContaPerCategoria(),
      ]);
      setD((prima) => ({ prodotti, reparti, righe, categorieCli, listini, matrice, ultimoSync, contaCat, giro: prima.giro + 1 }));
      setGuasto(false);
      return { prodotti };
    } catch {
      setGuasto(true);
      return null;
    }
  }, []);
  useEffect(() => { rileggi(); }, [rileggi]);

  /* I filtri valgono per l'elenco e per la tabella: passando dall'uno
     all'altra si resta sugli stessi prodotti. */
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState("tutti");
  const [reparto, setReparto] = useState("");
  const padreDi = useCallback((id) => d.reparti.find((c) => c.id === id)?.parent_id ?? null, [d.reparti]);
  const visibili = useMemo(() => filtraProdotti(d.prodotti, { q, filtro, reparto, padreDi }), [d.prodotti, q, filtro, reparto, padreDi]);
  const filtri = { q, setQ, filtro, setFiltro, reparto, setReparto };

  const dalFoglio = useMemo(() => new Set((d.ultimoSync?.categorie_dal_foglio ?? []).map((c) => c.id)), [d.ultimoSync]);
  const colonne = useMemo(() => colonnePrezzi({ categorieCli: d.categorieCli, listini: d.listini, contaCat: d.contaCat, dalFoglio }),
    [d.categorieCli, d.listini, d.contaCat, dalFoglio]);

  /* La scheda aperta con modifiche non salvate: passare a un altro prodotto
     deve chiedere, non buttare via il lavoro in silenzio. */
  const sporco = useRef(false);
  const lasciare = () => {
    if (!sporco.current) return true;
    if (!window.confirm("Hai modifiche non salvate in questa scheda. Vuoi uscire senza salvare?")) return false;
    sporco.current = false;   // ha detto sì: non lo si chiede una seconda volta per lo stesso passo
    return true;
  };
  /* La stessa domanda vale per tutto il resto del sito: la barra delle
     sezioni, il tasto Indietro del browser, i link. */
  useEffect(() => impostaGuardia(lasciare), []);

  /* «Torna all'elenco» e il tasto Indietro fanno la stessa cosa, come in Clienti. */
  const dallElenco = useRef(false);
  useEffect(() => { if (!aperto) dallElenco.current = false; }, [aperto]);
  const apri = (id) => {
    if (id === aperto || !lasciare()) return;
    sporco.current = false;
    setSalvato(null);
    dallElenco.current = !aperto;
    onNavigate(`admin/prodotti/${id}`);
  };
  const chiudi = () => {
    if (!lasciare()) return;
    sporco.current = false;
    if (dallElenco.current) window.history.back(); else onNavigate("admin/prodotti");
  };

  /* Un prodotto nuovo può nascere già con codice, nome e prezzo: quelli che il
     foglio conosce già («Nel foglio ma non nel catalogo»). */
  const [bozza, setBozza] = useState(null);
  const nuovo = (dati = null) => {
    if (!lasciare()) return;
    sporco.current = false;
    setSalvato(null);
    setBozza(dati);
    dallElenco.current = vista === "prodotti" && !aperto;
    onNavigate("admin/prodotti/nuovo");
  };

  const [salvato, setSalvato] = useState(null);   // { id, testo }: lo dice la scheda appena riaperta
  const dopoSalvato = async (id, testo, eraNuovo) => {
    sporco.current = false;
    await rileggi();
    setSalvato({ id, testo });
    /* Il prodotto nuovo prende il posto di «nuovo» nella cronologia: col tasto
       Indietro non si ritrova il modulo vuoto di un prodotto già creato. */
    if (eraNuovo) { setBozza(null); window.history.replaceState(window.history.state, "", `#/admin/prodotti/${id}`); onNavigate(`admin/prodotti/${id}`); }
  };
  const dopoEliminato = async (nome) => {
    sporco.current = false;
    await rileggi();
    setSalvato({ id: null, testo: `«${nome}» è stato eliminato.` });
    /* Aperto dall'elenco: si torna indietro, e la scheda del prodotto
       eliminato esce dalla cronologia. Arrivati da fuori: lo si sostituisce. */
    if (dallElenco.current) { window.history.back(); return; }
    window.history.replaceState(window.history.state, "", "#/admin/prodotti");
    onNavigate("admin/prodotti");
  };

  if (guasto && !d.prodotti) {
    return (
      <div className="ng-vuoto" role="alert">
        <p>Non riesco a leggere il catalogo. Controlla la connessione e riprova.</p>
        <button type="button" className="adm-btn" onClick={rileggi}><Icon name="refresh-cw" size={16} /> Riprova</button>
      </div>
    );
  }

  if (vista === "impostazioni") {
    return <Foglio d={d} rileggi={rileggi} setErr={setErr} creaProdotto={nuovo} />;
  }

  if (vista === "prezzi" && largo) {
    return (
      <Tabella prodotti={visibili} tutti={d.prodotti} righe={d.righe} colonne={colonne} matrice={d.matrice}
        filtri={filtri} reparti={d.reparti}
        apri={(id) => onNavigate(`admin/prodotti/${id}`)} elenco={() => onNavigate("admin/prodotti")} />
    );
  }

  const conScheda = !!aperto;
  const prodotto = aperto && aperto !== "nuovo" ? d.prodotti?.find((p) => p.id === aperto) ?? null : null;
  return (
    <div className={`ng ${conScheda ? "con-scheda" : ""}`}>
      <Elenco prodotti={visibili} tutti={d.prodotti} righe={d.righe} reparti={d.reparti} filtri={filtri}
        aperto={aperto} apri={apri} nuovo={() => nuovo()} largo={largo}
        ultimoSync={d.ultimoSync} vaiFoglio={() => onNavigate("admin/impostazioni")}
        vaiTabella={() => onNavigate("admin/prezzi")}
        detto={!aperto && salvato?.id === null ? salvato.testo : null} />
      {!conScheda ? (
        <div className="ng-niente">
          <Icon name="package" size={32} />
          <p>Scegli un prodotto dall'elenco per vedere e modificare prezzi, foto e dettagli.</p>
        </div>
      ) : aperto !== "nuovo" && !prodotto ? (
        <div className="ng-scheda">
          <button type="button" className="ng-indietro" onClick={chiudi}><Icon name="chevron-left" size={18} /> Torna all'elenco</button>
          {guasto ? (
            <div className="ng-vuoto" role="alert">
              <p>Non riesco a rileggere il catalogo. Controlla la connessione e riprova.</p>
              <button type="button" className="adm-btn" onClick={rileggi}><Icon name="refresh-cw" size={16} /> Riprova</button>
            </div>
          ) : <p className="ng-vuoto">{d.prodotti ? "Questo prodotto non c'è più nel catalogo." : "Carico il prodotto…"}</p>}
        </div>
      ) : (
        <Scheda key={aperto === "nuovo" ? "nuovo" : prodotto.id} prodotto={prodotto} bozza={aperto === "nuovo" ? bozza : null}
          d={d} colonne={colonne}
          setSporco={(v) => { sporco.current = v; }}
          chiudi={chiudi} dopoSalvato={dopoSalvato} dopoEliminato={dopoEliminato}
          detto={salvato && prodotto && salvato.id === prodotto.id ? salvato.testo : null}
          vaiFoglio={() => onNavigate("admin/impostazioni")} />
      )}
    </div>
  );
}
