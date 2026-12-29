/* Che cosa va nei file di «Andamento», senza React e senza librerie: si prova da solo.
   Ogni schermata descrive quello che si sta guardando una volta sola; PDF ed Excel
   (esporta.js) partono dalla stessa descrizione, quindi dicono le stesse cose.

   Un foglio: { nome, titolo, sotto, filtri: [[nome, valore]], numeri: [{ nome, valore, tipo, sotto, verso }],
                grafico, tabelle: [{ titolo, spiega, colonne: [{ t, tipo, w }], righe, totale }], note, elenco }
   Tipi di colonna: testo, euro, diff, conta, quota, mese. */
import { MESI, MESI_CORTI } from "./leggi.js";
import {
  euro, conta, controChe, senzaConfronto, nomeMesi, nomePeriodo, parole, variazione, righePeriodo, classifica, daRiprendere, nonFiniti, meseAnno, giorno, MINIMO,
} from "./conti.js";

const num = (x) => (x == null ? null : Number(x) || 0);
const primaMaiuscola = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
/** In cima a una colonna i mesi si scrivono corti: «gennaio–novembre 2025» → «Gen–nov 2025». */
const corti = (t) => primaMaiuscola(MESI.reduce((s, m, i) => s.replaceAll(m.toLowerCase(), MESI_CORTI[i].toLowerCase()), String(t).toLowerCase()));

/** Come va un cliente, detto di uno solo: le stesse parole delle etichette sullo schermo. */
const COME_VA = { fermi: "Non compra più", calo: "Compra molto meno", crescita: "In crescita", nuovi: "Nuovo" };
const COME_VA_PERIODO = { fermi: "Non ha comprato", calo: "Molto meno di prima", crescita: "In crescita", nuovi: "Prima non comprava" };

/** Di quanto è cambiato, per una cella: una quota da scrivere come percentuale, oppure una parola. */
export function quota(ora, prima, daZero) {
  const v = variazione(ora, prima, daZero);
  return !v ? null : v.quota ?? v.testo;
}

/** «+4,4% rispetto a gennaio–novembre 2025 (401.665 €)». */
function confronto(ora, prima, contro, daZero) {
  const v = variazione(ora, prima, daZero);
  return v ? { sotto: `${v.testo} ${contro} (${euro(prima)})`, verso: v.verso } : {};
}

/* I nomi delle colonne. Quando nel fatturato c'è anche un mese che non si confronta (dicembre a metà), il
   confronto ha una colonna in più con i soli mesi confrontati: così la differenza torna a chi rifà il conto. */
function colonneDi(d) {
  const p = d.periodo, m = d.mesi_confronto, intero = !m?.length || m.length === 12 || m[0] === 0;
  const { quando } = parole(d);
  const haPrima = d.tot.prima != null;
  const nomi = p ? [nomePeriodo(p.ora), nomePeriodo(p.prima)] : intero ? [String(d.anno), String(d.anno - 1)] : [`${nomeMesi(m)} ${d.anno}`, `${nomeMesi(m)} ${d.anno - 1}`];
  const aParte = haPrima && primaMaiuscola(nomi[0]) !== primaMaiuscola(quando) && Math.abs(num(d.tot.ora) - num(d.tot.ora_c)) >= 0.005;
  const daZero = p ? "da zero" : undefined;
  return {
    haPrima, daZero,
    colonne: [
      { t: haPrima ? corti(quando) : `Fatturato ${quando}`, tipo: "euro", w: 21 },
      ...(aParte ? [{ t: corti(nomi[0]), tipo: "euro", w: 21 }] : []),
      ...(haPrima ? [{ t: corti(nomi[1]), tipo: "euro", w: 21 }, { t: "Differenza", tipo: "diff", w: 21 }, { t: "%", tipo: "quota", w: 15 }] : []),
    ],
    celle: (r) => [
      num(r.ora), ...(aParte ? [num(r.ora_c)] : []),
      ...(haPrima ? [num(r.prima) ?? 0, (num(r.ora_c) ?? 0) - (num(r.prima) ?? 0), quota(r.ora_c, r.prima ?? 0, daZero)] : []),
    ],
  };
}

/** I filtri attivi, con le parole dello schermo. */
function filtriDi(d, filtri, { vedeTutto, agenti, mio }) {
  const { quando, contro } = parole(d);
  const chi = agenti.find((a) => a.id === filtri.agente)?.nome;
  return [
    [d.periodo ? "Periodo" : "Anno", primaMaiuscola(quando)],
    contro && ["Confronto", contro.replace(/^rispetto (al |ad |a )/, "")],
    ["Zona", filtri.zona ? d.zone.find((z) => z.id === filtri.zona)?.nome ?? filtri.zona : "Tutte"],
    vedeTutto ? ["Rappresentante", filtri.agente ? chi ?? "Uno solo" : "Tutti"] : mio && ["Rappresentante", mio.nome],
  ].filter(Boolean).map(([k, v]) => [k, primaMaiuscola(v)]);
}

/* Nel nome del file: la zona e la persona scelte. */
const sceltiIn = (filtri, d, agenti) => [d.zone.find((z) => z.id === filtri.zona)?.nome, agenti.find((a) => a.id === filtri.agente)?.nome].filter(Boolean);

const noteDi = (d) => [parole(d).avviso, nonFiniti(d.incompleti), !d.tot?.prima && d.tot?.prima !== 0 && parole(d).manca, d.aggiornato && `Ultimo caricamento: ${giorno(d.aggiornato)}.`].filter(Boolean);

/* I mesi: due serie, quella scelta e quella di confronto. */
function mesiAnno(mesi, anno) {
  const per = new Map(mesi.map((x) => [x.m, x])), haPrima = mesi.some((x) => x.prima != null);
  const righe = MESI.map((nome, i) => ({ nome, corto: nome.slice(0, 3), ora: num(per.get(i + 1)?.ora), prima: num(per.get(i + 1)?.prima) }));
  return { righe, nomi: [String(anno), haPrima ? String(anno - 1) : null] };
}
function mesiPeriodo(somme, p) {
  const righe = righePeriodo(somme, p).map((r) => ({ nome: r.nome, corto: `${r.corto} ${String(Math.floor(r.id / 100)).slice(2)}`, ora: num(r.ora), prima: num(r.prima) }));
  const contro = p.contro === "anno" ? p.mesi.map((q) => q - 100) : p.prima;
  return { righe, nomi: [primaMaiuscola(nomePeriodo(p.mesi)), righe.some((r) => r.prima != null) ? primaMaiuscola(nomePeriodo(contro)) : null], fila: p.contro !== "anno" };
}
function tabellaMesi({ righe, nomi, fila }, daZero) {
  const due = nomi[1] != null, aCoppie = due && !fila;
  return {
    titolo: "Mese per mese",
    colonne: [{ t: "Mese", tipo: "testo", w: 40 }, { t: corti(nomi[0]), tipo: "euro", w: 32 }, ...(due ? [{ t: corti(nomi[1]), tipo: "euro", w: 32 }] : []), ...(aCoppie ? [{ t: "Differenza", tipo: "diff", w: 26 }, { t: "%", tipo: "quota", w: 18 }] : [])],
    righe: righe.filter((r) => r.ora != null || r.prima != null).map((r) => {
      const insieme = r.ora != null && r.prima != null;
      return [r.nome, r.ora, ...(due ? [r.prima] : []), ...(aCoppie ? [insieme ? r.ora - r.prima : null, insieme ? quota(r.ora, r.prima, daZero) : null] : [])];
    }),
  };
}

const numeroObiettivo = (ora, obiettivo, quando) => ({
  nome: `Obiettivo ${quando}`, valore: ora / obiettivo, tipo: "conta%",
  sotto: ora >= obiettivo ? `Raggiunto: era ${euro(obiettivo)}` : `Mancano ${euro(obiettivo - ora)} su ${euro(obiettivo)}`,
});

/** La prima pagina: «Azienda» o «I miei numeri». */
export function foglioQuadro({ d, clienti, filtri, vedeTutto, agenti, mio, titolo }) {
  const t = d.tot, p = d.periodo, { quando, contro, erano, pesa } = parole(d);
  const { colonne, celle, haPrima, daZero } = colonneDi(d);
  const { giu, su } = classifica(clienti), riprendi = daRiprendere(clienti), primi = clienti.filter((c) => c.ora > 0).slice(0, 10);
  const mesi = p ? mesiPeriodo(d.mesi, p) : d.mesi.length ? mesiAnno(d.mesi, d.anno) : null;
  /* Il nome e poi sempre i numeri: nell'Excel le tabelle stanno una sotto l'altra, e così le colonne restano in fila. */
  const persone = (nome, righe) => ({ titolo: nome, colonne: [{ t: "Cliente", tipo: "testo", w: 58 }, ...colonne, { t: "Codice", tipo: "testo", w: 17 }], righe: righe.map((c) => [c.nome, ...celle(c), c.codice]) });
  const gruppi = (nome, prima, righe) => {
    const quanti = righe.some((r) => r.clienti != null);
    return { titolo: nome, colonne: [{ t: prima, tipo: "testo", w: 58 }, ...colonne, ...(quanti ? [{ t: "Clienti", tipo: "conta", w: 17 }] : [])], righe: righe.map((r) => [r.nome, ...celle(r), ...(quanti ? [num(r.clienti)] : [])]) };
  };
  const parola = p ? COME_VA_PERIODO : COME_VA;
  return {
    nome: ["Andamento", quando, ...sceltiIn(filtri, d, agenti)].join(" "),
    titolo, sotto: `Fatturato ${quando}`,
    filtri: filtriDi(d, filtri, { vedeTutto, agenti, mio }),
    numeri: [
      { nome: `Fatturato ${quando}`, valore: num(t.ora), tipo: "euro", ...(haPrima ? confronto(t.ora_c, t.prima, contro, daZero) : {}) },
      { nome: "Clienti che hanno comprato", valore: num(t.clienti), tipo: "conta", sotto: haPrima ? `Erano ${conta(t.clienti_prima)} ${erano}` : "" },
      d.obiettivo > 0 && numeroObiettivo(num(t.ora), num(d.obiettivo), quando),
      d.preventivi != null && { nome: `Preventivi ${quando}`, valore: num(d.preventivi), tipo: "euro" },
    ].filter(Boolean),
    grafico: mesi,
    tabelle: [
      mesi && tabellaMesi(mesi, daZero),
      (riprendi.fermi.quanti > 0 || riprendi.calo.quanti > 0) && {
        titolo: "Clienti da riprendere", spiega: `Solo chi ${pesa} ha comprato almeno ${euro(MINIMO)}.`,
        colonne: [{ t: "Come va", tipo: "testo", w: 58 }, { t: "Mancano", tipo: "euro", w: 30 }, { t: "Clienti", tipo: "conta", w: 20 }],
        righe: ["fermi", "calo"].filter((k) => riprendi[k].quanti > 0).map((k) => [parola[k], riprendi[k].manca, riprendi[k].quanti]),
      },
      haPrima && giu.length > 0 && persone("Chi è calato di più", giu),
      haPrima && su.length > 0 && persone("Chi è cresciuto di più", su),
      d.per_zona.length > 1 && gruppi("Zone", "Zona", d.per_zona),
      vedeTutto && d.agenti?.length > 1 && gruppi("Rappresentanti", "Rappresentante", d.agenti),
      primi.length > 0 && persone("Chi ha comprato di più", primi),
    ].filter(Boolean),
    note: noteDi(d),
  };
}

/** L'elenco dei clienti: tutti quelli trovati, anche quelli che sullo schermo stanno dietro a «Mostra altri». */
export function foglioClienti({ d, trovati, filtri, vedeTutto, agenti, mio, quali, spiega, testo, ordine }) {
  const { quando } = parole(d), { colonne, celle, haPrima } = colonneDi(d), parola = d.periodo ? COME_VA_PERIODO : COME_VA;
  const somma = (k) => trovati.reduce((s, c) => s + (num(c[k]) ?? 0), 0);
  const tot = { ora: somma("ora"), ora_c: somma("ora_c"), prima: haPrima ? somma("prima") : null };
  const conUltimo = trovati.some((c) => c.ultimo), comeVa = !quali && trovati.some((c) => c.gruppo), base = filtriDi(d, filtri, { vedeTutto, agenti, mio });
  return {
    nome: ["Clienti", quando, ...sceltiIn(filtri, d, agenti), quali, testo.trim()].filter(Boolean).join(" "),
    titolo: quali ? `Clienti: ${quali.toLowerCase()}` : "Clienti", sotto: `${trovati.length === 1 ? "1 cliente" : `${conta(trovati.length)} clienti`} · ${primaMaiuscola(quando)}`,
    filtri: [...base, ["Clienti", quali ?? "Tutti"], testo.trim() && ["Ricerca", testo.trim()], ["Ordine", ordine]].filter(Boolean),
    numeri: [],
    tabelle: [{
      titolo: "Clienti", spiega,
      colonne: [
        { t: "Codice", tipo: "testo", w: 14 }, { t: "Cliente", tipo: "testo", w: 52 }, { t: "Zona", tipo: "testo", w: 26 }, { t: "Città", tipo: "testo", w: 29 },
        ...(vedeTutto ? [{ t: "Rappresentante", tipo: "testo", w: 35 }] : []), ...colonne,
        ...(comeVa ? [{ t: "Come va", tipo: "testo", w: 30 }] : []), ...(conUltimo ? [{ t: "Ultimo acquisto", tipo: "mese", w: 17 }] : []),
      ],
      righe: trovati.map((c) => [c.codice, c.nome, c.zona, c.citta, ...(vedeTutto ? [c.agenti?.join(", ") || "Senza rappresentante"] : []), ...celle(c), ...(comeVa ? [parola[c.gruppo] ?? null] : []), ...(conUltimo ? [c.ultimo ?? null] : [])]),
      totale: ["Totale", null, null, null, ...(vedeTutto ? [null] : []), ...celle(tot), ...(comeVa ? [null] : []), ...(conUltimo ? [null] : [])],
    }],
    note: noteDi(d), elenco: true,
  };
}

const inFila = (filiali) => [...filiali].sort((x, y) => y[1] - x[1]);
const barre = (titolo, prima, righe) => ({ titolo, colonne: [{ t: prima, tipo: "testo", w: 45 }, { t: "Fatturato", tipo: "euro", w: 32 }], righe });
const chiE = (c) => [
  ["Codice", `${c.codice}${c.vecchi?.length ? ` (prima ${c.vecchi.map((v) => v.codice).join(", ")})` : ""}`],
  c.zona && ["Zona", c.zona], c.citta && ["Città", `${c.citta}${c.provincia ? ` (${c.provincia})` : ""}`],
  ["Rappresentante", c.agenti?.length ? c.agenti.join(", ") : "Senza rappresentante"],
].filter(Boolean);
const allarme = (va, nomi) => (va?.gruppo === "fermi" || va?.gruppo === "calo" ? `${nomi[va.gruppo]}.${va.gruppo === "fermi" && va.ultimo ? ` Ultimo acquisto: ${meseAnno(va.ultimo)}.` : ""}` : null);

/** La scheda di un cliente, guardando un anno. `a` e gli altri numeri sono quelli già calcolati per lo schermo. */
export function foglioCliente({ c, a, ora, eraNumero, k, mesi, conFatturato, va }) {
  const contro = eraNumero != null ? controChe(a.anno, k.ora) : "", grafico = mesi.length ? mesiAnno(mesi, a.anno) : null;
  return {
    nome: `${c.nome} ${a.anno}`, titolo: c.nome, sotto: `Fatturato ${a.anno}`,
    filtri: [...chiE(c), ["Anno", String(a.anno)], contro && ["Confronto", primaMaiuscola(contro.replace(/^rispetto (al |ad |a )/, ""))]].filter(Boolean),
    numeri: [
      { nome: `Fatturato ${a.anno}`, valore: a.totale, tipo: "euro", ...(eraNumero != null ? confronto(ora, eraNumero, contro) : {}) },
      a.obiettivo > 0 && numeroObiettivo(a.totale, a.obiettivo, a.anno),
      a.preventivi != null && { nome: `Preventivi ${a.anno}`, valore: a.preventivi, tipo: "euro" },
    ].filter(Boolean),
    grafico,
    tabelle: [
      grafico && tabellaMesi(grafico),
      conFatturato.length > 1 && barre("Anno per anno", "Anno", conFatturato.map((x) => [String(x.anno), x.totale])),
      a.filiali.size > 1 && barre(`Dove ha comprato nel ${a.anno}`, "Filiale", inFila(a.filiali)),
    ].filter(Boolean),
    note: [allarme(va, COME_VA), eraNumero == null && senzaConfronto(a.anno, a.intero != null)].filter(Boolean),
  };
}

/** La stessa scheda, guardando i mesi scelti. */
export function foglioClientePeriodo({ c, suo, p, dette }) {
  const grafico = mesiPeriodo(suo.mesi, p);
  return {
    nome: `${c.nome} ${dette.quando}`, titolo: c.nome, sotto: `Fatturato ${dette.quando}`,
    filtri: [...chiE(c), ["Periodo", primaMaiuscola(dette.quando)], dette.contro && ["Confronto", primaMaiuscola(dette.contro.replace(/^rispetto (al |ad |a )/, ""))]].filter(Boolean),
    numeri: [
      { nome: `Fatturato ${dette.quando}`, valore: suo.ora, tipo: "euro", ...(suo.prima != null ? confronto(suo.ora_c, suo.prima, dette.contro, "da zero") : {}) },
      suo.obiettivo > 0 && { nome: "Obiettivo del periodo", valore: suo.obiettivo, tipo: "euro" },
      suo.preventivi != null && { nome: "Preventivi del periodo", valore: suo.preventivi, tipo: "euro" },
    ].filter(Boolean),
    grafico,
    tabelle: [tabellaMesi(grafico, "da zero"), suo.filiali.size > 1 && barre("Dove ha comprato", "Filiale", inFila(suo.filiali))].filter(Boolean),
    note: [allarme(suo, COME_VA_PERIODO), dette.avviso, nonFiniti(p.incompleti), suo.prima == null && dette.manca].filter(Boolean),
  };
}
