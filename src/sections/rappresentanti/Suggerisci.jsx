import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { useAuth } from "../../lib/auth.jsx";
import { Finestra } from "../andamento/comuni.jsx";
import { Ingresso } from "../andamento/index.jsx";
import { minuti, daIso } from "./giro.js";
import { corto, nomeGiorno, visiteDette } from "./parole.js";
import Settimane from "./Settimane.jsx";
import { SCOPI, nomeGruppo, zoneDi, mattina, pomeriggio, daAdesso, postoIn } from "./suggerisci.js";

const { useState, useMemo } = React;

/* ============================================================
   IL GIRO SUGGERITO — la persona dice che settimana, chi, dove e quando, il programma sceglie i clienti e mette in fila le visite.
   È già tutto compilato: chi ha fretta preme solo «Prepara il giro».
   ============================================================ */

const senzaZero = (t) => String(t ?? "").replace(/^0/, "");
const fra = (x) => `${senzaZero(x.dalle)} – ${senzaZero(x.alle)}`;
const cambia = (insieme, x) => { const n = new Set(insieme); if (n.has(x)) n.delete(x); else n.add(x); return n; };

/** Come comincia un giorno: quello che c'è già scritto, e per oggi da adesso in poi. */
function inizio(d, o, oggi) {
  const intero = { dalle: o.parti, alle: o.rientro };
  const adesso = d.data === oggi && !d.tappe.length ? daAdesso(o) : {};
  if (!d.gira || !adesso) return { come: "no", ...intero };
  const suo = d.dalle ? { dalle: adesso.dalle > d.dalle ? adesso.dalle : d.dalle, alle: d.alle } : adesso;
  if (suo.dalle && minuti(suo.alle) - minuti(suo.dalle) < 60) return { come: "no", ...intero };
  if (!suo.dalle) return { come: "tutto", ...intero };
  const uguale = (x) => x.dalle === suo.dalle && x.alle === suo.alle;
  return { come: uguale(mattina(o)) ? "mattina" : uguale(pomeriggio(o)) ? "pomeriggio" : "mio", ...suo };
}

export default function Suggerisci({ g, lunedi, onSettimana, onChiudi, onFatto }) {
  const { user } = useAuth(), ricordo = g.opzioni.suggerito ?? {};
  const [chi, setChi] = useState(() => (Array.isArray(ricordo.chi) && ricordo.chi.length ? new Set(ricordo.chi) : null));   // null = decide il programma
  const [zone, setZone] = useState(() => new Set(ricordo.zone ?? []));                                                     // vuoto = tutte
  const [quante, setQuante] = useState(g.opzioni.quante), [fermata, setFermata] = useState(g.opzioni.visita), [apri, setApri] = useState(false);
  const o = { ...g.opzioni, quante, visita: fermata }, futuri = g.giorni.map((d, k) => k).filter((k) => g.giorni[k].data >= g.oggi);
  const [quando, setQuando] = useState(() => g.giorni.map((d) => inizio(d, g.opzioni, g.oggi)));
  /* cambiata la settimana, i giorni ricominciano da come sono in quella; chi, dove e quanto restano scelti */
  const di = g.pronto ? g.settimana.di : null, [letta, setLetta] = useState(di);
  if (di && di !== letta) { setLetta(di); setQuando(g.giorni.map((d) => inizio(d, g.opzioni, g.oggi))); }

  const pronti = g.pronto && !g.lavoro && g.gruppi !== undefined && g.piano !== undefined, conAcquisti = g.gruppi?.size > 0;
  /* chi si può proporre: ha un punto sulla mappa e non si è visto da poco */
  const possibili = useMemo(() => g.clienti.filter((c) => c.lat != null && (g.urgenze.get(c.id)?.u ?? 0) > 0), [g.clienti, g.urgenze]);
  const areeTutte = useMemo(() => zoneDi(g.clienti), [g.clienti]), scelte = areeTutte.filter((z) => zone.has(z.nome));
  const altrove = g.clienti.filter((c) => c.lat != null && g.urgenze.get(c.id)?.altrove).length;
  const gruppoDi = (c) => g.urgenze.get(c.id)?.gruppo ?? "bene";
  /* se la persona non ha mai scelto: prima chi va recuperato, e gli altri solo se servono a riempire la settimana */
  const solito = useMemo(() => {
    const s = new Set(), quanti = (id) => possibili.filter((c) => gruppoDi(c) === id).length; let n = 0;
    for (const { id } of SCOPI) if (s.size < 3 || n < g.opzioni.quante * 5) { s.add(id); n += quanti(id); }
    return s;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cambia solo quando cambiano gli acquisti o i clienti
  }, [possibili]);
  const voluti = chi ?? solito, tutti = SCOPI.every((s) => voluti.has(s.id)), inZona = (c) => !scelte.length || scelte.some((z) => z.ids.has(c.id)), vaBene = (c) => !conAcquisti || voluti.has(gruppoDi(c));

  const giorno = (k) => { const q = quando[k]; return q.come === "no" ? null : q.come === "tutto" ? {} : q.come === "mattina" ? mattina(o) : q.come === "pomeriggio" ? pomeriggio(o) : { dalle: q.dalle, alle: q.alle }; };
  const storto = futuri.find((k) => quando[k].come === "mio" && !(minuti(quando[k].alle) - minuti(quando[k].dalle) >= 60));
  const giaMesse = futuri.reduce((a, k) => a + g.giorni[k].tappe.length, 0), liberi = possibili.filter((c) => !g.usati.has(c.id));
  const buoni = liberi.filter((c) => inZona(c) && vaBene(c)), giorni = futuri.filter((k) => giorno(k));
  const posti = giorni.reduce((a, k) => a + Math.max(0, postoIn(o, giorno(k)) - g.giorni[k].tappe.length), 0);

  const vai = (daCapo) => {
    const insieme = new Set((daCapo ? possibili : liberi).filter((c) => inZona(c) && vaBene(c)).map((c) => c.id));
    const suggerito = { ...(chi ? { chi: [...chi] } : {}), ...(scelte.length ? { zone: scelte.map((z) => z.nome) } : {}) };
    onFatto({ fra: insieme, quando: g.giorni.map((_, k) => (futuri.includes(k) ? giorno(k) : null)), opzioni: { quante, visita: fermata, suggerito }, daCapo });
  };
  const aperta = () => { setApri(false); g.rileggiAcquisti(); };
  const fermo = !pronti || !giorni.length || storto != null;
  const conto = !pronti ? (g.lavoro ?? (g.gruppi === undefined ? "Leggo gli acquisti…" : "Guardo le altre settimane…"))
    : storto != null ? `Controlla l'orario di ${nomeGiorno(g.giorni[storto].data)}.`
    : !giorni.length ? "Scegli almeno un giorno in cui giri."
    : !buoni.length ? "Con queste scelte non c'è nessun cliente da proporre."
    : !posti ? "I giorni scelti sono già pieni."
    : buoni.length < posti ? `${buoni.length === 1 ? "Un cliente" : `${buoni.length} clienti`} per ${visiteDette(posti)}: se vuoi riempire i giorni, allarga la scelta.`
    : `Scelgo fra ${buoni.length} clienti. Ci stanno fino a ${visiteDette(posti)}.`;

  return (
    <Finestra titolo="Suggerisci un giro" onChiudi={onChiudi} piede={(
      <div className="rv-sug-piede">
        <p role="status">{conto}</p>
        <div>
          {giaMesse > 0 && <button type="button" className="rv-btn grande" disabled={fermo} onClick={() => vai(true)}>Rifai da capo</button>}
          <button type="button" className="rv-btn oro grande" disabled={fermo || !buoni.length || !posti} onClick={() => vai(false)}><Icon name="route" size={19} /> {giaMesse > 0 ? "Riempi i posti liberi" : "Prepara il giro"}</button>
        </div>
      </div>
    )}>
      <div className="rv-sug rv-foglio alto">
        <section>
          <h4>Quale settimana vuoi preparare?</h4>
          <Settimane g={g} lunedi={lunedi} onScegli={onSettimana} />
        </section>

        <section>
          <h4>Chi vuoi andare a trovare?</h4>
          {g.gruppi === undefined ? <p role="status">Leggo gli acquisti…</p> : conAcquisti ? (
            <ul className="rv-sug-chi">
              <li className="tutti"><label>
                <input type="checkbox" checked={tutti} ref={(e) => { if (e) e.indeterminate = !tutti && voluti.size > 0; }} onChange={() => setChi(new Set(tutti ? [] : SCOPI.map((s) => s.id)))} />
                <span>Tutti</span><b>{possibili.filter(inZona).length}</b>
              </label></li>
              {SCOPI.map((s) => (
                <li key={s.id}><label>
                  <input type="checkbox" checked={voluti.has(s.id)} onChange={() => setChi(cambia(voluti, s.id))} />
                  <span>{nomeGruppo(s.id, g.gruppi)}</span><b>{possibili.filter((c) => gruppoDi(c) === s.id && inZona(c)).length}</b>
                </label></li>
              ))}
            </ul>
          ) : apri && g.porta ? <Ingresso dentro utente={user?.id} stato={g.porta} onAperta={aperta} /> : (
            <div className="rv-sug-porta">
              <p>{g.porta ? "Per scegliere chi non compra più, chi compra meno e chi può comprare di più, apri Andamento. Altrimenti parto da chi non vedi da più tempo." : g.gruppi ? "In Andamento non ci sono ancora dati: parto da chi non vedi da più tempo." : "Non riesco a leggere gli acquisti: parto da chi non vedi da più tempo."}</p>
              {g.porta ? <button type="button" className="rv-btn" onClick={() => setApri(true)}><Icon name="lock" size={17} /> Apri Andamento</button> : !g.gruppi && <button type="button" className="rv-btn" onClick={g.rileggiAcquisti}><Icon name="refresh-cw" size={16} /> Riprova</button>}
            </div>
          )}
          {pronti && altrove > 0 && <p className="rv-sug-gia">{altrove === 1 ? "Un cliente è già in un'altra settimana: non lo ripropongo." : `${altrove} clienti sono già in altre settimane: non li ripropongo.`}</p>}
          {g.piano === null && <p className="rv-sug-gia">Non riesco a leggere le altre settimane: potrei riproporti qualcuno che è già in un altro giro.</p>}
        </section>

        <section>
          <h4>In che zona?</h4>
          {!g.pronto || (g.lavoro && !areeTutte.length) ? <p role="status">Cerco i tuoi clienti sulla mappa…</p> : (
            <div className="rv-sug-zone">
              <button type="button" aria-pressed={!scelte.length} onClick={() => setZone(new Set())}>Tutte</button>
              {areeTutte.map((z) => <button key={z.nome} type="button" aria-pressed={zone.has(z.nome)} onClick={() => setZone(cambia(zone, z.nome))}>{z.nome} <b>{possibili.filter((c) => z.ids.has(c.id) && vaBene(c)).length}</b></button>)}
            </div>
          )}
        </section>

        <section>
          <h4>Quando sei libero?</h4>
          {!g.pronto ? <p role="status">Carico la settimana…</p> : <ul className="rv-sug-giorni">
            {futuri.map((k) => {
              const d = g.giorni[k], q = quando[k], metti = (x) => setQuando(quando.map((y, j) => (j === k ? { ...y, ...x } : y))), mezze = minuti(o.parti) < minuti(o.pranzo) && minuti(o.pranzo) + o.pausa < minuti(o.rientro);
              return (
                <li key={d.data} className={q.come === "no" ? "no" : ""}>
                  <span><b>{corto(d.data)} {daIso(d.data).getDate()}</b>{d.festa && <small>{d.festa}</small>}</span>
                  <select className="rv-campo" aria-label={`${nomeGiorno(d.data)}, quando giri`} value={q.come} onChange={(e) => metti({ come: e.target.value })}>
                    <option value="tutto">Tutto il giorno, {fra({ dalle: o.parti, alle: o.rientro })}</option>
                    {mezze && <option value="mattina">Mattina, {fra(mattina(o))}</option>}
                    {mezze && <option value="pomeriggio">Pomeriggio, {fra(pomeriggio(o))}</option>}
                    <option value="mio">{q.come === "mio" ? "Scelgo l'orario" : "Un altro orario"}</option>
                    <option value="no">Non giro</option>
                  </select>
                  {q.come === "mio" && (
                    <span className="ore">
                      <label>Dalle<input className="rv-campo" type="time" value={q.dalle} onChange={(e) => metti({ dalle: e.target.value })} /></label>
                      <label>Alle<input className="rv-campo" type="time" value={q.alle} onChange={(e) => metti({ alle: e.target.value })} /></label>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>}
        </section>

        <section>
          <h4>Quanto vuoi lavorare?</h4>
          <div className="rv-sug-quanto">
            <div><span id="rv-sug-visite">Visite al giorno</span>
              <span className="passi" role="group" aria-labelledby="rv-sug-visite">
                <button type="button" aria-label="Una visita in meno" disabled={quante <= 1} onClick={() => setQuante(quante - 1)}><Icon name="minus" size={20} /></button>
                <b aria-live="polite">{quante}</b>
                <button type="button" aria-label="Una visita in più" disabled={quante >= 15} onClick={() => setQuante(quante + 1)}><Icon name="plus" size={20} /></button>
              </span>
            </div>
            <label><span>Tempo per ogni cliente</span><select className="rv-campo" value={fermata} onChange={(e) => setFermata(Number(e.target.value))}>{[...new Set([15, 20, 30, 40, 50, 60, 90, fermata])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{m} minuti</option>)}</select></label>
          </div>
        </section>
      </div>
    </Finestra>
  );
}
