import React from "react";
import { Icon } from "../../components/Icon.jsx";
import * as api from "./api.js";
import { Finestra } from "./comuni.jsx";
import { StatoFoglio } from "./Foglio.jsx";
import {
  CATEGORIE, nomeCategoria, euro, margini, listinoL2f, controllaEan, prossimoEan, filtroCorrisponde, leggiNumero,
} from "./calcolo.js";
import "./catalogo.css";

const { useState, useMemo, useEffect, useRef } = React;

const PASSO = 150;   // righe mostrate per volta
const POSIZIONE = Object.fromEntries(CATEGORIE.map((c, i) => [c.id, i]));
const perCatalogo = (a, b) =>
  ((POSIZIONE[a.categoria] ?? 99) - (POSIZIONE[b.categoria] ?? 99)) || ((a.sort_order ?? 0) - (b.sort_order ?? 0)) || String(a.codice_l2f).localeCompare(String(b.codice_l2f));

const filtriN = (n) => `${n} ${n === 1 ? "filtro" : "filtri"}`;
const comeTesto = (x) => (x == null ? "" : String(x).replace(".", ","));

/* ---------- pezzetti che si ripetono in tabella e nelle schede ---------- */

function Ean({ codice }) {
  const c = String(codice ?? "").trim();
  if (!c) return <span className="ord-cat-vuoto">—</span>;
  const r = controllaEan(c);
  return r.valido
    ? <span className="ord-cat-ean">{c}</span>
    : <span className="ord-cat-ean male" title={r.motivo}><Icon name="triangle-alert" size={13} /> {c}</span>;
}

function PrezzoAcquisto({ f }) {
  if (f.prezzo != null) return <b className="ord-prezzo">{euro(f.prezzo, 3)}</b>;
  return <span className="ord-nd" title="Prezzo mancante">{f.prezzo_nota || "N.D."}</span>;
}

function PrezziVendita({ f, impostazioni }) {
  const m = margini(f, impostazioni);
  if (!m.length) return <span className="ord-cat-vuoto">—</span>;
  return (
    <span className="ord-cat-vendita">
      {m.map((x, i) => (
        <span key={i}><small>{x.etichetta}</small> <b>{x.valore == null ? "—" : euro(x.valore, 3)}</b></span>
      ))}
    </span>
  );
}

function Azioni({ f, onModifica, onTogli, esteso }) {
  return (
    <span className="ord-cat-azioni">
      <button type="button" className="ord-btn leggero" onClick={() => onModifica(f)} aria-label={`Modifica il filtro ${f.codice_l2f}`}>
        <Icon name="pencil" size={16} />{esteso && " Modifica"}
      </button>
      <button type="button" className="ord-btn leggero" onClick={() => onTogli(f)} aria-label={`Elimina il filtro ${f.codice_l2f}`}>
        <Icon name="trash-2" size={16} />{esteso && " Togli"}
      </button>
    </span>
  );
}

/* ============================================================
   CATALOGO FILTRI — l'elenco di tutti i filtri L2F del fornitore,
   con i codici incrociati, i prezzi e le due finestre per cambiarli.
   ============================================================ */
export default function Catalogo({ base, fornitore, ricaricaBase, avvisa, chiedi, foglio }) {
  const impostazioni = base.impostazioni;
  const filtri = useMemo(() => base.filtri.filter((f) => f.fornitore_id === fornitore.id), [base.filtri, fornitore.id]);
  const kitDelFornitore = useMemo(() => base.kit.filter((k) => k.fornitore_id === fornitore.id), [base.kit, fornitore.id]);

  const [categoria, setCategoria] = useState("tutti");
  const [cerca, setCerca] = useState("");
  const [soloCatalogo, setSoloCatalogo] = useState(false);
  const [soloSenzaPrezzo, setSoloSenzaPrezzo] = useState(false);
  const [anche, setAnche] = useState(false);   // anche i disattivati
  const [quanti, setQuanti] = useState(PASSO);
  const [finestra, setFinestra] = useState(null);   // null | { filtro } (filtro null = nuovo)
  const [esportando, setEsportando] = useState(null);

  useEffect(() => { setQuanti(PASSO); }, [categoria, cerca, soloCatalogo, soloSenzaPrezzo, anche]);

  /* Prima i filtri «a parte la categoria», così i numeri sulle linguette dicono quanti ne vedrai davvero. */
  const dopoCasella = useMemo(() => filtri
    .filter((f) => (anche || f.attivo)
      && (!soloCatalogo || f.catalogo)
      && (!soloSenzaPrezzo || f.prezzo == null)
      && filtroCorrisponde(f, cerca))
    .sort(perCatalogo), [filtri, anche, soloCatalogo, soloSenzaPrezzo, cerca]);
  const perCat = useMemo(() => {
    const c = { tutti: dopoCasella.length };
    for (const f of dopoCasella) c[f.categoria] = (c[f.categoria] ?? 0) + 1;
    return c;
  }, [dopoCasella]);
  const visibili = useMemo(() => (categoria === "tutti" ? dopoCasella : dopoCasella.filter((f) => f.categoria === categoria)), [dopoCasella, categoria]);
  const mostrate = visibili.slice(0, quanti);

  const togli = async (f) => {
    const ok = await chiedi({
      titolo: "Eliminare questo filtro?",
      testo: `«${f.codice_l2f}» verrà eliminato dal catalogo. Se vuoi solo nasconderlo, apri «Modifica» e togli la spunta da «Attivo». Non è possibile eliminare un filtro presente in un kit o in un ordine. Nel foglio dei prezzi la sua riga resta, barrata.`,
      si: "Sì, toglilo", rosso: true,
    });
    if (!ok) return;
    try {
      await api.eliminaFiltro(f.id);
      await ricaricaBase();
      avvisa("Filtro eliminato.");
      foglio.allinea();
    } catch (e) {
      avvisa(e.message, true);
    }
  };

  /* Excel e PDF di tutto il catalogo (anche i disattivati), con i kit già calcolati. */
  const esporta = async (tipo) => {
    setEsportando(tipo);
    try {
      const per = new Map(filtri.map((f) => [f.id, f]));
      const kit = kitDelFornitore.map((k) => ({
        ...k,
        componenti: k.componenti
          .map((c) => { const f = per.get(c.filtro_id); return f ? { codice: f.codice_l2f, categoria: f.categoria, quantita: c.quantita, prezzo: f.prezzo } : null; })
          .filter(Boolean),
      }));
      const dati = { filtri: [...filtri].sort(perCatalogo), kit, impostazioni, fornitore };
      const mod = await import("./esporta.js");
      if (tipo === "excel") await mod.esportaCatalogoExcel(dati);
      else await mod.esportaCatalogoPdf(dati);
    } catch (e) {
      avvisa("Impossibile preparare il file. Riprova.", true);
    } finally {
      setEsportando(null);
    }
  };

  const salvato = async () => {
    await ricaricaBase();
    avvisa("Filtro salvato.");
    setFinestra(null);
    foglio.allinea();
  };

  return (
    <div className="ord-cat">
      <div className="ord-scheda ord-cat-testa">
        <h2>Catalogo filtri L2F <small>({filtriN(filtri.length)})</small></h2>
        <div className="ord-cat-pulsanti">
          <button type="button" className="ord-btn rosso" onClick={() => setFinestra({ filtro: null })}>
            <Icon name="plus" size={16} /> Nuovo filtro
          </button>
          <button type="button" className="ord-btn leggero" disabled={!!esportando} onClick={() => esporta("excel")}>
            <Icon name="download" size={15} /> {esportando === "excel" ? "Preparazione…" : "Catalogo Excel"}
          </button>
          <button type="button" className="ord-btn leggero" disabled={!!esportando} onClick={() => esporta("pdf")}
            title="Uso interno: include i prezzi d'acquisto">
            <Icon name="file-text" size={15} /> {esportando === "pdf" ? "Preparazione…" : "Catalogo PDF"}
          </button>
        </div>
      </div>

      <StatoFoglio foglio={foglio} />

      <div className="ord-scheda ord-cat-comandi">
        <div className="ord-schede" role="tablist" aria-label="Categoria">
          {[{ id: "tutti", nome: "Tutti" }, ...CATEGORIE].map((c) => (
            <button key={c.id} type="button" role="tab" aria-selected={categoria === c.id} className={categoria === c.id ? "on" : ""}
              onClick={() => setCategoria(c.id)}>{c.nome}<b>{perCat[c.id] ?? 0}</b></button>
          ))}
        </div>
        <div className="ord-filtri-barra">
          <input type="search" className="ord-campo" value={cerca} onChange={(e) => setCerca(e.target.value)}
            placeholder="Cerca codice: L2F, fornitore, Purflux, EAN…" aria-label="Cerca un filtro per codice" />
          <label className="ord-spunta"><input type="checkbox" checked={soloCatalogo} onChange={(e) => setSoloCatalogo(e.target.checked)} /> Solo in catalogo (SÌ)</label>
          <label className="ord-spunta"><input type="checkbox" checked={soloSenzaPrezzo} onChange={(e) => setSoloSenzaPrezzo(e.target.checked)} /> Solo senza prezzo</label>
          <label className="ord-spunta"><input type="checkbox" checked={anche} onChange={(e) => setAnche(e.target.checked)} /> Mostra anche i non attivi</label>
        </div>
      </div>

      {visibili.length === 0 ? (
        <div className="ord-scheda ord-vuoto">
          {filtri.length === 0 ? "Nel catalogo non c'è ancora nessun filtro." : "Nessun filtro corrisponde alla ricerca."}
          {filtri.length > 0 && (cerca || soloCatalogo || soloSenzaPrezzo || categoria !== "tutti") && (
            <button type="button" className="ord-btn leggero" onClick={() => { setCerca(""); setSoloCatalogo(false); setSoloSenzaPrezzo(false); setCategoria("tutti"); }}>Azzera ricerca</button>
          )}
        </div>
      ) : (
        <>
          {/* Schermi larghi: tabella */}
          <div className="ord-scheda ord-cat-tabella-box">
            <table className="ord-cat-tabella">
              <thead>
                <tr>
                  <th>Codice L2F</th>
                  <th>{`Rif. ${fornitore.nome}`}</th>
                  <th>Purflux</th>
                  <th>Tecnocar</th>
                  <th>UFI / Zaffo</th>
                  <th>EAN</th>
                  <th className="d">Prezzo</th>
                  <th className="d">Listino L2F</th>
                  <th>Prezzi di vendita</th>
                  <th>Catalogo / ABC</th>
                  <th><span className="ord-cat-nascosto">Azioni</span></th>
                </tr>
              </thead>
              <tbody>
                {mostrate.map((f) => (
                  <tr key={f.id} className={f.attivo ? "" : "spento"}>
                    <td>
                      <span className="ord-codice">{f.codice_l2f}</span>
                      <small className="ord-cat-categoria">{nomeCategoria(f.categoria)}{!f.attivo && " · non attivo"}</small>
                    </td>
                    <td>{f.rif_fornitore || <span className="ord-cat-vuoto">—</span>}</td>
                    <td>{f.purflux || <span className="ord-cat-vuoto">—</span>}</td>
                    <td>{f.tecnocar || <span className="ord-cat-vuoto">—</span>}</td>
                    <td>
                      {f.ufi || f.zaffo ? <>{f.ufi && <div>{f.ufi}</div>}{f.zaffo && <div>{f.zaffo}</div>}</> : <span className="ord-cat-vuoto">—</span>}
                    </td>
                    <td><Ean codice={f.barcode} /></td>
                    <td className="d"><PrezzoAcquisto f={f} /></td>
                    <td className="d">{euro(listinoL2f(f, impostazioni), 2)}</td>
                    <td><PrezziVendita f={f} impostazioni={impostazioni} /></td>
                    <td>
                      {f.catalogo ? <span className="ord-cat-si">SI</span> : <span className="ord-cat-vuoto">—</span>}
                      {f.abc && <span className="ord-cat-abc">{f.abc}</span>}
                    </td>
                    <td><Azioni f={f} onModifica={(x) => setFinestra({ filtro: x })} onTogli={togli} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Schermi stretti: una scheda per filtro */}
          <div className="ord-cat-schede">
            {mostrate.map((f) => (
              <article key={f.id} className={`ord-scheda ord-cat-sch ${f.attivo ? "" : "spento"}`}>
                <header>
                  <span className="ord-codice">{f.codice_l2f}</span>
                  <span className="ord-cat-etichette">
                    <span className="ord-cat-tag">{nomeCategoria(f.categoria)}</span>
                    {f.catalogo && <span className="ord-cat-tag si">Catalogo</span>}
                    {f.abc && <span className="ord-cat-tag">ABC {f.abc}</span>}
                    {!f.attivo && <span className="ord-cat-tag spento">Non attivo</span>}
                  </span>
                </header>
                <div className="ord-cross">
                  {f.rif_fornitore && <span>{fornitore.nome} <b>{f.rif_fornitore}</b></span>}
                  {f.purflux && <span>Purflux <b>{f.purflux}</b></span>}
                  {f.tecnocar && <span>Tecnocar <b>{f.tecnocar}</b></span>}
                  {f.ufi && <span>UFI <b>{f.ufi}</b></span>}
                  {f.zaffo && <span>Zaffo <b>{f.zaffo}</b></span>}
                  {f.barcode && <span>EAN <Ean codice={f.barcode} /></span>}
                </div>
                <div className="ord-cat-soldi">
                  <span><small>Prezzo</small><PrezzoAcquisto f={f} /></span>
                  <span><small>Listino L2F</small><b>{euro(listinoL2f(f, impostazioni), 2)}</b></span>
                  <PrezziVendita f={f} impostazioni={impostazioni} />
                </div>
                <Azioni f={f} onModifica={(x) => setFinestra({ filtro: x })} onTogli={togli} esteso />
              </article>
            ))}
          </div>

          {visibili.length > mostrate.length && (
            <div className="ord-scheda ord-altri">
              <button type="button" className="ord-btn leggero" onClick={() => setQuanti((q) => q + PASSO)}>
                <Icon name="chevron-down" size={16} /> Mostra altri ({visibili.length - mostrate.length})</button>
            </div>
          )}
        </>
      )}

      {finestra && (
        <FinestraFiltro key={finestra.filtro?.id ?? "nuovo"} iniziale={finestra.filtro} filtri={filtri} fornitore={fornitore}
          impostazioni={impostazioni} onChiudi={() => setFinestra(null)} onSalvato={salvato} />
      )}
    </div>
  );
}

/* ============================================================
   La finestra «Nuovo filtro» / «Modifica filtro».
   I numeri si scrivono come capita (virgola o punto): se non si leggono, non si salva.
   ============================================================ */
function FinestraFiltro({ iniziale, filtri, fornitore, impostazioni, onChiudi, onSalvato }) {
  const nuovo = !iniziale;
  const [v, setV] = useState(() => ({
    categoria: iniziale?.categoria ?? "",
    codice: iniziale?.codice_l2f ?? "",
    prezzo: comeTesto(iniziale?.prezzo), prezzo_nota: iniziale?.prezzo_nota ?? "",
    barcode: iniziale?.barcode ?? "",
    rif: iniziale?.rif_fornitore ?? "", purflux: iniziale?.purflux ?? "", tecnocar: iniziale?.tecnocar ?? "",
    ufi: iniziale?.ufi ?? "", zaffo: iniziale?.zaffo ?? "",
    listino_pux: comeTesto(iniziale?.listino_pux), listino_l2f: comeTesto(iniziale?.listino_l2f),
    xng_sud: iniziale?.xng_sud ?? "", xng_nord: iniziale?.xng_nord ?? "",
    catalogo: iniziale?.catalogo ?? false, abc: iniziale?.abc ?? "",
    attivo: iniziale?.attivo ?? true,
  }));
  const [errore, setErrore] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [suggerimento, setSuggerimento] = useState(null);
  const primo = useRef(null);
  useEffect(() => { primo.current?.focus(); }, []);

  const metti = (k) => (e) => { setV((x) => ({ ...x, [k]: e.target.value })); setErrore(null); };
  const imposta = (k, valore) => { setV((x) => ({ ...x, [k]: valore })); setErrore(null); };

  const prezzo = leggiNumero(v.prezzo);
  const pux = leggiNumero(v.listino_pux);
  const l2f = leggiNumero(v.listino_l2f);
  const cattivo = (x) => Number.isNaN(x) || (x != null && x < 0);
  const errPrezzo = cattivo(prezzo), errPux = cattivo(pux), errL2f = cattivo(l2f);
  const ean = controllaEan(v.barcode);
  const eanDoppio = v.barcode.trim() && filtri.find((x) => x.id !== iniziale?.id && String(x.barcode ?? "").trim() === v.barcode.trim());

  /* L'anteprima dei prezzi: si ricalcola a ogni tasto, con i numeri che si leggono. */
  const bozza = {
    categoria: v.categoria,
    prezzo: Number.isFinite(prezzo) && prezzo != null ? prezzo : null,
    listino_pux: Number.isFinite(pux) ? pux : null,
    listino_l2f: Number.isFinite(l2f) ? l2f : null,
  };
  const anteprima = v.categoria ? margini(bozza, impostazioni) : [];
  const calcolato = !errL2f && l2f == null ? listinoL2f(bozza, impostazioni) : null;

  const suggerisci = () => {
    const e = prossimoEan(filtri, impostazioni);
    if (!e) { setSuggerimento("Impossibile suggerire il codice: nelle impostazioni manca il prefisso EAN aziendale."); return; }
    setSuggerimento(null);
    imposta("barcode", e);
  };

  const salva = async (ev) => {
    ev?.preventDefault();
    if (salvando) return;
    if (!v.categoria) { setErrore("Seleziona la categoria del filtro."); return; }
    if (!v.codice.trim()) { setErrore("Inserisci il codice L2F."); return; }
    if (errPrezzo || errPux || errL2f) { setErrore("Uno o più numeri non sono validi: controlla i campi in rosso."); return; }
    const massimo = Math.max(0, ...filtri.filter((x) => x.categoria === v.categoria).map((x) => x.sort_order ?? 0));
    setSalvando(true);
    setErrore(null);
    try {
      await api.salvaFiltro({
        id: iniziale?.id,
        categoria: v.categoria, codice_l2f: v.codice,
        rif_fornitore: v.rif.trim(), purflux: v.purflux.trim(), tecnocar: v.tecnocar.trim(), ufi: v.ufi.trim(), zaffo: v.zaffo.trim(),
        prezzo, prezzo_nota: v.prezzo_nota.trim(), barcode: v.barcode.trim(),
        listino_pux: pux, listino_l2f: l2f, xng_sud: v.xng_sud.trim(), xng_nord: v.xng_nord.trim(),
        catalogo: v.catalogo, abc: v.abc.trim(), attivo: v.attivo,
      }, fornitore.id, massimo + 1);
      await onSalvato();
    } catch (e) {
      setErrore(e.message);
      setSalvando(false);
    }
  };

  return (
    <Finestra titolo={nuovo ? "Nuovo filtro" : "Modifica filtro"} onChiudi={onChiudi}
      piede={<>
        <button type="button" className="ord-btn leggero" onClick={onChiudi}>Annulla</button>
        <button type="submit" form="ord-cat-form-filtro" className="ord-btn rosso" disabled={salvando}>
          <Icon name="save" size={16} /> {salvando ? "Salvo…" : "Salva filtro"}
        </button>
      </>}>
      <form id="ord-cat-form-filtro" className="ord-cat-form" onSubmit={salva} noValidate>
        {errore && <div className="ord-avviso rosso" role="alert"><Icon name="alert-circle" size={14} /> {errore}</div>}

        <div className="ord-griglia">
          <label className="ord-etichetta">Categoria (obbligatoria)
            <select className="ord-campo" value={v.categoria} onChange={metti("categoria")} ref={nuovo ? primo : null}>
              <option value="">Seleziona…</option>
              {CATEGORIE.map((c) => <option key={c.id} value={c.id}>{c.lungo}</option>)}
            </select>
          </label>
          <label className="ord-etichetta">Codice L2F (obbligatorio)
            <input className="ord-campo ord-cat-maiuscolo" value={v.codice} onChange={metti("codice")} maxLength={40} autoComplete="off" />
            {v.categoria === "abitacolo" && <span className="ord-cat-aiuto">Se finisce con LAB, nel foglio va tra gli antibatterici.</span>}
          </label>
        </div>

        <fieldset className="ord-cat-gruppo">
          <legend>Prezzo d'acquisto</legend>
          <div className="ord-griglia">
            <label className="ord-etichetta">Prezzo (euro)
              <input className={`ord-campo ${errPrezzo ? "errore" : ""}`} inputMode="decimal" value={v.prezzo} onChange={metti("prezzo")}
                placeholder="Vuoto se mancante" autoComplete="off" aria-invalid={errPrezzo} />
              {errPrezzo && <span className="ord-cat-errore">Valore non valido: ad esempio 4,25</span>}
            </label>
            {prezzo == null && (
              <label className="ord-etichetta">Nota sul prezzo
                <input className="ord-campo" value={v.prezzo_nota} onChange={metti("prezzo_nota")} placeholder="Ad esempio «su richiesta»" maxLength={80} />
              </label>
            )}
          </div>
          {anteprima.length > 0 && (
            <div className="ord-cat-anteprima" aria-live="polite">
              {anteprima.map((m, i) => (
                <span key={i}><small>{m.etichetta}</small><b>{m.valore == null ? "—" : euro(m.valore, 3)}</b></span>
              ))}
            </div>
          )}
        </fieldset>

        <fieldset className="ord-cat-gruppo">
          <legend>Codice a barre (EAN)</legend>
          <div className="ord-cat-riga-ean">
            <input className="ord-campo" inputMode="numeric" value={v.barcode} onChange={(e) => { metti("barcode")(e); setSuggerimento(null); }}
              aria-label="Codice EAN" maxLength={20} autoComplete="off" />
            <button type="button" className="ord-btn leggero" onClick={suggerisci}><Icon name="refresh-cw" size={15} /> Suggerisci il successivo</button>
          </div>
          {v.barcode.trim() && (
            ean.valido
              ? <div className="ord-cat-esito ok"><Icon name="check" size={14} /> EAN valido.</div>
              : <div className="ord-cat-esito attenzione"><Icon name="triangle-alert" size={14} /> {ean.motivo} Puoi comunque salvare.</div>
          )}
          {eanDoppio && <div className="ord-cat-esito attenzione"><Icon name="triangle-alert" size={14} /> Questo codice a barre è già assegnato al filtro {eanDoppio.codice_l2f}.</div>}
          {suggerimento && <div className="ord-cat-esito attenzione"><Icon name="info" size={14} /> {suggerimento}</div>}
        </fieldset>

        <fieldset className="ord-cat-gruppo">
          <legend>Codici incrociati</legend>
          <div className="ord-griglia">
            <label className="ord-etichetta">{`Rif. ${fornitore.nome}`}
              <input className="ord-campo" value={v.rif} onChange={metti("rif")} autoComplete="off" /></label>
            <label className="ord-etichetta">Purflux
              <input className="ord-campo" value={v.purflux} onChange={metti("purflux")} autoComplete="off" /></label>
            <label className="ord-etichetta">Tecnocar
              <input className="ord-campo" value={v.tecnocar} onChange={metti("tecnocar")} autoComplete="off" /></label>
            <label className="ord-etichetta">UFI
              <input className="ord-campo" value={v.ufi} onChange={metti("ufi")} autoComplete="off" /></label>
            {v.categoria === "abitacolo" && (
              <label className="ord-etichetta">Zaffo
                <input className="ord-campo" value={v.zaffo} onChange={metti("zaffo")} autoComplete="off" /></label>
            )}
          </div>
        </fieldset>

        <fieldset className="ord-cat-gruppo">
          <legend>Listini</legend>
          <div className="ord-griglia">
            <label className="ord-etichetta">Listino PUX (euro)
              <input className={`ord-campo ${errPux ? "errore" : ""}`} inputMode="decimal" value={v.listino_pux} onChange={metti("listino_pux")} autoComplete="off" aria-invalid={errPux} />
              {errPux && <span className="ord-cat-errore">Valore non valido: ad esempio 12,50</span>}
            </label>
            <label className="ord-etichetta">Listino L2F (euro)
              <input className={`ord-campo ${errL2f ? "errore" : ""}`} inputMode="decimal" value={v.listino_l2f} onChange={metti("listino_l2f")} autoComplete="off" aria-invalid={errL2f} />
              {errL2f && <span className="ord-cat-errore">Valore non valido: ad esempio 12,50</span>}
              {l2f == null && calcolato == null && !errL2f && <span className="ord-cat-aiuto">Se lasciato vuoto, viene calcolato dal listino PUX, se presente.</span>}
              {calcolato != null && <span className="ord-cat-aiuto">Dal listino PUX verrebbe {euro(calcolato, 2)}. Se il campo resta vuoto, nel foglio il prezzo non viene scritto.</span>}
              {calcolato != null && (
                <button type="button" className="ord-btn leggero piccolo ord-cat-usa" onClick={(e) => { e.preventDefault(); imposta("listino_l2f", comeTesto(Math.round(calcolato * 100) / 100)); }}>Usa {euro(calcolato, 2)}</button>
              )}
            </label>
            <label className="ord-etichetta">XNG Sud
              <input className="ord-campo" value={v.xng_sud} onChange={metti("xng_sud")} autoComplete="off" /></label>
            <label className="ord-etichetta">XNG Nord
              <input className="ord-campo" value={v.xng_nord} onChange={metti("xng_nord")} autoComplete="off" /></label>
          </div>
        </fieldset>

        <div className="ord-griglia">
          <div className="ord-etichetta">In catalogo<div className="ord-segmenti ord-cat-segmenti" role="group" aria-label="In catalogo">
              <button type="button" className={!v.catalogo ? "on" : ""} aria-pressed={!v.catalogo} onClick={() => imposta("catalogo", false)}>No</button>
              <button type="button" className={v.catalogo ? "on" : ""} aria-pressed={v.catalogo} onClick={() => imposta("catalogo", true)}>Sì</button>
            </div>
          </div>
          <label className="ord-etichetta">ABC
            <input className="ord-campo ord-cat-maiuscolo" value={v.abc} onChange={metti("abc")} maxLength={10} autoComplete="off" /></label>
        </div>

        <div className="ord-etichetta">Attivo
          <div className="ord-segmenti ord-cat-segmenti" role="group" aria-label="Attivo">
            <button type="button" className={!v.attivo ? "on" : ""} aria-pressed={!v.attivo} onClick={() => imposta("attivo", false)}>No, nascondi</button>
            <button type="button" className={v.attivo ? "on" : ""} aria-pressed={v.attivo} onClick={() => imposta("attivo", true)}>Sì</button>
          </div>
          {!v.attivo && <span className="ord-cat-aiuto">Un filtro non attivo non compare nei nuovi ordini.</span>}
        </div>
      </form>
    </Finestra>
  );
}
