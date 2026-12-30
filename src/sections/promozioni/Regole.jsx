import React from "react";
import * as api from "./api.js";

const { useEffect, useState } = React;

/* Per l'amministratore: la chiave risponde? quanto si è speso? quante al mese? */
export function Regole({ setErr }) {
  const [aperte, setAperte] = useState(false), [r, setR] = useState(null), [chiave, setChiave] = useState(null), [tetto, setTetto] = useState("");
  useEffect(() => {
    if (!aperte || r) return;
    api.leggiRegole().then((x) => { setR(x); setTetto(String(x.limite_mese)); }).catch(() => setErr("Non riesco a leggere le regole: riprova."));
    api.statoChiave().then(setChiave).catch((e) => setChiave({ pronto: false, motivo: e.message }));
  }, [aperte, r, setErr]);
  const salva = async (campi) => { try { const n = await api.salvaRegole(campi); setR((x) => ({ ...x, ...n })); setTetto(String(n.limite_mese)); } catch { setErr("Non riesco a salvare: riprova."); } };
  const numero = Number(tetto), buono = Number.isInteger(numero) && numero >= 0 && numero <= 2000;
  return (
    <details className="pi-apri pi-regole" onToggle={(e) => setAperte(e.currentTarget.open)}><summary>Spesa e chiave OpenAI</summary>
      {!r ? <p className="pi-nota">Leggo…</p> : (
        <React.Fragment>
          <p className={`pi-chiave ${chiave ? (chiave.pronto ? "si" : "no") : ""}`} role="status">{!chiave ? "Controllo la chiave…" : chiave.pronto ? <>La chiave funziona. Modello: <b>{chiave.modello}</b></> : chiave.motivo}</p>
          <p className="pi-nota">Questo mese: <b>{r.fatte === 1 ? "1 disegno" : `${r.fatte} disegni`}</b>, circa <b>{r.spesa.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $</b>.</p>
          <label className="pi-spunta"><input type="checkbox" checked={r.acceso} onChange={(e) => salva({ acceso: e.target.checked })} /> Si possono creare immagini nuove</label>
          <div className="pi-riga"><label className="pi-campo"><span>Quanti disegni al mese, al massimo</span><input type="text" inputMode="numeric" value={tetto} onChange={(e) => setTetto(e.target.value.replace(/\D/g, ""))} /></label>
            <button type="button" className="adm-btn ghost" disabled={!buono || numero === r.limite_mese} onClick={() => salva({ limite_mese: numero })}>Salva</button></div>
        </React.Fragment>
      )}
    </details>
  );
}
