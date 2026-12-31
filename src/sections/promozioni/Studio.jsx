import React from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../components/Icon.jsx";
import { useAuth } from "../../lib/auth.jsx";
import { caricaFile } from "../../lib/internoApi.js";
import { MARCHI, LOGHI } from "../../lib/marchi.js";
import { CAMPAGNE, STELLA, campagnaDi, scrittaDi } from "./campagne.js";
import { FORMATI } from "./formati.js";
import { disegna, file as creaFile, marchioDi, perChatGPT, piccola, raccogli } from "./disegno.js";
import { MODI, STANDARD, buona, chiaveDi, daRiga, daSalvare, etichettaDi, partenza, pezziPrezzo, testiDi } from "./conti.js";
import * as api from "./api.js";
import { Attesa, Figura, Modi, Proposte } from "./Proposte.jsx";
import { Regole } from "./Regole.jsx";
import "./stile.css";

/* «Crea l'immagine»: una finestra a tutto schermo. Da una parte l'immagine, dall'altra
   le domande. Mentre si scrive si vede l'immagine standard, fatta dal sito e gratis: si
   può salvare così, oppure ChatGPT ne prepara fino a tre versioni (la standard abbellita,
   con un altro sfondo, inventata da capo). Se ne sceglie una: la si salva, e le altre si
   cancellano, o se ne fanno fare altre tre in quello stile. */

const { useCallback, useEffect, useMemo, useRef, useState } = React;
const Segno = ({ di, size = 24 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {di.map((d) => <path key={d} d={d} />)}
  </svg>
);
const CON_LOGO = MARCHI.filter((m) => LOGHI[m.slug]);
const UNITA = ["al pezzo", "la coppia", "al kit", "al litro", "al fusto", "al cartone", "alla confezione"];
const STILI = [["sorpresa", "Sorprendimi", "Un'idea diversa ogni volta"], ["spettacolare", "Più creativo", "Una scena inventata, da film"], ["astratto", "Forme e colori", "Carta, vetro, metallo, luce"], ["ambiente", "Un luogo vero", "Dove si usa il prodotto"]];
const MAX_MARCHI = 3;

/** Dal prodotto del catalogo al suo logo, se ce l'abbiamo. */
const logoDelMarchio = (nome) => { const n = (nome ?? "").trim().toLowerCase(); return n ? CON_LOGO.find((m) => m.name.toLowerCase() === n)?.slug ?? null : null; };

function Campo({ nome, nota, children, largo }) {
  return <label className={`pi-campo ${largo ? "largo" : ""}`}><span>{nome}</span>{children}{nota && <em>{nota}</em>}</label>;
}
/* ── il prodotto: si cerca nel catalogo o si carica la foto, anche scattata adesso ── */
function Prodotto({ d, cambia, setErr }) {
  const [trovati, setTrovati] = useState([]), [cerca, setCerca] = useState(false), [carico, setCarico] = useState(false);
  const scelto = !!d.prodotto_id, conFoto = !!(d.foto || d.foto_catalogo);
  useEffect(() => {
    if (!cerca || d.articolo.trim().length < 2) { setTrovati([]); return undefined; }
    let vivo = true;
    const t = setTimeout(() => api.cercaArticoli(d.articolo).then((x) => { if (vivo) setTrovati(x); }).catch(() => { if (vivo) setTrovati([]); }), 250);
    return () => { vivo = false; clearTimeout(t); };
  }, [d.articolo, cerca]);

  const prendi = (p) => {
    const logo = logoDelMarchio(p.marchio);
    setCerca(false); setTrovati([]);
    cambia((x) => ({ articolo: p.nome, prodotto_id: p.id, foto_catalogo: p.immagine ?? null, foto: null, titolo: x.titolo.trim() ? x.titolo : p.nome,
      marchi: logo && !x.marchi.includes(logo) ? [logo, ...x.marchi].slice(0, MAX_MARCHI) : x.marchi }));
  };
  const carica = async (f) => {
    if (!f) return; setCarico(true); setErr(null);
    try { const via = await caricaFile(await api.rimpicciolisci(f), "immagini"); cambia({ foto: via, prodotto_id: null, foto_catalogo: null }); }
    catch (e) { setErr(/foto/i.test(e?.message ?? "") ? e.message : "Non riesco a caricare la foto: riprova."); }
    finally { setCarico(false); }
  };

  return (
    <section className="pi-parte">
      <h3>Il prodotto</h3>
      <Campo nome="Cercalo nel catalogo, o scrivi cos'è" largo>
        <input type="text" value={d.articolo} placeholder="Per esempio: batteria 100 Ah" maxLength={160} autoComplete="off"
          onChange={(e) => { setCerca(true); cambia({ articolo: e.target.value, ...(scelto ? { prodotto_id: null, foto_catalogo: null } : {}) }); }} />
      </Campo>
      {trovati.length > 0 && (
        <ul className="pi-trovati" aria-label="Articoli del catalogo">
          {trovati.map((p) => (
            <li key={p.id}><button type="button" onClick={() => prendi(p)}>
              <span className="pi-mini">{p.immagine ? <Figura url={p.immagine} /> : <Icon name="package-search" size={20} />}</span>
              <span><b>{p.nome}</b><span>{[p.codice_l2f, p.marchio].filter(Boolean).join(" · ")}</span></span>
            </button></li>
          ))}
        </ul>
      )}
      <div className="pi-foto">
        {conFoto && <span className="pi-mini grande"><Figura via={d.foto} url={d.foto_catalogo} alt="La foto del prodotto" /></span>}
        <div>
          <label className="adm-btn ghost pi-file"><Icon name="image-plus" size={18} /> {carico ? "Carico…" : conFoto ? "Cambia la foto" : "Carica la foto del prodotto"}
            <input type="file" accept="image/*" title="Scegli una foto" disabled={carico} onChange={(e) => { carica(e.target.files?.[0]); e.target.value = ""; }} /></label>
          {conFoto && <button type="button" className="adm-btn ghost" onClick={() => cambia({ foto: null, foto_catalogo: null, prodotto_id: null })}><Icon name="x" size={18} /> Togli la foto</button>}
        </div>
      </div>
      <p className="pi-nota">{conFoto ? "Lo sfondo della foto lo toglie ChatGPT. Il prodotto deve restare uguale al vero: controllalo." : "Va bene anche scattata col telefono: lo sfondo lo toglie ChatGPT. Senza foto il prodotto se lo inventa."}</p>
    </section>
  );
}

function Loghi({ d, cambia }) {
  const [q, setQ] = useState(""); const pieno = d.marchi.length >= MAX_MARCHI;
  const gira = (slug) => cambia((x) => ({ marchi: x.marchi.includes(slug) ? x.marchi.filter((y) => y !== slug) : [...x.marchi, slug].slice(0, MAX_MARCHI) }));
  const viste = CON_LOGO.filter((m) => m.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <section className="pi-parte">
      <h3>Loghi dei marchi</h3>
      <p className="pi-nota">Il logo CRA c'è sempre. {d.marchi.length ? <>Con lui: <b>{d.marchi.map((x) => marchioDi(x)?.name).join(", ")}</b>.</> : `Puoi aggiungere fino a ${MAX_MARCHI} marchi.`}</p>
      <details className="pi-apri"><summary>Scegli i marchi</summary>
        <Campo nome="Cerca un marchio" largo><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Per esempio: Bosch" /></Campo>
        <div className="pi-marchi">
          {viste.map((m) => { const si = d.marchi.includes(m.slug); return (
            <button key={m.slug} type="button" className={`${si ? "si" : ""} ${m.dark ? "scuro" : ""}`} aria-pressed={si} aria-label={m.name} title={m.name} disabled={!si && pieno} onClick={() => gira(m.slug)}><img src={LOGHI[m.slug]} alt="" loading="lazy" />{si && <i><Icon name="check" size={13} /></i>}</button>
          ); })}
          {!viste.length && <p className="pi-nota">Nessun marchio con questo nome.</p>}
        </div>
      </details>
    </section>
  );
}

export default function Studio({ form, onUsa, onChiudi }) {
  const { user, isAdmin } = useAuth();
  const [d, setD] = useState(() => partenza(form)), [err, setErr] = useState(null), [toccato, setToccato] = useState(false);
  const [modi, setModi] = useState(() => MODI.map((m) => m.id)), [correzione, setCorrezione] = useState(""), [mia, setMia] = useState(null);
  const [inCorso, setInCorso] = useState(null), [ultimi, setUltimi] = useState([]), [salvo, setSalvo] = useState(false);
  const [esito, setEsito] = useState({ troppo: [], manca: [], pronta: false });
  const tela = useRef(null), mini = useRef(null), finestra = useRef(null), vivo = useRef(true);
  const cambia = useCallback((c) => { setToccato(true); setD((x) => ({ ...x, ...(typeof c === "function" ? c(x) : c) })); }, []);

  const F = FORMATI[d.formato], proposte = useMemo(() => (d.proposte[d.formato] ?? []).filter((x) => x.chiave === chiaveDi(d)), [d]);
  const scelta = buona(d), vecchia = !proposte.length && (d.proposte[d.formato] ?? []).length > 0;
  /* già fatta in un'altra forma: questa si fa uguale */
  const sorella = proposte.length ? null : Object.keys(FORMATI).map((f) => buona(d, f)).find(Boolean);

  /* il disegno: riparte a ogni cambio, e uno vecchio non copre mai quello nuovo */
  const giro = useRef(0), via = scelta?.via ?? null, modo = scelta?.modo ?? null, inFila = proposte.length > 0 || !!inCorso?.modi;
  useEffect(() => {
    const mio = ++giro.current;
    setEsito((x) => ({ ...x, pronta: false }));
    const t = setTimeout(async () => {
      try {
        const manca = [], prendi = (v, nome) => (v ? api.fileDeposito(v).catch(() => { manca.push(nome); return null; }) : null);
        const dati = { ...d, ...testiDi(d) }, [intera, foto] = await Promise.all([prendi(via, "il disegno di ChatGPT"), via && !inFila ? null : d.foto ? prendi(d.foto, "la foto del prodotto") : d.foto_catalogo]);
        const r = { ...(await raccogli(d, { intera, foto: via ? null : foto })), modo }, s = via && inFila ? await raccogli(d, { foto }) : null; if (mio !== giro.current || !tela.current) return;
        const troppo = disegna(tela.current, dati, r);
        /* la standard resta nella fila anche mentre si guarda un'altra */
        if (inFila) { const c = s ? document.createElement("canvas") : tela.current; if (s) disegna(c, dati, s); setMia(piccola(c)); }
        const m = mini.current; if (m) { m.width = 200; m.height = Math.round((200 * tela.current.height) / tela.current.width); m.getContext("2d").drawImage(tela.current, 0, 0, m.width, m.height); }
        setEsito({ troppo, manca: [...manca, ...r.manca], pronta: !via || !!r.intera });
      } catch (e) { console.error("immagine promozione", e); if (mio === giro.current) setErr("Non riesco a mostrare l'immagine: chiudi e riapri questa finestra."); }
    }, 90);
    return () => clearTimeout(t);
  }, [d, via, modo, inFila]);

  const rileggi = useCallback(() => api.ultimiDisegni().then((x) => { if (vivo.current) setUltimi(x); }).catch(() => {}), []);
  useEffect(() => {
    vivo.current = true; rileggi();
    if (user?.id) api.rimastiInCorso(user.id).then((x) => { if (x.length && vivo.current) setInCorso((y) => y ?? { ids: x.map((z) => z.id), quante: x.length, da: new Date(x[0].creata_il).getTime(), ripresa: true }); }).catch(() => {});
    return () => { vivo.current = false; };
  }, [rileggi, user?.id]);

  /* si guardano le righe finché non sono tutte pronte: ognuna compare appena arriva */
  useEffect(() => {
    if (!inCorso?.ids) return undefined; let attivo = true, t; const viste = new Set();
    const finito = () => { setInCorso(null); rileggi(); };
    const guarda = async () => {
      const righe = await api.leggiDisegni(inCorso.ids).catch(() => null); if (!attivo) return;
      const nuove = (righe ?? []).filter((x) => x.stato === "pronta" && !viste.has(x.id)); nuove.forEach((x) => viste.add(x.id));
      if (nuove.length && !inCorso.ripresa) cambia((x) => {
        const f = inCorso.formato, prima = (x.proposte[f] ?? []).filter((y) => y.chiave === inCorso.chiave && !nuove.some((z) => z.id === y.id)), mia = viste.size === nuove.length;
        /* arrivano quando vogliono, ma nella fila stanno nell'ordine in cui sono state chieste */
        const posto = (y) => inCorso.ids.indexOf(y.id), fila = [...prima, ...nuove.map((y) => ({ id: y.id, via: y.percorso, modo: y.dati?.modo ?? null, chiave: inCorso.chiave }))].sort((a, b) => posto(a) - posto(b));
        return { proposte: { ...x.proposte, [f]: fila }, scelte: { ...x.scelte, ...(mia ? { [f]: nuove[0].id } : {}) } };
      });
      if (righe && !righe.some((x) => x.stato === "in_corso")) {
        const guasti = righe.filter((x) => x.stato === "errore");
        if (guasti.length) setErr(guasti.length === righe.length ? guasti[0].errore || "Il disegno non è riuscito: riprova." : `${guasti.length === 1 ? "Una proposta non è riuscita" : `${guasti.length} proposte non sono riuscite`}: ${guasti[0].errore || "riprova."}`);
        finito(); return;
      }
      if (Date.now() - inCorso.da > 240_000) { setErr("ChatGPT non ha risposto in tempo: riprova. Se era quasi pronta la trovi fra gli ultimi disegni."); finito(); return; }
      t = setTimeout(guarda, 2500);
    };
    t = setTimeout(guarda, 2500); return () => { attivo = false; clearTimeout(t); };
  }, [inCorso, cambia, rileggi]);

  /* senza niente: una proposta per ogni modo acceso. `simili`: altre tre nello stile di quella
     scelta. `da` da solo: la stessa in un'altra forma, o corretta. */
  const crea = async ({ simili = false, ...extra } = {}) => {
    const accesi = MODI.map((m) => m.id).filter((x) => modi.includes(x)), suoi = simili ? Array(3).fill(extra.modo ?? "libera") : extra.da ? [extra.modo ?? "libera"] : accesi, da = Date.now(), chiave = chiaveDi(d), formato = d.formato;
    const { modo: _, ...resto } = extra;
    setErr(null); setInCorso({ ids: null, modi: suoi, quante: suoi.length, da, formato, chiave }); for (const x of finestra.current?.querySelectorAll(".pi-corpo, .pi-vista") ?? []) x.scrollTo({ top: 0, behavior: "smooth" });
    try {
      const base = !extra.correzione && suoi.some((x) => x !== "libera") ? await perChatGPT(d, d.foto ? await api.fileDeposito(d.foto) : d.foto_catalogo).catch(() => { throw new Error("Non riesco a preparare l'immagine standard: riprova."); }) : null;
      const { ids } = await api.creaImmagini({ campagna: d.campagna, formato, ...testiDi(d), articolo: d.articolo.trim(), indicazioni: d.indicazioni.trim(), dettagli: d.dettagli.trim(), stile: d.stile, marchi: d.marchi, foto: d.foto, prodotto_id: !d.foto && d.foto_catalogo ? d.prodotto_id : null, modi: simili ? [suoi[0]] : suoi, base, simili, ...resto });
      setCorrezione(""); setInCorso({ ids, modi: suoi.slice(0, ids.length), quante: ids.length, da, formato, chiave });
    } catch (e) { setInCorso(null); setErr(e.message); }
  };

  const chiudi = useCallback(() => { if (!toccato || window.confirm("Chiudo senza usare questa immagine? Quello che hai scritto qui si perde.")) onChiudi(); }, [toccato, onChiudi]);
  useEffect(() => {
    const prima = document.activeElement, radice = document.documentElement, scorre = radice.style.overflow; radice.style.overflow = "hidden"; finestra.current?.focus();
    return () => { radice.style.overflow = scorre; prima?.focus?.(); };
  }, []);
  /* Esc chiude e Tab resta dentro la finestra. Si ascolta la pagina intera: mentre
     disegna i campi si spengono e la tastiera non è più «dentro» niente. */
  useEffect(() => { document.addEventListener("keydown", tasti, true); return () => document.removeEventListener("keydown", tasti, true); });
  const tasti = (e) => {
    if (e.key === "Escape") { e.stopPropagation(); chiudi(); return; }
    if (e.key !== "Tab") return;
    const f = [...finestra.current.querySelectorAll("button, input, select, textarea, summary, a[href]")].filter((x) => !x.matches(":disabled") && x.offsetParent !== null); if (!f.length) return;
    if (!finestra.current.contains(document.activeElement)) { e.preventDefault(); f[0].focus(); return; }
    if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === finestra.current)) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
  };

  const manca = !etichettaDi(d) ? "Scrivi il nome della promozione." : !d.titolo.trim() ? "Scrivi il titolo."
    : d.modo === "prezzo" && d.prezzo.trim() && !pezziPrezzo(d.prezzo) ? "Il prezzo non si legge: scrivilo così, 49,90."
      : d.modo === "prezzo" && d.prima.trim() && !pezziPrezzo(d.prima) ? "Il prezzo di prima non si legge: scrivilo così, 59,90." : null;
  const fermo = !!inCorso && !inCorso.ripresa;
  /* i posti ancora vuoti della fila, solo nella forma che si sta disegnando */
  const inArrivo = !fermo || inCorso.formato !== d.formato ? [] : inCorso.modi.filter((_, i) => !inCorso.ids || !proposte.some((x) => x.id === inCorso.ids[i]));
  const nuove = modi.length === 1 ? "Crea 1 proposta con ChatGPT" : `Crea ${modi.length} proposte con ChatGPT`;

  const usa = async () => {
    setSalvo(true); setErr(null);
    try {
      const f = await creaFile(tela.current), dove = await caricaFile(new File([f], "promozione.jpg", { type: "image/jpeg" }), "immagini"), locandina = daSalvare(d);
      const tieni = Object.values(locandina.scelte), tutte = Object.values(d.proposte).flat().map((x) => x.id);
      if (tutte.length) api.scegli(tieni, tutte.filter((x) => !tieni.includes(x))).catch(() => {});
      onUsa({ immagine: dove, locandina });
    } catch { setErr("Non riesco a salvare l'immagine: riprova."); setSalvo(false); }
  };
  const scarica = async () => {
    try { const u = URL.createObjectURL(await creaFile(tela.current)), a = document.createElement("a"); a.href = u; a.download = `${(d.titolo || "promozione").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "promozione"}-${d.formato}.jpg`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
    catch { setErr("Non riesco a scaricare l'immagine: riprova."); }
  };
  const riapri = (x) => { if (!d.titolo.trim() || window.confirm("Riapro questo disegno con i suoi testi? Quelli scritti adesso si perdono.")) { cambia(() => daRiga(x)); finestra.current?.querySelector(".pi-corpo")?.scrollTo({ top: 0, behavior: "smooth" }); } };

  return createPortal(
    <div className="pi-studio" role="dialog" aria-modal="true" aria-labelledby="pi-titolo" tabIndex={-1} ref={finestra}>
      <header className="pi-testata"><h2 id="pi-titolo">Crea l'immagine</h2><button type="button" className="adm-btn ghost" onClick={chiudi}><Icon name="x" size={18} /> Chiudi</button></header>
      <div className="pi-corpo">
        <div className={`pi-vista ${proposte.length || inArrivo.length ? "con-fila" : ""}`}>
          <div className="pi-tela" style={{ "--w": F.w, "--h": F.h }}><canvas ref={tela} role="img" aria-label={`${scelta ? "Immagine di ChatGPT" : "Immagine standard"}: ${d.titolo || "senza titolo"}`} />{!scelta && <span className="pi-bozza">Standard</span>}</div>
          {(proposte.length > 0 || inArrivo.length > 0) && <Proposte proposte={proposte} scelta={scelta?.id ?? STANDARD} standard={mia} inArrivo={inArrivo} forma={F} onScegli={(id) => cambia((y) => ({ scelte: { ...y.scelte, [y.formato]: id } }))} />}
          {inCorso && <Attesa inCorso={inCorso} />}
          {!fermo && (proposte.length > 0
            ? <p className="pi-nota">Tocca quella che ti piace. Poi salvala, e le altre si cancellano{scelta ? ", oppure fanne fare altre 3 nel suo stile" : ""}.</p>
            : !vecchia && <p className="pi-nota">Questa la fa il sito, gratis. Puoi salvarla così o farla migliorare da ChatGPT.</p>)}
          {scelta && !fermo && (
            <div className="pi-dopo">
              <p className="pi-controlla">Prima di salvarla controlla {testiDi(d).prezzo ? <>il prezzo, <b>{testiDi(d).prezzo}</b>, e le scritte</> : "le scritte"}: ChatGPT ogni tanto sbaglia una lettera.</p>
              <form className="pi-correggi" onSubmit={(e) => { e.preventDefault(); if (correzione.trim()) crea({ da: scelta.via, modo: scelta.modo, correzione: correzione.trim() }); }}>
                <Campo nome="Vuoi cambiare qualcosa?" largo><input type="text" maxLength={300} value={correzione} placeholder="Per esempio: togli le scintille, prodotto più grande" onChange={(e) => setCorrezione(e.target.value)} /></Campo>
                <button type="submit" className="adm-btn ghost" disabled={!correzione.trim() || !!inCorso}>Correggi</button>
              </form>
              <button type="button" className="adm-btn ghost" disabled={!!inCorso} onClick={() => crea()}>Non ti piace nessuna? Rifalle da capo</button>
            </div>
          )}
          {vecchia && !fermo && <p className="pi-avviso">Hai cambiato i testi o il prodotto: il disegno di prima non va più bene. Rifallo, oppure ritrovalo com'era fra gli ultimi disegni.</p>}
          {!scelta && esito.troppo.length > 0 && <p className="pi-avviso">C'è troppo da leggere: accorcia {esito.troppo.join(" e ")}.</p>}
          {esito.manca.length > 0 && <p className="pi-avviso">Non riesco a caricare {[...new Set(esito.manca)].join(" e ")}.</p>}
        </div>

        <fieldset className="pi-domande" disabled={fermo}>
          <section className="pi-parte">
            <h3>Che promozione è?</h3>
            <div className="pi-tipi" role="group" aria-label="Tipo di promozione">{CAMPAGNE.map((c) => <button key={c.id} type="button" className={d.campagna === c.id ? "si" : ""} aria-pressed={d.campagna === c.id} style={{ "--fondo": c.fondo, "--testo": c.testo }} onClick={() => cambia({ campagna: c.id, etichetta: "" })}><i><Segno di={c.segno} /></i><span>{c.nome}</span></button>)}</div>
            <Campo nome="Nome della promozione" largo nota="Diventa il logo in grande."><input type="text" maxLength={34} value={d.etichetta} placeholder={scrittaDi(campagnaDi(d.campagna)) || "Per esempio: Festa del meccanico"} onChange={(e) => cambia({ etichetta: e.target.value })} /></Campo>
          </section>

          <Prodotto d={d} cambia={cambia} setErr={setErr} />

          <section className="pi-parte">
            <h3>Testi e prezzo</h3>
            <Campo nome="Titolo" largo><input type="text" maxLength={90} value={d.titolo} placeholder="Per esempio: Olio motore 5W-30" onChange={(e) => cambia({ titolo: e.target.value })} /></Campo>
            <Campo nome="Descrizione" largo nota="Meglio corta: una o due righe."><textarea rows={3} maxLength={500} value={d.descrizione} onChange={(e) => cambia({ descrizione: e.target.value })} /></Campo>
            <div className="pi-due" role="group" aria-label="Cosa mettere in grande">{[["prezzo", "Un prezzo"], ["frase", "Uno sconto o un omaggio"]].map(([k, t]) => <button key={k} type="button" className={d.modo === k ? "si" : ""} aria-pressed={d.modo === k} onClick={() => cambia({ modo: k })}>{t}</button>)}</div>
            {d.modo === "prezzo" ? (
              <div className="pi-riga">
                <Campo nome="Prezzo in euro"><input type="text" inputMode="decimal" value={d.prezzo} placeholder="49,90" onChange={(e) => cambia({ prezzo: e.target.value })} /></Campo>
                <Campo nome="Invece di (se vuoi)"><input type="text" inputMode="decimal" value={d.prima} placeholder="59,90" onChange={(e) => cambia({ prima: e.target.value })} /></Campo>
                <Campo nome="Per cosa"><input type="text" list="pi-unita" maxLength={24} value={d.unita} onChange={(e) => cambia({ unita: e.target.value })} /></Campo><datalist id="pi-unita">{UNITA.map((u) => <option key={u} value={u} />)}</datalist>
                <label className="pi-spunta"><input type="checkbox" checked={d.iva} onChange={(e) => cambia({ iva: e.target.checked })} /> Scrivi «+ IVA»</label>
              </div>
            ) : <Campo nome="Scritta grande" largo><input type="text" maxLength={14} value={d.richiamo} placeholder="Per esempio: -20% oppure 3+1" onChange={(e) => cambia({ richiamo: e.target.value })} /></Campo>}
            <Campo nome="Valida fino al"><input type="date" value={d.scade} onChange={(e) => cambia({ scade: e.target.value })} /></Campo>
          </section>

          <Loghi d={d} cambia={cambia} />

          <section className="pi-parte">
            <h3>Dove la usi?</h3>
            <div className="pi-forme" role="group" aria-label="Forma dell'immagine">{Object.entries(FORMATI).map(([k, f]) => <button key={k} type="button" className={d.formato === k ? "si" : ""} aria-pressed={d.formato === k} onClick={() => cambia({ formato: k })}><span className="pi-sagoma"><i style={f.w >= f.h ? { width: 34, height: (34 * f.h) / f.w } : { height: 34, width: (34 * f.w) / f.h }} /></span><span><b>{f.nome}</b><span>{f.nota}</span></span>{buona(d, k) && <Icon name="check" size={18} />}</button>)}</div>
          </section>

          <Modi modi={modi} cambia={(x) => { setToccato(true); setModi(x); }} />

          {modi.some((x) => x !== "abbellita") && <section className="pi-parte">
            <h3>Lo sfondo</h3>
            <p className="pi-nota">Vale per lo sfondo nuovo e per la scena inventata.</p>
            <div className="pi-stili" role="group" aria-label="Che sfondo">{STILI.map(([k, t, n]) => <button key={k} type="button" className={d.stile === k ? "si" : ""} aria-pressed={d.stile === k} onClick={() => cambia({ stile: k })}><b>{t}</b><span>{n}</span></button>)}</div>
            <Campo nome="Oppure descrivilo tu" largo><textarea rows={2} maxLength={400} value={d.indicazioni} placeholder="Per esempio: di notte, su una strada bagnata" onChange={(e) => cambia({ indicazioni: e.target.value })} /></Campo>
          </section>}

          <section className="pi-parte">
            <h3>Altre istruzioni per ChatGPT</h3>
            <Campo nome="Scrivi quello che vuoi, con parole tue" nota="Se deve aggiungere una scritta, mettila fra virgolette." largo><textarea rows={4} maxLength={800} value={d.dettagli} placeholder="Per esempio: vista dal basso, una mano guantata tiene il prodotto. Scrivi &quot;Solo per officine&quot;." onChange={(e) => cambia({ dettagli: e.target.value })} /></Campo>
          </section>

          {ultimi.length > 0 && (
            <section className="pi-parte">
              <h3>Ultimi disegni</h3>
              <div className="pi-ultimi">{ultimi.map((x) => <button key={x.id} type="button" aria-label={`Riapri «${x.dati?.titolo ?? ""}», ${FORMATI[x.formato]?.nome ?? ""}`} title={x.dati?.titolo ?? ""} onClick={() => riapri(x)}><img src={x.url} alt="" loading="lazy" /></button>)}</div>
            </section>
          )}
          {isAdmin && <section className="pi-parte"><Regole setErr={setErr} /></section>}
        </fieldset>
      </div>

      <footer className="pi-piede">
        {err && <p className="pi-errore" role="alert"><span>{err}</span><button type="button" onClick={() => setErr(null)} aria-label="Chiudi l'avviso"><Icon name="x" size={16} /></button></p>}
        {manca && <span className="pi-manca">{manca}</span>}
        <button type="button" className="pi-miniatura" onClick={() => finestra.current.querySelector(".pi-corpo").scrollTo({ top: 0, behavior: "smooth" })} aria-label="Torna a vedere l'immagine"><canvas ref={mini} /></button>
        <button type="button" className="adm-btn ghost" onClick={scarica} disabled={!esito.pronta || fermo}><Icon name="download" size={18} /> Scarica</button>
        {scelta ? (
          <React.Fragment>
            <button type="button" className="adm-btn ghost" onClick={() => crea({ simili: true, da: scelta.via, modo: scelta.modo })} disabled={!!inCorso || !!manca || salvo}><Segno di={STELLA} size={18} /> Altre 3 in questo stile</button>
            <button type="button" className="adm-btn pi-primo" onClick={usa} disabled={salvo || !!manca || fermo || !esito.pronta}><Icon name="check" size={18} /> {salvo ? "Salvo…" : "Salva questa"}</button>
          </React.Fragment>
        ) : (
          <React.Fragment>
            <button type="button" className="adm-btn ghost" onClick={usa} disabled={salvo || !!manca || fermo || !esito.pronta}><Icon name="check" size={18} /> {salvo ? "Salvo…" : "Salva la standard"}</button>
            <button type="button" className="adm-btn pi-primo" onClick={() => crea(sorella ? { da: sorella.via, modo: sorella.modo } : {})} disabled={!!inCorso || !!manca || salvo}><Segno di={STELLA} size={18} /> {fermo ? "Disegno…" : sorella ? "Falla anche così" : nuove}</button>
          </React.Fragment>
        )}
      </footer>
    </div>, document.body);
}
