import { supabase } from "../../lib/supabase.js";

/* Lo strato dati di «Ordini ai fornitori»: tutte le chiamate al database, in un posto solo.

   Chi vede cosa NON si decide qui: lo decide il database (ordini_fornitori_ok()).
   La sezione la vede solo chi è stato abilitato per nome; agli altri ogni lettura
   torna vuota e ogni scrittura viene rifiutata. Prezzi d'acquisto, condizioni e
   coefficienti stanno solo nel database: nel codice non ce n'è nessuno. */

function errore(e, quandoVaMale) {
  if (!e) return new Error(quandoVaMale);
  if (e.code === "42501") return new Error(/amministratore/.test(e.message ?? "") ? e.message : "Non hai i permessi per farlo.");
  if (e.code === "23505") return new Error("Questo codice esiste già: cambialo e riprova.");
  if (e.code === "23503") return new Error("Non si può eliminare: è già usato in un kit o in un ordine.");
  if (e.code === "23514" || e.code === "P0002") return new Error(e.message);
  return new Error(quandoVaMale);
}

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

const COLONNE_FILTRO = "id, fornitore_id, codice_l2f, categoria, sort_order, rif_fornitore, purflux, tecnocar, zaffo, ufi, prezzo, prezzo_nota, barcode, listino_pux, listino_l2f, xng_sud, xng_nord, catalogo, abc, attivo";
const COLONNE_ORDINE = "id, numero, fornitore_id, titolo, stato, note, importato, creato_il, creato_da, aggiornato_il, inviato_il, inviato_da, riaperto_il";

const numeri = (f) => ({ ...f, prezzo: f.prezzo == null ? null : Number(f.prezzo), listino_pux: f.listino_pux == null ? null : Number(f.listino_pux), listino_l2f: f.listino_l2f == null ? null : Number(f.listino_l2f) });

/* ---------- l'anagrafica: fornitori, filtri, kit, impostazioni ---------- */

export async function caricaBase() {
  const [fornitori, filtri, kit, componenti, impostazioni] = await Promise.all([
    tutte(() => supabase.from("ord_fornitori").select("id, codice, nome, tipo, lub_marchio_id, colore, attivo, sort_order").order("sort_order"), "Impossibile caricare i fornitori."),
    tutte(() => supabase.from("ord_filtri").select(COLONNE_FILTRO).order("categoria").order("sort_order"), "Impossibile caricare i filtri."),
    tutte(() => supabase.from("ord_kit").select("id, fornitore_id, codice, descrizione, listino, netto, note, sort_order, attivo").order("sort_order"), "Impossibile caricare i kit."),
    tutte(() => supabase.from("ord_kit_componenti").select("kit_id, filtro_id, quantita").order("kit_id"), "Impossibile caricare i kit."),
    tutte(() => supabase.from("ord_impostazioni").select("chiave, valore").order("chiave"), "Impossibile caricare le impostazioni."),
  ]);
  const perKit = new Map();
  for (const c of componenti) {
    if (!perKit.has(c.kit_id)) perKit.set(c.kit_id, []);
    perKit.get(c.kit_id).push({ filtro_id: c.filtro_id, quantita: c.quantita });
  }
  return {
    fornitori,
    filtri: filtri.map(numeri),
    kit: kit.map((k) => ({ ...k, listino: k.listino == null ? null : Number(k.listino), netto: k.netto == null ? null : Number(k.netto), componenti: perKit.get(k.id) ?? [] })),
    impostazioni: Object.fromEntries(impostazioni.map((i) => [i.chiave, i.valore])),
  };
}

/* Solo i fornitori (per il riquadro della propria pagina, che non ha bisogno del catalogo). */
export async function caricaFornitori() {
  const { data, error } = await supabase.from("ord_fornitori").select("id, codice, nome, tipo, colore, attivo, sort_order").order("sort_order");
  if (error) throw errore(error, "Impossibile caricare i fornitori.");
  return data ?? [];
}

/* ---------- gli ordini ---------- */

export async function elencoOrdini() {
  const [ordini, riepilogo] = await Promise.all([
    tutte(() => supabase.from("ord_ordini").select(COLONNE_ORDINE).order("numero", { ascending: false }), "Impossibile caricare gli ordini."),
    supabase.rpc("ord_riepilogo"),
  ]);
  if (riepilogo.error) throw errore(riepilogo.error, "Impossibile caricare i totali degli ordini.");
  const conti = new Map((riepilogo.data ?? []).map((r) => [r.ordine_id, r]));
  return ordini.map((o) => {
    const r = conti.get(o.id) ?? {};
    return {
      ...o,
      conto: {
        fio: Number(r.fio ?? 0), nap: Number(r.nap ?? 0), kitFio: Number(r.kit_fio ?? 0), kitNap: Number(r.kit_nap ?? 0),
        codici: Number(r.codici ?? 0), litri: r.litri == null ? null : Number(r.litri),
        importo: r.importo == null ? null : Number(r.importo), importoFinito: r.importo_finito == null ? null : Number(r.importo_finito),
        senzaPrezzo: Number(r.senza_prezzo ?? 0),
      },
    };
  });
}

/* Le righe di un ordine aperto, e la sua fotografia se è stato inviato. */
export async function apriOrdine(id) {
  const [testa, righe] = await Promise.all([
    supabase.from("ord_ordini").select(`${COLONNE_ORDINE}, fotografia`).eq("id", id).maybeSingle(),
    tutte(() => supabase.from("ord_righe").select("filtro_id, kit_id, formato_id, polo, quantita").eq("ordine_id", id).order("polo"), "Impossibile caricare le righe dell'ordine."),
  ]);
  if (testa.error) throw errore(testa.error, "Impossibile aprire l'ordine.");
  if (!testa.data) throw new Error("Questo ordine non esiste più: potrebbe essere stato eliminato da qualcun altro.");
  return { ordine: testa.data, righe };
}

export async function nuovoOrdine(fornitoreId, titolo) {
  const { data, error } = await supabase.from("ord_ordini").insert({ fornitore_id: fornitoreId, titolo }).select(COLONNE_ORDINE).single();
  if (error) throw errore(error, "Impossibile creare l'ordine.");
  return data;
}

export async function rinominaOrdine(id, titolo) {
  const { error } = await supabase.from("ord_ordini").update({ titolo }).eq("id", id);
  if (error) throw errore(error, "Impossibile modificare il titolo.");
}

export async function salvaNote(id, note) {
  const { error } = await supabase.from("ord_ordini").update({ note }).eq("id", id);
  if (error) throw errore(error, "Impossibile salvare le note.");
}

export async function eliminaOrdine(id) {
  const { error, count } = await supabase.from("ord_ordini").delete({ count: "exact" }).eq("id", id);
  if (error) throw errore(error, "Impossibile eliminare l'ordine.");
  if (!count) throw new Error("Un ordine inviato non si può eliminare: va annullato.");
}

export async function annullaOrdine(id) {
  const { error } = await supabase.from("ord_ordini").update({ stato: "annullato" }).eq("id", id);
  if (error) throw errore(error, "Impossibile annullare l'ordine.");
}

/* Una quantità: `somma` false la imposta, true la aggiunge (anche negativa).
   Il database la scrive in un colpo solo, così due clic insieme non si perdono. */
export async function quantita(ordineId, tipo, articoloId, polo, valore, somma = false) {
  const { data, error } = await supabase.rpc("ord_quantita", {
    p_ordine: ordineId, p_tipo: tipo, p_articolo: articoloId, p_polo: polo, p_valore: valore, p_somma: somma,
  });
  if (error) throw errore(error, "La quantità non è stata salvata.");
  return data;
}

export async function incolla(ordineId, righe, sostituisci) {
  const { data, error } = await supabase.rpc("ord_incolla", { p_ordine: ordineId, p_righe: righe, p_sostituisci: sostituisci });
  if (error) throw errore(error, "Le quantità incollate non sono state salvate: l'ordine è rimasto invariato.");
  return data;
}

export async function azzera(ordineId, polo = null) {
  const { error } = await supabase.rpc("ord_azzera", { p_ordine: ordineId, p_polo: polo });
  if (error) throw errore(error, "Impossibile azzerare.");
}

/* prezziLub = { "<formato_id>": { netto, finito } } al pezzo, calcolati dalla pagina. */
export async function invia(ordineId, prezziLub = {}) {
  const { data, error } = await supabase.rpc("ord_invia", { p_ordine: ordineId, p_prezzi_lub: prezziLub });
  if (error) throw errore(error, "L'ordine non è stato segnato come inviato.");
  return data;
}

export async function riapri(ordineId) {
  const { error } = await supabase.rpc("ord_riapri", { p_ordine: ordineId });
  if (error) throw errore(error, "Impossibile riaprire l'ordine.");
}

export async function duplica(ordineId, titolo) {
  const { data, error } = await supabase.rpc("ord_duplica", { p_ordine: ordineId, p_titolo: titolo ?? null });
  if (error) throw errore(error, "Impossibile duplicare l'ordine.");
  return data;
}

/* ---------- il catalogo filtri e i kit (si modificano da qui) ---------- */

const campiFiltro = (f) => ({
  categoria: f.categoria, codice_l2f: String(f.codice_l2f ?? "").trim().toUpperCase(),
  rif_fornitore: f.rif_fornitore || null, purflux: f.purflux || null, tecnocar: f.tecnocar || null,
  zaffo: f.categoria === "abitacolo" ? f.zaffo || null : null, ufi: f.ufi || null,
  prezzo: f.prezzo ?? null, prezzo_nota: f.prezzo == null ? f.prezzo_nota || null : null,
  barcode: f.barcode || null, listino_pux: f.listino_pux ?? null, listino_l2f: f.listino_l2f ?? null,
  xng_sud: f.xng_sud || null, xng_nord: f.xng_nord || null, catalogo: !!f.catalogo, abc: f.abc || null,
  attivo: f.attivo !== false,
});

export async function salvaFiltro(filtro, fornitoreId, sortOrder) {
  const campi = campiFiltro(filtro);
  const q = filtro.id
    ? supabase.from("ord_filtri").update(campi).eq("id", filtro.id)
    : supabase.from("ord_filtri").insert({ ...campi, fornitore_id: fornitoreId, sort_order: sortOrder });
  const { data, error } = await q.select(COLONNE_FILTRO).single();
  if (error) throw errore(error, "Il filtro non è stato salvato.");
  return numeri(data);
}

export async function eliminaFiltro(id) {
  const { error } = await supabase.from("ord_filtri").delete().eq("id", id);
  if (error) throw errore(error, "Il filtro non è stato eliminato.");
}

/* Il kit e i suoi componenti: prima la testata, poi i componenti tolti, cambiati e aggiunti. */
export async function salvaKit(kit, fornitoreId, sortOrder, componentiPrima = []) {
  const campi = {
    codice: String(kit.codice ?? "").trim().toUpperCase(), descrizione: kit.descrizione || null,
    listino: kit.listino ?? null, netto: kit.netto ?? null, note: kit.note || null, attivo: kit.attivo !== false,
  };
  const q = kit.id
    ? supabase.from("ord_kit").update(campi).eq("id", kit.id)
    : supabase.from("ord_kit").insert({ ...campi, fornitore_id: fornitoreId, sort_order: sortOrder });
  const { data, error } = await q.select("id").single();
  if (error) throw errore(error, "Il kit non è stato salvato.");
  const kitId = data.id;
  const dopo = new Map(kit.componenti.map((c) => [c.filtro_id, c.quantita]));
  const via = componentiPrima.filter((c) => !dopo.has(c.filtro_id)).map((c) => c.filtro_id);
  if (via.length) {
    const r = await supabase.from("ord_kit_componenti").delete().eq("kit_id", kitId).in("filtro_id", via);
    if (r.error) throw errore(r.error, "I componenti del kit non sono stati aggiornati.");
  }
  if (kit.componenti.length) {
    const r = await supabase.from("ord_kit_componenti")
      .upsert(kit.componenti.map((c) => ({ kit_id: kitId, filtro_id: c.filtro_id, quantita: c.quantita })), { onConflict: "kit_id,filtro_id" });
    if (r.error) throw errore(r.error, "I componenti del kit non sono stati aggiornati.");
  }
  return kitId;
}

export async function eliminaKit(id) {
  const { error } = await supabase.from("ord_kit").delete().eq("id", id);
  if (error) throw errore(error, "Il kit non è stato eliminato.");
}

/* ---------- il foglio Google dei prezzi ---------- */

/* Allinea foglio e Ordini. Cosa è cambiato lo calcola il server: da qui partono solo le
   risposte alle domande («vale il foglio» / «valgono gli Ordini»). */
export async function allineaFoglio(scelte = []) {
  const { data, error } = await supabase.functions.invoke("ordini-foglio", { body: { scelte } });
  if (error) {
    let motivo = null;
    try { motivo = (await error.context?.json())?.error; } catch { /* risposta senza spiegazione */ }
    throw new Error(motivo ?? "Il collegamento con il foglio non risponde.");
  }
  if (data?.error) throw new Error(data.error);
  return { scritti: [], nuovi: [], tolti: [], dalFoglio: [], ancoraInVendita: [], ...data };
}

/* Le cose da decidere e gli articoli lasciati fuori dal foglio. */
export async function statoFoglio() {
  const { data, error } = await supabase.from("ord_foglio_stato").select("tipo, articolo_id, codice, problemi, fuori")
    .eq("eliminato", false).or("fuori.is.true,problemi.neq.[]").order("tipo").order("codice");
  if (error) throw errore(error, "Impossibile leggere lo stato del foglio.");
  return {
    problemi: (data ?? []).flatMap((r) => r.problemi.map((p) => ({ ...p, tipo: r.tipo, id: r.articolo_id, codice: r.codice }))),
    fuori: (data ?? []).filter((r) => r.fuori).map((r) => ({ tipo: r.tipo, id: r.articolo_id, codice: r.codice })),
  };
}

export async function attesaFoglio() {
  const { data, error } = await supabase.rpc("ord_foglio_in_attesa");
  if (error) throw errore(error, "Impossibile leggere lo stato del foglio.");
  return data ?? 0;
}

/* ---------- chi può usare la sezione (lo decide l'amministratore, persona per persona) ---------- */

export async function abilitati() {
  const { data, error } = await supabase.from("modulo_permessi")
    .select("id, modulo, dipendente_id, abilitato").in("modulo", ["ordini_fornitori", "r_ordini"]).not("dipendente_id", "is", null);
  if (error) throw errore(error, "Impossibile caricare gli utenti abilitati.");
  return data ?? [];
}
