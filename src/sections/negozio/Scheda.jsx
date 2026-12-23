import React from "react";
import { Icon } from "../../components/Icon.jsx";
import {
  createProduct, updateProduct, deleteProduct, uploadProductImage, caricaSchedaProdotto,
  saveNettiBaseL2f, saveListinoPrezzi, removeListinoPrezziBulk, createListino, setListinoCategorie,
} from "../../lib/adminApi.js";
import { formatEuro, PLACEHOLDER_IMG, MAX_HERO, MAX_GRANDE } from "../../lib/craCatalog.js";
import {
  BASE, chiave, scriviCasella, pianoPrezzi, righeDelProdotto, valoreDi, leggiPrezzo,
  MODULO_VUOTO, moduloDi, campiDa, campiCambiati, problemaDel, MISURE, eL2f,
} from "./conti.js";
import { SceltaReparto } from "./Reparto.jsx";

const { useEffect, useMemo, useRef, useState } = React;

/* Chiavi suggerite per le caratteristiche: le stesse dei filtri del negozio. */
const CHIAVI = [
  "tecnologia", "ah", "spunto", "polo", "box", "dimensioni",
  "attacco", "kelvin", "canbus", "linea", "potenza", "voltaggio", "utilizzo",
  "gradazione", "categoria", "confezione",
];

const moduloNuovo = (bozza) => ({
  ...MODULO_VUOTO, attrs: [], attrsExtra: {},
  codice: bozza?.codice ?? "", nome: bozza?.nome ?? "", marchio: bozza ? "L2F" : "",
});

/** Il messaggio giusto per un salvataggio andato male. */
function perche(e, codice) {
  const msg = String(e?.message || "");
  if (msg.includes("duplicate")) return `Esiste già un prodotto con il codice «${codice}». Cercalo nell'elenco per modificarlo.`;
  if (msg.includes("su_l2f_solo_private_label")) return "Solo i prodotti a marchio L2F possono stare sul sito L2F.";
  return `Salvataggio non riuscito. Riprova tra poco${msg ? ` (${msg})` : ""}.`;
}

/** Un interruttore: si capisce da solo che vale «acceso / spento». */
export function Interruttore({ acceso, onCambia, titolo, spiega, disattivo = false }) {
  return (
    <label className={`ng-int ${disattivo ? "spento" : ""}`}>
      <input type="checkbox" role="switch" checked={acceso} disabled={disattivo} onChange={(e) => onCambia(e.target.checked)} />
      <span className="ng-int-segno" aria-hidden="true" />
      <span className="ng-int-testo"><b>{titolo}</b>{spiega && <span>{spiega}</span>}</span>
    </label>
  );
}

/* La scheda di un prodotto, o di uno nuovo. Dentro c'è tutto quello che lo
   riguarda, prezzi compresi, e si salva con un pulsante solo. L'unica cosa
   che si scrive subito è un PDF caricato: altrimenti il file resterebbe nel
   deposito senza nessun prodotto che lo richiama. */
export function Scheda({ prodotto, bozza, d, colonne, setSporco, chiudi, dopoSalvato, dopoEliminato, detto, vaiFoglio }) {
  const nuovo = !prodotto;
  const dalFoglio = !!prodotto?.fonte_listino;
  const [iniziale, setIniziale] = useState(() => (prodotto ? moduloDi(prodotto) : moduloNuovo(bozza)));
  const [m, setM] = useState(iniziale);
  const [prezzi, setPrezzi] = useState(() => (bozza?.prezzo != null && bozza.prezzo !== ""
    ? { [chiave(BASE, "prod", "nuovo")]: typeof bozza.prezzo === "number" ? String(bozza.prezzo).replace(".", ",") : String(bozza.prezzo) }
    : {}));
  const [busy, setBusy] = useState(false);
  const [male, setMale] = useState(null);
  const [foto, setFoto] = useState(false);
  const [pdf, setPdf] = useState(null);
  /* Contenitori creati da questa scheda per una categoria che non ne aveva:
     se il salvataggio si ferma a metà, il secondo tentativo riusa questi
     invece di crearne un altro. */
  const creati = useRef({});

  /* Riletto il catalogo dopo un salvataggio, la scheda riparte da lì. */
  const giro = useRef(d.giro);
  useEffect(() => {
    if (giro.current === d.giro || !prodotto) return;
    giro.current = d.giro;
    const nuovoIniziale = moduloDi(prodotto);
    setIniziale(nuovoIniziale); setM(nuovoIniziale); setPrezzi({});
  }, [d.giro, prodotto]);

  const sporco = JSON.stringify(m) !== JSON.stringify(iniziale) || Object.keys(prezzi).length > 0;
  useEffect(() => { setSporco(sporco); }, [sporco, setSporco]);
  useEffect(() => {
    if (!sporco) return undefined;
    const avvisa = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", avvisa);
    return () => window.removeEventListener("beforeunload", avvisa);
  }, [sporco]);
  useEffect(() => () => setSporco(false), [setSporco]);

  const cambia = (campo, valore) => { setM((x) => ({ ...x, [campo]: valore })); setMale(null); };
  const righe = nuovo ? [{ quale: "prod", id: "nuovo", base: null }] : righeDelProdotto(prodotto.id, d.righe);
  const unitaDi = (r) => (r.quale === "var" ? prodotto?.product_variants?.find((v) => v.id === r.id)?.unita_prezzo : null);
  const siScrive = !dalFoglio;

  /* ── salvare ─────────────────────────────────────────────────────── */
  const salva = async () => {
    if (busy) return;
    const problema = problemaDel(m, { fineDiPrima: prodotto?.cra_offerta_a ?? null });
    if (problema) { setMale(problema); return; }
    const { errori } = pianoPrezzi(prezzi);
    if (errori.length) {
      setMale(errori.some((e) => e.motivo.includes("base"))
        ? "Il prezzo base non può restare vuoto: scrivi un numero."
        : errori.length === 1 ? "Un prezzo non è valido: controlla la casella in rosso." : `${errori.length} prezzi non sono validi: controlla le caselle in rosso.`);
      return;
    }
    setBusy(true); setMale(null);
    const nome = m.nome.trim();
    let id = prodotto?.id ?? null;
    try {
      if (!id) id = await createProduct(campiDa(m));
      else {
        const campi = campiCambiati(m, iniziale);   // solo quello che è cambiato
        if (Object.keys(campi).length) await updateProduct(id, campi);
      }
    } catch (e) { setMale(perche(e, m.codice.trim())); setBusy(false); return; }
    if (!nuovo) setIniziale(m);   // il prodotto è scritto: «Annulla» non deve più riportare a prima

    try {
      for (const g of pianoPrezzi(prezzi, { idNuovo: id }).gruppi) {
        if (g.colId === BASE) { await saveNettiBaseL2f(g.quale, g.scrivi); continue; }
        const col = colonne.find((c) => c.id === g.colId);
        let lid = col?.listinoId ?? creati.current[g.colId]?.lid ?? null;
        if (!lid) {   // la categoria non ha ancora dove tenere i suoi prezzi: lo si crea e collega
          lid = await createListino({ nome: col?.nome ?? g.colId, priorita: 0 });
          creati.current[g.colId] = { lid, legato: false };
        }
        if (creati.current[g.colId]?.lid === lid && !creati.current[g.colId].legato) {
          await setListinoCategorie(lid, [g.colId]);
          creati.current[g.colId].legato = true;
        }
        if (g.scrivi.length) await saveListinoPrezzi(lid, g.quale, g.scrivi);
        if (g.togli.length) await removeListinoPrezziBulk(lid, g.quale, g.togli);
      }
    } catch {
      if (nuovo) await dopoSalvato(id, `«${nome}» è stato creato, ma i prezzi non si sono salvati: reinseriscili e premi «Salva».`, true);
      else setMale("Il prodotto è stato salvato, ma i prezzi no. Premi di nuovo «Salva».");
      setBusy(false);
      return;
    }
    /* «Salva» resta spento finché il catalogo non è riletto: un secondo clic
       su «Crea il prodotto» creerebbe un doppione. */
    await dopoSalvato(id, nuovo ? `«${nome}» è stato creato.` : "Salvato.", nuovo);
    setBusy(false);
  };

  const annulla = () => { if (nuovo) { chiudi(); return; } setM(iniziale); setPrezzi({}); setMale(null); };

  const elimina = async () => {
    const nome = prodotto.nome;
    const testo = `Vuoi eliminare «${nome}»? Sparirà dai due siti e non potrai recuperarlo.`
      + (dalFoglio ? "\n\nIl foglio non lo ricrea: al prossimo aggiornamento comparirà in «Nel foglio ma non nel catalogo»." : "");
    if (!window.confirm(testo)) return;
    try { await deleteProduct(prodotto.id); await dopoEliminato(nome); }
    catch { setMale("Eliminazione non riuscita. Riprova tra poco."); }
  };

  /* ── foto e PDF ──────────────────────────────────────────────────── */
  const caricaFoto = async (file) => {
    if (!file) return;
    setFoto(true); setMale(null);
    try { cambia("immagine", await uploadProductImage(file)); }
    catch { setMale("La foto non si è caricata. Riprova."); }
    finally { setFoto(false); }
  };
  const campoPdf = (genere) => (genere === "sicurezza" ? ["scheda_sicurezza", "scheda_sicurezza_url"] : ["scheda_tecnica", "scheda_tecnica_url"]);
  const caricaPdf = async (file, genere) => {
    if (!file) return;
    if (!m.nome.trim()) { setMale("Scrivi prima il nome del prodotto: serve per dare il nome al PDF."); return; }
    setPdf(genere); setMale(null);
    const [campo, colonna] = campoPdf(genere);
    try {
      const url = await caricaSchedaProdotto(file, m.nome, genere);
      setM((x) => ({ ...x, [campo]: url }));
      if (prodotto) {   // si attacca subito: niente file orfani se poi non si salva
        await updateProduct(prodotto.id, { [colonna]: url });
        setIniziale((x) => ({ ...x, [campo]: url }));
      }
    } catch (e) { setMale(String(e?.message || "Il PDF non si è caricato. Riprova.")); }
    finally { setPdf(null); }
  };
  const togliPdf = async (genere) => {
    const [campo, colonna] = campoPdf(genere);
    setM((x) => ({ ...x, [campo]: "" }));
    if (!prodotto) return;
    try { await updateProduct(prodotto.id, { [colonna]: null }); setIniziale((x) => ({ ...x, [campo]: "" })); }
    catch { setMale("Non riesco a scollegare il PDF. Riprova."); }
  };

  /* ── vetrina ─────────────────────────────────────────────────────── */
  const altre = useMemo(() => {
    const l = (d.prodotti ?? []).filter((p) => p.id !== prodotto?.id);
    return {
      vetrine: l.filter((p) => p.cra_taglia === "vetrina" || p.cra_taglia === "vetrina_xl").length,
      grandi: l.filter((p) => p.cra_taglia === "grande").length,
    };
  }, [d.prodotti, prodotto?.id]);
  const anteprima = useMemo(() => {
    const parti = [];
    const mis = MISURE.find((x) => x.v === m.cra_taglia);
    if (mis && mis.v !== "normale") parti.push(`Nel catalogo occupa il posto di ${mis.celle} prodotti.`);
    if (m.cra_offerta_a) {
      const fine = new Date(m.cra_offerta_a);
      const inizio = m.cra_offerta_da ? new Date(m.cra_offerta_da) : new Date();
      const ore = Math.max(0, Math.round((fine - inizio) / 3600e3));
      const g = Math.floor(ore / 24);
      const fmt = (x) => x.toLocaleString("it-IT", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
      parti.push(`Il conto alla rovescia resta attivo per ${g >= 1 ? `${g} giorn${g === 1 ? "o" : "i"} e ${ore % 24} ore` : `${ore} ore`}, dal ${fmt(inizio)} al ${fmt(fine)}.`);
      if (mis && mis.v !== "normale") parti.push("Quando finisce, la scheda torna normale da sola.");
    }
    return parti.join(" ");
  }, [m.cra_taglia, m.cra_offerta_da, m.cra_offerta_a]);
  const troppe = (m.cra_taglia === "vetrina" || m.cra_taglia === "vetrina_xl") && altre.vetrine >= MAX_HERO
    ? `Nel catalogo c'è già ${altre.vetrine === 1 ? "un'altra vetrina" : `${altre.vetrine} vetrine`}: se ne vede ${MAX_HERO === 1 ? "una sola" : MAX_HERO}, la prima nell'ordine del catalogo. Le altre compaiono normali, con la fascia dell'offerta.`
    : m.cra_taglia === "grande" && altre.grandi >= MAX_GRANDE
      ? `Ci sono già ${altre.grandi} schede grandi: il catalogo ne mostra al massimo ${MAX_GRANDE}.`
      : null;

  const offertaPiena = m.cra_offerta_da || m.cra_offerta_a || m.cra_offerta_prezzo || m.cra_offerta_etichetta;
  const titolo = m.nome.trim() || (nuovo ? "Nuovo prodotto" : prodotto.nome);

  return (
    <article className="ng-scheda" aria-labelledby="ng-titolo">
      <button type="button" className="ng-indietro" onClick={chiudi}><Icon name="chevron-left" size={18} /> Torna all'elenco</button>

      <header className="ng-testa">
        <img src={m.immagine || PLACEHOLDER_IMG} alt="" />
        <div>
          <h2 id="ng-titolo" className="ng-nome">{titolo}</h2>
          <p className="ng-meta">
            {m.codice && <span>{m.codice}</span>}
            <span>{nuovo ? "Nuovo prodotto, inserito a mano" : dalFoglio ? `Dal foglio dei listini · ${prodotto.fonte_listino}` : "Inserito a mano"}</span>
          </p>
        </div>
        {!nuovo && prodotto.attivo && prodotto.su_cra && (
          <a className="ng-link ng-vedi" href={`#/store/${encodeURIComponent(prodotto.codice)}`} target="_blank" rel="noopener noreferrer">
            <Icon name="external-link" size={16} /> Vedi nel negozio
          </a>
        )}
      </header>
      {detto && !sporco && <p className="ng-detto" role="status"><Icon name="check-circle-2" size={18} /> <span>{detto}</span></p>}

      {/* ── prezzi ── */}
      <section className="ng-blocco" aria-labelledby="ng-t-prezzi">
        <h3 id="ng-t-prezzi" className="ng-blocco-titolo"><Icon name="tag" size={18} /> Prezzi <span className="ng-piano">IVA esclusa</span></h3>
        {dalFoglio && (
          <p className="ng-nota">
            <Icon name="lock" size={16} />
            <span>Questi prezzi arrivano dal foglio «Listini L2F e acquisti», scheda {prodotto.fonte_listino}. Modificali lì,
              poi premi «Aggiorna dal foglio» in <button type="button" className="ng-link" onClick={vaiFoglio}>Foglio e categorie</button>.
              Per un prezzo dedicato a un solo cliente, vai nella sua scheda in Clienti.</span>
          </p>
        )}
        {!dalFoglio && colonne.length > 1 && (
          <p className="ng-aiuto">Se lasci vuota una categoria, quei clienti pagano il prezzo base.</p>
        )}
        {righe.length === 0 ? <p className="ng-aiuto">Questo prodotto non ha ancora un prezzo.</p> : (
          <div className="ng-prezzi">
            {righe.map((r) => {
              const litro = unitaDi(r) === "litro";
              return (
                <div key={`${r.quale}|${r.id}`} className="ng-prezzi-riga">
                  <p className="ng-prezzi-chi">
                    <b>{r.quale === "var" ? r.imballo : righe.length > 1 ? "Il prodotto" : "Prezzo"}</b>
                    {(r.quale === "var" || litro) && <span>{r.codice}{litro ? " · prezzo al litro" : ""}</span>}
                  </p>
                  <div className="ng-caselle">
                    {colonne.map((col) => {
                      const k = chiave(col.id, r.quale, r.id);
                      const orig = valoreDi(r, col, d.matrice);
                      const base = prezzi[chiave(BASE, r.quale, r.id)] ?? (r.base != null ? String(r.base) : "");
                      const mostrato = prezzi[k] ?? (orig != null ? String(orig).replace(".", ",") : "");
                      const errore = prezzi[k] !== undefined && prezzi[k] !== "" && Number.isNaN(leggiPrezzo(prezzi[k]));
                      return (
                        <label key={col.id} className={`ng-casella ${prezzi[k] !== undefined ? "cambiata" : ""} ${errore ? "errore" : ""}`}>
                          <span>{col.colore && <i style={{ background: col.colore }} aria-hidden="true" />}{col.nome}</span>
                          {siScrive ? (
                            <input type="text" inputMode="decimal" value={mostrato} autoComplete="off"
                              aria-label={r.quale === "var" ? `${col.nome}, ${r.imballo}` : col.nome}
                              placeholder={col.id === BASE ? "scrivi il prezzo" : base ? `come base (${base.replace(".", ",")})` : "come prezzo base"}
                              onChange={(e) => setPrezzi((x) => scriviCasella(x, k, e.target.value, orig))} />
                          ) : (
                            <output>{orig != null ? formatEuro(orig) : col.id === BASE ? "—" : <em>come prezzo base</em>}</output>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ── dove si vede ── */}
      <section className="ng-blocco" aria-labelledby="ng-t-dove">
        <h3 id="ng-t-dove" className="ng-blocco-titolo"><Icon name="store" size={18} /> Dove si vede</h3>
        <div className="ng-interruttori">
          <Interruttore acceso={m.attivo} onCambia={(v) => cambia("attivo", v)} titolo="Pubblicato"
            spiega={m.attivo ? "Si vede sui siti accesi qui sotto." : "Nascosto: non si vede su nessun sito."} />
          <Interruttore acceso={m.su_cra} onCambia={(v) => cambia("su_cra", v)} titolo="Sul CRA Store" spiega="Le officine lo trovano nel negozio." />
          <Interruttore acceso={eL2f(m.marchio) && m.su_l2f} onCambia={(v) => cambia("su_l2f", v)} titolo="Sul sito L2F"
            disattivo={!eL2f(m.marchio)}
            spiega={eL2f(m.marchio) ? "Compare nel catalogo del sito L2F." : "Solo per i prodotti a marchio L2F."} />
        </div>
      </section>

      {/* ── nome e descrizione ── */}
      <section className="ng-blocco" aria-labelledby="ng-t-nome">
        <h3 id="ng-t-nome" className="ng-blocco-titolo"><Icon name="pencil" size={18} /> Dati del prodotto</h3>
        <div className="ng-campi">
          <label className="ng-campo">
            <span>Codice</span>
            <input type="text" value={m.codice} onChange={(e) => cambia("codice", e.target.value)} readOnly={dalFoglio} placeholder="es. ACC-0001" />
            <small>{dalFoglio ? "Il codice collega il prodotto al foglio: non si può cambiare." : "Se lo stesso codice è nel foglio, dal prossimo aggiornamento i prezzi arrivano da lì."}</small>
          </label>
          <label className="ng-campo">
            <span>Marchio</span>
            <input type="text" list="ng-marchi" value={m.marchio} placeholder="es. TRW, Brembo, L2F"
              onChange={(e) => { const v = e.target.value; setM((x) => ({ ...x, marchio: v, su_l2f: eL2f(v) ? x.su_l2f : false })); setMale(null); }} />
            <datalist id="ng-marchi">
              {[...new Set((d.prodotti ?? []).map((p) => p.marchio).filter(Boolean))].sort().map((x) => <option key={x} value={x} />)}
            </datalist>
            <small>Scrivi L2F solo per i prodotti della linea L2F.</small>
          </label>
          <label className="ng-campo largo">
            <span>Nome</span>
            <input type="text" value={m.nome} onChange={(e) => cambia("nome", e.target.value)} placeholder="es. Compressore portatile 12 V" />
          </label>
          <div className="ng-campo largo">
            <span>Reparto</span>
            <SceltaReparto categorie={d.reparti} value={m.categoria} onChange={(id) => cambia("categoria", id ?? "")} />
          </div>
          <label className="ng-campo largo">
            <span>Descrizione</span>
            <textarea rows={4} value={m.descrizione} onChange={(e) => cambia("descrizione", e.target.value)}
              placeholder="Caratteristiche, compatibilità, cosa c'è nella confezione…" />
          </label>
          <label className="ng-campo largo">
            <span>Parole per la ricerca</span>
            <input type="text" value={m.tags} onChange={(e) => cambia("tags", e.target.value)} placeholder="es. h7, led, 6000k" />
            <small>Separate da una virgola. Chi le cerca nel negozio trova questo prodotto.</small>
          </label>
        </div>
      </section>

      {/* ── foto e schede ── */}
      <section className="ng-blocco" aria-labelledby="ng-t-foto">
        <h3 id="ng-t-foto" className="ng-blocco-titolo"><Icon name="image-plus" size={18} /> Foto e schede in PDF</h3>
        <div className="ng-foto">
          <img src={m.immagine || PLACEHOLDER_IMG} alt={m.immagine ? `Foto di ${titolo}` : ""} />
          <label className="adm-btn ghost">
            <Icon name="image-plus" size={16} /> {foto ? "Carico…" : m.immagine ? "Cambia la foto" : "Carica una foto"}
            <input type="file" accept="image/*" hidden disabled={foto} onChange={(e) => caricaFoto(e.target.files?.[0])} />
          </label>
        </div>
        <ul className="ng-pdf">
          {[["tecnica", "Scheda tecnica", "file-text", m.scheda_tecnica], ["sicurezza", "Scheda di sicurezza", "triangle-alert", m.scheda_sicurezza]].map(([genere, nome, icona, url]) => (
            <li key={genere}>
              <span className="ng-pdf-chi"><Icon name={icona} size={18} /> <b>{nome}</b> {url ? <a href={url} target="_blank" rel="noopener noreferrer">apri</a> : <em>non c'è</em>}</span>
              <span className="ng-tasti">
                <label className="adm-btn ghost">
                  {pdf === genere ? "Carico…" : url ? "Cambia" : "Carica il PDF"}
                  <input type="file" accept="application/pdf" hidden disabled={!!pdf} onChange={(e) => caricaPdf(e.target.files?.[0], genere)} />
                </label>
                {url && <button type="button" className="adm-btn ghost" onClick={() => togliPdf(genere)} aria-label={`Scollega la ${nome.toLowerCase()}`}><Icon name="x" size={16} /> Scollega</button>}
              </span>
            </li>
          ))}
        </ul>
        <p className="ng-aiuto">Il PDF viene collegato subito, senza premere «Salva», e prende il nome del prodotto. Scollegarlo non lo elimina dall'archivio.</p>
      </section>

      {/* ── vetrina ── */}
      <section className="ng-blocco" aria-labelledby="ng-t-vetrina">
        <h3 id="ng-t-vetrina" className="ng-blocco-titolo"><Icon name="megaphone" size={18} /> Vetrina e offerta sul CRA Store</h3>
        <div className="ng-campi">
          <label className="ng-campo">
            <span>Spazio nel catalogo</span>
            <select value={m.cra_taglia} onChange={(e) => cambia("cra_taglia", e.target.value)}>
              {MISURE.map((x) => <option key={x.v} value={x.v}>{x.label}</option>)}
            </select>
            <small>Vale solo nel catalogo completo, senza ricerche né filtri. I prodotti più grandi vanno in cima.</small>
          </label>
        </div>
        <fieldset className="ng-offerta">
          <legend>Offerta a tempo <em>(se vuoi)</em></legend>
          <div className="ng-campi">
            <label className="ng-campo">
              <span>Inizio</span>
              <input type="datetime-local" value={m.cra_offerta_da} onChange={(e) => cambia("cra_offerta_da", e.target.value)} />
              <small>Se vuoto, parte subito.</small>
            </label>
            <label className="ng-campo">
              <span>Fine</span>
              <input type="datetime-local" value={m.cra_offerta_a} onChange={(e) => cambia("cra_offerta_a", e.target.value)} />
              <small>Mostra il conto alla rovescia.</small>
            </label>
            <label className="ng-campo">
              <span>Scritta sulla fascia</span>
              <input type="text" maxLength={24} value={m.cra_offerta_etichetta} onChange={(e) => cambia("cra_offerta_etichetta", e.target.value)} placeholder="Offerta di agosto" />
              <small>Se vuota: «Offerta a tempo».</small>
            </label>
          </div>
          {offertaPiena && (
            <button type="button" className="adm-btn ghost ng-togli-offerta"
              onClick={() => setM((x) => ({ ...x, cra_offerta_da: "", cra_offerta_a: "", cra_offerta_prezzo: "", cra_offerta_etichetta: "" }))}>
              <Icon name="x" size={16} /> Togli l'offerta
            </button>
          )}
        </fieldset>
        {anteprima && <p className="ng-aiuto">{anteprima}</p>}
        {troppe && <p className="ng-nota giallo"><Icon name="alert-circle" size={16} /> <span>{troppe}</span></p>}
        {m.cra_taglia === "vetrina_xl" && (
          <p className="ng-nota giallo"><Icon name="alert-circle" size={16} /> <span>La vetrina grandissima riempie quasi tutto lo schermo: chi apre il catalogo vede un prodotto solo. Meglio per poco tempo, con il conto alla rovescia.</span></p>
        )}
      </section>

      {/* ── caratteristiche ── */}
      <details className="ng-blocco ng-caratteristiche">
        <summary className="ng-blocco-titolo"><Icon name="search" size={18} /> Caratteristiche per i filtri {m.attrs.length > 0 && <span className="ng-conta">{m.attrs.length}</span>}</summary>
        <p className="ng-aiuto">Es. «ah = 60» o «attacco = H7»: creano i filtri del negozio e la tabella nella scheda del prodotto.</p>
        <datalist id="ng-chiavi">{CHIAVI.map((k) => <option key={k} value={k} />)}</datalist>
        <div className="ng-attr">
          {m.attrs.map((r, i) => (
            <div key={i} className="ng-attr-riga">
              <input type="text" list="ng-chiavi" value={r.k} placeholder="nome (es. ah)" aria-label={`Caratteristica ${i + 1}: nome`}
                onChange={(e) => cambia("attrs", m.attrs.map((x, j) => (j === i ? { ...x, k: e.target.value } : x)))} />
              <input type="text" value={r.v} placeholder="valore (es. 60)" aria-label={`Caratteristica ${i + 1}: valore`}
                onChange={(e) => cambia("attrs", m.attrs.map((x, j) => (j === i ? { ...x, v: e.target.value } : x)))} />
              <button type="button" className="adm-btn ghost" aria-label={`Togli la caratteristica ${r.k || i + 1}`}
                onClick={() => cambia("attrs", m.attrs.filter((_, j) => j !== i))}><Icon name="trash-2" size={16} /></button>
            </div>
          ))}
          <button type="button" className="adm-btn ghost" onClick={() => cambia("attrs", [...m.attrs, { k: "", v: "" }])}>
            <Icon name="plus" size={16} /> Aggiungi una caratteristica
          </button>
        </div>
      </details>

      {!nuovo && (
        <section className="ng-blocco ng-pericolo" aria-labelledby="ng-t-elimina">
          <h3 id="ng-t-elimina" className="ng-blocco-titolo">Eliminare il prodotto</h3>
          <p className="ng-aiuto">Per nasconderlo per un po' basta spegnere «Pubblicato». Eliminarlo invece è definitivo.</p>
          <button type="button" className="adm-btn ghost ng-elimina" onClick={elimina}><Icon name="trash-2" size={16} /> Elimina il prodotto</button>
        </section>
      )}

      {/* ── salva: sempre a portata ── */}
      <div className={`ng-salva ${sporco ? "sporco" : ""}`}>
        {male ? <p className="ng-salva-detto male" role="alert"><Icon name="alert-circle" size={18} /> <span>{male}</span></p>
          : <p className="ng-salva-detto" aria-live="polite">{sporco ? "Ci sono modifiche da salvare." : nuovo ? "Scrivi almeno codice, marchio e nome." : "Tutto salvato."}</p>}
        <div className="ng-tasti">
          {(sporco || nuovo) && <button type="button" className="adm-btn ghost" onClick={annulla} disabled={busy}>Annulla</button>}
          <button type="button" className="adm-btn rosso" onClick={salva} disabled={busy || !sporco}>
            <Icon name="save" size={16} /> {busy ? "Salvo…" : nuovo ? "Crea il prodotto" : "Salva"}
          </button>
        </div>
      </div>
    </article>
  );
}
