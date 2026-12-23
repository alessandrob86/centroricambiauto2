import React from "react";
import { Icon } from "../components/Icon.jsx";
import { TestataInterna, BarraGiu } from "./interno/Navigazione.jsx";
import { sezioniVisibili, rotta } from "./interno/sezioni.js";
import { useSchede, useSchermoPiccolo } from "./interno/moduli.js";
import { useAuth } from "../lib/auth.jsx";
import { Spiega } from "./interno/Spiega.jsx";
import { Personale } from "./Personale.jsx";
import { formatEuro, PLACEHOLDER_IMG } from "../lib/craCatalog.js";
import {
  getCraOrders, updateOrderStato, ORDER_STATI, statoLabel, ordersToCsv, downloadCsv,
  getAttivita,
} from "../lib/adminApi.js";

/* Il negozio online (prodotti, prezzi, foglio e categorie) sta in
   sections/negozio: qui restano gli ordini, i clienti per chi non ha l'area
   interna, l'attività e il personale. */

/* ============================================================
   ATTIVITÀ — chi entra, cosa guarda, cosa compra.

   Solo utenti riconosciuti: dei visitatori anonimi qui non c'è niente, e non
   ci deve essere. Per quelli servono strumenti fatti apposta (Umami, Plausible)
   che non tengono dati personali e non appesantiscono questo database.

   Le domande a cui risponde: chi ha un accesso e non lo usa, cosa guardano
   senza comprare, e se il personale entra davvero.
   ============================================================ */
const PERIODI_ATT = [
  { id: "30", nome: "30 giorni" },
  { id: "90", nome: "3 mesi" },
  { id: "365", nome: "12 mesi" },
  { id: "tutto", nome: "Tutto" },
];

function estremiAtt(periodo) {
  if (periodo === "tutto") return { dal: null, al: null };
  const oggi = new Date();
  const da = new Date(oggi);
  da.setDate(da.getDate() - Number(periodo));
  const iso = (d) => d.toISOString().slice(0, 10);
  return { dal: iso(da), al: iso(oggi) };
}

const nAtt = (n) => new Intl.NumberFormat("it-IT").format(Number(n) || 0);

function Attivita({ setErr, apriCliente }) {
  const [periodo, setPeriodo] = useState("90");
  const [vista, setVista] = useState("clienti");
  const [d, setD] = useState(null);

  useEffect(() => {
    let vivo = true;
    getAttivita(estremiAtt(periodo))
      .then((x) => vivo && setD(x))
      .catch(() => setErr("Non riesco a leggere l'attività."));
    return () => { vivo = false; };
  }, [periodo, setErr]);

  if (!d) return <p className="adm-sub">Caricamento…</p>;
  const r = d.riepilogo;
  const maxG = Math.max(1, ...d.giorni.map((g) => g.visite));

  return (
    <React.Fragment>
      <div className="adm-filtri" style={{ marginBottom: "12px" }}>
        {PERIODI_ATT.map((p) => (
          <button key={p.id} className={`adm-btn mini ${periodo === p.id ? "" : "ghost"}`}
            onClick={() => setPeriodo(p.id)}>{p.nome}</button>
        ))}
      </div>

      <Spiega classe="adm-regola">
        Qui c'è solo chi ha fatto <b>l'accesso</b>: clienti dello Store e personale.
        Dei visitatori anonimi non teniamo nulla — nessun indirizzo IP, nessuna impronta
        del browser. Si registra un fatto, non una persona.
      </Spiega>

      <div className="dip-kpi-riga" style={{ marginBottom: "var(--space-5)" }}>
        <div className="dip-kpi forte">
          <span className="dip-kpi-eti">Clienti entrati</span>
          <b className="dip-kpi-val">{nAtt(r.clienti)}</b>
          <span className="dip-kpi-nota">su {nAtt(r.clienti_con_accesso)} con accesso</span>
        </div>
        <div className="dip-kpi">
          <span className="dip-kpi-eti">Dormienti</span>
          <b className="dip-kpi-val">{nAtt(r.dormienti)}</b>
          <span className="dip-kpi-nota">non entrano da oltre 60 giorni</span>
        </div>
        <div className="dip-kpi">
          <span className="dip-kpi-eti">Mai entrati</span>
          <b className="dip-kpi-val">{nAtt(r.mai_entrati)}</b>
          <span className="dip-kpi-nota">hanno le credenziali e non le usano</span>
        </div>
        <div className="dip-kpi">
          <span className="dip-kpi-eti">Prodotti guardati</span>
          <b className="dip-kpi-val">{nAtt(r.prodotti_visti)}</b>
          <span className="dip-kpi-nota">{nAtt(r.carrelli)} messi nel carrello</span>
        </div>
        <div className="dip-kpi">
          <span className="dip-kpi-eti">Proposte inviate</span>
          <b className="dip-kpi-val">{nAtt(r.ordini)}</b>
        </div>
        <div className="dip-kpi">
          <span className="dip-kpi-eti">Personale attivo</span>
          <b className="dip-kpi-val">{nAtt(r.dipendenti)}</b>
        </div>
      </div>

      {d.giorni.length > 0 && (
        <React.Fragment>
          <h2 className="adm-h2">Andamento</h2>
          <div className="dip-graf-box" style={{ marginBottom: "var(--space-5)" }}>
            <div style={{ display: "flex", alignItems: "flex-end", gap: "2px", height: "120px" }}>
              {d.giorni.map((g) => (
                <span key={g.giorno} title={`${g.giorno}: ${g.visite} visite · ${g.persone} persone`}
                  style={{
                    flex: 1, minWidth: 2, background: "var(--cra-red)",
                    height: `${Math.max(2, (g.visite / maxG) * 100)}%`,
                  }} />
              ))}
            </div>
            <p className="dip-legenda" style={{ marginTop: "8px" }}>
              <span>visite al giorno · dal {d.giorni[0]?.giorno} al {d.giorni.at(-1)?.giorno}</span>
            </p>
          </div>
        </React.Fragment>
      )}

      <div className="adm-filtri" style={{ marginBottom: "10px" }}>
        {[["clienti", `Clienti (${d.clienti.length})`],
          ["dormienti", `Da richiamare (${d.dormienti.length})`],
          ["prodotti", `Prodotti (${d.prodotti.length})`],
          ["dipendenti", `Personale (${d.dipendenti.length})`]].map(([k, v]) => (
          <button key={k} className={`adm-btn mini ${vista === k ? "" : "ghost"}`}
            onClick={() => setVista(k)}>{v}</button>
        ))}
      </div>

      {vista === "clienti" && (
        <TabellaAtt vuoto="Nessun cliente è entrato in questo periodo."
          righe={d.clienti} chiave="officina_id"
          colonne={[
            ["Cliente", (c) => <NomeCliente c={c} apri={apriCliente} />],
            ["Visite", (c) => nAtt(c.visite), true],
            ["Prodotti", (c) => nAtt(c.prodotti), true],
            ["Carrello", (c) => nAtt(c.carrelli), true],
            ["Proposte", (c) => nAtt(c.ordini_veri), true],
            ["Speso", (c) => formatEuro(c.speso), true],
            ["Ultima volta", (c) => <span className="adm-sub">{c.giorni_da_ultima === 0 ? "oggi" : `${c.giorni_da_ultima} gg fa`}</span>],
          ]} />
      )}

      {vista === "dormienti" && (
        <React.Fragment>
          <Spiega classe="adm-regola">
            Hanno le credenziali ma non entrano. È l'elenco su cui telefonare — prima
            non esisteva da nessuna parte.
          </Spiega>
          <TabellaAtt vuoto="Nessun cliente dormiente: entrano tutti."
            righe={d.dormienti} chiave="officina_id"
            colonne={[
              ["Cliente", (c) => <NomeCliente c={c} apri={apriCliente} />],
              ["Contatti", (c) => <span className="adm-sub">{c.email ?? "—"}{c.telefono ? ` · ${c.telefono}` : ""}</span>],
              ["Proposte fatte", (c) => nAtt(c.ordini), true],
              ["Ultima volta", (c) => (
                <span className={c.giorni == null ? "adm-sub" : undefined}>
                  {c.giorni == null ? "mai entrato" : `${c.giorni} giorni fa`}
                </span>
              )],
            ]} />
        </React.Fragment>
      )}

      {vista === "prodotti" && (
        <React.Fragment>
          <Spiega classe="adm-regola">
            <b>Guardati e non comprati</b>: il divario fra interesse e ordine. Un prodotto
            molto visto e poco messo nel carrello è un prezzo sbagliato o una scheda che non convince.
          </Spiega>
          <TabellaAtt vuoto="Nessun prodotto guardato in questo periodo."
            righe={d.prodotti} chiave="codice"
            colonne={[
              ["Prodotto", (p) => (
                <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                  <img src={p.immagine || PLACEHOLDER_IMG} alt="" width="34" height="34"
                    style={{ objectFit: "contain", background: "var(--surface-subtle, #f2f1ed)" }} />
                  <span>{p.nome ?? p.codice}<br /><span className="adm-sub">{p.codice}</span></span>
                </span>
              )],
              ["Visto", (p) => nAtt(p.visti), true],
              ["Da clienti", (p) => nAtt(p.clienti), true],
              ["Nel carrello", (p) => nAtt(p.nel_carrello), true],
              ["Pezzi ordinati", (p) => nAtt(p.ordinati), true],
              ["Conversione", (p) => (p.conversione == null ? "—" : `${p.conversione}%`), true],
            ]} />
        </React.Fragment>
      )}

      {vista === "dipendenti" && (
        <TabellaAtt vuoto="Nessun dato sul personale."
          righe={d.dipendenti} chiave="dipendente_id"
          colonne={[
            ["Persona", (x) => <span>{x.persona}<br /><span className="adm-sub">{x.ruolo} · {x.filiale ?? "nessuna filiale"}</span></span>],
            ["Giorni", (x) => nAtt(x.giorni), true],
            ["Eventi", (x) => nAtt(x.eventi), true],
            ["Schede lette", (x) => nAtt(x.schede_lette), true],
            ["Ultima presenza", (x) => <span className="adm-sub">{x.ultima_presenza ?? "mai"}</span>],
            ["Accesso", (x) => (
              <span className={`adm-badge ${x.ha_account ? "ok" : ""}`}>
                {x.ha_account ? "collegato" : "da invitare"}
              </span>
            )],
          ]} />
      )}
    </React.Fragment>
  );
}

/** Il nome del cliente porta alla sua scheda. */
function NomeCliente({ c, apri }) {
  return (
    <button type="button" className="adm-nome-cliente" onClick={() => apri(c.officina_id)}>
      {c.cliente}<br /><span className="adm-sub">{[c.codice, c.citta].filter(Boolean).join(" · ")}</span>
    </button>
  );
}

/** Tabella semplice: le colonne sono [intestazione, come si legge, numerica?]. */
function TabellaAtt({ righe, colonne, chiave, vuoto }) {
  if (!righe.length) return <p className="adm-vuoto">{vuoto}</p>;
  return (
    <div className="dip-tab-scroll">
      <table className="dip-tabella a-schede">
        <thead><tr>{colonne.map(([t, , num]) => (
          <th key={t} className={num ? "dip-num" : undefined}>{t}</th>
        ))}</tr></thead>
        <tbody>
          {righe.map((r) => (
            <tr key={r[chiave]}>
              {colonne.map(([t, leggi, num], i) => (
                <td key={t} className={num ? "dip-num" : undefined} data-etichetta={i ? t : undefined}>{leggi(r)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}


const Clienti = React.lazy(() => import("./clienti/index.jsx"));
const Negozio = React.lazy(() => import("./negozio/index.jsx"));

const { useEffect, useState } = React;

/* Il cancello sta in un componente suo, e il pannello in un altro.
 *
 * Non è pignoleria: prima le due uscite anticipate stavano in mezzo, con
 * ventitré hook dopo. Al primo disegno `loading` è vero e la funzione esce
 * subito, quindi quegli hook non vengono chiamati; appena l'accesso si
 * risolve vengono chiamati tutti. React conta gli hook a ogni disegno e
 * pretende lo stesso numero: ne trovava ventitré in più e si fermava.
 *
 * Succedeva solo ricaricando la pagina direttamente su #/admin, quando il
 * controllo dell'accesso finiva dopo il download del codice — una corsa,
 * cioè un difetto che si presenta a caso e a qualcun altro. Separando i due
 * componenti gli hook del pannello girano solo quando il cancello è già
 * passato: è la stessa condizione di prima, ma senza rami dentro. */
export function Admin({ onNavigate, tab = null }) {
  const { loading, isAdmin, isStaff, ruolo } = useAuth();
  /* I clienti stanno nell'area interna: chi arriva da un vecchio segnalibro
     viene portato là. Restano qui solo per chi quella pagina non ce l'ha — un
     amministratore che non è personale, o chi gestisce ma ha il modulo spento:
     il diritto di gestire i clienti non dipende da una voce di menu. */
  const gestisce = isAdmin || ruolo === "manager" || ruolo === "finanza";
  const schede = useSchede();
  const [pannello, cliente] = String(tab ?? "").split("/");
  const altrove = !loading && isStaff && gestisce && schede.some((s) => s.codice === "clienti") && (pannello === "officine" || !isAdmin);
  useEffect(() => {
    if (altrove) onNavigate(`interno/clienti${cliente ? `/${cliente}` : ""}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [altrove, cliente]);

  if (loading || altrove) {
    return <section className="adm-page"><div className="adm-wrap"><p className="adm-state">Caricamento…</p></div></section>;
  }
  if (!gestisce) {
    return (
      <section className="adm-page">
        <div className="adm-wrap">
          <div className="adm-state">
            <Icon name="shield-check" size={40} color="var(--cra-gold)" />
            <h1 className="adm-title" style={{ margin: "12px 0 6px" }}>Area riservata</h1>
            <p style={{ margin: 0 }}>Questa sezione è accessibile solo agli amministratori.</p>
            <button className="adm-btn" style={{ marginTop: "16px" }} onClick={() => onNavigate("home")}>Torna alla home</button>
          </div>
        </div>
      </section>
    );
  }

  return <PannelloAdmin onNavigate={onNavigate} tabUrl={tab} />;
}

/* Il pannello vero. Qui dentro `loading` è per forza finito e `isAdmin` per
   forza vero: se li ricontrollasse sarebbe un dubbio senza motivo. */
const PANNELLI = ["prodotti", "prezzi", "officine", "ordini", "attivita", "impostazioni", "personale"];
/** Le pagine del negozio online: «prezzi» è la tabella di tutti i prezzi, solo sul computer. */
const NEGOZIO = ["prodotti", "prezzi", "impostazioni"];
/** Il pannello da aprire: quello dell'indirizzo se esiste, altrimenti il primo. */
const pannelloBuono = (t, isAdmin) => (!isAdmin ? "officine" : PANNELLI.includes(t) ? t : "prodotti");
const RUOLI_BARRA = { admin: "Amministratore", manager: "Manager", finanza: "Finanza" };
const iniziali = (p) => `${(p?.nome ?? "")[0] ?? ""}${(p?.cognome ?? "")[0] ?? ""}`.toUpperCase() || "—";

function PannelloAdmin({ onNavigate, tabUrl }) {
  const { isAdmin, isStaff, dipendente, ruolo } = useAuth();
  const [pannello, secondo = null] = String(tabUrl ?? "").split("/");   // il cliente o il prodotto aperto
  const [tab, setTabStato] = useState(() => pannelloBuono(pannello, isAdmin));
  /* L'indirizzo segue il pannello (#/admin/ordini): il tasto Indietro torna
     dov'eri e la barra dell'area interna accende la voce giusta. */
  useEffect(() => { setTabStato(pannelloBuono(pannello, isAdmin)); }, [pannello, isAdmin]);
  const apriCliente = (id) => onNavigate(`admin/officine/${id}`);   // chi ha la pagina nell'area interna ci viene portato
  const schedeBarra = useSchede();
  const mobile = useSchermoPiccolo();
  const [err, setErr] = useState(null);

  // ordini
  const [orders, setOrders] = useState(null);
  const [openOrder, setOpenOrder] = useState(null);

  useEffect(() => {
    if (!isAdmin) return;
    getCraOrders().then(setOrders).catch(() => setErr("Errore di caricamento. Ricarica la pagina."));
  }, [isAdmin]);

  /* ---------- ordini ---------- */
  const onStato = async (id, stato) => {
    setOrders((prev) => prev?.map((o) => (o.id === id ? { ...o, stato } : o)) ?? prev);
    try { await updateOrderStato(id, stato); } catch { setErr("Aggiornamento stato non riuscito."); }
  };
  const exportCsv = () => {
    if (!orders?.length) return;
    downloadCsv(`proposte-cra-${new Date().toISOString().slice(0, 10)}.csv`, ordersToCsv(orders));
  };

  /* La stessa barra dell'area interna: per chi lavora è un'area sola. */
  const sezioni = sezioniVisibili(schedeBarra, { isAdmin, puoGestire: true });
  const qui = { pagina: "admin", codice: tab === "prezzi" ? "prodotti" : tab };
  const vaiVoce = (v) => onNavigate(rotta(v));

  return (
    <section className="adm-page">
      {mobile && (
        <BarraGiu sezioni={sezioni} qui={qui} vai={vaiVoce}
          vaiProfilo={isStaff ? () => onNavigate("interno/profilo") : null} />
      )}
      {/* La tabella di tutti i prezzi va da bordo a bordo: ha bisogno di tutto
          lo spazio. Le altre pagine restano entro 1580px per leggibilità. */}
      <div className="adm-wrap" style={tab === "prezzi" ? { "--adm-max": "none" } : undefined}>
        <TestataInterna sezioni={sezioni} qui={qui} vai={vaiVoce} mobile={mobile}
          persona={`${dipendente?.nome ?? ""} ${dipendente?.cognome ?? ""}`.trim() || "Amministratore"}
          sotto={RUOLI_BARRA[ruolo] ?? ""}
          faccia={isStaff ? <span className="nav-int-iniziali">{iniziali(dipendente)}</span> : null}
          vaiProfilo={() => onNavigate("interno/profilo")} />

        {isAdmin && tab === "ordini" && orders?.length > 0 && (
          <div className="nav-int-striscia">
            <button className="adm-btn ghost" onClick={exportCsv}><Icon name="download" size={15} /> Esporta CSV</button>
          </div>
        )}

        {err && <div className="adm-err" role="alert"><Icon name="alert-circle" size={15} /> {err}</div>}

        {/* ---------- NEGOZIO ONLINE: prodotti e prezzi, tabella, foglio e categorie ---------- */}
        {NEGOZIO.includes(tab) && (
          <React.Suspense fallback={<p className="adm-state">Caricamento…</p>}>
            <Negozio vista={tab} aperto={tab === "prodotti" ? secondo : null} onNavigate={onNavigate} setErr={setErr} />
          </React.Suspense>
        )}

        {/* ---------- CLIENTI, per chi gestisce ma non ha la pagina nell'area interna ---------- */}
        {tab === "officine" && (
          <React.Suspense fallback={<p className="adm-state">Caricamento…</p>}>
            <Clienti base="admin/officine" aperto={secondo} onNavigate={onNavigate} dipendente={dipendente} ruolo={ruolo} isAdmin={isAdmin}
              vaiA={isStaff ? (dove) => onNavigate("interno/" + dove) : undefined} />
          </React.Suspense>
        )}

        {/* ---------- ORDINI DAL NEGOZIO ---------- */}
        {tab === "ordini" && (
          !orders ? <p className="adm-state">Caricamento…</p> :
          orders.length === 0 ? <p className="adm-state">Nessuna proposta d'ordine ricevuta.</p> :
          orders.map((o) => {
            const isOpen = openOrder === o.id;
            return (
              <div key={o.id} className="adm-row">
                <div className="adm-row-head adm-prop">
                  <button type="button" className="adm-prop-apri" onClick={() => setOpenOrder(isOpen ? null : o.id)} aria-expanded={isOpen}>
                    <span className="adm-prop-chi">
                      <b>{o.officine?.ragione_sociale ?? "—"}</b>
                      <span className="adm-sub">
                        {o.numero}
                        {o.officine?.codice_cliente ? ` · cliente ${o.officine.codice_cliente}` : ""}
                        {" · "}{new Date(o.created_at).toLocaleDateString("it-IT")}
                      </span>
                    </span>
                    <Icon name={isOpen ? "chevron-down" : "chevron-right"} size={18} color="var(--text-muted, #5c6462)" />
                  </button>
                  <span className="adm-prop-totale">{formatEuro(o.totale_listino)}</span>
                  <select value={o.stato} onChange={(e) => onStato(o.id, e.target.value)} aria-label={`Stato della proposta ${o.numero}`} className="adm-prop-stato">
                    {ORDER_STATI.map((s) => <option key={s} value={s}>{statoLabel(s)}</option>)}
                  </select>
                </div>
                {isOpen && (
                  <div style={{ marginTop: "12px" }}>
                    {o.order_items.map((it) => (
                      <div key={it.id} className="adm-item">
                        <img className="adm-item-thumb" src={it.immagine || PLACEHOLDER_IMG} alt="" loading="lazy" />
                        <span style={{ flex: 1 }}>{it.nome}<br /><span className="adm-sub">{it.codice_l2f}</span></span>
                        <span>×{it.quantita}</span>
                        <span style={{ fontVariantNumeric: "tabular-nums" }}>{formatEuro(it.prezzo_unitario * it.quantita)}</span>
                      </div>
                    ))}
                    {o.note && <p className="adm-sub" style={{ marginTop: "10px" }}>Note: {o.note}</p>}
                    <p className="adm-sub adm-prop-contatti">
                      {o.officine?.telefono && <a href={`tel:${String(o.officine.telefono).replace(/\s+/g, "")}`}><Icon name="phone" size={14} /> {o.officine.telefono}</a>}
                      {o.officine?.email && <a href={`mailto:${o.officine.email}`}><Icon name="mail" size={14} /> {o.officine.email}</a>}
                      {o.officine?.citta && <span>{o.officine.citta}</span>}
                      {o.officine?.id && <button type="button" className="adm-btn ghost mini" onClick={() => apriCliente(o.officine.id)}><Icon name="building-2" size={14} /> Apri il cliente</button>}
                    </p>
                  </div>
                )}
              </div>
            );
          })
        )}
        {tab === "attivita" && <Attivita setErr={setErr} apriCliente={apriCliente} />}

        {tab === "personale" && <Personale setErr={setErr} />}
      </div>
    </section>
  );
}

