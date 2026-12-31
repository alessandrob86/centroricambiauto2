import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { CheCiSta } from "../desk/CheCiSta.jsx";
import "./widget.css";

const { useEffect, useState } = React;

/* Il riquadro «Ordini ai fornitori» della propria pagina.
   Basso: quante bozze sono aperte e la più recente, con il pulsante per aprirla.
   Più alto: le bozze una per riga (fornitore e pezzi per polo) e sotto gli ultimi
   inviati, quanti ne entrano; largo, le due cose affiancate.
   Lo vede solo chi è abilitato alla sezione; i numeri arrivano dal database. */
let memoria = null;
function leggi() {
  memoria ??= import("./api.js")
    .then(async (api) => {
      const [ordini, base] = await Promise.all([api.elencoOrdini(), api.caricaFornitori()]);
      return { ordini, fornitori: new Map(base.map((f) => [f.id, f])) };
    })
    .finally(() => setTimeout(() => { memoria = null; }, 30000));
  return memoria;
}

const pz = (n) => Number(n || 0).toLocaleString("it-IT");
const giorno = (iso) => (iso ? new Date(iso).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit" }) : "");

export default function WidgetOrdini({ posto, vaiA }) {
  const w = posto?.w ?? 340, h = posto?.h ?? 400;
  const [dati, setDati] = useState(null);
  const [errore, setErrore] = useState(null);

  useEffect(() => {
    let vivo = true;
    leggi().then((d) => vivo && setDati(d)).catch((e) => vivo && setErrore(e.message));
    return () => { vivo = false; };
  }, []);

  const apri = (o) => vaiA?.("ordini_fornitori", o ? `o=${o.id}` : null);
  if (errore) return <p className="dip-sub">{errore}</p>;
  if (!dati) return <p className="dip-sub">Carico gli ordini…</p>;

  const bozze = dati.ordini.filter((o) => o.stato === "bozza").sort((a, b) => String(b.aggiornato_il).localeCompare(String(a.aggiornato_il)));
  const inviati = dati.ordini.filter((o) => o.stato === "inviato").sort((a, b) => String(b.inviato_il).localeCompare(String(a.inviato_il)));
  const nome = (o) => dati.fornitori.get(o.fornitore_id)?.nome ?? "";
  const colore = (o) => dati.fornitori.get(o.fornitore_id)?.colore ?? "var(--cra-red)";

  const vai = (
    <button type="button" className="dk-altri" onClick={() => apri(null)}>
      {bozze.length ? "Vai agli ordini" : "Nuovo ordine"} <Icon name="chevron-right" size={14} />
    </button>
  );
  if (h < 160) {
    const ultima = bozze[0];
    return (
      <div className="orw">
        <button type="button" className="dk-mini" onClick={() => apri(ultima ?? null)}>
          <b>{bozze.length}</b>
          <span>{bozze.length === 1 ? "bozza aperta" : "bozze aperte"}{ultima && <React.Fragment><br />{nome(ultima)}: {pz(ultima.conto.fio + ultima.conto.nap)} pz</React.Fragment>}</span>
        </button>
        {h >= 110 && vai}
      </div>
    );
  }

  const elencoBozze = bozze.length === 0 ? <p className="dip-sub">Nessuna bozza aperta.</p> : (
    <CheCiSta className="orw-righe" libero={!posto} massimo={posto ? 40 : 4}
      dopo={(visti) => bozze.length > visti && <span className="dip-sub">{bozze.length - visti === 1 ? "e un'altra bozza" : `e altre ${bozze.length - visti} bozze`}</span>}>
      {bozze.map((o) => (
        <button key={o.id} type="button" className="orw-bozza" onClick={() => apri(o)}>
          <i aria-hidden="true" style={{ background: colore(o) }} />
          <span>
            <b>{nome(o)} · {o.titolo}</b>
            <span className="dip-sub">Fiorenzuola {pz(o.conto.fio)} · Napoli {pz(o.conto.nap)}</span>
          </span>
          <b className="orw-pezzi">{pz(o.conto.fio + o.conto.nap)}<small> pz</small></b>
        </button>
      ))}
    </CheCiSta>
  );
  const elencoInviati = inviati.length > 0 && (
    <div className="orw-inviati">
      <h3>Ultimi inviati</h3>
      <CheCiSta className="orw-righe strette" libero={!posto} massimo={posto ? 40 : 2}>
        {inviati.map((o) => (
          <button key={o.id} type="button" onClick={() => apri(o)}>
            <span>{giorno(o.inviato_il)} · {nome(o)}</span><b>{pz(o.conto.fio + o.conto.nap)} pz</b>
          </button>
        ))}
      </CheCiSta>
    </div>
  );
  const due = w >= 560, conInviati = elencoInviati && (due || h >= 300);
  return (
    <div className="orw">
      <div className={`orw-corpo ${due && conInviati ? "due" : ""}`}><div className="orw-aperte">{elencoBozze}</div>{conInviati && elencoInviati}</div>
      {vai}
    </div>
  );
}
