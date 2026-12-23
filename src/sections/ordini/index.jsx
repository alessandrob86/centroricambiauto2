import React from "react";
import { Icon } from "../../components/Icon.jsx";
import * as api from "./api.js";
import { useDomanda, useAvviso } from "./comuni.jsx";
import OrdineFiltri from "./OrdineFiltri.jsx";
import OrdineLub from "./OrdineLub.jsx";
import Storico from "./Storico.jsx";
import Catalogo from "./Catalogo.jsx";
import Kit from "./Kit.jsx";
import { useFoglio } from "./Foglio.jsx";
import "./stile.css";

const { useState, useEffect, useCallback, useMemo } = React;

/* ============================================================
   ORDINI AI FORNITORI — un posto solo per gli ordini di tutti i marchi
   (filtri L2F al fornitore dei filtri e i lubrificanti di ogni marchio).

   La vede solo chi l'amministratore ha abilitato per nome (Persone e
   permessi → Chi vede cosa). Il blocco vero sta nel database: a chi non è
   abilitato non arriva nessun dato. Prezzi d'acquisto e condizioni non sono
   mai nel codice.
   ============================================================ */

const MEMO_FORNITORE = "cra-ordini-fornitore";
const memoAperto = (fornitoreId) => `cra-ordini-aperto-${fornitoreId}`;
const leggiMemo = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const scriviMemo = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* niente */ } };

/* I dati dei lubrificanti (catalogo, costi, condizioni) si leggono solo quando servono. */
let memoriaLub = null;
function caricaLub() {
  memoriaLub ??= Promise.all([import("../lubrificanti/api.js"), import("../lubrificanti/dati.js")])
    .then(async ([lapi, dati]) => {
      const [catalogo, acquisto] = await Promise.all([lapi.caricaCatalogo(), lapi.caricaAcquisto()]);
      return { catalogo, acquisto, indici: dati.costruisciIndici(catalogo, acquisto) };
    })
    .catch((e) => { memoriaLub = null; throw e; });
  return memoriaLub;
}

export default function OrdiniFornitori({ isAdmin, fuoco }) {
  const [base, setBase] = useState(null);
  const [ordini, setOrdini] = useState(null);
  const [errore, setErrore] = useState(null);
  const [fornitoreId, setFornitoreId] = useState(() => leggiMemo(MEMO_FORNITORE));
  const [pagina, setPagina] = useState("ordine");
  const [aperti, setAperti] = useState({});   // fornitore → ordine aperto
  const [lub, setLub] = useState(null);
  const [erroreLub, setErroreLub] = useState(null);
  const [chiedi, finestraDomanda] = useDomanda();
  const [avvisa, nodoAvviso] = useAvviso();

  const ricaricaElenco = useCallback(async () => {
    const lista = await api.elencoOrdini();
    setOrdini(lista);
    return lista;
  }, []);
  const ricaricaBase = useCallback(async () => { setBase(await api.caricaBase()); }, []);

  const carica = useCallback(async () => {
    setErrore(null);
    try { await Promise.all([ricaricaBase(), ricaricaElenco()]); } catch (e) { setErrore(e.message); }
  }, [ricaricaBase, ricaricaElenco]);
  useEffect(() => { carica(); }, [carica]);

  const foglio = useFoglio({ attivo: (base?.filtri.length ?? 0) > 0, ricaricaBase });

  const fornitori = useMemo(() => (base?.fornitori ?? []).filter((f) => f.attivo), [base]);
  const fornitore = fornitori.find((f) => f.id === fornitoreId) ?? fornitori[0] ?? null;
  const delFornitore = useMemo(() => (ordini ?? []).filter((o) => o.fornitore_id === fornitore?.id), [ordini, fornitore]);

  /* Dal riquadro della propria pagina: «o=<id>» apre quell'ordine. */
  /* Da «Trova l'olio» → «Ordina»: «m=<marchio>» apre il fornitore di quel marchio. */
  useEffect(() => {
    if (typeof fuoco !== "string" || !fuoco.startsWith("m=") || !base) return;
    const f = base.fornitori.find((x) => x.lub_marchio_id === fuoco.slice(2) && x.attivo);
    if (!f) return;
    setFornitoreId(f.id);
    setPagina("ordine");
  }, [fuoco, base]);

  useEffect(() => {
    if (typeof fuoco !== "string" || !fuoco.startsWith("o=") || !ordini) return;
    const o = ordini.find((x) => x.id === fuoco.slice(2));
    if (!o) return;
    setFornitoreId(o.fornitore_id);
    setAperti((a) => ({ ...a, [o.fornitore_id]: o.id }));
    setPagina("ordine");
  }, [fuoco, ordini]);

  /* L'ordine aperto: quello scelto, se c'è ancora; se no l'ultimo aperto; se no la bozza più recente. */
  const ordineId = useMemo(() => {
    if (!fornitore || !ordini) return null;
    const c = aperti[fornitore.id] ?? leggiMemo(memoAperto(fornitore.id));
    if (c && delFornitore.some((o) => o.id === c)) return c;
    return (delFornitore.find((o) => o.stato === "bozza") ?? delFornitore[0])?.id ?? null;
  }, [fornitore, ordini, aperti, delFornitore]);

  /* L'ordine che si vede resta quello anche quando cambia stato (inviato, annullato):
     la scelta fatta in automatico diventa la scelta. */
  useEffect(() => {
    if (fornitore && ordineId && aperti[fornitore.id] !== ordineId) setAperti((a) => ({ ...a, [fornitore.id]: ordineId }));
  }, [fornitore, ordineId, aperti]);

  const apri = useCallback((id) => {
    if (!fornitore) return;
    setAperti((a) => ({ ...a, [fornitore.id]: id }));
    scriviMemo(memoAperto(fornitore.id), id);
    setPagina("ordine");
  }, [fornitore]);

  const scegliFornitore = (id) => {
    setFornitoreId(id);
    scriviMemo(MEMO_FORNITORE, id);
    const f = fornitori.find((x) => x.id === id);
    if (f?.tipo !== "filtri" && (pagina === "catalogo" || pagina === "kit")) setPagina("ordine");
  };

  /* I lubrificanti: catalogo e condizioni si leggono la prima volta che servono. */
  const serveLub = fornitore?.tipo === "lubrificanti" || pagina === "storico";
  useEffect(() => {
    if (!serveLub || lub) return;
    setErroreLub(null);
    caricaLub().then(setLub).catch((e) => setErroreLub(e.message));
  }, [serveLub, lub]);

  if (errore) {
    return (
      <div className="ord-radice"><div className="ord-scheda ord-vuoto">
        <strong><Icon name="alert-circle" size={16} /> {errore}</strong>
        <button type="button" className="ord-btn leggero" onClick={carica}><Icon name="refresh-cw" size={14} /> Riprova</button>
      </div></div>
    );
  }
  if (!base || !ordini) return <div className="ord-radice"><div className="ord-scheda ord-vuoto">Carico gli ordini…</div></div>;
  if (!fornitore) return <div className="ord-radice"><div className="ord-scheda ord-vuoto">Nessun fornitore configurato: contatta l'amministratore.</div></div>;

  const pagine = [
    { id: "ordine", nome: "Ordine" },
    { id: "storico", nome: "Storico" },
    fornitore.tipo === "filtri" && { id: "catalogo", nome: "Catalogo filtri" },
    fornitore.tipo === "filtri" && { id: "kit", nome: "Kit" },
  ].filter(Boolean);
  const bozzeDi = (id) => (ordini ?? []).filter((o) => o.fornitore_id === id && o.stato === "bozza").length;
  const comuni = { base, fornitore, fornitori, ordini: delFornitore, tuttiOrdini: ordini, ordineId, apri, ricaricaElenco, ricaricaBase, isAdmin, avvisa, chiedi };

  return (
    <div className="ord-radice">
      <header className="ord-testata">
        <div className="ord-testata-riga">
          <span className="ord-testata-titolo">Ordini ai fornitori</span>
          <nav className="ord-pagine" aria-label="Pagine">
            {pagine.map((p) => (
              <button key={p.id} type="button" className={`ord-pagina ${pagina === p.id ? "on" : ""}`}
                aria-current={pagina === p.id ? "page" : undefined} onClick={() => setPagina(p.id)}>{p.nome}</button>
            ))}
          </nav>
        </div>
        <div className="ord-fornitori" role="tablist" aria-label="Fornitore">
          {fornitori.map((f) => {
            const b = bozzeDi(f.id);
            return (
              <button key={f.id} type="button" role="tab" aria-selected={f.id === fornitore.id}
                className={`ord-fornitore ${f.id === fornitore.id ? "on" : ""}`} style={{ "--colore": f.colore || undefined }}
                onClick={() => scegliFornitore(f.id)}>
                <i aria-hidden="true" />{f.tipo === "filtri" ? `Filtri · ${f.nome}` : f.nome}
                {b > 0 && <small>{b} {b === 1 ? "bozza" : "bozze"}</small>}
              </button>
            );
          })}
        </div>
        <div className="ord-striscia" />
      </header>

      {pagina === "ordine" && fornitore.tipo === "filtri" && <OrdineFiltri key={fornitore.id} {...comuni} />}
      {pagina === "ordine" && fornitore.tipo === "lubrificanti" && (
        erroreLub ? (
          <div className="ord-scheda ord-vuoto">
            <strong><Icon name="alert-circle" size={16} /> {erroreLub}</strong>
            <button type="button" className="ord-btn leggero" onClick={() => { setErroreLub(null); setLub(null); }}>Riprova</button>
          </div>
        ) : !lub ? <div className="ord-scheda ord-vuoto">Caricamento del catalogo lubrificanti…</div>
          : <OrdineLub key={fornitore.id} {...comuni} lub={lub} />
      )}
      {pagina === "storico" && <Storico {...comuni} lub={lub} vaiAllOrdine={(o) => { scegliFornitore(o.fornitore_id); setAperti((a) => ({ ...a, [o.fornitore_id]: o.id })); scriviMemo(memoAperto(o.fornitore_id), o.id); setPagina("ordine"); }} />}
      {pagina === "catalogo" && fornitore.tipo === "filtri" && <Catalogo {...comuni} foglio={foglio} />}
      {pagina === "kit" && fornitore.tipo === "filtri" && <Kit {...comuni} foglio={foglio} />}

      {finestraDomanda}
      {nodoAvviso}
    </div>
  );
}
