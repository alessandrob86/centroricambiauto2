/* Il giro suggerito: perché un cliente va visto, in che zona sta, quando la persona è libera. Senza React e senza rete. */
import { minuti, orario } from "./giro.js";

const num = (x) => Number(x) || 0;

/* ---------- perché: dagli acquisti di Andamento ---------- */

/** I cinque gruppi, dal più urgente. Ogni cliente sta in uno solo. */
export const SCOPI = [
  { id: "fermi", nome: "Non comprano più" },
  { id: "calo", nome: "Comprano molto meno" },
  { id: "piu", nome: "Possono comprare di più" },
  { id: "mai", nome: "Nessun acquisto" },
  { id: "bene", nome: "Comprano già bene" },
];

/** Il nome di un gruppo. «Nessun acquisto» dice anche da quando, perché dipende dagli anni caricati in Andamento. */
export const nomeGruppo = (id, gruppi) => (id === "mai" && [...(gruppi?.values() ?? [])].find((x) => x.gruppo === "mai")?.motivo) || SCOPI.find((s) => s.id === id)?.nome;

/** Codice → { gruppo, motivo, peso }. `lista` arriva da `conGruppo` di Andamento e `d` sono i suoi numeri: «non compra più» e
 *  «compra molto meno» sono gli stessi di là. `peso` (0–1): dentro al gruppo, chi conta di più in euro. Gli importi non escono da qui.
 *  `diUno`: l'elenco è di una persona sola. Allora chi manca non è che non compra: il suo fatturato conta per un collega. */
export function perAcquisti(clienti, lista, d, diUno = false) {
  const di = new Map(); for (const c of lista ?? []) for (const k of [c.codice, ...(c.vecchi ?? [])]) di.set(k, c);
  const aMeta = new Set((d.incompleti ?? []).map((i) => i.mese)), mesi = (d.mesi ?? []).filter((m) => m.ora != null && !aMeta.has(m.m)).map((m) => m.m).filter((m) => m > 0).sort((a, b) => b - a);
  const soglia = mesi.length >= 3 ? d.anno * 100 + mesi[2] : null, compra = (c) => (soglia ? (c.ultimo ?? 0) >= soglia : num(c.ora) > 0);
  const attivi = clienti.map((c) => di.get(c.codice)).filter((c) => c && c.gruppo !== "fermi" && compra(c)).map((c) => num(c.ora)).sort((a, b) => a - b);
  const poco = (attivi[Math.floor(attivi.length / 2)] ?? 0) / 2, dal = d.anni?.includes(d.anno - 1) ? d.anno - 1 : d.anno;
  const guarda = (c, codice) => {
    if (!c && diUno && codice) return ["bene", "Il fatturato è di un collega", 0];
    if (!c || (num(c.ora) <= 0 && num(c.prima) <= 0 && num(c.prima_anno) <= 0 && !c.ultimo)) return ["mai", `Nessun acquisto dal ${dal}`, 0];
    if (c.gruppo === "fermi") return ["fermi", "Non compra più", num(c.prima_anno) || num(c.prima) || num(c.ora)];
    if (c.gruppo === "calo") return ["calo", "Compra molto meno", num(c.prima) - num(c.ora_c)];
    if (!compra(c)) return ["piu", "Comprava solo ogni tanto", num(c.prima_anno) + num(c.ora)];
    const obiettivo = num(c.obiettivo) * (mesi.length ? mesi.length / 12 : 1);
    if (obiettivo > 0 && num(c.ora) < obiettivo) return ["piu", "Sotto l'obiettivo", obiettivo - num(c.ora)];
    if (c.gruppo === "nuovi") return ["piu", "Compra da poco", num(c.ora)];
    if (c.prima != null && num(c.ora_c) < num(c.prima) * 0.9) return ["piu", "Compra un po' meno", num(c.prima) - num(c.ora_c)];
    if (num(c.ora) < poco) return ["piu", "Compra poco", poco - num(c.ora)];
    return ["bene", null, 0];
  };
  const righe = clienti.map((c) => [c.codice, ...guarda(di.get(c.codice), c.codice)]);
  for (const { id } of SCOPI) {
    const suoi = righe.filter((r) => r[1] === id).sort((a, b) => a[3] - b[3]);
    suoi.forEach((r, i) => { r[3] = r[3] > 0 ? (i + 1) / suoi.length : 0; });
  }
  return new Map(righe.map(([codice, gruppo, motivo, peso]) => [codice, { gruppo, motivo, peso }]));
}

/* ---------- dove: le zone di questi clienti ---------- */

const KM = (a, b) => Math.hypot((a.lat - b.lat) * 111.2, (a.lon - b.lon) * 111.2 * Math.cos((a.lat * Math.PI) / 180));
const mezzo = (l) => { const s = l.slice().sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const centro = (l) => ({ lat: mezzo(l.map((c) => c.lat)), lon: mezzo(l.map((c) => c.lon)) });
const TANTI = 40, POCHI = 4, QUANTE = 11;

/** Le zone, dalla più piena: i comuni vicini stanno insieme, una città con tanti clienti si divide in centro, nord, sud, est e ovest,
 *  e chi è da solo lontano da tutti finisce in «Altri comuni». */
export function zoneDi(clienti) {
  const con = clienti.filter((c) => c.lat != null && c.citta), perComune = new Map();
  for (const c of con) { const k = c.citta.toLowerCase(); if (!perComune.has(k)) perComune.set(k, []); perComune.get(k).push(c); }
  const pezzi = [], comuni = [];
  for (const l of perComune.values()) {
    const c = centro(l), nome = l[0].citta;
    if (l.length < TANTI) { comuni.push({ nome, l, ...c }); continue; }
    /* il centro è il terzo più vicino al mezzo; gli altri si dividono secondo la direzione */
    const d = l.map((x) => ({ x, km: KM(c, x), a: Math.atan2(x.lat - c.lat, (x.lon - c.lon) * Math.cos((c.lat * Math.PI) / 180)) })).sort((a, b) => a.km - b.km), dentro = Math.ceil(l.length / 3);
    const parti = { centro: d.slice(0, dentro).map((q) => q.x), est: [], nord: [], ovest: [], sud: [] };
    for (const q of d.slice(dentro)) parti[["ovest", "sud", "est", "nord", "ovest"][Math.floor((q.a + Math.PI) / (Math.PI / 2) + 0.5)]].push(q.x);
    for (const [p, suoi] of Object.entries(parti)) if (suoi.length) pezzi.push({ nome: `${nome} ${p}`, l: suoi, fisso: true, ...centro(suoi) });
  }
  comuni.sort((a, b) => b.l.length - a.l.length || a.nome.localeCompare(b.nome));
  const unisci = (raggio) => {
    const zone = pezzi.map((p) => ({ ...p, l: p.l.slice(), comuni: 1 }));
    for (const c of comuni) {
      const z = zone.filter((q) => !q.fisso && KM(q, c) <= raggio).sort((a, b) => KM(a, c) - KM(b, c))[0];
      if (z) { z.l.push(...c.l); z.comuni += 1; } else zone.push({ ...c, l: c.l.slice(), comuni: 1 });
    }
    /* le zone di uno o due clienti vanno con la più vicina */
    for (const z of zone.filter((q) => q.l.length < POCHI).sort((a, b) => a.l.length - b.l.length)) {
      if (z.l.length >= POCHI) continue;
      const v = zone.filter((q) => q !== z && q.l.length).sort((a, b) => KM(a, z) - KM(b, z))[0];
      if (v && KM(v, z) <= raggio * 2.5) { if (!v.fisso && v.l.length < z.l.length) { v.nome = z.nome; v.lat = z.lat; v.lon = z.lon; } v.l.push(...z.l); v.comuni += z.comuni; z.l = []; }
    }
    return zone.filter((z) => z.l.length);
  };
  let zone = []; for (const r of [5, 7, 9, 12, 15]) { zone = unisci(r); if (zone.filter((z) => !z.fisso && z.l.length >= POCHI).length <= QUANTE) break; }
  const sole = zone.filter((z) => z.l.length < POCHI), insieme = sole.length > 1 && sole.length < zone.length ? sole : [];
  /* il nome: il comune con più clienti, e anche il secondo se ne ha quasi altrettanti */
  const nome = (z) => {
    if (z.fisso || z.comuni === 1) return z.nome;
    const k = new Map(); for (const c of z.l) k.set(c.citta, (k.get(c.citta) ?? 0) + 1);
    const [a, b] = [...k].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])); return b[1] >= POCHI && b[1] >= a[1] * 0.6 ? `${a[0]} e ${b[0]}` : `${a[0]} e dintorni`;
  };
  const esce = zone.filter((z) => !insieme.includes(z)).map((z) => ({ nome: nome(z), ids: new Set(z.l.map((c) => c.id)) })).sort((a, b) => b.ids.size - a.ids.size || a.nome.localeCompare(b.nome));
  return insieme.length ? [...esce, { nome: "Altri comuni", ids: new Set(insieme.flatMap((z) => z.l.map((c) => c.id))) }] : esce;
}

/* ---------- quando: gli orari di un giorno ---------- */

/** Gli orari veri di un giorno: i suoi, se ne ha, altrimenti i soliti. Chi lavora mezza giornata non si ferma a pranzo. */
export function delGiorno(o, g) {
  const r = { ...o, parti: g?.dalle ?? o.parti, rientro: g?.alle ?? o.rientro }, p = minuti(o.pranzo);
  if (r.pausa && (minuti(r.parti) >= p || minuti(r.rientro) <= p + r.pausa)) r.pausa = 0;
  return r;
}
const due = (m) => orario(m).padStart(5, "0");
/** Le mezze giornate di questa persona: prima e dopo il suo pranzo. */
export const mattina = (o) => ({ dalle: o.parti, alle: due(minuti(o.pranzo)) });
export const pomeriggio = (o) => ({ dalle: due(minuti(o.pranzo) + num(o.pausa)), alle: o.rientro });
/** Oggi si comincia da adesso, al quarto d'ora dopo. Se resta meno di un'ora e mezza oggi non si gira. */
export function daAdesso(o, adesso = new Date()) {
  const ora = Math.ceil((adesso.getHours() * 60 + adesso.getMinutes()) / 15) * 15; if (ora <= minuti(o.parti)) return {};
  return minuti(o.rientro) - ora < 90 ? null : { dalle: due(ora), alle: o.rientro };
}
/** Quante visite ci stanno al massimo in un giorno, contando pochi minuti di strada fra una e l'altra. */
export const postoIn = (o, g) => { const x = delGiorno(o, g); return Math.max(0, Math.min(x.quante, Math.floor((minuti(x.rientro) - minuti(x.parti) - x.pausa) / (x.visita + 10)))); };
