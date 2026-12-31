import React from "react";

const { useEffect, useReducer } = React;

/* ============================================================
   LA DISPENSA — i cataloghi del banco tenuti pronti sul dispositivo.

   La prima volta si aspetta il database; poi la pagina si apre subito con
   quello che c'è già in casa, e intanto si va a vedere se è cambiato qualcosa.
   Se è cambiato, la pagina si aggiorna da sola.

   Cosa si può tenere sul dispositivo lo decide ogni voce con `perDisco`:
   senza, vive solo in memoria e sparisce chiudendo la pagina. REGOLA: sul
   dispositivo mai prezzi, costi, condizioni o dati dei clienti.
   Tutto è legato a chi è entrato: se cambia persona, o si esce, si svuota.

   Una voce: { chiave, leggi, perDisco?, fresco?, discoBasta? }
     leggi()      dal database
     perDisco(d)  la parte che si può tenere sul dispositivo
     fresco       per quanti ms la copia in memoria va bene senza richiederla
     discoBasta   per quanti ms basta anche la copia sul dispositivo
   ============================================================ */
const NOME = "cra-dispensa", VERSIONE = 1, SCADE = 45 * 24 * 3600 * 1000;
const voci = new Map();
let chi = null, giro = 0;

/* ---------- il dispositivo: se non c'è o non risponde, si fa senza ---------- */
let porta = null;
function apri() {
  porta ??= new Promise((ok) => {
    try {
      const r = indexedDB.open(NOME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore("voci", { keyPath: "chiave" });
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); porta = null; }; ok(r.result); };
      r.onerror = r.onblocked = () => ok(null);
      setTimeout(() => ok(null), 1500);
    } catch { ok(null); }
  });
  return porta;
}
async function suDisco(modo, fai) {
  const db = await apri();
  if (!db) return null;
  return new Promise((ok) => {
    try {
      const t = db.transaction("voci", modo), r = fai(t.objectStore("voci"));
      t.oncomplete = () => ok(r?.result ?? null);
      t.onerror = t.onabort = () => ok(null);
    } catch { ok(null); }
  });
}
async function leggiDisco(chiave) {
  const di = chi, r = di && await suDisco("readonly", (s) => s.get(chiave));
  return r && r.chi === di && r.versione === VERSIONE && Date.now() - r.quando < SCADE ? r : null;
}

/* ---------- la memoria ---------- */
function stato(voce) {
  let s = voci.get(voce.chiave);
  if (!s) voci.set(voce.chiave, s = { dati: undefined, quando: 0, daDisco: false, errore: null, corsa: null, disco: null, toccato: 0, ascolti: new Set() });
  return s;
}
const avvisa = (s) => s.ascolti.forEach((f) => f());

function conserva(voce, s) {
  const tieni = voce.perDisco?.(s.dati), di = chi;
  if (tieni === undefined || !di) return;
  /* passando dal testo i campi vuoti spariscono davvero: niente «prezzo: undefined» in giro */
  const riga = { chiave: voce.chiave, chi: di, versione: VERSIONE, quando: s.quando, dati: JSON.parse(JSON.stringify(tieni)) };
  suDisco("readwrite", (m) => (chi === di ? m.put(riga) : null));
}

/** Va a leggere dal database. Se una lettura è già partita aspetta quella. */
export function rinnova(voce) {
  const s = stato(voce);
  if (s.corsa) return s.corsa;
  const mio = giro, partita = Date.now();
  s.corsa = voce.leggi().then((dati) => {
    if (mio !== giro) return s.dati;                                   // nel frattempo è uscito o è cambiata persona
    if (s.toccato >= partita) { s.corsa = null; return rinnova(voce); }  // qualcuno ha scritto mentre si leggeva: si rilegge
    Object.assign(s, { dati, quando: Date.now(), daDisco: false, errore: null });
    conserva(voce, s);
    return dati;
  }, (e) => { if (mio === giro) s.errore = e; throw e; }).finally(() => { if (mio === giro) { s.corsa = null; avvisa(s); } });
  avvisa(s);
  return s.corsa;
}

function prepara(voce, fresco = voce.fresco ?? 0) {
  const s = stato(voce);
  const vaBene = () => s.dati !== undefined && (s.daDisco ? Date.now() - s.quando < (voce.discoBasta ?? 0) : Date.now() - s.quando < fresco);
  const chiedi = () => { if (!vaBene()) rinnova(voce).catch(() => {}); };
  if (s.dati !== undefined || !voce.perDisco) { chiedi(); return; }
  const mio = giro;
  s.disco ??= leggiDisco(voce.chiave).then((r) => {
    if (mio !== giro || !r || s.dati !== undefined) return;
    s.dati = r.dati; s.quando = r.quando; s.daDisco = true;
    avvisa(s);
  });
  /* il database parte insieme, a meno che la copia di casa possa bastare */
  if (voce.discoBasta) s.disco.then(() => mio === giro && chiedi()); else chiedi();
}

/** Chi è entrato. Se non è quello di prima, non trova niente degli altri. */
export function diChi(utente) {
  if (!utente || utente === chi) return;
  if (chi) svuota();
  chi = utente;
}

/** Si esce: via tutto, dalla memoria e dal dispositivo. */
export function svuota() {
  giro += 1; chi = null;
  for (const s of voci.values()) { Object.assign(s, { dati: undefined, quando: 0, daDisco: false, errore: null, corsa: null, disco: null }); avvisa(s); }
  return suDisco("readwrite", (m) => m.clear());
}

/** Una modifica appena salvata nel database, da vedere subito senza ricaricare tutto. */
export function cambia(voce, fai) {
  const s = stato(voce);
  s.toccato = Date.now();
  if (s.dati === undefined) return;
  s.dati = fai(s.dati);
  conserva(voce, s);
  avvisa(s);
}

/** Porta avanti il lavoro mentre la persona guarda altro. */
export const riscalda = (elenco) => elenco.forEach((v) => prepara(v, 10 * 60 * 1000));

/** In una pagina: { dati, aggiorno, errore, quando, daDisco }. `dati` resta anche
 *  se l'aggiornamento non riesce. Con `voce` nulla non chiede niente. */
export function useDispensa(voce, fresco) {
  const [, ridisegna] = useReducer((n) => n + 1, 0);
  useEffect(() => {
    if (!voce) return undefined;
    const s = stato(voce);
    s.ascolti.add(ridisegna);
    prepara(voce, fresco);
    ridisegna();
    return () => { s.ascolti.delete(ridisegna); };
  }, [voce, fresco]);
  const s = voce ? stato(voce) : null;
  return { dati: s?.dati, aggiorno: !!s?.corsa, errore: s?.errore ?? null, quando: s?.quando ?? 0, daDisco: !!s?.daDisco };
}
