import React from "react";
import { Icon } from "../../components/Icon.jsx";

const { useEffect, useState } = React;

/* Il riquadro «Ordini ai fornitori» della propria pagina.
   Piccolo: quante bozze sono aperte e la più recente, con il pulsante per aprirla.
   Grande: le bozze aperte una per riga (fornitore e pezzi per polo) e gli ultimi inviati.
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

export default function WidgetOrdini({ taglia, vaiA }) {
  const grande = taglia !== "1x1";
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

  if (!grande) {
    const ultima = bozze[0];
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <b style={{ fontSize: "var(--fs-3xl)", fontWeight: "var(--fw-black)", lineHeight: 1, color: "var(--text-strong)" }}>{bozze.length}</b>
          <span className="dip-sub">{bozze.length === 1 ? "bozza aperta" : "bozze aperte"}</span>
        </div>
        {ultima ? (
          <button type="button" className="adm-btn" onClick={() => apri(ultima)} style={{ justifyContent: "flex-start", textAlign: "left" }}>
            <Icon name="truck" size={15} /> {nome(ultima)}: {pz(ultima.conto.fio + ultima.conto.nap)} pz
          </button>
        ) : (
          <button type="button" className="adm-btn" onClick={() => apri(null)}><Icon name="plus" size={15} /> Nuovo ordine</button>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {bozze.length === 0 && <p className="dip-sub">Nessuna bozza aperta.</p>}
      {bozze.slice(0, 4).map((o) => (
        <button key={o.id} type="button" onClick={() => apri(o)}
          style={{ display: "grid", gridTemplateColumns: "10px minmax(0,1fr) auto", gap: 10, alignItems: "center", padding: "8px 10px", minHeight: 48, border: "1px solid var(--border-subtle)", borderRadius: 4, background: "var(--cra-white)", cursor: "pointer", textAlign: "left", font: "inherit" }}>
          <i aria-hidden="true" style={{ width: 10, height: 10, borderRadius: "50%", background: colore(o) }} />
          <span style={{ minWidth: 0 }}>
            <b style={{ display: "block", color: "var(--text-strong)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{nome(o)} · {o.titolo}</b>
            <span className="dip-sub">Fiorenzuola {pz(o.conto.fio)} · Napoli {pz(o.conto.nap)}</span>
          </span>
          <b style={{ fontSize: "var(--fs-lg)", color: "var(--text-strong)" }}>{pz(o.conto.fio + o.conto.nap)}<small className="dip-sub"> pz</small></b>
        </button>
      ))}
      {bozze.length > 4 && <span className="dip-sub">e altre {bozze.length - 4}</span>}
      {inviati.length > 0 && (
        <div>
          <span className="dip-sub" style={{ textTransform: "uppercase", fontWeight: 700, fontSize: "var(--fs-2xs)" }}>Ultimi inviati</span>
          {inviati.slice(0, 2).map((o) => (
            <button key={o.id} type="button" onClick={() => apri(o)}
              style={{ display: "flex", width: "100%", gap: 8, justifyContent: "space-between", padding: "6px 0", border: 0, borderBottom: "1px solid var(--border-subtle)", background: "none", cursor: "pointer", font: "inherit", textAlign: "left" }}>
              <span>{giorno(o.inviato_il)} · {nome(o)}</span><b>{pz(o.conto.fio + o.conto.nap)} pz</b>
            </button>
          ))}
        </div>
      )}
      <button type="button" className="adm-btn" onClick={() => apri(null)} style={{ alignSelf: "flex-start" }}><Icon name="truck" size={15} /> Vai agli ordini</button>
    </div>
  );
}
