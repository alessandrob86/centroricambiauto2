/* I conti degli ordini ai fornitori: funzioni pure, niente React e niente database.

   I POLI. Ogni quantità è divisa in due: «fio» (Fiorenzuola, con Collecchio e
   Milano) e «nap» (Napoli: Vomero e Poggioreale). Le filiali di ogni polo stanno
   nelle impostazioni del database («poli»).

   I KIT. I pezzi che arrivano dai kit non si scrivono nelle righe dei filtri:
   si ricalcolano ogni volta (kit ordinati × pezzi per kit). Così cambiare o
   togliere un kit non lascia pezzi orfani. */

export const POLI = ["fio", "nap"];
export const NOME_POLO = { fio: "Fiorenzuola", nap: "Napoli" };

export const CATEGORIE = [
  { id: "aria", nome: "Aria", lungo: "Filtri aria" },
  { id: "abitacolo", nome: "Abitacolo", lungo: "Filtri abitacolo" },
  { id: "olio", nome: "Olio", lungo: "Filtri olio" },
  { id: "carburante", nome: "Carburante", lungo: "Filtri carburante" },
];
export const nomeCategoria = (id) => CATEGORIE.find((c) => c.id === id)?.nome ?? id;

const n = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);

export const euro = (x, cifre = 2) =>
  x == null || !Number.isFinite(Number(x)) ? "—" : Number(x).toLocaleString("it-IT", { style: "currency", currency: "EUR", minimumFractionDigits: cifre, maximumFractionDigits: cifre });
export const numero = (x, cifre = 0) =>
  x == null || !Number.isFinite(Number(x)) ? "—" : Number(x).toLocaleString("it-IT", { minimumFractionDigits: cifre, maximumFractionDigits: cifre });

/* Le righe del database ({filtro_id|kit_id|formato_id, polo, quantita}) in mappe articolo → {fio, nap}. */
export function quantitaPerArticolo(righe) {
  const filtri = new Map(), kit = new Map(), formati = new Map();
  for (const r of righe ?? []) {
    const [mappa, id] = r.filtro_id ? [filtri, r.filtro_id] : r.kit_id ? [kit, r.kit_id] : [formati, r.formato_id];
    if (!id) continue;
    if (!mappa.has(id)) mappa.set(id, { fio: 0, nap: 0 });
    mappa.get(id)[r.polo] += n(r.quantita);
  }
  return { filtri, kit, formati };
}

/* L'esplosione: per ogni filtro i pezzi sfusi, quelli dai kit e il totale per polo,
   con il dettaglio di quali kit li hanno portati. */
export function esplodi(q, kitPerId) {
  const conti = new Map();
  const voce = (id) => {
    if (!conti.has(id)) conti.set(id, { sfusi: { fio: 0, nap: 0 }, kit: { fio: 0, nap: 0 }, tot: { fio: 0, nap: 0 }, totale: 0, dettaglio: [] });
    return conti.get(id);
  };
  for (const [id, s] of q.filtri) {
    const v = voce(id);
    v.sfusi = { ...s };
  }
  for (const [kitId, k] of q.kit) {
    const kit = kitPerId.get(kitId);
    if (!kit || (!k.fio && !k.nap)) continue;
    for (const c of kit.componenti) {
      const v = voce(c.filtro_id);
      const fio = k.fio * c.quantita, nap = k.nap * c.quantita;
      v.kit.fio += fio;
      v.kit.nap += nap;
      v.dettaglio.push({ kit, kitFio: k.fio, kitNap: k.nap, perKit: c.quantita, fio, nap });
    }
  }
  for (const v of conti.values()) {
    v.tot = { fio: v.sfusi.fio + v.kit.fio, nap: v.sfusi.nap + v.kit.nap };
    v.totale = v.tot.fio + v.tot.nap;
  }
  return conti;
}

/* Arrotondamento a 4 cifre per le righe, a 2 solo alla fine (come il gestionale di prima). */
const r4 = (x) => Math.round(x * 1e4) / 1e4;
const r2 = (x) => Math.round(x * 100) / 100;

/* I riquadri dell'ordine filtri: pezzi e importi per polo, totale, codici senza prezzo.
   `righe` = [{ codice, categoria, prezzo, sfusi, kit, tot, totale }], `kitUnita` = kit ordinati per polo. */
export function totaliFiltri(righe, kitUnita = { fio: 0, nap: 0 }) {
  const t = {
    sfusi: { fio: 0, nap: 0 }, daKit: { fio: 0, nap: 0 }, pezzi: { fio: 0, nap: 0 }, kit: { ...kitUnita },
    importo: { fio: 0, nap: 0 }, totalePezzi: 0, totaleImporto: 0, codici: 0, senzaPrezzo: [], perCategoria: {},
  };
  for (const r of righe) {
    if (!r.totale) continue;
    t.codici += 1;
    for (const p of POLI) {
      t.sfusi[p] += r.sfusi[p];
      t.daKit[p] += r.kit[p];
      t.pezzi[p] += r.tot[p];
      if (r.prezzo != null) t.importo[p] += r4(r.tot[p] * r.prezzo);
    }
    t.perCategoria[r.categoria] = (t.perCategoria[r.categoria] ?? 0) + r.totale;
    if (r.prezzo == null) t.senzaPrezzo.push(r.codice);
  }
  t.totalePezzi = t.pezzi.fio + t.pezzi.nap;
  t.importo = { fio: r2(t.importo.fio), nap: r2(t.importo.nap) };
  t.totaleImporto = r2(t.importo.fio + t.importo.nap);
  return t;
}

/* Il costo di un kit ai prezzi d'acquisto di oggi, e il margine sul netto di vendita. */
export function costoKit(kit, filtroPerId) {
  let costo = 0, manca = false;
  for (const c of kit.componenti) {
    const f = filtroPerId.get(c.filtro_id);
    if (f?.prezzo == null) { manca = true; continue; }
    costo += f.prezzo * c.quantita;
  }
  costo = r4(costo);
  const margine = !manca && kit.netto > 0 ? Math.round(((kit.netto - costo) / kit.netto) * 1000) / 10 : null;
  return { costo, manca, margine };
}

/* I due prezzi di vendita di riferimento per categoria: prezzo ÷ divisore (dalle impostazioni). */
export function margini(filtro, impostazioni) {
  const regole = impostazioni?.margini_filtri?.[filtro.categoria];
  if (!Array.isArray(regole) || filtro.prezzo == null) return [];
  return regole.map((r) => ({ etichetta: r.etichetta, valore: n(r.divisore) > 0 ? r4(filtro.prezzo / n(r.divisore)) : null }));
}

/* Listino L2F: se manca, dal listino di riferimento per il coefficiente delle impostazioni. */
export function listinoL2f(filtro, impostazioni) {
  if (filtro.listino_l2f != null) return filtro.listino_l2f;
  const k = n(impostazioni?.listino_da_riferimento?.coefficiente);
  return filtro.listino_pux != null && k > 0 ? r4(filtro.listino_pux * k) : null;
}

/* ---------- EAN-13 ---------- */

export function cifraControllo(primi12) {
  let somma = 0;
  for (let i = 0; i < 12; i++) somma += Number(primi12[i]) * (i % 2 === 0 ? 1 : 3);
  return String((10 - (somma % 10)) % 10);
}

export function controllaEan(codice) {
  const c = String(codice ?? "").trim();
  if (!c) return { valido: true, motivo: "" };
  if (!/^\d+$/.test(c)) return { valido: false, motivo: "Deve contenere solo cifre." };
  if (c.length !== 13) return { valido: false, motivo: `Ha ${c.length} cifre invece di 13.` };
  const attesa = cifraControllo(c.slice(0, 12));
  if (c[12] !== attesa) return { valido: false, motivo: `L'ultima cifra dovrebbe essere ${attesa}.` };
  return { valido: true, motivo: "EAN-13 valido." };
}

/* Il prossimo EAN libero della serie della casa (prefisso e partenza dalle impostazioni). */
export function prossimoEan(filtri, impostazioni) {
  const prefisso = String(impostazioni?.ean_l2f?.prefisso ?? "");
  if (!/^\d{6,11}$/.test(prefisso)) return null;
  let massimo = null;
  for (const f of filtri) {
    const b = String(f.barcode ?? "").trim();
    if (b.length === 13 && /^\d+$/.test(b) && b.startsWith(prefisso)) {
      const v = Number(b.slice(0, 12));
      if (massimo == null || v > massimo) massimo = v;
    }
  }
  const coda = 12 - prefisso.length;
  const primi12 = massimo != null
    ? String(massimo + 1).padStart(12, "0")
    : prefisso + String(n(impostazioni?.ean_l2f?.minimo) + 1).padStart(coda, "0");
  return primi12 + cifraControllo(primi12);
}

/* ---------- ricerca ---------- */

const pulito = (s) => String(s ?? "").toLowerCase().replace(/[\s./-]+/g, "");

/* Cerca nei codici del filtro: L2F, fornitore, Purflux, Tecnocar, Zaffo, UFI, EAN. */
export function filtroCorrisponde(f, testo) {
  const t = pulito(testo);
  if (!t) return true;
  return [f.codice_l2f, f.rif_fornitore, f.purflux, f.tecnocar, f.zaffo, f.ufi, f.barcode].some((c) => pulito(c).includes(t));
}

/* Un numero scritto all'italiana («1.250,50», «3,5», «12»). null se vuoto, NaN se non si legge. */
export function leggiNumero(testo) {
  const s = String(testo ?? "").trim().replace(/\s|€/g, "");
  if (!s) return null;
  const pulito = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s;
  const v = Number(pulito);
  return Number.isFinite(v) ? v : NaN;
}

/* ---------- lubrificanti ---------- */

/* I pezzi di un formato divisi in cartoni interi e pezzi sfusi (serve al conto con la promo). */
export function inCartoni(pezzi, formato) {
  const pc = Math.max(1, n(formato.pezzi_cartone));
  return pc > 1 ? { cartoni: Math.floor(pezzi / pc), pezzi: pezzi % pc } : { cartoni: 0, pezzi };
}

/* Un titolo di partenza per un ordine nuovo: «<fornitore> dicembre 2026». */
export function titoloProposto(fornitore, data = new Date()) {
  const mese = data.toLocaleDateString("it-IT", { month: "long", year: "numeric" });
  return `${fornitore?.nome ?? "Ordine"} ${mese}`;
}

export const dataBreve = (iso) => (iso ? new Date(iso).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric" }) : "");
export const dataOra = (iso) => (iso ? new Date(iso).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
