/* Il confronto a tre tra Ordini, foglio Google e «ultimo valore uguale».
   Funzione pura: niente rete, niente database. La usa la edge function (Deno) e la
   provano i test in Node, quindi è JavaScript semplice.

     cambiato solo negli Ordini → si scrive nel foglio
     cambiato solo nel foglio   → si riporta negli Ordini
     cambiato in tutti e due    → non si tocca niente: è un «problema» che decide una persona

   Colonne che questa funzione può toccare: solo quelle in CAMPI. Il prezzo d'acquisto
   non arriva mai fin qui (la vista ord_foglio_atteso non lo espone). */

export const SCHEDE = { filtro: "filtri", kit: "kit" };

/* prezzo    va nei due sensi e può dare un conflitto
   testo     si scrive solo se nessuno l'ha riscritto a mano nel foglio; chi l'ha riscritto vince
   derivato  lo decidono sempre gli Ordini (l'elenco dei filtri di un kit) */
export const CAMPI = {
  filtro: { sezione: "testo", listino: "prezzo", riferimenti: "testo" },
  kit: { sezione: "testo", applicazione: "testo", listino: "prezzo", netto: "prezzo", contiene: "derivato" },
};

export const norma = (v) => String(v ?? "").trim().toUpperCase();
const testo = (v) => String(v ?? "").trim().replace(/\s+/g, " ");
const centesimi = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const chiaveDi = (x) => `${x.tipo}:${x.id}`;

/** Prezzo da una cella, al centesimo: null se vuota, NaN se non si legge. */
export function prezzoCella(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return v >= 0 ? centesimi(v) : NaN;
  let s = String(v).replace(/[€\s]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? centesimi(n) : NaN;
}

/** Una scheda del foglio (matrice di celle, prima riga = titoli) → righe ritrovabili per codice. */
export function leggiScheda(celle) {
  const titoli = (celle?.[0] ?? []).map((t) => String(t ?? "").trim().toLowerCase());
  const colonna = {};
  titoli.forEach((t, i) => { if (t && !(t in colonna)) colonna[t] = i; });
  const perCodice = new Map();
  let ultima = 0;   // indice (da 0) dell'ultima riga con qualcosa dentro
  const righe = [];
  for (let i = 1; i < (celle?.length ?? 0); i++) {
    const riga = celle[i] ?? [];
    if (riga.some((c) => String(c ?? "").trim() !== "")) ultima = i;
    const codice = norma(riga[colonna.codice_l2f]);
    righe.push({ indice: i, codice, sezione: testo(riga[colonna.sezione]).toUpperCase(), celle: riga });
    if (!codice) continue;
    if (!perCodice.has(codice)) perCodice.set(codice, []);
    perCodice.get(codice).push(i);
  }
  return { titoli, colonna, righe, perCodice, ultima, celle: celle ?? [] };
}

/** Le colonne senza le quali non si lavora. */
export function colonneMancanti(tipo, scheda) {
  return ["codice_l2f", ...Object.keys(CAMPI[tipo])].filter((c) => c !== "riferimenti" && c !== "contiene" && !(c in scheda.colonna));
}

/** Dove va una riga nuova: dopo l'ultima della sua sezione, altrimenti in fondo. */
function dopoQuale(scheda, sezione) {
  const s = testo(sezione).toUpperCase();
  let ultima = -1;
  for (const r of scheda.righe) if (r.sezione === s) ultima = r.indice;
  return ultima >= 0 ? ultima : scheda.ultima;
}

/* dati = { atteso, stato, prodotti, fogli: { filtro, kit } (da leggiScheda), scelte }
   scelte = [{ tipo, id, campo, tieni: "ordini" | "foglio", foglio, ordini }]: le decisioni prese dalla pagina.
            I due valori visti da chi decide devono essere ancora quelli, altrimenti si richiede. */
export function confronta({ atteso, stato, prodotti = {}, fogli, scelte = [] }) {
  const e = {
    celle: [],        // { tipo, id, codice, campo, riga, valore, prima }
    nuove: [],        // { tipo, id, codice, dopo, valori }
    segni: [],        // { tipo, codice, riga, tolto }
    ordini: [],       // { tipo, id, codice, campo, era, valore }
    stato: [],        // { tipo, id, codice, ultimo, problemi, fuori, eliminato }
    dimentica: [], crea: [], rinomina: [], testi: [],
    ancoraInVendita: [],
  };
  const vecchio = new Map(stato.map((s) => [chiaveDi(s), s]));
  const vivi = new Set(atteso.map(chiaveDi));
  const codiciVivi = new Set(atteso.map((a) => `${a.tipo}:${norma(a.codice)}`));
  const scelta = (a, campo) => scelte.find((s) => s.tipo === a.tipo && s.id === a.id && s.campo === campo);
  const righeDi = (tipo, codice) => fogli[tipo].perCodice.get(norma(codice)) ?? [];

  for (const a of atteso) {
    const scheda = fogli[a.tipo];
    if (!scheda) continue;
    const prima = vecchio.get(chiaveDi(a));
    const ultimo = { ...(prima?.ultimo ?? {}) };
    const problemi = [];
    const s = { tipo: a.tipo, id: a.id, codice: prima?.codice ?? a.codice, ultimo, problemi, fuori: false, eliminato: false };

    /* ---- la riga nel foglio ---- */
    let righe = righeDi(a.tipo, s.codice);
    const cambiaCodice = prima && norma(prima.codice) !== norma(a.codice);
    if (cambiaCodice) {
      const nuove = righeDi(a.tipo, a.codice);
      if (!righe.length && nuove.length) { righe = nuove; s.codice = a.codice; }   // l'hanno già cambiato a mano nel foglio
      else if (righe.length && nuove.length) problemi.push({ campo: "codice", motivo: "occupato", foglio: prima.codice, ordini: a.codice });
      else if (righe.length === 1) {
        if (prodotti[prima.codice] === true) problemi.push({ campo: "codice", motivo: "in_vendita", foglio: prima.codice, ordini: a.codice });
        else if (a.codice in prodotti) problemi.push({ campo: "codice", motivo: "occupato", foglio: prima.codice, ordini: a.codice });
        else {
          e.celle.push({ tipo: a.tipo, id: a.id, codice: prima.codice, campo: "codice_l2f", riga: righe[0], valore: a.codice, prima: prima.codice });
          e.rinomina.push({ da: prima.codice, a: a.codice });
          s.codice = a.codice;
        }
      }
    }

    if (righe.length > 1) {
      problemi.push({ campo: "riga", motivo: "doppia", righe: righe.map((i) => i + 1) });
      e.stato.push(s);
      continue;
    }

    if (!righe.length) {
      const d = scelta(a, "riga");
      if (prima?.fuori && d?.tieni !== "ordini") continue;            // tolta apposta: resta fuori
      if (prima && !prima.eliminato && d?.tieni !== "ordini") {
        if (d?.tieni === "foglio") e.stato.push({ ...s, fuori: true });
        else { problemi.push({ campo: "riga", motivo: "manca" }); e.stato.push(s); }
        continue;
      }
      e.nuove.push({ tipo: a.tipo, id: a.id, codice: a.codice, dopo: dopoQuale(scheda, a.campi.sezione), valori: { codice_l2f: a.codice, ...a.campi } });
      if (!(a.codice in prodotti)) e.crea.push({ tipo: a.tipo, codice: a.codice, campi: a.campi });
      e.stato.push({ ...s, codice: a.codice, ultimo: { ...a.campi } });
      continue;
    }

    /* ---- i campi ---- */
    const riga = righe[0];
    const celle = scheda.celle[riga] ?? [];
    const testiPrima = { ...ultimo };
    for (const [campo, genere] of Object.entries(CAMPI[a.tipo])) {
      const col = scheda.colonna[campo];
      if (col === undefined) { if (a.campi[campo] !== undefined) ultimo[campo] = a.campi[campo]; continue; }
      const scrivi = (valore, vecchioValore) => {
        e.celle.push({ tipo: a.tipo, id: a.id, codice: s.codice, campo, riga, valore, prima: vecchioValore ?? null });
        ultimo[campo] = valore;
      };

      if (genere === "prezzo") {
        const o = a.campi[campo] === undefined ? null : centesimi(Number(a.campi[campo]));
        const u = ultimo[campo] === undefined || ultimo[campo] === null ? null : centesimi(Number(ultimo[campo]));
        const f = prezzoCella(celle[col]);
        if (Number.isNaN(f)) { problemi.push({ campo, motivo: "illeggibile", foglio: String(celle[col]), ordini: o, riga: riga + 1 }); continue; }
        if (f === null) { if (o !== null && o !== u) scrivi(o, null); continue; }   // cella vuota: non si sovrascrive niente
        if (o === f) { ultimo[campo] = f; continue; }
        const dalFoglio = () => { e.ordini.push({ tipo: a.tipo, id: a.id, codice: a.codice, campo, era: o, valore: f }); ultimo[campo] = f; };
        if (o === null) { if (f !== u) dalFoglio(); continue; }        // svuotato negli Ordini: il foglio tiene il suo
        if (f === u) { scrivi(o, f); continue; }
        if (o === u) { dalFoglio(); continue; }
        const d = scelta(a, campo);
        const attuale = d && centesimi(Number(d.foglio)) === f && centesimi(Number(d.ordini)) === o;
        if (attuale && d.tieni === "ordini") scrivi(o, f);
        else if (attuale && d.tieni === "foglio") dalFoglio();
        else problemi.push({ campo, motivo: "diversi", foglio: f, ordini: o, riga: riga + 1 });
        continue;
      }

      const o = testo(a.campi[campo]);
      const u = testo(ultimo[campo]);
      const f = testo(celle[col]);
      if (!o || o === u) continue;                                      // negli Ordini non è cambiato niente
      if (o === f) { ultimo[campo] = a.campi[campo]; continue; }
      if (genere === "derivato" || f === "" || f === u) scrivi(a.campi[campo], f || null);
      else ultimo[campo] = a.campi[campo];                              // riscritto a mano nel foglio: resta così
    }
    if (prima && ["sezione", "applicazione", "contiene"].some((c) => testo(testiPrima[c]) !== testo(ultimo[c]))) {
      e.testi.push({ tipo: a.tipo, codice: s.codice, prima: testiPrima, dopo: { ...ultimo } });
    }
    if (!(s.codice in prodotti) && !cambiaCodice) e.crea.push({ tipo: a.tipo, codice: s.codice, campi: a.campi });
    e.stato.push(s);
  }

  /* ---- gli articoli eliminati dagli Ordini ---- */
  for (const v of stato) {
    if (vivi.has(chiaveDi(v))) continue;
    const righe = fogli[v.tipo] ? righeDi(v.tipo, v.codice) : [];
    if (codiciVivi.has(`${v.tipo}:${norma(v.codice)}`)) {              // eliminato e poi ricreato con lo stesso codice
      e.dimentica.push({ tipo: v.tipo, id: v.id });
      if (v.eliminato && righe.length === 1) e.segni.push({ tipo: v.tipo, codice: v.codice, riga: righe[0], tolto: false });
      continue;
    }
    if (v.eliminato || !fogli[v.tipo]) continue;
    if (righe.length === 1) e.segni.push({ tipo: v.tipo, codice: v.codice, riga: righe[0], tolto: true });
    if (prodotti[v.codice] === true) e.ancoraInVendita.push(v.codice);
    e.stato.push({ tipo: v.tipo, id: v.id, codice: v.codice, ultimo: v.ultimo, problemi: [], fuori: false, eliminato: true });
  }
  return e;
}

/** Dopo la scrittura: quello che doveva esserci c'è? Ritorna le chiavi «tipo:id» che non tornano. */
export function verifica(esito, fogli) {
  const male = new Set();
  const uguale = (campo, genere, cella, atteso) =>
    genere === "prezzo" ? prezzoCella(cella) === centesimi(Number(atteso)) : testo(cella) === testo(atteso);
  const nuovoCodice = new Map(esito.celle.filter((c) => c.campo === "codice_l2f").map((c) => [chiaveDi(c), c.valore]));
  for (const c of esito.celle) {
    const f = fogli[c.tipo];
    const righe = f.perCodice.get(norma(nuovoCodice.get(chiaveDi(c)) ?? c.codice)) ?? [];
    if (righe.length !== 1) { male.add(chiaveDi(c)); continue; }
    if (c.campo === "codice_l2f") { if ((f.perCodice.get(norma(c.prima)) ?? []).length) male.add(chiaveDi(c)); continue; }
    if (!uguale(c.campo, CAMPI[c.tipo][c.campo], f.celle[righe[0]]?.[f.colonna[c.campo]], c.valore)) male.add(chiaveDi(c));
  }
  for (const n of esito.nuove) {
    const f = fogli[n.tipo];
    const righe = f.perCodice.get(norma(n.codice)) ?? [];
    if (righe.length !== 1) { male.add(chiaveDi(n)); continue; }
    for (const [campo, genere] of Object.entries(CAMPI[n.tipo])) {
      if (n.valori[campo] === undefined || f.colonna[campo] === undefined) continue;
      if (!uguale(campo, genere, f.celle[righe[0]]?.[f.colonna[campo]], n.valori[campo])) male.add(chiaveDi(n));
    }
  }
  return male;
}

/** Se il foglio è stato riordinato proprio mentre si scriveva, un valore può essere finito sulla riga di
    un altro articolo: qui si trovano quelle celle, con il valore che avevano, per rimetterle a posto. */
export function rimedi(esito, male, prima, dopo) {
  const out = [];
  for (const c of esito.celle) {
    if (!male.has(chiaveDi(c))) continue;
    const p = prima[c.tipo], d = dopo[c.tipo];
    const riga = d.celle[c.riga];
    if (!riga) continue;
    if (c.campo === "codice_l2f") {
      if (norma(riga[d.colonna.codice_l2f]) !== norma(c.valore) || !d.perCodice.has(norma(c.prima))) continue;
      const spariti = [...p.perCodice.keys()].filter((k) => !d.perCodice.has(k));
      if (spariti.length === 1) out.push({ ...c, valore: p.celle[p.perCodice.get(spariti[0])[0]][p.colonna.codice_l2f] });
      continue;
    }
    const altro = norma(riga[d.colonna.codice_l2f]);
    const vecchie = p.perCodice.get(altro) ?? [];
    if (altro === norma(c.codice) || vecchie.length !== 1) continue;
    const col = d.colonna[c.campo];
    const era = p.celle[vecchie[0]]?.[p.colonna[c.campo]] ?? "";
    if (testo(riga[col]) === testo(c.valore) && testo(era) !== testo(c.valore)) out.push({ ...c, valore: era });
  }
  return out;
}
