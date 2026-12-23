import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { correggiCliente } from "./api.js";
import { ZONE, cambiati, citta } from "./conti.js";
import { Detto } from "./Detto.jsx";

const { useState } = React;

const RECAPITI = [
  ["telefono", "Telefono", "tel"], ["email", "Email", "email"], ["indirizzo", "Indirizzo", "text"],
  ["cap", "CAP", "text"], ["citta", "Località", "text"], ["provincia", "Provincia", "text"],
];
const CAMPI = ["ragione_sociale", "codice_cliente", "piva", ...RECAPITI.map(([k]) => k), "zona", "categoria_cliente", "documento_predefinito",
  "stato", "cra_abilitata", "l2f_abilitata", "is_admin"];
const ORIGINE = { cra: "registrato sul CRA Store", l2f: "registrato su L2F", gestionale: "dal gestionale", manuale: "aggiunto a mano" };
const STATI = [["in_attesa", "In attesa"], ["attiva", "Attivo"], ["sospesa", "Sospeso"]];

/* I dati del cliente: si leggono, e con «Modifica» si correggono. Chi lo segue
   corregge i recapiti; chi gestisce anche il resto. Si scrivono solo i campi
   toccati: due persone che correggono cose diverse non si cancellano a vicenda. */
export function Dati({ cliente, puo, isAdmin, categorie, tipiDoc, mioId, onSalvato }) {
  const [bozza, setBozza] = useState(null);
  const [prima, setPrima] = useState(null);   // com'era quando si è aperto il modulo
  const [busy, setBusy] = useState(false);
  const [detto, setDetto] = useState(null);

  const metti = (k) => (e) => setBozza((b) => ({ ...b, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const chiudi = () => setBozza(null);

  const salva = async (e) => {
    e.preventDefault();
    const campi = cambiati(prima, bozza);
    if (campi.ragione_sociale === null) { setDetto({ testo: "Il nome del cliente non può restare vuoto.", tono: "male" }); return; }
    if (campi.is_admin && !window.confirm(`Rendere «${cliente.ragione_sociale}» amministratore?\n\nAvrà accesso completo ai back-office di CRA e L2F: clienti, ordini, prodotti e corsi.`)) return;
    setBusy(true); setDetto(null);
    try {
      await correggiCliente(cliente.id, campi);
      await onSalvato?.();
      chiudi();
      setDetto({ testo: "Dati salvati." });
    } catch (err) {
      const m = String(err?.message || "");
      setDetto({ testo: m.includes("codice_cliente") ? "Esiste già un cliente con questo codice." : m.startsWith("Non puoi") ? m : "Salvataggio non riuscito. Riprova.", tono: "male" });
    } finally { setBusy(false); }
  };

  const cat = categorie.find((c) => c.id === cliente.categoria_cliente);
  const doc = tipiDoc.find((t) => t.codice === cliente.documento_predefinito);
  const righe = [
    ["Ragione sociale", cliente.ragione_sociale], ["Codice cliente", cliente.codice_cliente], ["Partita IVA", cliente.piva],
    ["Telefono", cliente.telefono], ["Email", cliente.email],
    ["Indirizzo", [cliente.indirizzo, [cliente.cap, citta(cliente)].filter(Boolean).join(" ")].filter(Boolean).join(", ")],
    ...(puo.gestisce ? [["Zona", cliente.zona ?? "Non categorizzato"], ["Categoria prezzi", cat?.nome ?? "prezzo base"]] : []),
    ["Documento abituale", doc?.nome ?? cliente.documento_predefinito],
    ...(puo.gestisce ? [["Può entrare in", [cliente.cra_abilitata && "CRA Store", cliente.l2f_abilitata && "L2F"].filter(Boolean).join(" e ") || "nessun negozio"],
      ["Da dove arriva", ORIGINE[cliente.origine] ?? cliente.origine]] : []),
  ];

  return (
    <section className="cl-blocco" id="cl-dati">
      <h3 className="cl-blocco-titolo"><Icon name="building-2" size={18} /> Dati del cliente</h3>
      <Detto {...detto} />
      {!bozza ? (
        <React.Fragment>
          <dl className="cl-dati">
            {righe.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || <span className="cl-manca">non inserito</span>}</dd></div>)}
          </dl>
          {puo.correggeRecapiti && (
            <button type="button" className="adm-btn ghost" onClick={() => { setDetto(null); setPrima(cliente); setBozza(pronta(cliente)); }}>
              <Icon name="pencil" size={16} /> {puo.gestisce ? "Modifica i dati" : "Correggi i recapiti"}
            </button>
          )}
        </React.Fragment>
      ) : (
        <form className="cl-form" onSubmit={salva}>
          {puo.gestisce && (
            <React.Fragment>
              <label className="adm-fld largo"><span>Ragione sociale *</span><input type="text" value={bozza.ragione_sociale} onChange={metti("ragione_sociale")} required /></label>
              <label className="adm-fld"><span>Codice cliente (AS/400)</span><input type="text" value={bozza.codice_cliente} onChange={metti("codice_cliente")} placeholder="es. 003912" /></label>
              <label className="adm-fld"><span>Partita IVA</span><input type="text" inputMode="numeric" value={bozza.piva} onChange={metti("piva")} placeholder="11 cifre" /></label>
            </React.Fragment>
          )}
          {RECAPITI.map(([k, nome, tipo]) => (
            <label key={k} className={`adm-fld ${k === "indirizzo" ? "largo" : ""}`}>
              <span>{nome}</span>
              <input type={tipo === "email" ? "text" : tipo} inputMode={tipo === "email" ? "email" : k === "cap" ? "numeric" : undefined} value={bozza[k]}
                disabled={k === "email" && !!cliente.user_id} onChange={metti(k)} />
              {k === "email" && !!cliente.user_id && <span className="cl-aiuto">È l'email con cui entra nel negozio: da qui non si cambia.</span>}
            </label>
          ))}
          {puo.gestisce && (
            <React.Fragment>
              <label className="adm-fld">
                <span>Zona</span>
                <select value={bozza.zona} onChange={metti("zona")}>
                  <option value="">Non categorizzato</option>
                  {ZONE.map((z) => <option key={z} value={z}>{z}</option>)}
                </select>
              </label>
              <label className="adm-fld">
                <span>Categoria prezzi</span>
                <select value={bozza.categoria_cliente} onChange={metti("categoria_cliente")}>
                  <option value="">Nessuna (prezzo base)</option>
                  {categorie.filter((c) => c.attiva !== false).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </label>
              <label className="adm-fld">
                <span>Documento abituale</span>
                <select value={bozza.documento_predefinito} onChange={metti("documento_predefinito")}>
                  <option value="">Nessuno: si sceglie ogni volta</option>
                  {tipiDoc.map((t) => <option key={t.codice} value={t.codice}>{t.nome}</option>)}
                </select>
              </label>
              <label className="adm-fld">
                <span>Accesso ai negozi</span>
                <select value={bozza.stato} onChange={metti("stato")}>
                  <option value="anagrafica" disabled={!!cliente.user_id}>Senza accesso</option>
                  {STATI.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
                {!cliente.user_id && <span className="cl-aiuto">Non ha ancora un account: per farlo entrare mandagli un invito.</span>}
                {cliente.stato === "in_attesa" && <span className="cl-aiuto">Attivandolo si apre da solo il sito da cui si è registrato ({cliente.origine === "cra" ? "CRA Store" : "L2F"}).</span>}
              </label>
              <div className="adm-fld">
                <span>Dove può entrare</span>
                <span className="cl-spunte">
                  <label className="adm-check"><input type="checkbox" checked={bozza.cra_abilitata} onChange={metti("cra_abilitata")} /> CRA Store</label>
                  <label className="adm-check"><input type="checkbox" checked={bozza.l2f_abilitata} onChange={metti("l2f_abilitata")} /> L2F</label>
                  {isAdmin && (
                    <label className="adm-check">
                      <input type="checkbox" checked={bozza.is_admin} disabled={cliente.id === mioId} onChange={metti("is_admin")} /> Amministratore
                    </label>
                  )}
                </span>
              </div>
            </React.Fragment>
          )}
          <span className="cl-tasti largo">
            <button type="submit" className="adm-btn" disabled={busy}><Icon name="save" size={16} /> {busy ? "Salvo…" : "Salva"}</button>
            <button type="button" className="adm-btn ghost" onClick={chiudi}>Annulla</button>
          </span>
        </form>
      )}
    </section>
  );
}

/** I campi da modificare, pronti per le caselle: niente null. */
function pronta(c) {
  return Object.fromEntries(CAMPI.map((k) => [k, typeof c[k] === "boolean" ? c[k] : ["cra_abilitata", "l2f_abilitata", "is_admin"].includes(k) ? !!c[k] : c[k] ?? ""]));
}
