import { supabase } from "./supabase.js";

/** Chiama una funzione del server e, se va male, dice il perché in italiano.
 *  Il messaggio che arriva dalla libreria è sempre lo stesso, in inglese; la
 *  frase utile («non segui questo cliente») sta nel corpo della risposta. */
export async function chiama(nome, body, inCasoDiGuasto = "Non è andata a buon fine. Controlla la connessione e riprova.") {
  const { data, error } = await supabase.functions.invoke(nome, { body });
  if (error) {
    const detto = await error.context?.json?.().catch(() => null);
    throw new Error(detto?.error || inCasoDiGuasto);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}
