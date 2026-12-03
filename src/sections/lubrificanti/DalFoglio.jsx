import React from "react";
import { Icon } from "../../components/Icon.jsx";
import * as api from "./api.js";
import { costruisciIndici } from "./dati.js";
import { confrontaFoglio, NOMI_VOCI, righePerFoglio } from "./foglioAcquisti.js";
import { numero } from "./calcolo.js";

const { useState } = React;

/* «Aggiorna dal foglio», in cima a «Listini e condizioni».
   1. legge le schede acq_ del foglio «Listini L2F e acquisti» e mostra cosa cambierebbe, marchio per marchio;
   2. alla conferma salva esattamente quelle modifiche (una transazione nel database);
   3. riscrive nel foglio acquisto, vendita, margine e colora le righe trattate in magazzino. */

const oggi = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const data = (iso) => (iso ? iso.split("-").reverse().join("/") : "—");
const prezzo = (x) => (x == null ? "—" : `${numero(x, 2)} €`);
const percento = (x) => (x == null ? "nuovo" : `${x > 0 ? "+" : ""}${numero(x * 100, 1)}%`);
const MOSTRA = 40;

export default function DalFoglio({ indici, catalogo, acquisto, setErr, ricarica }) {
  const [lavoro, setLavoro] = useState(null);
  const [esito, setEsito] = useState(null);
  const [link, setLink] = useState(null);
  const [fatto, setFatto] = useState(null);
  const [aperto, setAperto] = useState(null);

  const leggi = async () => {
    setLavoro("leggo"); setFatto(null); setEsito(null); setAperto(null);
    try {
      const letto = await api.leggiFoglioAcquisti();
      setLink(letto.link ?? null);
      setEsito(confrontaFoglio(letto, indici, acquisto?.costi ?? [], oggi()));
    } catch (e) {
      setErr(e.message);
    } finally {
      setLavoro(null);
    }
  };

  /* `rinomine`: titoli di colonna da correggere nel foglio (es. L2F «Listino €/L» → «Netto €/L»). */
  const scriviFoglio = async (ind, acq, rinomine = []) => {
    const schede = righePerFoglio(ind, acq).map((s) => ({
      ...s, rinomina: rinomine.filter((x) => x.scheda === s.scheda).map(({ da, a }) => ({ da, a })),
    }));
    const r = await api.scriviNelFoglioAcquisti(schede);
    if (r?.link) setLink(r.link);
    return (r?.schede ?? []).reduce((n, s) => n + (s.evidenziate ?? 0), 0);
  };

  const conferma = async () => {
    const n = esito.modifiche.length;
    const avvisi = esito.marchi.reduce((t, m) => t + m.avvisi, 0);
    if (n && !window.confirm(`Stai per aggiornare ${n} prezzi d'acquisto${avvisi ? `; ${avvisi} presentano variazioni forti, controllali prima` : ""}. Confermi?`)) return;
    setLavoro("salvo");
    try {
      if (n) await api.applicaCostiDalFoglio(esito.modifiche);
      const acq = await api.caricaAcquisto();
      setLavoro("scrivo");
      const colorate = await scriviFoglio(costruisciIndici(catalogo, acq), acq, esito.rinomine);
      setFatto(`${n ? `${numero(n)} prezzi d'acquisto aggiornati.` : "Nessun prezzo d'acquisto da aggiornare."} Nel foglio sono stati scritti acquisto, vendita e margine; ${numero(colorate)} righe evidenziate (prodotti a magazzino).`);
      setEsito(null);
      ricarica();
    } catch (e) {
      setErr(e.message);
    } finally {
      setLavoro(null);
    }
  };

  const soloScrivi = async () => {
    setLavoro("scrivo"); setFatto(null);
    try {
      /* Si legge prima il foglio solo per sapere se qualche titolo di colonna va corretto. */
      const letto = await api.leggiFoglioAcquisti();
      const { rinomine } = confrontaFoglio(letto, indici, acquisto?.costi ?? [], oggi());
      const colorate = await scriviFoglio(indici, acquisto, rinomine);
      setFatto(`Nel foglio sono stati scritti acquisto, vendita e margine; ${numero(colorate)} righe evidenziate (prodotti a magazzino).`);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLavoro(null);
    }
  };

  const totale = esito?.modifiche.length ?? 0;
  return (
    <div className="mod-lub-scheda piena mod-lub-blocco">
      <div className="mod-lub-blocco-testa">
        <div>
          <h3 className="mod-lub-blocco-titolo">Prezzi d'acquisto dal foglio</h3>
          <p className="mod-lub-specifiche">Modifica i prezzi nelle schede acq_ del foglio «Listini L2F e acquisti», poi premi «Aggiorna dal foglio»: prima vedi cosa cambia, poi confermi.</p>
        </div>
        <span className="mod-lub-azioni-barra">
          {link && <a className="adm-btn ghost mini" href={link} target="_blank" rel="noreferrer"><Icon name="external-link" size={12} /> Apri il foglio</a>}
          <button type="button" className="adm-btn ghost mini" disabled={Boolean(lavoro)} onClick={soloScrivi}
            title="Scrive nel foglio acquisto, vendita e margine senza modificare i prezzi nel comparatore.">
            <Icon name="download" size={12} /> {lavoro === "scrivo" && !esito ? "Scrittura nel foglio…" : "Scrivi vendita e margine nel foglio"}
          </button>
          <button type="button" className="adm-btn mini" disabled={Boolean(lavoro)} onClick={leggi}>
            <Icon name="refresh-cw" size={12} /> {lavoro === "leggo" ? "Lettura foglio…" : "Aggiorna dal foglio"}
          </button>
        </span>
      </div>

      {fatto && <p className="mod-lub-avviso">{fatto}</p>}

      {esito && (
        <React.Fragment>
          {esito.schedeSenzaMarchio.length > 0 && (
            <p className="mod-lub-avviso">Schede ignorate (nessun marchio corrispondente): {esito.schedeSenzaMarchio.join(", ")}.</p>
          )}
          <div className="mod-lub-scorre">
            <table className="mod-lub-griglia a-tessere">
              <thead>
                <tr><th>Marchio</th><th className="mod-lub-destra">Nuovi</th><th className="mod-lub-destra">Modificati</th><th className="mod-lub-destra">Invariati</th><th className="mod-lub-destra">Codici sconosciuti</th><th className="mod-lub-destra">Da controllare</th><th /></tr>
              </thead>
              <tbody>
                {esito.marchi.map((m) => (
                  <tr key={m.marchio.id}>
                    <th scope="row" data-etichetta="Marchio">{m.marchio.nome}<span className="mod-lub-piccolo">scheda {m.scheda}</span></th>
                    <td className="mod-lub-destra" data-etichetta="Nuovi">{numero(m.nuovi.length)}</td>
                    <td className="mod-lub-destra" data-etichetta="Modificati">{numero(m.cambiati.length)}</td>
                    <td className="mod-lub-destra" data-etichetta="Invariati">{numero(m.invariati)}</td>
                    <td className="mod-lub-destra" data-etichetta="Codici sconosciuti">{numero(m.sconosciuti.length)}</td>
                    <td className="mod-lub-destra" data-etichetta="Da controllare">{numero(m.avvisi + m.problemi.length)}</td>
                    <td>
                      {(m.nuovi.length + m.cambiati.length + m.sconosciuti.length + m.problemi.length + m.rinomine.length) > 0 && (
                        <button type="button" className="mod-lub-link" onClick={() => setAperto(aperto === m.marchio.id ? null : m.marchio.id)}>
                          {aperto === m.marchio.id ? "Chiudi" : "Dettagli"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {esito.marchi.filter((m) => m.marchio.id === aperto).map((m) => <Dettaglio key={m.marchio.id} m={m} />)}

          <div className="mod-lub-blocco-testa">
            <p className="mod-lub-nota">
              {totale
                ? `Alla conferma si aggiornano ${numero(totale)} prezzi d'acquisto; il prezzo precedente resta nello storico fino al giorno prima. Le righe da controllare non vengono importate finché non le correggi nel foglio.`
                : "Nel foglio non ci sono prezzi d'acquisto diversi da quelli in vigore."}
            </p>
            <span className="mod-lub-azioni-barra">
              <button type="button" className="adm-btn ghost mini" disabled={Boolean(lavoro)} onClick={() => setEsito(null)}>Annulla</button>
              <button type="button" className="adm-btn mini" disabled={Boolean(lavoro)} onClick={conferma}>
                <Icon name="check" size={12} />{" "}
                {lavoro === "salvo" ? "Salvataggio…" : lavoro === "scrivo" ? "Scrittura nel foglio…" : totale ? `Conferma ${numero(totale)} prezzi` : "Scrivi vendita e margine nel foglio"}
              </button>
            </span>
          </div>
        </React.Fragment>
      )}
    </div>
  );
}

function Dettaglio({ m }) {
  const [tutte, setTutte] = useState(false);
  const voci = [...m.cambiati, ...m.nuovi].sort((a, b) => Number(b.avviso) - Number(a.avviso) || a.riga - b.riga);
  const visibili = tutte ? voci : voci.slice(0, MOSTRA);
  return (
    <div className="mod-lub-blocco">
      {voci.length > 0 && (
        <div className="mod-lub-scorre">
          <table className="mod-lub-griglia a-tessere">
            <thead>
              <tr><th>Riga</th><th>Codice</th><th>Olio</th><th>Prezzo</th><th className="mod-lub-destra">Prima €/L</th><th className="mod-lub-destra">Dopo €/L</th><th className="mod-lub-destra">Variazione</th><th>Dal</th></tr>
            </thead>
            <tbody>
              {visibili.map((v) => (
                <tr key={`${v.riga}-${v.voce}`} className={v.avviso ? "verifica" : ""}>
                  <td data-etichetta="Riga">{v.riga}</td>
                  <td data-etichetta="Codice">{v.codice}</td>
                  <td data-etichetta="Olio">{v.olio}<span className="mod-lub-piccolo">{v.confezione}</span></td>
                  <td data-etichetta="Prezzo">{NOMI_VOCI[v.voce] ?? v.voce}{v.avviso && <span className="mod-lub-bollo giallo">da controllare</span>}</td>
                  <td className="mod-lub-destra" data-etichetta="Prima €/L">{prezzo(v.prima)}</td>
                  <td className="mod-lub-destra" data-etichetta="Dopo €/L">{prezzo(v.dopo)}</td>
                  <td className="mod-lub-destra" data-etichetta="Variazione">{percento(v.variazione)}</td>
                  <td data-etichetta="Dal">{data(v.dal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {voci.length > MOSTRA && (
            <button type="button" className="mod-lub-link" onClick={() => setTutte(!tutte)}>
              {tutte ? "Mostra meno" : `Mostra tutte (${numero(voci.length)})`}
            </button>
          )}
        </div>
      )}
      {m.sconosciuti.length > 0 && (
        <p className="mod-lub-nota">
          Codici non presenti nel comparatore, ignorati: {m.sconosciuti.map((s) => `${s.codice} (riga ${s.riga})`).join(", ")}.
        </p>
      )}
      {m.problemi.length > 0 && (
        <ul className="mod-lub-nota">
          {m.problemi.map((p, i) => <li key={i}>{p.riga ? `Riga ${p.riga}${p.codice ? `, ${p.codice}` : ""}: ` : ""}{p.testo}</li>)}
        </ul>
      )}
      {m.ignorate.length > 0 && <p className="mod-lub-nota">Colonne non lette: {m.ignorate.join(", ")}.</p>}
      {m.rinomine.map((x) => (
        <p key={x.da} className="mod-lub-nota">La colonna «{x.da}» viene letta come «{x.a}»: alla conferma il titolo verrà corretto nel foglio.</p>
      ))}
      {m.mancanti > 0 && <p className="mod-lub-nota">{numero(m.mancanti)} confezioni del comparatore non sono nel foglio: mantengono il prezzo attuale.</p>}
    </div>
  );
}
