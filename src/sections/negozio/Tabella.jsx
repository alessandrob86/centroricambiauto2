import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { formatEuro } from "../../lib/craCatalog.js";
import { righeDelProdotto, valoreDi } from "./conti.js";
import { Filtri } from "./Elenco.jsx";

/* Tutti i prezzi in una tabella, come nel foglio: una riga per prodotto e
   formato, una colonna per categoria. Si legge e basta: per cambiare un
   prezzo si apre la scheda del prodotto, toccandone il nome. Solo sul
   computer: sul telefono una tabella così non si legge. */
export function Tabella({ prodotti, tutti, righe, colonne, matrice, filtri, reparti, apri, elenco }) {
  return (
    <div className="ng-tabella">
      <div className="ng-tabella-cima">
        <button type="button" className="adm-btn ghost" onClick={elenco}><Icon name="chevron-left" size={16} /> Torna all'elenco</button>
        <p>Qui puoi solo consultare i prezzi (IVA esclusa). Per modificarne uno, clicca sul nome del prodotto: si apre la sua scheda.</p>
      </div>
      <div className="ng-tabella-filtri"><Filtri filtri={filtri} tutti={tutti} reparti={reparti} /></div>
      {!tutti ? <p className="ng-vuoto">Carico i prezzi…</p> : prodotti.length === 0 ? <p className="ng-vuoto">Nessun prodotto con questa ricerca.</p> : (
        <div className="ng-tabella-scorri">
          <table>
            <caption className="ng-nascosto">Prezzi di {prodotti.length} prodotti per categoria di clienti</caption>
            <thead>
              <tr>
                <th scope="col">Prodotto</th>
                {colonne.map((c) => (
                  <th key={c.id} scope="col">
                    <span className="ng-col">{c.colore && <i style={{ background: c.colore }} aria-hidden="true" />}{c.nome}</span>
                    <small>{c.sotto}{c.id !== "base" && !c.dalFoglio ? " · a mano" : ""}</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {prodotti.flatMap((p) => {
                const sue = righeDelProdotto(p.id, righe);
                const tutte = sue.length ? sue : [{ quale: "prod", id: p.id, base: null }];
                return tutte.map((r, i) => (
                  <tr key={`${r.quale}|${r.id}`} className={i === 0 ? "primo" : "formato"}>
                    <th scope="row">
                      {i === 0 ? (
                        <button type="button" className="ng-tabella-nome" onClick={() => apri(p.id)}>
                          <b>{p.nome}</b>
                          <span>{p.codice}{!p.fonte_listino ? " · inserito a mano" : ""}{!p.attivo ? " · nascosto" : ""}</span>
                        </button>
                      ) : null}
                      {r.quale === "var" && <span className="ng-tabella-formato">{r.imballo} <small>{r.codice}</small></span>}
                    </th>
                    {colonne.map((c) => {
                      const v = valoreDi(r, c, matrice);
                      return <td key={c.id}>{v != null ? formatEuro(v) : <span className="ng-uguale">{c.id === "base" ? "—" : "come prezzo base"}</span>}</td>;
                    })}
                  </tr>
                ));
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
