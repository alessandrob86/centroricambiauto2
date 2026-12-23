/* Il negozio online visto da dentro: i conti, senza React (si provano da soli).

   Il catalogo è uno per i due siti. I prezzi stanno in tre posti: il prezzo
   base (product_netto, product_variant_netto) e i prezzi di categoria dentro
   un «contenitore» collegato alla categoria (listino_prezzi_prod / _var).
   Qui niente di tutto questo si nomina: ci sono colonne e caselle. */


/** La colonna del prezzo base. */
export const BASE = "base";

/** Il contenitore dei prezzi di una categoria. Quelli di un cliente in persona
 *  non contano: valgono per lui solo, e vivono nella sua scheda. */
export const contenitoreDi = (listini, catId) =>
  (listini ?? []).filter((l) => (l.categorie ?? []).includes(catId) && !(l.officine ?? []).length)
    /* lo stesso ordine con cui il database sceglie il prezzo per il cliente:
       acceso prima, poi la priorità più alta, poi il più recente */
    .sort((a, b) => (b.attivo !== false) - (a.attivo !== false) || (Number(b.priorita) || 0) - (Number(a.priorita) || 0)
      || String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")))[0] ?? null;

/** I contenitori che valgono SOLO per questa categoria: eliminando la
 *  categoria se ne vanno con lei (altrimenti resterebbero pieni di prezzi
 *  che nessuno vede più). */
export const contenitoriSoloDi = (listini, catId) =>
  (listini ?? []).filter((l) => !(l.officine ?? []).length && (l.categorie ?? []).length === 1 && l.categorie[0] === catId);

/** Un prezzo scritto in una casella, o NaN se non si capisce. Più severo del
 *  lettore generale: «1.234» potrebbe essere mille e duecento o uno virgola
 *  due, e qui un errore cambia il prezzo ai clienti dei due siti. Zero non è un
 *  prezzo (per «gratis» non c'è posto in listino). */
export function leggiPrezzo(v) {
  const s = String(v ?? "").replace(/[€\s]/g, "");
  if (!s) return null;
  let n;
  if (/^\d{1,3}(\.\d{3})+,\d{1,4}$/.test(s) || /^\d+,\d{1,4}$/.test(s)) n = Number(s.replace(/\./g, "").replace(",", "."));
  else if (/^\d+(\.\d{1,2})?$/.test(s)) n = Number(s);
  else return NaN;
  return n > 0 ? n : NaN;
}

/** Le colonne dei prezzi: il base, poi una per categoria accesa. */
export function colonnePrezzi({ categorieCli = [], listini = [], contaCat = {}, dalFoglio = new Set() }) {
  return [
    { id: BASE, nome: "Prezzo base", sotto: "chi non ha una categoria", dalFoglio: true, colore: null, listinoId: null },
    ...categorieCli.filter((c) => c.attiva !== false).map((c) => {
      const n = (contaCat[c.id]?.conAccesso ?? 0) + (contaCat[c.id]?.anagrafiche ?? 0);
      return {
        id: c.id,
        nome: c.nome || c.id,
        sotto: n === 1 ? "1 officina" : `${n} officine`,
        colore: c.colore ?? null,
        listinoId: contenitoreDi(listini, c.id)?.id ?? null,
        dalFoglio: dalFoglio.has(c.id),
      };
    }),
  ];
}

/** Il prezzo salvato oggi in una casella, o null. */
export function valoreDi(riga, col, matrice) {
  if (col.id === BASE) return riga.base ?? null;
  if (!col.listinoId) return null;
  return matrice?.[riga.quale]?.[col.listinoId]?.[riga.id] ?? null;
}

/** Le righe di prezzo di un prodotto: i suoi formati se ne ha, altrimenti lui.
 *  Un prodotto con i formati che ha anche un prezzo suo lo mostra in cima:
 *  il negozio non lo usa, ma nasconderlo lo farebbe dimenticare. */
export function righeDelProdotto(prodottoId, righe) {
  const formati = (righe ?? []).filter((r) => r.quale === "var" && r.padre === prodottoId);
  const lui = (righe ?? []).find((r) => r.quale === "prod" && r.id === prodottoId);
  if (!formati.length) return lui ? [lui] : [];
  return lui && lui.base != null ? [lui, ...formati] : formati;
}

/** Il prezzo da scrivere accanto al prodotto nell'elenco: il suo, o il più
 *  basso dei formati («da 4,20 €»). */
export function prezzoInElenco(prodottoId, righe) {
  const tutte = righeDelProdotto(prodottoId, righe);
  const formati = tutte.filter((r) => r.quale === "var");
  if (!formati.length) return { prezzo: tutte[0]?.base ?? null, da: false, formati: 0 };
  const noti = formati.map((r) => r.base).filter((x) => x != null);
  return { prezzo: noti.length ? Math.min(...noti) : null, da: formati.length > 1, formati: formati.length };
}

/* ── cercare ─────────────────────────────────────────────────────────── */
const piano = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const compatto = (s) => piano(s).replace(/[^a-z0-9]/g, "");

/** Vale se ogni parola cercata sta nel prodotto: nome, codice, marchio, tag,
 *  codici e imballi dei formati. «5w30» trova «5W-30». */
export function cercaProdotto(p, q) {
  const parole = piano(q).split(/\s+/).filter(Boolean);
  if (!parole.length) return true;
  const pezzi = [p.nome, p.codice, p.marchio, ...(p.tags ?? []),
    ...(p.product_variants ?? []).flatMap((v) => [v.codice_l2f, v.imballo])];
  const testo = piano(pezzi.join(" "));
  const tutto = compatto(pezzi.join(" "));
  return parole.every((w) => testo.includes(w) || (compatto(w) && tutto.includes(compatto(w))));
}

/** I filtri a pulsante dell'elenco. */
export const FILTRI = [
  { id: "tutti", nome: "Tutti" },
  { id: "cra", nome: "Sul CRA Store" },
  { id: "solo_l2f", nome: "Solo sul sito L2F" },
  { id: "mano", nome: "Inseriti a mano" },
  { id: "vetrina", nome: "In vetrina o offerta" },
  { id: "nascosti", nome: "Nascosti" },
];

/** Ingrandito nel catalogo: un valore che non è una misura vale «normale», come nel negozio. */
export const ingrandito = (p) => MISURE.some((m) => m.v === p.cra_taglia && m.celle > 1);
export const inVetrina = (p) => ingrandito(p) || !!p.cra_offerta_a;

const filtroVale = {
  tutti: () => true,
  cra: (p) => !!p.su_cra,
  solo_l2f: (p) => !!p.su_l2f && !p.su_cra,
  mano: (p) => !p.fonte_listino,
  vetrina: inVetrina,
  nascosti: (p) => !p.attivo,
};

/** Quanti prodotti per ogni filtro, per scriverlo sul pulsante. */
export const contaFiltri = (prodotti) =>
  Object.fromEntries(FILTRI.map((f) => [f.id, (prodotti ?? []).filter(filtroVale[f.id]).length]));

/** I prodotti che si vedono: ricerca, filtro, reparto (la macro prende anche i
 *  suoi sottoreparti). */
export function filtraProdotti(prodotti, { q = "", filtro = "tutti", reparto = "", padreDi = () => null } = {}) {
  return (prodotti ?? []).filter((p) => (filtroVale[filtro] ?? filtroVale.tutti)(p)
    && (!reparto || p.categoria === reparto || padreDi(p.categoria) === reparto)
    && cercaProdotto(p, q));
}

/* ── le caselle dei prezzi nella scheda ──────────────────────────────── */

/** La chiave di una casella. */
export const chiave = (colId, quale, id) => `${colId}|${quale}|${id}`;

/** Registra quello che si scrive in una casella. Vuoto = «togli il prezzo
 *  della categoria» (torna al base); tornato com'era = nessuna modifica. */
export function scriviCasella(modifiche, k, grezzo, originale) {
  const next = { ...modifiche };
  const v = String(grezzo ?? "").trim();
  const n = leggiPrezzo(v);
  if (v === "") {
    if (originale == null) delete next[k];
    else next[k] = "";
  } else if (originale != null && !Number.isNaN(n) && n === Number(originale)) {
    delete next[k];
  } else {
    next[k] = v;
  }
  return next;
}

/** Cosa scrivere nel database, raggruppato per colonna e per tipo di riga.
 *  `idNuovo` sostituisce l'id provvisorio di un prodotto appena creato.
 *  Ritorna { gruppi, errori } — gli errori sono caselle da correggere. */
export function pianoPrezzi(modifiche, { idNuovo = null } = {}) {
  const gruppi = new Map();
  const errori = [];
  for (const [k, v] of Object.entries(modifiche ?? {})) {
    const [colId, quale, idGrezzo] = k.split("|");
    const id = idGrezzo === "nuovo" ? idNuovo : idGrezzo;
    const prezzo = v === "" ? null : leggiPrezzo(v);
    if (v !== "" && Number.isNaN(prezzo)) { errori.push({ k, motivo: "non è un prezzo" }); continue; }
    if (v === "" && colId === BASE) { errori.push({ k, motivo: "il prezzo base non si toglie" }); continue; }
    const g = gruppi.get(`${colId}|${quale}`) ?? { colId, quale, scrivi: [], togli: [] };
    if (v === "") g.togli.push(id); else g.scrivi.push({ id, prezzo });
    gruppi.set(`${colId}|${quale}`, g);
  }
  return { gruppi: [...gruppi.values()], errori };
}

/* ── la scheda del prodotto: il modulo ───────────────────────────────── */

/** Le misure della scheda nel catalogo, con quante caselle occupano. */
export const MISURE = [
  { v: "normale", label: "Normale", celle: 1 },
  { v: "grande", label: "Grande: 2 posti", celle: 2 },
  { v: "vetrina", label: "Vetrina: 6 posti", celle: 6 },
  { v: "vetrina_xl", label: "Vetrina grandissima: 9 posti", celle: 9 },
];

/* Il campo data e ora lavora in ora LOCALE: toISOString().slice(0,16)
   perderebbe il fuso e mostrerebbe due ore in meno. */
export const isoToInput = (ts) => {
  if (!ts) return "";
  const d = new Date(ts);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
export const inputToIso = (s) => (s ? new Date(s).toISOString() : null);

/** Un prodotto nuovo nasce a mano, visibile sul CRA Store, pubblicato. */
export const MODULO_VUOTO = {
  codice: "", nome: "", categoria: "", descrizione: "", immagine: "", tags: "",
  scheda_tecnica: "", scheda_sicurezza: "",
  marchio: "", su_l2f: false, su_cra: true, attivo: true,
  cra_taglia: "normale", cra_offerta_da: "", cra_offerta_a: "", cra_offerta_prezzo: "", cra_offerta_etichetta: "",
  attrs: [], attrsExtra: {},
};

/** Il modulo di un prodotto che c'è già. */
export function moduloDi(p) {
  const attrs = [];
  const attrsExtra = {};
  for (const [k, v] of Object.entries(p.attributi ?? {})) {
    if (v != null && typeof v !== "object") attrs.push({ k, v: String(v) });
    else attrsExtra[k] = v;   // le parti annidate restano com'erano
  }
  return {
    codice: p.codice ?? "", nome: p.nome ?? "", categoria: p.categoria ?? "",
    descrizione: p.descrizione ?? "", immagine: p.immagine ?? "",
    scheda_tecnica: p.scheda_tecnica_url ?? "", scheda_sicurezza: p.scheda_sicurezza_url ?? "",
    tags: (p.tags ?? []).join(", "),
    marchio: p.marchio ?? "", su_l2f: !!p.su_l2f, su_cra: !!p.su_cra, attivo: p.attivo !== false,
    cra_taglia: MISURE.some((m) => m.v === p.cra_taglia) ? p.cra_taglia : "normale",
    cra_offerta_da: isoToInput(p.cra_offerta_da), cra_offerta_a: isoToInput(p.cra_offerta_a),
    cra_offerta_prezzo: p.cra_offerta_prezzo != null ? String(p.cra_offerta_prezzo) : "",
    cra_offerta_etichetta: p.cra_offerta_etichetta ?? "",
    attrs, attrsExtra,
  };
}

export const eL2f = (marchio) => String(marchio ?? "").trim().toUpperCase() === "L2F";

/** Le colonne del prodotto da scrivere. Il prezzo non è qui: sta altrove. */
export function campiDa(m) {
  const marchio = m.marchio.trim() || "L2F";
  return {
    codice_l2f: m.codice.trim(),
    nome: m.nome.trim(),
    reparto_cra: m.categoria || null,
    marchio,
    // il database rifiuta il sito L2F per un marchio che non è L2F: lo si spegne prima
    su_l2f: eL2f(marchio) && m.su_l2f,
    su_cra: m.su_cra,
    attivo: m.attivo,
    cra_taglia: MISURE.some((x) => x.v === m.cra_taglia) ? m.cra_taglia : "normale",
    cra_offerta_da: inputToIso(m.cra_offerta_da),
    cra_offerta_a: inputToIso(m.cra_offerta_a),
    cra_offerta_prezzo: m.cra_offerta_a && m.cra_offerta_prezzo !== "" ? leggiPrezzo(m.cra_offerta_prezzo) : null,
    cra_offerta_etichetta: m.cra_offerta_etichetta.trim() || null,
    descrizione: m.descrizione.trim() || null,
    immagine: m.immagine || null,
    scheda_tecnica_url: m.scheda_tecnica || null,
    scheda_sicurezza_url: m.scheda_sicurezza || null,
    tags: m.tags.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean),
    attributi: {
      ...m.attrsExtra,
      ...Object.fromEntries(m.attrs.filter((r) => r.k.trim() && String(r.v).trim())
        .map((r) => [r.k.trim().toLowerCase(), String(r.v).trim()])),
    },
  };
}

/** Solo le colonne che il modulo ha cambiato rispetto a com'era: il catalogo
 *  è dei due siti, e riscrivere tutto toccherebbe anche quello che nessuno ha
 *  guardato (date al secondo, caratteristiche scritte dall'altro sito). */
export function campiCambiati(m, prima) {
  const ora = campiDa(m);
  const era = campiDa(prima);
  return Object.fromEntries(Object.entries(ora).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(era[k])));
}

/** Cosa non va nel modulo, in parole, o null. `fineDiPrima` è la fine
 *  dell'offerta già salvata: un'offerta scaduta lasciata com'era non deve
 *  impedire di correggere il nome. */
export function problemaDel(m, { fineDiPrima = null, adesso = Date.now() } = {}) {
  if (!m.codice.trim()) return "Manca il codice.";
  if (!m.nome.trim()) return "Manca il nome.";
  if (!m.marchio.trim()) return "Manca il marchio.";
  const da = m.cra_offerta_da ? new Date(m.cra_offerta_da).getTime() : null;
  const a = m.cra_offerta_a ? new Date(m.cra_offerta_a).getTime() : null;
  const prima = fineDiPrima ? new Date(inputToIso(isoToInput(fineDiPrima))).getTime() : null;
  if (a && a <= adesso && a !== prima) return "L'offerta finirebbe nel passato: correggi la data di fine, oppure togli l'offerta.";
  if (da && a && a <= da) return "L'offerta finisce prima di cominciare: controlla le due date.";
  if (m.cra_offerta_prezzo !== "" && !a) return "Al prezzo in offerta manca la data di fine.";
  if (m.cra_offerta_prezzo !== "" && Number.isNaN(leggiPrezzo(m.cra_offerta_prezzo))) return "Il prezzo in offerta non è valido: scrivilo come 12,50.";
  return null;
}

/** L'identificativo di una categoria di clienti: «Clienti VIP» → «clienti-vip». */
export const idDaNome = (s) => String(s ?? "").toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** I contenitori dei prezzi che non tornano: non si vedono più da nessuna
 *  parte, ma continuano a decidere i prezzi che vedono i clienti. */
export function anomalieContenitori(listini, categorieCli) {
  const out = [];
  const perCat = new Map();
  for (const l of listini ?? []) {
    if (!(l.categorie ?? []).length && !(l.officine ?? []).length) out.push(`«${l.nome}» non è collegato a nessuna categoria: questi prezzi non li vede nessuno.`);
    for (const c of l.categorie ?? []) perCat.set(c, [...(perCat.get(c) ?? []), l.nome]);
  }
  for (const [c, nomi] of perCat) {
    if (nomi.length > 1) {
      const nome = (categorieCli ?? []).find((x) => x.id === c)?.nome ?? c;
      out.push(`La categoria ${nome} ha ${nomi.length} contenitori di prezzi (${nomi.join(", ")}): si applica quello con la priorità più alta.`);
    }
  }
  return out;
}
