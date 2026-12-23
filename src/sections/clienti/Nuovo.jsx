import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { createOfficina } from "../../lib/adminApi.js";
import { ZONE } from "./conti.js";
import { Detto } from "./Detto.jsx";

const { useState } = React;

const CAMPI = [
  ["ragione_sociale", "Ragione sociale *", "Officina Rossi Snc", true], ["codice_cliente", "Codice cliente (AS/400)", "es. 003912"],
  ["piva", "Partita IVA", "11 cifre"], ["telefono", "Telefono", ""], ["email", "Email", "info@officina.it"],
  ["indirizzo", "Indirizzo", "Via Roma 1", true], ["cap", "CAP", "43100"], ["citta", "Località", "Parma"], ["provincia", "Provincia", "PR"],
];

/* Un cliente nuovo. Nasce senza accesso ai negozi: se un domani il titolare
   si registra col codice d'invito, si collega a questa scheda. */
export function Nuovo({ categorie, indietro, creato }) {
  const [f, setF] = useState(() => Object.fromEntries([...CAMPI.map(([k]) => [k, ""]), ["zona", ""], ["categoria_cliente", ""]]));
  const [busy, setBusy] = useState(false);
  const [detto, setDetto] = useState(null);
  const metti = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const salva = async (e) => {
    e.preventDefault();
    if (!f.ragione_sociale.trim()) { setDetto({ testo: "Scrivi almeno la ragione sociale.", tono: "male" }); return; }
    setBusy(true); setDetto(null);
    try { creato(await createOfficina(f)); }
    catch (err) {
      setDetto({ testo: String(err?.message || "").includes("codice_cliente") ? "Esiste già un cliente con questo codice." : "Non riesco a crearlo. Riprova.", tono: "male" });
      setBusy(false);
    }
  };

  return (
    <div className="cl-scheda">
      <button type="button" className="cl-indietro" onClick={indietro}><Icon name="chevron-left" size={20} /> Torna all'elenco</button>
      <section className="cl-blocco">
        <h2 className="cl-nome">Nuovo cliente</h2>
        <p className="cl-nota">Basta la ragione sociale: il resto puoi aggiungerlo dopo. Verrà creato senza accesso al negozio online.</p>
        <Detto {...detto} />
        <form className="cl-form" onSubmit={salva}>
          {CAMPI.map(([k, nome, es, largo]) => (
            <label key={k} className={`adm-fld ${largo ? "largo" : ""}`}><span>{nome}</span><input type="text" value={f[k]} placeholder={es} onChange={metti(k)} /></label>
          ))}
          <label className="adm-fld">
            <span>Zona</span>
            <select value={f.zona} onChange={metti("zona")}>
              <option value="">Non categorizzato</option>
              {ZONE.map((z) => <option key={z} value={z}>{z}</option>)}
            </select>
          </label>
          <label className="adm-fld">
            <span>Categoria prezzi</span>
            <select value={f.categoria_cliente} onChange={metti("categoria_cliente")}>
              <option value="">Nessuna (prezzo base)</option>
              {categorie.filter((c) => c.attiva !== false).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </label>
          <span className="cl-tasti largo">
            <button type="submit" className="adm-btn" disabled={busy || !f.ragione_sociale.trim()}><Icon name="save" size={16} /> {busy ? "Creo…" : "Crea il cliente"}</button>
            <button type="button" className="adm-btn ghost" onClick={indietro}>Annulla</button>
          </span>
        </form>
      </section>
    </div>
  );
}
