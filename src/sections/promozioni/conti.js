/* Testi e numeri dell'immagine: niente pagina e niente disegno qui dentro. */
import { parsePrezzo } from "../../lib/numeri.js";
import { campagnaDi, scrittaDi } from "./campagne.js";

/** Un prezzo scritto a mano → { intero: "1.290", decimali: "90" } o null. */
export function pezziPrezzo(v) {
  /* «1.290» qui è milleduecentonovanta: parsePrezzo, senza virgola, leggerebbe 1,29 */
  const n = typeof v === "number" ? v : parsePrezzo(/^\s*\d{1,3}(\.\d{3})+\s*€?\s*$/.test(v ?? "") ? v.replaceAll(".", "") : v);
  if (n == null || !Number.isFinite(n) || n <= 0) return null;
  const [i, d] = n.toFixed(2).split(".");
  return { intero: i.replace(/\B(?=(\d{3})+$)/g, "."), decimali: d === "00" ? "" : d, numero: Number(n.toFixed(2)) };
}
export const prezzoScritto = (v) => { const p = pezziPrezzo(v); return p ? `${p.intero}${p.decimali ? "," + p.decimali : ""} €` : ""; };

/** «2027-01-31» → «31 gennaio 2027». */
export function giornoScritto(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? ""); if (!m) return "";
  return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
}

/** Il giorno (di qui, non di Londra) di un istante, come lo vuole una casella data. */
export function giornoDi(istante) {
  if (!istante) return ""; const d = new Date(istante); if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
/** Una promozione vale dal primo minuto del primo giorno all'ultimo dell'ultimo. */
export const inizioGiorno = (iso) => (iso ? new Date(`${iso}T00:00:00`).toISOString() : null);
export const fineGiorno = (iso) => (iso ? new Date(`${iso}T23:59:59`).toISOString() : null);

/* I tre modi di farsela preparare da ChatGPT. Le stesse chiavi stanno in
   supabase/functions/crea-immagine-promo (MODI). */
export const MODI = [
  { id: "abbellita", nome: "Abbellisci la standard", nota: "Uguale alla tua, ma rifinita", breve: "Abbellita" },
  { id: "sfondo", nome: "Cambia solo lo sfondo", nota: "Scritte, prezzo e prodotto restano dove sono", breve: "Altro sfondo" },
  { id: "libera", nome: "Inventa tutto", nota: "Una scena a sorpresa, diversa ogni volta", breve: "Inventata" },
];
/** Al posto del numero di un disegno: si è scelta l'immagine standard. */
export const STANDARD = "standard";
/** Il nome di ogni proposta; dalla seconda dello stesso modo, col numero. */
export function nomiDi(proposte) {
  const conta = {};
  return proposte.map((x) => { const n = MODI.find((m) => m.id === x.modo)?.breve ?? "ChatGPT"; conta[n] = (conta[n] ?? 0) + 1; return conta[n] > 1 ? `${n} ${conta[n]}` : n; });
}

export const VUOTO = {
  campagna: "mese", etichetta: "", articolo: "", prodotto_id: null, foto_catalogo: null, foto: null,
  titolo: "", descrizione: "", modo: "prezzo", prezzo: "", prima: "", unita: "al pezzo", iva: true, richiamo: "", scade: "",
  marchi: [], formato: "sito", stile: "sorpresa", indicazioni: "", dettagli: "",
  /* per ogni forma: le proposte arrivate, e quale si sta guardando (un disegno o la standard) */
  proposte: {}, scelte: {},
};
export const etichettaDi = (d) => (d.etichetta || scrittaDi(campagnaDi(d.campagna))).trim();

/** Da dove si parte: quello che c'era sull'immagine, o quello già scritto nella
 *  scheda. Una foto caricata a mano nella scheda diventa la foto del prodotto. */
export function partenza(form) {
  const l = form?.locandina ?? {}, sua = !form?.locandina && /^immagini\/[\w-]+\.(jpe?g|png|webp)$/i.test(form?.immagine ?? "") ? form.immagine : null;
  return { ...VUOTO, ...l, foto: l.foto ?? sua,
    titolo: form?.titolo || l.titolo || "", descrizione: form?.descrizione || l.descrizione || "",
    prezzo: form?.prezzo || l.prezzo || "", scade: form?.valida_a || l.scade || "" };
}

const pulito = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
/** Quello che va scritto sull'immagine: o il prezzo o la frase grande, mai tutti e due. */
export function testiDi(d) {
  const prezzo = d.modo === "prezzo" ? prezzoScritto(d.prezzo) : "";
  return { scritta: pulito(etichettaDi(d)), titolo: pulito(d.titolo), descrizione: pulito(d.descrizione), prezzo, prima: prezzo ? prezzoScritto(d.prima) : "",
    unita: prezzo ? pulito(d.unita) : "", iva: !!prezzo && !!d.iva, richiamo: d.modo === "frase" ? pulito(d.richiamo) : "", scade: d.scade || "" };
}
/** Un disegno vale finché vale quello che c'è scritto: se cambia una di queste cose va rifatto. */
export const chiaveDi = (d) => JSON.stringify([d.campagna, testiDi(d), d.foto ?? d.prodotto_id ?? null]);

/** Dalla riga di un disegno fatto un altro giorno a tutto quello che serve per riaprirlo. */
export function daRiga(x) {
  const t = x.dati ?? {}, c = campagnaDi(x.campagna), d = { ...VUOTO, campagna: x.campagna, formato: x.formato, etichetta: t.scritta === scrittaDi(c) ? "" : t.scritta ?? "",
    modo: t.richiamo && !t.prezzo ? "frase" : "prezzo", prezzo: (t.prezzo ?? "").replace(/\s*€$/, ""), prima: (t.prima ?? "").replace(/\s*€$/, ""), unita: t.prezzo ? t.unita ?? "" : VUOTO.unita, iva: t.prezzo ? !!t.iva : true };
  for (const k of ["titolo", "descrizione", "richiamo", "scade", "articolo", "indicazioni", "dettagli", "stile", "marchi", "foto", "prodotto_id", "foto_catalogo"]) if (t[k] != null) d[k] = t[k];
  return { ...d, proposte: { [x.formato]: [{ id: x.id, via: x.percorso, modo: t.modo ?? null, chiave: chiaveDi(d) }] }, scelte: { [x.formato]: x.id } };
}

/** Il disegno che si sta guardando in una forma, se dice ancora le cose giuste. */
export function buona(d, formato = d.formato) {
  const x = (d.proposte?.[formato] ?? []).find((y) => y.id === d.scelte?.[formato]);
  return x && x.chiave === chiaveDi(d) ? x : null;
}

/** Quello che si salva con la scheda: di ogni forma resta solo il disegno scelto. */
export function daSalvare(d) {
  const proposte = {}, scelte = {};
  for (const f of Object.keys(d.proposte ?? {})) { const x = buona(d, f); if (x) { proposte[f] = [x]; scelte[f] = x.id; } }
  return { ...d, titolo: d.titolo.trim(), descrizione: d.descrizione.trim(), proposte, scelte };
}

/** Le differenze fra la scheda e quello che c'è scritto sull'immagine: un prezzo
 *  cambiato solo da una parte è un guaio con il cliente. */
export function differenze(form) {
  const l = form?.locandina; if (!l || !form.immagine) return [];
  const t = testiDi({ ...VUOTO, ...l }), no = [];
  if (t.prezzo && t.prezzo !== prezzoScritto(form.prezzo)) no.push(`il prezzo ${t.prezzo}`);
  if (t.scade && t.scade !== (form.valida_a || "")) no.push(`la scadenza ${giornoScritto(t.scade)}`);
  if (t.titolo && t.titolo !== pulito(form.titolo)) no.push(`il titolo «${t.titolo}»`);
  return no;
}
