import { supabase } from "../../lib/supabase.js";
import { daL2F, daTabella } from "./lampade.js";

/* Lo strato dati di «Ricambi». Chi può scrivere lo decide il database
   (manager, finanza, amministratore): qui si mostrano solo i messaggi giusti. */

function errore(e, quandoVaMale) {
  if (e?.code === "42501") return new Error("Non hai i permessi: solo i manager possono modificare i cataloghi.");
  if (e?.code === "23505") return new Error("Esiste già una lampada con questa marca e questo nome.");
  if (e?.code === "23514") return new Error("Un valore non è valido: controlla i numeri (lumen, Kelvin, watt).");
  if (e?.code === "42P01" || e?.code === "PGRST205") return new Error("Il catalogo delle lampade non è ancora pronto nel database.");
  return new Error(quandoVaMale);
}

const CAMPI_L2F = "id, codice_l2f, nome, immagine, attributi";

/** Tutte le lampade, nella forma comune. Se il listino L2F non risponde, le
 *  OSRAM si vedono lo stesso (e viceversa non si può: senza la tabella non
 *  c'è niente da confrontare). */
export async function caricaLampade() {
  const [tab, l2f, prezzi] = await Promise.all([
    supabase.from("ric_lampade").select("*").order("ordine").order("nome"),
    supabase.from("products").select(CAMPI_L2F).eq("fonte_listino", "lampade").eq("attivo", true),
    supabase.rpc("catalogo_prezzi_base_l2f"),
  ]);
  if (tab.error) throw errore(tab.error, "Non riesco a caricare le lampade. Riprova.");
  const prezzoDi = new Map((prezzi.data ?? []).map((p) => [String(p.codice).toUpperCase(), p]));
  const casa = (l2f.data ?? []).map((p) => {
    const pr = prezzoDi.get(String(p.codice_l2f).toUpperCase());
    return daL2F(p, pr ? { valore: Number(pr.prezzo), unita: pr.unita } : null);
  });
  const altre = (tab.data ?? []).map((r) => {
    const l = daTabella(r);
    return { ...l, prezzo: r.prezzo_vendita != null ? { valore: Number(r.prezzo_vendita), unita: "confezione" } : null };
  });
  return { lampade: [...altre, ...casa], l2fMancanti: !!l2f.error };
}

const CAMPI_SCRIVIBILI = [
  "marca", "linea", "nome", "codice", "ean", "attacchi", "base", "tecnologia", "lumen", "lumen_2", "kelvin",
  "watt", "watt_2", "durata_ore", "strada", "link_lista", "raffreddamento", "lunghezza_mm", "diametro_mm",
  "pezzi", "garanzia", "uso", "nota", "prezzo_vendita", "link_scheda", "foto", "l2f_equivalenti", "stato", "ordine",
];

/** Nuova (senza id) o modificata. Torna la riga salvata. */
export async function salvaLampada(riga) {
  const campi = Object.fromEntries(CAMPI_SCRIVIBILI.map((c) => [c, riga[c] ?? null]));
  campi.l2f_equivalenti = riga.l2f_equivalenti ?? [];
  campi.ordine = Number(riga.ordine) || 0;
  const q = riga.id
    ? supabase.from("ric_lampade").update(campi).eq("id", riga.id)
    : supabase.from("ric_lampade").insert(campi);
  const { data, error } = await q.select("*").single();
  if (error) throw errore(error, "Non riesco a salvare la lampada. Riprova.");
  return data;
}

export async function cambiaStato(id, stato) {
  const { error } = await supabase.from("ric_lampade").update({ stato }).eq("id", id);
  if (error) throw errore(error, "Non riesco a cambiare lo stato. Riprova.");
}

/* ---------- cataloghi a misura (crociere…) ---------- */

/* Il database dà al massimo 1000 righe per volta: si legge a pagine. */
async function tutte(costruisci, quandoVaMale) {
  const passo = 1000;
  const righe = [];
  for (let da = 0; ; da += passo) {
    const { data, error } = await costruisci().range(da, da + passo - 1);
    if (error) throw errore(error, quandoVaMale);
    righe.push(...(data ?? []));
    if (!data || data.length < passo) return righe;
  }
}

const CAMPI_ARTICOLO = "id, famiglia, tipo, marca, codice, misure, note, stato, sostituito_da, verificato_il, fonte, aggiornato_il";

/** Tutti i cataloghi a misura in un giro solo: le famiglie e, per ognuna, i pezzi
 *  con codici e applicazioni. Sono poche centinaia di righe: chiederle insieme costa
 *  un'attesa invece di tre in fila. Le foto arrivano dopo, con `caricaFoto`. */
export async function caricaCataloghi() {
  const quando = "Non riesco a caricare il catalogo. Riprova.";
  const [famiglie, articoli, codici, applicazioni] = await Promise.all([
    supabase.from("ric_famiglie").select("*").eq("attiva", true).order("ordine").then(({ data, error }) => {
      if (error) throw errore(error, "Non riesco a caricare i cataloghi. Riprova.");
      return data ?? [];
    }),
    tutte(() => supabase.from("ric_articoli").select(CAMPI_ARTICOLO).order("codice").order("id"), quando),
    tutte(() => supabase.from("ric_codici").select("articolo_id, tipo, codice, marche").order("id"), quando),
    tutte(() => supabase.from("ric_applicazioni").select("articolo_id, marca, modello, motore, anni, anno_da, anno_a, oe, pagina").order("id"), quando),
  ]);
  const per = (righe) => {
    const m = new Map();
    for (const r of righe) { if (!m.has(r.articolo_id)) m.set(r.articolo_id, []); m.get(r.articolo_id).push(r); }
    return m;
  };
  const cod = per(codici), app = per(applicazioni);
  const perFamiglia = Object.fromEntries(famiglie.map((f) => [f.codice, []]));
  for (const a of articoli) {
    perFamiglia[a.famiglia]?.push({
      ...a,
      codici: (cod.get(a.id) ?? []).filter((c) => !(c.tipo === "fornitore" && c.codice === a.codice)),
      applicazioni: (app.get(a.id) ?? []).sort((x, y) => x.marca.localeCompare(y.marca, "it") || String(x.modello).localeCompare(String(y.modello), "it")),
    });
  }
  return { famiglie, articoli: perFamiglia };
}

/** { idArticolo: foto }. Se non arrivano, si vedono i disegni. */
export async function caricaFoto() {
  const righe = await tutte(() => supabase.from("ric_articoli").select("id, foto").not("foto", "is", null).order("id"), "Non riesco a caricare le foto.");
  return Object.fromEntries(righe.map((r) => [r.id, r.foto]));
}

/** Il manager cambia lo stato o le note di un pezzo. Torna la riga aggiornata. */
export async function aggiornaArticolo(id, campi) {
  const permessi = ["stato", "note", "sostituito_da"];
  const pulito = Object.fromEntries(Object.entries(campi).filter(([k]) => permessi.includes(k)));
  const { data, error } = await supabase.from("ric_articoli").update(pulito).eq("id", id).select(CAMPI_ARTICOLO).single();
  if (error) throw errore(error, "Non riesco a salvare il pezzo. Riprova.");
  return data;
}
