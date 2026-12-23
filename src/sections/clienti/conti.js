/* Clienti: i conti, senza React e senza database (si provano da soli). */

const pulito = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

/** Le parole di una ricerca: «Rossi, Parma» = due parole, in qualunque ordine. */
export const SPAZI = /[\s,;()"*\\]+/;
export const parole = (q) => pulito(q).split(SPAZI).filter(Boolean);

/** Vero se il cliente ha tutte le parole cercate, ovunque stiano: nome, codice,
 *  città, partita IVA. Per il telefono contano solo le cifre. */
export function corrisponde(c, q) {
  const p = parole(q);
  if (!p.length) return true;
  /* Un numero scritto a pezzi («0521 123 456») è uno solo. */
  const n = String(q).replace(/^\s*(\+|00)39/, "").replace(/\D/g, "");
  if (n.length >= 5 && /^(it)?[\s\d./+-]+$/i.test(String(q).trim())) {
    return [c.telefono, c.piva, c.codice_cliente].some((v) => String(v ?? "").replace(/\D/g, "").includes(n));
  }
  const testo = pulito(`${c.ragione_sociale} ${c.codice_cliente ?? ""} ${c.citta ?? ""} ${c.provincia ?? ""} ${c.piva ?? ""} ${c.email ?? ""}`);
  const cifre = String(c.telefono ?? "").replace(/\D/g, "");
  return p.every((x) => testo.includes(x) || (/^\d{4,}$/.test(x) && cifre.includes(x)));
}

/* ── chi può fare cosa ──────────────────────────────────────────────────────
   Qui si decide solo cosa MOSTRARE: chi può davvero lo decidono le regole del
   database e la funzione che invia la proposta, e qui si ripetono uguali. */
const GESTISCE = ["manager", "finanza"];
const PROPONE_A_TUTTI = ["admin", "manager", "finanza", "centralino"];

export function permessi({ isAdmin = false, ruolo = null, segue = false } = {}) {
  const gestisce = isAdmin || GESTISCE.includes(ruolo);
  return {
    vedeTutti: gestisce || ruolo === "centralino",
    gestisce,
    propone: PROPONE_A_TUTTI.includes(ruolo) || segue,
    segnaRifiuto: gestisce || segue,
    correggeRecapiti: gestisce || segue,
    vedeNegozio: isAdmin,
    vedePrezzi: isAdmin,
  };
}

/* ── promozioni ─────────────────────────────────────────────────────────── */

/** In corso: attiva, già cominciata e non ancora finita. */
export function inCorso(s, ora = Date.now()) {
  if (s.stato && s.stato !== "attiva") return false;
  if (s.valida_da && new Date(s.valida_da).getTime() > ora) return false;
  return !s.valida_a || new Date(s.valida_a).getTime() >= ora;
}

const giorno = (t) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000; };

/** Quanto manca, detto a parole. `urge` = ultimi tre giorni. */
export function quantoManca(validaA, ora = Date.now()) {
  if (!validaA) return { testo: "senza scadenza", urge: false, giorni: null };
  const n = giorno(validaA) - giorno(ora);
  if (n < 0) return { testo: "scaduta", urge: true, giorni: n };
  return { testo: n === 0 ? "scade oggi" : n === 1 ? "scade domani" : `mancano ${n} giorni`, urge: n <= 3, giorni: n };
}

/** Le promozioni in corso che si possono proporre, prima quelle che scadono. */
export function proponibili(schede, ora = Date.now()) {
  const fine = (s) => (s.valida_a ? new Date(s.valida_a).getTime() : Infinity);
  return (schede ?? []).filter((s) => s.inoltrabile && inCorso(s, ora)).sort((a, b) => fine(a) - fine(b));
}

/** Divide le promozioni in corso fra «da proporre» e «già sentito». */
export function perCliente(schede, esiti, ora = Date.now()) {
  const di = new Map((esiti ?? []).map((e) => [e.scheda_id, e]));
  const tutte = proponibili(schede, ora);
  return {
    daProporre: tutte.filter((s) => !di.get(s.id)?.esito),
    fatte: tutte.filter((s) => di.get(s.id)?.esito).map((s) => ({ scheda: s, esito: di.get(s.id) })),
  };
}

/** Tutto quello che è successo con un cliente, dal più recente.
 *  Le proposte partite stanno nel registro; i «no» detti sul sito stanno solo
 *  negli esiti, quelli del vecchio portale in tutti e due: si contano una volta. */
export function storico(ordini, esiti) {
  const righe = (ordini ?? []).map((o) => ({
    id: o.id, schedaId: o.scheda_id, titolo: o.schede?.titolo ?? null, esito: o.esito,
    quantita: o.quantita ?? null, valore: o.valore == null ? null : Number(o.valore),
    note: o.note || null, documento: o.documento || null, quando: o.creato_il,
    chi: nomeDi(o.dipendenti),
  }));
  const gia = new Set(righe.filter((r) => r.esito === "rifiutata").map((r) => r.schedaId));
  for (const e of esiti ?? []) {
    if (e.esito !== "rifiutata" || gia.has(e.scheda_id)) continue;
    righe.push({
      id: `no-${e.scheda_id}`, schedaId: e.scheda_id, titolo: e.schede?.titolo ?? null, esito: "rifiutata",
      quantita: null, valore: null, note: e.note || null, documento: null, quando: e.aggiornato_il, chi: nomeDi(e.dipendenti),
    });
  }
  return righe.sort((a, b) => String(b.quando ?? "").localeCompare(String(a.quando ?? "")));
}

export function contaStorico(righe) {
  const ok = righe.filter((r) => r.esito === "accettata");
  return { accettate: ok.length, rifiutate: righe.length - ok.length, valore: ok.reduce((t, r) => t + (r.valore ?? 0), 0) };
}

/** Quante promozioni restano da proporre a ciascun cliente: { officinaId: n }. */
export function restano(clienti, schedeIds, esiti) {
  const fatte = new Map();
  const valide = new Set(schedeIds);
  for (const e of esiti ?? []) {
    if (!e.esito || !valide.has(e.scheda_id)) continue;
    if (!fatte.has(e.officina_id)) fatte.set(e.officina_id, new Set());
    fatte.get(e.officina_id).add(e.scheda_id);
  }
  return Object.fromEntries((clienti ?? []).map((id) => [id, schedeIds.length - (fatte.get(id)?.size ?? 0)]));
}

/* ── richieste e assegnazioni ─────────────────────────────────────────────── */

export const aperte = (righe) => (righe ?? []).filter((r) => r.stato === "attesa");
export const risposte = (righe) => (righe ?? []).filter((r) => r.stato === "approvata" || r.stato === "rifiutata");

/** La mia richiesta ancora senza risposta su questo cliente, o null. */
export const miaAperta = (righe, officinaId) => aperte(righe).find((r) => r.mia && r.officina_id === officinaId) ?? null;

/** A chi si assegna un cliente: davanti i rappresentanti, chi ha già dei clienti
 *  e me; gli altri colleghi dietro un pulsante. */
export function perAssegnare(persone, mioId = null, conta = {}) {
  const davanti = (p) => p.ruolo === "rappresentante" || p.id === mioId || (conta[p.id] ?? 0) > 0;
  const primi = (persone ?? []).filter(davanti);
  const peso = (p) => (p.ruolo === "rappresentante" ? 0 : p.id === mioId ? 2 : 1);
  return { primi: primi.sort((a, b) => peso(a) - peso(b)), altri: (persone ?? []).filter((p) => !davanti(p)) };
}

/** Quanto dura «Annulla»: poco meno dei dieci minuti in cui il database rimette
 *  davvero tutto com'era (team/sql/richieste_clienti.sql). */
export const DURA_ANNULLA = 9 * 60 * 1000;

/** Vero se i due elenchi hanno le stesse cose, in qualunque ordine. */
export const stessi = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

/** «Anna», «Anna e Ugo», «Anna, Ugo e Lia». */
export const elenco = (nomi) => (nomi.length < 2 ? nomi.join("") : `${nomi.slice(0, -1).join(", ")} e ${nomi.at(-1)}`);

/** Il perché di un no del database, scritto come una frase. Gli altri guasti (la
 *  rete, un errore in inglese) non dicono niente a chi legge: vale `altrimenti`. */
export function perche(e, altrimenti) {
  const m = e?.code === "P0001" ? String(e.message ?? "").trim() : "";
  return m ? `${m[0].toUpperCase()}${m.slice(1)}${/[.!?]$/.test(m) ? "" : "."}` : altrimenti;
}

/* ── persone, recapiti, accesso ─────────────────────────────────────────── */

export const nomeDi = (p) => (p ? `${p.nome ?? ""} ${p.cognome ?? ""}`.trim() || null : null);

/** «Rossi M.»: nelle righe dell'elenco il nome intero non ci sta. */
export function nomeCorto(p) {
  if (!p) return "";
  return `${p.cognome || p.nome || ""}${p.cognome && p.nome ? ` ${p.nome[0]}.` : ""}`.trim();
}

export const telefonoLink = (t) => `tel:${String(t ?? "").replace(/[^\d+]/g, "")}`;

/** La ricerca per le mappe del telefono; null se manca la via o la città. */
export function mappa(o) {
  if (!o.indirizzo || !o.citta) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([o.indirizzo, o.cap, o.citta, o.provincia].filter(Boolean).join(" "))}`;
}

export const citta = (o) => (o.citta ? `${o.citta}${o.provincia ? ` (${o.provincia})` : ""}` : "");

/** Come sta l'accesso al negozio, detto con parole sole. */
export function comeAccede(o) {
  if (o.stato === "in_attesa") return { testo: "aspetta l'attivazione", classe: "attesa" };
  if (o.stato === "sospesa") return { testo: "accesso sospeso", classe: "sospesa" };
  if (o.stato === "attiva") return o.cra_abilitata ? { testo: "accesso attivo", classe: "attiva" } : { testo: "attivo, ma non sul CRA Store", classe: "attesa" };
  return { testo: "senza accesso", classe: "spenta" };
}

/** Che cosa ha fatto il cliente sul negozio, dalle righe del registro. */
export function riassumiAccessi(righe) {
  const prodotti = new Map();
  for (const r of righe ?? []) {
    if (r.evento !== "prodotto" || !r.oggetto) continue;
    const p = prodotti.get(r.oggetto) ?? { codice: r.oggetto, nome: r.dettaglio?.nome ?? r.oggetto, volte: 0 };
    p.volte += 1;
    prodotti.set(r.oggetto, p);
  }
  return {
    ultima: righe?.[0]?.quando ?? null,
    volte: new Set((righe ?? []).map((r) => String(r.quando).slice(0, 10))).size,
    prodotti: [...prodotti.values()].sort((a, b) => b.volte - a.volte).slice(0, 5),
  };
}

/** I campi cambiati rispetto a prima: si scrive solo quello che è stato toccato. */
export function cambiati(prima, dopo) {
  const norma = (v) => (typeof v === "string" ? v.trim() || null : v ?? null);
  return Object.fromEntries(Object.keys(dopo).filter((k) => norma(prima[k]) !== norma(dopo[k])).map((k) => [k, norma(dopo[k])]));
}

/* Le zone del gestionale: servono a dividere il fatturato. Napoli vale per Vomero e Poggioreale. */
export const ZONE = ["Collecchio", "Fiorenzuola", "Milano", "Napoli"];
