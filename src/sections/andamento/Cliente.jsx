import React from "react";
import { Icon } from "../../components/Icon.jsx";
import * as api from "./api.js";
import { euro, conta, controChe, senzaConfronto, perAnno, sommaMesi, comeVa, meseAnno } from "./conti.js";
import Codici from "./Codici.jsx";
import { useDati, Attesa, Guasto, Freccia, Segno, GraficoMesi, Barre } from "./comuni.jsx";

const { useState, useMemo } = React;

export default function Cliente({ codice, versione, admin, vai }) {
  const { dati: c, errore, ricarica } = useDati(() => api.cliente(codice), [codice, versione]);
  const [scelto, setScelto] = useState(null);
  const anni = useMemo(() => perAnno(c?.valori ?? []), [c]);
  const indietro = <button type="button" className="and-btn leggero" onClick={() => vai("clienti")}><Icon name="chevron-left" size={16} /> Torna all'elenco</button>;
  if (errore) return <div className="and-pagina">{indietro}<Guasto testo={errore} riprova={ricarica} /></div>;
  if (!c) return <Attesa testo="Carico il cliente…" />;

  const conFatturato = anni.filter((a) => a.mesi && (a.intero != null || Object.keys(a.mesi).length));
  const a = anni.find((x) => x.anno === scelto) ?? conFatturato[0] ?? anni[0];
  const prima = a && anni.find((x) => x.anno === a.anno - 1);
  const k = a && c.confronti?.[a.anno];
  const ora = sommaMesi(a, k?.ora), eraNumero = k?.prima ? sommaMesi(prima, k.prima) ?? 0 : null;
  const mesi = a ? Array.from({ length: 12 }, (_, i) => ({ m: i + 1, ora: a.mesi[i + 1] ?? null, prima: prima?.mesi[i + 1] ?? null })).filter((m) => m.ora != null || m.prima != null) : [];
  const quota = a?.obiettivo > 0 ? a.totale / a.obiettivo : null;
  const va = comeVa(c, anni);

  return (
    <div className="and-pagina">
      {indietro}
      <section className="and-scheda and-chi">
        <h2>{c.nome}</h2>
        <p>{[`Codice ${c.codice}${c.vecchi?.length ? ` (prima ${c.vecchi.map((v) => v.codice).join(", ")})` : ""}`, c.zona && c.zona !== "Non categorizzato" && `Zona ${c.zona}`, [c.citta, c.provincia && `(${c.provincia})`].filter(Boolean).join(" "), c.agenti?.length ? `Seguito da ${c.agenti.join(", ")}` : "Senza rappresentante"].filter(Boolean).join(" · ")}</p>
        {(c.telefono || c.email) && (
          <p className="and-contatti">
            {c.telefono && <a className="and-btn" href={`tel:${c.telefono.replace(/[^\d+]/g, "")}`}><Icon name="phone" size={15} /> {c.telefono}</a>}
            {c.email && <a className="and-btn leggero" href={`mailto:${c.email}`}><Icon name="mail" size={15} /> {c.email}</a>}
          </p>
        )}
      </section>
      {(va?.gruppo === "fermi" || va?.gruppo === "calo") && (
        <section className={`and-scheda and-allarme ${va.gruppo}`}>
          <Segno gruppo={va.gruppo} />
          <p>{[
            va.gruppo === "fermi" && va.ultimo && `Ultimo acquisto: ${meseAnno(va.ultimo)}.`,
            va.prima > 0 && `Mancano ${euro(va.prima - va.ora_c)} ${controChe(va.anno, va.mesi)}.`,
          ].filter(Boolean).join(" ")}</p>
        </section>
      )}
      {!a ? <div className="and-scheda and-vuoto"><strong>Per questo cliente non ci sono ancora importi.</strong></div> : (
        <>
          {anni.length > 1 && (
            <div className="and-gruppi" role="group" aria-label="Anno">
              {anni.map((x) => <button key={x.anno} type="button" className={x === a ? "on" : ""} aria-pressed={x === a} onClick={() => setScelto(x.anno)}>{x.anno}</button>)}
            </div>
          )}
          <div className="and-numeri">
            <section className="and-scheda and-numero primo">
              <h2>Fatturato {a.anno}</h2>
              <p className="cifra">{euro(a.totale)}</p>
              {eraNumero != null ? <p><Freccia ora={ora} prima={eraNumero} grande /> {controChe(a.anno, k.ora)} ({euro(eraNumero)})</p> : <p>{senzaConfronto(a.anno, a.intero != null)}</p>}
            </section>
            {quota != null && (
              <section className="and-scheda and-numero">
                <h2>Obiettivo {a.anno}</h2>
                <p className="cifra">{conta(quota * 100)}%</p>
                <div className="and-metro" role="img" aria-label={`Raggiunto il ${conta(quota * 100)} per cento`}><i style={{ width: `${Math.min(100, Math.max(0, quota * 100))}%` }} /></div>
                <p>{a.totale >= a.obiettivo ? `Raggiunto: era ${euro(a.obiettivo)}` : `Mancano ${euro(a.obiettivo - a.totale)} su ${euro(a.obiettivo)}`}</p>
              </section>
            )}
            {a.preventivi != null && <section className="and-scheda and-numero"><h2>Preventivi {a.anno}</h2><p className="cifra">{euro(a.preventivi)}</p></section>}
          </div>
          {mesi.length > 0 && <GraficoMesi mesi={mesi} anno={a.anno} />}
          <div className="and-due">
            {conFatturato.length > 1 && <Barre titolo="Anno per anno" righe={conFatturato.map((x) => ({ nome: String(x.anno), ora: x.totale }))} />}
            {a.filiali.size > 1 && <Barre titolo={`Dove ha comprato nel ${a.anno}`} righe={[...a.filiali].sort((x, y) => y[1] - x[1]).map(([nome, v]) => ({ nome, ora: v }))} />}
          </div>
        </>
      )}
      {admin && <Codici c={c} vai={vai} ricarica={ricarica} />}
    </div>
  );
}
