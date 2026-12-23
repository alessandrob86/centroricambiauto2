// Lettura del testo incollato dalla schermata GRIS30 («Modifica proposta» di un ordine
// al fornitore) e trasformazione in quantità per i due poli.
//
// Funzioni pure: niente React, niente database. Chi le usa passa una funzione `cerca`
// che sa trovare un codice nel catalogo; qui dentro si legge solo il testo.
//
// Porting del parser Python del vecchio programma, con una differenza di fondo: quello che
// il Python scartava in silenzio o indovinava, qui finisce in `daControllare` e si vede.

// ---------------------------------------------------------------------------
// Filiali
// ---------------------------------------------------------------------------

export const FILIALI = [
  { codice: "01", nome: "Fiorenzuola", polo: "fio" },
  { codice: "02", nome: "Vomero", polo: "nap" },
  { codice: "03", nome: "Poggioreale", polo: "nap" },
  { codice: "04", nome: "Collecchio", polo: "fio" },
  { codice: "05", nome: "Milano", polo: "fio" },
];

const NOME_POLO = { fio: "Fiorenzuola", nap: "Napoli" };

// Nome scritto in schermata -> codice filiale. «Napoli» da solo vale Poggioreale, come nel Python.
const REGOLE_NOME = [
  [/\bfiorenzuola\b/i, "01"],
  [/\bcollecchio\b/i, "04"],
  [/\bmilano\b/i, "05"],
  [/\bpoggi?oreale\b|\bnapoli\b/i, "03"],
  [/\bvomero\b/i, "02"],
];
// Se non c'è il nome, vale il numero (stesso ordine del Python).
const REGOLE_CODICE = [
  [/\b01\b/, "01"],
  [/\b04\b/, "04"],
  [/\b05\b/, "05"],
  [/\b03\b/, "03"],
  [/\b02\b/, "02"],
];

const RIGA_FILIALE = /^\s*filiale\b/i;
const RIGA_FILIALE_SOLA =
  /^\s*(?:filiale\b.*)?(?:0[1-5]\b.*\b(?:fiorenzuola|collecchio|milano|poggi?oreale|napoli|vomero)\b|(?:fiorenzuola|collecchio|milano|poggi?oreale|napoli|vomero)(?:\s+0[1-5])?\s*$)/i;

const SIGLA_LDF = /\bLDF-([A-Za-z0-9][A-Za-z0-9/\-.]*)/i;
const SIGLA_CON_PREFISSO = /\b([A-Za-z0-9]{2,6})-([A-Za-z0-9][A-Za-z0-9/\-.]*)/i;
const NUMERO_IT = /(?<!\S)(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:,\d+)?)(?=\s|$)/g;
const LETTERA_FINALE = /\s+[A-Za-z]\s*$/;

// Righe di intestazione/piede della schermata, da saltare (come nel Python).
const RIGHE_DA_SALTARE = [
  "centro ric", "modifica proposta", "fornitore", "produttore", "ordinamento", "spuntati",
  "opzioni:", "articolo", "totale proposta", "volume totale", "peso totale", "f1=help",
  "f14=ricalcolo", "segue", "fine", "14=distinta",
];

// ---------------------------------------------------------------------------
// Numeri
// ---------------------------------------------------------------------------

// «1.250,00» -> 1250 ; «1.250» -> 1250 (punto come migliaia) ; «0.5» -> 0.5 ; altro -> null.
// Differenza dal Python: lì float() accettava anche «nan», «inf», «1e5»; qui no.
export function numeroItaliano(token) {
  let s = String(token ?? "").trim();
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(?:\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^\d+(?:\.\d+)?$/.test(s)) return null;
  return Number(s);
}

function inItaliano(n) {
  return String(n).replace(".", ",");
}

// Cerca la quantità nel pezzo di riga che segue il codice.
// Con «>»: il primo numero dopo l'ultimo «>» (la colonna «Quantità proposta»).
// Senza «>»: l'ultimo numero della riga, e lo si dice (daUltimoNumero).
function estraiQuantita(coda) {
  // Il punto e virgola vale come spazio («LDF-XYZ;4»): nel Python il numero attaccato al «;» si perdeva.
  coda = coda.replace(/;/g, " ");
  const haMaggiore = coda.includes(">");
  const dopo = haMaggiore ? coda.slice(coda.lastIndexOf(">") + 1) : coda;
  const pulita = dopo.trim().replace(LETTERA_FINALE, "");
  const numeri = [...pulita.matchAll(NUMERO_IT)].map((m) => m[1]);
  if (!numeri.length) return { valore: null, daUltimoNumero: !haMaggiore, grezzo: null };
  const grezzo = haMaggiore ? numeri[0] : numeri[numeri.length - 1];
  return { valore: numeroItaliano(grezzo), daUltimoNumero: !haMaggiore, grezzo };
}

// ---------------------------------------------------------------------------
// Intestazioni di filiale
// ---------------------------------------------------------------------------

// Se la riga è un'intestazione di filiale, restituisce { codice, polo, nome }; altrimenti null.
// Una riga con un codice «LDF-» non è mai un'intestazione.
function leggiIntestazione(riga) {
  if (SIGLA_LDF.test(riga)) return null;
  const r = riga.trim();
  if (!r) return null;
  if (!RIGA_FILIALE.test(r) && !RIGA_FILIALE_SOLA.test(r)) return null;
  for (const regole of [REGOLE_NOME, REGOLE_CODICE]) {
    for (const [re, codice] of regole) {
      if (re.test(r)) return FILIALI.find((f) => f.codice === codice);
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Il ciclo comune alle due letture
// ---------------------------------------------------------------------------

// `interpreta(riga)` dice che cosa c'è in una riga di prodotto:
//   null                                  -> la riga non è un prodotto, si ignora
//   { codice, articolo, valore, daUltimoNumero, segnala, moltiplicatore, litri }
//     articolo: l'oggetto del catalogo o null se sconosciuto
//     valore: la quantità letta (numero, anche con decimali) o null se manca/illeggibile
//     segnala: se anche un codice sconosciuto va mostrato quando la quantità non torna
function scorri(testo, { poloPredefinito, forza, interpreta, perLitri }) {
  let corrente;
  if (forza === "fio" || forza === "nap") {
    corrente = { chiave: "forzato", nome: `Forzato ${NOME_POLO[forza]}`, polo: forza };
  } else {
    corrente = { chiave: "predefinito", nome: `Predefinito ${NOME_POLO[poloPredefinito]}`, polo: poloPredefinito };
  }

  const righeMappa = new Map(); // `${tipo}:${id}:${polo}` -> riga
  const volte = new Map(); // `${tipo}:${id}:${polo}:${filiale}` -> n. di righe di schermo
  const filialiMappa = new Map(); // chiave filiale -> { codice, nome, polo, righe }
  const sconosciuti = [];
  const daControllare = [];

  const righeTesto = String(testo ?? "").split(/\r\n|\r|\n/);
  righeTesto.forEach((grezza, i) => {
    const riga = grezza.trim();
    if (!riga) return;
    const numeroRiga = i + 1;

    // Le intestazioni si riconoscono sempre (anche con `forza`, per non scambiarle per prodotti),
    // ma cambiano la filiale solo se non c'è `forza`.
    const intest = leggiIntestazione(riga);
    if (intest) {
      if (!forza) corrente = { chiave: intest.codice, nome: `${intest.codice} ${intest.nome}`, polo: intest.polo, codice: intest.codice };
      return;
    }

    const minuscola = riga.toLowerCase();
    if (RIGHE_DA_SALTARE.some((p) => minuscola.startsWith(p))) return;

    const r = interpreta(riga);
    if (!r) return;
    const { codice, articolo, valore, daUltimoNumero, segnala } = r;
    const mostra = (motivo) => daControllare.push({ riga: numeroRiga, codice, motivo, testo: riga });

    // Quantità mancante o illeggibile: la riga NON contribuisce (come nel Python) ma ora si vede.
    if (valore == null) {
      if (articolo || segnala) mostra("Quantità mancante o illeggibile: riga ignorata.");
      return;
    }
    const quantita = Math.round(valore); // Python: round() «al pari»; qui mezzo = per eccesso (2,5 -> 3)
    // Zero (o decimale che arrotonda a zero): la riga NON contribuisce, ma ora si vede.
    if (quantita <= 0) {
      if (articolo || segnala) {
        mostra(valore === 0 ? "Quantità a zero: riga ignorata." : `Quantità ${inItaliano(valore)} arrotondata a 0: riga ignorata.`);
      }
      return;
    }

    // Da qui la riga CONTRIBUISCE (come nel Python); se la quantità è stata indovinata lo si segnala.
    // Per i codici sconosciuti la quantità compare già in `sconosciuti`, quindi non si ripete qui.
    if (articolo) {
      const motivi = [];
      if (!Number.isInteger(valore)) motivi.push(`Quantità con decimali (${inItaliano(valore)}): arrotondata a ${quantita}.`);
      if (daUltimoNumero) motivi.push(`Manca il «>»: presa come quantità l'ultimo numero della riga (${quantita}).`);
      if (motivi.length) mostra(motivi.join(" "));
    }

    const polo = corrente.polo;
    let f = filialiMappa.get(corrente.chiave);
    if (!f) {
      f = { codice: corrente.chiave, nome: corrente.nome, polo, righe: 0 };
      filialiMappa.set(corrente.chiave, f);
    }
    f.righe += 1;

    if (!articolo) {
      sconosciuti.push({ riga: numeroRiga, codice, quantita, polo, testo: riga });
      return;
    }

    const pezzi = quantita * (r.moltiplicatore || 1);
    const chiave = `${articolo.tipo}:${articolo.id}:${polo}`;
    let voce = righeMappa.get(chiave);
    if (!voce) {
      voce = { tipo: articolo.tipo, id: articolo.id, codice: articolo.codice, polo, quantita: 0, filiali: {}, occorrenze: 0 };
      if (perLitri) voce.litri = 0;
      righeMappa.set(chiave, voce);
    }
    voce.quantita += pezzi;
    voce.filiali[corrente.chiave] = (voce.filiali[corrente.chiave] || 0) + pezzi;
    voce.occorrenze += 1;
    if (perLitri) voce.litri = Math.round((voce.litri + pezzi * r.litri) * 100) / 100;
    const chiaveVolte = `${chiave}|${corrente.chiave}`;
    const v = volte.get(chiaveVolte) || { codice: voce.codice, polo, filiale: corrente.chiave, volte: 0 };
    v.volte += 1;
    volte.set(chiaveVolte, v);
  });

  const righe = [...righeMappa.values()];

  // Lo stesso codice più volte per la stessa filiale: si somma (come nel Python) ma si avvisa.
  const doppioni = [...volte.values()].filter((v) => v.volte > 1);

  const pezziDi = (polo) => righe.filter((x) => x.polo === polo).reduce((s, x) => s + x.quantita, 0);
  const totali = {
    riconosciuti: new Set(righe.map((x) => `${x.tipo}:${x.id}`)).size,
    sconosciuti: sconosciuti.length,
    pezziFio: pezziDi("fio"),
    pezziNap: pezziDi("nap"),
  };
  if (perLitri) totali.litri = Math.round(righe.reduce((s, x) => s + x.litri, 0) * 100) / 100;

  return { righe, sconosciuti, daControllare, doppioni, filiali: [...filialiMappa.values()], totali };
}

function dividiInPezzi(riga) {
  return riga.split(/[\s;,\t]+/);
}

// ---------------------------------------------------------------------------
// Filtri e kit
// ---------------------------------------------------------------------------

// `cerca(codiceMaiuscolo)` -> { tipo: "filtro" | "kit", id, codice } oppure null.
// Chi la scrive deve guardare prima i filtri e poi i kit (stesso ordine del Python).
export function leggiTestoFiltri(testo, { cerca, poloPredefinito = "fio", forza = null } = {}) {
  const interpreta = (riga) => {
    const m = SIGLA_LDF.exec(riga);
    if (m) {
      const codice = m[1].trim().toUpperCase();
      const coda = riga.slice(m.index + m[0].length);
      const q = estraiQuantita(coda);
      // «LDF-XYZ123;4» o «LDF-XYZ123 4»: dopo il codice c'è solo il numero, è il formato semplice, nessun dubbio.
      const soloNumero = /^[;\s]*\d[\d.,]*[;\s]*$/.test(coda);
      return { codice, articolo: cerca(codice), valore: q.valore, daUltimoNumero: q.daUltimoNumero && !soloNumero, segnala: true };
    }
    // Formato semplice: CODICE QUANTITÀ (separati da spazi, punto e virgola, virgola o tab).
    // Si considera solo se il primo pezzo è un codice noto, come nel Python.
    const pezzi = dividiInPezzi(riga);
    let cand = pezzi[0].trim().toUpperCase();
    if (cand.startsWith("LDF-")) cand = cand.slice(4);
    const articolo = cerca(cand);
    if (!articolo) return null;
    // Differenza dal Python: un codice noto senza numero in fondo veniva ignorato; ora viene segnalato.
    const valore = pezzi.length >= 2 ? numeroItaliano(pezzi[pezzi.length - 1]) : null;
    return { codice: cand, articolo, valore, daUltimoNumero: false, segnala: false };
  };
  return scorri(testo, { poloPredefinito, forza, interpreta, perLitri: false });
}

// ---------------------------------------------------------------------------
// Lubrificanti
// ---------------------------------------------------------------------------

// Costruisce la ricerca dei formati: da `[{ id, codice, barcode, pezzi_cartone, litri }]`
// restituisce `cerca(token)` -> { tipo: "formato", id, codice, pezziCartone, litri } oppure null.
// Ogni formato si trova per: codice, codice senza spazi, codice senza «R2F», codice senza «L2F-»
// e codice a barre (EAN). Se due formati condividono una variante vince il primo.
export function indiceLubrificanti(formati) {
  const indice = new Map();
  for (const f of formati || []) {
    const cod = String(f.codice ?? "").trim().toUpperCase();
    const varianti = new Set([
      cod,
      cod.replace(/ /g, ""),
      cod.replace(/^R2F\s*/, "").trim(),
      cod.replace(/^L2F[- ]*/, "").trim(),
    ]);
    if (f.barcode) varianti.add(String(f.barcode).trim().toUpperCase());
    const voce = {
      tipo: "formato",
      id: f.id,
      codice: f.codice,
      pezziCartone: Math.max(1, parseInt(f.pezzi_cartone, 10) || 1),
      litri: Number(f.litri) || 1, // come nel Python: litri assenti o zero valgono 1
    };
    for (const v of varianti) if (v && !indice.has(v)) indice.set(v, voce);
  }
  return (token) => indice.get(String(token ?? "").trim().toUpperCase()) || null;
}

// `cerca(token)` come restituita da indiceLubrificanti. `unita`: "pezzi" o "cartoni"
// (con «cartoni» la quantità si moltiplica per i pezzi del cartone; si restituiscono sempre pezzi).
export function leggiTestoLubrificanti(testo, { cerca, unita = "pezzi", poloPredefinito = "fio", forza = null } = {}) {
  const inCartoni = unita === "cartoni";
  const esito = (art, codice, q, segnala = false) => ({
    codice,
    articolo: art,
    valore: q.valore,
    daUltimoNumero: q.daUltimoNumero,
    segnala,
    moltiplicatore: art && inCartoni ? art.pezziCartone : 1,
    litri: art ? art.litri : 0,
  });

  const interpreta = (riga) => {
    const m = SIGLA_CON_PREFISSO.exec(riga);
    let codiceSconosciuto = null;
    let coda = null;
    if (m) {
      const intero = `${m[1]}-${m[2]}`.toUpperCase();
      const resto = m[2].toUpperCase();
      coda = riga.slice(m.index + m[0].length);
      for (const c of [intero, resto, resto.replace(/ /g, "")]) {
        const art = cerca(c);
        if (art) return esito(art, art.codice, estraiQuantita(coda));
      }
      codiceSconosciuto = resto;
    }

    // Senza prefisso: i primi 3 pezzi della riga (codice, codice a barre...).
    // Differenza dal Python: lì, se la riga conteneva una sigla con trattino (anche solo «5W-40»
    // nella descrizione) e questa non era nel catalogo, la riga finiva tra gli sconosciuti senza
    // provare i primi 3 pezzi; qui si prova comunque, così un EAN davanti a una descrizione si trova.
    const pezzi = dividiInPezzi(riga);
    for (let idx = 0; idx < Math.min(3, pezzi.length); idx++) {
      const cand = pezzi[idx].trim().toUpperCase();
      const art = cerca(cand);
      if (!art) continue;
      if (pezzi.length === 2 && idx === 0) {
        return esito(art, art.codice, { valore: numeroItaliano(pezzi[1]), daUltimoNumero: false });
      }
      const pos = riga.toUpperCase().indexOf(cand) + cand.length;
      return esito(art, art.codice, estraiQuantita(riga.slice(pos)));
    }

    if (codiceSconosciuto) return esito(null, codiceSconosciuto, estraiQuantita(coda));
    return null;
  };
  return scorri(testo, { poloPredefinito, forza, interpreta, perLitri: true });
}
