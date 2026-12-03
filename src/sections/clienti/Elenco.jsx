import React from "react";
import { Icon } from "../../components/Icon.jsx";
import * as interno from "../../lib/internoApi.js";
import { getContaOfficine, getOfficine, getProvinceOfficine } from "../../lib/adminApi.js";
import { chiLiSegue, esitiDi } from "./api.js";
import { aperte, citta, corrisponde, elenco, miaAperta, nomeCorto, proponibili, restano, SPAZI, telefonoLink } from "./conti.js";
import { Chiedi } from "./Chiedi.jsx";

const { useCallback, useEffect, useMemo, useState } = React;

const PASSO = 30;
const MASSIMO = 300;
const SENZA = { stato: "", categoria: "", provincia: "" };

/* L'elenco dei clienti: una casella che capisce (nome, codice, città, telefono,
   partita IVA, in qualunque ordine) e sotto i risultati. Chi gestisce cerca fra
   tutti; chi ha il suo giro vede i suoi, e cercando trova anche gli altri, con
   il pulsante per chiederli. */
export function Elenco({ aperto, apri, puo, categorie, giro, onCambia, richieste, onRichiesta }) {
  const [q, setQ] = useState("");
  const [modo, setModo] = useState(puo.vedeTutti ? "tutti" : "miei");
  const [miei, setMiei] = useState(null);
  /* due letture, due guasti: se cadono «i miei» non deve sparire l'elenco di tutti */
  const [guastoMiei, setGuastoMiei] = useState(false);
  const [guastoTutti, setGuastoTutti] = useState(false);
  const [schede, setSchede] = useState([]);
  const [resta, setResta] = useState(null);       // null = non ancora letto: non si filtra su un conto che non c'è
  const [soloDaProporre, setSoloDaProporre] = useState(false);

  /* i miei, e le promozioni in corso: servono a dire chi è ancora da sentire */
  const carica = useCallback(async () => {
    try { setMiei(await interno.getClientiAgente()); setGuastoMiei(false); }
    catch { setGuastoMiei(true); }
  }, []);
  useEffect(() => { carica(); }, [carica, giro]);
  useEffect(() => {
    let vivo = true;
    interno.getSchede().then((s) => vivo && setSchede(proponibili(s))).catch(() => {});
    return () => { vivo = false; };
  }, []);

  /* tutti: li cerca il database, una manciata per volta */
  const [filtri, setFiltri] = useState(SENZA);
  const [apriFiltri, setApriFiltri] = useState(false);
  const [limite, setLimite] = useState(PASSO);
  const [tutti, setTutti] = useState({ righe: null, totale: 0, agenti: {} });
  const [cerco, setCerco] = useState(false);
  const [conta, setConta] = useState({});
  const [province, setProvince] = useState([]);
  const daTutti = puo.vedeTutti && modo !== "miei";
  /* I filtri valgono solo dove si vedono: in «Da attivare» il loro riquadro non
     c'è, e toglierebbero clienti senza che si capisca perché. */
  const attivi = modo === "tutti" ? filtri : SENZA;
  const stato = modo === "attesa" ? "in_attesa" : attivi.stato;

  useEffect(() => { setLimite(PASSO); }, [q, modo, filtri]);
  useEffect(() => {
    if (!puo.gestisce) return;
    getContaOfficine().then((n) => {
      setConta(n);
      // attivato l'ultimo, il pulsante «Da attivare» sparisce: si torna a tutti
      if (!n.in_attesa) setModo((m) => (m === "attesa" ? "tutti" : m));
    }).catch(() => {});
    getProvinceOfficine().then(setProvince).catch(() => {});
  }, [puo.gestisce, giro]);
  useEffect(() => {
    if (!daTutti) return undefined;
    let vivo = true;
    setCerco(true);
    // Attesa mentre si digita: senza, ogni lettera sarebbe una richiesta.
    const t = setTimeout(async () => {
      try {
        const r = await getOfficine({ q, vista: stato === "anagrafica" ? "anagrafica" : "tutti", stato: stato === "anagrafica" ? "" : stato,
          categoria: attivi.categoria, provincia: attivi.provincia, limit: limite, offset: 0 });
        const agenti = await chiLiSegue(r.righe.map((o) => o.id)).catch(() => ({}));
        if (vivo) { setTutti({ righe: r.righe, totale: r.totale, agenti }); setGuastoTutti(false); }
      } catch { if (vivo) setGuastoTutti(true); }
      finally { if (vivo) setCerco(false); }
    }, q ? 350 : 0);
    return () => { vivo = false; clearTimeout(t); };
  }, [daTutti, q, stato, attivi, limite, giro]);

  /* chi non vede tutti trova gli altri solo cercandoli: li dà una funzione del
     database, che dice anche chi li segue già */
  const [altri, setAltri] = useState([]);
  /* Al database va la parola com'è scritta: lui gli accenti non li toglie. */
  const lunga = useMemo(() => q.split(SPAZI).sort((a, b) => b.length - a.length)[0] ?? "", [q]);
  useEffect(() => {
    if (puo.vedeTutti || lunga.length < 2) { setAltri([]); return undefined; }
    let vivo = true;
    const t = setTimeout(() => {
      interno.cercaOfficineLibere(lunga, 25)
        .then((r) => vivo && setAltri(r.filter((o) => corrisponde(o, q))))
        .catch(() => vivo && setAltri([]));
    }, 350);
    return () => { vivo = false; clearTimeout(t); };
  }, [puo.vedeTutti, lunga, q]);

  const righe = useMemo(() => {
    if (daTutti) return tutti.righe?.map((o) => ({ ...o, agenti: (tutti.agenti[o.id] ?? []).map(nomeCorto) })) ?? null;
    return miei?.map((c) => ({ ...c, id: c.officina_id, agenti: c.condiviso_con ?? [] })).filter((c) => corrisponde(c, q)) ?? null;
  }, [daTutti, tutti, miei, q]);

  /* quante promozioni restano da proporre a chi è in elenco */
  const visibili = useMemo(() => (righe ?? []).map((r) => r.id), [righe]);
  useEffect(() => {
    if (!schede.length || !visibili.length) { setResta(null); return undefined; }
    let vivo = true;
    const ids = schede.map((s) => s.id);
    esitiDi(ids, visibili).then((e) => vivo && setResta(restano(visibili, ids, e))).catch(() => vivo && setResta(null));
    return () => { vivo = false; };
  }, [schede, visibili, giro]);

  /* chi è appena comparso in elenco non ha ancora il suo conto: resta in vista */
  const mostrate = soloDaProporre && resta ? righe?.filter((r) => resta[r.id] !== 0) : righe;
  const gia = useMemo(() => new Set((miei ?? []).map((r) => r.officina_id)), [miei]);
  const nuoviPerMe = altri.filter((o) => !gia.has(o.id) && !o.e_mio);
  const nTutti = Object.values(conta).reduce((t, n) => t + n, 0);
  const nAttesa = conta.in_attesa ?? 0;
  const filtrato = filtri.stato || filtri.categoria || filtri.provincia;

  const inAttesa = aperte(richieste);
  const invio = (e) => { e.preventDefault(); if (mostrate?.length) apri(mostrate[0].id); };
  const chip = (codice, testo, n) => (
    <button key={codice} type="button" className={`cl-chip ${modo === codice ? "on" : ""}`} aria-pressed={modo === codice}
      onClick={() => { setModo(codice); setSoloDaProporre(false); }}>{testo}{n == null ? "" : <span>{new Intl.NumberFormat("it-IT").format(n)}</span>}</button>
  );

  return (
    <div className="cl-elenco" data-giro="clienti">
      <form className="cl-cerca" role="search" onSubmit={invio}>
        <Icon name="search" size={22} />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off"
          placeholder="Nome, città, codice, telefono…" aria-label="Cerca un cliente: nome, città, codice, telefono o partita IVA" />
      </form>

      {puo.gestisce ? (
        <div className="cl-gesti">
          {inAttesa.length > 0 && (
            <button type="button" className="cl-avviso" onClick={() => apri("richieste")}>
              <Icon name="users" size={18} /> {inAttesa.length === 1 ? "1 richiesta in attesa" : `${inAttesa.length} richieste in attesa`} <Icon name="chevron-right" size={18} />
            </button>
          )}
          <button type="button" className="adm-btn" onClick={() => apri("assegna")}><Icon name="users" size={16} /> Assegna i clienti</button>
        </div>
      ) : (richieste ?? []).length > 0 && (
        <button type="button" className="cl-avviso piano" onClick={() => apri("richieste")}>
          <Icon name="clock" size={18} /> Le tue richieste{inAttesa.length ? ` · ${inAttesa.length} in attesa` : ""} <Icon name="chevron-right" size={18} />
        </button>
      )}

      <div className="cl-chips">
        {puo.vedeTutti && chip("tutti", "Tutti", nTutti || null)}
        {puo.vedeTutti && chip("miei", "I miei", miei?.length ?? null)}
        {puo.gestisce && nAttesa > 0 && chip("attesa", "Da attivare", nAttesa)}
        {schede.length > 0 && (
          <button type="button" className={`cl-chip ${soloDaProporre ? "on" : ""}`} aria-pressed={soloDaProporre} onClick={() => setSoloDaProporre((v) => !v)}><i className="cl-punto" aria-hidden="true" /> Promo da proporre</button>
        )}
        {puo.gestisce && modo === "tutti" && (
          <button type="button" className={`cl-chip ${apriFiltri || filtrato ? "on" : ""}`} aria-expanded={apriFiltri} onClick={() => setApriFiltri((v) => !v)}>Filtri</button>
        )}
      </div>

      {apriFiltri && puo.gestisce && modo === "tutti" && (
        <div className="cl-filtri">
          <select value={filtri.provincia} aria-label="Provincia" onChange={(e) => setFiltri({ ...filtri, provincia: e.target.value })}>
            <option value="">Tutte le province</option>
            {province.map((x) => <option key={x.sigla} value={x.sigla}>{x.sigla} ({x.n})</option>)}
          </select>
          <select value={filtri.categoria} aria-label="Categoria prezzi" onChange={(e) => setFiltri({ ...filtri, categoria: e.target.value })}>
            <option value="">Tutte le categorie</option>
            <option value="__senza">Senza categoria</option>
            {categorie.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
          <select value={filtri.stato} aria-label="Accesso al negozio" onChange={(e) => setFiltri({ ...filtri, stato: e.target.value })}>
            <option value="">Con e senza accesso</option>
            <option value="attiva">Entra nel negozio</option>
            <option value="sospesa">Accesso sospeso</option>
            <option value="anagrafica">Senza accesso</option>
          </select>
          {filtrato && <button type="button" className="adm-btn ghost mini" onClick={() => setFiltri(SENZA)}>Togli i filtri</button>}
        </div>
      )}

      {(daTutti ? guastoTutti : guastoMiei) ? (
        <div className="cl-vuoto">
          <p>Non riesco a leggere i clienti. Controlla la connessione.</p>
          <button type="button" className="adm-btn" onClick={() => onCambia?.()}>Riprova</button>
        </div>
      ) : !mostrate ? <p className="cl-vuoto">Carico i clienti…</p> : (
        <React.Fragment>
          {mostrate.length > 0 && (
            <ul className="cl-righe" aria-busy={cerco}>
              {mostrate.map((r) => (
                <li key={r.id} className="cl-fila">
                  <button type="button" className={`cl-riga ${aperto === r.id ? "on" : ""}`} aria-current={aperto === r.id ? "true" : undefined} onClick={() => apri(r.id)}>
                    <span className="cl-riga-chi">
                      <b>{r.ragione_sociale}</b>
                      <span>{[r.codice_cliente, citta(r)].filter(Boolean).join(" · ") || "senza codice"}</span>
                      {r.stato === "in_attesa" && <span className="adm-pill attesa">da attivare</span>}
                      {!daTutti && miaAperta(richieste, r.id) && <span className="adm-pill attesa">hai chiesto di non seguirlo più</span>}
                      {r.agenti.length > 0 && <span className="cl-riga-agenti"><Icon name="users" size={13} /> {daTutti ? "" : "anche "}{r.agenti.join(", ")}</span>}
                    </span>
                    {resta?.[r.id] > 0 && (
                      <span className="cl-conta" title={`${resta[r.id]} da proporre`}>{resta[r.id]}<span className="cl-nascosto"> da proporre</span></span>
                    )}
                    <span className="cl-riga-freccia"><Icon name="chevron-right" size={18} /></span>
                  </button>
                  {/* Chi è in giro chiama dall'elenco, senza aprire niente. */}
                  {r.telefono && <a className="cl-chiama" href={telefonoLink(r.telefono)} aria-label={`Chiama ${r.ragione_sociale}`}><Icon name="phone" size={20} /></a>}
                </li>
              ))}
            </ul>
          )}

          {mostrate.length === 0 && nuoviPerMe.length === 0 && (
            <div className="cl-vuoto">
              {q.trim() ? <p>{cerco ? "Cerco…" : <React.Fragment>Nessun cliente per «{q.trim()}». Prova con meno lettere o un'altra parola.</React.Fragment>}</p>
                : soloDaProporre ? <p>{daTutti ? "Non ci sono promozioni da proporre." : "Hai già proposto tutto a tutti."}</p>
                  : daTutti ? <p>{cerco ? "Cerco…" : "Nessun cliente con questi filtri."}</p>
                    : <p>Non segui ancora nessun cliente. Scrivi un nome qui sopra e premi «Chiedi di seguirlo».</p>}
            </div>
          )}

          {daTutti && mostrate.length > 0 && (
            <p className="cl-piede">
              <span>{new Intl.NumberFormat("it-IT").format(tutti.totale)} {tutti.totale === 1 ? "cliente" : "clienti"}</span>
              {tutti.totale > mostrate.length && limite < MASSIMO && !soloDaProporre && (
                <button type="button" className="adm-btn ghost" disabled={cerco} onClick={() => setLimite((n) => n + PASSO)}>{cerco ? "Carico…" : "Mostra altri"}</button>
              )}
              {tutti.totale > mostrate.length && limite >= MASSIMO && <span>Qui vedi i primi {MASSIMO}: cerca in alto per trovare gli altri.</span>}
            </p>
          )}

          {nuoviPerMe.length > 0 && (
            <React.Fragment>
              <h3 className="cl-sotto">Altri clienti</h3>
              <ul className="cl-righe">
                {nuoviPerMe.map((o) => (
                  <li key={o.id} className="cl-altro">
                    <span className="cl-riga-chi">
                      <b>{o.ragione_sociale}</b>
                      <span>{[o.codice_cliente, citta(o)].filter(Boolean).join(" · ")}</span>
                      {o.seguito_da_altri && <span className="cl-riga-agenti"><Icon name="users" size={13} /> Lo segue {elenco(o.agenti ?? []) || "un collega"}</span>}
                    </span>
                    <Chiedi officinaId={o.id} nome={o.ragione_sociale} tipo="aggiungi" richiesta={miaAperta(richieste, o.id)} onFatto={onRichiesta} />
                  </li>
                ))}
              </ul>
            </React.Fragment>
          )}
        </React.Fragment>
      )}

      {puo.gestisce && (
        <button type="button" className="adm-btn ghost cl-nuovo" onClick={() => apri("nuovo")}><Icon name="plus" size={16} /> Nuovo cliente</button>
      )}
    </div>
  );
}
