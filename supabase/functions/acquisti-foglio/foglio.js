/* Lettura e scrittura delle schede «acq_…» del foglio Google «Listini L2F e acquisti».
   Qui niente rete né database: solo «celle del foglio → dati» e ritorno. Lo usa la edge
   function (Deno) e lo provano i test in Node, quindi è JavaScript semplice. */

/* Il titolo di una colonna di prezzo è «<tipo> €/L» oppure «<tipo> €/pz».
   Il tipo, tolti spazi e simboli, dice la voce di costo del comparatore. */
const VOCI = {
  listino: "listino",
  netto: "netto",
  nettobase: "netto_base",
  netto101: "netto_10p1",
  netto10p1: "netto_10p1",
  giacenzafinito: "giacenza_finito",
};

/* Colonne che il foglio ha ma il comparatore non legge (descrizioni e colonne scritte dal sito). */
const DESCRITTIVE = new Set(["olio", "sae", "confezione", "acquisto", "vendita", "margine", "magazzino", "note"]);

/* Le colonne che scrive il sito, in quest'ordine, in fondo alla scheda. */
export const COLONNE_SITO = ["Acquisto €/pz", "Vendita €/pz", "Margine %", "Magazzino"];

const semplice = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "");

/** «Listino €/L» → { voce: "listino", unita: "litro" }; null se non è una colonna di prezzo. */
export function colonnaPrezzo(titolo) {
  const t = String(titolo ?? "").trim();
  const m = t.match(/€\s*\/\s*([a-zà]+)\.?\s*$/i);
  const base = semplice(m ? t.slice(0, m.index) : t);
  const voce = VOCI[base];
  if (!voce) return null;
  let unita = null;
  if (m) {
    const u = m[1].toLowerCase();
    if (["l", "lt", "litro", "litri"].includes(u)) unita = "litro";
    else if (["pz", "pezzo", "pezzi", "conf", "confezione"].includes(u)) unita = "pezzo";
  }
  return { voce, unita };
}

/** Numero da una cella: 7.25, "7,25", "1.234,50", "€ 7,25". null se vuota; NaN se illeggibile. */
export function numeroCella(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return v;
  let s = String(v).replace(/€/g, "").replace(/\s+/g, "").trim();
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

/** Data da una cella: numero di serie di Sheets, «gg/mm/aaaa» o «aaaa-mm-gg». null se vuota; "?" se illeggibile. */
export function dataCella(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number" && Number.isFinite(v)) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return valida(`${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`);
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return valida(s);
  return "?";
}
function valida(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso ? "?" : iso;
}

/** Codice da una cella: i numeri restano interi («104024», non «104024.0»). */
export function codiceCella(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(v);
  return String(v).trim();
}

/** Una scheda letta (matrice di celle, prima riga = titoli) → righe pronte da confrontare. */
export function leggiScheda(celle) {
  const titoli = (celle?.[0] ?? []).map((t) => String(t ?? "").trim());
  const colonne = { codice: -1, validoDal: -1, litri: -1, prezzi: [] };
  const ignorate = [];
  const problemi = [];
  titoli.forEach((t, i) => {
    const s = semplice(t);
    if (!s) return;
    if (s === "codice") colonne.codice = i;
    else if (s === "validodal") colonne.validoDal = i;
    else if (s === "litri") colonne.litri = i;
    else {
      const p = colonnaPrezzo(t);
      if (p) {
        if (!p.unita) problemi.push(`La colonna «${t}» non indica se il prezzo è al litro o a confezione: viene letta al litro.`);
        colonne.prezzi.push({ indice: i, titolo: t, voce: p.voce, unita: p.unita ?? "litro" });
      } else if (![...DESCRITTIVE].some((d) => s.startsWith(d))) ignorate.push(t);
    }
  });
  if (colonne.codice < 0) {
    problemi.push("Manca la colonna «Codice».");
    return { colonne, ignorate, problemi, righe: [] };
  }
  const righe = [];
  for (let r = 1; r < (celle?.length ?? 0); r++) {
    const riga = celle[r] ?? [];
    const codice = codiceCella(riga[colonne.codice]);
    if (!codice) continue;
    const voce = { riga: r + 1, codice, prezzi: {}, validoDal: null, problemi: [] };
    for (const c of colonne.prezzi) {
      const n = numeroCella(riga[c.indice]);
      if (n === null) continue;
      if (Number.isNaN(n) || n < 0) { voce.problemi.push(`«${c.titolo}»: prezzo non valido`); continue; }
      voce.prezzi[c.voce] = { valore: n, unita: c.unita };
    }
    if (colonne.validoDal >= 0) {
      const d = dataCella(riga[colonne.validoDal]);
      if (d === "?") voce.problemi.push("«Valido dal»: data non valida");
      else voce.validoDal = d;
    }
    righe.push(voce);
  }
  return { colonne, ignorate, problemi, righe };
}

/** Lettere di colonna: 0 → A, 25 → Z, 26 → AA. */
export function lettera(indice) {
  let n = indice + 1;
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** Dove vanno le colonne del sito: quelle già presenti si riusano, le altre si aggiungono in fondo. */
export function posizioniColonneSito(titoli) {
  const pulito = titoli.map((t) => semplice(t));
  let prossima = titoli.reduce((ultima, t, i) => (String(t ?? "").trim() ? i : ultima), -1) + 1;
  const pos = {};
  for (const nome of COLONNE_SITO) {
    const i = pulito.indexOf(semplice(nome));
    pos[nome] = i >= 0 ? i : prossima++;
  }
  return pos;
}

/** La formula del margine di una riga: vuota se manca l'acquisto o la vendita. Senza separatori
    di argomento, così vale con qualsiasi impostazione della lingua del foglio. */
export function formulaMargine(riga, colAcquisto, colVendita) {
  const a = `${lettera(colAcquisto)}${riga}`;
  const v = `${lettera(colVendita)}${riga}`;
  return `=IFERROR((${v}-${a})/${v}/(${a}>0))`;
}

/** Gli intervalli di righe consecutive (1-based) da colorare, per fare poche richieste. */
export function intervalli(righe) {
  const ordinate = [...new Set(righe)].sort((a, b) => a - b);
  const out = [];
  for (const r of ordinate) {
    const ultimo = out[out.length - 1];
    if (ultimo && r === ultimo[1] + 1) ultimo[1] = r;
    else out.push([r, r]);
  }
  return out;
}
