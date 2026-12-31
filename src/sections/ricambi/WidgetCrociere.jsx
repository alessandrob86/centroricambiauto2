import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { rinnova, useDispensa } from "../../lib/dispensa.js";
import { CATALOGHI } from "./cache.js";
import { cercaInFamiglia, misureDelTipo, scartoPeggiore, scartoTesto, valoreMisura } from "./misure.js";
import { DisegnoCardanica, DisegnoPezzo } from "./Disegni.jsx";
import { CodiceCopia } from "./CodiceCopia.jsx";
import { CheCiSta } from "../desk/CheCiSta.jsx";
import "./widget.css";

const { useMemo, useState } = React;

/* Il riquadro «Crociere per misura»: si scrive e i pezzi compaiono qui sotto,
   ognuno col suo codice da copiare. Se c'è posto, accanto o sotto c'è il disegno
   con le misure del primo pezzo trovato (o, prima di cercare, dove si misura).
   Il catalogo si legge solo quando si tocca la casella: chi non cerca crociere
   non scarica niente. */
const ESEMPI = ["43,2 26", "27x82", "46308125"];

export default function WidgetCrociere({ posto, vaiA }) {
  const w = posto?.w ?? 340, h = posto?.h ?? Infinity;
  const due = w >= 560 && h >= 170;
  const [testo, setTesto] = useState("");
  const [serve, setServe] = useState(false);
  const voce = useDispensa(serve ? CATALOGHI : null, 10 * 60 * 1000);
  const famiglia = voce.dati?.famiglie.find((f) => f.codice === "crociere");
  const dati = useMemo(() => (famiglia ? { famiglia, articoli: voce.dati.articoli.crociere } : null), [famiglia, voce.dati]);
  const errore = dati ? null : voce.errore?.message ?? (voce.dati ? "Il catalogo delle crociere non è attivo." : null);
  const prepara = () => setServe(true);
  const scrivi = (t) => { setTesto(t); prepara(); };

  const t = testo.trim();
  const risultati = useMemo(
    () => (dati && t ? cercaInFamiglia(dati.articoli, dati.famiglia, t).risultati : []),
    [dati, t]);
  const apriTutte = () => vaiA?.("ricambi", t ? `crociere:q=${encodeURIComponent(t)}` : "crociere:");

  const misureDi = (a) => misureDelTipo(dati.famiglia, a.tipo).filter((m) => a.misure?.[m.chiave] != null);
  const primo = risultati[0]?.articolo ?? null;

  const cerca = (
    <form onSubmit={(e) => { e.preventDefault(); apriTutte(); }}>
      <input className="ric-widget-campo" type="search" value={testo} onFocus={prepara} onChange={(e) => scrivi(e.target.value)}
        placeholder="Misure, codice o auto" aria-label="Misure, codice o auto della crociera" autoComplete="off" />
    </form>
  );

  const catalogo = (visti = 0) => (
    <button type="button" className="dk-altri" onClick={apriTutte}>
      {risultati.length > visti && t ? `Vedi tutte quelle trovate (${risultati.length})` : "Apri il catalogo crociere"} <Icon name="chevron-right" size={14} />
    </button>
  );
  const sotto = !t ? (
    <CheCiSta className="ric-widget-esempi" libero={!posto}>
      <span>Prova:</span>
      {ESEMPI.map((e) => <button key={e} type="button" onClick={() => scrivi(e)}>{e}</button>)}
    </CheCiSta>
  ) : errore ? (
    <p className="ric-widget-nota">{errore} <button type="button" onClick={() => rinnova(CATALOGHI).catch(() => {})}>Riprova</button></p>
  ) : !dati ? (
    <p className="ric-widget-nota">Cerco…</p>
  ) : risultati.length === 0 ? (
    <p className="ric-widget-nota">Nessuna crociera trovata. Controlla le misure o apri il catalogo e allarga la tolleranza.</p>
  ) : (
    <CheCiSta come="ul" className="ric-w-righe" libero={!posto} massimo={posto ? 30 : 3} dopo={catalogo}>
      {risultati.map((r) => {
        const a = r.articolo;
        const tipo = dati.famiglia.tipi?.find((x) => x.codice === a.tipo)?.nome ?? a.tipo;
        /* Nel titolo le due misure che si prendono per prime; sotto le altre. */
        const ms = misureDi(a);
        const principali = ms.slice(0, 2).map((m) => valoreMisura(a.misure[m.chiave])).join(" × ");
        const misure = ms.slice(2, w >= 420 ? 4 : 3).map((m) => `${m.nome} ${valoreMisura(a.misure[m.chiave])}`).join(" · ");
        const scarto = r.righe ? scartoPeggiore(r.righe) : null;
        return (
          <li key={a.id} className="ric-w-riga">
            <button type="button" className="ric-w-apri" onClick={() => vaiA?.("ricambi", `crociere:id=${a.id}`)}>
              <b>{tipo}{principali ? ` ${principali}` : ""}{a.marca && a.marca !== "Japanparts" ? ` · ${a.marca}` : ""}</b>
              <span>
                {misure && <i className="ric-w-luce">{misure}</i>}
                {scarto != null && <i className={`ric-w-strada ${Math.abs(scarto) < 0.005 ? "si" : "boh"}`}>{Math.abs(scarto) < 0.005 ? "misure uguali" : `scarto ${scartoTesto(scarto)} mm`}</i>}
                {a.stato === "obsoleto" && <i className="ric-w-strada no">non più in vendita</i>}
              </span>
            </button>
            <CodiceCopia codice={a.codice} />
          </li>
        );
      })}
    </CheCiSta>
  );

  const conElenco = t && dati && !errore && risultati.length > 0;

  /* Il disegno: col primo pezzo trovato porta le sue misure; prima di cercare
     dice dove si prendono col calibro. */
  const valori = primo && dati ? Object.fromEntries(misureDi(primo).map((m) => [m.chiave, valoreMisura(primo.misure[m.chiave])])) : {};
  const disegno = primo ? <DisegnoPezzo tipo={primo.tipo} valori={valori} /> : null;
  const figura = (
    <figure className="ric-w-disegno">
      {disegno ?? <DisegnoCardanica />}
      {h >= 210 && <figcaption>{disegno ? `Le misure di ${primo.codice}` : "Misura col calibro: il diametro della bussola e le due larghezze (L1, L2)."}</figcaption>}
    </figure>
  );
  if (due) return <div className="ric-widget due"><div className="ric-w-colonna">{cerca}{sotto}{!conElenco && catalogo()}</div>{figura}</div>;
  return <div className="ric-widget">{cerca}{sotto}{posto && !t && h >= 300 && figura}{!conElenco && catalogo()}</div>;
}
