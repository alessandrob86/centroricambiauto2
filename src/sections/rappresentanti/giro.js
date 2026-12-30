/* Il «ragionatore» del giro: chi andare a trovare, in che giorno e in che ordine. Senza React e senza rete.
   Lavora su una tabella di secondi di strada già calcolata: `sec(a, b)`, con 0 = da dove si parte. */

export const MIN = 60;
export const minuti = (hhmm) => { const [h, m] = String(hhmm ?? "").split(":").map(Number); return (h || 0) * 60 + (m || 0); };
export const orario = (m) => { const t = Math.round(m); return `${Math.floor(t / 60) % 24}:${String(((t % 60) + 60) % 60).padStart(2, "0")}`; };
/** Gli orari si dicono a cinque minuti: nessuno arriva alle 9:07. */
export const tondo = (m) => Math.round(m / 5) * 5;

export const SOLITO = { parti: "08:30", visita: 40, pranzo: "12:30", pausa: 60, rientro: "17:30", quante: 6 };

/** Gli orari di una giornata. `strade[i]` = secondi per arrivare alla tappa i; l'ultimo è il rientro. */
export function orari(strade, o) {
  const pranzo = o.pausa ? minuti(o.pranzo) : null; let t = minuti(o.parti), mangiato = pranzo == null;
  const mangia = () => { if (!mangiato && t >= pranzo - 15) { t += o.pausa; mangiato = true; } };
  const arrivi = [];
  for (let i = 0; i < strade.length - 1; i++) { mangia(); t += strade[i] / MIN; mangia(); arrivi.push(t); t += o.visita; }
  if (strade.length > 1) { mangia(); t += strade[strade.length - 1] / MIN; }
  return { arrivi, fine: t };
}

export const strade = (ordine, sec) => { const r = []; let da = 0; for (const x of ordine) { r.push(sec(da, x)); da = x; } r.push(sec(da, 0)); return r; };
export const costo = (ordine, sec) => (ordine.length ? strade(ordine, sec).reduce((a, b) => a + b, 0) : 0);

/** L'ordine più corto: si parte dalla tappa più vicina, poi si gira e si sposta finché si guadagna. */
export function inOrdine(tappe, sec) {
  if (tappe.length < 2) return tappe.slice();
  const prova = (primo) => {
    const resta = new Set(tappe), r = []; let da = primo ?? 0;
    if (primo != null) { r.push(primo); resta.delete(primo); }
    while (resta.size) { let m = null, d = Infinity; for (const x of resta) { const s = sec(da, x); if (s < d) { d = s; m = x; } } r.push(m); resta.delete(m); da = m; }
    return migliora(r, sec);
  };
  let m = null, c = Infinity;
  for (const p of [null, ...(tappe.length <= 12 ? tappe : [])]) { const r = prova(p), k = costo(r, sec); if (k < c - 1) { c = k; m = r; } }
  return m;
}

function migliora(r, sec) {
  let c = costo(r, sec), ancora = true;
  while (ancora) {
    ancora = false;
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
      const q = [...r.slice(0, i), ...r.slice(i, j + 1).reverse(), ...r.slice(j + 1)], k = costo(q, sec);
      if (k < c - 1) { r = q; c = k; ancora = true; }
    }
    for (let i = 0; i < r.length; i++) for (let j = 0; j < r.length; j++) {
      if (i === j) continue;
      const q = r.slice(), [x] = q.splice(i, 1); q.splice(j, 0, x); const k = costo(q, sec);
      if (k < c - 1) { r = q; c = k; ancora = true; }
    }
  }
  return r;
}

/** Dove infilare una tappa in più perché costi meno strada: { dove, piu } in secondi. */
export function infila(ordine, x, sec) {
  let m = { dove: 0, piu: Infinity };
  for (let i = 0; i <= ordine.length; i++) {
    const a = i ? ordine[i - 1] : 0, b = i < ordine.length ? ordine[i] : 0, d = sec(a, x) + sec(x, b) - (ordine.length ? sec(a, b) : 0);
    if (d < m.piu) m = { dove: i, piu: d };
  }
  return m;
}

/* Quanto conta il perché: prima chi non compra più, poi chi compra meno, poi chi può comprare di più. */
const CONTA = { fermi: 50, calo: 40, piu: 25, mai: 5 };
/** Quanto è urgente andarci, da 0 a 100. Chi si è visto nelle ultime due settimane non si propone. */
export function urgenza(c, oggi) {
  const g = c.vista ? Math.round((new Date(oggi) - new Date(c.vista)) / 86400000) : null;
  if (g != null && g < 14) return 0;
  const visto = g == null ? 30 : Math.min(30, g / 3);   // mai visto = come uno che non si vede da mesi
  return Math.min(100, visto + (CONTA[c.gruppo] ?? 0) + (c.peso ?? 0) * 20);
}

const VALE = 0.6;

/** Prepara la settimana. `clienti`: [{ i, urgenza }] con `i` = riga della tabella; `giorni`: per ognuno le tappe già
 *  messe (restano) oppure null se quel giorno non si gira; `opzioni`: gli orari di ogni giorno. Torna le tappe, già in ordine. */
export function prepara({ clienti, giorni, sec, opzioni }) {
  const liberi = new Map(clienti.map((c) => [c.i, c.urgenza]));
  const cista = (r, k) => { const o = opzioni[k]; return r.length <= o.quante && orari(strade(r, sec), o).fine <= minuti(o.rientro); };
  const esce = giorni.map((g) => (g ? inOrdine(g, sec) : null));
  for (const g of esce) for (const x of g ?? []) liberi.delete(x);
  /* un'urgenza vale strada, e cresce in fretta: per chi non compra più si fa anche un'ora in più, per chi non ha mai comprato meno di dieci minuti */
  const vale = (x) => liberi.get(x) ** 2 * VALE;
  for (let k = 0; k < esce.length; k++) {
    if (!esce[k] || !liberi.size) continue;
    let r = esce[k]; const { quante } = opzioni[k];
    if (!r.length) {
      /* il centro della giornata: il posto dove, intorno, ci sono più clienti da vedere */
      let m = null, p = -Infinity;
      for (const x of liberi.keys()) {
        if (!cista([x], k)) continue;
        const vicini = [...liberi.keys()].map((y) => vale(y) + 420 - Math.min(sec(x, y), sec(y, x))).filter((v) => v > 0).sort((a, b) => b - a).slice(0, quante);
        const v = vicini.reduce((a, b) => a + b, 0) - sec(0, x) * .35; if (v > p) { p = v; m = x; }
      }
      if (m == null) continue;
      r = [m]; liberi.delete(m);
    }
    while (r.length < quante) {
      let m = null, p = -Infinity;
      for (const x of liberi.keys()) { const i = infila(r, x, sec), v = vale(x) - i.piu; if (v > p) { const q = r.slice(); q.splice(i.dove, 0, x); if (cista(q, k)) { p = v; m = q; } } }
      if (!m) break;
      const nuovo = m.find((x) => !r.includes(x)); r = m; liberi.delete(nuovo);
    }
    esce[k] = inOrdine(r, sec);
  }
  /* si scambiano le visite fra un giorno e l'altro se così si fa meno strada */
  const fissi = new Set(giorni.flatMap((g) => g ?? []));
  for (let giro = 0, ancora = true; ancora && giro < 4; giro++) {
    ancora = false;
    for (let a = 0; a < esce.length; a++) for (let b = 0; b < esce.length; b++) {
      if (a === b || !esce[a] || !esce[b]) continue;
      for (const x of esce[a]) {
        if (fissi.has(x)) continue;
        const senza = esce[a].filter((y) => y !== x), qui = costo(esce[a], sec) + costo(esce[b], sec), i = infila(esce[b], x, sec);
        const con = esce[b].slice(); con.splice(i.dove, 0, x);
        if (senza.length && cista(con, b) && costo(senza, sec) + costo(con, sec) < qui - 120) { esce[a] = senza; esce[b] = con; ancora = true; break; }
        const altro = esce[b].find((y) => {
          if (fissi.has(y)) return false;
          const s1 = senza.slice(), s2 = esce[b].filter((z) => z !== y); s1.splice(infila(s1, y, sec).dove, 0, y); s2.splice(infila(s2, x, sec).dove, 0, x);
          if (costo(s1, sec) + costo(s2, sec) < qui - 120 && cista(s1, a) && cista(s2, b)) { esce[a] = s1; esce[b] = s2; return true; }
          return false;
        });
        if (altro != null) { ancora = true; break; }
      }
    }
  }
  return esce.map((r) => r && inOrdine(r, sec));
}

/* ---------- le settimane ---------- */
const due = (n) => String(n).padStart(2, "0");
export const giornoIso = (d) => `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`;
export const daIso = (s) => { const [a, m, g] = String(s).split("-").map(Number); return new Date(a, m - 1, g); };
export const sposta = (s, n) => { const d = daIso(s); d.setDate(d.getDate() + n); return giornoIso(d); };
export const lunediDi = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return giornoIso(x); };
/** La settimana da preparare: questa, ma da sabato in poi la prossima. */
export const settimanaGiusta = (d = new Date()) => { const l = lunediDi(d); return d.getDay() === 6 || d.getDay() === 0 ? sposta(l, 7) : l; };

/* Pasqua, per sapere quand'è lunedì dell'Angelo. */
function pasquetta(a) {
  const g = a % 19, c = Math.floor(a / 100), h = (c - Math.floor(c / 4) - Math.floor((8 * c + 13) / 25) + 19 * g + 15) % 30, i = h - Math.floor(h / 28) * (1 - Math.floor(29 / (h + 1)) * Math.floor((21 - g) / 11)), j = (a + Math.floor(a / 4) + i + 2 - c + Math.floor(c / 4)) % 7, l = i - j, m = 3 + Math.floor((l + 40) / 44);
  return giornoIso(new Date(a, m - 1, l + 28 - 31 * Math.floor(m / 4) + 1));
}
const FESTE = { "01-01": "Capodanno", "01-06": "Epifania", "04-25": "Liberazione", "05-01": "Festa del lavoro", "06-02": "Festa della Repubblica", "08-15": "Ferragosto", "10-04": "San Francesco", "11-01": "Ognissanti", "12-08": "Immacolata", "12-25": "Natale", "12-26": "Santo Stefano" };
/** Il nome della festa, o null. San Francesco è tornato festa nel 2026. */
export function festa(iso) {
  if (iso === pasquetta(Number(iso.slice(0, 4)))) return "Lunedì dell'Angelo";
  const f = FESTE[iso.slice(5)] ?? null; return f === "San Francesco" && iso < "2026" ? null : f;
}

/** Un punto per Google Maps: le coordinate se il posto è sicuro, altrimenti via e comune. Mai il nome del cliente. */
export const metaGoogle = (c) => (c.lat != null && (c.controllato || !c.via || c.preciso === "civico" || c.preciso === "persona") ? `${Number(c.lat).toFixed(5)},${Number(c.lon).toFixed(5)}` : [c.via, c.cap, c.citta].filter(Boolean).join(" "));
export const portami = (c) => `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(metaGoogle(c))}`;
/** Il giro di un giorno in Google Maps. Accetta al massimo nove tappe in mezzo: oltre, si divide in più pezzi. */
export function googleMaps(partenza, tappe) {
  const tutti = [partenza, ...tappe, partenza].map(metaGoogle), pezzi = [];
  for (let i = 0; i < tutti.length - 1; i += 10) {
    const q = tutti.slice(i, i + 11), v = q.slice(1, -1);
    pezzi.push(`https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=${encodeURIComponent(q[0])}&destination=${encodeURIComponent(q[q.length - 1])}${v.length ? `&waypoints=${encodeURIComponent(v.join("|"))}` : ""}`);
  }
  return pezzi;
}
