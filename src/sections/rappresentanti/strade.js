/* La strada fra due clienti, calcolata qui: nessun indirizzo esce dal computer.
   I file di public/strade vengono da OpenStreetMap (li prepara team/strumenti/strade/costruisci.py).
   Niente React e niente rete: si prova da solo. Le coordinate sono in centomillesimi di grado. */

const RAD = Math.PI / 180, METRI = 1.11195;
export const E5 = 1e5;

/** Metri in linea d'aria. */
export const inLinea = (a, b) => Math.hypot((b[0] - a[0]) * METRI, (b[1] - a[1]) * METRI * Math.cos((a[0] / E5) * RAD));

function lettore(u8, da) {
  let i = da;
  const n = () => { let v = 0, s = 1, b; do { b = u8[i++]; v += (b & 127) * s; s *= 128; } while (b > 127); return v; };
  return { n, z: () => { const v = n(); return v % 2 ? -(v + 1) / 2 : v / 2; } };
}

const CELLA = 400;
export function leggiStrade(buffer) {
  const u8 = new Uint8Array(buffer), v = new DataView(buffer);
  if (String.fromCharCode(...u8.subarray(0, 4)) !== "STR1") throw new Error("mappa delle strade non leggibile");
  const n = v.getUint32(4, true), m = v.getUint32(8, true), { n: u, z } = lettore(u8, 12);
  const lat = new Int32Array(n), lon = new Int32Array(n);
  for (let i = 0, a = 0, b = 0; i < n; i++) { lat[i] = a += z(); lon[i] = b += z(); }
  const da = new Int32Array(m), al = new Int32Array(m), metri = new Int32Array(m), tempo = new Int32Array(m), solo = new Uint8Array(m), inizio = new Int32Array(m + 1);
  const pa = [], pb = [];
  for (let e = 0, i = 0; e < m; e++) {
    i += u(); da[e] = i; al[e] = i + z(); metri[e] = u(); tempo[e] = u();
    const k = u(); solo[e] = k % 2; inizio[e] = pa.length;
    for (let q = Math.floor(k / 2), a = lat[i], b = lon[i]; q > 0; q--) { pa.push((a += z())); pb.push((b += z())); }
  }
  inizio[m] = pa.length;
  const g = { n, m, lat, lon, da, al, metri, tempo, solo, inizio, pa: Int32Array.from(pa), pb: Int32Array.from(pb) };
  /* da ogni incrocio i tratti che partono: 2×tratto, +1 se preso al contrario */
  const quanti = new Int32Array(n + 1);
  for (let e = 0; e < m; e++) { quanti[da[e] + 1]++; if (!solo[e]) quanti[al[e] + 1]++; }
  for (let i = 0; i < n; i++) quanti[i + 1] += quanti[i];
  const esce = new Int32Array(quanti[n]), qui = quanti.slice();
  for (let e = 0; e < m; e++) { esce[qui[da[e]]++] = e * 2; if (!solo[e]) esce[qui[al[e]]++] = e * 2 + 1; }
  g.primo = quanti; g.esce = esce;
  /* una griglia per trovare subito la strada più vicina a un punto */
  const celle = new Map();
  for (let e = 0; e < m; e++) {
    const p = forma(g, e);
    for (let i = 1; i < p.length; i++) {
      for (let r = Math.floor(Math.min(p[i - 1][0], p[i][0]) / CELLA); r <= Math.floor(Math.max(p[i - 1][0], p[i][0]) / CELLA); r++)
        for (let c = Math.floor(Math.min(p[i - 1][1], p[i][1]) / CELLA); c <= Math.floor(Math.max(p[i - 1][1], p[i][1]) / CELLA); c++) {
          const k = r * 100000 + c, l = celle.get(k);
          if (!l) celle.set(k, [e]); else if (l[l.length - 1] !== e) l.push(e);
        }
    }
  }
  g.celle = celle;
  return g;
}

/** Il disegno di un tratto, dall'inizio alla fine. */
function forma(g, e) {
  const p = [[g.lat[g.da[e]], g.lon[g.da[e]]]];
  for (let i = g.inizio[e]; i < g.inizio[e + 1]; i++) p.push([g.pa[i], g.pb[i]]);
  p.push([g.lat[g.al[e]], g.lon[g.al[e]]]);
  return p;
}

/** Il punto della strada più vicino; null se è fuori dalla mappa (oltre due chilometri). */
export function aggancia(g, p) {
  const k = Math.cos((p[0] / E5) * RAD), R = Math.floor(p[0] / CELLA), C = Math.floor(p[1] / CELLA);
  let m = null;
  for (let giro = 0; giro <= 6; giro++) {
    /* le celle di questo giro sono lontane almeno così: se ho già di meglio, basta */
    if (m && m.lontano < (giro - 1) * CELLA * METRI * k) break;
    for (let r = R - giro; r <= R + giro; r++) for (let c = C - giro; c <= C + giro; c++) {
      if (Math.max(Math.abs(r - R), Math.abs(c - C)) !== giro) continue;
      for (const e of g.celle.get(r * 100000 + c) ?? []) {
        const f = forma(g, e); let prima = 0;
        for (let i = 1; i < f.length; i++) {
          const ax = (f[i - 1][1] - p[1]) * k, ay = f[i - 1][0] - p[0], dx = (f[i][1] - f[i - 1][1]) * k, dy = f[i][0] - f[i - 1][0], l = dx * dx + dy * dy;
          const t = l ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l)) : 0, d = Math.hypot(ax + t * dx, ay + t * dy) * METRI, lungo = Math.sqrt(l) * METRI;
          if (!m || d < m.lontano) m = { e, i, lontano: d, fatto: prima + t * lungo, punto: [Math.round(f[i - 1][0] + t * (f[i][0] - f[i - 1][0])), Math.round(f[i - 1][1] + t * (f[i][1] - f[i - 1][1]))] };
          prima += lungo;
        }
      }
    }
  }
  if (!m || m.lontano > 2000) return null;
  let tot = 0; const f = forma(g, m.e);
  for (let i = 1; i < f.length; i++) tot += inLinea(f[i - 1], f[i]);
  m.quota = tot ? Math.min(1, m.fatto / tot) : 0;
  return m;
}

/** Da un punto a tutti gli altri incroci, per la via più veloce. `mete`: quando le ha raggiunte tutte si ferma. */
export function daUno(g, s, mete = null) {
  const tempo = new Int32Array(g.n).fill(-1), arrivo = new Int32Array(g.n).fill(-1), stima = new Int32Array(g.n).fill(0x7fffffff);
  let hc = new Int32Array(4096), hn = new Int32Array(4096), q = 0;
  const metti = (n, c, da) => {
    if (c >= stima[n]) return;
    stima[n] = c; arrivo[n] = da;
    if (q === hc.length) { const a = new Int32Array(q * 2), b = new Int32Array(q * 2); a.set(hc); b.set(hn); hc = a; hn = b; }
    let i = q++;
    while (i > 0) { const p = (i - 1) >> 1; if (hc[p] <= c) break; hc[i] = hc[p]; hn[i] = hn[p]; i = p; }
    hc[i] = c; hn[i] = n;
  };
  metti(g.al[s.e], Math.round(g.tempo[s.e] * (1 - s.quota)), s.e * 2);
  if (!g.solo[s.e]) metti(g.da[s.e], Math.round(g.tempo[s.e] * s.quota), s.e * 2 + 1);
  const restano = mete ? new Set(mete.flatMap((t) => (g.solo[t.e] ? [g.da[t.e]] : [g.da[t.e], g.al[t.e]]))) : null;
  while (q > 0) {
    const c = hc[0], n = hn[0], lc = hc[--q], ln = hn[q];
    let i = 0;
    for (;;) { let f = 2 * i + 1; if (f >= q) break; if (f + 1 < q && hc[f + 1] < hc[f]) f++; if (hc[f] >= lc) break; hc[i] = hc[f]; hn[i] = hn[f]; i = f; }
    hc[i] = lc; hn[i] = ln;
    if (tempo[n] >= 0) continue;
    tempo[n] = c;
    if (restano?.delete(n) && !restano.size) break;
    for (let k = g.primo[n]; k < g.primo[n + 1]; k++) { const x = g.esce[k], e = x >> 1, a = x & 1 ? g.da[e] : g.al[e]; if (tempo[a] < 0) metti(a, c + g.tempo[e], x); }
  }
  return { s, tempo, arrivo };
}

/** Secondi, metri e (se serve) la linea da disegnare, dal punto di `d` a `t`. */
export function finoA(g, d, t, conLinea = false) {
  const { s, tempo, arrivo } = d, stesso = s.e === t.e && (t.quota >= s.quota || !g.solo[s.e]);
  const T = g.tempo[t.e], M = g.metri[t.e];
  let m = null;
  if (stesso) m = { c: Math.abs(t.quota - s.quota) * T, via: -1 };
  if (tempo[g.da[t.e]] >= 0) { const c = tempo[g.da[t.e]] + t.quota * T; if (!m || c < m.c) m = { c, via: 0 }; }
  if (!g.solo[t.e] && tempo[g.al[t.e]] >= 0) { const c = tempo[g.al[t.e]] + (1 - t.quota) * T; if (!m || c < m.c) m = { c, via: 1 }; }
  if (!m) return null;
  if (m.via < 0) { const metri = Math.abs(t.quota - s.quota) * M, l = conLinea ? taglia(g, s.e, s.quota, t.quota) : null; return { secondi: m.c / 10, metri, linea: l }; }
  let metri = (m.via ? 1 - t.quota : t.quota) * M, n = m.via ? g.al[t.e] : g.da[t.e];
  const tratti = [];
  for (;;) {
    const x = arrivo[n], e = x >> 1, primo = e === s.e && n === (x & 1 ? g.da[e] : g.al[e]) && tempo[n] === Math.round(g.tempo[e] * (x & 1 ? s.quota : 1 - s.quota));
    if (primo) { metri += (x & 1 ? s.quota : 1 - s.quota) * g.metri[e]; tratti.push(conLinea && taglia(g, e, s.quota, x & 1 ? 0 : 1)); break; }
    metri += g.metri[e]; tratti.push(conLinea && (x & 1 ? forma(g, e).reverse() : forma(g, e))); n = x & 1 ? g.al[e] : g.da[e];
  }
  if (!conLinea) return { secondi: m.c / 10, metri, linea: null };
  const linea = [];
  for (const p of [...tratti.reverse(), taglia(g, t.e, m.via ? 1 : 0, t.quota)]) for (const x of p) { const u = linea[linea.length - 1]; if (!u || u[0] !== x[0] || u[1] !== x[1]) linea.push(x); }
  return { secondi: m.c / 10, metri, linea };
}

/** Un pezzo di tratto, da una quota all'altra (0 = inizio, 1 = fine). */
function taglia(g, e, da, a) {
  const f = forma(g, e), lungo = [0];
  for (let i = 1; i < f.length; i++) lungo.push(lungo[i - 1] + inLinea(f[i - 1], f[i]));
  const tot = lungo[lungo.length - 1] || 1, [x, y] = da <= a ? [da * tot, a * tot] : [a * tot, da * tot];
  const punto = (d) => { let i = 1; while (i < f.length - 1 && lungo[i] < d) i++; const t = Math.max(0, Math.min(1, (d - lungo[i - 1]) / (lungo[i] - lungo[i - 1] || 1))); return [Math.round(f[i - 1][0] + t * (f[i][0] - f[i - 1][0])), Math.round(f[i - 1][1] + t * (f[i][1] - f[i - 1][1]))]; };
  const p = [punto(x), ...f.filter((_, i) => lungo[i] > x && lungo[i] < y), punto(y)];
  return da <= a ? p : p.reverse();
}

/** Toglie i punti che non cambiano il disegno (in metri). */
export function snellisci(p, tolleranza = 12) {
  if (p.length < 3) return p;
  const k = Math.cos((p[0][0] / E5) * RAD), tieni = new Uint8Array(p.length), pila = [[0, p.length - 1]]; tieni[0] = tieni[p.length - 1] = 1;
  while (pila.length) {
    const [a, b] = pila.pop(), dx = (p[b][1] - p[a][1]) * k, dy = p[b][0] - p[a][0], l = Math.hypot(dx, dy); let m = 0, q = 0;
    for (let i = a + 1; i < b; i++) { const x = (p[i][1] - p[a][1]) * k, y = p[i][0] - p[a][0], d = (l > .5 ? Math.abs(x * dy - y * dx) / l : Math.hypot(x, y)) * METRI; if (d > m) { m = d; q = i; } }
    if (m > tolleranza) { tieni[q] = 1; pila.push([a, q], [q, b]); }
  }
  return p.filter((_, i) => tieni[i]);
}

/** La linea in poche lettere, per salvarla col giro (il formato «polyline» che usano tutti). */
export function scriviLinea(p) {
  let s = "", a = 0, b = 0;
  const uno = (d) => { let v = d < 0 ? ~(d << 1) : d << 1; while (v >= 32) { s += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } s += String.fromCharCode(v + 63); };
  for (const x of p) { uno(x[0] - a); uno(x[1] - b); [a, b] = x; }
  return s;
}
export function leggiLinea(s) {
  const p = []; let i = 0, a = 0, b = 0;
  const uno = () => { let v = 0, k = 0, c; do { c = s.charCodeAt(i++) - 63; v |= (c & 31) << k; k += 5; } while (c >= 32); return v & 1 ? ~(v >> 1) : v >> 1; };
  while (i < s.length) p.push([(a += uno()), (b += uno())]);
  return p;
}
