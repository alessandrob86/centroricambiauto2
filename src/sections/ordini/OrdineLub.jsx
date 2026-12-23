import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { useOrdine } from "./useOrdine.js";
import { azioniOrdine } from "./azioni.js";
import * as api from "./api.js";
import { BarraOrdine, Quantita, Riquadro } from "./comuni.jsx";
import Incolla from "./Incolla.jsx";
import { indiceLubrificanti } from "./incolla.js";
import { NOME_POLO, POLI, euro, numero, inCartoni } from "./calcolo.js";
import { calcolaOrdine, confezione } from "../lubrificanti/calcolo.js";

const { useState, useMemo, useCallback } = React;

const QUANTI = 120;
const pulito = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "");
const r4 = (x) => Math.round(x * 1e4) / 1e4;

/* L'ordine dei lubrificanti di un marchio. Catalogo, costi e condizioni sono
   quelli del modulo Lubrificanti: qui si ordina e basta. A schermo il costo vero
   (sconti, omaggi, soglia, CONOU); nel file per il fornitore il netto. */
export default function OrdineLub({ fornitore, ordini, ordineId, apri, ricaricaElenco, isAdmin, avvisa, chiedi, lub }) {
  const o = useOrdine(ordineId, { onErrore: useCallback((m) => avvisa(m, true), [avvisa]) });
  const [cerca, setCerca] = useState("");
  const [soloQ, setSoloQ] = useState(false);
  const [soloPrezzo, setSoloPrezzo] = useState(false);
  const [sezione, setSezione] = useState("");
  const [fuoco, setFuoco] = useState("entrambe");
  const [quanti, setQuanti] = useState(QUANTI);

  const { indici, catalogo } = lub;
  const marchioId = fornitore.lub_marchio_id;
  const regole = useMemo(() => indici.regoleDi(marchioId), [indici, marchioId]);

  /* I formati del marchio, con il costo al litro di oggi. */
  const formati = useMemo(() => {
    const out = [];
    for (const olio of catalogo.oli) {
      if (olio.marchio_id !== marchioId) continue;
      for (const f of olio.formati) {
        const costo = indici.costoDi({ formato: f, olio });
        out.push({ formato: f, olio, costo });
      }
    }
    return out.sort((a, b) => (a.olio.sezione ?? "").localeCompare(b.olio.sezione ?? "") || a.olio.nome.localeCompare(b.olio.nome) || a.formato.litri - b.formato.litri);
  }, [catalogo, indici, marchioId]);
  const perId = useMemo(() => new Map(formati.map((x) => [x.formato.id, x])), [formati]);
  const sezioni = useMemo(() => [...new Set(formati.map((x) => x.olio.sezione).filter(Boolean))].sort(), [formati]);

  const ordine = o.pronto ? o.ordine : null;
  const bozza = ordine?.stato === "bozza";
  const foto = ordine && ordine.stato !== "bozza" ? ordine.fotografia : null;

  /* Le righe: dall'ordine vivo o, se inviato, dalla fotografia (prezzi di quel giorno). */
  const righe = useMemo(() => {
    if (!ordine) return [];
    if (foto) {
      return (foto.lubrificanti ?? []).map((l) => ({
        id: l.id, codice: l.codice, nome: l.olio, sae: l.sae, sezione: "", litri: Number(l.litri), pezziCartone: Number(l.pezzi_cartone) || 1,
        confezione: confezione({ litri: Number(l.litri), pezzi_cartone: Number(l.pezzi_cartone) || 1 }),
        nettoPezzo: l.netto == null ? null : Number(l.netto), finitoPezzo: l.finito == null ? null : Number(l.finito),
        q: { fio: l.fio, nap: l.nap }, totale: l.fio + l.nap, attivo: true, voce: null,
      }));
    }
    const zero = { fio: 0, nap: 0 };
    return formati
      .filter((x) => (x.formato.attivo && x.olio.attivo) || o.q.formati.get(x.formato.id))
      .map(({ formato: f, olio, costo }) => {
        const q = o.q.formati.get(f.id) ?? zero;
        return {
          id: f.id, codice: f.codice, nome: olio.nome, sae: olio.sae, sezione: olio.sezione ?? "", litri: f.litri, pezziCartone: Math.max(1, f.pezzi_cartone || 1),
          confezione: confezione(f), nettoPezzo: costo ? r4(costo.netto * f.litri) : null, finitoPezzo: costo ? r4(costo.finito * f.litri) : null,
          nettoLitro: costo?.netto ?? null, finitoLitro: costo?.finito ?? null, promo: costo?.promo ?? null,
          q, totale: q.fio + q.nap, attivo: f.attivo && olio.attivo,
        };
      });
  }, [ordine, foto, formati, o.q]);

  /* I conti: pezzi e litri per polo; netto per il file; costo finito con le condizioni del marchio. */
  const conti = useMemo(() => {
    const t = { pezzi: { fio: 0, nap: 0 }, litri: { fio: 0, nap: 0 }, netto: { fio: 0, nap: 0 }, codici: 0, cartoni: 0, senzaPrezzo: [] };
    for (const r of righe) {
      if (!r.totale) continue;
      t.codici += 1;
      t.cartoni += r.pezziCartone > 1 ? r.totale / r.pezziCartone : 0;
      for (const p of POLI) {
        t.pezzi[p] += r.q[p];
        t.litri[p] += r.q[p] * r.litri;
        if (r.nettoPezzo != null) t.netto[p] += r.q[p] * r.nettoPezzo;
      }
      if (r.nettoPezzo == null) t.senzaPrezzo.push(r.codice);
    }
    t.totalePezzi = t.pezzi.fio + t.pezzi.nap;
    t.totaleLitri = t.litri.fio + t.litri.nap;
    t.netto.totale = t.netto.fio + t.netto.nap;
    if (foto) {
      t.finito = righe.reduce((a, r) => a + (r.finitoPezzo != null ? r.totale * r.finitoPezzo : 0), 0);
      t.conto = null;
    } else {
      const perConto = righe.filter((r) => r.totale > 0 && perId.get(r.id)).map((r) => {
        const x = perId.get(r.id);
        return { formato: x.formato, olio: x.olio, ...inCartoni(r.totale, x.formato) };
      });
      t.conto = calcolaOrdine(perConto, regole, (r) => indici.costoDi({ formato: r.formato, olio: r.olio }, regole));
      t.finito = t.conto.totale;
    }
    return t;
  }, [righe, foto, perId, regole, indici]);

  const mostrate = useMemo(() => {
    const t = pulito(cerca);
    return righe.filter((r) => (!soloQ || r.totale > 0) && (!soloPrezzo || r.nettoPezzo != null) && (!sezione || r.sezione === sezione)
      && (!t || [r.codice, r.nome, r.sae, r.sezione, r.confezione].some((c) => pulito(c).includes(t))));
  }, [righe, cerca, soloQ, soloPrezzo, sezione]);

  const trova = useMemo(() => indiceLubrificanti(formati.filter((x) => x.formato.attivo).map((x) => ({
    id: x.formato.id, codice: x.formato.codice, pezzi_cartone: x.formato.pezzi_cartone, litri: x.formato.litri,
  }))), [formati]);
  const attuale = (tipo, id, polo) => o.q?.formati.get(id)?.[polo] ?? 0;

  /* All'invio si fissano netto e costo finito al pezzo di ogni formato ordinato. */
  const prezziLub = () => Object.fromEntries(righe.filter((r) => r.totale > 0).map((r) => [r.id, { netto: r.nettoPezzo, finito: r.finitoPezzo }]));
  const azioni = azioniOrdine({ fornitore, ordine, apri, ricaricaElenco, rileggi: () => o.rileggi(true), avvisa, prezziLub });

  const esporta = async (formato) => {
    try {
      const m = await import("./esporta.js");
      const elenco = righe.filter((r) => r.totale > 0).map((r) => ({
        codice: r.codice, prodotto: r.nome, sae: r.sae, confezione: r.confezione, pezziCartone: r.pezziCartone, litri: r.litri,
        nettoPezzo: r.nettoPezzo, nettoLitro: r.nettoPezzo != null && r.litri > 0 ? r4(r.nettoPezzo / r.litri) : null, fio: r.q.fio, nap: r.q.nap,
      }));
      const dati = {
        ordine: { numero: ordine.numero, titolo: ordine.titolo, stato: ordine.stato }, fornitore: { nome: fornitore.nome }, righe: elenco,
        totali: { pezzi: conti.pezzi, litri: conti.litri, totalePezzi: conti.totalePezzi, totaleLitri: conti.totaleLitri, cartoni: Math.round(conti.cartoni * 100) / 100, imponibile: conti.netto.totale, codiciSenzaPrezzo: conti.senzaPrezzo },
      };
      if (formato === "excel") await m.esportaLubExcel(dati); else await m.esportaLubPdf(dati);
    } catch (e) {
      avvisa(e?.message ? `Impossibile creare il file: ${e.message}` : "Impossibile creare il file.", true);
    }
  };

  const azzera = async (polo) => {
    const ok = await chiedi({ titolo: `Azzerare ${NOME_POLO[polo]}?`, testo: `Tutte le quantità di ${NOME_POLO[polo]} in questo ordine verranno azzerate. L'altro polo resterà invariato.`, si: "Sì, azzera", rosso: true });
    if (!ok) return;
    try { await api.azzera(ordine.id, polo); await o.rileggi(true); avvisa(`${NOME_POLO[polo]} azzerata.`); } catch (e) { avvisa(e.message, true); }
  };
  const incolla = async (elenco, sostituisci) => {
    try { const n = await api.incolla(ordine.id, elenco, sostituisci); await o.rileggi(true); avvisa(`Inserite ${n} righe nell'ordine.`); }
    catch (e) { avvisa(e.message, true); throw e; }
  };

  if (o.errore && !ordine) {
    return <div className="ord-scheda ord-vuoto"><strong><Icon name="alert-circle" size={16} /> {o.errore}</strong><button type="button" className="ord-btn leggero" onClick={() => o.rileggi()}>Riprova</button></div>;
  }
  if (ordineId && !ordine) return <div className="ord-scheda ord-vuoto">Apertura dell'ordine…</div>;

  const strumenti = ordine && (
    <>
      <button type="button" className="ord-btn pieno" onClick={() => esporta("excel")} disabled={!conti.codici}><Icon name="download" size={15} /> Excel</button>
      <button type="button" className="ord-btn pieno" onClick={() => esporta("pdf")} disabled={!conti.codici}><Icon name="file-text" size={15} /> PDF</button>
    </>
  );
  const soglia = conti.conto?.soglia;

  return (
    <>
      <BarraOrdine fornitore={fornitore} ordini={ordini} ordine={ordine} azioni={azioni} isAdmin={isAdmin} strumenti={strumenti} chiedi={chiedi} />
      {ordine && (
        <div className="ord-piano">
          <div className="ord-riquadri">
            {POLI.map((p) => (
              <Riquadro key={p} tipo={p} titolo={NOME_POLO[p]} grande={numero(conti.pezzi[p])} unita="pezzi">
                <p>{numero(conti.litri[p], 1)} litri · netto {euro(conti.netto[p])}</p>
              </Riquadro>
            ))}
            <Riquadro titolo="Totale ordine" grande={numero(conti.totalePezzi)} unita="pezzi">
              <p>{numero(conti.cartoni, 1)} cartoni · {numero(conti.totaleLitri, 1)} litri · {conti.codici} codici</p>
            </Riquadro>
            <Riquadro tipo="soldi" titolo="Costo reale (con CONOU)" grande={euro(conti.finito)}>
              <p>Netto fornitore {euro(conti.netto.totale)}{conti.conto?.conou ? ` · CONOU ${euro(conti.conto.conou)}` : ""}</p>
              {conti.conto?.scontoSoglia > 0 && <p className="ok">Sconto soglia −{euro(conti.conto.scontoSoglia)}</p>}
              {conti.conto?.omaggiCartoni > 0 && <p className="ok">Omaggio: {numero(conti.conto.omaggiCartoni)} cartoni</p>}
              {conti.conto?.omaggiOrdine > 0 && <p className="ok">Omaggio sull'ordine: {numero(conti.conto.omaggiOrdine)} cartoni</p>}
              {conti.senzaPrezzo.length > 0 && <p className="male">Senza prezzo: {conti.senzaPrezzo.slice(0, 4).join(", ")}{conti.senzaPrezzo.length > 4 ? "…" : ""}</p>}
            </Riquadro>
          </div>
          <div className="ord-lavoro">
            {soglia && !soglia.raggiunta && (
              <div className="ord-avviso">
                Per lo sconto extra del {numero(soglia.scontoPct, 1)}% mancano <b>{soglia.tipo === "cartoni" ? `${numero(soglia.mancano, 1)} cartoni` : euro(soglia.mancano)}</b>.
              </div>
            )}
            {soglia?.raggiunta && <div className="ord-avviso">Soglia raggiunta: sconto extra del {numero(soglia.scontoPct, 1)}% già applicato.</div>}

            {bozza && <Incolla lubrificanti cerca={trova} attuale={attuale} onApplica={incolla} bloccato={!bozza} />}

            <div className="ord-scheda" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="ord-filtri-barra">
                <input className="ord-campo" type="search" value={cerca} onChange={(e) => { setCerca(e.target.value); setQuanti(QUANTI); }}
                  placeholder="Cerca: codice, nome, gradazione" aria-label="Cerca un olio" />
                {!foto && sezioni.length > 1 && (
                  <select className="ord-campo" style={{ flex: "0 1 220px" }} value={sezione} onChange={(e) => setSezione(e.target.value)} aria-label="Gruppo">
                    <option value="">Tutti i gruppi</option>
                    {sezioni.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                )}
                <label className="ord-spunta"><input type="checkbox" checked={soloQ} onChange={(e) => setSoloQ(e.target.checked)} /> Solo ordinati</label>
                {!foto && <label className="ord-spunta"><input type="checkbox" checked={soloPrezzo} onChange={(e) => setSoloPrezzo(e.target.checked)} /> Solo con prezzo</label>}
                <div className="ord-segmenti" role="group" aria-label="Filtra per polo">
                  {[["entrambe", "Entrambi"], ["fio", "Solo Fiorenzuola"], ["nap", "Solo Napoli"]].map(([v, nome]) => (
                    <button key={v} type="button" className={fuoco === v ? "on" : ""} onClick={() => setFuoco(v)}>{nome}</button>
                  ))}
                </div>
                {bozza && (
                  <>
                    <button type="button" className="ord-btn leggero piccolo" onClick={() => azzera("fio")} disabled={!conti.pezzi.fio}>Azzera Fiorenzuola</button>
                    <button type="button" className="ord-btn leggero piccolo" onClick={() => azzera("nap")} disabled={!conti.pezzi.nap}>Azzera Napoli</button>
                  </>
                )}
              </div>

              <div className={`ord-elenco ${fuoco !== "entrambe" ? `solo-${fuoco}` : ""}`} role="table" aria-label="Oli dell'ordine">
                <div className="ord-intesta" role="row">
                  <span className="c-art">Olio e confezione</span>
                  <span className="c-prezzo">Netto al pezzo</span>
                  <span className="c-fio">Fiorenzuola (pezzi)</span>
                  <span className="c-nap">Napoli (pezzi)</span>
                  <span className="c-tot">Totale</span>
                </div>
                {mostrate.length === 0 && <p className="ord-vuoto">{soloQ ? "Nessun olio ordinato." : "Nessun olio trovato."}</p>}
                {mostrate.slice(0, quanti).map((r) => (
                  <div key={r.id} role="row" className={`ord-riga ${r.totale ? (r.nettoPezzo == null ? "senza-prezzo" : "con-q") : ""}`}>
                    <div className="c-art">
                      <div className="ord-codice">{r.codice}<small>{r.confezione}</small></div>
                      <div className="ord-cross"><span><b>{r.nome}</b></span>{r.sae && <span>{r.sae}</span>}{r.sezione && <span>{r.sezione}</span>}</div>
                    </div>
                    <div className="c-prezzo">
                      {r.nettoPezzo != null ? (
                        <>
                          <span className="ord-prezzo">{euro(r.nettoPezzo)}</span>
                          {r.finitoPezzo != null && r.litri > 0 && <div className="ord-tot-euro">reale {euro(r.finitoPezzo / r.litri, 3)}/L</div>}
                          {r.promo && <div className="ord-tot-euro">promo {r.promo.compra}+{r.promo.omaggio}</div>}
                        </>
                      ) : <span className="ord-nd">N.D.</span>}
                    </div>
                    {POLI.map((p) => (
                      <div key={p} className={`c-${p}`}>
                        <div className="ord-cella-polo">
                          <span className="etichetta-polo">{NOME_POLO[p]}</span>
                          <Quantita valore={r.q[p]} sola={!bozza} polo={p} cartone={r.pezziCartone} etichetta={`${r.codice} per ${NOME_POLO[p]}`}
                            onSomma={(d) => o.cambia("formato", r.id, p, d, true)} onImposta={(v) => o.cambia("formato", r.id, p, v, false)} />
                        </div>
                      </div>
                    ))}
                    <div className="c-tot">
                      <div className="ord-tot-pz">{r.totale || ""}</div>
                      {r.totale > 0 && (
                        <div className="ord-tot-euro">
                          {r.pezziCartone > 1 ? `${numero(r.totale / r.pezziCartone, r.totale % r.pezziCartone ? 1 : 0)} ct · ` : ""}{numero(r.totale * r.litri, 1)} L
                          {r.nettoPezzo != null && <><br />{euro(r.totale * r.nettoPezzo)}</>}
                        </div>
                      )}
                    </div>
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
