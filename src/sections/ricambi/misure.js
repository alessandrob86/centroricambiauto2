/* Ricambi › cataloghi a misura (crociere, poi cuffie…): i conti, senza React.

   La casella è una sola. Da quello che si scrive si capisce cosa si cerca:
   - due o tre numeri («43,2 26», «27x82») sono MISURE prese col calibro;
   - lettere e cifre insieme, o un numero lungo, sono un CODICE
     (fornitore, originale, alias): «JO-0100», «7523/1», «31607518237»;
   - il resto è un'AUTO: «panda 4x4», «mini one 2005».
   La pagina mostra sempre cosa ha capito, e con un tocco si corregge. */

/** «7523/1» → «75231», «jo-0100» → «JO0100». */
export const normCodice = (s) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

const numeriDi = (t) =>
  (String(t).match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => Number(n.replace(",", ".")));

/** Cosa ha scritto chi cerca. `forza` = la scelta fatta a mano («misura», «codice», «auto»). */
export function capisci(testo, forza = null) {
  const t = String(testo ?? "").trim();
  if (!t) return { tipo: "vuoto" };
  const numeri = numeriDi(t);
  if (forza === "codice" || forza === "auto") return { tipo: forza, testo: t, numeri };
  // «x» e «×» separano le misure (27x82); le altre lettere no.
  const lettere = /[a-z]/i.test(t.replace(/[x×]/gi, ""));
  const sembraMisura = !lettere && numeri.length >= 1 && numeri.length <= 3
    && numeri.every((n) => n > 0 && n < 400)
    && !(numeri.length === 1 && /^\d{4,}$/.test(t.replace(/\s/g, "")));
  if (forza === "misura" || sembraMisura) return { tipo: "misura", numeri: numeri.slice(0, 3) };
  // solo cifre (anche con barre o trattini), e non misure: un codice («762», «46308125»)
  if (!lettere && /^[\d\s/.-]+$/.test(t)) return { tipo: "codice", testo: t, numeri };
  if (/\d/.test(t) && (lettere || /\d{4,}/.test(normCodice(t)))) {
    // «panda 4x4» o «mini 2005» hanno lettere e cifre ma sono auto: lo sono
    // quando c'è almeno una parola di sole lettere lunga 3 o più.
    const parole = t.split(/\s+/);
    if (parole.some((p) => /^[a-zà-ù]{3,}$/i.test(p)) && !/^[A-Z]{1,4}[-\s]?\d/i.test(t)) return { tipo: "auto", testo: t, numeri };
    return { tipo: "codice", testo: t, numeri };
  }
  return { tipo: "auto", testo: t, numeri };
}

/* --------- misure --------- */

/** Le misure di un tipo, dalla configurazione della famiglia. */
export const misureDelTipo = (famiglia, tipo) =>
  famiglia?.tipi?.find((t) => t.codice === tipo)?.misure ?? [];

/** Quanto dista `x` dal valore del pezzo (che può essere un intervallo [min, max]). */
function distanza(valore, x) {
  if (valore == null) return null;
  if (Array.isArray(valore)) {
    const [min, max] = valore;
    if (x >= min && x <= max) return 0;
    return Math.min(Math.abs(x - min), Math.abs(x - max));
  }
  return Math.abs(valore - x);
}

function permutazioni(lista, k) {
  if (k === 0) return [[]];
  const out = [];
  lista.forEach((el, i) => {
    const resto = [...lista.slice(0, i), ...lista.slice(i + 1)];
    for (const p of permutazioni(resto, k - 1)) out.push([el, ...p]);
  });
  return out;
}

/** Il modo migliore di leggere i numeri sulle misure del pezzo, o null.
 *  Ogni numero va su una misura diversa, entro la tolleranza; le misure
 *  intere (i denti) devono essere uguali. A parità, vince l'ordine naturale
 *  (il primo numero sul diametro): è come si legge di solito il calibro. */
export function combacia(articolo, famiglia, numeri, tolleranza) {
  const misure = misureDelTipo(famiglia, articolo.tipo).filter((m) => articolo.misure?.[m.chiave] != null);
  if (!numeri.length || numeri.length > misure.length) return null;
  let meglio = null;
  for (const scelta of permutazioni(misure, numeri.length)) {
    let totale = 0;
    const righe = [];
    let ok = true;
    scelta.forEach((m, i) => {
      if (!ok) return;
      const x = numeri[i];
      if (m.intero) {
        if (!Number.isInteger(x) || articolo.misure[m.chiave] !== x) { ok = false; return; }
        righe.push({ chiave: m.chiave, scarto: 0 });
        return;
      }
      const d = distanza(articolo.misure[m.chiave], x);
      if (d == null || d > tolleranza + 1e-6) { ok = false; return; }
      totale += d;
      // pezzo meno misura presa: «−0,5» vuol dire che il pezzo è più piccolo di quella misura
      righe.push({ chiave: m.chiave, scarto: Number((valoreVicino(articolo.misure[m.chiave], x) - x).toFixed(2)) });
    });
    if (!ok) continue;
    const ordine = scelta.reduce((s, m, i) => s + (misure.indexOf(m) === i ? 0 : 0.001), 0);
    const punti = totale + ordine;
    if (!meglio || punti < meglio.punti) meglio = { punti, scarto: Number(totale.toFixed(2)), righe };
  }
  return meglio;
}

/** Il valore del pezzo più vicino a x (per scrivere lo scarto «−0,2»). */
function valoreVicino(valore, x) {
  if (!Array.isArray(valore)) return valore;
  const [min, max] = valore;
  if (x >= min && x <= max) return x;
  return Math.abs(x - min) < Math.abs(x - max) ? min : max;
}

/* --------- codici e auto --------- */

/** Pezzi con un codice che corrisponde: prima gli uguali, poi quelli che
 *  cominciano così, poi quelli che lo contengono. */
export function perCodice(articoli, testo) {
  const q = normCodice(testo);
  if (q.length < 3) return [];
  const out = [];
  for (const a of articoli) {
    let peso = null, trovato = null;
    for (const c of [{ tipo: "fornitore", codice: a.codice }, ...(a.codici ?? [])]) {
      const n = normCodice(c.codice);
      const p = n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : null;
      if (p != null && (peso == null || p < peso)) { peso = p; trovato = c; }
    }
    if (peso != null) out.push({ articolo: a, peso, codice: trovato });
  }
  return out.sort((x, y) => x.peso - y.peso || x.articolo.codice.localeCompare(y.articolo.codice, "it", { numeric: true }));
}

const pulisci = (s) => String(s ?? "").toLowerCase().replace(/[()]/g, " ").replace(/\s+/g, " ").trim();

/** Pezzi che vanno su un'auto: tutte le parole devono stare nella stessa
 *  applicazione (marca, modello, motore); un anno a 4 cifre filtra gli anni. */
export function perAuto(articoli, testo) {
  const parole = pulisci(testo).split(" ").filter(Boolean);
  const anno = parole.map(Number).find((n) => Number.isInteger(n) && n >= 1950 && n <= 2040) ?? null;
  const cerca = parole.filter((p) => Number(p) !== anno);
  if (!cerca.length && anno == null) return [];
  const out = [];
  for (const a of articoli) {
    const app = (a.applicazioni ?? []).filter((x) => {
      const t = pulisci(`${x.marca} ${x.modello ?? ""} ${x.motore ?? ""}`);
      if (!cerca.every((p) => t.includes(p))) return false;
      if (anno == null) return true;
      return (x.anno_da == null || x.anno_da <= anno) && (x.anno_a == null || x.anno_a >= anno);
    });
    if (app.length) out.push({ articolo: a, applicazioni: app });
  }
  return out.sort((x, y) => y.applicazioni.length - x.applicazioni.length
    || x.articolo.codice.localeCompare(y.articolo.codice, "it", { numeric: true }));
}

/* --------- alternative --------- */

const intervallo = (v) => (Array.isArray(v) ? v : [v, v]);

/** Le alternative di un pezzo nello stesso catalogo e dello stesso tipo:
 *  - «stesse misure»: tutte le misure che i due pezzi hanno in comune
 *    coincidono (entro `tolleranza`, i denti esatti), e sono almeno due;
 *  - «stesso codice originale»: hanno un codice OE in comune.
 *  Torna [{ articolo, stesseMisure, oeComuni, senza }], prima le più sicure.
 *  `senza` = le misure che non si sono potute confrontare (per esempio i denti). */
export function alternative(articolo, articoli, famiglia, tolleranza = 0.3) {
  const misure = misureDelTipo(famiglia, articolo.tipo);
  const oeMio = new Set((articolo.codici ?? []).filter((c) => c.tipo === "oe").map((c) => normCodice(c.codice)));
  const out = [];
  for (const b of articoli) {
    if (b.id === articolo.id || b.tipo !== articolo.tipo) continue;
    let comuni = 0, ok = true, conDiametro = false;
    const senza = [];
    for (const m of misure) {
      const va = articolo.misure?.[m.chiave], vb = b.misure?.[m.chiave];
      if (va == null && vb == null) continue;
      if (va == null || vb == null) { senza.push(m.nome); continue; }
      comuni += 1;
      if (m.chiave === "diametro") conDiametro = true;
      if (m.intero) { if (va !== vb) ok = false; continue; }
      const [a0, a1] = intervallo(va), [b0, b1] = intervallo(vb);
      if (a0 - tolleranza > b1 + 1e-6 || b0 - tolleranza > a1 + 1e-6) ok = false;
    }
    const stesseMisure = ok && comuni >= 2 && conDiametro;
    const oeComuni = (b.codici ?? []).filter((c) => c.tipo === "oe" && oeMio.has(normCodice(c.codice))).map((c) => c.codice);
    if (stesseMisure || oeComuni.length) out.push({ articolo: b, stesseMisure, oeComuni, senza: stesseMisure ? senza : [] });
  }
  const peso = (x) => (x.stesseMisure && x.oeComuni.length ? 0 : x.stesseMisure ? 1 : 2);
  return out.sort((x, y) => peso(x) - peso(y)
    || (x.articolo.marca === articolo.marca) - (y.articolo.marca === articolo.marca)
    || x.articolo.codice.localeCompare(y.articolo.codice, "it", { numeric: true }));
}

/** Per tutto il catalogo in una volta: { idPezzo: [alternative] }. */
export function mappaAlternative(articoli, famiglia) {
  return Object.fromEntries(articoli.map((a) => [a.id, alternative(a, articoli, famiglia)]));
}

/* --------- tutto insieme --------- */

/** I risultati di una ricerca in una famiglia.
 *  Torna { capito, risultati: [{ articolo, scarto?, righe?, codice?, applicazioni? }] }. */
export function cercaInFamiglia(articoli, famiglia, testo, { tolleranza, tipo = null, forza = null, conVecchi = false } = {}) {
  const capito = capisci(testo, forza);
  const pool = articoli.filter((a) => !tipo || a.tipo === tipo);
  let risultati = [];
  if (capito.tipo === "misura") {
    risultati = pool
      .filter((a) => conVecchi || a.stato !== "obsoleto")
      .map((a) => ({ articolo: a, ...combacia(a, famiglia, capito.numeri, tolleranza ?? famiglia.tolleranza ?? 0.5) }))
      .filter((r) => r.righe)
      .sort((x, y) => x.punti - y.punti || x.articolo.codice.localeCompare(y.articolo.codice, "it", { numeric: true }));
  } else if (capito.tipo === "codice") {
    // per codice i vecchi si trovano sempre: il cliente arriva col codice vecchio
    risultati = perCodice(pool, capito.testo);
  } else if (capito.tipo === "auto") {
    risultati = perAuto(pool.filter((a) => conVecchi || a.stato !== "obsoleto"), capito.testo);
  }
  return { capito, risultati };
}

/** Numero all'italiana per le misure: 43.2 → «43,2», 30 → «30». */
export const mm = (n) => (n == null ? "—" : String(Number(n)).replace(".", ","));

/** Il valore di una misura per mostrarlo: gli intervalli come «29,9–30,4». */
export function valoreMisura(v) {
  if (v == null) return "—";
  if (Array.isArray(v)) return v[0] === v[1] ? mm(v[0]) : `${mm(v[0])}–${mm(v[1])}`;
  return mm(v);
}

/** Lo scarto detto come al banco: «uguale», «+0,2», «−0,3». */
export const scartoTesto = (s) => (Math.abs(s) < 0.005 ? "uguale" : `${s > 0 ? "+" : "−"}${mm(Math.abs(s))}`);

/** Lo scarto più grande fra le misure di un risultato (con il suo segno). */
export const scartoPeggiore = (righe) =>
  righe.reduce((p, r) => (Math.abs(r.scarto) > Math.abs(p) ? r.scarto : p), 0);

/** Le applicazioni in breve: «MINI ONE (R50 - 53) e altre 2». */
export function applicazioniInBreve(applicazioni) {
  if (!applicazioni?.length) return "";
  const prima = applicazioni[0];
  const testo = `${prima.marca} ${prima.modello ?? ""}`.trim();
  return applicazioni.length > 1 ? `${testo} e altre ${applicazioni.length - 1}` : testo;
}
