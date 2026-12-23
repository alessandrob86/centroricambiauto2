import React from "react";
import { motion, AnimatePresence, useReducedMotion, useIsPresent } from "framer-motion";
import { Icon } from "../../components/Icon.jsx";
import { useAuth } from "../../lib/auth.jsx";
import { useCart } from "../../lib/cart.jsx";
import { formatEuro, prezzoVisibile, PLACEHOLDER_IMG, getCatalog, rigaProposta, prezzoFormato } from "../../lib/craCatalog.js";
import { submitOrder, getMyOrders, statoLabel } from "../../lib/craOrders.js";
import { Quantita } from "./Quantita.jsx";

const { useEffect, useRef, useState } = React;

/* Per chi non riesce a mandarla: a chi telefonare o scrivere, toccabile. */
const TELEFONO = "+39 081 281732";
const EMAIL = "ordini@centroricambiautosrl.it";
const dataIt = (s) => new Date(s).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" });
const TOLTO_DURA = 15000;

/** Il prezzo di oggi di ogni riga, dal catalogo: { chiave della riga → prezzo }. */
function prezziDiOggi(prodotti) {
  const m = new Map();
  for (const p of prodotti) {
    if (p.conVarianti) for (const v of p.varianti) m.set(v.id, prezzoFormato(v).prezzo);
    else m.set(p.id, p.prezzo);
  }
  return m;
}

/** La riga di catalogo di una riga di proposta già mandata. Prima per numero di
 *  prodotto e formato; se mancano (proposte vecchie), per codice. Un prodotto che
 *  oggi ha i formati, senza sapere quale, non si indovina. */
function trovaInCatalogo(prodotti, r) {
  if (r.variant_id) {
    const p = prodotti.find((x) => x.varianti.some((v) => v.id === r.variant_id));
    if (p) return { p, v: p.varianti.find((v) => v.id === r.variant_id) };
  }
  if (r.product_id && !r.variant_id) {
    const p = prodotti.find((x) => x.id === r.product_id);
    if (p) return p.conVarianti ? null : { p, v: null };
  }
  if (r.codice_l2f) {
    for (const p of prodotti) {
      const v = p.varianti.find((x) => x.codice === r.codice_l2f);
      if (v) return { p, v };
      if (p.codice === r.codice_l2f && !p.conVarianti) return { p, v: null };
    }
  }
  return null;
}

/* Il pannello della proposta d'ordine. Due schede: quella da mandare e quelle
   già mandate, da cui si può rimettere tutto nella proposta in un tocco. */
export function Proposta({ onNavigate }) {
  const { items, totale, count, setQty, remove, clear, isOpen, close, ivaIncl, setIvaIncl, tolto, rimetti, add, aggiornaPrezzi, dimenticaUltimo } = useCart();
  const { session, officina, isActive, puoProporre, isStaff } = useAuth();
  const [scheda, setScheda] = useState("ora");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(null);
  const [err, setErr] = useState(false);
  const [avviso, setAvviso] = useState(null);
  const [, setOra] = useState(0);
  const reduce = useReducedMotion();
  const pannello = useRef(null);
  const daDove = useRef(null);

  /* Aperto: il fuoco entra, la pagina dietro sta ferma, il tasto Indietro del
     telefono lo chiude invece di lasciare il negozio. Chiuso: il fuoco torna
     dove era. */
  useEffect(() => {
    if (!isOpen) return undefined;
    daDove.current = document.activeElement;
    const tieni = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.history.pushState({ proposta: true }, "");
    // Si chiude solo se si è davvero usciti dal pannello: il «torna indietro»
    // di una chiusura appena fatta può arrivare tardi, a pannello già riaperto.
    const indietro = () => { if (!window.history.state?.proposta) close(); };
    window.addEventListener("popstate", indietro);
    const tasti = (e) => {
      if (e.key === "Escape") { close(); return; }
      if (e.key !== "Tab" || !pannello.current) return;
      const f = [...pannello.current.querySelectorAll("button, a[href], input, textarea, select")].filter((x) => !x.disabled && x.offsetParent);
      if (!f.length) return;
      if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === pannello.current)) { e.preventDefault(); f.at(-1).focus(); }
      else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
    };
    window.addEventListener("keydown", tasti);
    setTimeout(() => pannello.current?.focus(), 50);
    return () => {
      document.body.style.overflow = tieni;
      window.removeEventListener("popstate", indietro);
      window.removeEventListener("keydown", tasti);
      if (window.history.state?.proposta) window.history.back();
      const torna = daDove.current;
      setTimeout(() => { if (torna && document.contains(torna)) torna.focus?.({ preventScroll: true }); }, 0);
    };
  }, [isOpen, close]);

  /* Chiudendo si riparte puliti: un «inviata» vecchio non deve coprire la
     proposta nuova. Aprendo, i prezzi si riallineano al catalogo di oggi:
     un'offerta finita o un listino cambiato non restano nel totale. */
  useEffect(() => {
    if (!isOpen) { setScheda("ora"); setErr(false); setAvviso(null); setSent(null); return undefined; }
    let vivo = true;
    if (items.length) getCatalog().then((d) => vivo && aggiornaPrezzi(prezziDiOggi(d.prodotti))).catch(() => {});
    return () => { vivo = false; };
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (items.length) setSent(null); }, [items.length]);

  /* «Tolto … Rimetti» resta per un po', poi sparisce da solo. */
  const tolta = tolto && Date.now() - tolto.quando < TOLTO_DURA ? tolto : null;
  useEffect(() => {
    if (!tolta) return undefined;
    const t = setTimeout(() => setOra((n) => n + 1), TOLTO_DURA - (Date.now() - tolta.quando) + 50);
    return () => clearTimeout(t);
  }, [tolta]);

  const invia = async () => {
    setErr(false); setBusy(true);
    try {
      const order = await submitOrder({ officinaId: officina.id, items, note, totale });
      setSent(order); clear(); setNote("");
    } catch { setErr(true); }
    finally { setBusy(false); }
  };

  const senzaPrezzo = items.some((it) => it.prezzo == null);
  const euro = (n) => formatEuro(prezzoVisibile(n, ivaIncl));

  let piede;
  if (sent) {
    piede = (
      <div className="store-prop-fatta">
        <Icon name="check-circle-2" size={36} />
        <b>Proposta {sent.numero} inviata</b>
        <p>Ti confermiamo disponibilità e tempi per email.</p>
        <button type="button" className="store-btn" onClick={() => { setSent(null); close(); }}>Torna al catalogo</button>
      </div>
    );
  } else if (items.length === 0) {
    piede = <p className="store-prop-nota">La proposta è vuota: aggiungi gli articoli dal catalogo.</p>;
  } else if (!session) {
    piede = (
      <button type="button" className="store-btn" onClick={() => { close(); onNavigate("login"); }}>
        <Icon name="log-in" size={16} /> Accedi per mandarla
      </button>
    );
  } else if (isStaff && !puoProporre) {
    piede = <p className="store-prop-nota">Stai solo consultando: per un cliente manda la proposta dall'area interna («Materiale e promozioni»).</p>;
  } else if (!isActive) {
    piede = <p className="store-prop-nota">Il tuo profilo non è ancora abilitato: ti avvisiamo per email appena è attivo.</p>;
  } else {
    piede = (
      <React.Fragment>
        {err && (
          <p className="store-prop-errore" role="alert">
            <Icon name="alert-circle" size={16} />
            <span>La proposta non è partita, ma gli articoli restano qui. Riprova tra poco, chiamaci al <a href={`tel:${TELEFONO.replace(/\s/g, "")}`}>{TELEFONO}</a> o scrivi a <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.</span>
          </p>
        )}
        <label className="store-prop-note">
          <span>Note <em>(se vuoi)</em></span>
          <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Riferimenti, urgenze, sede di ritiro…" />
        </label>
        <button type="button" className="store-btn rosso" disabled={busy} onClick={invia}>
          {busy ? "Invio…" : "Manda la proposta"} {!busy && <Icon name="arrow-right" size={16} />}
        </button>
        <p className="store-prop-nota piccola">Non paghi online: ti confermiamo disponibilità e tempi.</p>
      </React.Fragment>
    );
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <Strato key="proposta">
          <motion.div className="store-prop-velo" onClick={close} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} />
          <motion.aside ref={pannello} tabIndex={-1} className="store-prop"
            initial={reduce ? { opacity: 0 } : { x: "100%" }} animate={reduce ? { opacity: 1 } : { x: 0 }} exit={reduce ? { opacity: 0 } : { x: "100%" }}
            transition={reduce ? { duration: 0.2 } : { type: "spring", stiffness: 400, damping: 40 }}>
            <header className="store-prop-testa">
              <b><Icon name="shopping-cart" size={17} /> La tua proposta</b>
              <button type="button" onClick={close} aria-label="Chiudi la proposta"><Icon name="x" size={22} /></button>
            </header>
            {puoProporre && (
              <div className="store-prop-schede" role="tablist" aria-label="Proposte">
                <button type="button" role="tab" id="prop-tab-ora" aria-controls="prop-pan" aria-selected={scheda === "ora"} onClick={() => setScheda("ora")}>
                  Da mandare{count ? ` (${count === 1 ? "1 pezzo" : `${count} pezzi`})` : ""}
                </button>
                <button type="button" role="tab" id="prop-tab-prima" aria-controls="prop-pan" aria-selected={scheda === "prima"} onClick={() => setScheda("prima")}>Già mandate</button>
              </div>
            )}

            <div id="prop-pan" role={puoProporre ? "tabpanel" : undefined} aria-labelledby={puoProporre ? (scheda === "ora" ? "prop-tab-ora" : "prop-tab-prima") : undefined} className="store-prop-corpo">
              {scheda === "prima" ? (
                <GiaMandate add={add} onRimesse={(testo) => { dimenticaUltimo(); setAvviso(testo); setScheda("ora"); }} />
              ) : (
                <React.Fragment>
                  <div className="store-prop-righe">
                    {avviso && <p className="store-prop-avviso" role="status"><Icon name="check-circle-2" size={16} /> <span>{avviso}</span></p>}
                    {tolta && (
                      <p className="store-prop-tolto" role="status">
                        <span>Tolto: {tolta.item.nome}</span>
                        <button type="button" onClick={rimetti}>Rimetti</button>
                      </p>
                    )}
                    {items.map((it) => (
                      <div key={it.key} className="store-prop-riga">
                        <img src={it.immagine || PLACEHOLDER_IMG} alt="" />
                        <div className="store-prop-chi">
                          <b>{it.nome}</b>
                          <span>{it.codice} · {it.prezzo == null ? "prezzo su richiesta" : `${euro(it.prezzo)}${it.unita === "/L" ? " al litro" : " l'uno"}`}</span>
                        </div>
                        <div className="store-prop-azioni">
                          <Quantita valore={it.quantita} onCambia={(n) => setQty(it.key, n)} di={it.nome} />
                          <b className="store-prop-tot">{it.prezzo == null ? "su richiesta" : euro(it.prezzo * it.quantita)}</b>
                          <button type="button" className="store-prop-togli" onClick={() => remove(it.key)} aria-label={`Togli ${it.nome}`}>
                            <Icon name="trash-2" size={18} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <footer className="store-prop-piede">
                    {items.length > 0 && !sent && (
                      <div className="store-prop-totale">
                        <span>Totale indicativo</span>
                        <b>{euro(totale)}</b>
                        {senzaPrezzo && <small>Alcuni articoli non hanno ancora un prezzo: te lo confermiamo noi.</small>}
                        <div className="store-iva2" role="group" aria-label="Prezzi">
                          <button type="button" aria-pressed={!ivaIncl} onClick={() => setIvaIncl(false)}>Senza IVA</button>
                          <button type="button" aria-pressed={ivaIncl} onClick={() => setIvaIncl(true)}>Con IVA</button>
                        </div>
                      </div>
                    )}
                    {piede}
                  </footer>
                </React.Fragment>
              )}
            </div>
          </motion.aside>
        </Strato>
      )}
    </AnimatePresence>
  );
}

/* Il livello sopra la pagina. Mentre svanisce non prende più i tocchi: chi
   chiude e tocca subito un prodotto lo deve prendere, non toccare il velo. */
function Strato({ children }) {
  const presente = useIsPresent();
  return (
    <div role="dialog" aria-modal="true" aria-label="La tua proposta d'ordine" className="store-prop-velo-fuori"
      style={presente ? undefined : { pointerEvents: "none" }}>
      {children}
    </div>
  );
}

/* Le proposte già mandate. «Rimetti nella proposta» ricopia le righe ai prezzi
   di oggi: un articolo che nel frattempo è uscito dal catalogo si salta, e lo
   si dice. */
function GiaMandate({ onRimesse, add }) {
  const { ivaIncl } = useCart();
  const [ordini, setOrdini] = useState(null);
  const [guasto, setGuasto] = useState(false);
  const [aperto, setAperto] = useState(null);
  const [detto, setDetto] = useState(null);
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    let vivo = true;
    getMyOrders().then((o) => vivo && setOrdini(o.slice(0, 20))).catch(() => vivo && setGuasto(true));
    return () => { vivo = false; };
  }, []);

  const rimetti = async (o) => {
    setBusy(o.id); setDetto(null);
    try {
      const { prodotti } = await getCatalog();
      let messe = 0, saltate = 0;
      for (const r of o.order_items ?? []) {
        const trovato = trovaInCatalogo(prodotti, r);
        if (!trovato) { saltate += 1; continue; }
        add(rigaProposta(trovato.p, trovato.v, r.quantita));
        messe += 1;
      }
      if (!messe) { setDetto("Nessuno di questi articoli è più a catalogo."); return; }
      onRimesse(`Rimesse ${messe === 1 ? "1 riga" : `${messe} righe`} della ${o.numero}, ai prezzi di oggi.`
        + (saltate ? ` ${saltate === 1 ? "Una non c'è più" : `${saltate} non ci sono più`} a catalogo.` : ""));
    } catch {
      setDetto("Non riesco a leggere il catalogo. Riprova tra poco.");
    } finally { setBusy(null); }
  };

  if (guasto) return <p className="store-prop-nota largo">Non riesco a leggere le proposte già mandate. Riprova tra poco.</p>;
  if (!ordini) return <p className="store-prop-nota largo">Carico…</p>;
  if (!ordini.length) return <p className="store-prop-nota largo">Non hai ancora mandato proposte da qui.</p>;
  return (
    <div className="store-prop-righe">
      {detto && <p className="store-prop-errore" role="alert"><Icon name="alert-circle" size={16} /> <span>{detto}</span></p>}
      {ordini.map((o) => (
        <div key={o.id} className="store-prop-ordine">
          <button type="button" className="store-prop-ordine-testa" aria-expanded={aperto === o.id} onClick={() => setAperto(aperto === o.id ? null : o.id)}>
            <span><b>{o.numero}</b><span>{dataIt(o.created_at)} · {(o.order_items ?? []).length} righe · <i className={`store-stato ${o.stato}`}>{statoLabel(o.stato)}</i></span></span>
            <b>{formatEuro(prezzoVisibile(o.totale_listino, ivaIncl))}</b>
            <Icon name={aperto === o.id ? "chevron-up" : "chevron-down"} size={18} />
          </button>
          {aperto === o.id && (
            <ul className="store-prop-ordine-righe">
              {(o.order_items ?? []).map((r) => <li key={r.id}><span>{r.quantita} × {r.nome}</span><span>{r.codice_l2f}</span></li>)}
            </ul>
          )}
          <button type="button" className="store-btn chiaro" disabled={busy === o.id} onClick={() => rimetti(o)} aria-label={`Rimetti nella proposta la ${o.numero}`}>
            <Icon name="refresh-cw" size={16} /> {busy === o.id ? "Un attimo…" : "Rimetti nella proposta"}
          </button>
        </div>
      ))}
    </div>
  );
}
