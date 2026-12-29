/* I file degli ordini ai fornitori (Excel e PDF) e il catalogo interno.

   Le librerie (exceljs, jspdf, jspdf-autotable) si caricano solo qui dentro, al
   momento del download: restano in un pezzo a parte del pacchetto.

   Ogni esportazione ha due parti: «costruisci…» crea il file e restituisce i
   byte (ArrayBuffer), «esporta…» li scarica nel browser. Cosi' il file si può
   costruire e controllare anche fuori dal browser.

   I margini e il coefficiente del listino NON stanno qui: arrivano dalle
   impostazioni del database. */

const ROSSO = "#bd3432";
const ANTRACITE = "#272d2b";
const GIALLO = "#fdc543";
const ZEBRA = [244, 245, 243];
const MIME_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const MIME_PDF = "application/pdf";

const CATEGORIE = [
  { id: "aria", nome: "Aria" },
  { id: "abitacolo", nome: "Abitacolo" },
  { id: "olio", nome: "Olio" },
  { id: "carburante", nome: "Carburante" },
];

/* ---------- piccoli attrezzi ---------- */

const n = (x) => (Number.isFinite(Number(x)) && x !== null && x !== "" ? Number(x) : 0);
const èNumero = (x) => x !== null && x !== undefined && x !== "" && Number.isFinite(Number(x));
const somma = (lista, f) => lista.reduce((s, r) => s + n(f(r)), 0);
const maiuscolo = (t) => String(t ?? "").toUpperCase();
const plurale = (k, uno, molti) => `${k} ${k === 1 ? uno : molti}`;

/* Nome del file: titolo senza accenti, solo lettere, cifre e trattini, max 60 caratteri. */
export function nomeFile(titolo) {
  const t = String(titolo ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036F]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return t || "ordine";
}

/* Scarica i byte come file: Blob + link, poi libera l'indirizzo temporaneo. */
export function scarica(byte, nome, tipo) {
  const url = URL.createObjectURL(new Blob([byte], { type: tipo }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/* Euro all'italiana; gli spazi speciali (U+00A0, U+202F) diventano spazi normali, che il PDF disegna bene. */
const eur = (x, cifre = 2) =>
  !èNumero(x)
    ? "—"
    : Number(x)
        .toLocaleString("it-IT", { style: "currency", currency: "EUR", minimumFractionDigits: cifre, maximumFractionDigits: cifre, useGrouping: "always" })
        .replace(/[\u00A0\u202F\u2009]/g, " ");
const num = (x, max = 0, min = 0) =>
  !èNumero(x) ? "—" : Number(x).toLocaleString("it-IT", { minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: "always" }).replace(/[\u00A0\u202F\u2009]/g, " ");

/* Nel PDF il font standard ha solo i caratteri latini: virgolette e simboli strani si semplificano. */
export function pdfTesto(t) {
  return String(t ?? "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u00A0\u202F\u2009]/g, " ")
    .replace(/[^ -~\u00A1-\u00FF\u20AC\u2013\u2014]/g, "");
}

/* ---------- Excel: attrezzi comuni ---------- */

export async function nuovoLibro() {
  const m = await import("exceljs");
  const ExcelJS = m.default ?? m;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Centro Ricambi Auto";
  wb.created = new Date();
  return wb;
}

const argb = (hex) => "FF" + hex.replace("#", "").toUpperCase();
const FMT_PREZZO = "€ #,##0.000";

/* Lettera della colonna (1 = A). */
function lettera(i) {
  let s = "";
  for (let k = i; k > 0; k = Math.floor((k - 1) / 26)) s = String.fromCharCode(65 + ((k - 1) % 26)) + s;
  return s;
}

/* Foglio con intestazione scura, prima riga bloccata e larghezze. colonne = [{ titolo, larghezza, allinea }] */
function nuovoFoglio(wb, nome, colonne) {
  const ws = wb.addWorksheet(nome.replace(/[[\]:*?/\\]/g, " ").slice(0, 31), { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = colonne.map((c) => ({ width: c.larghezza }));
  const r = ws.addRow(colonne.map((c) => c.titolo));
  r.height = 30;
  r.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: argb(ANTRACITE) } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = { bottom: { style: "medium", color: { argb: argb(GIALLO) } } };
  });
  return ws;
}

/* Zebra leggera sulle righe dei dati (riga 2 = prima). */
function zebra(riga, indice, quante) {
  if (indice % 2 === 1) {
    for (let c = 1; c <= quante; c++) riga.getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4F5F3" } };
  }
}

function rigaTotale(riga, quante) {
  for (let c = 1; c <= quante; c++) {
    const cell = riga.getCell(c);
    cell.font = { bold: true };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF0CC" } };
    cell.border = { top: { style: "medium", color: { argb: argb(ANTRACITE) } } };
  }
}

const testo = (cell, v) => {
  cell.value = v == null || v === "" ? null : String(v);
  cell.numFmt = "@";
};

/* ---------- 1. Filtri: Excel per il fornitore ---------- */

export async function costruisciFiltriExcel({ ordine, fornitore, righe }) {
  const wb = await nuovoLibro();
  const nomeF = fornitore?.nome ?? "";
  for (const cat of CATEGORIE) {
    const lista = (righe ?? []).filter((r) => r.categoria === cat.id);
    const conZaffo = cat.id === "abitacolo";
    const cols = [
      { titolo: `Rif. ${nomeF}`, larghezza: 20, k: "rif" },
      { titolo: "PURFLUX", larghezza: 15, k: "purflux" },
      { titolo: "TECNOCAR", larghezza: 15, k: "tecnocar" },
      ...(conZaffo ? [{ titolo: "ZAFFO", larghezza: 15, k: "zaffo" }] : []),
      { titolo: "UFI", larghezza: 15, k: "ufi" },
      { titolo: "PREZZO", larghezza: 13, k: "prezzo" },
      { titolo: "CODICE L2F", larghezza: 16, k: "codice" },
      { titolo: "BARCODE", larghezza: 18, k: "barcode" },
      { titolo: "FIORENZUOLA", larghezza: 14, k: "fio" },
      { titolo: "NAPOLI", larghezza: 11, k: "nap" },
      { titolo: "TOTALE", larghezza: 11, k: "tot" },
    ];
    const pos = Object.fromEntries(cols.map((c, i) => [c.k, i + 1]));
    const ws = nuovoFoglio(wb, `Filtri ${cat.nome}`, cols);
    lista.forEach((r, i) => {
      const riga = ws.addRow([]);
      for (const k of ["rif", "purflux", "tecnocar", "zaffo", "ufi", "codice", "barcode"]) {
        if (pos[k]) testo(riga.getCell(pos[k]), r[k]);
      }
      const cp = riga.getCell(pos.prezzo);
      if (èNumero(r.prezzo)) {
        cp.value = Number(r.prezzo);
        cp.numFmt = FMT_PREZZO;
      } else {
        cp.value = r.prezzo_nota ? String(r.prezzo_nota) : "N.D";
      }
      cp.alignment = { horizontal: "right" };
      const fio = n(r.fio);
      const nap = n(r.nap);
      if (fio) riga.getCell(pos.fio).value = fio;
      if (nap) riga.getCell(pos.nap).value = nap;
      riga.getCell(pos.tot).value = { formula: `${lettera(pos.fio)}${riga.number}+${lettera(pos.nap)}${riga.number}`, result: fio + nap };
      for (const k of ["fio", "nap", "tot"]) riga.getCell(pos[k]).alignment = { horizontal: "center" };
      zebra(riga, i, cols.length);
    });
    // riga TOTALE (anche se il foglio e' vuoto)
    const tot = ws.addRow([]);
    tot.getCell(1).value = "TOTALE";
    const primo = 2;
    const ultimo = lista.length + 1;
    const sFio = somma(lista, (r) => r.fio);
    const sNap = somma(lista, (r) => r.nap);
    for (const [k, v] of [["fio", sFio], ["nap", sNap], ["tot", sFio + sNap]]) {
      const L = lettera(pos[k]);
      tot.getCell(pos[k]).value = lista.length ? { formula: `SUM(${L}${primo}:${L}${ultimo})`, result: v } : 0;
      tot.getCell(pos[k]).alignment = { horizontal: "center" };
    }
    rigaTotale(tot, cols.length);
  }
  return wb.xlsx.writeBuffer();
}

export async function esportaFiltriExcel({ ordine, fornitore, righe, soloOrdinati }) {
  const byte = await costruisciFiltriExcel({ ordine, fornitore, righe });
  scarica(byte, `${nomeFile(ordine?.titolo)}_${soloOrdinati ? "Ordinati" : "Completo"}.xlsx`, MIME_XLSX);
}

/* ---------- PDF: attrezzi comuni ---------- */

const PAG = { l: 297, a: 210, m: 10 }; // A4 orizzontale, margine
const LARG = PAG.l - PAG.m * 2;
const LIMITE = PAG.a - 14; // sotto questa quota inizia il piede
const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

let logoInCache = null;
/* Il logo come dataURL; se non si carica, il PDF esce senza. */
export function caricaLogo() {
  if (!logoInCache) {
    logoInCache = (async () => {
      try {
        const r = await fetch("/cra-logo-light.png");
        if (!r.ok) return null;
        const blob = await r.blob();
        return await new Promise((ok, no) => {
          const f = new FileReader();
          f.onload = () => ok(f.result);
          f.onerror = no;
          f.readAsDataURL(blob);
        });
      } catch {
        return null;
      }
    })();
  }
  return logoInCache;
}
const RAPPORTO_LOGO = 733 / 240;

async function nuovoPdf() {
  const { jsPDF } = await import("jspdf");
  const { autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  return { doc, autoTable };
}

/* Accorcia un testo con i puntini se non sta nella larghezza. */
function taglia(doc, t, larghezza) {
  let s = pdfTesto(t);
  if (doc.getTextWidth(s) <= larghezza) return s;
  while (s.length > 1 && doc.getTextWidth(s + "...") > larghezza) s = s.slice(0, -1);
  return s + "...";
}

/* Fascia scura in alto con logo, titolo e sottotitolo. Restituisce la quota sotto la fascia. */
function fascia(doc, logo, titolo, sottotitolo) {
  const h = 24;
  doc.setFillColor(...rgb(ANTRACITE));
  doc.rect(0, 0, PAG.l, h, "F");
  doc.setFillColor(...rgb(ROSSO));
  doc.rect(0, h, PAG.l, 1.2, "F");
  let x = PAG.m;
  if (logo) {
    try {
      const alt = 13;
      doc.addImage(logo, "PNG", x, (h - alt) / 2, alt * RAPPORTO_LOGO, alt);
      x += alt * RAPPORTO_LOGO + 8;
    } catch {
      /* senza logo */
    }
  }
  const largo = PAG.l - PAG.m - x;
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(taglia(doc, titolo, largo), x, 10.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...rgb(GIALLO));
  doc.text(taglia(doc, sottotitolo, largo), x, 17.5);
  return h + 1.2 + 5;
}

/* Riquadri affiancati: [{ etichetta, valore, sotto }]. Restituisce la quota sotto. */
function riquadri(doc, y, lista) {
  const gap = 4;
  const w = (LARG - gap * (lista.length - 1)) / lista.length;
  const h = lista.some((b) => b.sotto2) ? 24 : 20;
  lista.forEach((b, i) => {
    const x = PAG.m + i * (w + gap);
    doc.setFillColor(...ZEBRA);
    doc.rect(x, y, w, h, "F");
    doc.setFillColor(...rgb(ROSSO));
    doc.rect(x, y, 1.4, h, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(110, 116, 113);
    doc.text(taglia(doc, maiuscolo(b.etichetta), w - 6), x + 4, y + 5);
    doc.setFontSize(13);
    doc.setTextColor(...rgb(ANTRACITE));
    doc.text(taglia(doc, b.valore, w - 6), x + 4, y + 11.5);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(90, 96, 93);
    doc.text(taglia(doc, b.sotto ?? "", w - 6), x + 4, y + 16.5);
    if (b.sotto2) doc.text(taglia(doc, b.sotto2, w - 6), x + 4, y + 20.5);
  });
  return y + h + 6;
}

/* Fascia col nome della categoria; va a pagina nuova se sotto non c'e' posto per qualche riga. */
function titoloSezione(doc, y, t) {
  if (y + 32 > LIMITE) {
    doc.addPage();
    y = 12;
  }
  doc.setFillColor(...rgb(ANTRACITE));
  doc.rect(PAG.m, y, LARG, 7, "F");
  doc.setFillColor(...rgb(GIALLO));
  doc.rect(PAG.m, y, 1.8, 7, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text(pdfTesto(t), PAG.m + 5, y + 4.9);
  return y + 7;
}

/* Barra scura di chiusura: testo a sinistra, valori a destra. */
function barra(doc, y, sinistra, destra) {
  if (y + 11 > LIMITE) {
    doc.addPage();
    y = 12;
  }
  doc.setFillColor(...rgb(ANTRACITE));
  doc.rect(PAG.m, y, LARG, 10, "F");
  doc.setFillColor(...rgb(ROSSO));
  doc.rect(PAG.m, y, 1.8, 10, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text(pdfTesto(sinistra), PAG.m + 5, y + 6.5);
  doc.setTextColor(...rgb(GIALLO));
  doc.text(pdfTesto(destra), PAG.l - PAG.m - 3, y + 6.5, { align: "right" });
  return y + 10;
}

/* Piede su ogni pagina: testo a sinistra, data e «pagina X di Y» a destra. */
function piede(doc, sinistra) {
  const tot = doc.getNumberOfPages();
  const quando = new Date().toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" }).replace(/[\u00A0\u202F]/g, " ");
  for (let p = 1; p <= tot; p++) {
    doc.setPage(p);
    doc.setDrawColor(...rgb(ANTRACITE));
    doc.setLineWidth(0.2);
    doc.line(PAG.m, PAG.a - 11, PAG.l - PAG.m, PAG.a - 11);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(90, 96, 93);
    doc.text(pdfTesto(sinistra), PAG.m, PAG.a - 7);
    doc.text(`Stampato il ${quando} - pagina ${p} di ${tot}`, PAG.l - PAG.m, PAG.a - 7, { align: "right" });
  }
}

/* Larghezze in proporzione ai pesi, che riempiono tutta la pagina. */
function larghezze(pesi) {
  const t = pesi.reduce((a, b) => a + b, 0);
  return pesi.map((p) => (p * LARG) / t);
}

/* Stili comuni delle tabelle. cols = [{ w (peso), allinea }] */
function opzioniTabella(cols) {
  const lar = larghezze(cols.map((c) => c.w));
  return {
    theme: "striped",
    margin: { left: PAG.m, right: PAG.m, top: 12, bottom: 14 },
    styles: { font: "helvetica", fontSize: 8, cellPadding: { top: 1.3, bottom: 1.3, left: 1.6, right: 1.6 }, textColor: rgb(ANTRACITE), overflow: "linebreak", valign: "middle" },
    headStyles: { fillColor: rgb(ANTRACITE), textColor: [255, 255, 255], fontStyle: "bold", halign: "center", fontSize: 7.5 },
    alternateRowStyles: { fillColor: ZEBRA },
    footStyles: { fillColor: rgb(GIALLO), textColor: rgb(ANTRACITE), fontStyle: "bold", fontSize: 8 },
    showFoot: "lastPage",
    columnStyles: Object.fromEntries(
      cols.map((c, i) => [i, { cellWidth: lar[i], halign: c.allinea ?? "left", ...(c.allinea === "right" ? { cellPadding: { top: 1.3, bottom: 1.3, left: 1.6, right: 3.2 } } : {}) }]),
    ),
  };
}

const quotaDopo = (doc, y) => doc.lastAutoTable?.finalY ?? y;

/* ---------- 2. Filtri: PDF ---------- */

export async function costruisciFiltriPdf({ ordine, fornitore, righe, soloOrdinati, totali }, logo = null) {
  const { doc, autoTable } = await nuovoPdf();
  const nomeF = fornitore?.nome ?? "";
  const lista = righe ?? [];
  const t = totali ?? {};
  const modo = soloOrdinati ? "Solo ordinati" : "Catalogo completo";
  let y = fascia(doc, logo, `ORDINE FILTRI L2F — FORNITORE ${maiuscolo(nomeF)}`, `Ordine n. ${ordine?.numero ?? ""} · ${ordine?.titolo ?? ""} · ${maiuscolo(ordine?.stato)} · ${modo}`);

  const mancanti = t.senzaPrezzo ?? [];
  y = riquadri(doc, y, [
    { etichetta: "Fiorenzuola", valore: `${num(t.pezzi?.fio)} pz`, sotto: eur(t.importo?.fio) },
    { etichetta: "Napoli", valore: `${num(t.pezzi?.nap)} pz`, sotto: eur(t.importo?.nap) },
    { etichetta: "Totale pezzi", valore: `${num(t.totalePezzi)} pz`, sotto: plurale(n(t.codici), "codice", "codici") },
    {
      etichetta: "Imponibile stimato",
      valore: eur(t.totaleImporto),
      sotto: mancanti.length ? `Prezzi mancanti: ${mancanti.slice(0, 3).join(", ")}${mancanti.length > 3 ? "…" : ""}` : "Nessun prezzo mancante",
    },
  ]);

  if (!lista.length) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(11);
    doc.setTextColor(...rgb(ANTRACITE));
    doc.text("Nessun filtro con quantità inserita in questo ordine.", PAG.m, y + 6);
    y += 10;
  }

  for (const cat of CATEGORIE) {
    const rc = lista.filter((r) => r.categoria === cat.id);
    if (!rc.length) continue;
    const conZaffo = cat.id === "abitacolo";
    const cols = [
      { t: `Rif. ${nomeF}`, w: 20 },
      { t: "Purflux", w: 17 },
      { t: "Tecnocar", w: 17 },
      ...(conZaffo ? [{ t: "Zaffo", w: 15 }] : []),
      { t: "UFI", w: 15 },
      { t: "Prezzo", w: 14, allinea: "right" },
      { t: "Codice L2F", w: 17 },
      { t: "EAN", w: 21 },
      { t: "Fiorenzuola", w: 12, allinea: "center" },
      { t: "Napoli", w: 10, allinea: "center" },
      { t: "Totale", w: 10, allinea: "center" },
    ];
    y = titoloSezione(doc, y, `${cat.nome.toUpperCase()}  —  ${plurale(rc.length, "codice", "codici")}`);
    const sFio = somma(rc, (r) => r.fio);
    const sNap = somma(rc, (r) => r.nap);
    const nCol = cols.length;
    const opz = opzioniTabella(cols);
    autoTable(doc, {
      ...opz,
      startY: y,
      head: [cols.map((c) => pdfTesto(c.t))],
      body: rc.map((r) => [
        pdfTesto(r.rif),
        pdfTesto(r.purflux),
        pdfTesto(r.tecnocar),
        ...(conZaffo ? [pdfTesto(r.zaffo)] : []),
        pdfTesto(r.ufi),
        èNumero(r.prezzo) ? eur(r.prezzo, 3) : pdfTesto(r.prezzo_nota || "N.D"),
        pdfTesto(r.codice),
        pdfTesto(r.barcode),
        n(r.fio) || "",
        n(r.nap) || "",
        n(r.fio) + n(r.nap),
      ]),
      foot: [[{ content: `Subtotale ${cat.nome}`, colSpan: nCol - 3, styles: { halign: "right" } }, { content: String(sFio), styles: { halign: "center" } }, { content: String(sNap), styles: { halign: "center" } }, { content: String(sFio + sNap), styles: { halign: "center" } }]],
    });
    y = quotaDopo(doc, y) + 6;
  }

  if (lista.length) {
    barra(
      doc,
      y,
      `TOTALE ORDINE — ${plurale(n(t.codici), "codice", "codici")} · Imponibile stimato ${eur(t.totaleImporto)}`,
      `FIO ${num(t.pezzi?.fio)}     NAP ${num(t.pezzi?.nap)}     TOT ${num(t.totalePezzi)}`,
    );
  }
  piede(doc, "Centro Ricambi Auto — Linea filtri L2F");
  return doc.output("arraybuffer");
}

export async function esportaFiltriPdf({ ordine, fornitore, righe, soloOrdinati, totali }) {
  const logo = await caricaLogo();
  const byte = await costruisciFiltriPdf({ ordine, fornitore, righe, soloOrdinati, totali }, logo);
  scarica(byte, `${nomeFile(ordine?.titolo)}_${soloOrdinati ? "Ordinati" : "Completo"}.pdf`, MIME_PDF);
}

/* ---------- 3. Lubrificanti: Excel ---------- */

export async function costruisciLubExcel({ ordine, fornitore, righe }) {
  const wb = await nuovoLibro();
  const lista = righe ?? [];
  const cols = [
    { titolo: "CODICE", larghezza: 16 },
    { titolo: "PRODOTTO", larghezza: 42 },
    { titolo: "SAE", larghezza: 11 },
    { titolo: "CONFEZIONE", larghezza: 14 },
    { titolo: "PZ/CT", larghezza: 8 },
    { titolo: "LT/PZ", larghezza: 8 },
    { titolo: "NETTO €/PZ", larghezza: 13 },
    { titolo: "NETTO €/L", larghezza: 12 },
    { titolo: "FIORENZUOLA (PZ)", larghezza: 14 },
    { titolo: "NAPOLI (PZ)", larghezza: 11 },
    { titolo: "TOTALE (PZ)", larghezza: 11 },
    { titolo: "CARTONI", larghezza: 10 },
    { titolo: "LITRI TOT", larghezza: 11 },
    { titolo: "IMPORTO €", larghezza: 14 },
  ];
  const ws = nuovoFoglio(wb, `Ordine ${fornitore?.nome ?? ""}`.trim(), cols);
  lista.forEach((r, i) => {
    const riga = ws.addRow([]);
    const k = riga.number;
    testo(riga.getCell(1), r.codice);
    testo(riga.getCell(2), r.prodotto);
    testo(riga.getCell(3), r.sae);
    testo(riga.getCell(4), r.confezione);
    if (èNumero(r.pezziCartone)) riga.getCell(5).value = Number(r.pezziCartone);
    if (èNumero(r.litri)) riga.getCell(6).value = Number(r.litri);
    if (èNumero(r.nettoPezzo)) {
      riga.getCell(7).value = Number(r.nettoPezzo);
      riga.getCell(7).numFmt = FMT_PREZZO;
    }
    if (èNumero(r.nettoLitro)) {
      riga.getCell(8).value = Number(r.nettoLitro);
      riga.getCell(8).numFmt = FMT_PREZZO;
    }
    const fio = n(r.fio);
    const nap = n(r.nap);
    const tot = fio + nap;
    if (fio) riga.getCell(9).value = fio;
    if (nap) riga.getCell(10).value = nap;
    riga.getCell(11).value = { formula: `I${k}+J${k}`, result: tot };
    if (n(r.pezziCartone) > 0) {
      riga.getCell(12).value = { formula: `K${k}/E${k}`, result: Math.round((tot / n(r.pezziCartone)) * 100) / 100 };
      riga.getCell(12).numFmt = "0.00";
    }
    if (èNumero(r.litri)) {
      riga.getCell(13).value = { formula: `K${k}*F${k}`, result: tot * n(r.litri) };
      riga.getCell(13).numFmt = "#,##0.##";
    }
    if (èNumero(r.nettoPezzo)) {
      riga.getCell(14).value = { formula: `K${k}*G${k}`, result: tot * n(r.nettoPezzo) };
      riga.getCell(14).numFmt = '€ #,##0.00';
    }
    for (const c of [3, 4, 5, 6, 9, 10, 11, 12, 13]) riga.getCell(c).alignment = { horizontal: "center" };
    zebra(riga, i, cols.length);
  });
  const tr = ws.addRow([]);
  tr.getCell(1).value = "TOTALE";
  const ultimo = lista.length + 1;
  const sFio = somma(lista, (r) => r.fio);
  const sNap = somma(lista, (r) => r.nap);
  const sCartoni = somma(lista, (r) => (n(r.pezziCartone) > 0 ? Math.round(((n(r.fio) + n(r.nap)) / n(r.pezziCartone)) * 100) / 100 : 0));
  const sLitri = somma(lista, (r) => (n(r.fio) + n(r.nap)) * n(r.litri));
  const sImporto = somma(lista, (r) => (èNumero(r.nettoPezzo) ? (n(r.fio) + n(r.nap)) * n(r.nettoPezzo) : 0));
  const tot = [[9, sFio, "0"], [10, sNap, "0"], [11, sFio + sNap, "0"], [12, sCartoni, "0.00"], [13, sLitri, "#,##0.##"], [14, sImporto, "€ #,##0.00"]];
  for (const [c, v, fmt] of tot) {
    const L = lettera(c);
    tr.getCell(c).value = lista.length ? { formula: `SUM(${L}2:${L}${ultimo})`, result: v } : 0;
    tr.getCell(c).numFmt = fmt;
    tr.getCell(c).alignment = { horizontal: c === 14 ? "right" : "center" };
  }
  rigaTotale(tr, cols.length);
  return wb.xlsx.writeBuffer();
}

export async function esportaLubExcel({ ordine, fornitore, righe, totali }) {
  const byte = await costruisciLubExcel({ ordine, fornitore, righe, totali });
  scarica(byte, `${nomeFile(ordine?.titolo)}_Lubrificanti.xlsx`, MIME_XLSX);
}

/* ---------- 4. Lubrificanti: PDF ---------- */

export async function costruisciLubPdf({ ordine, fornitore, righe, totali }, logo = null) {
  const { doc, autoTable } = await nuovoPdf();
  const nomeF = fornitore?.nome ?? "";
  const lista = righe ?? [];
  const t = totali ?? {};
  let y = fascia(doc, logo, `ORDINE LUBRIFICANTI — ${maiuscolo(nomeF)}`, `Ordine n. ${ordine?.numero ?? ""} · ${ordine?.titolo ?? ""} · ${maiuscolo(ordine?.stato)}`);
  const senza = t.codiciSenzaPrezzo ?? [];
  y = riquadri(doc, y, [
    { etichetta: "Fiorenzuola", valore: `${num(t.pezzi?.fio)} pz`, sotto: `${num(t.litri?.fio, 2)} litri` },
    { etichetta: "Napoli", valore: `${num(t.pezzi?.nap)} pz`, sotto: `${num(t.litri?.nap, 2)} litri` },
    { etichetta: "Totale", valore: `${num(t.totalePezzi)} pz`, sotto: `${num(t.cartoni, 2)} cartoni · ${num(t.totaleLitri, 2)} litri · ${plurale(lista.length, "codice", "codici")}` },
    {
      etichetta: "Imponibile stimato",
      valore: èNumero(t.imponibile) ? eur(t.imponibile) : "—",
      sotto: "(netto, esclusi CONOU e IVA)",
      sotto2: senza.length ? `Prezzi mancanti: ${senza.slice(0, 3).join(", ")}${senza.length > 3 ? "…" : ""}` : "Nessun prezzo mancante",
    },
  ]);

  if (!lista.length) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(11);
    doc.setTextColor(...rgb(ANTRACITE));
    doc.text("Nessun lubrificante con quantità inserita in questo ordine.", PAG.m, y + 6);
  } else {
    const cols = [
      { t: "Codice", w: 17 },
      { t: "Prodotto", w: 50 },
      { t: "SAE", w: 12, allinea: "center" },
      { t: "Confezione", w: 16, allinea: "center" },
      { t: "Netto/pz", w: 14, allinea: "right" },
      { t: "Netto/L", w: 14, allinea: "right" },
      { t: "Fio", w: 9, allinea: "center" },
      { t: "Nap", w: 9, allinea: "center" },
      { t: "Tot", w: 9, allinea: "center" },
      { t: "Cartoni", w: 11, allinea: "center" },
      { t: "Litri", w: 11, allinea: "center" },
    ];
    autoTable(doc, {
      ...opzioniTabella(cols),
      startY: y,
      head: [cols.map((c) => c.t)],
      body: lista.map((r) => {
        const tot = n(r.fio) + n(r.nap);
        return [
          pdfTesto(r.codice),
          pdfTesto(r.prodotto),
          pdfTesto(r.sae),
          pdfTesto(r.confezione),
          èNumero(r.nettoPezzo) ? eur(r.nettoPezzo, 3) : "N.D",
          èNumero(r.nettoLitro) ? eur(r.nettoLitro, 3) : "N.D",
          n(r.fio) || "",
          n(r.nap) || "",
          tot,
          n(r.pezziCartone) > 0 ? num(tot / n(r.pezziCartone), 2) : "—",
          èNumero(r.litri) ? num(tot * n(r.litri), 2) : "—",
        ];
      }),
    });
    y = quotaDopo(doc, y) + 6;
    barra(
      doc,
      y,
      `TOTALE ORDINE — ${plurale(lista.length, "codice", "codici")} · ${num(t.cartoni, 2)} cartoni · ${num(t.totaleLitri, 2)} litri · Imponibile stimato ${èNumero(t.imponibile) ? eur(t.imponibile) : "—"}`,
      `FIO ${num(t.pezzi?.fio)}     NAP ${num(t.pezzi?.nap)}     TOT ${num(t.totalePezzi)}`,
    );
  }
  piede(doc, "Centro Ricambi Auto — Ordine lubrificanti");
  return doc.output("arraybuffer");
}

export async function esportaLubPdf({ ordine, fornitore, righe, totali }) {
  const logo = await caricaLogo();
  const byte = await costruisciLubPdf({ ordine, fornitore, righe, totali }, logo);
  scarica(byte, `${nomeFile(ordine?.titolo)}_Lubrificanti.pdf`, MIME_PDF);
}

/* ---------- 5 e 6. Catalogo interno ---------- */

/* Listino L2F: quello scritto, altrimenti il listino PUX per il coefficiente delle impostazioni. */
function listinoL2f(f, impostazioni) {
  if (èNumero(f.listino_l2f)) return Number(f.listino_l2f);
  const coef = impostazioni?.listino_da_riferimento?.coefficiente;
  return èNumero(f.listino_pux) && èNumero(coef) ? Number(f.listino_pux) * Number(coef) : null;
}

/* Margini della categoria: [{ etichetta, divisore }]. */
const margini = (impostazioni, cat) => impostazioni?.margini_filtri?.[cat] ?? [];
const conMargine = (prezzo, m) => (èNumero(prezzo) && èNumero(m.divisore) && Number(m.divisore) !== 0 ? Number(prezzo) / Number(m.divisore) : null);

/* Costo di un kit = somma prezzo × quantità dei componenti; manca = almeno un prezzo mancante. */
function costoKit(k) {
  let costo = 0;
  let manca = false;
  for (const c of k.componenti ?? []) {
    if (èNumero(c.prezzo)) costo += Number(c.prezzo) * (èNumero(c.quantita) ? Number(c.quantita) : 1);
    else manca = true;
  }
  return { costo, manca };
}

const nomeCat = (id) => CATEGORIE.find((c) => c.id === id)?.nome ?? String(id ?? "");

export async function costruisciCatalogoExcel({ filtri, kit, impostazioni, fornitore }) {
  const wb = await nuovoLibro();
  const nomeF = fornitore?.nome ?? "fornitore";
  for (const cat of CATEGORIE) {
    const lista = (filtri ?? []).filter((f) => f.categoria === cat.id);
    const mar = margini(impostazioni, cat.id);
    const conZaffo = cat.id === "abitacolo";
    const cols = [
      { titolo: `Rif. ${nomeF}`, larghezza: 20, k: "rif" },
      { titolo: "PURFLUX", larghezza: 15, k: "purflux" },
      { titolo: "TECNOCAR", larghezza: 15, k: "tecnocar" },
      ...(conZaffo ? [{ titolo: "ZAFFO", larghezza: 15, k: "zaffo" }] : []),
      { titolo: "UFI", larghezza: 15, k: "ufi" },
      { titolo: "PREZZO", larghezza: 12, k: "prezzo" },
      { titolo: "CODICE L2F", larghezza: 16, k: "codice" },
      { titolo: "BARCODE", larghezza: 18, k: "barcode" },
      { titolo: "LISTINO PUX", larghezza: 12, k: "pux" },
      { titolo: "LISTINO L2F", larghezza: 12, k: "l2f" },
      { titolo: "XNG SUD", larghezza: 11, k: "sud" },
      { titolo: "XNG NORD", larghezza: 11, k: "nord" },
      ...mar.map((m, i) => ({ titolo: String(m.etichetta ?? `Margine ${i + 1}`), larghezza: 13, k: `m${i}` })),
      { titolo: "CATALOGO", larghezza: 10, k: "catalogo" },
      { titolo: "ABC", larghezza: 7, k: "abc" },
      { titolo: "ATTIVO", larghezza: 8, k: "attivo" },
    ];
    const pos = Object.fromEntries(cols.map((c, i) => [c.k, i + 1]));
    const ws = nuovoFoglio(wb, `Filtri ${cat.nome}`, cols);
    const soldi = (riga, k, v) => {
      if (!èNumero(v)) return;
      riga.getCell(pos[k]).value = Number(v);
      riga.getCell(pos[k]).numFmt = FMT_PREZZO;
    };
    lista.forEach((f, i) => {
      const riga = ws.addRow([]);
      testo(riga.getCell(pos.rif), f.rif_fornitore);
      for (const k of ["purflux", "tecnocar", "zaffo", "ufi"]) if (pos[k]) testo(riga.getCell(pos[k]), f[k]);
      testo(riga.getCell(pos.codice), f.codice_l2f);
      testo(riga.getCell(pos.barcode), f.barcode);
      if (èNumero(f.prezzo)) soldi(riga, "prezzo", f.prezzo);
      else riga.getCell(pos.prezzo).value = f.prezzo_nota ? String(f.prezzo_nota) : "N.D";
      soldi(riga, "pux", f.listino_pux);
      soldi(riga, "l2f", listinoL2f(f, impostazioni));
      soldi(riga, "sud", f.xng_sud);
      soldi(riga, "nord", f.xng_nord);
      mar.forEach((m, j) => {
        const v = conMargine(f.prezzo, m);
        if (v === null) return;
        const cella = riga.getCell(pos[`m${j}`]);
        cella.value = { formula: `${lettera(pos.prezzo)}${riga.number}/${Number(m.divisore)}`, result: v };
        cella.numFmt = FMT_PREZZO;
      });
      riga.getCell(pos.catalogo).value = f.catalogo ? "SI" : null;
      riga.getCell(pos.abc).value = f.abc ? String(f.abc) : null;
      riga.getCell(pos.attivo).value = f.attivo === false ? "NO" : "SI";
      for (const k of ["catalogo", "abc", "attivo"]) riga.getCell(pos[k]).alignment = { horizontal: "center" };
      zebra(riga, i, cols.length);
    });
  }

  // foglio Kit: una riga per componente
  const colsKit = [
    { titolo: "CODICE KIT", larghezza: 16 },
    { titolo: "DESCRIZIONE", larghezza: 40 },
    { titolo: "CODICE L2F COMPONENTE", larghezza: 22 },
    { titolo: "CATEGORIA", larghezza: 13 },
    { titolo: "QUANTITÀ", larghezza: 10 },
    { titolo: "PREZZO", larghezza: 12 },
    { titolo: "LISTINO KIT", larghezza: 12 },
    { titolo: "NETTO KIT", larghezza: 12 },
    { titolo: "NOTE", larghezza: 40 },
  ];
  const wk = nuovoFoglio(wb, "Kit", colsKit);
  let i = 0;
  for (const k of kit ?? []) {
    const comp = k.componenti?.length ? k.componenti : [null];
    for (const c of comp) {
      const riga = wk.addRow([]);
      testo(riga.getCell(1), k.codice);
      testo(riga.getCell(2), k.descrizione);
      if (c) {
        testo(riga.getCell(3), c.codice);
        riga.getCell(4).value = nomeCat(c.categoria);
        if (èNumero(c.quantita)) riga.getCell(5).value = Number(c.quantita);
        if (èNumero(c.prezzo)) {
          riga.getCell(6).value = Number(c.prezzo);
          riga.getCell(6).numFmt = FMT_PREZZO;
        }
      }
      if (èNumero(k.listino)) {
        riga.getCell(7).value = Number(k.listino);
        riga.getCell(7).numFmt = FMT_PREZZO;
      }
      if (èNumero(k.netto)) {
        riga.getCell(8).value = Number(k.netto);
        riga.getCell(8).numFmt = FMT_PREZZO;
      }
      testo(riga.getCell(9), k.note);
      riga.getCell(5).alignment = { horizontal: "center" };
      zebra(riga, i++, colsKit.length);
    }
  }
  return wb.xlsx.writeBuffer();
}

export async function esportaCatalogoExcel({ filtri, kit, impostazioni, fornitore }) {
  const byte = await costruisciCatalogoExcel({ filtri, kit, impostazioni, fornitore });
  scarica(byte, "Catalogo_Filtri_L2F.xlsx", MIME_XLSX);
}

export async function costruisciCatalogoPdf({ filtri, kit, impostazioni, fornitore }, logo = null) {
  const { doc, autoTable } = await nuovoPdf();
  const nomeF = fornitore?.nome ?? "fornitore";
  const f = filtri ?? [];
  const k = kit ?? [];
  let y = fascia(doc, logo, "CATALOGO FILTRI E KIT L2F — USO INTERNO", `${plurale(f.length, "filtro", "filtri")} e ${plurale(k.length, "kit", "kit")}`);

  for (const cat of CATEGORIE) {
    const lista = f.filter((x) => x.categoria === cat.id);
    if (!lista.length) continue;
    const mar = margini(impostazioni, cat.id);
    const cols = [
      { t: "Codice L2F", w: 17 },
      { t: `Rif. ${nomeF}`, w: 20 },
      { t: "Purflux", w: 17 },
      { t: "UFI", w: 15 },
      { t: "EAN", w: 21 },
      { t: "Prezzo", w: 13, allinea: "right" },
      { t: "Listino L2F", w: 14, allinea: "right" },
      ...mar.map((m, i) => ({ t: pdfTesto(m.etichetta ?? `Margine ${i + 1}`), w: 14, allinea: "right" })),
    ];
    y = titoloSezione(doc, y, `${cat.nome.toUpperCase()}  —  ${plurale(lista.length, "filtro", "filtri")}`);
    autoTable(doc, {
      ...opzioniTabella(cols),
      startY: y,
      head: [cols.map((c) => c.t)],
      body: lista.map((x) => [
        pdfTesto(x.codice_l2f),
        pdfTesto(x.rif_fornitore),
        pdfTesto(x.purflux),
        pdfTesto(x.ufi),
        pdfTesto(x.barcode),
        èNumero(x.prezzo) ? eur(x.prezzo, 3) : pdfTesto(x.prezzo_nota || "N.D"),
        eur(listinoL2f(x, impostazioni), 2),
        ...mar.map((m) => {
          const v = conMargine(x.prezzo, m);
          return v === null ? "—" : eur(v, 3);
        }),
      ]),
    });
    y = quotaDopo(doc, y) + 6;
  }

  if (k.length) {
    const cols = [
      { t: "Codice kit", w: 15 },
      { t: "Descrizione", w: 34 },
      { t: "Componenti", w: 50 },
      { t: "Costo", w: 13, allinea: "right" },
      { t: "Listino", w: 13, allinea: "right" },
      { t: "Netto", w: 13, allinea: "right" },
      { t: "Margine %", w: 11, allinea: "right" },
    ];
    y = titoloSezione(doc, y, `KIT  —  ${plurale(k.length, "kit", "kit")}`);
    autoTable(doc, {
      ...opzioniTabella(cols),
      startY: y,
      head: [cols.map((c) => c.t)],
      body: k.map((x) => {
        const { costo, manca } = costoKit(x);
        const comp = (x.componenti ?? []).map((c) => `${n(c.quantita) > 1 ? `${n(c.quantita)}x ` : ""}${c.codice}`).join(" + ");
        const marg = èNumero(x.netto) && Number(x.netto) > 0 ? `${num(((Number(x.netto) - costo) / Number(x.netto)) * 100, 1, 1)} %` : "—";
        return [pdfTesto(x.codice), pdfTesto(x.descrizione), pdfTesto(comp), (x.componenti?.length ? eur(costo, 2) + (manca ? "*" : "") : "—"), eur(x.listino, 2), eur(x.netto, 2), marg];
      }),
    });
    y = quotaDopo(doc, y) + 4;
    doc.setFont("helvetica", "italic");
    doc.setFontSize(7.5);
    doc.setTextColor(90, 96, 93);
    if (y < LIMITE) doc.text("* costo parziale: manca il prezzo di almeno un componente.", PAG.m, y);
  }
  piede(doc, "Centro Ricambi Auto — Catalogo filtri L2F, uso interno");
  return doc.output("arraybuffer");
}

export async function esportaCatalogoPdf({ filtri, kit, impostazioni, fornitore }) {
  const logo = await caricaLogo();
  const byte = await costruisciCatalogoPdf({ filtri, kit, impostazioni, fornitore }, logo);
  scarica(byte, "Catalogo_Filtri_L2F.pdf", MIME_PDF);
}
