/* I collegamenti nelle email (conferma, password nuova) tornano solo alla home: è l'unico indirizzo
   che il servizio di accesso accetta. Chi si è registrato dalla pagina dei rappresentanti va
   rimandato là, con il suo collegamento ancora buono. */
export const PAGINA = "rappresentanti.html";
export const RICORDA = "cra-pagina-rappresentanti";   // ha chiesto da lì una password nuova

export function leggi(hash) {
  const q = new URLSearchParams(String(hash ?? "").replace(/^#\/?/, ""));
  const gettone = q.get("access_token");
  let origine = null;
  try { origine = JSON.parse(atob(gettone.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).user_metadata?.origine ?? null; } catch { /* niente gettone */ }
  return { tipo: gettone ? q.get("type") : null, origine, errore: q.get("error_code") || q.get("error") };
}

/* Letto subito: chi gestisce l'accesso ripulisce l'indirizzo un attimo dopo. */
export const LINK = leggi(typeof window === "undefined" ? "" : window.location.hash);

/** Dalla home alla pagina dei rappresentanti, se il collegamento è di uno di loro. Dice se sta andando via. */
export function inoltra() {
  if (!LINK.tipo) return false;
  let chiesta = false;
  try { chiesta = LINK.tipo === "recovery" && Date.now() - Number(localStorage.getItem(RICORDA) || 0) < 3_600_000 * 24; } catch { /* memoria spenta */ }
  if (LINK.origine !== "andamento" && !chiesta) return false;
  window.location.replace(PAGINA + window.location.hash);
  return true;
}
