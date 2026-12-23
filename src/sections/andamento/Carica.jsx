import React from "react";
import { Icon } from "../../components/Icon.jsx";
import * as api from "./api.js";
import { MESI, RUOLI, aMeta, capisci, fogliDaFile, grigliaDaTesto, manca, trasforma, trovaZona, unisci } from "./leggi.js";
import { conta, euro, euroPreciso, giornoIt, giornoOra, nomeMesi } from "./conti.js";
import { useDati, useAzione, Attesa, Guasto, Finestra } from "./comuni.jsx";

const { useState, useMemo, useRef } = React;

/* Caricare i dati: un file Excel, un CSV, o il testo incollato. Tre passi, tutti
   visibili: cosa ho letto → cosa cambierebbe → carica. Finché non si preme
   «Carica» nel database non si muove niente, e l'ultimo caricamento si annulla. */

const VOCI = [
  { id: "fatturato", nome: "Fatturato", spiega: "quanto hanno comprato" },
  { id: "preventivi", nome: "Preventivi", spiega: "quanto è stato offerto" },
  { id: "obiettivo", nome: "Obiettivi", spiega: "quanto dovrebbero comprare" },
];
const nomeVoce = (id) => VOCI.find((v) => v.id === id)?.nome ?? id;
const nomePeriodo = (p) => (p.mese ? `${MESI[p.mese - 1]} ${p.anno}` : `Tutto il ${p.anno}`);
const mostra = (v) => (v == null ? "" : v instanceof Date ? v.toLocaleDateString("it-IT", { timeZone: "UTC" }) : typeof v === "number" ? v.toLocaleString("it-IT", { useGrouping: false }) : String(v));
const ANNO = new Date().getFullYear();
const nomeMese = (m) => `${MESI[m.mese - 1]} ${m.anno}`;
/* «Dicembre 2026», «Novembre 2026 e Dicembre 2026», «da Gennaio 2026 a Dicembre 2026» */
const nomiMensili = (l) => (l.length > 2 ? `da ${nomeMese(l[0])} a ${nomeMese(l[l.length - 1])}` : l.map(nomeMese).join(" e "));
/* Fino a che giorno arrivano i dati: se un mese è a metà conta il suo, altrimenti l'ultimo. */
function finoA(mensili) {
  const meta = mensili.filter(aMeta).map((m) => m.fino).sort();
  return meta[0] ?? mensili.map((m) => m.fino).filter(Boolean).sort().pop() ?? null;
}

export default function Carica({ onCaricato }) {
  const { dati: dentro, errore, ricarica } = useDati(() => api.contenuto(), []);
  const [voce, setVoce] = useState("fatturato");
  const [fonte, setFonte] = useState(null);           // { origine, fogli }
  const [fatto, setFatto] = useState(null);
  if (errore) return <Guasto testo={errore} riprova={ricarica} />;
  if (!dentro) return <Attesa testo="Un momento…" />;

  const cambiato = (detto) => { setFonte(null); setFatto(detto); ricarica(); onCaricato(); };
  return (
    <div className="and-pagina">
      {fatto && <div className="and-fatto" role="status"><Icon name="check" size={18} /> {fatto}</div>}
      <section className="and-scheda">
        <header className="and-testa"><h2>1. Cosa carichi?</h2></header>
        <div className="and-voci" role="group" aria-label="Tipo di dati">
          {VOCI.map((v) => <button key={v.id} type="button" className={voce === v.id ? "on" : ""} aria-pressed={voce === v.id} onClick={() => setVoce(v.id)}><b>{v.nome}</b><small>{v.spiega}</small></button>)}
        </div>
      </section>
      {!fonte ? <Prendi onPreso={(f) => { setFatto(null); setFonte(f); }} />
        : <Controlla key={fonte.quando} fonte={fonte} voce={voce} zone={dentro.zone} onIndietro={() => setFonte(null)} onFatto={cambiato} />}
      <Contenuto dentro={dentro} onCambiato={cambiato} />
    </div>
  );
}

/* ---------- 2. il file o il testo ---------- */
function Prendi({ onPreso }) {
  const [testo, setTesto] = useState("");
  const [sopra, setSopra] = useState(false);
  const [detto, setDetto] = useState(null);
  const [legge, setLegge] = useState(false);
  const scegli = useRef(null);

  const daFile = async (lista) => {
    const [file, ...altri] = lista ?? [];
    if (!file) return;
    if ([...lista].some((f) => f.size > 25e6)) { setDetto("Il file è troppo grande (più di 25 MB)."); return; }
    setLegge(true); setDetto(null);
    try {
      if (altri.length) {   // più mesi insieme: ogni file dice da solo che mese è
        const presi = [];
        for (const f of lista) presi.push({ nome: f.name, griglia: (await fogliDaFile(f))[0].griglia });
        const { griglia, mensili } = unisci(presi);
        onPreso({ origine: `${presi.length} file`, fogli: [{ nome: "Insieme", griglia }], mensili, quando: Date.now() });
        return;
      }
      const fogli = (await fogliDaFile(file)).filter((f) => f.griglia.some((r) => r.length > 1));
      if (!fogli.length) throw new Error("In questo file non trovo una tabella. Aprilo in Excel, salvalo come .xlsx e riprova.");
      onPreso({ origine: file.name, fogli, quando: Date.now() });
    } catch (e) { setDetto(e.message); setLegge(false); }
  };
  const daTesto = (t) => {
    const griglia = grigliaDaTesto(t);
    if (!griglia.length || (griglia[0].length < 2 && griglia.every((r) => r.length < 2))) { setDetto("Non riconosco le colonne. Copia le celle direttamente da Excel, oppure usa il file."); return; }
    onPreso({ origine: "Testo incollato", fogli: [{ nome: "Testo incollato", griglia }], quando: Date.now() });
  };
  return (
    <section className={`and-scheda and-prendi${sopra ? " sopra" : ""}`}
      onDragOver={(e) => { e.preventDefault(); setSopra(true); }} onDragLeave={() => setSopra(false)}
      onDrop={(e) => { e.preventDefault(); setSopra(false); daFile([...(e.dataTransfer.files ?? [])]); }}>
      <header className="and-testa"><h2>2. Metti qui i dati</h2></header>
      <div className="and-due">
        <div className="and-file">
          <p>Trascina qui il file Excel o CSV (anche due insieme)</p>
          <button type="button" className="and-btn pieno" disabled={legge} onClick={() => scegli.current?.click()}>{legge ? "Leggo…" : "Scegli il file"}</button>
          <input ref={scegli} type="file" multiple hidden accept=".xlsx,.xls,.csv,.txt,.tsv" aria-label="File da caricare" onChange={(e) => { daFile([...(e.target.files ?? [])]); e.target.value = ""; }} />
        </div>
        <div className="and-etichetta">
          <label htmlFor="and-incolla">Oppure incolla (anche le celle copiate da Excel)</label>
          <textarea id="and-incolla" className="and-campo" rows={5} value={testo} onChange={(e) => setTesto(e.target.value)} spellCheck={false}
            onPaste={(e) => { const t = e.clipboardData.getData("text/plain"); if (!testo && t.includes("\n")) { e.preventDefault(); daTesto(t); } }} />
          {testo.trim() && <button type="button" className="and-btn" onClick={() => daTesto(testo)}>Continua</button>}
        </div>
      </div>
      <p className="and-nota">Servono il codice cliente e gli importi. Il periodo può essere una data, un mese o una colonna per ogni mese; se manca, te lo chiedo.</p>
      {detto && <p className="and-errore" role="alert"><Icon name="alert-circle" size={15} /> {detto}</p>}
    </section>
  );
}

/* ---------- 3. cosa ho letto, e cosa cambierebbe ---------- */
function Controlla({ fonte, voce, zone, onIndietro, onFatto }) {
  const [foglio, setFoglio] = useState(0);
  const griglia = fonte.fogli[foglio].griglia;
  const [schema, setSchema] = useState(() => capisci(griglia));
  const [opz, setOpz] = useState(() => ({ anno: "", mese: "", zona: trovaZona(schema.filiale, zone) ?? "", filiali: {} }));
  /* L'elenco mensile del gestionale ha tutti i clienti di quel mese: prende il posto di quello che c'era. */
  const mensili = fonte.mensili ?? (schema.mensile ? [schema.mensile] : []);
  const interi = mensili.length > 0 && mensili.every((m) => m.tutti);
  const [scelta, setSostituisci] = useState(false);
  const sostituisci = interi || scelta;
  const [prova, setProva] = useState(null);
  const az = useAzione();
  const cambia = (f) => { setProva(null); az.setErrore(null); f(); };

  const chiede = manca(schema.colonne);
  const letto = useMemo(() => trasforma(griglia, schema.colonne, {
    testata: schema.testata, zone, zona: opz.zona || null, filiali: opz.filiali,
    anno: opz.anno === "" ? null : Number(opz.anno), mese: opz.mese === "" ? null : Number(opz.mese),
  }), [griglia, schema, opz, zone]);
  const filialiDubbie = letto.filiali.filter((f) => !f.id && !f.scelta);
  const mancaQualcosa = chiede.codice && schema.diviso ? `Questo file è diviso per ${schema.diviso}, non per cliente. Scarica dal gestionale la stessa statistica per cliente.`
    : chiede.importo && schema.piuMesi ? `Questo file va dal ${schema.piuMesi.dal} al ${schema.piuMesi.al}: i mesi sono sommati e non si possono separare. Scarica un file per ogni mese, dal primo all'ultimo giorno.`
    : chiede.codice ? "Dimmi qual è la colonna del codice cliente: usa il menu sopra la colonna."
    : chiede.importo ? "Dimmi qual è la colonna degli importi: usa il menu sopra la colonna."
      : (chiede.anno && opz.anno === "") || (chiede.mese && opz.mese === "") ? "Dimmi a quale periodo si riferiscono gli importi."
        : filialiDubbie.length ? "Dimmi a quali filiali corrispondono i nomi del file."
          : !letto.righe.length ? "Con queste colonne non trovo nessun importo da caricare." : null;

  const invio = { voce, righe: letto.righe, origine: mensili.length ? `${nomiMensili(mensili)} · ${fonte.origine}` : fonte.origine,
    fino: finoA(mensili) ?? (schema.meta ? schema.meta.al.split("/").reverse().join("-") : null) };
  const chiedi = async (modo) => {
    setSostituisci(modo);
    const r = await az.fai(() => api.carica({ ...invio, sostituisci: modo, prova: true }));
    if (r.ok) setProva({ ...r.esito, voce });
  };
  const carica = async () => {
    const r = await az.fai(() => api.carica({ ...invio, sostituisci, prova: false }));
    if (r.ok) onFatto(r.esito.niente ? "Era già tutto uguale: non è cambiato niente." : `${nomeVoce(voce)}: caricati ${conta(r.esito.voci)} importi di ${conta(r.esito.clienti)} clienti.`);
  };
  const ruolo = (i, id) => cambia(() => setSchema((s) => ({
    ...s, colonne: s.colonne.map((c, k) => {
      if (k === i) return id === "periodo" ? { ruolo: id, ...s.periodi[i] } : { ruolo: id };
      return id !== "ignora" && id !== "periodo" && c.ruolo === id ? { ruolo: "ignora" } : c;   // una colonna sola per mestiere
    }),
  })));
  const pronta = prova && prova.voce === voce;
  const ferma = pronta && prova.anni_diversi?.length > 0 && !sostituisci;
  const esempio = griglia.slice(schema.testata + 1, schema.testata + 6);

  return (
    <section className="and-scheda and-controlla">
      <header className="and-testa"><h2>2. Controlla se ho capito bene</h2><button type="button" className="and-btn leggero piccolo" onClick={onIndietro}><Icon name="x" size={15} /> Cambia file</button></header>
      <p className="and-nota">{fonte.origine} · {conta(griglia.length)} righe</p>
      {fonte.fogli.length > 1 && (
        <div className="and-gruppi" role="group" aria-label="Foglio">
          {fonte.fogli.map((f, i) => <button key={f.nome + i} type="button" className={foglio === i ? "on" : ""} aria-pressed={foglio === i} onClick={() => cambia(() => { const s = capisci(f.griglia); setFoglio(i); setSchema(s); setOpz((o) => ({ ...o, zona: trovaZona(s.filiale, zone) ?? "" })); })}>{f.nome}</button>)}
        </div>
      )}
      <div className="and-scorri">
        <table className="and-tabella and-anteprima">
          <thead>
            <tr>{schema.colonne.map((c, i) => (
              <th key={i} scope="col" className={c.ruolo === "ignora" ? "spenta" : ""}>
                <select className="and-campo" value={c.ruolo} aria-label={`Che cos'è la colonna ${mostra(griglia[schema.testata]?.[i]) || i + 1}`} onChange={(e) => ruolo(i, e.target.value)}>
                  {RUOLI.filter((r) => r.id !== "periodo" || schema.periodi[i]).map((r) => <option key={r.id} value={r.id}>{r.id === "periodo" ? `Importi: ${titoloPeriodo(schema.periodi[i])}` : r.nome}</option>)}
                </select>
              </th>
            ))}</tr>
            {schema.testata >= 0 && <tr className="titoli">{griglia[schema.testata].map((v, i) => <th key={i} scope="col" className={schema.colonne[i]?.ruolo === "ignora" ? "spenta" : ""}>{mostra(v)}</th>)}</tr>}
          </thead>
          <tbody>{esempio.map((r, k) => <tr key={k}>{r.map((v, i) => <td key={i} className={`${schema.colonne[i]?.ruolo === "ignora" ? "spenta" : ""}${typeof v === "number" ? " num" : ""}`}>{mostra(v)}</td>)}</tr>)}</tbody>
        </table>
      </div>

      <div className="and-filtri">
        <label className="and-etichetta">I titoli sono
          <select className="and-campo" value={schema.testata} onChange={(e) => cambia(() => setSchema(capisci(griglia, Number(e.target.value))))}>
            <option value={-1}>Non ci sono titoli</option>
            {griglia.slice(0, 15).map((_, i) => <option key={i} value={i}>Alla riga {i + 1}</option>)}
          </select>
        </label>
        {chiede.anno && (
          <label className="and-etichetta chiede">Di quale anno?
            <select className="and-campo" value={opz.anno} onChange={(e) => cambia(() => setOpz({ ...opz, anno: e.target.value }))}><option value="">Scegli…</option>{Array.from({ length: 8 }, (_, i) => ANNO - i).map((a) => <option key={a} value={a}>{a}</option>)}</select>
          </label>
        )}
        {chiede.mese && (
          <label className="and-etichetta chiede">Di quale mese?
            <select className="and-campo" value={opz.mese} onChange={(e) => cambia(() => setOpz({ ...opz, mese: e.target.value }))}><option value="">Scegli…</option><option value={0}>Tutto l'anno</option>{MESI.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
          </label>
        )}
        {!interi && !schema.colonne.some((c) => c.ruolo === "filiale") && (
          <label className="and-etichetta">Di quale filiale?
            <select className="and-campo" value={opz.zona} onChange={(e) => cambia(() => setOpz({ ...opz, zona: e.target.value }))}><option value="">Tutte insieme</option>{zone.map((z) => <option key={z.id} value={z.id}>{z.nome}</option>)}</select>
          </label>
        )}
        {letto.filiali.filter((f) => !f.id || f.scelta).map((f) => (
          <label key={f.chiave} className={`and-etichetta${f.scelta ? "" : " chiede"}`}>«{f.testo}» è
            <select className="and-campo" value={f.scelta ? f.id ?? "" : "?"} onChange={(e) => cambia(() => setOpz({ ...opz, filiali: { ...opz.filiali, [f.chiave]: e.target.value } }))}>
              {!f.scelta && <option value="?" disabled>Scegli…</option>}
              {zone.map((z) => <option key={z.id} value={z.id}>{z.nome}</option>)}<option value="">Nessuna filiale</option>
            </select>
          </label>
        ))}
      </div>

      {mancaQualcosa ? <p className="and-errore" role="status"><Icon name="info" size={15} /> {mancaQualcosa}</p> : (
        <p className="and-letto" role="status">Ho letto <b>{conta(letto.lette)}</b> importi, totale <b>{euroPreciso(letto.totale)}</b>.
          {letto.sommate > 0 && ` ${conta(letto.sommate)} erano dello stesso cliente nello stesso mese: li ho sommati.`}
          {mensili.length > 0 && <> Periodo: <b>{nomiMensili(mensili)}</b>.</>}
          {letto.scritto != null && Math.abs(letto.scritto - letto.totale) < 0.01 && " La somma è uguale al totale scritto nel file."}</p>
      )}
      {letto.scritto != null && !mancaQualcosa && Math.abs(letto.scritto - letto.totale) >= 0.01 && <p className="and-errore" role="alert"><Icon name="triangle-alert" size={15} /> Nel file è scritto un totale diverso: {euroPreciso(letto.scritto)}. Controlla prima di caricare.</p>}
      {mensili.filter(aMeta).map((m) => <p key={nomeMese(m)} className="and-nota">{nomeMese(m)} si ferma al {giornoIt(m.fino)}. A mese finito ricarica il file: i numeri nuovi prendono il posto di questi, senza doppioni.</p>)}
      {schema.meta && !mancaQualcosa && <p className="and-nota">Il file si ferma al {schema.meta.al}: carico solo il {schema.meta.anno}, per non salvare un mese incompleto dell'anno prima.</p>}
      {letto.saltate.length > 0 && !mancaQualcosa && (
        <details className="and-dettagli"><summary>{letto.saltate.length === 1 ? "1 riga lasciata fuori" : `${conta(letto.saltate.length)} righe lasciate fuori`}</summary>
          <ul>{letto.saltate.slice(0, 100).map((s, i) => <li key={i}><b>Riga {s.riga}: {s.motivo}.</b> {s.testo}</li>)}</ul>
          {letto.saltate.length > 100 && <p className="and-nota">Ci sono altre {conta(letto.saltate.length - 100)} righe.</p>}
        </details>
      )}
      {!pronta && !mancaQualcosa && <button type="button" className="and-btn pieno" disabled={az.occupato} onClick={() => chiedi(sostituisci)}>{az.occupato ? "Controllo…" : "Vedi cosa cambia"}</button>}

      {pronta && (
        <div className="and-esito">
          <h3>3. Ecco cosa cambia</h3>
          {interi ? prova.periodi.some((p) => p.prima !== 0) && <p className="and-nota">{mensili.length === 1 ? "Questo mese c'è già" : "Alcuni di questi mesi ci sono già"}: i numeri nuovi prendono il posto dei vecchi. Gli altri mesi non cambiano.</p> : (
          <div className="and-modi" role="radiogroup" aria-label="Come caricare">
            <label className={!sostituisci ? "on" : ""}><input type="radio" name="and-modo" checked={!sostituisci} disabled={az.occupato} onChange={() => chiedi(false)} /><span><b>Aggiorna</b><small>Cambia solo i clienti che ci sono qui. Gli altri restano come sono.</small></span></label>
            <label className={sostituisci ? "on" : ""}><input type="radio" name="and-modo" checked={sostituisci} disabled={az.occupato} onChange={() => chiedi(true)} /><span><b>Sostituisci tutto</b><small>Per questi periodi restano solo i clienti che ci sono qui.</small></span></label>
          </div>
          )}
          {ferma && <p className="and-errore" role="alert"><Icon name="triangle-alert" size={15} /> Il {prova.anni_diversi.join(", ")} è già caricato {prova.periodi.some((p) => p.mese === 0 && prova.anni_diversi.includes(p.anno)) ? "mese per mese, ma qui c'è il totale dell'anno" : "come totale dell'anno, ma qui ci sono i mesi"}. Per cambiarlo scegli «Sostituisci tutto».</p>}
          {prova.altre_filiali > 0 && <p className="and-errore" role="status"><Icon name="triangle-alert" size={15} /> <span>{prova.altre_filiali === 1 ? "1 cliente ha" : `${conta(prova.altre_filiali)} clienti hanno`} già importi negli stessi mesi in un'altra filiale: i nuovi si aggiungono, non sostituiscono gli altri.</span></p>}
          <ul className="and-conteggi">
            <li><b>{conta(prova.nuove)}</b> nuovi</li><li><b>{conta(prova.cambiate)}</b> cambiati</li><li className={prova.tolte ? "attento" : ""}><b>{conta(prova.tolte)}</b> tolti</li>
            <li><b>{conta(Math.max(0, prova.voci - prova.nuove - prova.cambiate))}</b> uguali a prima</li>
          </ul>
          <div className="and-scorri">
            <table className="and-tabella">
              <thead><tr><th scope="col">Periodo</th><th scope="col" className="num">Adesso</th><th scope="col" className="num">Dopo</th></tr></thead>
              <tbody>{prova.periodi.map((p) => <tr key={`${p.anno}-${p.mese}`}><th scope="row">{nomePeriodo(p)}</th><td className="num">{euro(p.prima)}</td><td className="num"><b>{euro(p.dopo)}</b></td></tr>)}</tbody>
            </table>
          </div>
          {prova.sconosciuti > 0 && (
            <details className="and-dettagli"><summary>{prova.sconosciuti === 1 ? "1 codice non è tra i clienti del sito" : `${conta(prova.sconosciuti)} codici non sono tra i clienti del sito`}</summary>
              <p className="and-nota">Li carico lo stesso: contano nei totali, sotto «Non categorizzato».</p>
              <ul>{prova.quali_sconosciuti.map((s) => <li key={s.codice}><b>{s.codice}</b> {s.nome ?? ""} · {euro(s.importo)}</li>)}</ul>
            </details>
          )}
          <button type="button" className="and-btn pieno grande" disabled={az.occupato || ferma} onClick={carica}>{az.occupato ? "Un momento…" : "Carica"}</button>
        </div>
      )}
      {az.errore && <p className="and-errore" role="alert"><Icon name="alert-circle" size={15} /> {az.errore}</p>}
    </section>
  );
}
const titoloPeriodo = (p) => (p.mese ? `${MESI[p.mese - 1].toLowerCase()}${p.anno ? ` ${p.anno}` : ""}` : p.mese === 0 ? `tutto il ${p.anno}` : String(p.anno));

/* ---------- cosa c'è dentro ---------- */
function Contenuto({ dentro, onCambiato }) {
  const [domanda, setDomanda] = useState(null);       // { titolo, testo, si, fai, detto }
  const az = useAzione();
  if (!dentro.anni.length && !dentro.caricamenti.length) return null;
  const chiudi = () => { setDomanda(null); az.setErrore(null); };
  const conferma = async () => { if ((await az.fai(domanda.fai)).ok) { chiudi(); onCambiato(domanda.detto); } };
  return (
    <>
      {dentro.anni.length > 0 && (
        <section className="and-scheda">
          <header className="and-testa"><h2>Cosa c'è già</h2></header>
          <ul className="and-registro and-dentro">
            {dentro.anni.map((a) => (
              <li key={a.voce + a.anno}><span><b>{nomeVoce(a.voce)} {a.anno}</b> {nomeMesi(a.mesi)} · {a.clienti === 1 ? "1 cliente" : `${conta(a.clienti)} clienti`} · {euro(a.totale)}</span>
                <button type="button" className="and-btn leggero piccolo rosso" onClick={() => setDomanda({ titolo: `Togliere ${nomeVoce(a.voce).toLowerCase()} ${a.anno}?`, testo: `Spariscono ${euro(a.totale)} di ${conta(a.clienti)} clienti. Se cambi idea, puoi annullare da «Ultimi caricamenti».`, si: "Sì, togli", fai: () => api.togli(a.voce, a.anno), detto: `${nomeVoce(a.voce)} ${a.anno}: tolto.` })}>Togli</button></li>
            ))}
          </ul>
        </section>
      )}
      {dentro.caricamenti.length > 0 && (
        <section className="and-scheda">
          <header className="and-testa"><h2>Ultimi caricamenti</h2></header>
          <ul className="and-registro and-dentro">
            {dentro.caricamenti.map((k) => (
              <li key={k.id} className={k.annullato_il ? "annullato" : ""}><span><time>{giornoOra(k.quando)}</time> <b>{nomeVoce(k.voce)}</b> {k.origine ?? ""} · {euro(k.totale)}{k.annullato_il ? " · annullato" : ""}</span>
                {k.annullabile && <button type="button" className="and-btn leggero piccolo" onClick={() => setDomanda({ titolo: "Annullare l'ultimo caricamento?", testo: "I numeri tornano com'erano prima.", si: "Sì, annulla", fai: () => api.annulla(k.id), detto: "Caricamento annullato: i numeri sono quelli di prima." })}>Annulla</button>}</li>
            ))}
          </ul>
        </section>
      )}
      {domanda && (
        <Finestra titolo={domanda.titolo} onChiudi={chiudi}
          piede={<><button type="button" className="and-btn leggero" onClick={chiudi}>No, torna indietro</button><button type="button" className="and-btn pieno rosso" disabled={az.occupato} onClick={conferma}>{domanda.si}</button></>}>
          <p>{domanda.testo}</p>
          {az.errore && <p className="and-errore" role="alert">{az.errore}</p>}
        </Finestra>
      )}
    </>
  );
}
