/* Il programma che parla col database pesa più di tutta la home, e a chi guarda la vetrina non serve.
   Le pagine di lavoro prendono `supabase` da supabase.js come sempre; quello che si carica subito passa da qui. */
let arrivo = null;
export const database = () => (arrivo ??= import("./supabase.js").then((m) => m.supabase, (e) => { arrivo = null; throw e; }));

/** Dove il browser tiene l'accesso. È il nome che Supabase sceglie da sé: scritto qui, lo leggono tutti e due. */
export const CHIAVE_ACCESSO = `sb-${new URL(import.meta.env.VITE_SUPABASE_URL ?? "https://manca.invalid").hostname.split(".")[0]}-auth-token`;

/** Può esserci qualcuno dentro? Sì, se il browser ricorda un accesso o si arriva dal collegamento di un'email.
 *  Nel dubbio dice sì: a decidere davvero è poi il database. */
export function forseDentro() {
  try {
    if (/access_token=|refresh_token=|error=|error_code=|[?&]code=|token_hash=/.test(window.location.hash + window.location.search)) return true;
    return window.localStorage.getItem(CHIAVE_ACCESSO) !== null;
  } catch { return true; }
}
