import React from "react";
import { Icon } from "../../components/Icon.jsx";
import * as api from "./api.js";
import { euro, conta, cerca, conGruppo, GRUPPI, MINIMO, controChe, meseAnno } from "./conti.js";
import { useDati, Attesa, Guasto, Freccia, Segno } from "./comuni.jsx";
import { Filtri, useAgenti } from "./Quadro.jsx";

const { useState, useMemo } = React;
const PER_VOLTA = 50;
const SOLO = `Solo chi l'anno scorso ha comprato almeno ${euro(MINIMO)}.`;
const SPIEGA = {
  calo: `Comprano almeno il 30% in meno rispetto agli stessi mesi dell'anno scorso. ${SOLO}`,
  fermi: `Compravano, ma negli ultimi tre mesi caricati non hanno preso niente. ${SOLO}`,
  crescita: "Comprano almeno il 10% in più dell'anno scorso.",
  nuovi: "L'anno scorso, negli stessi mesi, non avevano comprato.",
};
const ORDINI = {
  tanto: { nome: "Chi compra di più", f: (a, b) => b.ora - a.ora },
  perso: { nome: "Chi è calato di più", f: (a, b) => (a.ora_c - (a.prima ?? 0)) - (b.ora_c - (b.prima ?? 0)) },
  cresciuto: { nome: "Chi è cresciuto di più", f: (a, b) => (b.ora_c - (b.prima ?? 0)) - (a.ora_c - (a.prima ?? 0)) },
  nome: { nome: "Nome", f: (a, b) => a.nome.localeCompare(b.nome, "it") },
};

export default function Clienti({ filtri, setFiltri, vista, setVista, versione, vedeTutto, mio, vai }) {
  const [testo, setTesto] = useState("");
  const { scelto, ordine } = vista;
  /* Chi va ripreso si guarda da chi ha perso di più. */
  const setScelto = (id) => setVista({ scelto: id, ordine: id === "fermi" || id === "calo" ? "perso" : ordine === "perso" ? "tanto" : ordine });
  const setOrdine = (o) => setVista({ scelto, ordine: o });
  const [quanti, setQuanti] = useState(PER_VOLTA);
  const chiavi = [filtri.anno, filtri.mese, filtri.zona, filtri.agente, versione];
  const { dati, errore, carica, ricarica } = useDati(async () => {
    const d = await api.riepilogo(filtri);
    return { d, lista: d.anno ? await api.clienti({ ...filtri, anno: d.anno, anni: d.anni }) : [] };
  }, chiavi);
  const d = dati?.d;
  const agenti = useAgenti(d, filtri, { vedeTutto, mio, versione });

  const lista = useMemo(() => (dati?.d.anno ? conGruppo(dati.lista, dati.d) : []), [dati]);
  const conteggi = useMemo(() => { const k = { tutti: lista.length }; for (const c of lista) if (c.gruppo) k[c.gruppo] = (k[c.gruppo] ?? 0) + 1; return k; }, [lista]);
  const trovati = useMemo(() => cerca(scelto === "tutti" ? lista : lista.filter((c) => c.gruppo === scelto), testo).slice().sort(ORDINI[ordine].f), [lista, scelto, testo, ordine]);

  if (errore) return <Guasto testo={errore} riprova={ricarica} />;
  if (!d) return <Attesa testo="Carico i clienti…" />;
  if (!d.anno) return <div className="and-scheda and-vuoto"><strong>Non ci sono ancora dati.</strong></div>;
  const azzera = (f) => (x) => { f(x); setQuanti(PER_VOLTA); };

  return (
    <div className={`and-pagina${carica ? " aggiorno" : ""}`} aria-busy={carica}>
      <Filtri dati={d} filtri={filtri} setFiltri={setFiltri} vedeTutto={vedeTutto} agenti={agenti} mio={mio} />
      <section className="and-scheda">
        <div className="and-cerca">
          <Icon name="search" size={18} color="var(--text-muted)" />
          <input type="search" className="and-campo" value={testo} onChange={(e) => azzera(setTesto)(e.target.value)} placeholder="Nome, codice o città" aria-label="Cerca un cliente" />
        </div>
        <div className="and-gruppi" role="group" aria-label="Quali clienti">
          {GRUPPI.filter((g) => g.id === "tutti" || g.id === scelto || conteggi[g.id]).map((g) => (
            <button key={g.id} type="button" className={`${g.id}${scelto === g.id ? " on" : ""}`} aria-pressed={scelto === g.id} onClick={() => azzera(setScelto)(g.id)}>{g.nome} <b>{conta(conteggi[g.id] ?? 0)}</b></button>
          ))}
        </div>
        {SPIEGA[scelto] && <p className="and-nota">{SPIEGA[scelto]}</p>}
        <div className="and-riga-ordine">
          <span role="status">{trovati.length === 1 ? "1 cliente" : `${conta(trovati.length)} clienti`}</span>
          <label>Ordina per <select className="and-campo" value={ordine} onChange={(e) => azzera(setOrdine)(e.target.value)}>{Object.entries(ORDINI).map(([k, o]) => <option key={k} value={k}>{o.nome}</option>)}</select></label>
        </div>
        {!trovati.length && <p className="and-vuoto">{lista.length ? "Nessun cliente trovato." : filtri.mese || filtri.zona || filtri.agente ? "Nessun cliente con questi filtri." : "Non hai ancora clienti assegnati."}</p>}
        <ul className="and-elenco">
          {trovati.slice(0, quanti).map((c) => (
            <li key={c.codice} className={c.gruppo === "fermi" || c.gruppo === "calo" ? c.gruppo : undefined}><button type="button" onClick={() => vai(`clienti/${encodeURIComponent(c.codice)}`)}>
              <span className="nome">{c.nome}<small>{[c.codice, c.zona, c.citta, vedeTutto && (c.agenti?.join(", ") || "senza rappresentante")].filter(Boolean).join(" · ")}</small><Segno gruppo={c.gruppo} />{c.gruppo === "fermi" && c.ultimo && <small>Ultimo acquisto: {meseAnno(c.ultimo)}</small>}</span>
              <span className="valore"><b>{euro(c.ora)}</b><Freccia ora={c.ora_c} prima={c.prima} /></span>
              <Icon name="chevron-right" size={18} color="var(--text-muted)" />
            </button></li>
          ))}
        </ul>
        {trovati.length > quanti && <button type="button" className="and-btn" onClick={() => setQuanti(quanti + PER_VOLTA)}>Mostra altri {Math.min(PER_VOLTA, trovati.length - quanti)}</button>}
        {d.mesi_confronto && <p className="and-nota">La percentuale è {controChe(d.anno, d.mesi_confronto)}.</p>}
      </section>
    </div>
  );
}
