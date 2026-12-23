import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { useOrdine } from "./useOrdine.js";
import { azioniOrdine } from "./azioni.js";
import * as api from "./api.js";
import { BarraOrdine, Quantita, Riquadro } from "./comuni.jsx";
import Incolla from "./Incolla.jsx";
import { CATEGORIE, NOME_POLO, POLI, esplodi, totaliFiltri, filtroCorrisponde, euro, numero, nomeCategoria } from "./calcolo.js";

const { useState, useMemo, useCallback } = React;

const ORDINE_CATEGORIE = Object.fromEntries(CATEGORIE.map((c, i) => [c.id, i]));
const perCatalogo = (a, b) => (ORDINE_CATEGORIE[a.categoria] - ORDINE_CATEGORIE[b.categoria]) || (a.sort - b.sort) || a.codice.localeCompare(b.codice);
const QUANTI = 120;   // righe mostrate prima di «Mostra le altre»

/* L'ordine dei filtri al fornitore: riquadri, incolla, kit e l'elenco dei filtri
   con le caselle per Fiorenzuola e Napoli. I pezzi dei kit si sommano da soli. */
export default function OrdineFiltri({ base, fornitore, ordini, ordineId, apri, ricaricaElenco, isAdmin, avvisa, chiedi }) {
  const o = useOrdine(ordineId, { onErrore: useCallback((m) => avvisa(m, true), [avvisa]) });
  const [categoria, setCategoria] = useState("tutti");
  const [cerca, setCerca] = useState("");
  const [soloQ, setSoloQ] = useState(false);
  const [fuoco, setFuoco] = useState("entrambe");
  const [soloOrdinati, setSoloOrdinati] = useState(true);
  const [aperto, setAperto] = useState(null);   // fumetto «da quali kit»
  const [quanti, setQuanti] = useState(QUANTI);

  const filtri = useMemo(() => base.filtri.filter((f) => f.fornitore_id === fornitore.id), [base.filtri, fornitore.id]);
  const kitTutti = useMemo(() => base.kit.filter((k) => k.fornitore_id === fornitore.id), [base.kit, fornitore.id]);
  const filtroPerId = useMemo(() => new Map(filtri.map((f) => [f.id, f])), [filtri]);
  const kitPerId = useMemo(() => new Map(kitTutti.map((k) => [k.id, k])), [kitTutti]);

  const ordine = o.pronto ? o.ordine : null;
  const bozza = ordine?.stato === "bozza";
  const foto = ordine && ordine.stato !== "bozza" ? ordine.fotografia : null;

  /* Le righe da mostrare: dall'ordine vivo (bozza) o dalla fotografia (inviato). */
  const vista = useMemo(() => {
    if (!ordine) return null;
    if (foto) {
      const righe = (foto.filtri ?? []).map((f) => ({
        id: f.id, codice: f.codice, categoria: f.categoria, sort: f.ordine ?? 0, rif: f.rif, purflux: f.purflux, tecnocar: f.tecnocar,
        zaffo: f.zaffo, ufi: f.ufi, barcode: f.barcode, prezzo: f.prezzo == null ? null : Number(f.prezzo), prezzo_nota: f.prezzo_nota,
        sfusi: { fio: f.sfusi_fio, nap: f.sfusi_nap }, kit: { fio: f.kit_fio, nap: f.kit_nap }, tot: { fio: f.fio, nap: f.nap }, totale: f.fio + f.nap, dettaglio: [],
      }));
      const perCodice = new Map(righe.map((r) => [r.codice, r]));
      const kit = (foto.kit ?? []).map((k) => ({ id: k.id, codice: k.codice, descrizione: k.descrizione, q: { fio: k.fio, nap: k.nap }, pezzi: (k.componenti ?? []).map((c) => ({ codice: c.codice, quantita: c.quantita })) }));
      for (const k of kit) {
        for (const c of k.pezzi) {
          const r = perCodice.get(c.codice);
          if (r) r.dettaglio.push({ kit: { codice: k.codice, descrizione: k.descrizione }, kitFio: k.q.fio, kitNap: k.q.nap, perKit: c.quantita, fio: k.q.fio * c.quantita, nap: k.q.nap * c.quantita });
        }
      }
      return { righe: righe.sort(perCatalogo), kit, kitUnita: kit.reduce((a, k) => ({ fio: a.fio + k.q.fio, nap: a.nap + k.q.nap }), { fio: 0, nap: 0 }) };
    }
    const conti = esplodi(o.q, kitPerId);
    const zero = { fio: 0, nap: 0 };
    const righe = filtri
      .filter((f) => f.attivo || conti.get(f.id)?.totale)
      .map((f) => {
        const c = conti.get(f.id);
        return {
          id: f.id, codice: f.codice_l2f, categoria: f.categoria, sort: f.sort_order, rif: f.rif_fornitore, purflux: f.purflux, tecnocar: f.tecnocar,
          zaffo: f.zaffo, ufi: f.ufi, barcode: f.barcode, prezzo: f.prezzo, prezzo_nota: f.prezzo_nota,
          sfusi: c?.sfusi ?? zero, kit: c?.kit ?? zero, tot: c?.tot ?? zero, totale: c?.totale ?? 0, dettaglio: c?.dettaglio ?? [],
        };
      })
      .sort(perCatalogo);
    const kit = kitTutti
      .filter((k) => k.attivo || o.q.kit.get(k.id))
      .map((k) => ({ id: k.id, codice: k.codice, descrizione: k.descrizione, q: o.q.kit.get(k.id) ?? zero, pezzi: k.componenti.map((c) => ({ codice: filtroPerId.get(c.filtro_id)?.codice_l2f ?? "?", quantita: c.quantita })) }));
    let kitUnita = { fio: 0, nap: 0 };
    for (const [, k] of o.q.kit) kitUnita = { fio: kitUnita.fio + k.fio, nap: kitUnita.nap + k.nap };
    return { righe, kit, kitUnita };
  }, [ordine, foto, o.q, filtri, kitTutti, kitPerId, filtroPerId]);

  const t = useMemo(() => (vista ? totaliFiltri(vista.righe, vista.kitUnita) : null), [vista]);

  const mostrate = useMemo(() => {
    if (!vista) return [];
    return vista.righe.filter((r) => (categoria === "tutti" || r.categoria === categoria) && (!soloQ || r.totale > 0)
      && filtroCorrisponde({ codice_l2f: r.codice, rif_fornitore: r.rif, purflux: r.purflux, tecnocar: r.tecnocar, zaffo: r.zaffo, ufi: r.ufi, barcode: r.barcode }, cerca));
  }, [vista, categoria, soloQ, cerca]);

  /* Per l'incolla: prima i filtri, poi i kit (come il gestionale di prima). */
  const trova = useMemo(() => {
    const m = new Map();
    for (const k of kitTutti) if (k.attivo) m.set(k.codice.toUpperCase(), { tipo: "kit", id: k.id, codice: k.codice });
    for (const f of filtri) if (f.attivo) m.set(f.codice_l2f.toUpperCase(), { tipo: "filtro", id: f.id, codice: f.codice_l2f });
    return (codice) => m.get(String(codice ?? "").toUpperCase()) ?? null;
  }, [filtri, kitTutti]);
  const attuale = (tipo, id, polo) => (tipo === "kit" ? o.q?.kit.get(id) : o.q?.filtri.get(id))?.[polo] ?? 0;

  const azioni = azioniOrdine({ fornitore, ordine, apri, ricaricaElenco, rileggi: () => o.rileggi(true), avvisa });

  const esporta = async (formato) => {
    try {
      const m = await import("./esporta.js");
      const righe = vista.righe.filter((r) => (soloOrdinati || foto ? r.totale > 0 : true))
        .map((r) => ({ categoria: r.categoria, rif: r.rif, purflux: r.purflux, tecnocar: r.tecnocar, zaffo: r.zaffo, ufi: r.ufi, prezzo: r.prezzo, prezzo_nota: r.prezzo_nota, codice: r.codice, barcode: r.barcode, fio: r.tot.fio, nap: r.tot.nap }));
      const dati = { ordine: { numero: ordine.numero, titolo: ordine.titolo, stato: ordine.stato }, fornitore: { nome: fornitore.nome }, righe, soloOrdinati: soloOrdinati || !!foto, totali: t };
      if (formato === "excel") await m.esportaFiltriExcel(dati);
      else await m.esportaFiltriPdf(dati);
    } catch (e) {
      avvisa(e?.message ? `Impossibile creare il file: ${e.message}` : "Impossibile creare il file.", true);
    }
  };

  const azzera = async (polo) => {
    const ok = await chiedi({ titolo: `Azzerare ${NOME_POLO[polo]}?`, testo: `Tutte le quantità di ${NOME_POLO[polo]} in questo ordine verranno azzerate, inclusi i kit. L'altro polo resterà invariato.`, si: "Sì, azzera", rosso: true });
    if (!ok) return;
    try { await api.azzera(ordine.id, polo); await o.rileggi(true); avvisa(`${NOME_POLO[polo]} azzerata.`); } catch (e) { avvisa(e.message, true); }
  };

  const incolla = async (righe, sostituisci) => {
    try {
      const n = await api.incolla(ordine.id, righe, sostituisci);
      await o.rileggi(true);
      avvisa(`Inserite ${n} righe nell'ordine.`);
    } catch (e) { avvisa(e.message, true); throw e; }
  };

  if (o.errore && !ordine) {
    return <div className="ord-scheda ord-vuoto"><strong><Icon name="alert-circle" size={16} /> {o.errore}</strong><button type="button" className="ord-btn leggero" onClick={() => o.rileggi()}>Riprova</button></div>;
  }
  if (ordineId && !ordine) return <div className="ord-scheda ord-vuoto">Apertura dell'ordine…</div>;

  const strumenti = ordine && (
    <>
      {!foto && (
        <div className="ord-segmenti" role="group" aria-label="Contenuto del file">
          <button type="button" className={soloOrdinati ? "on" : ""} onClick={() => setSoloOrdinati(true)}>Solo ordinati</button>
          <button type="button" className={!soloOrdinati ? "on" : ""} onClick={() => setSoloOrdinati(false)}>Catalogo completo</button>
        </div>
      )}
      <button type="button" className="ord-btn pieno" onClick={() => esporta("excel")} disabled={!vista}><Icon name="download" size={15} /> Excel</button>
      <button type="button" className="ord-btn pieno" onClick={() => esporta("pdf")} disabled={!vista}><Icon name="file-text" size={15} /> PDF</button>
    </>
  );

  return (
    <>
      <BarraOrdine fornitore={fornitore} ordini={ordini} ordine={ordine} azioni={azioni} isAdmin={isAdmin} strumenti={strumenti} chiedi={chiedi} />
      {ordine && vista && t && (
        <div className="ord-piano">
          <div className="ord-riquadri">
            {POLI.map((p) => (
              <Riquadro key={p} tipo={p} titolo={NOME_POLO[p]} grande={numero(t.pezzi[p])} unita="pezzi">
                <p>{euro(t.importo[p])} · sfusi {numero(t.sfusi[p])} · da kit {numero(t.daKit[p])}</p>
              </Riquadro>
            ))}
            <Riquadro titolo="Totale ordine" grande={numero(t.totalePezzi)} unita="pezzi">
              <p>{numero(t.codici)} codici · kit {numero(t.kit.fio)} + {numero(t.kit.nap)} (già scomposti)</p>
            </Riquadro>
            <Riquadro tipo="soldi" titolo="Imponibile stimato" grande={euro(t.totaleImporto)}>
              {t.senzaPrezzo.length
                ? <p className="male">Senza prezzo: {t.senzaPrezzo.slice(0, 6).join(", ")}{t.senzaPrezzo.length > 6 ? "…" : ""}</p>
                : <p className="ok">Tutti i codici ordinati hanno il prezzo</p>}
            </Riquadro>
          </div>
          <div className="ord-lavoro">
            {bozza && <Incolla cerca={trova} attuale={attuale} onApplica={incolla} bloccato={!bozza} />}

            <details className="ord-scheda ord-pannello" open={vista.kit.some((k) => k.q.fio || k.q.nap) || undefined}>
              <summary>
                <Icon name="package-check" size={18} /> Kit <small>{vista.kit.length} kit · {numero(t.kit.fio + t.kit.nap)} ordinati · i filtri inclusi si sommano in automatico</small>
                <span className="freccia"><Icon name="chevron-down" size={18} /></span>
              </summary>
              <div className="ord-pannello-corpo">
                {vista.kit.length === 0 ? <p className="ord-vuoto">Nessun kit {foto ? "in questo ordine" : "nel catalogo"}.</p> : (
                  <div className="ord-kit-elenco">
                    {vista.kit.map((k) => (
                      <div key={k.id} className={`ord-kit ${k.q.fio || k.q.nap ? "con-q" : ""}`}>
                        <div className="ord-kit-testa"><b>{k.codice}</b><span>{k.descrizione}</span></div>
                        <div className="ord-pezzi">{k.pezzi.map((c) => <span key={c.codice}>{c.quantita > 1 ? `${c.quantita} × ` : ""}{c.codice}</span>)}</div>
                        <div className="ord-kit-q">
                          {POLI.map((p) => (
                            <label key={p}>{NOME_POLO[p]}
                              <Quantita valore={k.q[p]} sola={!bozza} etichetta={`Kit ${k.codice} per ${NOME_POLO[p]}`}
                                onSomma={(d) => o.cambia("kit", k.id, p, d, true)} onImposta={(v) => o.cambia("kit", k.id, p, v, false)} />
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </details>

            <div className="ord-scheda" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="ord-schede" role="tablist" aria-label="Categorie">
                {[{ id: "tutti", nome: "Tutti" }, ...CATEGORIE].map((c) => {
                  const righe = c.id === "tutti" ? vista.righe.length : vista.righe.filter((r) => r.categoria === c.id).length;
                  const pezzi = c.id === "tutti" ? t.totalePezzi : t.perCategoria[c.id] ?? 0;
                  return (
                    <button key={c.id} type="button" role="tab" aria-selected={categoria === c.id} className={categoria === c.id ? "on" : ""}
                      onClick={() => { setCategoria(c.id); setQuanti(QUANTI); }}>
                      {c.nome} <small>({righe})</small>{pezzi > 0 && <b>{numero(pezzi)} pz</b>}
                    </button>
                  );
                })}
              </div>
              <div className="ord-filtri-barra">
                <input className="ord-campo" type="search" value={cerca} onChange={(e) => { setCerca(e.target.value); setQuanti(QUANTI); }}
                  placeholder={`Cerca: codice L2F, ${fornitore.nome}, Purflux, Tecnocar, UFI, EAN`} aria-label="Cerca un filtro" />
                <label className="ord-spunta"><input type="checkbox" checked={soloQ} onChange={(e) => setSoloQ(e.target.checked)} /> Solo ordinati</label>
                <div className="ord-segmenti" role="group" aria-label="Filtra per polo">
                  {[["entrambe", "Entrambi"], ["fio", "Solo Fiorenzuola"], ["nap", "Solo Napoli"]].map(([v, nome]) => (
                    <button key={v} type="button" className={fuoco === v ? "on" : ""} onClick={() => setFuoco(v)}>{nome}</button>
                  ))}
                </div>
                {bozza && (
                  <>
                    <button type="button" className="ord-btn leggero piccolo" onClick={() => azzera("fio")} disabled={!t.pezzi.fio}>Azzera Fiorenzuola</button>
                    <button type="button" className="ord-btn leggero piccolo" onClick={() => azzera("nap")} disabled={!t.pezzi.nap}>Azzera Napoli</button>
                  </>
                )}
              </div>

              <div className={`ord-elenco filtri ${fuoco !== "entrambe" ? `solo-${fuoco}` : ""}`} role="table" aria-label="Filtri dell'ordine">
                <div className="ord-intesta" role="row">
                  <span className="c-art">Codice L2F e incroci</span>
                  <span className="c-prezzo">Prezzo</span>
                  <span className="c-fio">Fiorenzuola · sfusi + kit</span>
                  <span className="c-nap">Napoli · sfusi + kit</span>
                  <span className="c-tot">Totale</span>
                </div>
                {mostrate.length === 0 && <p className="ord-vuoto">{soloQ ? "Nessun filtro ordinato." : "Nessun filtro trovato."}</p>}
                {mostrate.slice(0, quanti).map((r) => (
                  <div key={r.id} role="row" className={`ord-riga ${r.totale ? (r.prezzo == null ? "senza-prezzo" : "con-q") : ""}`}>
                    <div className="c-art">
                      <div className="ord-codice">{r.codice}<small>{nomeCategoria(r.categoria)}</small></div>
                      <div className="ord-cross">
                        {r.rif && <span>{fornitore.nome} <b>{r.rif}</b></span>}
                        {r.purflux && <span>PUX <b>{r.purflux}</b></span>}
                        {r.tecnocar && <span>TEC <b>{r.tecnocar}</b></span>}
                        {r.zaffo && <span>ZAF <b>{r.zaffo}</b></span>}
                        {r.ufi && <span>UFI <b>{r.ufi}</b></span>}
                        {r.barcode && <span>EAN {r.barcode}</span>}
                      </div>
                    </div>
                    <div className="c-prezzo">
                      {r.prezzo != null ? <span className="ord-prezzo">{euro(r.prezzo, 3)}</span> : <span className="ord-nd">{r.prezzo_nota || "N.D."}</span>}
                    </div>
                    {POLI.map((p) => (
                      <div key={p} className={`c-${p}`}>
                        <div className="ord-cella-polo">
                          <span className="etichetta-polo">{NOME_POLO[p]}</span>
                          <Quantita valore={r.sfusi[p]} sola={!bozza} polo={p} etichetta={`${r.codice} sfusi per ${NOME_POLO[p]}`}
                            onSomma={(d) => o.cambia("filtro", r.id, p, d, true)} onImposta={(v) => o.cambia("filtro", r.id, p, v, false)} />
                          {r.kit[p] > 0 && (
                            <button type="button" className="ord-piu-kit" onClick={() => setAperto(aperto === r.id ? null : r.id)}
                              aria-expanded={aperto === r.id} title="Da quali kit provengono">+{r.kit[p]} kit</button>
                          )}
                          {r.kit[p] > 0 && <span className="ord-uguale">= {r.tot[p]}</span>}
                        </div>
                      </div>
                    ))}
                    <div className="c-tot">
                      <div className="ord-tot-pz">{r.totale || ""}</div>
                      {r.totale > 0 && r.prezzo != null && <div className="ord-tot-euro">{euro(r.totale * r.prezzo)}</div>}
                    </div>
                    {aperto === r.id && r.dettaglio.length > 0 && (
                      <div className="ord-fumetto" style={{ gridColumn: "1 / -1" }}>
                        <b>Pezzi provenienti dai kit</b>
                        <ul>
                          {r.dettaglio.map((d, i) => (
                            <li key={i}>{d.kit.codice}{d.kit.descrizione ? ` (${d.kit.descrizione})` : ""}: {d.perKit > 1 ? `${d.perKit} per kit, ` : ""}
                              Fiorenzuola +{d.fio}, Napoli +{d.nap}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ))}
                {mostrate.length > quanti && (
                  <div className="ord-altri">
                    <button type="button" className="ord-btn leggero" onClick={() => setQuanti((x) => x + 200)}>Mostra altri ({mostrate.length - quanti})</button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
