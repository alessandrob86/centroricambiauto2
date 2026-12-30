import { supabase } from "../../lib/supabase.js";
import { chiama } from "../../lib/funzioni.js";

/* Quello che la pagina chiede al database e al server. Chi può farlo non si
   decide qui: lo dice `modulo_abilitato('promo_immagini')`, che controllano
   anche le regole delle tabelle e la funzione del server. */
const DEPOSITO = "cra-interno";
const FUNZIONE = "crea-immagine-promo";

export async function possoCreareImmagini() {
  const { data, error } = await supabase.rpc("modulo_abilitato", { p_modulo: "promo_immagini" });
  return !error && data === true;
}

/** Il catalogo, per codice o per nome. Le parole si cercano tutte. */
export async function cercaArticoli(testo) {
  const parole = testo.replace(/[^\p{L}\p{N}\s.+-]/gu, " ").trim().split(/\s+/).filter(Boolean).slice(0, 5);
  if (!parole.length) return [];
  let q = supabase.from("products").select("id, nome, codice_l2f, marchio, immagine").eq("attivo", true);
  for (const p of parole) q = q.or(`nome.ilike.%${p}%,codice_l2f.ilike.%${p}%`);
  const { data, error } = await q.order("nome").limit(6);
  if (error) throw error;
  return data ?? [];
}

/* ── i disegni ── */
export const creaImmagini = (dati) => chiama(FUNZIONE, { azione: "crea", ...dati }, "Non riesco a chiedere l'immagine: controlla la connessione e riprova.");
/** Tiene i disegni scelti e cancella le altre proposte. */
export const scegli = (tieni, scarta) => chiama(FUNZIONE, { azione: "scegli", tieni, scarta }, "Non riesco a togliere le altre proposte.");
export const statoChiave = () => chiama(FUNZIONE, { azione: "stato" }, "Non riesco a controllare la chiave: riprova.");

const CAMPI = "id, stato, percorso, errore, campagna, formato, dati, creata_il";
export async function leggiDisegni(ids) {
  const { data, error } = await supabase.from("promo_immagini").select(CAMPI).in("id", ids);
  if (error) throw error;
  return data ?? [];
}
/** I disegni rimasti a metà perché la pagina è stata chiusa. */
export async function rimastiInCorso(utente) {
  const { data } = await supabase.from("promo_immagini").select(CAMPI).eq("stato", "in_corso").eq("creata_da", utente)
    .gte("creata_il", new Date(Date.now() - 4 * 60_000).toISOString());
  return data ?? [];
}
/** Gli ultimi disegni di tutti: riaprirli non costa niente. */
export async function ultimiDisegni(quanti = 12) {
  const { data, error } = await supabase.from("promo_immagini").select(CAMPI).eq("stato", "pronta").order("creata_il", { ascending: false }).limit(quanti);
  if (error || !data?.length) return [];
  const { data: firme } = await supabase.storage.from(DEPOSITO).createSignedUrls(data.map((x) => x.percorso), 3600);
  return data.map((x, i) => ({ ...x, url: firme?.[i]?.signedUrl ?? null })).filter((x) => x.url);
}

/** Un file del deposito come indirizzo di questa pagina: il disegno si può
 *  salvare solo se le figure arrivano così, non da un altro sito. */
const scaricati = new Map();
export function fileDeposito(percorso) {
  if (!percorso) return Promise.resolve(null);
  if (!scaricati.has(percorso)) scaricati.set(percorso, supabase.storage.from(DEPOSITO).download(percorso).then(({ data, error }) => {
    if (error || !data) { scaricati.delete(percorso); throw new Error("file non trovato"); }
    return URL.createObjectURL(data);
  }));
  return scaricati.get(percorso);
}

/* ── le regole, che cambia solo l'admin ── */
export async function leggiRegole() {
  const primo = new Date(); primo.setDate(1); primo.setHours(0, 0, 0, 0);
  const [r, m] = await Promise.all([
    supabase.from("promo_ia").select("acceso, modello, limite_mese").maybeSingle(),
    supabase.from("promo_immagini").select("costo").neq("stato", "errore").gte("creata_il", primo.toISOString()).limit(2000),
  ]);
  if (r.error || !r.data) throw r.error ?? new Error("regole non lette");
  return { ...r.data, fatte: (m.data ?? []).length, spesa: (m.data ?? []).reduce((t, x) => t + Number(x.costo ?? 0), 0) };
}
export async function salvaRegole(campi) {
  const { data, error } = await supabase.from("promo_ia").update(campi).eq("id", true).select("acceso, modello, limite_mese");
  if (error || !data?.length) throw error ?? new Error("regole non salvate");
  return data[0];
}

/** Una foto dal telefono pesa anche 8 MB: si rimpicciolisce prima di caricarla.
 *  Se può avere il fondo trasparente resta PNG, se no diventa JPEG. */
export async function rimpicciolisci(file, lato = 1600) {
  const url = URL.createObjectURL(file), rotta = "Questa foto non si apre: provane una JPG o PNG.";
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(rotta)); i.src = url; });
    const k = Math.min(1, lato / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, c.width, c.height);
    const png = /png|webp/.test(file.type), b = await new Promise((ok) => c.toBlob(ok, png ? "image/png" : "image/jpeg", 0.9));
    if (!b) throw new Error(rotta);
    return new File([b], `foto.${png ? "png" : "jpg"}`, { type: b.type });
  } finally { URL.revokeObjectURL(url); }
}
