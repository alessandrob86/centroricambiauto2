/* Dal file o dal testo incollato alle righe da caricare.

   Tre passi, tutti senza React e senza database (si provano da soli):
     griglia   — testo, CSV o Excel → righe e colonne
     capisci   — quale colonna è cosa: è solo una proposta, chi carica la corregge
     trasforma — righe [codice, nome, zona, anno, mese, importo], più quello che
                 è stato lasciato fuori e perché

   Niente si scarta in silenzio: una riga con un importo che non entra finisce
   in `saltate`, con il motivo. */

export const MESI = ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"];
export const MESI_CORTI = MESI.map((m) => m.slice(0, 3));
const TRE = MESI_CORTI.map((m) => m.toLowerCase());

export const RUOLI = [
  { id: "ignora", nome: "Non serve" },
  { id: "codice", nome: "Codice cliente" },
  { id: "nome", nome: "Nome cliente" },
  { id: "filiale", nome: "Filiale" },
  { id: "importo", nome: "Importo" },
  { id: "data", nome: "Data" },
  { id: "mese", nome: "Mese" },
  { id: "anno", nome: "Anno" },
  { id: "periodo", nome: "Importi di un mese o di un anno" },
];

const testo = (v) => (v == null ? "" : v instanceof Date ? "" : String(v).replace(/[\u00a0\u202f]/g, " ").trim());
const piatto = (v) => testo(v).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
const annoBuono = (n) => Number.isInteger(n) && n >= 2000 && n <= 2100;
const vuota = (v) => v == null || (typeof v === "string" && !v.trim());

/* ------------------------------------------------------------------ griglia */

/* Un CSV vero: virgolette, separatori e a capo dentro le virgolette. */
function dividi(t, sep) {
  const righe = [];
  let riga = [], campo = "", dentro = false;
  for (let i = 0; i < t.length; i += 1) {
    const c = t[i];
    if (dentro) {
      if (c === '"' && t[i + 1] === '"') { campo += '"'; i += 1; } else if (c === '"') dentro = false; else campo += c;
    } else if (c === '"' && !campo.trim()) { dentro = true; campo = ""; }
    else if (c === sep) { riga.push(campo); campo = ""; }
    else if (c === "\n") { riga.push(campo); righe.push(riga); riga = []; campo = ""; }
    else if (c !== "\r") campo += c;
  }
  if (campo || riga.length) { riga.push(campo); righe.push(riga); }
  return righe;
}

/* Le celle copiate da Excel hanno la tabulazione, i CSV italiani il punto e virgola.
   Vale il separatore che dà più spesso lo stesso numero di colonne. */
function separatore(t) {
  const righe = t.split(/\r\n|\r|\n/).filter((r) => r.trim()).slice(0, 40);
  if (!righe.length) return null;
  if (righe.filter((r) => r.includes("\t")).length >= righe.length / 2) return "\t";
  let meglio = null, voto = 0;
  // «100,50» in fondo alla riga: quella virgola è dei decimali, non divide niente
  const soloDecimali = righe.filter((r) => /^[^,"]*(\d,\d{1,2}(?!\d)[^,"]*)+$/.test(r)).length >= righe.length / 2;
  for (const sep of soloDecimali ? [";", "|"] : [";", "|", ","]) {
    const quante = righe.map((r) => dividi(r, sep)[0]?.length ?? 1);
    const conta = new Map();
    for (const q of quante) if (q > 1) conta.set(q, (conta.get(q) ?? 0) + 1);
    const v = Math.max(0, ...conta.values()) * (sep === "," ? 0.6 : 1);   // la virgola di solito sta nei numeri
    if (v > voto) { voto = v; meglio = sep; }
  }
  return voto >= righe.length * 0.4 ? meglio : null;
}

const pulisci = (righe) => {
  const piene = righe.filter((r) => r.some((c) => !vuota(c)));
  const larga = Math.max(0, ...piene.map((r) => r.length));
  let ultima = -1;
  for (let c = 0; c < larga; c += 1) if (piene.some((r) => !vuota(r[c]))) ultima = c;
  return piene.map((r) => Array.from({ length: ultima + 1 }, (_, c) => (typeof r[c] === "string" ? testo(r[c]) : r[c] ?? null)));
};

export function grigliaDaTesto(t) {
  const s = String(t ?? "").replace(/^\ufeff/, "");
  const sep = separatore(s);
  if (sep) return pulisci(dividi(s.replace(/\r\n?/g, "\n"), sep));
  // Niente separatore: una stampa incolonnata. Due spazi di fila dividono le colonne.
  const righe = s.split(/\r\n|\r|\n/).map((r) => r.trim()).filter(Boolean);
  const larghe = righe.map((r) => r.split(/\s{2,}/));
  if (larghe.filter((r) => r.length > 1).length >= righe.length / 2) return pulisci(larghe);
  // Uno spazio solo: «012345 ALFA SRL 100,50», codice in testa e importo in coda.
  const strette = righe.map((r) => r.match(/^(\S*\d\S*)\s+(?:(.*?)\s+)?(\(?[-–]?[\d.,]+[-–)]?(?:\s*€)?)$/));
  return pulisci(strette.filter(Boolean).length >= righe.length * 0.6 ? strette.map((m, i) => (m ? [m[1], m[2] ?? null, m[3]] : [null, righe[i], null])) : larghe);
}

/* Il valore di una cella di exceljs: formule, collegamenti e testo colorato compresi. */
function cella(v) {
  if (v == null || typeof v !== "object" || v instanceof Date) return v ?? null;
  if (Array.isArray(v.richText)) return v.richText.map((x) => x.text).join("");
  if ("result" in v || "formula" in v || "sharedFormula" in v) return cella(v.result ?? null);
  if ("text" in v) return cella(v.text);
  return null;   // #N/D, #DIV/0! e simili
}

export async function fogliDaExcel(byte) {
  const modulo = await import("exceljs");
  const Excel = modulo.default ?? modulo;
  const libro = new Excel.Workbook();
  await libro.xlsx.load(byte);
  return libro.worksheets.map((f) => {
    const righe = [];
    f.eachRow({ includeEmpty: false }, (r) => {
      const celle = [];
      r.eachCell({ includeEmpty: false }, (c, i) => { celle[i - 1] = c.isMerged && c.master !== c ? null : cella(c.value); });
      righe.push(Array.from(celle, (x) => x ?? null));
    });
    return { nome: f.name, griglia: pulisci(righe) };
  }).filter((f) => f.griglia.length);
}

function decodifica(byte) {
  const b = new Uint8Array(byte);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return new TextDecoder("windows-1252").decode(b); }
}

function fogliDaPagina(t) {
  const doc = new DOMParser().parseFromString(t, "text/html");
  return [...doc.querySelectorAll("table")].map((tab, i) => ({
    nome: `Tabella ${i + 1}`,
    griglia: pulisci([...tab.rows].map((r) => [...r.cells].map((c) => c.textContent))),
  })).filter((f) => f.griglia.length > 1);
}

/** Un file qualsiasi → [{ nome, griglia }]. Conta quello che c'è dentro, non l'estensione. */
export async function fogliDaFile(file) {
  const byte = await file.arrayBuffer();
  const b = new Uint8Array(byte.slice(0, 8));
  if (!byte.byteLength) throw new Error("Il file è vuoto.");
  if (b[0] === 0x50 && b[1] === 0x4b) {
    let fogli;
    try { fogli = await fogliDaExcel(byte); } catch { throw new Error("Non riesco ad aprire questo file Excel. Prova a copiare le celle e a incollarle qui."); }
    if (!fogli.length) throw new Error("In questo file Excel non c'è niente.");
    return fogli;
  }
  if (b[0] === 0xd0 && b[1] === 0xcf) {
    throw new Error("È un file Excel vecchio (.xls) o protetto da password. Aprilo e salvalo come .xlsx, oppure copia le celle e incollale qui.");
  }
  if (b[0] === 0x25 && b[1] === 0x50) throw new Error("È un PDF: serve il file Excel o CSV, oppure il testo incollato.");
  const t = decodifica(byte);
  if (/^\s*(<!doctype|<html|<table|<meta)/i.test(t)) {
    const fogli = fogliDaPagina(t);
    if (fogli.length) return fogli;
  }
  const griglia = grigliaDaTesto(t);
  if (!griglia.length) throw new Error("In questo file non c'è niente da leggere.");
  return [{ nome: file.name, griglia }];
}

/* ------------------------------------------------------------------ numeri, date, periodi */

/* Come sono scritti i numeri di una colonna: «it» 1.234,56 — «en» 1,234.56. */
export function scrittura(valori) {
  let it = 0, en = 0;
  for (const v of valori) {
    if (typeof v === "number") continue;
    const s = testo(v).replace(/[^\d.,]/g, "");
    if (/,\d{1,2}$/.test(s) || /\.\d{3},/.test(s)) it += 1;
    else if (/\.\d{1,2}$/.test(s) || /,\d{3}\./.test(s)) en += 1;
  }
  return en > it ? "en" : "it";
}

/** Un importo → numero, null se la cella è vuota, NaN se non si capisce.
 *  Il meno può stare davanti, in fondo (come nelle stampe del gestionale) o essere una parentesi. */
export function numero(v, come = "it") {
  if (typeof v === "number") return Number.isFinite(v) ? v : NaN;
  if (v instanceof Date) return NaN;
  let s = testo(v).replace(/€|eur(o)?\b|['’\s]/gi, "");
  if (!s || /^[-–—]+$/.test(s)) return null;
  let segno = 1;
  if (/^\(.*\)$/.test(s)) { segno = -1; s = s.slice(1, -1); }
  if (/^[-–−+]/.test(s)) { if (s[0] !== "+") segno = -segno; s = s.slice(1); }
  else if (/[-–−]$/.test(s)) { segno = -segno; s = s.slice(0, -1); }
  if (!/^\d[\d.,]*$|^[.,]\d+$/.test(s)) return NaN;
  const [migliaia, decimali] = come === "en" ? [",", "."] : [".", ","];
  if (s.includes(decimali)) {
    // tutti e due i segni, ma al contrario di come è scritta la colonna: vale l'ultimo
    if (s.includes(migliaia) && s.lastIndexOf(migliaia) > s.lastIndexOf(decimali)) return numero(s, come === "en" ? "it" : "en") * segno;
    if (s.split(decimali).length > 2) {
      if (!new RegExp(`^\\d{1,3}(\\${decimali}\\d{3})+$`).test(s)) return NaN;
      return segno * Number(s.split(decimali).join(""));
    }
    s = s.split(migliaia).join("").replace(decimali, ".");
  } else if (s.includes(migliaia)) {
    const gruppi = new RegExp(`^\\d{1,3}(\\${migliaia}\\d{3})+$`).test(s);
    if (gruppi) s = s.split(migliaia).join("");
    else if (s.split(migliaia).length === 2) s = s.replace(migliaia, ".");
    else return NaN;
  }
  const n = Number(s);
  return Number.isFinite(n) ? segno * n : NaN;
}

const giorno = (a, m, g) => {
  const d = new Date(Date.UTC(a, m - 1, g));
  return annoBuono(a) && d.getUTCMonth() === m - 1 && d.getUTCDate() === g ? { anno: a, mese: m } : null;
};
const duemila = (a) => (a < 100 ? 2000 + a : a);

/** Una data in tutte le scritture che capitano → { anno, mese } o null. */
export function data(v) {
  if (v instanceof Date) return Number.isNaN(+v) ? null : giorno(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
  if (typeof v === "number" && v > 36500 && v < 73500) {   // il numero con cui Excel conta i giorni
    const d = new Date(Math.round((Math.floor(v) - 25569) * 86400000));
    return giorno(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  const s = testo(v).replace(/[T ]\d{1,2}[:.]\d{2}.*$/, "");
  let m = s.match(/^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4}|\d{2})$/);
  if (m) return giorno(duemila(+m[3]), +m[2], +m[1]);
  m = s.match(/^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/) ?? s.match(/^(20\d{2})(\d{2})(\d{2})$/);
  if (m) return giorno(+m[1], +m[2], +m[3]);
  m = s.match(/^1(\d{2})(\d{2})(\d{2})$/);   // il gestionale scrive il secolo con una cifra: 1251231
  if (m) return giorno(2000 + +m[1], +m[2], +m[3]);
  return periodo(v)?.mese ? periodo(v) : null;
}

/** Il mese da solo: 3, «03», «marzo», «mar.» → 1-12, o null. */
export function mese(v) {
  if (v instanceof Date) return v.getUTCMonth() + 1;
  const s = piatto(v).replace(/\.$/, "");
  if (/^\d{1,2}$/.test(s)) return +s >= 1 && +s <= 12 ? +s : null;
  if (!/^[a-z]{3,9}$/.test(s)) return null;
  const i = TRE.indexOf(s.slice(0, 3));
  return i >= 0 && MESI[i].toLowerCase().startsWith(s) ? i + 1 : null;
}

export function anno(v) {
  if (v instanceof Date) return v.getUTCFullYear();
  const s = testo(v).replace(/^'/, "");
  if (/^\d{4}$/.test(s) && annoBuono(+s)) return +s;
  return /^\d{2}$/.test(s) ? duemila(+s) : null;
}

/** Un titolo di colonna che dice un periodo → { anno | null, mese } (mese 0 = tutto l'anno), o null.
 *  «gen», «Gennaio 2025», «gen-25», «01/2025», «2025-01», «2025», «2024 TOT», «Totale 2025». */
export function periodo(v) {
  if (v instanceof Date) return { anno: v.getUTCFullYear(), mese: v.getUTCMonth() + 1 };
  const s = piatto(v).replace(/[()'’]/g, " ").replace(/\s+/g, " ").trim();
  if (!s || /%|\bmedi[ao]\b|\bdelta\b|\bdiff|\bvar\b|\bn[°.]/.test(s)) return null;
  let m = s.match(/^(?:0?([1-9])|(1[0-2]))[/.\- ](20\d{2}|\d{2})$/);
  if (m) return { anno: duemila(+m[3]), mese: +(m[1] ?? m[2]) };
  m = s.match(/^(20\d{2})[/.\- ]?(0[1-9]|1[0-2])$/);
  if (m) return { anno: +m[1], mese: +m[2] };
  m = s.match(/^(?:[a-z]+ )*?([a-z]{3,9})[.\-/ ]*(20\d{2}|\d{2})?$/) ?? s.match(/^(20\d{2})[.\-/ ]+([a-z]{3,9})$/);
  if (m) {
    const [nome, a] = /^\d/.test(m[1]) ? [m[2], m[1]] : [m[1], m[2]];
    const q = mese(nome);
    if (q) return { anno: a ? duemila(+a) : null, mese: q };
  }
  m = s.match(/^(?:(?:tot(?:ale)?|anno|fatturato|venduto|importo|preventivi|obiettivo|esercizio)\.? )*(20\d{2})(?: (?:tot(?:ale)?|anno|fatturato|venduto|importo)\.?)*$/);
  return m ? { anno: +m[1], mese: 0 } : null;
}

/* ------------------------------------------------------------------ capire le colonne */

const NOMI = [
  ["ignora", /agente|rappresentante|venditor|articol|destinaz|zona|pagament|categoria|\bdelta\b|%|\bmedi[ao]\b|differenz|variaz|margin|costo|sconto|quantita|pezzi|numero doc|n\. ?doc/],
  ["filiale", /filial|\bsede\b|magazzin|deposito|punto vendita|negozio|\bfil\b/],
  ["codice", /^cod(ice)?\.?$|cod(ice)?\.? ?(cli|cl\b|sogg|conto)|^(cliente|cli|cl) ?cod|^conto( cliente)?$|^c\.? ?cli/],
  ["nome", /ragione|cliente|denominaz|nominativ|intestat|^nome|officina|descrizione/],
  ["data", /^data\b|\bdata (doc|fatt|reg)/],
  ["mese", /^mese$|^mm$|^periodo$/],
  ["anno", /^anno$|^esercizio$|^aa(aa)?$/],
  ["importo", /import|fattur|vendut|valore|imponib|\bnetto\b|ammontare|preventiv|obiettiv|budget|target|^tot|\beuro\b|€/],
];
const ruoloDaNome = (v) => { const s = piatto(v); return s ? NOMI.find(([, re]) => re.test(s))?.[0] ?? null : null; };

const daCodice = (v) => /^[a-z0-9]{2,3}\d{3,5}$|^\d{3,8}$/i.test(testo(v)) && !/^20[0-4]\d$/.test(testo(v));

/* Le statistiche del gestionale hanno il periodo in alto («01/11/2026 - 30/11/2026»), la filiale scelta
   («Filiale: …») e i titoli su due righe: sopra gli anni («2025», «2026», «DELTA»), sotto «FATTURATO».
   L'elenco di un mese cliente per cliente invece dice «: 2026  Mese: Dic  Cliente: » e ha un solo
   importo; il periodo in alto lì è quello di tutta la ricerca, e dice fino a che giorno arriva. */
function intestazione(sopra) {
  const celle = sopra.flat().filter((c) => !vuota(c)).map(testo);
  const date = celle.map((c) => c.match(/(\d{2})\/(\d{2})\/(\d{4})\s*[-–]\s*(\d{2})\/(\d{2})\/(\d{4})/)).find(Boolean);
  const filiale = celle.map((c) => c.match(/^filiale\s*:\s*(.+)$/i)?.[1]).find(Boolean) ?? "";
  const scelto = celle.map((c) => c.match(/:\s*(20\d{2})\s+mese\s*:\s*([a-z]{3,9})\s+cliente\s*:\s*(.*)$/i)).find((m) => m && mese(m[2]));
  const mensile = scelto ? { anno: +scelto[1], mese: mese(scelto[2]), fino: null, tutti: !scelto[3] && !filiale } : null;
  if (!date) return { filiale, mese: null, intero: true, piuMesi: false, mensile };
  const [g1, m1, a1, g2, m2, a2] = date.slice(1).map(Number);
  const finito = g1 === 1 && g2 === new Date(Date.UTC(a2, m2, 0)).getUTCDate();
  const annata = a1 === a2 && m1 === 1 && m2 === 12;
  const unMese = a1 === a2 && m1 === m2;
  if (mensile) mensile.fino = `${date[6]}-${date[5]}-${date[4]}`;
  return { filiale, mensile, dal: `${date[1]}/${date[2]}/${date[3]}`, al: `${date[4]}/${date[5]}/${date[6]}`, anno: a2,
    mese: unMese ? m1 : annata && finito ? 0 : null, intero: finito, piuMesi: !unMese && !(annata && finito) };
}

/** La proposta: dove comincia la tabella e che cos'è ogni colonna.
 *  `forzata`: la riga dei titoli scelta da chi carica (-1 = non ci sono titoli).
 *  → { testata: indice o -1, colonne: [{ ruolo, anno, mese }], periodi: il periodo di ogni colonna o null,
 *      filiale: quella scritta in alto, diviso: «filiale», «agente»… se i codici non sono clienti,
 *      mensile: { anno, mese, fino: «2026-12-23», tutti } per l'elenco di un mese cliente per cliente,
 *      piuMesi / meta: { dal, al, anno } se il file copre più mesi insieme o un mese non finito } */
export function capisci(griglia, forzata) {
  const larga = griglia[0]?.length ?? 0;
  let testata = -1, colonne = null, voto = 0;
  for (let r = 0; r < Math.min(15, griglia.length); r += 1) {
    const riga = griglia[r];
    if (forzata !== undefined && r !== forzata) continue;
    if (forzata === undefined && riga.filter((c) => typeof c === "number" && !annoBuono(c)).length > 1) continue;   // è già una riga di dati
    const visti = new Set();
    const prova = riga.map((c) => {
      const p = vuota(c) ? null : periodo(c);
      if (p) return { ruolo: "periodo", ...p };
      const ruolo = ruoloDaNome(c);
      if (!ruolo || ruolo === "ignora" || visti.has(ruolo)) return { ruolo: "ignora" };
      visti.add(ruolo);
      return { ruolo };
    });
    const v = (visti.has("codice") ? 3 : 0) + visti.size + Math.min(3, prova.filter((c) => c.ruolo === "periodo").length);
    if (forzata !== undefined || (v > voto && v >= 3)) { voto = v; testata = r; colonne = prova; }
  }

  /* Titoli su due righe: gli anni stanno nella riga sopra. */
  const alto = intestazione(griglia.slice(0, Math.max(0, testata)));
  const periodi = Array.from({ length: larga }, (_, i) => (testata >= 0 ? periodo(griglia[testata][i]) : null));
  const anni = testata > 0 ? griglia[testata - 1].map((c) => (/^20\d{2}$/.test(testo(c)) ? +testo(c) : null)) : [];
  const doppia = anni.some((a, i) => a && ruoloDaNome(griglia[testata][i]) === "importo");
  if (doppia) {
    colonne = colonne.map((c, i) => {
      if (ruoloDaNome(griglia[testata][i]) !== "importo") return c;
      if (!anni[i]) return { ruolo: "ignora" };
      periodi[i] = { anno: anni[i], mese: alto.mese };
      // Più mesi insieme non si possono dividere; di un mese a metà si prende solo quello in corso.
      return alto.piuMesi || (!alto.intero && anni[i] !== alto.anno) ? { ruolo: "ignora" } : { ruolo: "periodo", ...periodi[i] };
    });
  }

  const soldi = colonne ? colonne.map((c, i) => i).filter((i) => colonne[i].ruolo === "importo") : [];
  const mensile = !doppia && soldi.length === 1 ? alto.mensile ?? null : null;
  if (mensile) {
    periodi[soldi[0]] = { anno: mensile.anno, mese: mensile.mese };
    colonne[soldi[0]] = { ruolo: "periodo", ...periodi[soldi[0]] };
  }

  const corpo = griglia.slice(testata + 1, testata + 61);
  const quota = (c, f) => { const pieni = corpo.map((r) => r[c]).filter((v) => !vuota(v)); return pieni.length ? pieni.filter(f).length / pieni.length : 0; };
  colonne ??= Array.from({ length: larga }, () => ({ ruolo: "ignora" }));
  const c_e = (ruolo) => colonne.some((c) => c.ruolo === ruolo);
  const prima = (ruolo, f, soglia = 0.8) => {
    if (c_e(ruolo)) return;
    const libere = colonne.map((c, i) => i).filter((i) => colonne[i].ruolo === "ignora" && (testata < 0 || vuota(griglia[testata][i])));
    const i = libere.find((k) => quota(k, f) >= soglia);
    if (i != null) colonne[i] = { ruolo };
  };
  prima("codice", daCodice);
  if (testata < 0) {
    prima("data", (v) => data(v) !== null && (v instanceof Date || /[/.-]/.test(testo(v)) || typeof v === "number"));
    if (!c_e("data")) { prima("anno", (v) => /^20\d{2}$/.test(testo(v))); prima("mese", (v) => mese(v) !== null); }
    prima("nome", (v) => typeof v === "string" && /[a-z]{3}/i.test(v));
    // l'importo di solito è l'ultima colonna di numeri
    if (!c_e("importo")) {
      for (let i = larga - 1; i >= 0; i -= 1) {
        if (colonne[i].ruolo === "ignora" && quota(i, (v) => Number.isFinite(numero(v))) >= 0.8) { colonne[i] = { ruolo: "importo" }; break; }
      }
    }
  }
  /* Con le colonne dei mesi, «Totale» e «2025» sono la somma dei mesi: non vanno contati anche loro. */
  const mesi = colonne.filter((c) => c.ruolo === "periodo" && c.mese > 0);
  if (mesi.length) {
    colonne = colonne.map((c) => (c.ruolo === "importo" || c.ruolo === "data" || c.ruolo === "mese"
      || (c.ruolo === "periodo" && c.mese === 0 && mesi.some((m) => m.anno === c.anno || m.anno == null)) ? { ruolo: "ignora" } : c));
  } else if (c_e("periodo")) {
    colonne = colonne.map((c) => (["importo", "data", "mese", "anno"].includes(c.ruolo) ? { ruolo: "ignora" } : c));
  }
  if (c_e("data")) colonne = colonne.map((c) => (["mese", "anno"].includes(c.ruolo) ? { ruolo: "ignora" } : c));

  /* «CODICE, FILIALE, FATTURATO» con codici di due cifre: sono le filiali, non i clienti. Letto come se
     fossero clienti, tutto il fatturato di una filiale finirebbe sul cliente 000001. */
  let diviso = null;
  const iCod = colonne.findIndex((c) => c.ruolo === "codice");
  if (testata >= 0 && iCod >= 0 && !c_e("nome")) {
    const accanto = piatto(griglia[testata][iCod + 1]).match(/filiale|agente|rappresentante|venditore|zona|categoria|articolo|marca|fornitore|gruppo|reparto/)?.[0];
    if (accanto && quota(iCod, (v) => testo(v).length <= 3) >= 0.8) { diviso = accanto; colonne[iCod] = { ruolo: "ignora" }; }
  }
  const quando = { dal: alto.dal, al: alto.al, anno: alto.anno };
  return { testata, colonne, periodi, filiale: alto.filiale, diviso, mensile: diviso ? null : mensile,
    piuMesi: doppia && alto.piuMesi ? quando : null, meta: doppia && !alto.piuMesi && !alto.intero ? quando : null };
}

/** Cosa manca per poter leggere: le domande da fare a chi carica. */
export function manca(colonne) {
  const c_e = (r) => colonne.some((c) => c.ruolo === r);
  const larghe = colonne.filter((c) => c.ruolo === "periodo");
  const out = { codice: !c_e("codice"), importo: !larghe.length && !c_e("importo"), anno: false, mese: false };
  if (larghe.length) { out.anno = larghe.some((c) => c.anno == null) && !c_e("anno"); out.mese = larghe.some((c) => c.mese == null); }
  else if (!c_e("data")) { out.anno = !c_e("anno"); out.mese = !c_e("mese"); }
  return out;
}

/* ------------------------------------------------------------------ dalle colonne alle righe */

const chiaveFiliale = (v) => piatto(v).replace(/[^a-z0-9]+/g, " ").trim();

/** La filiale scritta nel file somiglia a una delle nostre? «01 Fiorenzuola», «FIL. MILANO». */
export function trovaZona(v, zone) {
  const s = chiaveFiliale(v);
  if (!s) return null;
  const giuste = zone.filter((z) => s.split(" ").includes(chiaveFiliale(z.nome)));
  return giuste.length === 1 ? giuste[0].id : null;
}

/** colonne: come da `capisci`, eventualmente corrette.
 *  opz: { testata, anno, mese (0 = tutto l'anno), zona, zone, filiali: { testo: id | "" } }
 *  → { righe, lette, sommate, saltate, filiali, totale } */
export function trasforma(griglia, colonne, opz) {
  const dove = (r) => colonne.findIndex((c) => c.ruolo === r);
  const [iCod, iNome, iFil, iImp, iData, iMese, iAnno] = ["codice", "nome", "filiale", "importo", "data", "mese", "anno"].map(dove);
  const larghe = colonne.map((c, i) => ({ ...c, i })).filter((c) => c.ruolo === "periodo");
  const soldi = larghe.length ? larghe : iImp >= 0 ? [{ i: iImp }] : [];
  const corpo = griglia.slice(opz.testata + 1);
  const come = scrittura(corpo.flatMap((r) => soldi.map((c) => r[c.i])));
  const mappa = new Map(), saltate = [], filiali = new Map();
  let lette = 0, sommate = 0, scritto = null;

  corpo.forEach((r, k) => {
    const nRiga = opz.testata + 2 + k;
    const importi = soldi.map((c) => ({ c, v: numero(r[c.i], come) })).filter((x) => x.v !== null);
    if (!importi.length) return;                      // niente importi: titoli, righe vuote, separatori
    const detto = r.filter((x) => !vuota(x)).map((x) => (x instanceof Date ? x.toLocaleDateString("it-IT", { timeZone: "UTC" }) : testo(x))).slice(0, 5).join(" · ");
    const salta = (motivo) => saltate.push({ riga: nRiga, motivo, testo: detto });
    const codice = testo(r[iCod]).toUpperCase().replace(/^'/, "").replace(/\.0+$/, "");
    const nome = iNome >= 0 ? testo(r[iNome]) : "";
    if (/^(sub ?)?tot(ale|ali)?\b/i.test(codice) || (!codice && r.some((x) => /^(sub ?)?tot(ale|ali)?\b/i.test(testo(x))))) return salta("Riga di totale");
    // In fondo, da solo: è il totale del gestionale. Non si carica, serve a controllare la somma.
    if (!codice && k === corpo.length - 1 && r.filter((x) => !vuota(x)).length === 1 && Number.isFinite(importi[0].v)) { scritto = importi[0].v; return undefined; }
    if (!codice) return salta("Manca il codice cliente");
    if (!/^[A-Z0-9][A-Z0-9 ._/-]{0,19}$/.test(codice)) return salta("Codice cliente non valido");

    let zona = opz.zona ?? null;
    if (iFil >= 0) {
      const t = testo(r[iFil]);
      if (t) {
        const chiave = chiaveFiliale(t);
        const scelta = opz.filiali?.[chiave];
        const id = scelta !== undefined ? scelta || null : trovaZona(t, opz.zone ?? []);
        const f = filiali.get(chiave) ?? { chiave, testo: t, id, scelta: scelta !== undefined, righe: 0 };
        f.righe += 1; filiali.set(chiave, f);
        zona = id;
      } else zona = null;
    }

    const quando = iData >= 0 ? data(r[iData]) : null;
    if (iData >= 0 && !larghe.length && !quando) return salta("Data che non si capisce");
    const unito = iMese >= 0 ? periodo(r[iMese]) : null;                       // «gen 2025» nella colonna del mese
    const a0 = quando?.anno ?? (iAnno >= 0 ? anno(r[iAnno]) : null) ?? unito?.anno ?? opz.anno ?? null;
    const m0 = quando?.mese ?? (iMese >= 0 ? mese(r[iMese]) ?? unito?.mese ?? null : opz.mese ?? null);

    for (const { c, v } of importi) {
      if (Number.isNaN(v)) { salta("Importo che non si capisce"); continue; }
      const a = larghe.length ? c.anno ?? a0 : a0;
      const m = larghe.length ? c.mese ?? m0 : m0;
      if (!annoBuono(a) || m == null) { salta(annoBuono(a) ? "Mese che non si capisce" : "Anno che non si capisce"); continue; }
      lette += 1;
      const chiave = `${codice}|${zona ?? ""}|${a}|${m}`;
      const gia = mappa.get(chiave);
      if (gia) { gia[5] += v; if (!gia[1]) gia[1] = nome; sommate += 1; } else mappa.set(chiave, [codice, nome, zona, a, m, v]);
    }
    return undefined;
  });

  const righe = [...mappa.values()].map((r) => [...r.slice(0, 5), Math.round(r[5] * 100) / 100]);
  return { righe, lette, sommate, saltate, filiali: [...filiali.values()], totale: righe.reduce((s, r) => s + r[5], 0), scritto };
}

/* ------------------------------------------------------------------ più file insieme */

/** L'ultimo giorno del mese, «2026-12-31». */
const fineMese = (a, m) => new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
/** Il mese non è ancora tutto nel file? */
export const aMeta = (m) => Boolean(m.fino) && m.fino < fineMese(m.anno, m.mese);

/** Più elenchi mensili del gestionale → una tabella sola, con l'anno e il mese su ogni riga.
 *  file: [{ nome, griglia }]. Ogni file deve dire da solo che mese è; altrimenti si ferma e dice quale. */
export function unisci(file) {
  const visti = new Map(), corpo = [], mensili = [];
  let scritto = 0;
  for (const f of file) {
    const s = capisci(f.griglia);
    if (!s.mensile) throw new Error(`Da «${f.nome}» non capisco di che mese è. Caricalo da solo.`);
    const { anno: a, mese: m } = s.mensile, quando = `${MESI[m - 1]} ${a}`;
    if (visti.has(quando)) throw new Error(`«${visti.get(quando)}» e «${f.nome}» sono tutti e due di ${quando}. Tienine uno solo.`);
    visti.set(quando, f.nome);
    const t = trasforma(f.griglia, s.colonne, { testata: s.testata });
    if (t.saltate.length) throw new Error(`In «${f.nome}» c'è una riga che non capisco (${t.saltate[0].testo}). Caricalo da solo.`);
    if (t.scritto != null && Math.abs(t.scritto - t.totale) >= 0.01) throw new Error(`In «${f.nome}» la somma dei clienti non è uguale al totale scritto in fondo. Scaricalo di nuovo.`);
    scritto = t.scritto == null || scritto == null ? null : scritto + t.scritto;
    mensili.push(s.mensile);
    for (const r of t.righe) corpo.push([r[0], r[1], r[3], r[4], r[5]]);
  }
  mensili.sort((x, y) => x.anno - y.anno || x.mese - y.mese);
  corpo.sort((x, y) => x[2] - y[2] || x[3] - y[3]);
  return { griglia: [["Codice", "Cliente", "Anno", "Mese", "Fatturato"], ...corpo, ...(scritto == null ? [] : [[null, null, null, null, Math.round(scritto * 100) / 100]])], mensili };
}
