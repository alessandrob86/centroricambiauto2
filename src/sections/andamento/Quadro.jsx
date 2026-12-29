import React from "react";
import { Icon } from "../../components/Icon.jsx";
import * as api from "./api.js";
import { euro, conta, parole, classifica, giorno, nomeMesi, nonFiniti, conGruppo, daRiprendere, MINIMO } from "./conti.js";
import { useDati, Attesa, Guasto, Freccia, Segno, GraficoMesi, GraficoPeriodo, Barre, NelPeriodo } from "./comuni.jsx";
import Periodo, { TUTTO } from "./Periodo.jsx";
import Scarica from "./Scarica.jsx";
import { foglioQuadro } from "./foglio.js";

/* I filtri stanno sopra a tutto quello che comandano: prima quando, poi chi. */
export function Filtri({ dati, filtri, setFiltri, caricati, vedeTutto, agenti, mio }) {
  const cambia = (k) => (e) => setFiltri({ ...filtri, [k]: k === "anno" ? Number(e.target.value) : e.target.value });
  const soloMiei = !!mio && filtri.agente === mio.id;
  const attivi = filtri.zona || filtri.da || (filtri.agente && !soloMiei);
  return (
    <div className="and-filtri">
      {mio && (
        <div className="and-quali" role="group" aria-label="Quali clienti vedere">
          <button type="button" className={soloMiei ? "on" : ""} aria-pressed={soloMiei} onClick={() => setFiltri({ ...filtri, agente: mio.id })}>I miei clienti</button>
          <button type="button" className={filtri.agente ? "" : "on"} aria-pressed={!filtri.agente} onClick={() => setFiltri({ ...filtri, agente: "" })}>Tutti i clienti</button>
        </div>
      )}
      <Periodo caricati={caricati} filtri={filtri} setFiltri={setFiltri} />
      {!filtri.da && dati.anni.length > 0 && (
        <label className="and-etichetta">Anno
          <select className="and-campo" value={dati.anno} onChange={cambia("anno")}>{dati.anni.map((a) => <option key={a} value={a}>{a}</option>)}</select>
        </label>
      )}
      {(dati.zone.length > 1 || filtri.zona) && (
        <label className="and-etichetta">Zona
          <select className="and-campo" value={filtri.zona} onChange={cambia("zona")}><option value="">Tutte</option>{dati.zone.map((z) => <option key={z.id} value={z.id}>{z.nome}</option>)}</select>
        </label>
      )}
      {vedeTutto && agenti.length > 0 && (
        <label className="and-etichetta">Rappresentante
          <select className="and-campo" value={filtri.agente} onChange={cambia("agente")}><option value="">Tutti</option>{agenti.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</select>
        </label>
      )}
      {attivi && <button type="button" className="and-btn leggero" onClick={() => setFiltri({ ...filtri, ...TUTTO, zona: "", agente: soloMiei ? mio.id : "" })}><Icon name="x" size={15} /> Togli i filtri</button>}
    </div>
  );
}

/* Come il database chiama i clienti che non segue nessuno: «Non categorizzato», sempre in fondo. */
const NESSUNO = "00000000-0000-0000-0000-000000000000";

/** I nomi del menu: tutti quelli dell'anno, anche quando si guarda una persona o una zona sola. */
export function useAgenti(dati, filtri, { vedeTutto, mio, versione }) {
  const anno = dati?.anno ?? null, filtrato = !!(filtri.zona || filtri.agente);
  const interi = useDati(async () => (vedeTutto && filtrato && anno ? (await api.riepilogo({ anno })).agenti : null), [vedeTutto, filtrato, anno, versione]);
  const nomi = React.useRef(new Map());
  const visti = [...((filtrato && interi.dati) || (dati?.agenti ?? []))].filter((a) => a.id);
  for (const a of [...visti, ...(mio ? [mio] : [])]) nomi.current.set(a.id, a.nome);
  /* Chi è scelto resta nel menu anche se in quell'anno non ha venduto niente. */
  for (const id of [filtri.agente, mio?.id]) if (id && nomi.current.has(id) && !visti.some((a) => a.id === id)) visti.push({ id, nome: nomi.current.get(id) });
  return visti.sort((a, b) => (a.id === NESSUNO) - (b.id === NESSUNO) || a.nome.localeCompare(b.nome, "it"));
}

/** Quando si rilegge dal database. */
export const chiaviDi = (f, caricati, versione) => [f.anno, f.da, f.a, f.contro, f.da ? caricati : null, f.zona, f.agente, versione];

export default function Quadro({ filtri, setFiltri, caricati, setVista, versione, vedeTutto, mio, admin, vai }) {
  const { dati: d, errore, carica, ricarica } = useDati(() => api.numeri(filtri, caricati), chiaviDi(filtri, caricati, versione));
  const elenco = useDati(async () => (d ? api.suoiClienti(d, filtri) : []), [d]);
  const agenti = useAgenti(d, filtri, { vedeTutto, mio, versione });

  if (errore) return <Guasto testo={errore} riprova={ricarica} />;
  if (!d) return <Attesa />;
  if (!d.anno) {
    return (
      <div className="and-scheda and-vuoto">
        <strong>Non ci sono ancora dati.</strong>
        {admin ? <><p>Carica il fatturato da Excel, da un CSV o incollando i dati.</p><button type="button" className="and-btn pieno" onClick={() => vai("carica")}>Carica i dati</button></>
          : <p>I numeri compariranno qui appena l'amministratore li carica.</p>}
      </div>
    );
  }
  const t = d.tot, p = d.periodo, { quando, contro, erano, manca, pesa, avviso } = parole(d);
  const mesiCaricati = p ? [] : d.mesi.filter((m) => m.ora != null).map((m) => m.m);
  const clienti = conGruppo(elenco.dati, d);
  const { giu, su } = classifica(clienti), riprendi = daRiprendere(clienti);
  const primi = clienti.filter((c) => c.ora > 0).slice(0, 10);
  const apri = (c) => vai(`clienti/${encodeURIComponent(c)}`);
  const quota = d.obiettivo > 0 ? t.ora / d.obiettivo : null;
  const guarda = (scelto) => { setVista({ scelto, ordine: "perso" }); vai("clienti"); };

  return (
    <NelPeriodo.Provider value={!!p}><div className={`and-pagina${carica ? " aggiorno" : ""}`} aria-busy={carica}>
      <Filtri dati={d} filtri={filtri} setFiltri={setFiltri} caricati={caricati} vedeTutto={vedeTutto} agenti={agenti} mio={mio} />
      <Scarica pronto={!carica && !elenco.carica && !elenco.errore && !!elenco.dati}
        foglio={() => foglioQuadro({ d, clienti, filtri, vedeTutto, agenti, mio, titolo: vedeTutto && !(mio && filtri.agente === mio.id) ? "Andamento" : "I miei numeri" })} />

      <div className="and-numeri">
        <section className="and-scheda and-numero primo">
          <h2>Fatturato {quando}</h2>
          <p className="cifra">{euro(t.ora)}</p>
          {t.prima != null ? <p><Freccia ora={t.ora_c} prima={t.prima} grande /> {contro} ({euro(t.prima)})</p>
            : <p>{manca}</p>}
          {avviso && <p className="and-nota">{avviso}</p>}
          {!d.annuale && mesiCaricati.length > 0 && mesiCaricati.length < 12 && <p className="and-nota">Mesi caricati: {nomeMesi(mesiCaricati)}</p>}
          {d.incompleti?.length > 0 && <p className="and-nota">{nonFiniti(d.incompleti)}{admin ? " A mese finito ricarica il file: i numeri si aggiornano." : ""}</p>}
        </section>
        <section className="and-scheda and-numero">
          <h2>Clienti che hanno comprato</h2>
          <p className="cifra">{conta(t.clienti)}</p>
          {t.prima != null && <p>Erano {conta(t.clienti_prima)} {erano}</p>}
        </section>
        {quota != null && (
          <section className="and-scheda and-numero">
            <h2>Obiettivo {quando}</h2>
            <p className="cifra">{conta(quota * 100)}%</p>
            <div className="and-metro" role="img" aria-label={`Raggiunto il ${conta(quota * 100)} per cento`}><i style={{ width: `${Math.min(100, Math.max(0, quota * 100))}%` }} /></div>
            <p>{t.ora >= d.obiettivo ? `Raggiunto: era ${euro(d.obiettivo)}` : `Mancano ${euro(d.obiettivo - t.ora)} su ${euro(d.obiettivo)}`}</p>
          </section>
        )}
        {d.preventivi != null && (
          <section className="and-scheda and-numero">
            <h2>Preventivi {quando}</h2>
            <p className="cifra">{euro(d.preventivi)}</p>
          </section>
        )}
      </div>

      {(riprendi.fermi.quanti > 0 || riprendi.calo.quanti > 0) && (
        <section className="and-scheda">
          <header className="and-testa"><h2>Clienti da riprendere</h2></header>
          <p className="and-nota">Solo chi {pesa} ha comprato almeno {euro(MINIMO)}.</p>
          <div className="and-riprendi">
            {riprendi.fermi.quanti > 0 && (
              <button type="button" className="fermi" onClick={() => guarda("fermi")}>
                <b>{conta(riprendi.fermi.quanti)}</b><span>{p ? (riprendi.fermi.quanti === 1 ? "Non ha comprato" : "Non hanno comprato") : riprendi.fermi.quanti === 1 ? "Non compra più" : "Non comprano più"}{riprendi.fermi.manca > 0 && <small>Mancano {euro(riprendi.fermi.manca)} {p ? contro : "rispetto all'anno scorso"}</small>}</span><Icon name="chevron-right" size={20} />
              </button>
            )}
            {riprendi.calo.quanti > 0 && (
              <button type="button" className="calo" onClick={() => guarda("calo")}>
                <b>{conta(riprendi.calo.quanti)}</b><span>{p ? (riprendi.calo.quanti === 1 ? "Ha comprato molto meno" : "Hanno comprato molto meno") : riprendi.calo.quanti === 1 ? "Compra molto meno" : "Comprano molto meno"}<small>Mancano {euro(riprendi.calo.manca)} {p ? contro : "rispetto all'anno scorso"}</small></span><Icon name="chevron-right" size={20} />
              </button>
            )}
          </div>
        </section>
      )}

      {p ? <GraficoPeriodo somme={d.mesi} p={p} /> : d.mesi.length > 0 && <GraficoMesi mesi={d.mesi} anno={d.anno} />}

      {elenco.errore && <Guasto testo={elenco.errore} riprova={elenco.ricarica} />}
      {t.prima != null && (giu.length > 0 || su.length > 0) && (
        <div className="and-due">
          <Movimenti titolo="Chi è calato di più" righe={giu} apri={apri} vuoto="Nessun cliente in calo." />
          <Movimenti titolo="Chi è cresciuto di più" righe={su} apri={apri} vuoto="Nessun cliente in crescita." />
        </div>
      )}

      <div className="and-due">
        {d.per_zona.length > 1 && <Barre titolo="Zone" righe={d.per_zona} onScegli={(id) => setFiltri({ ...filtri, zona: id })} />}
        {vedeTutto && d.agenti?.length > 1 && (
          <Barre titolo="Rappresentanti" righe={d.agenti} onScegli={(id) => setFiltri({ ...filtri, agente: id })} />
        )}
      </div>
      {primi.length > 0 && (
        <section className="and-scheda">
          <header className="and-testa"><h2>Chi ha comprato di più</h2></header>
          <ul className="and-movimenti and-primi">
            {primi.map((c) => (
              <li key={c.codice}><button type="button" onClick={() => apri(c.codice)}>
                <span className="nome">{c.nome}<small>{[c.zona, vedeTutto && c.agenti?.join(", ")].filter(Boolean).join(" · ")}</small><Segno gruppo={c.gruppo} /></span>
                <span className="valore"><b>{euro(c.ora)}</b><Freccia ora={c.ora_c} prima={c.prima} /></span>
              </button></li>
            ))}
          </ul>
        </section>
      )}
      {d.aggiornato && <p className="and-nota">Ultimo caricamento: {giorno(d.aggiornato)}.</p>}
    </div></NelPeriodo.Provider>
  );
}

function Movimenti({ titolo, righe, apri, vuoto }) {
  return (
    <section className="and-scheda">
      <header className="and-testa"><h2>{titolo}</h2></header>
      {!righe.length && <p className="and-nota">{vuoto}</p>}
      <ul className="and-movimenti">
        {righe.map((c) => (
          <li key={c.codice}><button type="button" onClick={() => apri(c.codice)}>
            <span className="nome">{c.nome}<small>{c.citta ?? c.codice}</small><Segno gruppo={c.gruppo} /></span>
            <span className="valore"><b>{c.diff > 0 ? "+" : "−"}{euro(Math.abs(c.diff))}</b><Freccia ora={c.ora_c} prima={c.prima} /></span>
          </button></li>
        ))}
      </ul>
    </section>
  );
}
