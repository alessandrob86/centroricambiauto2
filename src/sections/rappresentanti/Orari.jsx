import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { Finestra } from "../andamento/comuni.jsx";
import * as strada from "./strada.js";
import { partenze, FILIALI, bello } from "./zone.js";

const { useState } = React;

/* Come lavora questa persona: da dove parte, a che ora, quanto si ferma. Vale anche per le settimane dopo. */
export default function Orari({ g, onChiudi }) {
  const [o, setO] = useState({ ...g.opzioni }), filiali = partenze().filter((p) => FILIALI[p.nome].zona === g.zona);
  const mia = g.partenza, altra = !filiali.some((p) => p.nome === mia.nome);
  const [da, setDa] = useState(altra ? "altro" : mia.nome), [via, setVia] = useState(altra ? mia.via ?? "" : ""), [citta, setCitta] = useState(altra ? mia.citta ?? "" : "");
  const [detto, setDetto] = useState(null), [occupato, setOccupato] = useState(false);
  const cambia = (k, f = (x) => x) => (e) => setO({ ...o, [k]: f(e.target.value) });
  const salva = async (e) => {
    e.preventDefault(); setDetto(null);
    let partenza = filiali.find((p) => p.nome === da);
    if (!partenza) {
      if (!via.trim() || !citta.trim()) { setDetto("Scrivi via e comune da cui parti."); return; }
      if (altra && via === mia.via && citta === mia.citta) partenza = mia;
      else {
        setOccupato(true);
        try {
          await strada.serveIndirizzi(g.zona); const [r] = await strada.trova([{ id: "p", via, citta }]);
          if (r.lat == null || r.preciso === "paese") { setDetto("Non trovo questa via. Controlla come è scritta."); return; }
          partenza = { nome: bello(citta), via: via.trim(), citta: bello(citta), lat: r.lat, lon: r.lon };
        } catch (x) { setDetto(x.message); return; } finally { setOccupato(false); }
      }
    }
    onChiudi(); g.cambiaOpzioni({ ...o, partenza });
  };
  return (
    <Finestra titolo="Orari e partenza" onChiudi={onChiudi}>
      <form className="rv-modulo" onSubmit={salva}>
        <label>Parti da<select className="rv-campo" value={da} onChange={(e) => setDa(e.target.value)}>{filiali.map((p) => <option key={p.nome} value={p.nome}>{p.nome}</option>)}<option value="altro">Un altro posto</option></select></label>
        {da === "altro" && <div className="due"><label>Via e numero<input className="rv-campo" value={via} onChange={(e) => setVia(e.target.value)} autoComplete="off" /></label><label>Comune<input className="rv-campo" value={citta} onChange={(e) => setCitta(e.target.value)} autoComplete="off" /></label></div>}
        <div className="due">
          <label>Parti alle<input className="rv-campo" type="time" value={o.parti} required onChange={cambia("parti")} /></label>
          <label>Rientri entro le<input className="rv-campo" type="time" value={o.rientro} required onChange={cambia("rientro")} /></label>
          <label>Ti fermi da ogni cliente<select className="rv-campo" value={o.visita} onChange={cambia("visita", Number)}>{[15, 20, 30, 40, 50, 60, 90].map((m) => <option key={m} value={m}>{m} minuti</option>)}</select></label>
          <label>Visite al giorno<select className="rv-campo" value={o.quante} onChange={cambia("quante", Number)}>{Array.from({ length: 15 }, (_, i) => i + 1).map((m) => <option key={m} value={m}>{m}</option>)}</select></label>
          <label>Pausa pranzo<select className="rv-campo" value={o.pausa} onChange={cambia("pausa", Number)}><option value={0}>Nessuna</option>{[30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} minuti</option>)}</select></label>
          {o.pausa > 0 && <label>Dalle<input className="rv-campo" type="time" value={o.pranzo} required onChange={cambia("pranzo")} /></label>}
        </div>
        {detto && <p className="rv-errore" role="alert"><Icon name="alert-circle" size={16} /> <span>{detto}</span></p>}
        <button type="submit" className="rv-btn oro grande" disabled={occupato}>{occupato ? "Cerco la via…" : "Va bene così"}</button>
      </form>
    </Finestra>
  );
}
