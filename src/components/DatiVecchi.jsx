import React from "react";
import { Icon } from "./Icon.jsx";

/** Si vede solo quando l'aggiornamento non è riuscito e la pagina mostra quello
 *  che c'era già: dice di quando sono i dati. `voce` è ciò che torna useDispensa. */
export function DatiVecchi({ voce, riprova }) {
  if (!voce.errore || voce.dati === undefined) return null;
  const quando = new Date(voce.quando).toLocaleString("it-IT", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  return (
    <p role="status" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 12px", margin: "0 0 12px", padding: "8px 12px", border: "1px solid var(--border-strong)", borderRadius: 6, background: "var(--surface-card)", fontSize: 14, color: "var(--text-body, var(--text-strong))" }}>
      <Icon name="alert-circle" size={16} /> Non riesco ad aggiornare: vedi i dati del {quando}.
      <button type="button" className="adm-btn ghost mini" onClick={riprova} disabled={voce.aggiorno}><Icon name="refresh-cw" size={13} /> Riprova</button>
    </p>
  );
}
