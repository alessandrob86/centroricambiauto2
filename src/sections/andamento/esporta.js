/* I file di «Andamento»: da un foglio (foglio.js) al PDF e all'Excel. Si carica solo quando si preme «Scarica».
   I file nascono nel browser di chi li chiede: i numeri non passano da nessun altro posto. */
import { nomeFile, scarica, pdfTesto, caricaLogo, nuovoLibro } from "../ordini/esporta.js";
import { MESI_CORTI } from "./leggi.js";
import { euro, conta, euroCorto, tacche } from "./conti.js";

const ANTRACITE = "272D2B", GIALLO = "FDC543", PRIMA = "AEB6B2", SU = "1F6B33", GIU = "A82C2A", CHIARO = "F4F5F3", GRIGIO = "5A605D";
const destra = (tipo) => tipo !== "testo" && tipo !== "mese";
/* Verde chi cresce, rosso chi cala; quello che si legge come zero resta del colore del testo. */
function colore(tipo, v) {
  if (tipo !== "diff" && tipo !== "quota") return null;
  if (typeof v !== "number") return tipo === "quota" && v && v !== "—" ? SU : null;
  return Math.abs(v) < (tipo === "diff" ? 0.5 : 0.0005) ? null : v > 0 ? SU : GIU;
}

/* ---------- Excel ---------- */

const FORMATO = { euro: '#,##0 "€";-#,##0 "€"', diff: '+#,##0 "€";-#,##0 "€";0 "€"', conta: "#,##0", quota: "+0.0%;-0.0%;0.0%", "conta%": "0%", mese: "mmm yyyy", testo: "@" };
const pieno = (argb) => ({ type: "pattern", pattern: "solid", fgColor: { argb: `FF${argb}` } });
const lettera = (i) => (i > 26 ? String.fromCharCode(64 + Math.floor((i - 1) / 26)) : "") + String.fromCharCode(65 + ((i - 1) % 26));

/* Un importo resta un numero (con i centesimi, anche se si vedono gli euro interi), un codice resta testo con i suoi zeri. */
function cella(c, tipo, v, dopoNumero = false) {
  if (v == null || v === "") return;
  c.value = tipo === "mese" ? new Date(Date.UTC(Math.floor(v / 100), (v % 100) - 1, 1)) : tipo === "testo" ? String(v) : typeof v === "number" && tipo !== "quota" ? Math.round(v * 100) / 100 : v;
  if (typeof v === "number" || tipo === "testo") c.numFmt = FORMATO[tipo];
  c.alignment = { horizontal: destra(tipo) ? "right" : "left", vertical: "middle", indent: dopoNumero && !destra(tipo) ? 1 : 0 };
  const k = colore(tipo, v);
  if (k) c.font = { color: { argb: `FF${k}` } };
}

export async function costruisciExcel(f) {
  const wb = await nuovoLibro();
  const ws = wb.addWorksheet(f.elenco ? "Clienti" : "Andamento");
  const largo = Math.max(...f.tabelle.map((t) => t.colonne.length), 2);
  for (let i = 1; i <= largo; i += 1) {
    const w = f.elenco ? f.tabelle[0].colonne[i - 1].w * 0.78 : i === 1 ? 46 : 21;
    ws.getColumn(i).width = Math.max(11, w);
  }
  const scritta = (testo, font, alta) => { const r = ws.addRow([testo]); r.getCell(1).font = font; if (alta) r.height = alta; return r; };
  scritta(f.titolo, { bold: true, size: 16, color: { argb: `FF${ANTRACITE}` } }, 24);
  scritta(f.filtri.map(([k, v]) => `${k}: ${v}`).join("  ·  "), { size: 11, color: { argb: `FF${GRIGIO}` } });
  const note = [f.elenco && f.tabelle[0].spiega, ...f.note].filter(Boolean).join(" ");
  if (note) scritta(note, { size: 11, italic: true, color: { argb: `FF${GRIGIO}` } });
  if (f.numeri.length) {
    ws.addRow([]);
    for (const n of f.numeri) {
      const r = ws.addRow([n.nome]); r.getCell(1).font = { bold: true };
      cella(r.getCell(2), n.tipo, n.valore); r.getCell(2).font = { bold: true, size: 13 };
      if (n.sotto) { r.getCell(3).value = n.sotto; r.getCell(3).alignment = { vertical: "middle", indent: 1 }; r.getCell(3).font = { color: { argb: `FF${n.verso === "su" ? SU : n.verso === "giu" ? GIU : GRIGIO}` } }; }
      r.height = 20;
    }
  }
  for (const t of f.tabelle) {
    if (!f.elenco) {
      ws.addRow([]);
      scritta(t.titolo, { bold: true, size: 13, color: { argb: `FF${ANTRACITE}` } }, 20);
      if (t.spiega) scritta(t.spiega, { size: 11, italic: true, color: { argb: `FF${GRIGIO}` } });
    }
    const dopo = t.colonne.map((c, i) => i > 0 && destra(t.colonne[i - 1].tipo));
    const testa = ws.addRow(t.colonne.map((c) => c.t)); testa.height = 32;
    testa.eachCell((c, i) => {
      c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = pieno(ANTRACITE); c.border = { bottom: { style: "medium", color: { argb: `FF${GIALLO}` } } };
      c.alignment = { horizontal: destra(t.colonne[i - 1].tipo) ? "right" : "left", vertical: "middle", wrapText: true, indent: dopo[i - 1] && !destra(t.colonne[i - 1].tipo) ? 1 : 0 };
    });
    for (const riga of t.righe) { const r = ws.addRow([]); t.colonne.forEach((c, i) => cella(r.getCell(i + 1), c.tipo, riga[i], dopo[i])); }
    if (!t.totale) continue;
    /* Il totale segue i filtri che uno mette poi in Excel: somma solo le righe che si vedono. */
    const da = testa.number + 1, a = testa.number + t.righe.length, tot = ws.addRow([]), posto = (tipo) => t.colonne.findIndex((c) => c.tipo === tipo) + 1;
    t.colonne.forEach((c, i) => {
      const x = tot.getCell(i + 1), v = t.totale[i], L = lettera(i + 1);
      cella(x, c.tipo, v);
      if (v != null && (c.tipo === "euro" || c.tipo === "diff")) x.value = { formula: `SUBTOTAL(109,${L}${da}:${L}${a})`, result: Math.round(v * 100) / 100 };
      if (c.tipo === "quota" && typeof v === "number") { const D = `${lettera(posto("diff"))}${tot.number}`, P = `${lettera(posto("diff") - 1)}${tot.number}`; x.value = { formula: `IF(${P}>0,${D}/${P},"")`, result: v }; }
      x.font = { ...x.font, bold: true }; x.fill = pieno("FEF0CC"); x.border = { top: { style: "medium", color: { argb: `FF${ANTRACITE}` } } };
    });
    ws.autoFilter = { from: { row: testa.number, column: 1 }, to: { row: a, column: t.colonne.length } };
    ws.views = [{ state: "frozen", ySplit: testa.number, xSplit: 0 }];
    ws.pageSetup.printTitlesRow = `${testa.number}:${testa.number}`;
  }
  Object.assign(ws.pageSetup, { paperSize: 9, orientation: f.elenco ? "landscape" : "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 });
  return wb.xlsx.writeBuffer();
}

/* ---------- PDF ---------- */

const rgb = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
const M = 12;                                    // il margine, in millimetri
const t_ = (x) => pdfTesto(String(x ?? "").replace(/\u2212/g, "-"));
const SCRIVI = {
  euro, conta, testo: String, "conta%": (v) => `${conta(v * 100)}%`, mese: (v) => `${MESI_CORTI[(v % 100) - 1]} ${Math.floor(v / 100)}`,
  diff: (v) => `${v > 0 ? "+" : ""}${euro(v)}`,
  quota: (v) => (typeof v === "string" ? v : `${v > 0 ? "+" : ""}${(Math.abs(v) < 0.0005 ? 0 : v * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, minimumFractionDigits: 1, useGrouping: "always" })}%`),
};
const scritto = (tipo, v) => (v == null || v === "" ? "" : t_(SCRIVI[tipo](v)));

export async function costruisciPdf(f, logo = null) {
  const { jsPDF } = await import("jspdf"), { autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ orientation: f.elenco ? "landscape" : "portrait", unit: "mm", format: "a4", compress: true });
  const L = doc.internal.pageSize.getWidth(), A = doc.internal.pageSize.getHeight(), W = L - M * 2, FONDO = A - 15;
  const penna = (peso, misura, tinta) => { doc.setFont("helvetica", peso); doc.setFontSize(misura); doc.setTextColor(...rgb(tinta)); };
  const spazio = (y, serve) => { if (y + serve <= FONDO) return y; doc.addPage(); return M + 2; };
  /* Un testo che va a capo da solo; torna la quota sotto. */
  const paragrafo = (testo, y, misura = 9) => { penna("normal", misura, GRIGIO); const r = doc.splitTextToSize(t_(testo), W); doc.text(r, M, y); return y + r.length * misura * 0.42; };

  /* la fascia: logo e titolo */
  doc.setFillColor(...rgb(ANTRACITE)); doc.rect(0, 0, L, 25, "F"); doc.setFillColor(...rgb(GIALLO)); doc.rect(0, 25, L, 1.4, "F");
  let x = M;
  if (logo) try { const { width, height } = doc.getImageProperties(logo), h = 17, w = (h * width) / height; doc.addImage(logo, "PNG", M, 4, w, h, undefined, "FAST"); x = M + w + 7; } catch { /* senza logo */ }
  penna("bold", 15, "FFFFFF"); const titolo = doc.splitTextToSize(t_(f.titolo), L - M - x).slice(0, 2);
  if (titolo.length > 1) { doc.setFontSize(12); doc.text(doc.splitTextToSize(t_(f.titolo), L - M - x).slice(0, 2), x, 8.5); } else doc.text(titolo, x, 11.5);
  penna("normal", 10, GIALLO); doc.text(t_(f.sotto), x, 19);

  let y = paragrafo(f.filtri.map(([k, v]) => `${k}: ${v}`).join("   ·   "), 33);
  if (f.elenco && f.tabelle[0].spiega) y = paragrafo(f.tabelle[0].spiega, y + 0.6);
  if (f.note.length) y = paragrafo(f.note.join(" "), y + 0.6);
  y += 1.5;

  if (f.numeri.length) {
    const n = f.numeri.length, per = n === 4 ? 2 : n, w = (W - 4 * (per - 1)) / per;
    penna("normal", 8, GRIGIO); const sotto = f.numeri.map((k) => (k.sotto ? doc.splitTextToSize(t_(k.sotto), w - 8) : [])), alti = 17.5 + 3.4 * Math.max(1, ...sotto.map((s) => s.length));
    f.numeri.forEach((k, i) => {
      const qx = M + (i % per) * (w + 4), qy = y + Math.floor(i / per) * (alti + 4);
      doc.setFillColor(...rgb(CHIARO)); doc.rect(qx, qy, w, alti, "F"); doc.setFillColor(...rgb(i ? PRIMA : GIALLO)); doc.rect(qx, qy, w, 1, "F");
      penna("normal", 8.5, GRIGIO); doc.text(doc.splitTextToSize(t_(k.nome), w - 8)[0], qx + 4, qy + 6);
      penna("bold", 15, ANTRACITE); doc.text(scritto(k.tipo, k.valore), qx + 4, qy + 12.8);
      penna("normal", 8, k.verso === "su" ? SU : k.verso === "giu" ? GIU : GRIGIO); if (k.sotto) doc.text(sotto[i], qx + 4, qy + 18);
    });
    y += Math.ceil(n / per) * (alti + 4) + 2;
  }

  /* le colonne dei mesi, come sullo schermo */
  const g = f.grafico, valori = g?.righe.flatMap((r) => [r.ora ?? 0, r.prima ?? 0]) ?? [];
  if (g && Math.max(...valori) > 0) {
    const H = 46; y = spazio(y, H + 18);
    penna("bold", 12, ANTRACITE); doc.text("Mese per mese", M, y + 4);
    let lx = L - M; penna("normal", 9, GRIGIO);
    [[g.nomi[1], PRIMA], [g.nomi[0], ANTRACITE]].forEach(([nome, tinta]) => { if (!nome) return; const s = t_(nome); lx -= doc.getTextWidth(s); doc.text(s, lx, y + 4); lx -= 4; doc.setFillColor(...rgb(tinta)); doc.rect(lx, y + 1.5, 2.6, 2.6, "F"); lx -= 6; });
    const base = y + 8 + H, tt = tacche(Math.max(...valori)), cima = tt[tt.length - 1], sx = M + 16, larga = (L - M - sx) / g.righe.length, haDue = g.nomi[1] != null && !g.fila;
    doc.setLineWidth(0.15); doc.setDrawColor(222, 226, 224); penna("normal", 7.5, GRIGIO);
    for (const v of tt) { const q = base - (v / cima) * H; doc.line(sx, q, L - M, q); doc.text(t_(euroCorto(v)), sx - 2, q + 1, { align: "right" }); }
    const spessa = Math.min(haDue ? 6 : 12, larga * (haDue ? 0.36 : 0.6));
    g.righe.forEach((r, i) => {
      const c = sx + larga * (i + 0.5), alta = (v) => (Math.max(0, v) / cima) * H;
      if (r.prima != null) { doc.setFillColor(...rgb(PRIMA)); doc.rect(haDue ? c - spessa - 0.3 : c - spessa / 2, base - alta(r.prima), spessa, alta(r.prima), "F"); }
      if (r.ora != null) { doc.setFillColor(...rgb(ANTRACITE)); doc.rect(haDue ? c + 0.3 : c - spessa / 2, base - alta(r.ora), spessa, alta(r.ora), "F"); }
      penna("normal", g.righe.length > 14 ? 6 : 7.5, GRIGIO); doc.text(t_(r.corto), c, base + 4, { align: "center" });
    });
    y = base + 10;
  }

  for (const t of f.tabelle) {
    const alta = 14 + t.righe.length * 6;
    if (!f.elenco) {
      y = spazio(y, t.righe.length <= 14 ? alta : 40);
      if (!(g && t.titolo === "Mese per mese")) { penna("bold", 12, ANTRACITE); doc.text(t_(t.titolo), M, y + 4); y += 6.5; if (t.spiega) y = paragrafo(t.spiega, y + 2, 8.5); }
    }
    const peso = t.colonne.reduce((s, c) => s + c.w, 0), stretta = f.elenco || t.colonne.length < 6 ? 1 : 0.95;
    const riga = (r) => r.map((v, i) => { const k = colore(t.colonne[i].tipo, v); return { content: scritto(t.colonne[i].tipo, v), styles: { halign: destra(t.colonne[i].tipo) ? "right" : "left", ...(k ? { textColor: rgb(k) } : {}) } }; });
    autoTable(doc, {
      startY: y, theme: "plain", margin: { left: M, right: M, top: M + 2, bottom: 15 }, showFoot: "lastPage", rowPageBreak: "avoid",
      head: [t.colonne.map((c) => ({ content: t_(c.t), styles: { halign: destra(c.tipo) ? "right" : "left" } }))],
      body: t.righe.map(riga), foot: t.totale ? [riga(t.totale)] : undefined,
      styles: { font: "helvetica", fontSize: (f.elenco ? 8 : 9) * stretta, cellPadding: { top: 1.25, bottom: 1.25, left: 1.4, right: 1.4 }, textColor: rgb(ANTRACITE), overflow: "linebreak", valign: "middle", lineColor: [226, 229, 227], lineWidth: { bottom: 0.15 } },
      headStyles: { fillColor: rgb(ANTRACITE), textColor: [255, 255, 255], fontStyle: "bold", valign: "middle" },
      footStyles: { fillColor: [254, 240, 204], textColor: rgb(ANTRACITE), fontStyle: "bold" },
      columnStyles: Object.fromEntries(t.colonne.map((c, i) => [i, { cellWidth: (c.w * W) / peso, halign: destra(c.tipo) ? "right" : "left" }])),
    });
    y = doc.lastAutoTable.finalY + 8;
  }

  const pagine = doc.getNumberOfPages(), oggi = new Date().toLocaleDateString("it-IT");
  for (let i = 1; i <= pagine; i += 1) { doc.setPage(i); penna("normal", 8, GRIGIO); doc.text(doc.splitTextToSize(t_(`${f.titolo} · ${f.sotto}`), W - 48)[0], M, A - 7); doc.text(`${oggi} - pagina ${i} di ${pagine}`, L - M, A - 7, { align: "right" }); }
  return doc.output("arraybuffer");
}

export async function esporta(formato, f) {
  const pdf = formato === "pdf", byte = pdf ? await costruisciPdf(f, await caricaLogo()) : await costruisciExcel(f);
  scarica(byte, `${nomeFile(f.nome)}.${pdf ? "pdf" : "xlsx"}`, pdf ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}
