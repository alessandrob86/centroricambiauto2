import React from "react";
import { Icon } from "../../components/Icon.jsx";
import * as api from "./api.js";
import { euro, conta, controChe, senzaConfronto, perAnno, sommaMesi, comeVa, meseAnno, periodo, annoPeso, clientePeriodo, parole, nonFiniti } from "./conti.js";
import Codici from "./Codici.jsx";
import Periodo from "./Periodo.jsx";
import Scarica from "./Scarica.jsx";
import { foglioCliente, foglioClientePeriodo } from "./foglio.js";
import { useDati, Attesa, Guasto, Freccia, Segno, GraficoMesi, GraficoPeriodo, Barre, NelPeriodo } from "./comuni.jsx";

const { useState, useMemo } = React;

export default function Cliente({ codice, versione, admin, vai, caricati, filtri, setFiltri }) {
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
  /* Solo alcuni mesi: gli importi del cliente sono già tutti qui, si sommano sul posto. */
  const p = filtri.da ? periodo(caricati, filtri) : null, anno_peso = p && annoPeso(caricati, p.a);
  const suo = p && clientePeriodo(c.valori, p, anno_peso), dette = p && parole({ periodo: p, anno_peso });
  const va = p ? suo : comeVa(c, anni);

  return (
    <NelPeriodo.Provider value={!!p}><div className="and-pagina">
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
            va.prima > 0 && `Mancano ${euro(va.prima - va.ora_c)} ${p ? dette.contro : controChe(va.anno, va.mesi)}.`,
          ].filter(Boolean).join(" ")}</p>
        </section>
      )}
      {!a ? <div className="and-scheda and-vuoto"><strong>Per questo cliente non ci sono ancora importi.</strong></div> : (
        <>
          <Periodo caricati={caricati} filtri={filtri} setFiltri={setFiltri} />
          {p && <Scarica foglio={() => foglioClientePeriodo({ c, suo, p, dette })} />}
          {p ? <NeiMesi suo={suo} p={p} dette={dette} /> : <>
          {anni.length > 1 && (
            <div className="and-gruppi" role="group" aria-label="Anno">
              {anni.map((x) => <button key={x.anno} type="button" className={x === a ? "on" : ""} aria-pressed={x === a} onClick={() => setScelto(x.anno)}>{x.anno}</button>)}
            </div>
          )}
          <Scarica foglio={() => foglioCliente({ c, a, ora, eraNumero, k, mesi, conFatturato, va })} />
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
            {a.filiali.size > 1 && <Barre titolo={`Dove ha comprato nel ${a.anno}`} righe={inFila(a.filiali)} />}
          </div>
          </>}
        </>
      )}
      {admin && <Codici c={c} vai={vai} ricarica={ricarica} />}
    </div></NelPeriodo.Provider>
  );
}

const inFila = (filiali) => [...filiali].sort((x, y) => y[1] - x[1]).map(([nome, v]) => ({ nome, ora: v }));

/** I numeri del cliente nei mesi scelti. */
function NeiMesi({ suo, p, dette }) {
  return (
    <>
      <div className="and-numeri">
        <section className="and-scheda and-numero primo">
          <h2>Fatturato {dette.quando}</h2>
          <p className="cifra">{euro(suo.ora)}</p>
          {suo.prima != null ? <p><Freccia ora={suo.ora_c} prima={suo.prima} grande /> {dette.contro} ({euro(suo.prima)})</p> : <p>{dette.manca}</p>}
          {dette.avviso && <p className="and-nota">{dette.avviso}</p>}
          {p.incompleti.length > 0 && <p className="and-nota">{nonFiniti(p.incompleti)}</p>}
        </section>
        {suo.obiettivo > 0 && <section className="and-scheda and-numero"><h2>Obiettivo del periodo</h2><p className="cifra">{euro(suo.obiettivo)}</p></section>}
        {suo.preventivi != null && <section className="and-scheda and-numero"><h2>Preventivi del periodo</h2><p className="cifra">{euro(suo.preventivi)}</p></section>}
      </div>
      <GraficoPeriodo somme={suo.mesi} p={p} />
      {suo.filiali.size > 1 && <div className="and-due"><Barre titolo="Dove ha comprato" righe={inFila(suo.filiali)} /></div>}
    </>
  );
}
