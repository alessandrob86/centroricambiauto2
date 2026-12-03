/** Prezzo scritto all'italiana → numero. "1.234,50" → 1234.5, "" → null.
 *  Se c'è una virgola, i punti sono separatori di migliaia: la conversione
 *  ingenua faceva diventare NaN "1.234,50", che veniva poi scartato in
 *  silenzio dal salvataggio. Stessa logica della Edge Function. */
export function parsePrezzo(v) {
  let s = String(v ?? "").replace(/[€\s]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : NaN;   // NaN = testo non valido
}
