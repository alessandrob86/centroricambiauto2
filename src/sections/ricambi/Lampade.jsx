import React from "react";
import { Icon } from "../../components/Icon.jsx";
import * as api from "./api.js";
import { cambia, rinnova, useDispensa } from "../../lib/dispensa.js";
import { DatiVecchi } from "../../components/DatiVecchi.jsx";
import { LAMPADE, rileggiLampade } from "./cache.js";
import {
  normAttacco, elencoAttacchi, perAttacco, equivalenze, cerca, rispettoAllaSerie,
  coloreDaKelvin, strisciaKelvin, posizioneKelvin, coloreAParole, numeroIt, euro,
} from "./lampade.js";
import FormLampada from "./FormLampada.jsx";

const { useState, useEffect, useMemo } = React;

/* ============================================================
   LED O ALOGENA? — il confronto delle lampade al banco.

   Un gesto solo: si sceglie l'attacco (o si scrive un codice) e compaiono,
   una accanto all'altra, la lampada di serie, le altre marche e le L2F.
   Ogni scheda ha le stesse righe nello stesso ordine, così si confrontano
   a colpo d'occhio: forma, se si monta su strada, colore della luce,
   quanta luce, i dati e la frase da dire al cliente.
   I manager cambiano lo stato (in vendita, fino a esaurimento, tolta) e
   aggiungono o correggono le lampade; il database non lo lascia fare ad altri.
   ============================================================ */

const STRADA = {
  si: { classe: "si", testo: "Su strada: sì" },
  lista: { classe: "lista", testo: "Su strada: solo auto in lista" },
  no: { classe: "no", testo: "Solo fuori strada" },
  verificare: { classe: "boh", testo: "Su strada: da verificare" },
};
const STATO = {
  esaurimento: "Fino a esaurimento",
  tolta: "Tolta dal catalogo",
};
const TECNOLOGIA = { led: "LED", alogena: "Alogena", xeno: "Xeno", incandescenza: "Incandescenza" };
const RAFFREDDAMENTO = { ventola: "Ventola", dissipatore: "Dissipatore, senza ventola", nessuno: "Nessuno" };
const PICCOLE = new Set(["W5W", "C5W", "P21W", "P21/5W", "W21/5W", "T10", "W3W", "R5W", "R10W", "PY21W"]);

export default function Lampade({ puoGestire, fuoco }) {
  const voce = useDispensa(LAMPADE), dati = voce.dati;
  const [attacco, setAttacco] = useState("H7");
  const [testo, setTesto] = useState("");
  const [trovata, setTrovata] = useState(null);
  const [soloStrada, setSoloStrada] = useState(false);
  const [conTolte, setConTolte] = useState(false);
  const [modifica, setModifica] = useState(null);
  const [avviso, setAvviso] = useState(null);

  const carica = () => rinnova(LAMPADE).catch(() => {});

  /* Dal riquadro del Desk si arriva con l'attacco già scelto («lampade:H4»). */
  useEffect(() => {
    if (typeof fuoco === "string" && fuoco.startsWith("lampade:") && fuoco.length > 8) setAttacco(normAttacco(fuoco.slice(8)));
  }, [fuoco]);

  const lampade = useMemo(() => dati?.lampade ?? [], [dati]);
  const attacchi = useMemo(() => elencoAttacchi(lampade, conTolte && puoGestire), [lampade, conTolte, puoGestire]);
  const eq = useMemo(() => equivalenze(lampade), [lampade]);
  const elenco = useMemo(
    () => perAttacco(lampade, attacco, { conTolte: conTolte && puoGestire, soloStrada }),
    [lampade, attacco, conTolte, puoGestire, soloStrada]);
  const serie = useMemo(() => perAttacco(lampade, attacco).find((l) => l.fonte === "serie") ?? null, [lampade, attacco]);

  const scrivi = (t) => {
    setTesto(t);
    const r = cerca(lampade, t);
    if (r.attacco) setAttacco(r.attacco);
    setTrovata(r.lampada?.id ?? null);
  };

  const cambiaStato = async (l, stato) => {
    setAvviso(null);
    try {
      await api.cambiaStato(l.id, stato);
      cambia(LAMPADE, (d) => ({ ...d, lampade: d.lampade.map((x) => (x.id === l.id ? { ...x, stato } : x)) }));
      setAvviso(`«${l.nome}»: ${stato === "in_vendita" ? "di nuovo in vendita" : STATO[stato].toLowerCase()}.`);
    } catch (e) { setAvviso(e.message); }
  };

  if (!dati && voce.errore) {
    return (
      <div className="ric-vuoto">
        <strong><Icon name="alert-circle" size={16} /> {voce.errore.message}</strong>
        <button type="button" className="adm-btn ghost mini" onClick={carica}><Icon name="refresh-cw" size={13} /> Riprova</button>
      </div>
    );
  }
  if (!dati) return <div className="ric-vuoto">Caricamento delle lampade…</div>;

  if (modifica) {
    return (
      <FormLampada
        riga={modifica}
        l2f={lampade.filter((l) => l.fonte === "l2f")}
        onAnnulla={() => setModifica(null)}
        onSalvata={async (nome) => { setModifica(null); setAvviso(`Lampada «${nome}» salvata.`); await rileggiLampade().catch(() => {}); }}
      />
    );
  }

  const nomeAttacco = attacco || "—";

  return (
    <div className="ric-lampade">
      <div className="ric-cerca">
        <label className="ric-cerca-box">
          <Icon name="search" size={20} />
          <input type="search" value={testo} onChange={(e) => scrivi(e.target.value)}
            placeholder="Scrivi l'attacco (H7) o il codice della lampada"
            aria-label="Cerca un attacco o un codice" autoComplete="off" />
        </label>
        {testo.trim() && !trovata && !attacchi.includes(normAttacco(testo)) && (
          <p className="ric-sotto">Nessuna lampada con «{testo.trim()}». Prova con l'attacco, per esempio H7 o W5W.</p>
        )}
      </div>

      <div className="ric-attacchi" role="group" aria-label="Attacco">
        {attacchi.map((a) => (
          <button key={a} type="button" className={`ric-attacco ${a === attacco ? "on" : ""}`}
            aria-pressed={a === attacco} onClick={() => { setAttacco(a); setTrovata(null); }}>
            {a}
          </button>
        ))}
      </div>

      <div className="ric-legge">
        <span className="ric-semaforo" aria-hidden="true"><i className="si" /><i className="lista" /><i className="no" /></span>
        <p>
          In Italia una lampada LED nel faro al posto dell'alogena è in regola solo se <b>omologata per quell'auto</b>:
          per le NIGHT BREAKER LED l'auto deve essere nella lista OSRAM. Tutte le altre sono <b>solo per uso fuori strada</b>.
        </p>
      </div>

      <div className="ric-barra">
        <h2 className="ric-titolo-attacco">Attacco {nomeAttacco} <span>{elenco.length} {elenco.length === 1 ? "lampada" : "lampade"}</span></h2>
        <div className="ric-filtri">
          <label className="adm-check"><input type="checkbox" checked={soloStrada} onChange={(e) => setSoloStrada(e.target.checked)} /> Solo per uso su strada</label>
          {puoGestire && (
            <label className="adm-check"><input type="checkbox" checked={conTolte} onChange={(e) => setConTolte(e.target.checked)} /> Anche tolte dal catalogo</label>
          )}
          {puoGestire && (
            <button type="button" className="adm-btn mini" onClick={() => setModifica({ attacchi: attacco ? [attacco] : [], marca: "OSRAM", tecnologia: "led", strada: "verificare", stato: "in_vendita" })}>
              <Icon name="plus" size={13} /> Aggiungi una lampada
            </button>
          )}
        </div>
      </div>

      {avviso && <p className="ric-avviso" role="status"><Icon name="info" size={14} /> {avviso}</p>}
      {dati.l2fMancanti && <p className="ric-avviso"><Icon name="triangle-alert" size={14} /> Le lampade L2F non si sono caricate: ricarica la pagina per vederle.</p>}

      {elenco.length === 0 ? (
        <div className="ric-vuoto">
          {soloStrada ? "Per questo attacco non ci sono lampade per uso su strada." : "Nessuna lampada per questo attacco."}
        </div>
      ) : (
        <div className="ric-griglia">
          {elenco.map((l) => (
            <SchedaLampada key={l.id} l={l} serie={serie} attacco={attacco}
              uguali={eq.get(l.id) ?? []} evidenziata={trovata === l.id}
              puoGestire={puoGestire && l.fonte !== "l2f"}
              onModifica={() => setModifica(l)} onStato={(s) => cambiaStato(l, s)} />
          ))}
        </div>
      )}

      <p className="ric-sotto">
        I dati delle OSRAM vengono dalle schede su osram.it. I valori di luce delle L2F sono dichiarati dal produttore:
        di solito si misurano in modo diverso, quindi non vanno confrontati con quelli delle OSRAM.
        {puoGestire ? " Le L2F si modificano nella scheda «lampade» del foglio listini." : ""}
      </p>
    </div>
  );
}

function SchedaLampada({ l, serie, attacco, uguali, evidenziata, puoGestire, onModifica, onStato }) {
  const strada = STRADA[l.strada] ?? STRADA.verificare;
  const volte = rispettoAllaSerie(l, serie);
  const piccola = PICCOLE.has(attacco);
  const [copiato, setCopiato] = useState(false);

  const copia = async () => {
    try { await navigator.clipboard.writeText(l.codice); setCopiato(true); setTimeout(() => setCopiato(false), 1400); }
    catch { /* il codice resta selezionabile a mano */ }
  };

  return (
    <article className={`ric-scheda ${l.fonte} ${evidenziata ? "evidenziata" : ""} ${l.stato}`}>
      <header className="ric-s-testa">
        <div className="ric-s-marca">
          <span>{l.fonte === "serie" ? "Di serie" : l.marca}</span>
          {STATO[l.stato] && <em className={`ric-stato ${l.stato}`}>{STATO[l.stato]}</em>}
        </div>
        <h3>{l.nome}</h3>
        {l.codice && (
          <button type="button" className="ric-codice" onClick={copia} title="Copia il codice">
            <span>{l.codice}</span> <Icon name={copiato ? "check-circle-2" : "copy"} size={13} /> {copiato ? "Copiato" : ""}
          </button>
        )}
        {uguali.length > 0 && (
          <p className="ric-uguale">≈ come {uguali.map((u) => `${u.marca} ${u.linea ?? u.nome}`).join(", ")}</p>
        )}
      </header>

      <div className="ric-s-forma">
        <Forma l={l} piccola={piccola} />
        {l.tecnologia === "led" && !piccola && (
          <span className="ric-s-nota-forma">{l.lunghezza_mm ? `lunga ${numeroIt(l.lunghezza_mm, 1)} mm: ` : ""}dietro al faro serve spazio, controlla che il tappo si chiuda</span>
        )}
      </div>

      <div className="ric-s-strada">
        <span className={`ric-chip ${strada.classe}`}>{strada.testo}</span>
        {l.strada === "lista" && l.link_lista && (
          <a href={l.link_lista} target="_blank" rel="noopener noreferrer">Controlla l'auto nella lista <Icon name="external-link" size={12} /></a>
        )}
      </div>

      <div className="ric-s-colore">
        <span className="ric-etichetta">Colore della luce</span>
        {l.kelvin ? (
          <React.Fragment>
            <div className="ric-kelvin" style={{ background: strisciaKelvin }}>
              <span className="ric-kelvin-pin" style={{ left: `${posizioneKelvin(l.kelvin)}%` }} />
            </div>
            <span className="ric-valore">
              <span className="ric-pallino" style={{ background: coloreDaKelvin(l.kelvin) }} />
              {coloreAParole(l.kelvin)} <small>{l.fonte === "serie" ? "circa " : ""}{numeroIt(l.kelvin)} K</small>
            </span>
          </React.Fragment>
        ) : <span className="ric-valore muto">non indicato</span>}
      </div>

      <div className="ric-s-luce">
        <span className="ric-etichetta">Quanta luce</span>
        {l.lumen ? (
          <span className="ric-valore">
            {numeroIt(l.lumen)}{l.lumen_2 ? ` / ${numeroIt(l.lumen_2)}` : ""} lumen
            {l.lumenDichiarati
              ? <small className="ric-dichiarati">dichiarati dal produttore</small>
              : volte ? <small>{confrontoSerie(volte)}</small> : null}
          </span>
        ) : <span className="ric-valore muto">non indicata</span>}
      </div>

      {/* Etichetta piccola sopra, valore sotto, due per riga: nelle schede strette
          una colonna di etichette lunghe schiacciava i valori fino a tagliarli. */}
      <dl className="ric-s-dati">
        <Dato nome="Tecnologia">{TECNOLOGIA[l.tecnologia] ?? "—"}</Dato>
        <Dato nome="Consumo">{l.watt ? `${numeroIt(l.watt, 1)}${l.watt_2 ? ` / ${numeroIt(l.watt_2, 1)}` : ""} W` : "—"}</Dato>
        <Dato nome="Raffreddamento">{RAFFREDDAMENTO[l.raffreddamento] ?? "—"}</Dato>
        <Dato nome="Durata">{l.durata_ore ? `${numeroIt(l.durata_ore)} ore` : "—"}</Dato>
        <Dato nome="Confezione">{l.pezzi ? `${l.pezzi} ${l.pezzi === 1 ? "pezzo" : "pezzi"}` : "—"}</Dato>
        {l.fonte === "l2f"
          ? <Dato nome="Auto con spia «lampada bruciata»" largo>{l.canbus == null ? "—" : l.canbus ? "Già pronta (CANbus)" : "Serve l'adattatore CANbus"}</Dato>
          : <Dato nome="Garanzia">{l.garanzia ?? "—"}</Dato>}
        {l.uso && <Dato nome="Dove si monta" largo>{l.uso}</Dato>}
      </dl>

      <div className="ric-s-prezzo">
        {l.prezzo?.valore != null ? (
          <React.Fragment>
            <span className="ric-prezzo">€ {euro(l.prezzo.valore)}</span>
            <small>{l.fonte === "l2f" ? "prezzo base, IVA esclusa" : "a confezione, IVA esclusa"}</small>
          </React.Fragment>
        ) : <small className="muto">{l.fonte === "serie" ? "riferimento" : l.prezzo === undefined ? "…" : "prezzo non inserito"}</small>}
      </div>

      <p className="ric-s-dire">{l.nota ? <React.Fragment><b>Da dire al cliente:</b> {l.nota}</React.Fragment> : null}</p>

      <footer className="ric-s-piede">
        {l.link_scheda && (
          <a href={l.link_scheda} target="_blank" rel="noopener noreferrer">Scheda {l.marca} <Icon name="external-link" size={12} /></a>
        )}
        {puoGestire && (
          <span className="ric-s-azioni">
            <select value={l.stato} onChange={(e) => onStato(e.target.value)} aria-label={`Stato di ${l.nome}`}>
              <option value="in_vendita">In vendita</option>
              <option value="esaurimento">Fino a esaurimento</option>
              <option value="tolta">Tolta dal catalogo</option>
            </select>
            <button type="button" className="adm-btn ghost mini" onClick={onModifica}><Icon name="pencil" size={13} /> Modifica</button>
          </span>
        )}
      </footer>
    </article>
  );
}

/* Quanta luce rispetto alla lampada di serie, detto come al banco: sotto il
   15% di differenza è «come», non «1 volte» (1.550 contro 1.500 lumen). */
function confrontoSerie(volte) {
  if (volte < 0.9) return "meno luce della lampada di serie";
  if (volte < 1.15) return "come la lampada di serie";
  return `${numeroIt(volte, 1)} volte la luce della lampada di serie`;
}

function Dato({ nome, largo = false, children }) {
  return (
    <div className={`ric-dato ${largo ? "largo" : ""}`}>
      <dt>{nome}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/* La forma: la foto quando c'è, altrimenti un disegno semplice che fa vedere
   la differenza che conta al banco (vetro e filamento, oppure LED con la
   ventola o il dissipatore dietro). */
function Forma({ l, piccola }) {
  const [rotta, setRotta] = useState(false);
  if (l.foto && !rotta) {
    return <img className="ric-foto" src={l.foto} alt={l.nome} loading="lazy" onError={() => setRotta(true)} />;
  }
  return <Disegno tecnologia={l.tecnologia} raffreddamento={l.raffreddamento} piccola={piccola} />;
}

function Disegno({ tecnologia, raffreddamento, piccola }) {
  if (piccola) {
    return tecnologia === "led" ? (
      <svg viewBox="0 0 120 150" className="ric-disegno" aria-hidden="true">
        <rect x="48" y="30" width="24" height="60" rx="4" className="scuro" />
        <rect x="53" y="38" width="14" height="9" className="chip" />
        <rect x="53" y="55" width="14" height="9" className="chip" />
        <rect x="53" y="72" width="14" height="9" className="chip" />
        <rect x="46" y="90" width="28" height="22" rx="2" className="vetro" />
        <path d="M52 112 v18 M68 112 v18" className="filo" />
      </svg>
    ) : (
      <svg viewBox="0 0 120 150" className="ric-disegno" aria-hidden="true">
        <rect x="44" y="30" width="32" height="60" rx="15" className="vetro" />
        <path d="M52 52 h16" className="filamento" />
        <rect x="46" y="90" width="28" height="22" rx="2" className="vetro" />
        <path d="M52 112 v18 M68 112 v18" className="filo" />
      </svg>
    );
  }
  if (tecnologia === "led") {
    const ventola = raffreddamento === "ventola";
    return (
      <svg viewBox="0 0 120 170" className="ric-disegno" aria-hidden="true">
        <rect x="53" y="10" width="14" height="84" rx="3" className="scuro" />
        <rect x="56" y="30" width="8" height="10" className="chip" />
        <rect x="56" y="52" width="8" height="10" className="chip" />
        <rect x="40" y="94" width="40" height="8" className="scuro" />
        <rect x="47" y="102" width="26" height="16" className="metallo" />
        {ventola ? (
          <React.Fragment>
            <rect x="44" y="118" width="32" height="16" className="metallo" />
            <circle cx="60" cy="150" r="15" className="metallo" />
            <path d="M60 150 l0 -12 M60 150 l11 6 M60 150 l-11 6" className="filo" />
          </React.Fragment>
        ) : (
          <React.Fragment>
            <rect x="42" y="118" width="36" height="36" className="metallo" />
            <path d="M48 122 v28 M54 122 v28 M60 122 v28 M66 122 v28 M72 122 v28" className="filo" />
          </React.Fragment>
        )}
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 120 170" className="ric-disegno" aria-hidden="true">
      <rect x="46" y="12" width="28" height="82" rx="12" className="vetro" />
      {tecnologia === "xeno"
        ? <path d="M60 34 v36" className="arco" />
        : <path d="M60 30 l-5 6 l10 6 l-10 6 l10 6 l-10 6 l5 6" className="filamento" />}
      <rect x="40" y="94" width="40" height="8" className="scuro" />
      <rect x="47" y="102" width="26" height="16" className="metallo" />
      <path d="M54 118 v16 M66 118 v16" className="filo" />
    </svg>
  );
}
