import React from "react";
import { MESI } from "./leggi.js";
import { ULTIMI, ultimiMesi, finoA, cambiaInizio, periodo, nomePeriodo } from "./conti.js";

/* ============================================================
   IL PERIODO: tutto l'anno, gli ultimi mesi, o i mesi scelti a mano.

   È uno solo per tutta l'area: chi sceglie tre mesi nei dati dell'azienda li
   ritrova nell'elenco e nella scheda del cliente.
   ============================================================ */

/** Nessun periodo scelto: si guarda l'anno intero. */
export const TUTTO = { da: null, a: null, scelta: "anno" };

const nome = (x) => `${MESI[(x.q % 100) - 1]} ${Math.floor(x.q / 100)}${x.fino ? ` (fino al ${Number(x.fino.slice(8))})` : ""}`;

export default function Periodo({ caricati, filtri, setFiltri }) {
  const pronti = ULTIMI.map((n) => ({ n, ...ultimiMesi(caricati, n) })).filter((x) => x.da);
  if (!pronti.length) return null;            // solo totali dell'anno, o niente: non c'è un mese da scegliere
  const attivo = !!filtri.da, contro = filtri.contro ?? "prima";
  const metti = (x) => setFiltri({ ...filtri, contro, ...x });
  const aMano = () => { const x = attivo ? filtri : pronti.find((y) => y.n === 3) ?? pronti[pronti.length - 1]; metti({ da: x.da, a: x.a, scelta: "mano" }); };
  const voci = [...caricati].reverse(), fine = attivo ? new Set(finoA(caricati, filtri.da)) : null;
  const confronti = attivo && ["prima", "anno"].map((id) => {
    const p = periodo(caricati, { ...filtri, contro: id }), n = p.servono.length;
    return { id, p, titolo: id === "prima" ? (n === 1 ? "Il mese prima" : `I ${n} mesi prima`) : n === 1 ? "Lo stesso mese dell'anno prima" : "Gli stessi mesi dell'anno prima" };
  }).filter((x) => x.p.interi.length);
  /* I pulsanti pronti si fermano all'ultimo mese finito: se ce n'è uno a metà, si dice dov'è. */
  const aMeta = attivo && filtri.scelta !== "mano" ? caricati.find((x) => x.fino && x.q > filtri.a) : null;
  const pillola = (id, testo, fai) => <button key={id} type="button" className={filtri.scelta === id ? "on" : ""} aria-pressed={filtri.scelta === id} onClick={fai}>{testo}</button>;
  return (
    <div className="and-periodo">
      <div className="and-gruppi" role="group" aria-label="Periodo">
        {pillola("anno", "Tutto l'anno", () => setFiltri({ ...filtri, ...TUTTO }))}
        {pronti.map(({ n, da, a }) => pillola(n, n === 1 ? "1 mese" : `${n} mesi`, () => metti({ da, a, scelta: n })))}
        {pillola("mano", "Scegli i mesi", aMano)}
      </div>
      {attivo && (
        <div className="and-scelte">
          <label className="and-etichetta">Da
            <select className="and-campo" value={filtri.da} onChange={(e) => metti({ ...cambiaInizio(caricati, filtri, Number(e.target.value)), scelta: "mano" })}>{voci.map((x) => <option key={x.q} value={x.q}>{nome(x)}</option>)}</select>
          </label>
          <label className="and-etichetta">A
            <select className="and-campo" value={filtri.a} onChange={(e) => metti({ a: Number(e.target.value), scelta: "mano" })}>{voci.filter((x) => fine.has(x.q)).map((x) => <option key={x.q} value={x.q}>{nome(x)}</option>)}</select>
          </label>
          {confronti.length > 0 && (
            <div className="and-etichetta and-contro" role="group" aria-label="Confronta con">
              <span aria-hidden="true">Confronta con</span>
              <div>
                {confronti.map(({ id, p, titolo }) => (
                  <button key={id} type="button" className={contro === id ? "on" : ""} aria-pressed={contro === id} disabled={!p.prima && contro !== id} onClick={() => metti({ contro: id })}>
                    {titolo}<small>{p.prima ? nomePeriodo(p.prima) : "Dati non caricati"}</small>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {aMeta && <p className="and-nota">{MESI[(aMeta.q % 100) - 1]} non è finito: per vederlo, sceglilo in «A».</p>}
    </div>
  );
}
