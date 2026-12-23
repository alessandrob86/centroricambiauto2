/* Un giro completo: prende il turno, legge il foglio, confronta, scrive, ricontrolla, registra.
   Rete e database arrivano da fuori (`google` e `db`), così i test usano un foglio finto. */
import { CAMPI, SCHEDE, colonneMancanti, confronta, leggiScheda, rimedi, verifica } from "./confronta.js";

const aspetta = (ms) => new Promise((ok) => setTimeout(ok, ms));
const q = (titolo) => `'${titolo.replace(/'/g, "''")}'`;
const cella = (v) => (v === "" ? {} : { userEnteredValue: typeof v === "number" ? { numberValue: v } : { stringValue: String(v) } });   // mai una formula; "" svuota la cella

/** Le richieste per Google, in un ordine che non sposta le righe sotto i piedi:
    prima le celle e i segni (posizioni di adesso), poi le righe nuove dal basso verso l'alto. */
export function richieste(esito, fogli, idScheda, oggi) {
  const r = [];
  for (const c of esito.celle) {
    r.push({ updateCells: {
      range: { sheetId: idScheda[c.tipo], startRowIndex: c.riga, endRowIndex: c.riga + 1, startColumnIndex: fogli[c.tipo].colonna[c.campo], endColumnIndex: fogli[c.tipo].colonna[c.campo] + 1 },
      rows: [{ values: [cella(c.valore)] }], fields: "userEnteredValue",
    } });
  }
  for (const s of esito.segni) {
    const f = fogli[s.tipo];
    r.push({ repeatCell: {
      range: { sheetId: idScheda[s.tipo], startRowIndex: s.riga, endRowIndex: s.riga + 1, startColumnIndex: 0, endColumnIndex: f.titoli.length },
      cell: { userEnteredFormat: { textFormat: { strikethrough: s.tolto } } }, fields: "userEnteredFormat.textFormat.strikethrough",
    } });
    r.push({ updateCells: {
      range: { sheetId: idScheda[s.tipo], startRowIndex: s.riga, endRowIndex: s.riga + 1, startColumnIndex: f.colonna.codice_l2f, endColumnIndex: f.colonna.codice_l2f + 1 },
      rows: [{ values: [s.tolto ? { note: `Eliminato da «Ordini ai fornitori» il ${oggi}. Il prodotto sul sito non è stato toccato.` } : {}] }], fields: "note",
    } });
  }
  const ordine = esito.nuove.map((n, i) => ({ ...n, i })).sort((a, b) => b.dopo - a.dopo || b.i - a.i);
  for (const n of ordine) {
    const f = fogli[n.tipo];
    const range = { sheetId: idScheda[n.tipo], startRowIndex: n.dopo + 1, endRowIndex: n.dopo + 2 };
    r.push({ insertDimension: { range: { sheetId: idScheda[n.tipo], dimension: "ROWS", startIndex: n.dopo + 1, endIndex: n.dopo + 2 }, inheritFromBefore: n.dopo > 0 } });
    r.push({ updateCells: {
      range: { ...range, startColumnIndex: 0, endColumnIndex: f.titoli.length },
      rows: [{ values: f.titoli.map((t) => (n.valori[t] === undefined ? {} : cella(n.valori[t]))) }], fields: "userEnteredValue",
    } });
    r.push({ repeatCell: {   // la riga sopra può essere barrata: quella nuova no
      range: { ...range, startColumnIndex: 0, endColumnIndex: f.titoli.length },
      cell: { userEnteredFormat: { textFormat: { strikethrough: false } } }, fields: "userEnteredFormat.textFormat.strikethrough",
    } });
  }
  return r;
}

export async function giro(opzioni) {
  const { google, db, scelte = [], attesa = 1500, tentativi = 8, secondo = false, oggi = new Date().toLocaleDateString("it-IT", { timeZone: "Europe/Rome" }) } = opzioni;
  /* Un giro per volta: se ce n'è già uno, si aspetta che finisca. */
  let dati = null;
  for (let i = 0; i < tentativi; i++) {
    dati = await db.inizia();
    if (dati) break;
    if (i < tentativi - 1) await aspetta(attesa);
  }
  if (!dati) return { occupato: true };

  let chiuso = false;
  try {
    const titoli = Object.values(SCHEDE);
    const meta = await google("GET", "?fields=sheets.properties(sheetId,title)");
    const idPerTitolo = new Map((meta.sheets ?? []).map((s) => [s.properties.title, s.properties.sheetId]));
    const mancanti = titoli.filter((t) => !idPerTitolo.has(t));
    if (mancanti.length) throw new Error(`Nel foglio non trovo la scheda «${mancanti.join("», «")}».`);
    const idScheda = Object.fromEntries(Object.entries(SCHEDE).map(([tipo, t]) => [tipo, idPerTitolo.get(t)]));
    const leggi = async (resa) => {
      const d = await google("GET", `/values:batchGet?${titoli.map((t) => `ranges=${encodeURIComponent(q(t))}`).join("&")}&valueRenderOption=${resa}`);
      return Object.fromEntries(Object.keys(SCHEDE).map((tipo, i) => [tipo, leggiScheda(d.valueRanges?.[i]?.values ?? [])]));
    };
    const fogli = await leggi("UNFORMATTED_VALUE");
    for (const tipo of Object.keys(SCHEDE)) {
      const m = colonneMancanti(tipo, fogli[tipo]);
      if (m.length) throw new Error(`Nella scheda «${SCHEDE[tipo]}» manca la colonna «${m.join("», «")}».`);
    }

    const esito = confronta({ ...dati, fogli, scelte });

    /* Una cella con una formula non si sostituisce con un numero: lo decide una persona. */
    if (esito.celle.length) {
      const formule = await leggi("FORMULA");
      esito.celle = esito.celle.filter((c) => {
        const contenuto = formule[c.tipo].celle[c.riga]?.[fogli[c.tipo].colonna[c.campo]];
        if (typeof contenuto !== "string" || !contenuto.startsWith("=")) return true;
        const s = esito.stato.find((x) => x.tipo === c.tipo && x.id === c.id);
        if (CAMPI[c.tipo][c.campo] === "prezzo") {
          s.problemi.push({ campo: c.campo, motivo: "formula", foglio: c.prima, ordini: c.valore, riga: c.riga + 1 });
          s.ultimo[c.campo] = c.prima;
        }
        return false;
      });
    }

    const lavori = richieste(esito, fogli, idScheda, oggi);
    let male = new Set();
    if (lavori.length) {
      await google("POST", ":batchUpdate", { requests: lavori });
      const dopo = await leggi("UNFORMATTED_VALUE");
      male = verifica(esito, dopo);
      const daRimettere = rimedi(esito, male, fogli, dopo);
      if (daRimettere.length) await google("POST", ":batchUpdate", { requests: richieste({ celle: daRimettere, segni: [], nuove: [] }, dopo, idScheda, oggi) });
    }

    /* Quello che non torna non si dà per fatto: al giro dopo si riprova. */
    const originale = new Map(dati.stato.map((s) => [`${s.tipo}:${s.id}`, s]));
    const statoFinale = [];
    for (const s of esito.stato) {
      const k = `${s.tipo}:${s.id}`;
      if (!male.has(k)) { statoFinale.push(s); continue; }
      const o = originale.get(k);
      if (o) statoFinale.push({ ...o, problemi: [{ campo: "riga", motivo: "verifica" }] });
    }
    const cambiato = (s) => {
      const o = originale.get(`${s.tipo}:${s.id}`);
      return !o || JSON.stringify([o.codice, ordinato(o.ultimo), o.problemi, o.fuori, o.eliminato]) !== JSON.stringify([s.codice, ordinato(s.ultimo), s.problemi, s.fuori, s.eliminato]);
    };
    const buono = (x) => !male.has(`${x.tipo}:${x.id}`);
    const rinominaBuona = esito.rinomina.filter((r) => esito.celle.some((c) => c.campo === "codice_l2f" && c.prima === r.da && buono(c)));

    await db.chiudi(dati.chiave, {
      ordini: esito.ordini.filter(buono).map(({ codice, ...x }) => x),
      stato: statoFinale.filter(cambiato), dimentica: esito.dimentica,
      crea: esito.crea, rinomina: rinominaBuona, testi: esito.testi,
    });
    chiuso = true;

    const fatto = {
      scritti: esito.celle.filter(buono).map(({ codice, campo, prima, valore }) => ({ codice, campo, prima, valore })),
      nuovi: esito.nuove.filter(buono).map((n) => n.codice),
      tolti: esito.segni.filter((s) => s.tolto).map((s) => s.codice),
      dalFoglio: esito.ordini.filter(buono).map(({ codice, campo, era, valore }) => ({ codice, campo, prima: era, valore })),
      ancoraInVendita: esito.ancoraInVendita,
      daDecidere: statoFinale.filter((s) => s.problemi.length).length,
    };
    if (!male.size || secondo) return fatto;
    /* Qualcosa non è andato al suo posto (foglio riordinato in quel momento): si rifà subito, una volta sola. */
    const bis = await giro({ ...opzioni, secondo: true });
    if (bis.occupato) return fatto;
    for (const k of ["scritti", "nuovi", "tolti", "dalFoglio", "ancoraInVendita"]) bis[k] = [...fatto[k], ...bis[k]];
    return bis;
  } finally {
    if (!chiuso) await db.lascia(dati.chiave).catch(() => {});
  }
}

const ordinato = (o) => Object.fromEntries(Object.entries(o ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)));
