import React from "react";
import { Icon } from "../../components/Icon.jsx";
import * as api from "./api.js";
import { normAttacco } from "./lampade.js";

const { useState, useMemo } = React;

/* La scheda di una lampada, per i manager: nuova o da correggere.
   Pochi campi obbligatori (marca, nome, attacco): il resto si riempie con
   quello che dice la scheda del produttore. I numeri si scrivono come
   vengono, «1.550» o «1550», «0,8» o «0.8». */

const numero = (v) => {
  if (v == null || String(v).trim() === "") return null;
  const s = String(v).trim().replace(/\s/g, "");
  const n = Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/\.(?=\d{3}$)/, ""));
  return Number.isFinite(n) ? n : NaN;
};
const testo = (v) => (v == null || String(v).trim() === "" ? null : String(v).trim());

const NUMERI = [
  ["lumen", "Luce (lumen)", "1550"], ["lumen_2", "Seconda luce (lumen)", "1000"],
  ["kelvin", "Colore (Kelvin)", "6000"], ["watt", "Consumo (W)", "16"], ["watt_2", "Secondo consumo (W)", ""],
  ["durata_ore", "Durata (ore)", "3000"], ["lunghezza_mm", "Lunghezza (mm)", "71"], ["diametro_mm", "Diametro (mm)", ""],
  ["pezzi", "Pezzi per confezione", "2"], ["prezzo_vendita", "Prezzo di vendita (€ a confezione, IVA esclusa)", ""],
  ["ordine", "Posizione nell'elenco", "0"],
];

export default function FormLampada({ riga, l2f, onAnnulla, onSalvata }) {
  const [f, setF] = useState(() => ({
    ...riga,
    attacchiTesto: (riga.attacchi ?? []).join(", "),
    ...Object.fromEntries(NUMERI.map(([c]) => [c, riga[c] ?? ""])),
    l2f_equivalenti: riga.l2f_equivalenti ?? [],
  }));
  const [errore, setErrore] = useState(null);
  const [salvo, setSalvo] = useState(false);
  const metti = (campo) => (e) => setF((x) => ({ ...x, [campo]: e.target.value }));

  const attacchi = useMemo(
    () => [...new Set(String(f.attacchiTesto ?? "").split(/[,;/\s]+/).map(normAttacco).filter(Boolean))],
    [f.attacchiTesto]);
  const l2fStessoAttacco = useMemo(
    () => l2f.filter((x) => x.attacchi.some((a) => attacchi.includes(a))),
    [l2f, attacchi]);

  const salva = async () => {
    setErrore(null);
    if (!testo(f.marca) || !testo(f.nome)) { setErrore("Scrivi almeno marca e nome."); return; }
    if (attacchi.length === 0) { setErrore("Scrivi almeno un attacco, per esempio H7."); return; }
    const numeri = {};
    for (const [c, etichetta] of NUMERI) {
      const n = numero(f[c]);
      if (Number.isNaN(n)) { setErrore(`Scrivi un numero in «${etichetta}».`); return; }
      numeri[c] = n;
    }
    setSalvo(true);
    try {
      const salvata = await api.salvaLampada({
        id: riga.id,
        marca: testo(f.marca), linea: testo(f.linea), nome: testo(f.nome), codice: testo(f.codice), ean: testo(f.ean),
        attacchi, base: testo(f.base), tecnologia: f.tecnologia || "led",
        strada: f.strada || "verificare", link_lista: testo(f.link_lista),
        raffreddamento: f.raffreddamento || null, garanzia: testo(f.garanzia), uso: testo(f.uso), nota: testo(f.nota),
        link_scheda: testo(f.link_scheda), foto: testo(f.foto),
        l2f_equivalenti: f.l2f_equivalenti, stato: f.stato || "in_vendita",
        ...numeri,
      });
      onSalvata(salvata.nome);
    } catch (e) { setErrore(e.message); }
    finally { setSalvo(false); }
  };

  const equivale = (codice) => setF((x) => ({
    ...x,
    l2f_equivalenti: x.l2f_equivalenti.includes(codice)
      ? x.l2f_equivalenti.filter((c) => c !== codice)
      : [...x.l2f_equivalenti, codice],
  }));

  return (
    <div className="ric-form">
      <div className="ric-form-testa">
        <h2>{riga.id ? `Modifica: ${riga.nome}` : "Nuova lampada"}</h2>
        <button type="button" className="adm-btn ghost mini" onClick={onAnnulla}><Icon name="x" size={13} /> Annulla</button>
      </div>

      <fieldset>
        <legend>Che lampada è</legend>
        <div className="adm-form-grid">
          <label className="adm-fld"><span>Marca *</span><input value={f.marca ?? ""} onChange={metti("marca")} placeholder="OSRAM" /></label>
          <label className="adm-fld"><span>Linea</span><input value={f.linea ?? ""} onChange={metti("linea")} placeholder="NIGHT BREAKER LED SMART" /></label>
          <label className="adm-fld wide"><span>Nome *</span><input value={f.nome ?? ""} onChange={metti("nome")} placeholder="NIGHT BREAKER LED SMART H7" /></label>
          <label className="adm-fld"><span>Attacchi * (separati da virgola)</span><input value={f.attacchiTesto} onChange={metti("attacchiTesto")} placeholder="H7, H18" /></label>
          <label className="adm-fld"><span>Codice del produttore</span><input value={f.codice ?? ""} onChange={metti("codice")} /></label>
          <label className="adm-fld"><span>EAN</span><input value={f.ean ?? ""} onChange={metti("ean")} inputMode="numeric" /></label>
          <label className="adm-fld"><span>Tecnologia</span>
            <select value={f.tecnologia ?? "led"} onChange={metti("tecnologia")}>
              <option value="led">LED</option><option value="alogena">Alogena</option>
              <option value="xeno">Xeno</option><option value="incandescenza">Incandescenza</option>
            </select></label>
          <label className="adm-fld"><span>Raffreddamento</span>
            <select value={f.raffreddamento ?? ""} onChange={metti("raffreddamento")}>
              <option value="">Non indicato</option><option value="ventola">Ventola</option>
              <option value="dissipatore">Dissipatore, senza ventola</option><option value="nessuno">Nessuno</option>
            </select></label>
        </div>
      </fieldset>

      <fieldset>
        <legend>Su strada</legend>
        <div className="adm-form-grid">
          <label className="adm-fld"><span>Si può usare su strada?</span>
            <select value={f.strada ?? "verificare"} onChange={metti("strada")}>
              <option value="si">Sì, su tutte le auto</option>
              <option value="lista">Sì, ma solo sulle auto in lista</option>
              <option value="no">No, solo fuori strada</option>
              <option value="verificare">Da verificare</option>
            </select></label>
          {f.strada === "lista" && (
            <label className="adm-fld wide"><span>Link alla lista delle auto</span><input value={f.link_lista ?? ""} onChange={metti("link_lista")} placeholder="https://www.osram.it/nb-led" /></label>
          )}
        </div>
      </fieldset>

      <fieldset>
        <legend>Dati (dalla scheda del produttore)</legend>
        <div className="adm-form-grid">
          {NUMERI.map(([c, etichetta, esempio]) => (
            <label key={c} className="adm-fld"><span>{etichetta}</span>
              <input value={f[c]} onChange={metti(c)} inputMode="decimal" placeholder={esempio} /></label>
          ))}
          <label className="adm-fld"><span>Garanzia</span><input value={f.garanzia ?? ""} onChange={metti("garanzia")} placeholder="5 anni" /></label>
          <label className="adm-fld"><span>Base</span><input value={f.base ?? ""} onChange={metti("base")} placeholder="PX26d" /></label>
        </div>
      </fieldset>

      <fieldset>
        <legend>Al banco</legend>
        <div className="adm-form-grid">
          <label className="adm-fld wide"><span>Dove si monta</span><input value={f.uso ?? ""} onChange={metti("uso")} placeholder="Anabbagliante e abbagliante" /></label>
          <label className="adm-fld wide"><span>Da dire al cliente</span>
            <textarea rows={3} value={f.nota ?? ""} onChange={metti("nota")} placeholder="Omologata solo sulle auto della lista: controlla prima l'auto del cliente." /></label>
          <label className="adm-fld wide"><span>Link alla scheda del produttore</span><input value={f.link_scheda ?? ""} onChange={metti("link_scheda")} /></label>
          <label className="adm-fld wide"><span>Link alla foto</span><input value={f.foto ?? ""} onChange={metti("foto")} /></label>
          <label className="adm-fld"><span>Stato</span>
            <select value={f.stato ?? "in_vendita"} onChange={metti("stato")}>
              <option value="in_vendita">In vendita</option>
              <option value="esaurimento">Fino a esaurimento</option>
              <option value="tolta">Tolta dal catalogo</option>
            </select></label>
        </div>
      </fieldset>

      <fieldset>
        <legend>Uguale a una L2F?</legend>
        {l2fStessoAttacco.length === 0 ? (
          <p className="ric-sotto">Nessuna L2F con {attacchi.length ? `l'attacco ${attacchi.join(", ")}` : "questo attacco"}.</p>
        ) : (
          <div className="ric-scelte">
            {l2fStessoAttacco.map((x) => (
              <label key={x.codice} className="adm-check">
                <input type="checkbox" checked={f.l2f_equivalenti.includes(x.codice)} onChange={() => equivale(x.codice)} />
                {x.nome} <span className="ric-sotto">{x.codice}</span>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      {errore && <div className="adm-err"><Icon name="alert-circle" size={15} /> {errore}</div>}
      <div className="ric-form-piede">
        <button type="button" className="adm-btn" onClick={salva} disabled={salvo}><Icon name="save" size={14} /> {salvo ? "Salvataggio…" : "Salva la lampada"}</button>
        <button type="button" className="adm-btn ghost" onClick={onAnnulla}>Annulla</button>
      </div>
    </div>
  );
}
