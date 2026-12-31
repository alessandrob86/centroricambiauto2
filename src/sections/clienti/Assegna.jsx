import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { getOfficine, getPersoneAttive } from "../../lib/adminApi.js";
import { cambiaChiSegue, chiLiSegue, clientiDi, contaPerPersona } from "./api.js";
import { citta, DURA_ANNULLA, elenco, nomeDi, perAssegnare, perche } from "./conti.js";
import { Detto } from "./Detto.jsx";

const { useCallback, useEffect, useMemo, useState } = React;

/* Assegnare e togliere tanti clienti di fila. Si sceglie la persona: sotto ci
   sono i suoi clienti, ognuno col suo «Togli»; scrivendo si trovano gli altri,
   ognuno col suo «Assegna». Un tocco, già fatto; e chi sbaglia preme «Annulla»
   sulla stessa riga, che resta dov'è. */
export function Assegna({ indietro, apri, onCambia, mioId }) {
  const [persone, setPersone] = useState(null);
  const [conta, setConta] = useState({});
  const [tutte, setTutte] = useState(false);
  const [persona, setPersona] = useState(null);
  const [guasto, setGuasto] = useState(false);

  const carica = useCallback(async () => {
    try {
      const [p, n] = await Promise.all([getPersoneAttive(), contaPerPersona()]);
      setPersone(p); setConta(n); setGuasto(false);
    } catch { setGuasto(true); }
  }, []);
  useEffect(() => { carica(); }, [carica]);

  const { primi, altri } = useMemo(() => perAssegnare(persone ?? [], mioId, conta), [persone, mioId, conta]);
  const scelta = persone?.find((p) => p.id === persona) ?? null;
  const testa = <button type="button" className="cl-indietro" onClick={indietro}><Icon name="chevron-left" size={20} /> Torna all'elenco</button>;

  if (scelta) {
    return (
      <div className="cl-scheda">
        {testa}
        <Suoi key={scelta.id} persona={scelta} quanti={conta[scelta.id] ?? 0} apri={apri}
          cambiaPersona={() => { setPersona(null); carica(); }}
          onCambia={(delta) => {
            if (delta) setConta((c) => ({ ...c, [scelta.id]: Math.max(0, (c[scelta.id] ?? 0) + delta) }));
            else contaPerPersona().then(setConta).catch(() => {});
            onCambia?.();
          }} />
      </div>
    );
  }
  return (
    <div className="cl-scheda">
      {testa}
      <section className="cl-blocco">
        <h2 className="cl-nome">Assegna i clienti</h2>
        {guasto ? (
          <React.Fragment>
            <p className="cl-nota">Non si carica l'elenco dei colleghi. Controlla la connessione e riprova.</p>
            <button type="button" className="adm-btn" onClick={carica}>Riprova</button>
          </React.Fragment>
        ) : !persone ? <p className="cl-nota">Carico i colleghi…</p> : (
          <React.Fragment>
            <p className="cl-nota">Scegli un collega: vedi i suoi clienti, li assegni o li togli al volo. Le modifiche valgono finché non si ricarica l'Excel dei clienti: da lì comanda l'Excel.</p>
            <div className="cl-colleghi">
              {(tutte ? [...primi, ...altri] : primi).map((p) => (
                <button key={p.id} type="button" className="cl-collega" onClick={() => setPersona(p.id)}>
                  <span><b>{nomeDi(p)}{p.id === mioId ? " (tu)" : ""}</b><span>{p.zone?.nome ?? ""}</span></span>
                  <span className="cl-collega-n">{conta[p.id] ?? 0}<span> {conta[p.id] === 1 ? "cliente" : "clienti"}</span></span>
                </button>
              ))}
            </div>
            {altri.length > 0 && <button type="button" className="adm-btn ghost" aria-expanded={tutte} onClick={() => setTutte((v) => !v)}>{tutte ? "Meno colleghi" : "Altri colleghi"}</button>}
          </React.Fragment>
        )}
      </section>
    </div>
  );
}

/** Il nome di chi segue, come arriva dal database. */
const nomi = (l) => l.map(nomeDi).filter(Boolean);

function Suoi({ persona, quanti, apri, cambiaPersona, onCambia }) {
  const [q, setQ] = useState("");
  const [suoi, setSuoi] = useState(null);         // l'elenco com'era quando si è aperto: le righe non saltano via
  const [trovati, setTrovati] = useState(null);
  const [chi, setChi] = useState({});             // { cliente: [persone] }, com'è adesso
  const [guasto, setGuasto] = useState(false);
  const [busy, setBusy] = useState(() => new Set());
  const [esiti, setEsiti] = useState({});         // { cliente: { testo, tono, rimedio } }
  const nome = nomeDi(persona);
  const [ancora, setAncora] = useState(0);        // +1 = si riprova la ricerca
  const t = q.trim();

  const aggiungiChi = useCallback(async (righe) => {
    const m = await chiLiSegue(righe.map((r) => r.id));
    setChi((c) => ({ ...c, ...Object.fromEntries(righe.map((r) => [r.id, m[r.id] ?? []])) }));
  }, []);
  const carica = useCallback(async () => {
    try { const r = await clientiDi(persona.id); await aggiungiChi(r); setSuoi(r); setGuasto(false); }
    catch { setGuasto(true); }
  }, [persona.id, aggiungiChi]);
  useEffect(() => { carica(); }, [carica]);

  useEffect(() => {
    if (t.length < 2) { setTrovati(null); return undefined; }
    let vivo = true;
    const attesa = setTimeout(async () => {
      try {
        const r = await getOfficine({ q: t, vista: "tutti", limit: 30, offset: 0 });
        await aggiungiChi(r.righe);
        if (vivo) { setTrovati(r); setGuasto(false); }
      } catch { if (vivo) setGuasto(true); }
    }, 350);
    return () => { vivo = false; clearTimeout(attesa); };
  }, [t, ancora, aggiungiChi]);

  /* Cambia chi segue una riga. `prima` e `dopo` sono elenchi di persone: così
     «Annulla» è lo stesso gesto, al contrario. */
  const cambia = async (r, prima, dopo, dice, annulla = true) => {
    setBusy((b) => new Set(b).add(r.id)); setEsiti((e) => ({ ...e, [r.id]: null }));
    const c_e = (l) => l.some((p) => p.id === persona.id);
    try {
      await cambiaChiSegue(r.id, prima.map((p) => p.id), dopo.map((p) => p.id));
      setChi((c) => ({ ...c, [r.id]: dopo }));
      const d = { testo: dice, rimedio: annulla ? { testo: "Annulla", etichetta: `Annulla: ${r.ragione_sociale}`, fai: () => cambia(r, dopo, prima, "Fatto: è come prima.", false) } : null };
      setEsiti((e) => ({ ...e, [r.id]: d }));
      if (annulla) setTimeout(() => setEsiti((e) => (e[r.id] === d ? { ...e, [r.id]: { testo: dice } } : e)), DURA_ANNULLA);
      onCambia(Number(c_e(dopo)) - Number(c_e(prima)));
    } catch (e) {
      setEsiti((x) => ({ ...x, [r.id]: { testo: perche(e, "Modifica non salvata. Controlla la connessione e riprova."), tono: "male" } }));
      await aggiungiChi([r]).catch(() => {});
      onCambia(0);
    } finally { setBusy((b) => { const n = new Set(b); n.delete(r.id); return n; }); }
  };

  const righe = t.length < 2 ? suoi : trovati?.righe ?? null;
  return (
    <section className="cl-blocco">
      <button type="button" className="cl-cambia" onClick={cambiaPersona}><Icon name="users" size={18} /> Cambia collega</button>
      <h2 className="cl-nome">{nome}</h2>
      <p className="cl-nota">{quanti === 0 ? "Non segue ancora nessun cliente." : quanti === 1 ? "Segue 1 cliente." : `Segue ${quanti} clienti.`}</p>
      <form className="cl-cerca" role="search" onSubmit={(e) => e.preventDefault()}>
        <Icon name="search" size={22} />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" placeholder="Cerca un cliente…"
          aria-label={`Cerca un cliente da assegnare a ${nome}: nome, città, codice o telefono`} />
      </form>

      {guasto ? (
        <div className="cl-vuoto">
          <p>Non si carica l'elenco dei clienti. Controlla la connessione e riprova.</p>
          <button type="button" className="adm-btn" onClick={() => (t.length < 2 ? carica() : setAncora((n) => n + 1))}>Riprova</button>
        </div>
      ) : !righe ? <p className="cl-nota">{t.length < 2 ? "Carico i clienti…" : "Cerco…"}</p>
        : righe.length === 0 ? (
          <p className="cl-vuoto">{t.length < 2 ? "Scrivi qui sopra il nome di un cliente per assegnarglielo." : `Nessun cliente per «${t}». Prova con meno lettere o un'altra parola.`}</p>
        ) : (
          <React.Fragment>
            <h3 className="cl-sotto">{t.length < 2 ? "I suoi clienti" : "Clienti trovati"}</h3>
            <ul className="cl-righe">
              {righe.map((r) => {
                const ora = chi[r.id] ?? [];
                const suo = ora.some((p) => p.id === persona.id);
                const altri = ora.filter((p) => p.id !== persona.id);
                const occupato = busy.has(r.id);
                const molti = altri.length > 1;
                const nAltri = elenco(nomi(altri));
                return (
                  <li key={r.id} className={`cl-assegna ${suo ? "suo" : ""}`}>
                    <button type="button" className="cl-riga-chi" onClick={() => apri(r.id)}>
                      <b>{r.ragione_sociale}</b>
                      <span>{[r.codice_cliente, citta(r)].filter(Boolean).join(" · ") || "senza codice"}</span>
                      {altri.length > 0 && <span className="cl-riga-agenti"><Icon name="users" size={13} /> {suo ? "anche " : ""}{nAltri}</span>}
                    </button>
                    {/* appena cambiato: sulla riga resta solo com'è andata, e «Annulla» */}
                    {!esiti[r.id]?.rimedio && <span className="cl-tasti">
                      {suo ? (
                        <button type="button" className="adm-btn ghost" disabled={occupato} aria-label={`Togli ${r.ragione_sociale} a ${nome}`}
                          onClick={() => cambia(r, ora, altri, `Tolto a ${nome}.`)}><Icon name="x" size={16} /> Togli</button>
                      ) : altri.length === 0 ? (
                        <button type="button" className="adm-btn" disabled={occupato} aria-label={`Assegna ${r.ragione_sociale} a ${nome}`}
                          onClick={() => cambia(r, ora, [persona], `Assegnato a ${nome}.`)}><Icon name="plus" size={16} /> Assegna</button>
                      ) : (
                        <React.Fragment>
                          <button type="button" className="adm-btn" disabled={occupato} aria-label={`Assegna ${r.ragione_sociale} a ${nome} insieme a ${nAltri}`}
                            onClick={() => cambia(r, ora, [...ora, persona], `Adesso lo seguono ${elenco(nomi([...altri, persona]))}.`)}>Insieme {molti ? "a loro" : `a ${nAltri}`}</button>
                          <button type="button" className="adm-btn" disabled={occupato} aria-label={`Assegna ${r.ragione_sociale} a ${nome} al posto di ${nAltri}`}
                            onClick={() => cambia(r, ora, [persona], `Passato a ${nome}. Non lo ${molti ? "seguono" : "segue"} più ${nAltri}.`)}>Al posto {molti ? "loro" : `di ${nAltri}`}</button>
                        </React.Fragment>
                      )}
                    </span>}
                    <Detto {...esiti[r.id]} />
                  </li>
                );
              })}
            </ul>
            {t.length >= 2 && trovati.totale > righe.length && <p className="cl-nota">Qui vedi i primi {righe.length} di {trovati.totale}: scrivi qualche lettera in più.</p>}
          </React.Fragment>
        )}
    </section>
  );
}
