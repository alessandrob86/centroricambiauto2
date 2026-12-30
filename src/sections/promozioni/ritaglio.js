/* Via lo sfondo da una foto, qui sul computer e gratis, quando è bianco o quasi:
   è il caso delle foto dei fornitori. Il prodotto resta identico, puntino per
   puntino. Se lo sfondo è un'altra cosa (un banco, un pavimento) torna «serve»:
   allora nella bozza resta com'è, e lo toglie ChatGPT nel disegno. */
const LATO = 1200, VICINO = 20, LONTANO = 64;

/** Il fondo è già trasparente? Si guardano gli angoli. */
function giaPulita(px, w, h) {
  return [0, w - 1, (h - 1) * w, h * w - 1].filter((i) => px[i * 4 + 3] < 40).length >= 2;
}

/** → { esito: "gia" | "fatto" | "serve", img } */
export function scontorna(img) {
  const k = Math.min(1, LATO / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
  const foto = g.getImageData(0, 0, w, h), p = foto.data;
  if (giaPulita(p, w, h)) return { esito: "gia", img };

  /* il bordo dev'essere quasi tutto chiaro e senza colore */
  const bordo = []; for (let x = 0; x < w; x += 1) bordo.push(x, (h - 1) * w + x); for (let y = 1; y < h - 1; y += 1) bordo.push(y * w, y * w + w - 1);
  let r = 0, v = 0, b = 0, n = 0;
  for (const i of bordo) { const a = p[i * 4], d = p[i * 4 + 1], e = p[i * 4 + 2]; if (Math.min(a, d, e) >= 224 && Math.max(a, d, e) - Math.min(a, d, e) <= 14) { r += a; v += d; b += e; n += 1; } }
  if (n < bordo.length * 0.86) return { esito: "serve", img };
  r /= n; v /= n; b /= n;
  const lontano = (i) => Math.max(Math.abs(p[i * 4] - r), Math.abs(p[i * 4 + 1] - v), Math.abs(p[i * 4 + 2] - b));

  /* si parte dal bordo e si mangia il bianco che ci è attaccato: quello dentro il prodotto resta */
  const via = new Uint8Array(w * h), coda = new Int32Array(w * h); let testa = 0, fine = 0;
  const prendi = (i) => { if (!via[i] && lontano(i) <= VICINO) { via[i] = 1; coda[fine] = i; fine += 1; } };
  bordo.forEach(prendi);
  while (testa < fine) { const i = coda[testa]; testa += 1; const x = i % w; if (x) prendi(i - 1); if (x < w - 1) prendi(i + 1); if (i >= w) prendi(i - w); if (i < w * (h - 1)) prendi(i + w); }
  const quota = fine / (w * h); if (quota < 0.06 || quota > 0.96) return { esito: "serve", img };

  /* il margine sfuma, e gli si toglie il bianco che ci era rimasto mescolato */
  for (let i = 0; i < w * h; i += 1) {
    if (via[i]) { p[i * 4 + 3] = 0; continue; }
    const x = i % w; let vicino = false;
    for (let dy = -2; dy <= 2 && !vicino; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const X = x + dx, j = i + dy * w + dx; if (X >= 0 && X < w && j >= 0 && j < w * h && via[j]) { vicino = true; break; } }
    if (!vicino) continue;
    const a = Math.min(1, Math.max(0.08, (lontano(i) - 6) / (LONTANO - 6))); if (a >= 1) continue;
    p[i * 4] = Math.max(0, Math.min(255, (p[i * 4] - r * (1 - a)) / a)); p[i * 4 + 1] = Math.max(0, Math.min(255, (p[i * 4 + 1] - v * (1 - a)) / a)); p[i * 4 + 2] = Math.max(0, Math.min(255, (p[i * 4 + 2] - b * (1 - a)) / a)); p[i * 4 + 3] = Math.round(a * 255);
  }
  g.putImageData(foto, 0, 0);
  return { esito: "fatto", img: c };
}

/** Il riquadro che contiene davvero qualcosa: { x, y, w, h } in puntini dell'immagine. */
const riquadri = new WeakMap();
export function pieno(img) {
  if (riquadri.has(img)) return riquadri.get(img);
  const k = Math.min(1, 400 / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k)), c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
  const p = g.getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (p[(y * w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const q = x1 < 0 ? { x: 0, y: 0, w: img.width, h: img.height, bucata: false } : { x: x0 / k, y: y0 / k, w: Math.min(img.width - x0 / k, (x1 - x0 + 1) / k), h: Math.min(img.height - y0 / k, (y1 - y0 + 1) / k) };
  q.bucata = giaPulita(p, w, h); riquadri.set(img, q); return q;
}
