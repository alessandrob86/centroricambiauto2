import React from "react";
import { Icon } from "../../components/Icon.jsx";
import {
  syncCatalogo, setLineaSuCra,
  createCategoriaCliente, updateCategoriaCliente, deleteCategoriaCliente,
  createListino, updateListino, deleteListino, setListinoCategorie,
} from "../../lib/adminApi.js";
import { contenitoreDi, contenitoriSoloDi, idDaNome, anomalieContenitori } from "./conti.js";
import { Interruttore } from "./Scheda.jsx";
import { EtichetteProdotto } from "./Deposito.jsx";

const { useMemo, useState } = React;

const quando = (iso) => new Date(iso).toLocaleString("it-IT", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const officine = (n) => `${n} offici${n === 1 ? "na" : "ne"}`;

/* «Foglio e categorie»: le cose che valgono per tutto il catalogo.
   In cima l'unico «Aggiorna dal foglio»; poi quali linee L2F vanno anche sul
   CRA Store; poi le categorie di clienti. In fondo, chiuso, quello che serve
   solo quando qualcosa non torna. */
export function Foglio({ d, rileggi, setErr, creaProdotto }) {
  return (
    <div className="ng-foglio">
      <Aggiorna d={d} rileggi={rileggi} creaProdotto={creaProdotto} />
      <Linee prodotti={d.prodotti} rileggi={rileggi} />
      <Categorie d={d} rileggi={rileggi} />
      <PerEsperti d={d} rileggi={rileggi} setErr={setErr} />
    </div>
  );
}

/* ── aggiornare dal foglio ─────────────────────────────────────────── */
function Aggiorna({ d, rileggi, creaProdotto }) {
  const [busy, setBusy] = useState(false);
  const [esito, setEsito] = useState(null);
  const [male, setMale] = useState(null);
  const ultimo = d.ultimoSync;

  const aggiorna = async () => {
    setBusy(true); setEsito(null); setMale(null);
    const prima = new Map((d.prodotti ?? []).map((p) => [p.id, p.fonte_listino]));
    try {
      const r = await syncCatalogo();
      const dopo = await rileggi();
      const passati = (dopo?.prodotti ?? []).filter((x) => x.fonte_listino && prima.has(x.id) && !prima.get(x.id)).map((x) => x.codice);
      setEsito({ ...r, passati });
    } catch (e) {
      setMale(`L'aggiornamento non è riuscito${e?.message ? ` (${e.message})` : ""}. Riprova tra poco.`);
    } finally { setBusy(false); }
  };

  const mancanti = ultimo?.non_trovati ?? [];
  return (
    <section className="ng-blocco" aria-labelledby="ng-t-aggiorna">
      <h2 id="ng-t-aggiorna" className="ng-blocco-titolo grande"><Icon name="refresh-cw" size={20} /> Aggiorna i prezzi dal foglio</h2>
      <p className="ng-aiuto">
        I prezzi dei prodotti L2F arrivano dal foglio «Listini L2F e acquisti». Quando lo modifichi, premi qui per aggiornare
        il prezzo base e quelli delle categorie. I prodotti che non sono nel foglio non cambiano.
      </p>
      <div className="ng-aggiorna">
        <button type="button" className="adm-btn rosso ng-grosso" onClick={aggiorna} disabled={busy}>
          <Icon name="refresh-cw" size={18} /> {busy ? "Aggiorno…" : "Aggiorna dal foglio"}
        </button>
        <p className="ng-stato-foglio">{ultimo?.quando ? `Ultimo aggiornamento: ${quando(ultimo.quando)}.` : "Mai aggiornato da qui."}</p>
      </div>
      {male && <p className="ng-nota rosso" role="alert"><Icon name="alert-circle" size={16} /> <span>{male}</span></p>}
      {esito && (
        <div className="ng-esito" role="status">
          <p><Icon name="check-circle-2" size={18} /> <b>Fatto.</b> Aggiornati {esito.aggiornati_l2f ?? 0} prodotti e formati, con {esito.netti_universali ?? 0} prezzi base.</p>
          {esito.categorie_dal_foglio?.length > 0 && (
            <p>Colonne lette per le categorie: {esito.categorie_dal_foglio.map((c) => c.nome).join(", ")}.</p>
          )}
          {esito.colonne_ignorate?.length > 0 && (
            <p className="ng-rosso">Colonne non usate, perché nessuna categoria ha quel nome: {esito.colonne_ignorate.join(", ")}.</p>
          )}
          {esito.passati?.length > 0 && (
            <p className="ng-rosso">
              {esito.passati.length === 1 ? "Un prodotto inserito a mano ora prende" : `${esito.passati.length} prodotti inseriti a mano ora prendono`} i
              prezzi dal foglio ({esito.passati.join(", ")}): i prezzi che avevi scritto sono stati sostituiti.
            </p>
          )}
        </div>
      )}

      {mancanti.length > 0 && (
        <details className="ng-mancanti" open={mancanti.length <= 5}>
          <summary>
            <b>Nel foglio ma non nel catalogo: {mancanti.length}</b>
            <span>Il foglio non crea prodotti: li crei tu, con «Crea». Elenco dell'ultimo aggiornamento{ultimo?.quando ? `, ${quando(ultimo.quando)}` : ""}.</span>
          </summary>
          <ul>
            {mancanti.slice(0, 200).map((n, i) => {
              const codice = typeof n === "string" ? n : n.codice;
              const riga = (typeof n === "object" && n.riga) || {};
              const scheda = typeof n === "string" ? "" : n.scheda;
              const cosa = [riga.nome, riga.gamma, riga.imballo].filter(Boolean).join(" · ");
              const netto = riga.netto ?? riga.netto_nord ?? null;
              return (
                <li key={`${codice}-${i}`}>
                  <span className="ng-mancante-chi">
                    <b>{codice}</b>
                    <span>{cosa || scheda}{cosa && scheda ? ` · scheda ${scheda}` : ""}</span>
                  </span>
                  <button type="button" className="adm-btn ghost" aria-label={`Crea ${codice} nel catalogo`}
                    onClick={() => creaProdotto({ codice, nome: riga.nome || "", prezzo: netto })}>
                    <Icon name="plus" size={16} /> Crea
                  </button>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </section>
  );
}

/* ── linee L2F sul CRA Store ───────────────────────────────────────── */
function Linee({ prodotti, rileggi }) {
  const [busy, setBusy] = useState(null);
  const [male, setMale] = useState(null);
  const linee = useMemo(() => {
    const per = new Map();
    for (const p of prodotti ?? []) {
      if (!p.fonte_listino) continue;
      const g = per.get(p.fonte_listino) ?? { fonte: p.fonte_listino, totale: 0, suCra: 0 };
      g.totale += 1;
      if (p.su_cra) g.suCra += 1;
      per.set(p.fonte_listino, g);
    }
    return [...per.values()].sort((a, b) => a.fonte.localeCompare(b.fonte));
  }, [prodotti]);
  if (!linee.length) return null;

  const cambia = async (fonte, accesa) => {
    setBusy(fonte); setMale(null);
    try { await setLineaSuCra(fonte, accesa); await rileggi(); }
    catch { setMale("Modifica non riuscita. Riprova."); }
    finally { setBusy(null); }
  };
  return (
    <section className="ng-blocco" aria-labelledby="ng-t-linee">
      <h2 id="ng-t-linee" className="ng-blocco-titolo grande"><Icon name="store" size={20} /> Linee L2F visibili sul CRA Store</h2>
      <p className="ng-aiuto">Il sito L2F mostra tutte le linee. Qui scegli quali far vedere anche alle officine nel CRA Store. La modifica è attiva subito, senza premere «Salva».</p>
      {male && <p className="ng-nota rosso" role="alert"><Icon name="alert-circle" size={16} /> <span>{male}</span></p>}
      <div className="ng-interruttori">
        {linee.map((l) => {
          const accesa = l.suCra === l.totale;
          const parte = l.suCra > 0 && !accesa;
          return (
            <Interruttore key={l.fonte} acceso={accesa} disattivo={busy !== null} onCambia={(v) => cambia(l.fonte, v)}
              titolo={l.fonte}
              spiega={busy === l.fonte ? "Aggiorno…" : accesa ? `Tutti i ${l.totale} prodotti sono sul CRA Store.`
                : parte ? `Solo ${l.suCra} su ${l.totale} sono sul CRA Store: accendi per metterli tutti.`
                  : `${l.totale} prodotti, solo sul sito L2F.`} />
          );
        })}
      </div>
    </section>
  );
}

/* ── categorie di clienti ──────────────────────────────────────────── */
function Categorie({ d, rileggi }) {
  const [aperta, setAperta] = useState(null);     // id della categoria in modifica, o "nuova"
  const [modulo, setModulo] = useState({ nome: "", colore: "#bd3432", attiva: true });
  const [busy, setBusy] = useState(false);
  const [male, setMale] = useState(null);
  const [detto, setDetto] = useState(null);
  const dalFoglio = new Set((d.ultimoSync?.categorie_dal_foglio ?? []).map((c) => c.id));

  const apri = (c) => {
    setMale(null); setDetto(null);
    if (!c) { setAperta("nuova"); setModulo({ nome: "", colore: "#bd3432", attiva: true }); return; }
    setAperta(c.id); setModulo({ nome: c.nome ?? "", colore: c.colore || "#bd3432", attiva: c.attiva !== false });
  };
  const chiudi = () => { setAperta(null); setMale(null); };

  const salva = async () => {
    const nome = modulo.nome.trim();
    if (!nome) { setMale("Scrivi il nome della categoria."); return; }
    setBusy(true); setMale(null);
    try {
      if (aperta === "nuova") {
        const id = idDaNome(nome);
        if (!id) { setMale("Il nome deve avere almeno una lettera o un numero."); setBusy(false); return; }
        await createCategoriaCliente({ id, nome, colore: modulo.colore, sort_order: d.categorieCli.length });
        /* Il posto dove tenere i suoi prezzi si crea e si collega da solo:
           dimenticarlo renderebbe i prezzi invisibili a tutti. */
        const lid = await createListino({ nome, descrizione: `Prezzi ${nome}` });
        await setListinoCategorie(lid, [id]);
        setDetto(`Categoria «${nome}» creata. Se usi il foglio per i suoi prezzi, chiama la colonna ${nome.toUpperCase()}.`);
      } else {
        await updateCategoriaCliente(aperta, { nome, colore: modulo.colore, attiva: modulo.attiva });
        // il contenitore dei prezzi segue il nome della categoria, se è solo suo
        const [cont] = contenitoriSoloDi(d.listini, aperta);
        if (cont && cont.nome !== nome) await updateListino(cont.id, { nome });
        setDetto(`Categoria «${nome}» salvata.`);
      }
      setAperta(null);
      await rileggi();
    } catch (e) {
      setMale(String(e?.message || "").includes("duplicate") ? "Esiste già una categoria con questo nome." : "Salvataggio non riuscito. Riprova.");
    } finally { setBusy(false); }
  };

  const elimina = async (c, nClienti) => {
    /* I contenitori che valgono solo per lei se ne vanno con lei: lasciati lì
       terrebbero prezzi che nessuno vede più, e una categoria ricreata con lo
       stesso nome se li ritroverebbe addosso. */
    const soli = contenitoriSoloDi(d.listini, c.id);
    const nPrezzi = soli.reduce((s, l) => s + (l.n_cra ?? 0) + (l.n_l2f ?? 0), 0);
    const conseguenze = [
      nClienti > 0 ? `${officine(nClienti)} ${nClienti === 1 ? "torna" : "tornano"} al prezzo base` : null,
      nPrezzi > 0 ? `${nPrezzi} prezzi della categoria vengono cancellati` : null,
    ].filter(Boolean).join(" e ");
    if (!window.confirm(`Vuoi eliminare la categoria «${c.nome}»?${conseguenze ? `\n\n${conseguenze[0].toUpperCase()}${conseguenze.slice(1)}.` : ""}\n\nL'azione non si può annullare.`)) return;
    setBusy(true); setMale(null);
    try {
      await deleteCategoriaCliente(c.id);
      for (const l of soli) await deleteListino(l.id);
      setAperta(null); setDetto(`Categoria «${c.nome}» eliminata.`);
    }
    catch { setMale("Eliminazione non riuscita. Riprova."); }
    finally { setBusy(false); await rileggi(); }
  };

  const Modulo = ({ c = null, nClienti = 0 }) => (
    <div className="ng-cat-modulo">
      <div className="ng-campi">
        <label className="ng-campo">
          <span>Nome</span>
          <input type="text" value={modulo.nome} autoFocus placeholder="es. Rivenditori, Carrozzerie…"
            onChange={(e) => { setModulo((x) => ({ ...x, nome: e.target.value })); setMale(null); }} />
          {modulo.nome.trim() && <small>Nel foglio, la sua colonna dovrà chiamarsi <b>{modulo.nome.trim().toUpperCase()}</b>.</small>}
          {c && dalFoglio.has(c.id) && modulo.nome.trim() && modulo.nome.trim().toUpperCase() !== String(c.nome).toUpperCase() && (
            <small className="ng-attento">Oggi il foglio ha la colonna {String(c.nome).toUpperCase()}: cambia il nome anche lì, o al prossimo aggiornamento i prezzi di questa categoria non arriveranno.</small>
          )}
        </label>
        <label className="ng-campo stretto">
          <span>Colore</span>
          <input type="color" value={modulo.colore} onChange={(e) => setModulo((x) => ({ ...x, colore: e.target.value }))} />
        </label>
      </div>
      {c && (
        <Interruttore acceso={modulo.attiva} onCambia={(v) => setModulo((x) => ({ ...x, attiva: v }))} titolo="Attiva"
          spiega={modulo.attiva ? "Le officine di questa categoria vedono i prezzi dedicati." : "Disattivata: le officine di questa categoria pagano il prezzo base."} />
      )}
      {male && <p className="ng-nota rosso" role="alert"><Icon name="alert-circle" size={16} /> <span>{male}</span></p>}
      <div className="ng-tasti">
        <button type="button" className="adm-btn rosso" onClick={salva} disabled={busy}><Icon name="save" size={16} /> {busy ? "Salvo…" : c ? "Salva" : "Crea la categoria"}</button>
        <button type="button" className="adm-btn ghost" onClick={chiudi} disabled={busy}>Annulla</button>
        {c && <button type="button" className="adm-btn ghost ng-elimina" onClick={() => elimina(c, nClienti)} disabled={busy}><Icon name="trash-2" size={16} /> Elimina</button>}
      </div>
    </div>
  );

  return (
    <section className="ng-blocco" aria-labelledby="ng-t-categorie">
      <h2 id="ng-t-categorie" className="ng-blocco-titolo grande"><Icon name="users" size={20} /> Categorie di clienti</h2>
      <p className="ng-aiuto">
        Una categoria è un gruppo di officine con prezzi dedicati. Chi non è in nessuna categoria paga il prezzo base.
        Puoi assegnare un'officina a una categoria dalla sua scheda, in Clienti.
      </p>
      {detto && <p className="ng-detto" role="status"><Icon name="check-circle-2" size={18} /> <span>{detto}</span></p>}
      <ul className="ng-categorie">
        {d.categorieCli.map((c) => {
          const n = d.contaCat[c.id] ?? {};
          const nClienti = (n.conAccesso ?? 0) + (n.anagrafiche ?? 0);
          const cont = contenitoreDi(d.listini, c.id);
          const nPrezzi = cont ? (cont.n_cra ?? 0) + (cont.n_l2f ?? 0) : 0;
          const inFoglio = dalFoglio.has(c.id);
          return (
            <li key={c.id} className={aperta === c.id ? "aperta" : ""}>
              <div className="ng-cat">
                <i className="ng-cat-colore" style={{ background: c.colore || "var(--cra-red)" }} aria-hidden="true" />
                <span className="ng-cat-chi">
                  <b>{c.nome}</b>{c.attiva === false && <i className="ng-segno">disattivata</i>}
                  <span>{nClienti === 0 ? "Nessuna officina: questi prezzi non li vede nessuno" : officine(nClienti)} · {nPrezzi === 0 ? "nessun prezzo dedicato, pagano il prezzo base" : `${nPrezzi} prezzi dedicati`}</span>
                  <span className={inFoglio ? "" : "ng-grigio"}>{inFoglio ? `Prezzi dal foglio, colonna ${c.nome.toUpperCase()}` : "Nel foglio non ha una colonna: i prezzi si scrivono a mano"}</span>
                </span>
                {aperta !== c.id && <button type="button" className="adm-btn ghost" onClick={() => apri(c)} aria-label={`Modifica la categoria ${c.nome}`}><Icon name="pencil" size={16} /> Modifica</button>}
              </div>
              {aperta === c.id && Modulo({ c, nClienti })}
            </li>
          );
        })}
      </ul>
      {d.categorieCli.length === 0 && <p className="ng-vuoto">Non c'è ancora nessuna categoria: tutti pagano il prezzo base.</p>}
      {aperta === "nuova" ? <div className="ng-cat-nuova">{Modulo({})}</div>
        : <button type="button" className="adm-btn ghost" onClick={() => apri(null)}><Icon name="plus" size={16} /> Nuova categoria</button>}
    </section>
  );
}

/* ── per esperti ───────────────────────────────────────────────────── */
function PerEsperti({ d, rileggi, setErr }) {
  const anomalie = useMemo(() => anomalieContenitori(d.listini, d.categorieCli), [d.listini, d.categorieCli]);
  const [nuovo, setNuovo] = useState({ nome: "", priorita: 0 });
  const [bozze, setBozze] = useState({});          // id → modifiche non salvate
  const [male, setMale] = useState(null);
  const di = (l) => ({ ...l, ...(bozze[l.id] ?? {}) });
  /* I contenitori di un cliente in persona si gestiscono dalla sua scheda,
     in Clienti: qui non si rinominano né si eliminano. */
  const diCategoria = d.listini.filter((l) => !(l.officine ?? []).length);
  const diClienti = d.listini.length - diCategoria.length;
  const tocca = (id, patch) => setBozze((x) => ({ ...x, [id]: { ...(x[id] ?? {}), ...patch } }));

  const crea = async () => {
    const nome = nuovo.nome.trim();
    if (!nome) return;
    setMale(null);
    try { await createListino({ nome, priorita: Number(nuovo.priorita) || 0 }); setNuovo({ nome: "", priorita: 0 }); await rileggi(); }
    catch { setMale("Creazione non riuscita. Riprova."); }
  };
  const salva = async (l) => {
    setMale(null);
    try {
      await updateListino(l.id, { nome: l.nome, priorita: Number(l.priorita) || 0, attivo: l.attivo });
      await setListinoCategorie(l.id, l.categorie ?? []);
      setBozze((x) => { const y = { ...x }; delete y[l.id]; return y; });
      await rileggi();
    } catch { setMale(`Salvataggio di «${l.nome}» non riuscito. Riprova.`); }
  };
  const elimina = async (l) => {
    const n = (l.n_cra ?? 0) + (l.n_l2f ?? 0);
    if (!window.confirm(`Vuoi eliminare il contenitore «${l.nome}»?\n\n${n > 0 ? `Verranno eliminati anche i ${n} prezzi al suo interno, sia dal CRA Store sia dal sito L2F.` : "Non contiene prezzi."}\n\nL'azione non si può annullare.`)) return;
    setMale(null);
    try { await deleteListino(l.id); await rileggi(); }
    catch { setMale(`Eliminazione di «${l.nome}» non riuscita. Riprova.`); }
  };

  return (
    <details className="ng-blocco ng-esperti">
      <summary className="ng-blocco-titolo">
        <Icon name="cog" size={18} /> Per esperti: serve solo se qualcosa non torna
        {anomalie.length > 0 && <span className="ng-conta rosso">{anomalie.length}</span>}
      </summary>

      {anomalie.length > 0 && (
        <div className="ng-nota giallo">
          <Icon name="alert-circle" size={16} />
          <div><b>Da controllare</b><ul>{anomalie.map((a, i) => <li key={i}>{a}</li>)}</ul></div>
        </div>
      )}

      <h3 className="ng-sotto">Contenitori dei prezzi</h3>
      <p className="ng-aiuto">
        Il contenitore è dove il sito salva i prezzi di una categoria. Si crea e si collega da solo quando crei una
        categoria: di solito non serve toccarlo. La priorità conta solo se due contenitori sono collegati alla stessa categoria: si applica quello con il numero più alto.
      </p>
      {male && <p className="ng-nota rosso" role="alert"><Icon name="alert-circle" size={16} /> <span>{male}</span></p>}
      <ul className="ng-contenitori">
        {diCategoria.map((orig) => {
          const l = di(orig);
          const cambiato = !!bozze[l.id];
          return (
            <li key={l.id}>
              <div className="ng-campi">
                <label className="ng-campo"><span>Nome</span><input type="text" value={l.nome} onChange={(e) => tocca(l.id, { nome: e.target.value })} /></label>
                <label className="ng-campo stretto"><span>Priorità</span><input type="number" value={l.priorita} onChange={(e) => tocca(l.id, { priorita: e.target.value })} /></label>
              </div>
              <p className="ng-aiuto">
                {(l.n_cra ?? 0) + (l.n_l2f ?? 0)} prezzi{!l.attivo ? " · disattivato" : ""}
              </p>
              <div className="ng-chips" role="group" aria-label={`Categorie del contenitore ${l.nome}`}>
                {d.categorieCli.map((c) => {
                  const on = (l.categorie ?? []).includes(c.id);
                  return (
                    <button key={c.id} type="button" className={`ng-chip ${on ? "on" : ""}`} aria-pressed={on}
                      onClick={() => tocca(l.id, { categorie: on ? l.categorie.filter((x) => x !== c.id) : [...(l.categorie ?? []), c.id] })}>
                      {c.nome}
                    </button>
                  );
                })}
              </div>
              <Interruttore acceso={!!l.attivo} onCambia={(v) => tocca(l.id, { attivo: v })} titolo="Attivo" />
              <div className="ng-tasti">
                <button type="button" className="adm-btn ghost" onClick={() => salva(l)} disabled={!cambiato}><Icon name="save" size={16} /> Salva</button>
                <button type="button" className="adm-btn ghost ng-elimina" onClick={() => elimina(orig)} aria-label={`Elimina il contenitore ${orig.nome}`}><Icon name="trash-2" size={16} /> Elimina</button>
              </div>
            </li>
          );
        })}
      </ul>
      {diClienti > 0 && (
        <p className="ng-aiuto">
          {diClienti === 1 ? "C'è anche 1 contenitore dedicato a un solo cliente" : `Ci sono anche ${diClienti} contenitori dedicati a singoli clienti`}:
          si modificano dalla scheda del cliente, in Clienti.
        </p>
      )}
      <div className="ng-campi ng-nuovo-contenitore">
        <label className="ng-campo"><span>Nuovo contenitore</span><input type="text" value={nuovo.nome} placeholder="es. Promo primavera" onChange={(e) => setNuovo((x) => ({ ...x, nome: e.target.value }))} /></label>
        <label className="ng-campo stretto"><span>Priorità</span><input type="number" value={nuovo.priorita} onChange={(e) => setNuovo((x) => ({ ...x, priorita: e.target.value }))} /></label>
        <button type="button" className="adm-btn ghost" onClick={crea} disabled={!nuovo.nome.trim()}><Icon name="plus" size={16} /> Crea</button>
      </div>

      <h3 className="ng-sotto">Archivio foto e PDF</h3>
      <EtichetteProdotto setErr={setErr} />
    </details>
  );
}
