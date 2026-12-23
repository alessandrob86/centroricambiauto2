import React from "react";
import { Icon } from "../../components/Icon.jsx";
import * as api from "./api.js";
import { Finestra } from "./comuni.jsx";
import { StatoFoglio } from "./Foglio.jsx";
import { nomeCategoria, euro, numero, costoKit, filtroCorrisponde, leggiNumero } from "./calcolo.js";
import "./catalogo.css";

const { useState, useMemo, useEffect, useRef } = React;

const comeTesto = (x) => (x == null ? "" : String(x).replace(".", ","));

/* ============================================================
   KIT — gruppi di filtri che si vendono insieme (per un veicolo).
   Una scheda per kit, con il costo ai prezzi d'acquisto di oggi.
   ============================================================ */
export default function Kit({ base, fornitore, ricaricaBase, avvisa, chiedi, foglio }) {
  const filtri = useMemo(() => base.filtri.filter((f) => f.fornitore_id === fornitore.id), [base.filtri, fornitore.id]);
  const filtroPerId = useMemo(() => new Map(filtri.map((f) => [f.id, f])), [filtri]);
  const kit = useMemo(() => base.kit.filter((k) => k.fornitore_id === fornitore.id)
    .sort((a, b) => ((a.sort_order ?? 0) - (b.sort_order ?? 0)) || String(a.codice).localeCompare(String(b.codice))), [base.kit, fornitore.id]);
  const [finestra, setFinestra] = useState(null);   // null | { kit } (kit null = nuovo)

  const togli = async (k) => {
    const ok = await chiedi({
      titolo: "Eliminare questo kit?",
      testo: `Il kit «${k.codice}» verrà eliminato, mentre i filtri che contiene resteranno nel catalogo. Se il kit è già presente in un ordine non può essere eliminato: in quel caso puoi disattivarlo da «Modifica» togliendo la spunta su «Attivo». Nel foglio dei prezzi la sua riga resta, barrata.`,
      si: "Sì, toglilo", rosso: true,
    });
    if (!ok) return;
    try {
      await api.eliminaKit(k.id);
      await ricaricaBase();
      avvisa("Kit eliminato.");
      foglio.allinea();
    } catch (e) {
      avvisa(e.message, true);
    }
  };

  return (
    <div className="ord-cat">
      <div className="ord-scheda ord-cat-testa">
        <h2>Kit filtri <small>({kit.length} kit)</small></h2>
        <div className="ord-cat-pulsanti">
          <button type="button" className="ord-btn rosso" onClick={() => setFinestra({ kit: null })}>
            <Icon name="plus" size={16} /> Nuovo kit
          </button>
        </div>
      </div>

      <StatoFoglio foglio={foglio} />

      {kit.length === 0 ? (
        <div className="ord-scheda ord-vuoto">Nessun kit presente. Premi «Nuovo kit» per crearne uno.</div>
      ) : (
        <div className="ord-kitg-elenco">
          {kit.map((k) => {
            const c = costoKit(k, filtroPerId);
            return (
              <article key={k.id} className={`ord-scheda ord-kitg ${k.attivo ? "" : "spento"}`}>
                <header>
                  <span className="ord-codice">{k.codice}</span>
                  {!k.attivo && <span className="ord-cat-tag spento">Non attivo</span>}
                </header>
                <p className="ord-kitg-desc">{k.descrizione || <span className="ord-cat-vuoto">Senza descrizione</span>}</p>

                <ul className="ord-kitg-comp">
                  {k.componenti.map((x) => {
                    const f = filtroPerId.get(x.filtro_id);
                    if (!f) return <li key={x.filtro_id}><span className="ord-cat-vuoto">Filtro non trovato</span></li>;
                    return (
                      <li key={x.filtro_id}>
                        <span className="nome">
                          {x.quantita > 1 && <b className="ord-kitg-q">{x.quantita} ×</b>}
                          <span className="ord-codice">{f.codice_l2f}</span>
                          <small>{nomeCategoria(f.categoria)}{f.rif_fornitore ? ` · ${f.rif_fornitore}` : ""}</small>
                        </span>
                        <span className="prezzo">
                          {f.prezzo != null ? <b className="ord-prezzo">{euro(f.prezzo, 3)}</b> : <span className="ord-nd" title="Prezzo mancante">{f.prezzo_nota || "N.D."}</span>}
                        </span>
                      </li>
                    );
                  })}
                  {k.componenti.length === 0 && <li><span className="ord-cat-vuoto">Nessun filtro nel kit.</span></li>}
                </ul>

                {c.manca && (
                  <div className="ord-avviso"><Icon name="triangle-alert" size={14} /> Manca un prezzo: il costo indicato è parziale.</div>
                )}
                <dl className="ord-kitg-conti">
                  <div><dt>Costo</dt><dd>{euro(c.costo, 2)}{c.manca && " +"}</dd></div>
                  <div><dt>Listino</dt><dd>{euro(k.listino, 2)}</dd></div>
                  <div><dt>Netto</dt><dd>{euro(k.netto, 2)}</dd></div>
                  <div><dt>Margine</dt><dd>{c.margine == null ? "—" : `${numero(c.margine, 1)} %`}</dd></div>
                </dl>
                {k.note && <p className="ord-kitg-note">{k.note}</p>}

                <span className="ord-cat-azioni">
                  <button type="button" className="ord-btn leggero" onClick={() => setFinestra({ kit: k })} aria-label={`Modifica il kit ${k.codice}`}>
                    <Icon name="pencil" size={16} /> Modifica
                  </button>
                  <button type="button" className="ord-btn leggero" onClick={() => togli(k)} aria-label={`Elimina il kit ${k.codice}`}>
                    <Icon name="trash-2" size={16} /> Togli
                  </button>
                </span>
              </article>
            );
          })}
        </div>
      )}

      {finestra && (
        <FinestraKit key={finestra.kit?.id ?? "nuovo"} iniziale={finestra.kit} kitTutti={kit} filtri={filtri} filtroPerId={filtroPerId}
          fornitore={fornitore} onChiudi={() => setFinestra(null)}
          onSalvato={async () => { await ricaricaBase(); avvisa("Kit salvato."); setFinestra(null); foglio.allinea(); }} />
      )}
    </div>
  );
}

/* ============================================================
   La finestra «Nuovo kit» / «Modifica kit».
   ============================================================ */
function FinestraKit({ iniziale, kitTutti, filtri, filtroPerId, fornitore, onChiudi, onSalvato }) {
  const nuovo = !iniziale;
  const [codice, setCodice] = useState(iniziale?.codice ?? "");
  const [descrizione, setDescrizione] = useState(iniziale?.descrizione ?? "");
  const [listino, setListino] = useState(comeTesto(iniziale?.listino));
  const [netto, setNetto] = useState(comeTesto(iniziale?.netto));
  const [note, setNote] = useState(iniziale?.note ?? "");
  const [attivo, setAttivo] = useState(iniziale?.attivo ?? true);
  const [componenti, setComponenti] = useState(() => (iniziale?.componenti ?? []).map((c) => ({ filtro_id: c.filtro_id, quantita: c.quantita })));
  const [cerca, setCerca] = useState("");
  const [errore, setErrore] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const primo = useRef(null);
  const casellaCerca = useRef(null);
  useEffect(() => { if (nuovo) primo.current?.focus(); }, [nuovo]);

  const pulisci = (f) => (e) => { f(e.target.value); setErrore(null); };

  const nListino = leggiNumero(listino);
  const nNetto = leggiNumero(netto);
  const cattivo = (x) => Number.isNaN(x) || (x != null && x < 0);
  const errListino = cattivo(nListino), errNetto = cattivo(nNetto);

  const dentro = useMemo(() => new Set(componenti.map((c) => c.filtro_id)), [componenti]);
  const tuttiTrovati = useMemo(() => {
    if (!cerca.trim()) return [];
    return filtri.filter((f) => f.attivo && !dentro.has(f.id) && filtroCorrisponde(f, cerca));
  }, [cerca, filtri, dentro]);
  const trovati = tuttiTrovati.slice(0, 12);

  const conti = useMemo(
    () => costoKit({ componenti, netto: Number.isFinite(nNetto) ? nNetto : null }, filtroPerId),
    [componenti, nNetto, filtroPerId],
  );

  const aggiungi = (f) => {
    setComponenti((c) => [...c, { filtro_id: f.id, quantita: 1 }]);
    setCerca("");
    setErrore(null);
    casellaCerca.current?.focus();
  };
  const cambiaQ = (id, delta) => setComponenti((c) => c.map((x) => (x.filtro_id === id ? { ...x, quantita: Math.max(1, Math.min(99, x.quantita + delta)) } : x)));
  const togliComp = (id) => setComponenti((c) => c.filter((x) => x.filtro_id !== id));

  const salva = async (ev) => {
    ev?.preventDefault();
    if (salvando) return;
    if (!codice.trim()) { setErrore("Inserisci il codice del kit."); return; }
    if (errListino || errNetto) { setErrore("Uno o più numeri non sono validi: controlla i campi in rosso."); return; }
    if (componenti.length === 0) { setErrore("Aggiungi almeno un filtro al kit."); return; }
    const massimo = Math.max(0, ...kitTutti.map((k) => k.sort_order ?? 0));
    setSalvando(true);
    setErrore(null);
    try {
      await api.salvaKit({
        id: iniziale?.id, codice, descrizione: descrizione.trim(), listino: nListino, netto: nNetto, note: note.trim(), attivo, componenti,
      }, fornitore.id, massimo + 1, iniziale?.componenti ?? []);
      await onSalvato();
    } catch (e) {
      setErrore(e.message);
      setSalvando(false);
    }
  };

  return (
    <Finestra titolo={nuovo ? "Nuovo kit" : "Modifica kit"} larga onChiudi={onChiudi}
      piede={<>
        <button type="button" className="ord-btn leggero" onClick={onChiudi}>Annulla</button>
        <button type="submit" form="ord-kitg-form" className="ord-btn rosso" disabled={salvando}>
          <Icon name="save" size={16} /> {salvando ? "Salvo…" : "Salva kit"}
        </button>
      </>}>
      <form id="ord-kitg-form" className="ord-cat-form" onSubmit={salva} noValidate>
        {errore && <div className="ord-avviso rosso" role="alert"><Icon name="alert-circle" size={14} /> {errore}</div>}

        <div className="ord-cat-anteprima grande" aria-live="polite">
          <span><small>Costo</small><b>{euro(conti.costo, 2)}{conti.manca && " +"}</b></span>
          <span><small>Margine</small><b>{conti.margine == null ? "—" : `${numero(conti.margine, 1)} %`}</b></span>
          {conti.manca && <em><Icon name="triangle-alert" size={13} /> Manca un prezzo: il costo è parziale.</em>}
        </div>

        <div className="ord-griglia">
          <label className="ord-etichetta">Codice (obbligatorio)
            <input ref={primo} className="ord-campo ord-cat-maiuscolo" value={codice} onChange={pulisci(setCodice)} maxLength={40} autoComplete="off" />
          </label>
          <label className="ord-etichetta">Descrizione del veicolo
            <input className="ord-campo" value={descrizione} onChange={pulisci(setDescrizione)} maxLength={160} autoComplete="off" />
          </label>
          <label className="ord-etichetta">Listino del kit (euro)
            <input className={`ord-campo ${errListino ? "errore" : ""}`} inputMode="decimal" value={listino} onChange={pulisci(setListino)} autoComplete="off" aria-invalid={errListino} />
            {errListino && <span className="ord-cat-errore">Valore non valido: inserisci ad esempio 45,90</span>}
          </label>
          <label className="ord-etichetta">Netto del kit (euro)
            <input className={`ord-campo ${errNetto ? "errore" : ""}`} inputMode="decimal" value={netto} onChange={pulisci(setNetto)} autoComplete="off" aria-invalid={errNetto} />
            {errNetto && <span className="ord-cat-errore">Valore non valido: inserisci ad esempio 32,00</span>}
          </label>
        </div>

        <label className="ord-etichetta">Note
          <textarea className="ord-campo ord-kitg-note-campo" rows={2} value={note} onChange={pulisci(setNote)} maxLength={400} />
        </label>

        <div className="ord-etichetta">Attivo
          <div className="ord-segmenti ord-cat-segmenti" role="group" aria-label="Attivo">
            <button type="button" className={!attivo ? "on" : ""} aria-pressed={!attivo} onClick={() => setAttivo(false)}>No, nascondi</button>
            <button type="button" className={attivo ? "on" : ""} aria-pressed={attivo} onClick={() => setAttivo(true)}>Sì</button>
          </div>
        </div>

        <fieldset className="ord-cat-gruppo">
          <legend>Filtri nel kit ({componenti.length})</legend>

          {componenti.length === 0 ? (
            <p className="ord-cat-aiuto">Ancora nessun filtro: cercane uno qui sotto e selezionalo per aggiungerlo.</p>
          ) : (
            <ul className="ord-kitg-righe">
              {componenti.map((c) => {
                const f = filtroPerId.get(c.filtro_id);
                const nome = f?.codice_l2f ?? "filtro non trovato";
                return (
                  <li key={c.filtro_id}>
                    <span className="nome">
                      <span className="ord-codice">{nome}</span>
                      {f && <small>{nomeCategoria(f.categoria)}{f.rif_fornitore ? ` · ${f.rif_fornitore}` : ""} · {f.prezzo != null ? euro(f.prezzo, 3) : (f.prezzo_nota || "N.D.")}</small>}
                    </span>
                    <span className="ord-q ord-kitg-quantita">
                      <button type="button" disabled={c.quantita <= 1} onClick={() => cambiaQ(c.filtro_id, -1)} aria-label={`Riduci quantità: ${nome}`}><Icon name="minus" size={16} /></button>
                      <output aria-label={`Quantità nel kit: ${nome}`}>{c.quantita}</output>
                      <button type="button" onClick={() => cambiaQ(c.filtro_id, 1)} aria-label={`Aumenta quantità: ${nome}`}><Icon name="plus" size={16} /></button>
                    </span>
                    <button type="button" className="ord-btn leggero" onClick={() => togliComp(c.filtro_id)} aria-label={`Rimuovi dal kit: ${nome}`}><Icon name="trash-2" size={16} /></button>
                  </li>
                );
              })}
            </ul>
          )}

          <label className="ord-etichetta">Aggiungi un filtro
            <input ref={casellaCerca} type="search" className="ord-campo" value={cerca} onChange={(e) => setCerca(e.target.value)}
              placeholder="Cerca codice: L2F, fornitore, Purflux, EAN…" autoComplete="off" />
          </label>
          {cerca.trim() && (
            trovati.length === 0
              ? <p className="ord-cat-aiuto">Nessun filtro attivo con questo codice (o già presente nel kit).</p>
              : (
                <ul className="ord-kitg-trovati">
                  {trovati.map((f) => (
                    <li key={f.id}>
                      <button type="button" onClick={() => aggiungi(f)}>
                        <Icon name="plus" size={16} />
                        <span className="ord-codice">{f.codice_l2f}</span>
                        <small>{nomeCategoria(f.categoria)}{f.rif_fornitore ? ` · ${f.rif_fornitore}` : ""}</small>
                      </button>
                    </li>
                  ))}
                  {tuttiTrovati.length > trovati.length && (
                    <li className="ord-cat-aiuto">Ci sono altri risultati: digita più caratteri per restringere la ricerca.</li>
                  )}
                </ul>
              )
          )}
        </fieldset>
      </form>
    </Finestra>
  );
}
