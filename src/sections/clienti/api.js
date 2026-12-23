import { avvisaCondiviso } from "../../lib/adminApi.js";
import { supabase } from "../../lib/supabase.js";
import { aperte, stessi } from "./conti.js";

/* Le letture della scheda cliente. Ognuna torna quello che la persona ha il
   diritto di vedere: lo decidono le regole del database, riga per riga. Chi
   non ha il diritto trova vuoto, non un errore. */

const CAMPI = "id, user_id, ragione_sociale, codice_cliente, piva, email, telefono, indirizzo, cap, citta, provincia, "
  + "stato, origine, zona, categoria_cliente, documento_predefinito, cra_abilitata, l2f_abilitata, is_admin, created_at";

/* I clienti si chiedono a blocchi: un elenco lungo non sta in un indirizzo. */
const BLOCCO = 80;

/** Il cliente, o null se non c'è o questa persona non lo può vedere. */
export async function leggiCliente(id) {
  const { data, error } = await supabase.from("officine").select(CAMPI).eq("id", id).maybeSingle();
  if (error?.code === "22P02") return null;          // nell'indirizzo c'era altro, non un cliente
  if (error) throw error;
  return data;
}

/** Chi segue questi clienti: { officinaId: [persona] }. */
export async function chiLiSegue(ids) {
  const out = {};
  for (let i = 0; i < ids.length; i += BLOCCO) {
    const { data, error } = await supabase.from("officina_agenti")
      .select("officina_id, dipendente_id, dipendenti(nome, cognome)").in("officina_id", ids.slice(i, i + BLOCCO));
    if (error) throw error;
    for (const r of data ?? []) (out[r.officina_id] ??= []).push({ id: r.dipendente_id, ...r.dipendenti });
  }
  return out;
}

/** Gli esiti già segnati su queste promozioni, per i clienti indicati. */
export async function esitiDi(schedeIds, officineIds) {
  if (!schedeIds.length || !officineIds.length) return [];
  const out = [];
  for (let i = 0; i < officineIds.length; i += BLOCCO) {
    const { data, error } = await supabase.from("scheda_esiti")
      .select("scheda_id, officina_id, esito").in("scheda_id", schedeIds).in("officina_id", officineIds.slice(i, i + BLOCCO));
    if (error) throw error;
    out.push(...(data ?? []));
  }
  return out;
}

/** Esiti e registro delle proposte di un cliente. Costi e margini no: qui non
 *  servono, e meno girano meglio è. */
export async function proposteDi(id) {
  const [e, o] = await Promise.all([
    supabase.from("scheda_esiti")
      .select("scheda_id, esito, note, quantita, documento, inviata_il, aggiornato_il, schede(titolo), dipendenti(nome, cognome)")
      .eq("officina_id", id),
    supabase.from("scheda_ordini")
      .select("id, scheda_id, esito, quantita, valore, note, documento, creato_il, schede(titolo), dipendenti(nome, cognome)")
      .eq("officina_id", id).order("creato_il", { ascending: false }).limit(300),
  ]);
  if (e.error) throw e.error;
  if (o.error) throw o.error;
  return { esiti: e.data ?? [], ordini: o.data ?? [] };
}

/** Gli ordini fatti dal cliente nel negozio CRA (solo amministratore). */
export async function ordiniNegozio(id) {
  const { data, error } = await supabase.from("orders")
    .select("id, numero, stato, totale_listino, note, created_at, order_items(id, codice_l2f, nome, imballo, prezzo_unitario, quantita)")
    .eq("officina_id", id).eq("sito", "cra").order("created_at", { ascending: false }).limit(50);
  if (error) throw error;
  return data ?? [];
}

/** Che cosa ha guardato nel negozio (solo amministratore). */
export async function accessiNegozio(id) {
  const { data, error } = await supabase.from("attivita")
    .select("quando, evento, oggetto, dettaglio")
    .eq("officina_id", id).eq("sito", "cra").order("quando", { ascending: false }).limit(300);
  if (error) throw error;
  return data ?? [];
}

/** Corregge i dati del cliente: solo i campi toccati. Se le regole del database
 *  non lo permettono la riga non cambia e non c'è errore: si controlla. */
export async function correggiCliente(id, campi) {
  if (!Object.keys(campi).length) return;
  const { data, error } = await supabase.from("officine").update(campi).eq("id", id).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Non puoi modificare i dati di questo cliente.");
}

/* ── chi segue chi ────────────────────────────────────────────────────────── */

/** I clienti di una persona, per nome. */
export async function clientiDi(dipendenteId) {
  const out = [];
  for (let da = 0; ; da += 1000) {
    const { data, error } = await supabase.from("officina_agenti")
      .select("officina_id, officine(id, ragione_sociale, codice_cliente, citta, provincia)")
      .eq("dipendente_id", dipendenteId).order("officina_id").range(da, da + 999);
    if (error) throw error;
    out.push(...(data ?? []).map((r) => r.officine).filter(Boolean));
    if ((data ?? []).length < 1000) break;
  }
  return out.sort((a, b) => (a.ragione_sociale ?? "").localeCompare(b.ragione_sociale ?? "", "it"));
}

/** Quanti clienti segue ciascuno: { persona: n }. */
export async function contaPerPersona() {
  const out = {};
  for (let da = 0; ; da += 1000) {
    const { data, error } = await supabase.from("officina_agenti").select("dipendente_id")
      .order("officina_id").order("dipendente_id").range(da, da + 999);
    if (error) throw error;
    for (const r of data ?? []) out[r.dipendente_id] = (out[r.dipendente_id] ?? 0) + 1;
    if ((data ?? []).length < 1000) return out;
  }
}

/* Se la rete cade mentre si aspetta la risposta, non si sa se il gesto è andato.
   Prima di dire «non è partito» si guarda com'è adesso. Un no del database ha un
   codice, ed è un no e basta. Torna null se il gesto risulta fatto. */
async function sicuro(gesto, eFatto) {
  try { return await gesto(); }
  catch (e) {
    if (e?.code) throw e;
    let fatto;
    try { fatto = await eFatto(); }
    catch { throw Object.assign(new Error("la connessione è caduta: ricarica la pagina e controlla se ha salvato"), { code: "P0001" }); }
    if (!fatto) throw e;
    return null;
  }
}
const funzione = async (nome, campi) => {
  const { data, error } = await supabase.rpc(nome, campi);
  if (error) throw error;
  return data;
};

/** Porta chi segue un cliente da un elenco di persone a un altro, in un colpo
 *  solo: o riesce tutto o non cambia niente. `prima` è quello che si vedeva: se
 *  intanto è cambiato il database si ferma e lo dice. */
export async function cambiaChiSegue(officinaId, prima, dopo) {
  const r = await sicuro(
    () => funzione("cambia_chi_segue", { p_officina: officinaId, p_prima: prima, p_dopo: dopo }),
    async () => stessi(((await chiLiSegue([officinaId]))[officinaId] ?? []).map((p) => p.id), dopo),
  );
  if (r ? r.condiviso : dopo.length > 1) await avvisaCondiviso(officinaId);
}

/* ── richieste ────────────────────────────────────────────────────────────── */

/** Chi gestisce le vede tutte, gli altri le proprie. */
export const leggiRichieste = async () => (await funzione("richieste_clienti_viste")) ?? [];

/** Chiedo di seguire («aggiungi») o di non seguire più («togli») un cliente. */
export const chiedi = (officinaId, tipo, nota) => sicuro(
  () => funzione("chiedi_cliente", { p_officina: officinaId, p_tipo: tipo, p_nota: nota?.trim() || null }),
  async () => aperte(await leggiRichieste()).some((r) => r.mia && r.officina_id === officinaId && r.tipo === tipo),
);

export const ritira = (id) => sicuro(
  () => funzione("ritira_richiesta_cliente", { p_id: id }),
  async () => !(await leggiRichieste()).some((r) => r.id === id),   // né aperta né già decisa
);

/** La risposta di chi gestisce, su quello che vede (`seguito_ids`): se intanto è
 *  cambiato chi lo segue, il sì non vale. `alPosto`: chi lo seguiva smette. */
export async function rispondi(richiesta, si, { risposta = null, alPosto = false } = {}) {
  const { id, officina_id: officina, seguito_ids: visti = [] } = richiesta;
  const r = await sicuro(
    () => funzione("decidi_richiesta_cliente", { p_id: id, p_si: si, p_risposta: risposta?.trim() || null, p_al_posto: alPosto, p_visti: visti }),
    async () => (await leggiRichieste()).some((x) => x.id === id && x.decisa_da_me && x.stato === (si ? "approvata" : "rifiutata")),
  );
  if (r ? r.condiviso : si && !alPosto && visti.length > 0) await avvisaCondiviso(officina);
}
