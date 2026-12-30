/* Da «Via Emilia Ovest 12, Parma» al punto sulla mappa, senza chiederlo a nessuno: comuni, vie e
   numeri civici stanno in public/strade/<zona>.indirizzi.gz (da OpenStreetMap). Senza React e senza rete. */

export const pulita = (s) => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const n36 = (s) => parseInt(s, 36);

/* I modi di scrivere una via che nell'anagrafica si trovano abbreviati. */
const INTERE = { v: "via", vle: "viale", "v le": "viale", p: "piazza", pza: "piazza", pzza: "piazza", "p zza": "piazza", "p za": "piazza", ple: "piazzale", "p le": "piazzale", "p tta": "piazzetta", c: "corso", cso: "corso", "c so": "corso",
  str: "strada", stra: "strada", sda: "strada", "s da": "strada", "l go": "largo", lgo: "largo", vlo: "vicolo", "v lo": "vicolo", vco: "vicolo", trav: "traversa", ctr: "contrada", cda: "contrada", "c da": "contrada", loc: "localita", fraz: "frazione", fr: "frazione",
  "f lli": "fratelli", flli: "fratelli", prov: "provinciale", prov1e: "provinciale", naz: "nazionale", stat: "statale", circ: "circonvallazione", gen: "generale", "s s": "statale", ss: "statale", sp: "provinciale", "s p": "provinciale", dr: "dottor", ing: "ingegner", prof: "professor", mons: "monsignor", ten: "tenente", cap: "capitano", mar: "maresciallo", on: "onorevole", s: "san", sta: "santa", ss1: "santi" };
const DOPPIE = new RegExp(`(^| )(${Object.keys(INTERE).filter((k) => k.includes(" ")).join("|")})(?= |$)`, "g");
/* Parole che dicono che tipo di strada è, o che ci sono solo ogni tanto: contano poco nel confronto. */
const TIPI = new Set("via viale piazza piazzale piazzetta corso strada largo vicolo traversa contrada localita frazione statale provinciale comunale nazionale borgo rione cupa calata salita discesa galleria prolungamento zona area artigianale industriale quartiere villaggio".split(" "));
const MUTE = new Set("di del della dei degli delle dello d da dal a al alla in e ed la le il lo l i gli san santa santo santi don dottor ingegner professor monsignor generale tenente capitano maresciallo onorevole fratelli km snc n nr num numero int interno angolo".split(" "));
const ROMANI = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12, xx: 20, xxi: 21, xxii: 22, xxiii: 23, xxiv: 24, xxv: 25, xxix: 29 };
const MESI = "gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre".split(" ");
const PAROLE_NUMERI = { uno: 1, primo: 1, due: 2, tre: 3, quattro: 4, cinque: 5, venti: 20, venticinque: 25 };

export function scomponi(testo) {
  let s = ` ${pulita(testo)} `.replace(/ (n|nr|num|numero|civ|civico) (?=\d)/g, " ").replace(/ (snc|s n c|sn|s n) /g, " ").trim().replace(DOPPIE, (_, a, b) => a + INTERE[b]);
  const p = s.split(" ").filter(Boolean); let numero = null, lettera = "", dove = -1;
  /* il civico è l'ultimo numero che non fa parte del nome (non «25 aprile», non «km 12») */
  for (let i = p.length - 1; i > 0; i--) {
    const m = /^(\d{1,4})([a-z]?)$/.exec(p[i]);
    if (!m || MESI.includes(p[i + 1]) || p[i - 1] === "km" || (p[i - 1] === "statale" || p[i - 1] === "provinciale") && i === 1) continue;
    if (/^\d{1,4}$/.test(p[i - 1]) && i - 1 > 0) continue;               // «12/14»: vale il primo
    numero = Number(m[1]); lettera = m[2] || (/^[a-z]$/.test(p[i + 1] ?? "") ? p[i + 1] : ""); dove = i; break;
  }
  const via = dove > 0 ? p.slice(0, dove) : p.filter((x, i) => i === 0 || !/^\d{5}$/.test(x)), resto = dove > 0 ? p.slice(dove + 1).filter((x) => !/^\d+[a-z]?$/.test(x) && x.length > 1) : [];
  return { via: via.map((x, i) => (i === 0 || x.length > 1 && x !== "on" && x !== "mar" && x !== "cap" && x !== "ten" ? INTERE[x] ?? x : x)), numero, lettera, resto };
}

const chiave = (x) => (ROMANI[x] && x !== "v" && x !== "i" && x !== "x" ? String(ROMANI[x]) : PAROLE_NUMERI[x] ? String(PAROLE_NUMERI[x]) : x);
/** Le parole che contano; le iniziali puntate («G. Verdi») restano a parte. */
function peso(parole) {
  const p = parole.map(chiave), forti = p.filter((x) => (x.length > 1 || /\d/.test(x)) && !TIPI.has(x) && !MUTE.has(x));
  return { tipo: p.find((x) => TIPI.has(x)) ?? null, forti: forti.length ? forti : p.filter((x) => x.length > 1 && !["via", "viale", "piazza"].includes(x)), iniziali: p.filter((x) => /^[a-z]$/.test(x)), tutte: p.join(" ") };
}

/** Quanti errori di battitura fra due parole, fino a due. */
export function errori(a, b) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 3;
  let r = Array.from({ length: b.length + 1 }, (_, i) => i), rr = null;
  for (let i = 1; i <= a.length; i++) {
    const q = [i];
    for (let j = 1; j <= b.length; j++) { q[j] = Math.min(r[j] + 1, q[j - 1] + 1, r[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (rr && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) q[j] = Math.min(q[j], rr[j - 2] + 1); }
    rr = r; r = q;
  }
  return r[b.length];
}
/* con un'altra iniziale non è un errore di battitura, è un'altra via: Cellini e Bellini, Boschi e Toschi */
const simile = (a, b) => { if (a === b) return 1; if (a[0] !== b[0] && !/^(ij|ji)$/.test(a[0] + b[0])) return 0; const e = errori(a, b), l = Math.min(a.length, b.length); if (/\d/.test(a + b)) return 0; return e === 1 && l >= 5 ? .88 : e === 2 && l >= 8 ? .78 : 0; };

/** 1 = è lei; sotto 0,6 non è lei. */
function confronta(q, v) {
  if (q.tutte === v.tutte) return 1.2;
  if (!q.forti.length || !v.forti.length) return 0;
  const usate = new Set(); let presi = 0, ultima = 0;
  for (const [i, x] of q.forti.entries()) {
    let m = 0, k = -1; v.forti.forEach((y, j) => { if (!usate.has(j)) { const s = simile(x, y); if (s > m) { m = s; k = j; } } });
    if (k >= 0) usate.add(k);
    presi += m; if (i === q.forti.length - 1) ultima = m;
  }
  const trovate = [...usate], cognome = usate.has(v.forti.length - 1);
  if (!trovate.length || (!cognome && !ultima)) return 0;
  /* «G. Verdi» trova «Giuseppe Verdi»; «Verdi» da solo anche, ma vale un po' meno */
  const mancano = v.forti.filter((y, j) => !usate.has(j) && !q.iniziali.includes(y[0])).length, inPiu = q.forti.length - trovate.length;
  const base = trovate.length === v.forti.length ? Math.max(presi / q.forti.length, .8 * presi / trovate.length) : presi / q.forti.length;
  return base * (cognome ? 1 : .8) - mancano * .07 - inPiu * .02 + (q.tipo && v.tipo && (q.tipo === v.tipo || q.tipo === "via" && v.tipo === "strada" || q.tipo === "strada" && v.tipo === "via") ? .05 : 0);
}

export function leggiIndirizzi(testo) {
  const comuni = new Map(), frazioni = []; let c = null;
  for (const r of testo.split("\n")) {
    if (r[0] === "#") { const [n, a, b, p] = r.slice(1).split("|"); c = { nome: n, chiave: pulita(n), centro: [Number(a), Number(b)], provincia: p, righe: [], vie: null }; comuni.set(c.chiave, c); }
    else if (r[0] === "@") { const [n, p] = r.slice(1).split("|"), [a, b] = p.split(",").map(n36); frazioni.push({ nome: n, chiave: pulita(n), comune: c, punto: [c.centro[0] + a, c.centro[1] + b] }); }
    else if (r) c.righe.push(r);
  }
  return { comuni, frazioni };
}

function vieDi(c) {
  c.vie ??= c.righe.map((r) => { const [nome, p, n] = r.split("|"); return { nome, p, n, peso: peso(pulita(nome).split(" ")) }; });
  if (!c.per) { c.per = new Map(); for (const v of c.vie) for (const x of v.peso.forti) { const l = c.per.get(x); if (l) l.push(v); else c.per.set(x, [v]); } }
  return c.vie;
}
const punti = (c, v) => { let [a, b] = c.centro; return v.p ? v.p.split(" ").map((x) => { const [i, j] = x.split(",").map(n36); return [(a += i), (b += j)]; }) : []; };
function civici(c, v) {
  let [a, b] = c.centro;
  return v.n ? v.n.split(" ").map((x) => { const [k, p] = x.split(":"), [i, j] = p.split(",").map(n36); return { n: parseInt(k, 10), l: k.replace(/^\d+/, ""), p: [(a += i), (b += j)] }; }) : [];
}

/* Le province delle nostre zone, col numero che usa l'ISTAT. */
const PROVINCE = { MI: "015", CO: "013", VA: "012", MB: "108", LO: "098", PV: "018", CR: "019", BG: "016", BS: "017", MN: "020", PC: "033", PR: "034", RE: "035", MO: "036", GE: "010", SP: "011", MS: "045", CE: "061", BN: "062", NA: "063", AV: "064", SA: "065" };
const PAESI = { pno: "piacentino", pse: "parmense" };
const paese = (t) => pulita(t).replace(/ (pr|pc|re|mi|na|pv|cr|lo|mb|bs|ce|sa|mn)$/, "").replace(/ p (no|se)\b/g, (_, x) => (x === "no" ? " piacentino" : " parmense")).replace(/ (pno|pse)\b/g, (_, x) => ` ${PAESI[x]}`).replace(/ s n$/, " sul naviglio").replace(/(^| )s (?=\w{3})/g, "$1san ").replace(/^borgotaro$/, "borgo val di taro");
const corte = new Set(["di", "d", "del", "della", "dell", "val", "sul", "in", "e", "a", "loc", "fraz", "localita", "frazione"]);

/** I paesi che possono essere quello scritto, col loro peso: il comune, una frazione, o un nome che ci somiglia. */
export function trovaComuni(ind, citta, provincia) {
  const k = paese(citta), P = PROVINCE[String(provincia ?? "").trim().toUpperCase()]; if (!k) return [];
  const mie = k.split(" ").filter((x) => !corte.has(x)), esce = [];
  const guarda = (x, frazione) => {
    let s = 0; const sue = x.chiave.split(" ").filter((y) => !corte.has(y));
    if (x.chiave === k) s = 3;
    else if (mie.length && mie.every((a, i) => sue[i] === a) || sue.length && sue.every((a, i) => mie[i] === a) && sue.join("").length > 4) s = 2.4 - Math.abs(sue.length - mie.length) * .2;
    else if (k.length > 5) { const e = errori(k, x.chiave); if (e <= 2) s = 2.2 - e * .3; }
    if (!s && x.chiave.length > 4 && ` ${k} `.includes(` ${x.chiave} `)) s = 1.4;
    if (!s) return;
    const c = frazione ? x.comune : x; if (frazione) s -= .3;
    if (P && c.provincia) s += c.provincia === P ? .5 : -.9;
    esce.push({ s, comune: c, punto: frazione ? x.punto : x.centro, frazione: frazione ? x.nome : null });
  };
  for (const x of ind.comuni.values()) guarda(x, false);
  for (const x of ind.frazioni) guarda(x, true);
  esce.sort((a, b) => b.s - a.s);
  const visti = new Set(); return esce.filter((x) => x.s > .9 && x.s > esce[0].s - 1.1 && !visti.has(x.comune) && visti.add(x.comune)).slice(0, 6);
}

const dritta = (a, b) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * .71);
/** Il punto di un indirizzo. `preciso`: civico, via, paese; null se il comune non è in questa zona. */
export function trovaIndirizzo(ind, { via, citta, provincia }) {
  const paesi = trovaComuni(ind, citta, provincia); if (!paesi.length) return null;
  const s = scomponi(via); let dove = paesi[0], m = null;
  for (const d of paesi) {
    /* «Via Gramsci Parma» a Parma: il nome della città non fa parte della via */
    const nomi = new Set(d.comune.chiave.split(" ")), senza = s.via.filter((x) => !nomi.has(x)), q = peso(s.via), q2 = senza.length < s.via.length && senza.some((x) => !TIPI.has(x) && !MUTE.has(x)) ? peso(senza) : null;
    const tutte = vieDi(d.comune), guarda = (vie) => {
      let bene = false;
      for (const v of vie) {
        const p = Math.max(confronta(q, v.peso), q2 ? confronta(q2, v.peso) - .05 : 0); if (p < .6) continue;
        if (p > .9) bene = true;
        const t = p + d.s * .5, n = v.n?.length ?? 0;
        if (!m || t > m.t + 1e-9 || Math.abs(t - m.t) < 1e-9 && n > (m.v.n?.length ?? 0)) { m = { t, v, p }; dove = d; }
      }
      return bene;
    };
    if (!guarda(new Set([...q.forti, ...(q2?.forti ?? [])].flatMap((x) => d.comune.per.get(x) ?? [])))) guarda(tutte);
  }
  const c = dove.comune;
  if (!m) {
    /* una località al posto della via: «Loc. Ghiara 3» */
    const testo = ` ${[...s.via, ...s.resto].join(" ")} `, f = ind.frazioni.filter((x) => x.comune === c && x.chiave.length > 3 && testo.includes(` ${x.chiave} `)).sort((a, b) => b.chiave.length - a.chiave.length)[0];
    return { punto: f?.punto ?? dove.punto, preciso: "paese", trovato: f ? `${f.nome}, ${c.nome}` : c.nome };
  }
  /* se la via solo ci somiglia, il numero giusto di quella via non è una certezza: va controllato */
  const cc = civici(c, m.v), nome = `${m.v.nome}`, sicuro = m.p >= .9 ? "civico" : "via";
  if (s.numero && cc.length) {
    const suoi = cc.filter((x) => x.n === s.numero), esatto = suoi.find((x) => x.l === s.lettera) ?? suoi[0];
    if (esatto) return { punto: esatto.p, preciso: sicuro, trovato: `${nome} ${s.numero}${s.lettera.toUpperCase()}, ${c.nome}` };
    const lato = cc.filter((x) => x.n % 2 === s.numero % 2).sort((a, b) => a.n - b.n), giu = lato.filter((x) => x.n < s.numero).pop(), su = lato.find((x) => x.n > s.numero);
    if (giu && su && su.n - giu.n <= 40 && dritta(giu.p, su.p) < 900) { const t = (s.numero - giu.n) / (su.n - giu.n); return { punto: [0, 1].map((i) => Math.round(giu.p[i] + t * (su.p[i] - giu.p[i]))), preciso: sicuro, trovato: `${nome} ${s.numero}${s.lettera.toUpperCase()}, ${c.nome}` }; }
    const vicino = cc.slice().sort((a, b) => Math.abs(a.n - s.numero) - Math.abs(b.n - s.numero))[0];
    return { punto: vicino.p, preciso: Math.abs(vicino.n - s.numero) <= 6 ? sicuro : "via", trovato: `${nome}, ${c.nome}` };
  }
  const p = punti(c, m.v).concat(cc.map((x) => x.p)); if (!p.length) return { punto: dove.punto, preciso: "paese", trovato: c.nome };
  const mezzo = [0, 1].map((i) => p.reduce((t, x) => t + x[i], 0) / p.length), centro = p.slice().sort((a, b) => dritta(a, mezzo) - dritta(b, mezzo))[0];
  return { punto: centro, preciso: "via", trovato: `${nome}, ${c.nome}` };
}
