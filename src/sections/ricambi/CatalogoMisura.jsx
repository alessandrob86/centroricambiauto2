import React from "react";
import { Icon } from "../../components/Icon.jsx";
import * as api from "./api.js";
import {
  cercaInFamiglia, misureDelTipo, valoreMisura, scartoTesto, applicazioniInBreve, mm, mappaAlternative,
} from "./misure.js";
import { DisegnoPezzo } from "./Disegni.jsx";

const { useState, useMemo, useEffect } = React;

/* ============================================================
   CATALOGO A MISURA — per ora le crociere; lo stesso motore servirà alle
   cuffie e agli altri pezzi che si cercano col calibro.

   Una casella sola: due numeri sono misure, un codice è un codice, una
   parola è un'auto. Sotto la casella c'è sempre scritto cosa ha capito, e
   un tocco lo corregge. Per misura i risultati sono ordinati dal più vicino,
   con lo scarto scritto accanto a ogni quota («uguale», «−0,2»).
   La descrizione della famiglia (tipi, misure, guida, tolleranza) sta nel
   database: una famiglia nuova non chiede di toccare questo file.
   ============================================================ */

const TOLLERANZE = [0, 0.2, 0.5, 1];
const STATI = {
  verificato: { classe: "si", testo: "Verificato" },
  da_verificare: { classe: "boh", testo: "Da verificare" },
  obsoleto: { classe: "no", testo: "Non più in vendita" },
};
const CAPITO = { misura: "misura", codice: "codice", auto: "auto" };

export default function CatalogoMisura({ famiglia, articoli, foto, puoGestire, richiesta, onAggiornato }) {
  const [testo, setTesto] = useState("");
  const [forza, setForza] = useState(null);
  const [tipo, setTipo] = useState(null);
  const [tolleranza, setTolleranza] = useState(Number(famiglia.tolleranza ?? 0.5));
  const [guida, setGuida] = useState(false);
  const [aperto, setAperto] = useState(null);
  const [conVecchi, setConVecchi] = useState(false);
  const [tutti, setTutti] = useState(false);

  /* Dal riquadro del Desk o dalla ricerca di Ricambi: «q=27x82» oppure «id=…». */
  useEffect(() => {
    if (!richiesta) return;
    if (richiesta.q != null) { setTesto(richiesta.q); setForza(null); setAperto(null); }
    if (richiesta.id) setAperto(richiesta.id);
  }, [richiesta]);

  const { capito, risultati } = useMemo(
    () => cercaInFamiglia(articoli, famiglia, testo, { tolleranza, tipo, forza, conVecchi }),
    [articoli, famiglia, testo, tolleranza, tipo, forza, conVecchi]);

  /* Le alternative si calcolano una volta per tutto il catalogo: stesse
     misure o stesso codice originale, anche tra marche diverse. */
  const alternative = useMemo(() => mappaAlternative(articoli, famiglia), [articoli, famiglia]);

  const perTipo = useMemo(() => {
    const c = {};
    for (const a of articoli) c[a.tipo] = (c[a.tipo] ?? 0) + 1;
    return c;
  }, [articoli]);

  const articoloAperto = aperto ? articoli.find((a) => a.id === aperto) : null;
  if (articoloAperto) {
    return (
      <SchedaArticolo articolo={articoloAperto} famiglia={famiglia} foto={foto[articoloAperto.id]} fotoDi={foto}
        articoli={articoli} alternative={alternative[articoloAperto.id] ?? []} puoGestire={puoGestire}
        onChiudi={() => setAperto(null)} onApri={setAperto} onAggiornato={onAggiornato} />
    );
  }

  const scrivi = (t) => { setTesto(t); setForza(null); setTutti(false); };
  const elenco = capito.tipo === "vuoto"
    ? (tutti ? articoli.filter((a) => (!tipo || a.tipo === tipo) && (conVecchi || a.stato !== "obsoleto")).map((a) => ({ articolo: a })) : [])
    : risultati;

  return (
    <div className="ric-catalogo">
      <div className="ric-cerca">
        <label className="ric-cerca-box">
          <Icon name="search" size={20} />
          <input type="search" value={testo} onChange={(e) => scrivi(e.target.value)} autoComplete="off"
            placeholder="Misure (43,2 26), codice o auto" aria-label={`Cerca in ${famiglia.nome}`} />
        </label>
        {capito.tipo !== "vuoto" ? (
          <div className="ric-capito">
            <span>Cerco per</span>
            <b className="ric-capito-cosa">{CAPITO[capito.tipo]}</b>
            {capito.tipo === "misura" && <span className="ric-sotto">{capito.numeri.map(mm).join(" × ")} mm</span>}
            <span className="ric-sotto">No, cerca per:</span>
            {Object.keys(CAPITO).filter((k) => k !== capito.tipo).map((k) => (
              <button key={k} type="button" className="ric-pillola" onClick={() => setForza(k)}>{CAPITO[k]}</button>
            ))}
          </div>
        ) : (
          <div className="ric-capito">
            <span className="ric-sotto">Per esempio:</span>
            {(famiglia.esempi ?? []).map((e) => (
              <button key={e} type="button" className="ric-pillola" onClick={() => scrivi(e)}>{e}</button>
            ))}
          </div>
        )}
      </div>

      <div className="ric-comandi">
        <div className="ric-gruppo" role="group" aria-label="Tipo">
          <button type="button" className={`ric-pillola ${!tipo ? "on" : ""}`} aria-pressed={!tipo} onClick={() => setTipo(null)}>Tutte</button>
          {(famiglia.tipi ?? []).map((t) => (
            <button key={t.codice} type="button" className={`ric-pillola ${tipo === t.codice ? "on" : ""}`}
              aria-pressed={tipo === t.codice} onClick={() => setTipo(t.codice)} title={t.spiega}>
              {t.nome} <span className="ric-conta">{perTipo[t.codice] ?? 0}</span>
            </button>
          ))}
        </div>
        {capito.tipo === "misura" && (
          <div className="ric-gruppo" role="group" aria-label="Tolleranza">
            <span className="ric-etichetta-in-riga">Tolleranza</span>
            {TOLLERANZE.map((t) => (
              <button key={t} type="button" className={`ric-pillola ${tolleranza === t ? "on" : ""}`}
                aria-pressed={tolleranza === t} onClick={() => setTolleranza(t)}>
                {t === 0 ? "Esatta" : `±${mm(t)} mm`}
              </button>
            ))}
          </div>
        )}
        <button type="button" className={`ric-pillola ric-guida-btn ${guida ? "on" : ""}`} aria-expanded={guida} onClick={() => setGuida((g) => !g)}>
          <Icon name="info" size={14} /> Come si misura?
        </button>
      </div>

      {guida && <Guida famiglia={famiglia} tipo={tipo} />}

      {capito.tipo === "vuoto" && !tutti ? (
        <div className="ric-vuoto">
          <span>{articoli.length} {famiglia.nome.toLowerCase()} nel catalogo. Scrivi le misure, un codice o un'auto.</span>
          <button type="button" className="adm-btn ghost mini" onClick={() => setTutti(true)}>Mostrale tutte</button>
        </div>
      ) : elenco.length === 0 ? (
        <div className="ric-vuoto">
          <span>
            {capito.tipo === "misura"
              ? (tolleranza === 0 ? "Nessun pezzo con queste misure esatte." : `Nessun pezzo con queste misure entro ±${mm(tolleranza)} mm.`)
              : `Nessun pezzo trovato per «${testo.trim()}».`}
          </span>
          {capito.tipo === "misura" && tolleranza < 1 && (
            <button type="button" className="adm-btn mini" onClick={() => setTolleranza(1)}>Allarga a ±1 mm</button>
          )}
          {capito.tipo === "misura" && !guida && (
            <button type="button" className="adm-btn ghost mini" onClick={() => setGuida(true)}>Come si misura?</button>
          )}
          {tipo && <button type="button" className="adm-btn ghost mini" onClick={() => setTipo(null)}>Cerca in tutti i tipi</button>}
        </div>
      ) : (
        <React.Fragment>
          <div className="ric-barra">
            <span className="ric-sotto">
              {elenco.length} {elenco.length === 1 ? "pezzo" : "pezzi"}{capito.tipo === "misura" ? " · dal più vicino alle misure" : ""}
            </span>
            {capito.tipo !== "codice" && (
              <label className="adm-check"><input type="checkbox" checked={conVecchi} onChange={(e) => setConVecchi(e.target.checked)} /> Anche i pezzi non più in vendita</label>
            )}
          </div>
          <ul className="ric-righe">
            {elenco.map((r) => (
              <RigaArticolo key={r.articolo.id} r={r} famiglia={famiglia} foto={foto[r.articolo.id]}
                alternative={alternative[r.articolo.id] ?? []} onApri={() => setAperto(r.articolo.id)} />
            ))}
          </ul>
        </React.Fragment>
      )}
    </div>
  );
}

function RigaArticolo({ r, famiglia, foto, alternative, onApri }) {
  const a = r.articolo;
  const nomeTipo = famiglia.tipi?.find((t) => t.codice === a.tipo)?.nome ?? a.tipo;
  const scarti = Object.fromEntries((r.righe ?? []).map((x) => [x.chiave, x.scarto]));
  const stato = STATI[a.stato] ?? STATI.da_verificare;
  const app = r.applicazioni ?? a.applicazioni;
  return (
    <li>
      <button type="button" className="ric-riga" onClick={onApri}>
        <span className="ric-riga-foto">
          {foto ? <img src={foto} alt="" loading="lazy" /> : <DisegnoPezzo tipo={a.tipo} />}
        </span>
        <span className="ric-riga-testa">
          <b>{a.codice}</b>
          <span className="ric-sotto">{nomeTipo}{a.marca ? ` · ${a.marca}` : ""}</span>
          {r.codice && r.codice.tipo !== "fornitore" && (
            <span className="ric-sotto">trovato col codice {r.codice.tipo === "oe" ? "originale" : ""} {r.codice.codice}</span>
          )}
        </span>
        <span className="ric-riga-misure">
          {misureDelTipo(famiglia, a.tipo).filter((m) => a.misure?.[m.chiave] != null).map((m) => (
            <span key={m.chiave} className={`ric-misura ${scarti[m.chiave] != null ? "presa" : ""}`}>
              {m.nome} <b>{valoreMisura(a.misure[m.chiave])}</b>
              {scarti[m.chiave] != null && <em className={Math.abs(scarti[m.chiave]) < 0.005 ? "uguale" : ""}>{scartoTesto(scarti[m.chiave])}</em>}
            </span>
          ))}
        </span>
        <span className="ric-riga-app">
          {applicazioniInBreve(app)}
          {alternative.length > 0 && (
            <span className="ric-riga-alt">
              ≈ {alternative.slice(0, 3).map((x) => `${x.articolo.marca ?? ""} ${x.articolo.codice}`.trim()).join(", ")}
              {alternative.length > 3 ? ` e altre ${alternative.length - 3}` : ""}
            </span>
          )}
        </span>
        <span className="ric-riga-stato">
          <span className={`ric-chip ${stato.classe}`}>{stato.testo}</span>
          <Icon name="chevron-right" size={18} />
        </span>
      </button>
    </li>
  );
}

function Guida({ famiglia, tipo }) {
  const tipi = (famiglia.tipi ?? []).filter((t) => !tipo || t.codice === tipo);
  const [evidenzia, setEvidenzia] = useState(null);
  return (
    <section className="ric-guida" aria-label="Come si misura">
      {tipi.map((t) => (
        <div key={t.codice} className="ric-guida-tipo">
          <div className="ric-guida-disegno"><DisegnoPezzo tipo={t.codice} evidenzia={evidenzia?.tipo === t.codice ? evidenzia.misura : null} /></div>
          <div>
            <h3>{t.nome}</h3>
            {t.spiega && <p className="ric-sotto">{t.spiega}</p>}
            <ul className="ric-guida-voci">
              {(famiglia.guida?.[t.codice] ?? []).map((g) => {
                const m = t.misure.find((x) => x.chiave === g.misura);
                return (
                  <li key={g.misura} onMouseEnter={() => setEvidenzia({ tipo: t.codice, misura: g.misura })}
                    onFocus={() => setEvidenzia({ tipo: t.codice, misura: g.misura })} tabIndex={0}>
                    <b>{m?.nome ?? g.misura}</b> {g.testo}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      ))}
      {famiglia.guida?.consiglio && <p className="ric-guida-consiglio"><Icon name="info" size={14} /> {famiglia.guida.consiglio}</p>}
    </section>
  );
}

function SchedaArticolo({ articolo: a, famiglia, foto, fotoDi, articoli, alternative, puoGestire, onChiudi, onApri, onAggiornato }) {
  const t = famiglia.tipi?.find((x) => x.codice === a.tipo);
  const misure = misureDelTipo(famiglia, a.tipo).filter((m) => a.misure?.[m.chiave] != null);
  const valori = Object.fromEntries(misure.map((m) => [m.chiave, valoreMisura(a.misure[m.chiave])]));
  const stato = STATI[a.stato] ?? STATI.da_verificare;
  const sostituto = a.sostituito_da ? articoli.find((x) => x.id === a.sostituito_da) : null;
  const oe = (a.codici ?? []).filter((c) => c.tipo === "oe");
  const altri = (a.codici ?? []).filter((c) => c.tipo !== "oe");

  return (
    <div className="ric-scheda-pezzo">
      <button type="button" className="ric-indietro" onClick={onChiudi}><Icon name="chevron-left" size={16} /> Torna ai risultati</button>

      <div className="ric-pezzo-testa">
        <div className="ric-pezzo-foto">
          {foto ? <img src={foto} alt={`${t?.nome ?? ""} ${a.codice}`} /> : <DisegnoPezzo tipo={a.tipo} valori={valori} />}
        </div>
        <div className="ric-pezzo-dati">
          <span className="ric-testata-occhiello">{famiglia.nome} · {t?.nome ?? a.tipo}</span>
          <h2 className="ric-pezzo-codice">{a.codice} <Copia testo={a.codice} /></h2>
          <span className="ric-sotto">{a.marca}{a.fonte ? ` · da ${a.fonte}` : ""}</span>
          <div className="ric-pezzo-stato">
            <span className={`ric-chip ${stato.classe}`}>{stato.testo}</span>
            {a.stato === "verificato" && a.verificato_il && <span className="ric-sotto">il {new Date(a.verificato_il).toLocaleDateString("it-IT")}</span>}
            {sostituto && (
              <button type="button" className="ric-pillola" onClick={() => onApri(sostituto.id)}>Sostituito da {sostituto.codice} →</button>
            )}
          </div>
          {a.note?.length > 0 && (
            <ul className="ric-pezzo-note">{a.note.map((n) => <li key={n}>{n}</li>)}</ul>
          )}
          <dl className="ric-pezzo-misure">
            {misure.map((m) => (
              <div key={m.chiave}><dt>{m.nome}</dt><dd>{valoreMisura(a.misure[m.chiave])}{m.unita ? <small> {m.unita}</small> : null}</dd></div>
            ))}
          </dl>
        </div>
        {foto && <div className="ric-pezzo-disegno"><DisegnoPezzo tipo={a.tipo} valori={valori} /></div>}
      </div>

      <section className="ric-pezzo-sezione">
        <h3>Alternative <span className="ric-conta">{alternative.length}</span></h3>
        {alternative.length === 0 ? (
          <p className="ric-sotto">Nessun altro pezzo con le stesse misure o lo stesso codice originale.</p>
        ) : (
          <ul className="ric-righe">
            {alternative.map((x) => (
              <li key={x.articolo.id}>
                <button type="button" className="ric-riga" onClick={() => onApri(x.articolo.id)}>
                  <span className="ric-riga-foto">
                    {fotoDi[x.articolo.id] ? <img src={fotoDi[x.articolo.id]} alt="" loading="lazy" /> : <DisegnoPezzo tipo={x.articolo.tipo} />}
                  </span>
                  <span className="ric-riga-testa">
                    <b>{x.articolo.codice}</b>
                    <span className="ric-sotto">{x.articolo.marca}</span>
                  </span>
                  <span className="ric-riga-misure">
                    {misureDelTipo(famiglia, x.articolo.tipo).filter((m) => x.articolo.misure?.[m.chiave] != null).map((m) => (
                      <span key={m.chiave} className="ric-misura">{m.nome} <b>{valoreMisura(x.articolo.misure[m.chiave])}</b></span>
                    ))}
                  </span>
                  <span className="ric-riga-app">
                    {x.stesseMisure && <span className="ric-motivo">{x.senza.length ? `Misure confrontate uguali · da controllare: ${x.senza.join(", ").toLowerCase()}` : "Stesse misure"}</span>}
                    {x.oeComuni.length > 0 && <span className="ric-motivo">Stesso codice originale {x.oeComuni[0]}</span>}
                  </span>
                  <span className="ric-riga-stato"><Icon name="chevron-right" size={18} /></span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {alternative.length > 0 && <p className="ric-sotto">Prima di consegnare il pezzo, confronta le misure con quello vecchio.</p>}
      </section>

      {(oe.length > 0 || altri.length > 0) && (
        <section className="ric-pezzo-sezione">
          <h3>Codici</h3>
          <ul className="ric-codici">
            {altri.map((c) => <li key={`${c.tipo}${c.codice}`}><span className="ric-sotto">{c.tipo === "alias" ? "Anche detto" : "Nostro"}</span> <b>{c.codice}</b> <Copia testo={c.codice} /></li>)}
            {oe.map((c) => (
              <li key={`oe${c.codice}`}><span className="ric-sotto">Originale{c.marche?.length ? ` ${c.marche.join(", ")}` : ""}</span> <b>{c.codice}</b> <Copia testo={c.codice} /></li>
            ))}
          </ul>
        </section>
      )}

      <section className="ric-pezzo-sezione">
        <h3>Su quali auto va <span className="ric-conta">{a.applicazioni?.length ?? 0}</span></h3>
        {a.applicazioni?.length ? (
          <div className="ric-tabella-scorre">
            <table className="ric-tabella">
              <thead><tr><th>Marca</th><th>Modello</th><th>Motore</th><th>Anni</th><th>Pag.</th></tr></thead>
              <tbody>
                {a.applicazioni.map((x, i) => (
                  <tr key={i}><td>{x.marca}</td><td>{x.modello}</td><td>{x.motore}</td><td className="num">{x.anni}</td><td className="num">{x.pagina ?? ""}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="ric-sotto">Nessuna auto indicata nel catalogo.</p>}
      </section>

      {puoGestire && <PannelloManager articolo={a} articoli={articoli} onAggiornato={onAggiornato} />}
    </div>
  );
}

function Copia({ testo }) {
  const [fatto, setFatto] = useState(false);
  const copia = async () => {
    try { await navigator.clipboard.writeText(testo); setFatto(true); setTimeout(() => setFatto(false), 1400); }
    catch { /* resta selezionabile a mano */ }
  };
  return (
    <button type="button" className="ric-copia" onClick={copia} title="Copia il codice" aria-label={`Copia ${testo}`}>
      <Icon name={fatto ? "check-circle-2" : "copy"} size={13} />{fatto ? " Copiato" : ""}
    </button>
  );
}

/* Il manager controlla il pezzo: lo segna verificato, scrive una nota per il
   banco, o lo segna vecchio indicando chi lo sostituisce. */
function PannelloManager({ articolo: a, articoli, onAggiornato }) {
  const [stato, setStato] = useState(a.stato);
  const [note, setNote] = useState((a.note ?? []).join("\n"));
  const [sostituto, setSostituto] = useState(articoli.find((x) => x.id === a.sostituito_da)?.codice ?? "");
  const [messaggio, setMessaggio] = useState(null);
  const [salvo, setSalvo] = useState(false);

  const salva = async (campi, ok) => {
    setSalvo(true); setMessaggio(null);
    try { onAggiornato(await api.aggiornaArticolo(a.id, campi)); setMessaggio(ok); }
    catch (e) { setMessaggio(e.message); }
    finally { setSalvo(false); }
  };

  const salvaTutto = () => {
    let sostituito_da = null;
    if (stato === "obsoleto" && sostituto.trim()) {
      const s = articoli.find((x) => x.codice.toUpperCase() === sostituto.trim().toUpperCase() && x.id !== a.id);
      if (!s) { setMessaggio(`Non trovo il pezzo «${sostituto.trim()}» in questo catalogo.`); return; }
      sostituito_da = s.id;
    }
    const righe = note.split("\n").map((r) => r.trim()).filter(Boolean);
    salva({ stato, note: righe, sostituito_da }, "Salvato.");
  };

  return (
    <section className="ric-pezzo-sezione ric-manager">
      <h3>Per i manager</h3>
      <div className="ric-gruppo" role="group" aria-label="Stato del pezzo">
        <button type="button" className={`ric-pillola ${stato === "verificato" ? "on" : ""}`} onClick={() => setStato("verificato")}>Verificato: le misure sono giuste</button>
        <button type="button" className={`ric-pillola ${stato === "da_verificare" ? "on" : ""}`} onClick={() => setStato("da_verificare")}>Da verificare</button>
        <button type="button" className={`ric-pillola ${stato === "obsoleto" ? "on" : ""}`} onClick={() => setStato("obsoleto")}>Non più in vendita</button>
      </div>
      {stato === "obsoleto" && (
        <label className="adm-fld"><span>Sostituito da (codice, facoltativo)</span>
          <input value={sostituto} onChange={(e) => setSostituto(e.target.value)} placeholder="JO-0101" /></label>
      )}
      <label className="adm-fld"><span>Note per il banco (una per riga)</span>
        <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Su questo modello chiedi sempre se è 4×4 (a trazione integrale)." /></label>
      <div className="ric-form-piede">
        <button type="button" className="adm-btn" onClick={salvaTutto} disabled={salvo}><Icon name="save" size={14} /> {salvo ? "Salvataggio…" : "Salva"}</button>
        {messaggio && <span className="ric-sotto" role="status">{messaggio}</span>}
      </div>
    </section>
  );
}
