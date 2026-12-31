/* Due disegni, fatti qui sul computer di chi crea:
   - l'immagine standard, che cambia mentre si scrive e non costa niente;
   - l'immagine di ChatGPT, con sopra i loghi veri di CRA e dei marchi. */
import logoChiaro from "../../assets/logos/cra35-testata-chiaro.svg";
import logoScuro from "../../assets/logos/cra35-testata-scuro.svg";
import logoOro from "../../assets/logos/cra35-testata-oro.svg";
import { MARCHI, LOGHI } from "../../lib/marchi.js";
import { luminanza } from "../../lib/contrasto.js";
import grandeChiaro from "../../assets/logos/cra35-orizzontale-chiaro.svg";
import grandeScuro from "../../assets/logos/cra35-orizzontale-scuro.svg";
import { campagnaDi } from "./campagne.js";
import { FORMATI } from "./formati.js";
import { pieno, scontorna } from "./ritaglio.js";
import { etichettaDi, giornoScritto, pezziPrezzo, prezzoScritto, testiDi } from "./conti.js";

const FAM = '"Spartan MB", Arial, sans-serif';
export const PESI = [600, 700, 800, 900];

/* ── le figure: si caricano una volta e restano ── */
const pronte = new Map();
function figura(url) {
  if (!url) return Promise.resolve(null);
  if (!pronte.has(url)) pronte.set(url, (async () => {
    let da = url;
    /* Firefox non disegna un SVG che non dice quanto è grande: glielo si scrive. */
    if (/\.svg($|\?)|^data:image\/svg/i.test(url)) {
      const testo = await (await fetch(url)).text(), doc = new DOMParser().parseFromString(testo, "image/svg+xml"), svg = doc.documentElement;
      const vb = (svg.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
      if (vb.length === 4 && vb.every(Number.isFinite)) { svg.setAttribute("width", vb[2]); svg.setAttribute("height", vb[3]); }
      da = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
    }
    const i = new Image(); if (!da.startsWith("blob:")) i.crossOrigin = "anonymous";
    await new Promise((ok, no) => { i.onload = ok; i.onerror = () => no(new Error("figura non caricata")); i.src = da; });
    return i;
  })().catch((e) => { pronte.delete(url); throw e; }));
  return pronte.get(url);
}
export const marchioDi = (slug) => MARCHI.find((m) => m.slug === slug);

/* togliere lo sfondo costa qualche decimo di secondo: si fa una volta per foto */
const scontornate = new WeakMap();
const senzaSfondo = (img) => { if (!scontornate.has(img)) { let x; try { x = scontorna(img); } catch { x = { esito: "serve", img }; } scontornate.set(img, x); } return scontornate.get(img); };

/** Tutto quello che serve al disegno. Una figura che non arriva non ferma il resto. */
export async function raccogli(d, { foto, intera }) {
  const c = campagnaDi(d.campagna), scuro = luminanza(c.fondo) < 0.4, manca = [];
  const prova = (nome, url) => figura(url).catch(() => { manca.push(nome); return null; });
  const [logo, f, i, grande, ...m] = await Promise.all([
    prova("il logo CRA", scuro ? logoChiaro : c.fondo === "#fdc543" ? logoOro : logoScuro), prova("la foto del prodotto", foto), prova("il disegno di ChatGPT", intera),
    !foto && !intera ? prova("il logo CRA", luminanza(c.scena ?? c.fondo) < 0.4 ? grandeChiaro : grandeScuro) : null,
    ...d.marchi.map((x) => prova(marchioDi(x)?.name ?? x, LOGHI[x])),
    ...PESI.map((p) => document.fonts.load(`${p} 40px "Spartan MB"`, "Prova €").catch(() => null)),
  ]);
  return { logo, intera: i, foto: f ? senzaSfondo(f).img : null, grande, marchi: d.marchi.map((x, k) => ({ slug: x, img: m[k] })).filter((x) => x.img), manca };
}

/* ── pezzi ── */
const poligono = (g, p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
const tondo = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const carattere = (g, peso, px) => { g.font = `${peso} ${px}px ${FAM}`; };

function aCapo(g, testo, w) {
  const righe = []; let riga = "";
  for (const p of testo.split(/[ \n\t\r]+/).filter(Boolean)) {
    const prova = riga ? `${riga} ${p}` : p;
    if (g.measureText(prova).width <= w || !riga) riga = prova; else { righe.push(riga); riga = p; }
  }
  return riga ? [...righe, riga] : righe;
}
/** «120 Ah» non si spezza a fine riga. */
const legami = (t) => t.replace(/(\d)\s+(?=(?:ah|a|v|w|k|l|lt|litri|litro|kg|g|ml|mm|cm|m|pz|pezzi|anni|€|%)(?![a-zà-ù]))/gi, "$1\u00a0");
/** Righe pari: niente parola sola sull'ultima. */
function pareggia(g, testo, w, quante) {
  let migliori = aCapo(g, testo, w);
  for (let x = w - 12; x > w * 0.45; x -= 12) { const r = aCapo(g, testo, x); if (r.length > quante || r.some((y) => g.measureText(y).width > x)) break; migliori = r; }
  return migliori;
}
/** Il corpo più grande con cui il testo entra; se proprio non entra, lo taglia e lo dice. */
function adatta(g, scritto, { w, h, max, min, peso, passo, righe = 9, pari = false }) {
  const testo = legami(scritto); if (!testo) return { px: 0, righe: [], alto: 0, tagliato: false };
  for (let px = max; px >= min; px -= 2) {
    carattere(g, peso, px); const r = aCapo(g, testo, w);
    if (r.length <= righe && r.length * px * passo <= h && r.every((x) => g.measureText(x).width <= w)) return { px, righe: pari && r.length > 1 ? pareggia(g, testo, w, r.length) : r, alto: r.length * px * passo, tagliato: false };
  }
  carattere(g, peso, min); const quante = Math.max(0, Math.min(righe, Math.floor(h / (min * passo)))); let r = aCapo(g, testo, w);
  if (r.length <= quante && r.every((x) => g.measureText(x).width <= w)) return { px: min, righe: r, alto: r.length * min * passo, tagliato: false };
  r = r.slice(0, quante);
  if (r.length) { let u = r.at(-1); while (u && g.measureText(u + "…").width > w) u = u.slice(0, -1); r = [...r.slice(0, -1), u.trim() + "…"]; }
  return { px: min, righe: r, alto: r.length * min * passo, tagliato: true };
}
function scrivi(g, t, x, y, passo) { t.righe.forEach((r, i) => g.fillText(r, x, y + t.px * (0.78 + i * passo))); }

function copri(g, img, [x, y, w, h]) {
  const k = Math.max(w / img.width, h / img.height), lw = img.width * k, lh = img.height * k;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.drawImage(img, x + (w - lw) / 2, y + (h - lh) / 2, lw, lh); g.restore();
}
/** La foto vera sopra lo sfondo: scontornata appoggia per terra, se no sta su un cartoncino. */
function mettiFoto(g, img, [x, y, w, h], alto) {
  const q = pieno(img), spazio = h - alto, k = Math.min((w * 0.7) / q.w, (spazio * 0.74) / q.h), lw = q.w * k, lh = q.h * k, cx = x + w / 2, px = cx - lw / 2, py = y + alto + (spazio - lh) / 2;
  if (q.bucata) {
    g.save(); g.translate(cx, py + lh - 4); g.scale(1, 0.13); const o = g.createRadialGradient(0, 0, 0, 0, 0, lw * 0.62); o.addColorStop(0, "rgba(0,0,0,.62)"); o.addColorStop(0.55, "rgba(0,0,0,.28)"); o.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = o; g.beginPath(); g.arc(0, 0, lw * 0.62, 0, 7); g.fill(); g.restore();
  } else {
    const b = 24; g.save(); g.shadowColor = "rgba(0,0,0,.35)"; g.shadowBlur = 40; g.shadowOffsetY = 14; g.fillStyle = "#fff"; tondo(g, px - b, py - b, lw + b * 2, lh + b * 2, 10); g.fill(); g.restore();
  }
  g.drawImage(img, q.x, q.y, q.w, q.h, px, py, lw, lh);
}
/** Una figura senza i suoi margini vuoti, dentro un riquadro. */
function incornicia(g, img, { x, y, w, h }) {
  const q = pieno(img), k = Math.min(w / q.w, h / q.h), lw = q.w * k, lh = q.h * k;
  g.save(); g.shadowColor = "rgba(0,0,0,.35)"; g.shadowBlur = 22; g.shadowOffsetY = 8; g.drawImage(img, q.x, q.y, q.w, q.h, x + (w - lw) / 2, y + (h - lh) / 2, lw, lh); g.restore();
}

const mescola = (hex, con, quanto) => { const n = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), a = n(hex), b = n(con); return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * quanto)).join(",")})`; };
/** Lo sfondo semplice: uno studio nel colore della promozione, con la luce al centro. */
function studio(g, [x, y, w, h], c) {
  const colore = c.scena ?? c.fondo, chiaro = luminanza(colore) > 0.4, cx = x + w / 2, terra = y + h * 0.7;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  const muro = g.createRadialGradient(cx, y + h * 0.44, 20, cx, y + h * 0.44, Math.max(w, h) * 0.78);
  muro.addColorStop(0, mescola(colore, "#ffffff", chiaro ? 0.9 : 0.4)); muro.addColorStop(0.5, mescola(colore, "#ffffff", chiaro ? 0.4 : 0.12)); muro.addColorStop(1, mescola(colore, "#000000", chiaro ? 0.12 : 0.45)); g.fillStyle = muro; g.fillRect(x, y, w, h);
  /* tre lame di luce, inclinate come il segno CRA */
  g.fillStyle = `rgba(255,255,255,${chiaro ? 0.3 : 0.05})`;
  for (const [a, l] of [[0.08, 0.1], [0.24, 0.045], [0.74, 0.15]]) poligono(g, [[x + w * a + h * 0.16, y], [x + w * (a + l) + h * 0.16, y], [x + w * (a + l) - h * 0.02, y + h], [x + w * a - h * 0.02, y + h]]), g.fill();
  const suolo = g.createLinearGradient(0, terra, 0, y + h); suolo.addColorStop(0, `rgba(0,0,0,${chiaro ? 0.02 : 0.05})`); suolo.addColorStop(1, `rgba(0,0,0,${chiaro ? 0.16 : 0.42})`); g.fillStyle = suolo; g.fillRect(x, terra, w, y + h - terra);
  g.restore();
}

/* Il cartellino: numero grande, centesimi in alto, «€» sotto i centesimi. Prima
   si misura (i testi devono fermarsi dove comincia), poi si disegna. Cresce
   verso l'alto: sotto c'è la scadenza. */
function misuraCartellino(g, d, z, u) {
  const p = pezziPrezzo(d.prezzo), frase = (d.richiamo ?? "").trim().toUpperCase(); if (!p && !frase) return null;
  const prima = p && pezziPrezzo(d.prima) ? prezzoScritto(d.prima) : "", sotto = [p ? (d.unita ?? "").trim() : "", p && d.iva ? "+ IVA" : ""].filter(Boolean).join("  "), dentro = (z.sciolto ? 58 : 72) * u, coda = 44 * u;
  const largo = (px) => {
    carattere(g, 900, px); const a = g.measureText(p ? p.intero : frase).width; if (!p) return { numero: a, tutto: a };
    carattere(g, 800, px * 0.46); const c = p.decimali ? g.measureText("," + p.decimali).width : 0; carattere(g, 800, px * (p.decimali ? 0.36 : 0.46));
    return { numero: a, tutto: a + 12 + Math.max(c, g.measureText("€").width) };
  };
  let px = 188 * u; while (px > 60 * u && largo(px).tutto > z.max - dentro * 2) px -= 4;
  carattere(g, 900, px); const su = g.measureText(p ? p.intero : frase).actualBoundingBoxAscent;
  carattere(g, 700, 32 * u); const piccola = Math.max(sotto ? g.measureText(sotto).width : 0, prima ? g.measureText(`invece di ${prima}`).width : 0);
  const { numero, tutto } = largo(px), dentroAlto = (prima ? 50 * u : 0) + su + (sotto ? 50 * u : 0), alto = Math.max(z.h, dentroAlto + 60 * u), W = Math.max(tutto, piccola) + dentro * 2;
  return { p, frase, prima, sotto, px, su, numero, dentroAlto, alto, W, y: z.base - alto, x0: z.destra ? z.x - W : z.x, dentro, coda };
}
function cartellino(g, m, c, z, u) {
  const { p, frase, prima, sotto, px, su, numero, dentroAlto, alto, W, y, x0, coda } = m, [fondo, testo] = c.prezzo, x = x0 + m.dentro;
  g.save(); g.shadowColor = "rgba(0,0,0,.28)"; g.shadowBlur = 26; g.shadowOffsetY = 8; g.fillStyle = fondo;
  poligono(g, z.sciolto ? [[x0 + coda, y], [x0 + W, y], [x0 + W - coda, y + alto], [x0, y + alto]] : z.destra ? [[x0 - coda + 14, y + alto], [x0 + 14, y], [z.x, y], [z.x, y + alto]] : [[z.x, y], [x0 + W, y], [x0 + W - coda, y + alto], [z.x, y + alto]]); g.fill(); g.restore();
  g.fillStyle = testo; let t = y + (alto - dentroAlto) / 2;
  if (prima) {
    carattere(g, 700, 32 * u); g.fillText("invece di ", x, t + 25 * u); const a = g.measureText("invece di ").width, b = g.measureText(prima).width; g.fillText(prima, x + a, t + 25 * u);
    g.fillRect(x + a - 3, t + 12 * u, b + 6, 4 * u); t += 50 * u;
  }
  const base = t + su; carattere(g, 900, px); g.fillText(p ? p.intero : frase, x, base);
  if (p) {
    const dopo = x + numero + 12; carattere(g, 800, px * 0.46);
    if (!p.decimali) g.fillText("€", dopo, base - su + g.measureText("€").actualBoundingBoxAscent);
    else { g.fillText("," + p.decimali, dopo, base - su + g.measureText(p.decimali).actualBoundingBoxAscent); carattere(g, 800, px * 0.36); g.fillText("€", dopo + px * 0.1, base); }
  }
  if (sotto) { carattere(g, 700, 32 * u); g.fillText(sotto, x, base + 44 * u); }
}

/* i marchi, ognuno sul suo cartoncino: i loghi solo bianchi vogliono il fondo scuro */
function mettiMarchi(g, F, r) {
  const M = F.marchi; let mx = M.x;
  for (const l of r.marchi.slice(0, 3)) {
    mx -= M.w; g.save(); g.shadowColor = "rgba(0,0,0,.25)"; g.shadowBlur = 18; g.shadowOffsetY = 5; g.fillStyle = marchioDi(l.slug)?.dark ? "#272d2b" : "#ffffff"; tondo(g, mx, M.y, M.w, M.h, 8); g.fill(); g.restore();
    const k = Math.min((M.w * 0.8) / l.img.width, (M.h * 0.66) / l.img.height); g.drawImage(l.img, mx + (M.w - l.img.width * k) / 2, M.y + (M.h - l.img.height * k) / 2, l.img.width * k, l.img.height * k); mx -= M.w * 0.07;
  }
}
/* il disegno di ChatGPT a tutta pagina, e sopra, nella striscia lasciata libera, i loghi veri */
function finita(g, F, c, r) {
  copri(g, r.intera, [0, 0, F.w, F.h]);
  /* chi nasce dalla standard ha ancora la sua fascia: il logo ci sta sopra come prima, senza linguetta */
  if (r.logo && !F.logo.linguetta && ["abbellita", "sfondo"].includes(r.modo)) g.drawImage(r.logo, F.logo.x, F.logo.y, (r.logo.width / r.logo.height) * F.logo.h, F.logo.h);
  else if (r.logo) {
    const alto = F.h * (F.testa - 0.01), L = F.logo, h = L.linguetta ? L.h : alto * 0.56, x = L.linguetta ? L.x : L.x * 0.7, w = (r.logo.width / r.logo.height) * h;
    g.save(); g.shadowColor = "rgba(0,0,0,.25)"; g.shadowBlur = 24; g.shadowOffsetY = 6; g.fillStyle = c.fondo; poligono(g, L.linguetta ?? [[0, 0], [w + x * 2 + alto * 0.24, 0], [w + x * 2, alto], [0, alto]]); g.fill(); g.restore();
    g.drawImage(r.logo, x, L.linguetta ? L.y : (alto - h) / 2, w, h);
  }
  mettiMarchi(g, F, r);
}

/** Disegna l'immagine nel canvas, a misura piena. Torna quello che non è entrato. */
export function disegna(canvas, d, r) {
  const F = FORMATI[d.formato] ?? FORMATI.sito, c = campagnaDi(d.campagna), u = F.u, troppo = [];
  if (canvas.width !== F.w || canvas.height !== F.h) { canvas.width = F.w; canvas.height = F.h; }
  const g = canvas.getContext("2d"); g.textBaseline = "alphabetic"; g.textAlign = "left"; g.imageSmoothingQuality = "high"; g.clearRect(0, 0, F.w, F.h);

  if (r.intera) { finita(g, F, c, r); return troppo; }

  const [sx, sy, sw, sh] = F.scena, cima = F.logo.linguetta ? F.logo.linguetta[2][1] * 0.7 : d.marchi.length ? (F.marchi.y + F.marchi.h) * 0.6 : 0, vuota = !r.foto;
  studio(g, F.scena, c);
  if (r.foto) mettiFoto(g, r.foto, F.scena, cima);
  /* senza foto il posto d'onore va al nostro logo */
  if (vuota && (r.grande ?? r.logo)) incornicia(g, r.grande ?? r.logo, { x: sx + sw * (F.lato ? 0.2 : 0.17), y: sy + cima + (sh - cima) * 0.2, w: sw * (F.lato ? 0.68 : 0.66), h: (sh - cima) * 0.56 });

  /* la fascia, con un filo del colore del nastro lungo il taglio */
  g.fillStyle = c.nastro[0]; poligono(g, F.fascia.map(([x, y]) => (F.lato ? [x ? x + 14 * u : 0, y] : [x, y < F.h ? y - 12 * u : y]))); g.fill();
  g.fillStyle = c.fondo; poligono(g, F.fascia); g.fill();
  if (r.logo && F.logo.linguetta) { poligono(g, F.logo.linguetta); g.fill(); }
  if (r.logo) g.drawImage(r.logo, F.logo.x, F.logo.y, (r.logo.width / r.logo.height) * F.logo.h, F.logo.h);

  /* il nastro con il nome della promozione */
  const T = F.testo, inizio = T.y, nome = etichettaDi(d).toUpperCase();
  if (nome) {
    const n = adatta(g, nome, { w: T.w + 40, h: 80 * u, max: 46 * u, min: 24 * u, peso: 800, passo: 1, righe: 1 }); if (n.tagliato) troppo.push("il nome della promozione");
    carattere(g, 800, n.px); const w = g.measureText(n.righe[0] ?? "").width + T.x + 64 * u;
    g.fillStyle = c.nastro[0]; poligono(g, [[0, F.nastro.y], [w, F.nastro.y], [w - 28 * u, F.nastro.y + F.nastro.h], [0, F.nastro.y + F.nastro.h]]); g.fill();
    g.fillStyle = c.nastro[1]; g.fillText(n.righe[0] ?? "", T.x, F.nastro.y + F.nastro.h / 2 + n.px * 0.36);
  }

  /* titolo e descrizione si dividono lo spazio: il titolo più grande che ci sta */
  g.fillStyle = c.testo; const P = F.prezzo, m = misuraCartellino(g, d, P, u), sotto = m && !P.destra && !P.sciolto, fino = sotto ? Math.min(T.fino, m.y - 34 * u) : T.fino, spazio = fino - inizio, descr = (d.descrizione ?? "").trim();
  const tw = P.destra ? (m ? Math.min(T.w, m.x0 - T.x - 60 * u) : F.w - T.x * 2) : P.sciolto && !m ? T.w * 1.6 : T.w;
  const t = adatta(g, (d.titolo ?? "").trim().toUpperCase(), { w: tw, h: spazio * (descr ? 0.62 : 1), max: 104 * u, min: 40 * u, peso: 900, passo: 1.02, righe: 5, pari: true }); if (t.tagliato) troppo.push("il titolo");
  carattere(g, 900, t.px); scrivi(g, t, T.x, inizio, 1.02);
  if (descr) {
    const y = inizio + t.alto + (t.alto ? 22 * u : 0), s = adatta(g, descr, { w: tw, h: fino - y, max: 38 * u, min: 26 * u, peso: 600, passo: 1.3, righe: 8 }); if (s.tagliato) troppo.push("la descrizione");
    carattere(g, 600, s.px); scrivi(g, s, T.x, y, 1.3);
  }

  if (m) cartellino(g, m, c, P, u);
  if (d.scade) {
    g.fillStyle = c.testo; const s = adatta(g, `Valida fino al ${giornoScritto(d.scade)}`, { w: F.fine.w, h: 60 * u, max: 32 * u, min: 22 * u, peso: 700, passo: 1, righe: 1 });
    carattere(g, 700, s.px); g.fillText(s.righe[0] ?? "", F.fine.x, F.fine.y);
  }

  mettiMarchi(g, F, r);
  return troppo;
}

/** L'immagine standard come la riceve ChatGPT: senza loghi. Li ridisegnerebbe male,
 *  e quelli veri ce li rimette il sito sopra il disegno finito. */
export async function perChatGPT(d, foto) {
  const r = await raccogli({ ...d, marchi: [] }, { foto }), c = document.createElement("canvas");
  disegna(c, { ...d, ...testiDi(d) }, { ...r, logo: null, grande: null });
  return c.toDataURL("image/jpeg", 0.9);
}
/** Una copia piccola, per la fila delle proposte. */
export function piccola(canvas, alta = 184) {
  const c = document.createElement("canvas"); c.height = alta; c.width = Math.round((alta * canvas.width) / canvas.height);
  const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(canvas, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", 0.85);
}

/** Il file da salvare: JPEG, che la posta e WhatsApp digeriscono senza storie. */
export const file = (canvas) => new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("immagine non creata"))), "image/jpeg", 0.9));
