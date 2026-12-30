/* I conti di «Andamento», senza React: si provano da soli. */
import { MESI, MESI_CORTI } from "./leggi.js";
import { trovaClienti } from "../../lib/trovaClienti.js";

const interi = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 0, useGrouping: "always" });
const centesimi = new Intl.NumberFormat("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
const unDecimale = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1 });

export const conta = (n) => interi.format(Number(n) || 0);
/* Lo spazio prima di € è di quelli che non vanno a capo. */
export const euro = (n) => `${interi.format(Math.round(Number(n) || 0) || 0)}\u00a0€`;
export const euroPreciso = (n) => `${centesimi.format(Number(n) || 0)}\u00a0€`;
/** Per le righe del grafico: 12.500 → «12,5 mila», 1.200.000 → «1,2 mln». */
export function euroCorto(n) {
  const a = Math.abs(n);
  if (a >= 1e6) return `${unDecimale.format(n / 1e6)} mln`;
  if (a >= 1e4) return `${unDecimale.format(n / 1e3)} mila`;
  return interi.format(n);
}

/** Quanto è cambiato. `null` se non c'è un confronto; «nuovo» se prima era zero. */
export function variazione(ora, prima, daZero = "nuovo") {
  if (prima == null) return null;
  const o = Number(ora) || 0, p = Number(prima) || 0, euroDi = o - p;
  if (p <= 0) return { verso: o > 0 ? "su" : "pari", quota: null, euro: euroDi, testo: o > 0 ? daZero : "—" };
  const quota = euroDi / p;
  const tondo = Math.abs(quota) >= 9.995 ? "oltre 10 volte" : `${quota > 0 ? "+" : quota < 0 ? "−" : ""}${unDecimale.format(Math.abs(quota * 100))}%`;
  return { verso: Math.abs(quota) < 0.0005 ? "pari" : quota > 0 ? "su" : "giu", quota, euro: euroDi, testo: Math.abs(quota) < 0.0005 ? "uguale" : tondo };
}

/** [1,2,3] → «gennaio–marzo»; [1,2,5] → «gennaio–febbraio, maggio»; [0] → «tutto l'anno». */
export function nomeMesi(mesi) {
  if (!mesi?.length) return "";
  if (mesi.includes(0) || mesi.length === 12) return "tutto l'anno";
  const pezzi = [];
  for (const m of [...mesi].sort((a, b) => a - b)) {
    const u = pezzi[pezzi.length - 1];
    if (u && m === u[1] + 1) u[1] = m; else pezzi.push([m, m]);
  }
  const n = (m) => MESI[m - 1].toLowerCase();
  return pezzi.map(([a, b]) => (a === b ? n(a) : `${n(a)}–${n(b)}`)).join(", ");
}

/** «a ottobre», ma «ad agosto». */
const adUn = (mese) => `${/^a/.test(mese) ? "ad" : "a"} ${mese}`;

/** «Rispetto a …»: con che cosa si sta confrontando. */
export const controChe = (anno, mesi) => (!mesi?.length ? "" : mesi.includes(0) || mesi.length === 12 ? `rispetto al ${anno - 1}` : `rispetto ${adUn(nomeMesi(mesi))} ${anno - 1}`);

/* ---------- un periodo: solo alcuni mesi, anche a cavallo di due anni ----------
   Un mese è un numero, 202609 = settembre 2026. `caricati` è l'elenco che dà il database:
   [{ q: 202612, fino: "2026-12-23" }], con `fino` solo nei mesi non finiti. */

const indice = (q) => Math.floor(q / 100) * 12 + (q % 100) - 1;
export const spostaMese = (q, n) => { const i = indice(q) + n; return Math.floor(i / 12) * 100 + (i % 12) + 1; };
export const quantiMesi = (da, a) => indice(a) - indice(da) + 1;
export const MASSIMO_MESI = 12;

/** I pulsanti pronti: gli ultimi 1, 2, 3, 4 o 6 mesi finiti. */
export const ULTIMI = [1, 2, 3, 4, 6];
export function ultimiMesi(caricati, n) {
  const finiti = new Set(caricati.filter((x) => !x.fino).map((x) => x.q));
  if (!finiti.size) return null;
  const a = Math.max(...finiti), da = spostaMese(a, 1 - n);
  return finiti.has(da) ? { da, a } : null;
}

/** Fin dove si può arrivare partendo da `da`. */
export const finoA = (caricati, da) => caricati.map((x) => x.q).filter((q) => q >= da && quantiMesi(da, q) <= MASSIMO_MESI);
/** Cambia il primo mese: l'ultimo resta dov'è se si può, altrimenti si sposta insieme al primo. */
export function cambiaInizio(caricati, { da, a }, nuovo) {
  const buoni = finoA(caricati, nuovo);
  if (buoni.includes(a)) return { da: nuovo, a };
  const voluto = spostaMese(nuovo, quantiMesi(da, a) - 1);
  return { da: nuovo, a: Math.max(...buoni.filter((q) => q <= voluto)) };
}

/** Che cosa si guarda e con che cosa si confronta. `contro`: «prima» = i mesi subito prima, «anno» = gli
 *  stessi mesi dell'anno prima. Un mese non finito si vede ma non entra nel confronto. */
export function periodo(caricati, { da, a, contro = "prima" }) {
  const finiti = new Set(caricati.filter((x) => !x.fino).map((x) => x.q));
  const scelti = caricati.filter((x) => x.q >= da && x.q <= a), mesi = scelti.map((x) => x.q);
  const interi = mesi.filter((q) => finiti.has(q));
  const servono = contro === "anno" ? interi.map((q) => q - 100) : interi.map((_, i) => spostaMese(da, i - interi.length));
  let ora = interi, prima = servono;
  if (contro === "anno") { ora = interi.filter((q) => finiti.has(q - 100)); prima = ora.map((q) => q - 100); }
  else if (!servono.every((q) => finiti.has(q))) prima = [];
  const si = prima.length > 0;
  return { da, a, contro, mesi, interi, servono, ora: si ? ora : null, prima: si ? prima : null, incompleti: scelti.filter((x) => x.fino).map((x) => ({ mese: x.q % 100, fino: x.fino })) };
}

/* I mesi di fila stanno insieme: [[primo, ultimo], …]. */
function blocchi(qs) {
  const pezzi = [];
  for (const q of [...(qs ?? [])].sort((x, y) => x - y)) {
    const u = pezzi[pezzi.length - 1];
    if (u && q === spostaMese(u[1], 1)) u[1] = q; else pezzi.push([q, q]);
  }
  return pezzi;
}
const nomeMese = (q) => MESI[(q % 100) - 1].toLowerCase(), annoDi = (q) => Math.floor(q / 100);
/** [202611, 202612, 202701] → «novembre 2026–gennaio 2027»; [202609, 202610] → «settembre–ottobre 2026». */
export const nomePeriodo = (qs) => blocchi(qs).map(([a, b]) => (a === b ? `${nomeMese(a)} ${annoDi(a)}` : `${nomeMese(a)}${annoDi(a) === annoDi(b) ? "" : ` ${annoDi(a)}`}–${nomeMese(b)} ${annoDi(b)}`)).join(", ");
/** Gli stessi mesi dentro una frase: «tra giugno e agosto 2026», «ad agosto 2026». */
export function quandoPeriodo(qs) {
  const pezzi = blocchi(qs);
  if (pezzi.length !== 1) return pezzi.length ? `nei mesi di ${nomePeriodo(qs)}` : "";
  const [a, b] = pezzi[0];
  return a === b ? `${adUn(nomeMese(a))} ${annoDi(a)}` : `tra ${nomeMese(a)}${annoDi(a) === annoDi(b) ? "" : ` ${annoDi(a)}`} e ${nomeMese(b)} ${annoDi(b)}`;
}

/** L'anno in cui si guarda quanto pesa un cliente: quello prima, se c'è. */
export function annoPeso(caricati, a) {
  const y = Math.floor(a / 100);
  return caricati.some((x) => Math.floor(x.q / 100) === y - 1) ? y - 1 : y;
}

/** Le righe del grafico. Contro i mesi prima: una fila sola, in ordine di tempo. Contro l'anno prima: a coppie. */
export function righePeriodo(somme, p) {
  const v = new Map(somme.map((x) => [x.q, Number(x.v) || 0]));
  const riga = (q) => ({ id: q, nome: `${MESI[(q % 100) - 1]} ${Math.floor(q / 100)}`, corto: MESI_CORTI[(q % 100) - 1] });
  if (p.contro === "anno") return p.mesi.map((q) => ({ ...riga(q), ora: v.get(q) ?? 0, prima: v.has(q - 100) || p.prima?.includes(q - 100) ? v.get(q - 100) ?? 0 : null, quandoPrima: `${MESI[(q % 100) - 1]} ${Math.floor(q / 100) - 1}` }));
  return [...(p.prima ?? []).map((q) => ({ ...riga(q), ora: null, prima: v.get(q) ?? 0 })), ...p.mesi.map((q) => ({ ...riga(q), ora: v.get(q) ?? 0, prima: null }))];
}

/** Le parole di quello che si sta guardando, uguali per l'anno e per il periodo: `d` è la risposta del database. */
export function parole(d) {
  const p = d.periodo;
  if (!p) {
    const intero = d.mesi_confronto?.length === 12 || d.mesi_confronto?.[0] === 0;
    return { quando: String(d.anno), contro: controChe(d.anno, d.mesi_confronto), erano: intero ? `nel ${d.anno - 1}` : `in ${nomeMesi(d.mesi_confronto)} ${d.anno - 1}`, manca: senzaConfronto(d.anno, d.annuale), pesa: "l'anno scorso", avviso: "" };
  }
  const prima = nomePeriodo(p.prima);
  return {
    quando: nomePeriodo(p.mesi), contro: prima && `rispetto ${adUn(prima)}`, erano: quandoPeriodo(p.prima), pesa: `nel ${d.anno_peso}`,
    manca: p.interi.length ? `Per il confronto servono i dati di ${nomePeriodo(p.servono)}, che non sono caricati.` : "Il confronto arriva quando il mese è finito.",
    avviso: p.ora && p.ora.length < p.mesi.length ? `Il confronto è solo su ${nomePeriodo(p.ora)}.` : "",
  };
}

/** Il 23/12/2026, da «2026-12-23». */
export const giornoIt = (d) => String(d ?? "").split("-").reverse().join("/");

/** «Dicembre arriva al 23/12/2026.»: i mesi caricati prima che finissero. */
export const nonFiniti = (incompleti) => (incompleti ?? []).map((i) => `${MESI[i.mese - 1]} arriva al ${giornoIt(i.fino)}.`).join(" ");

/** Perché manca il confronto. Il totale di un anno non finito contro un anno intero direbbe sempre «in calo». */
export const senzaConfronto = (anno, annuale) => (annuale && anno >= new Date().getFullYear()
  ? `Il ${anno} non è finito: per confrontarlo con il ${anno - 1} carica gli importi mese per mese.`
  : `Per il confronto servono gli stessi mesi del ${anno - 1}.`);

/* ---------- come va un cliente ---------- */

export const GRUPPI = [
  { id: "tutti", nome: "Tutti" },
  { id: "fermi", nome: "Non comprano più" },
  { id: "calo", nome: "Comprano molto meno" },
  { id: "crescita", nome: "In crescita" },
  { id: "nuovi", nome: "Nuovi" },
];

/** In un periodo si parla di quei mesi, non di com'è il cliente in generale. */
export const GRUPPI_PERIODO = [
  { id: "tutti", nome: "Tutti" },
  { id: "fermi", nome: "Non hanno comprato" },
  { id: "calo", nome: "Hanno comprato molto meno" },
  { id: "crescita", nome: "In crescita" },
  { id: "nuovi", nome: "Prima non compravano" },
];

/** «Molto meno»: almeno il 30% in meno degli stessi mesi dell'anno prima. */
const POCO = 0.7;
/** Da riprendere è solo chi, in tutto l'anno prima, ha comprato almeno questo: gli altri sono acquisti occasionali. */
export const MINIMO = 1000;

/** In che gruppo sta. `mesi`: quelli caricati nell'anno (serve a dire chi è fermo).
 *  Fermo: comprava, e negli ultimi tre mesi caricati non ha comprato niente.
 *  Senza l'anno prima (`prima_anno` manca) il minimo si guarda sull'anno stesso. */
export function gruppo(c, anno, mesi) {
  const prima = Number(c.prima) || 0, ora = Number(c.ora_c) || 0, tutto = Number(c.ora) || 0;
  const pesa = (c.prima_anno == null ? tutto : Number(c.prima_anno)) >= MINIMO;
  const aMesi = (mesi ?? []).filter((m) => m > 0);
  if (aMesi.length >= 3) {
    const soglia = anno * 100 + [...aMesi].sort((a, b) => b - a)[2];
    if ((prima > 0 || tutto > 0) && (c.ultimo ?? 0) < soglia) return pesa ? "fermi" : null;
  } else if (c.prima != null && prima > 0 && tutto <= 0) return pesa ? "fermi" : null;
  if (c.prima == null) return null;
  if (prima <= 0) return ora > 0 ? "nuovi" : null;
  if (ora <= prima * POCO) return pesa ? "calo" : null;
  if (ora > prima * 1.1) return "crescita";
  return null;
}

/** Lo stesso, ma guardando solo il periodo scelto e quello con cui si confronta. */
export function gruppoPeriodo(c) {
  if (c.prima == null) return null;
  const prima = Number(c.prima) || 0, ora = Number(c.ora_c) || 0, pesa = (Number(c.peso) || 0) >= MINIMO;
  if (prima <= 0) return ora > 0 ? "nuovi" : null;
  if (ora <= prima * POCO) return !pesa ? null : (Number(c.ora) || 0) <= 0 ? "fermi" : "calo";
  return ora > prima * 1.1 ? "crescita" : null;
}

/** L'elenco con il gruppo di ognuno. Un mese non finito non conta: chi non ha ancora comprato può farlo. */
export function conGruppo(lista, { anno, mesi, incompleti, periodo: p }) {
  if (p) return (lista ?? []).map((c) => ({ ...c, gruppo: gruppoPeriodo(c) }));
  const aMeta = new Set((incompleti ?? []).map((i) => i.mese));
  const caricati = (mesi ?? []).filter((m) => m.ora != null && !aMeta.has(m.m)).map((m) => m.m);
  return (lista ?? []).map((c) => ({ ...c, gruppo: gruppo(c, anno, caricati) }));
}

/** I clienti da riprendere: quanti sono e quanto manca rispetto agli stessi mesi dell'anno prima. */
export function daRiprendere(clienti) {
  const somma = (id) => {
    const suoi = clienti.filter((c) => c.gruppo === id);
    return { quanti: suoi.length, manca: suoi.reduce((s, c) => s + Math.max(0, (Number(c.prima) || 0) - (Number(c.ora_c) || 0)), 0) };
  };
  return { fermi: somma("fermi"), calo: somma("calo") };
}

/** Come sta andando un cliente nell'ultimo anno caricato, dalla sua scheda. */
export function comeVa(scheda, anni) {
  const anno = Math.max(...Object.keys(scheda?.confronti ?? {}).map(Number));
  if (!Number.isFinite(anno)) return null;
  const k = scheda.confronti[anno], di = (n) => anni.find((x) => x.anno === n);
  const c = {
    anno, mesi: k.ora, ora: di(anno)?.totale ?? 0, ora_c: sommaMesi(di(anno), k.ora) ?? 0,
    prima: k.prima ? sommaMesi(di(anno - 1), k.prima) ?? 0 : null,
    prima_anno: scheda.confronti[anno - 1] ? di(anno - 1)?.totale ?? 0 : null,
    ultimo: Math.max(0, ...anni.flatMap((x) => Object.entries(x.mesi).filter(([, v]) => v > 0).map(([m]) => x.anno * 100 + Number(m)))) || null,
  };
  return { ...c, gruppo: gruppo(c, anno, k.ora) };
}

/** 202608 → «agosto 2026». */
export const meseAnno = (n) => (n ? `${MESI[(n % 100) - 1].toLowerCase()} ${Math.floor(n / 100)}` : "");

/** Chi perde e chi guadagna di più, in euro. */
export function classifica(clienti, quanti = 5) {
  const con = clienti.filter((c) => c.prima != null).map((c) => ({ ...c, diff: (Number(c.ora_c) || 0) - (Number(c.prima) || 0) }));
  return {
    giu: con.filter((c) => c.diff < 0).sort((a, b) => a.diff - b.diff).slice(0, quanti),
    su: con.filter((c) => c.diff > 0).sort((a, b) => b.diff - a.diff).slice(0, quanti),
  };
}

const COME = (c) => ({ nome: c.nome, codici: [c.codice, ...(c.vecchi ?? [])], citta: [c.citta, ...(c.agenti ?? [])].filter(Boolean).join(" ") });
/** Per nome, numero, città o rappresentante. Chi gli somiglia si propone solo se nessuno è scritto così. */
export function cerca(clienti, testo) {
  const r = trovaClienti(clienti, testo, COME);
  return r.esatti ? r.lista.slice(0, r.esatti) : r.lista;
}

/** Le tacche dell'asse: da zero a un numero tondo sopra il massimo. */
export function tacche(massimo) {
  if (!(massimo > 0)) return [0];
  const grezzo = massimo / 3, base = 10 ** Math.floor(Math.log10(grezzo));
  const passo = [1, 2, 2.5, 5, 10].map((k) => k * base).find((p) => p >= grezzo * 0.999);
  const out = [0];
  while (out[out.length - 1] < massimo * 0.999) out.push(out[out.length - 1] + passo);
  return out;
}

/** La scheda di un cliente: i suoi valori raccolti per anno. */
export function perAnno(valori) {
  const anni = new Map();
  for (const [voce, anno, mese, filiale, importo] of valori) {
    const a = anni.get(anno) ?? { anno, mesi: {}, intero: null, totale: 0, preventivi: null, obiettivo: null, filiali: new Map() };
    const v = Number(importo) || 0;
    if (voce === "fatturato") {
      a.totale += v;
      if (mese) a.mesi[mese] = (a.mesi[mese] ?? 0) + v; else a.intero = (a.intero ?? 0) + v;
      if (filiale) a.filiali.set(filiale, (a.filiali.get(filiale) ?? 0) + v);
    } else a[voce] = (a[voce] ?? 0) + v;
    anni.set(anno, a);
  }
  return [...anni.values()].sort((x, y) => y.anno - x.anno);
}

/** La scheda di un cliente, guardando solo un periodo. `peso`: quanto ha comprato in tutto l'anno di riferimento. */
export function clientePeriodo(valori, p, anno_peso) {
  const mesi = new Map(), filiali = new Map(), altro = { preventivi: null, obiettivo: null }; let peso = 0;
  const dentro = new Set(p.mesi);
  for (const [voce, anno, mese, filiale, importo] of valori ?? []) {
    const q = anno * 100 + mese, v = Number(importo) || 0;
    if (voce !== "fatturato") { if (dentro.has(q)) altro[voce] = (altro[voce] ?? 0) + v; continue; }
    if (anno === anno_peso) peso += v;
    if (mese) mesi.set(q, (mesi.get(q) ?? 0) + v);
    if (dentro.has(q) && filiale) filiali.set(filiale, (filiali.get(filiale) ?? 0) + v);
  }
  const somma = (qs) => (qs ? qs.reduce((s, q) => s + (mesi.get(q) ?? 0), 0) : null);
  const ultimo = Math.max(0, ...[...mesi].filter(([, v]) => v > 0).map(([q]) => q)) || null;
  const c = { ora: somma(p.mesi), ora_c: somma(p.ora) ?? 0, prima: somma(p.prima), peso, ultimo };
  return { ...c, ...altro, gruppo: gruppoPeriodo(c), filiali, mesi: [...mesi].map(([q, v]) => ({ q, v })) };
}

export const sommaMesi = (a, mesi) => (!a || !mesi ? null : mesi.reduce((s, m) => s + (m ? a.mesi[m] ?? 0 : a.intero ?? 0), 0));

export const giorno = (d) => (d ? new Date(d).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" }) : "");
export const giornoOra = (d) => (d ? new Date(d).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");
export const ora = (d) => new Date(d).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });

/** Una password facile da dettare: niente lettere che si confondono (l, 1, O, 0). */
export function passwordNuova() {
  const lettere = "abcdefghijkmnpqrstuvwxyz23456789";
  const n = crypto.getRandomValues(new Uint8Array(12));
  return [...n].map((x) => lettere[x % 32]).join("").replace(/(.{4})(.{4})(.{4})/, "$1-$2-$3");
}
