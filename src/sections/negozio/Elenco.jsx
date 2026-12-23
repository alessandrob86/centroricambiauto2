import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { formatEuro, PLACEHOLDER_IMG } from "../../lib/craCatalog.js";
import { FILTRI, contaFiltri, prezzoInElenco, ingrandito } from "./conti.js";

const { useMemo } = React;

const quando = (iso) => new Date(iso).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Dove si vede un prodotto, in parole. */
export function doveSiVede(p) {
  if (!p.attivo) return "nascosto";
  if (p.su_cra && p.su_l2f) return "CRA Store e sito L2F";
  if (p.su_cra) return "solo CRA Store";
  if (p.su_l2f) return "solo sito L2F";
  return "pubblicato, ma su nessun sito";
}

/** Il segno dell'offerta a tempo, se c'è. */
export function segnoOfferta(p, ora = Date.now()) {
  if (!p.cra_offerta_a) return null;
  const fine = Date.parse(p.cra_offerta_a);
  const da = p.cra_offerta_da ? Date.parse(p.cra_offerta_da) : null;
  if (fine <= ora) return { testo: "offerta finita", tono: "grigio" };
  if (da && da > ora) return { testo: `offerta dal ${new Date(da).toLocaleDateString("it-IT", { day: "numeric", month: "short" })}`, tono: "grigio" };
  return { testo: `in offerta fino al ${new Date(fine).toLocaleDateString("it-IT", { day: "numeric", month: "short" })}`, tono: "rosso" };
}

/** Ricerca, filtri a pulsante e reparto: gli stessi per l'elenco e la tabella. */
export function Filtri({ filtri, tutti, reparti }) {
  const { q, setQ, filtro, setFiltro, reparto, setReparto } = filtri;
  const conta = useMemo(() => contaFiltri(tutti), [tutti]);
  const macro = reparti.filter((c) => !c.parent_id);
  return (
    <React.Fragment>
      <form className="ng-cerca" role="search" onSubmit={(e) => e.preventDefault()}>
        <span aria-hidden="true"><Icon name="search" size={20} /></span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca un prodotto"
          placeholder="Cerca: nome, codice, marchio…" autoComplete="off" />
      </form>
      <div className="ng-chips" role="group" aria-label="Quali prodotti">
        {FILTRI.filter((f) => f.id === "tutti" || conta[f.id] > 0 || f.id === filtro).map((f) => (
          <button key={f.id} type="button" className={`ng-chip ${filtro === f.id ? "on" : ""}`} aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>
            {f.nome} <span>{conta[f.id]}</span>
          </button>
        ))}
      </div>
      {macro.length > 1 && (
        <label className="ng-reparto">
          <span>Reparto</span>
          <select value={reparto} onChange={(e) => setReparto(e.target.value)}>
            <option value="">Tutti i reparti</option>
            {macro.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
        </label>
      )}
    </React.Fragment>
  );
}

/* L'elenco dei prodotti: una riga per prodotto, tutta da toccare. */
export function Elenco({ prodotti, tutti, righe, reparti, filtri, aperto, apri, nuovo, largo, ultimoSync, vaiFoglio, vaiTabella, detto }) {
  const filtrato = filtri.q.trim() || filtri.filtro !== "tutti" || filtri.reparto;
  const azzera = () => { filtri.setQ(""); filtri.setFiltro("tutti"); filtri.setReparto(""); };
  return (
    <div className="ng-elenco">
      <div className="ng-cima">
        <button type="button" className="adm-btn rosso ng-nuovo" onClick={nuovo}><Icon name="plus" size={18} /> Nuovo prodotto</button>
        <p className="ng-stato-foglio">
          <Icon name="refresh-cw" size={15} />
          <span>Prezzi dal foglio: {ultimoSync?.quando ? `aggiornati il ${quando(ultimoSync.quando)}` : "mai aggiornati da qui"}.</span>
          <button type="button" className="ng-link" onClick={vaiFoglio}>Vai al foglio</button>
        </p>
      </div>
      <Filtri filtri={filtri} tutti={tutti} reparti={reparti} />
      {detto && <p className="ng-detto" role="status"><Icon name="check-circle-2" size={18} /> <span>{detto}</span></p>}

      {!tutti ? <p className="ng-vuoto">Carico i prodotti…</p> : prodotti.length === 0 ? (
        <div className="ng-vuoto">
          <p>{tutti.length === 0 ? "Nel catalogo non c'è ancora nessun prodotto." : "Nessun prodotto trovato."}</p>
          {filtrato && <button type="button" className="adm-btn ghost" onClick={azzera}><Icon name="x" size={16} /> Togli ricerca e filtri</button>}
        </div>
      ) : (
        <ul className="ng-righe">
          {prodotti.map((p) => {
            const pr = prezzoInElenco(p.id, righe);
            const off = segnoOfferta(p);
            const on = aperto === p.id;
            return (
              <li key={p.id}>
                <button type="button" className={`ng-riga ${on ? "on" : ""}`} onClick={() => apri(p.id)} aria-current={on ? "true" : undefined}>
                  <img src={p.immagine || PLACEHOLDER_IMG} alt="" loading="lazy" />
                  <span className="ng-riga-chi">
                    <b>{p.nome}</b>
                    <span>{p.codice}{p.marchio && p.marchio.toUpperCase() !== "L2F" ? ` · ${p.marchio}` : ""} · {doveSiVede(p)}</span>
                    {(!p.fonte_listino || off || ingrandito(p)) && (
                      <span className="ng-segni">
                        {!p.fonte_listino && <i className="ng-segno">inserito a mano</i>}
                        {ingrandito(p) && <i className="ng-segno oro">in vetrina</i>}
                        {off && <i className={`ng-segno ${off.tono}`}>{off.testo}</i>}
                      </span>
                    )}
                  </span>
                  <span className="ng-riga-prezzo">
                    <b>{pr.prezzo == null ? "—" : `${pr.da ? "da " : ""}${formatEuro(pr.prezzo)}`}</b>
                    <span>{pr.formati ? `${pr.formati} formati` : pr.prezzo == null ? "senza prezzo" : "prezzo base"}</span>
                  </span>
                  <span className="ng-riga-freccia" aria-hidden="true"><Icon name="chevron-right" size={18} /></span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {tutti && (
        <p className="ng-piede">
          <span>{prodotti.length === tutti.length ? `${tutti.length} prodotti` : `${prodotti.length} di ${tutti.length} prodotti`}</span>
          {largo && <button type="button" className="ng-link" onClick={vaiTabella}><Icon name="table" size={16} /> Tutti i prezzi in tabella</button>}
        </p>
      )}
    </div>
  );
}
