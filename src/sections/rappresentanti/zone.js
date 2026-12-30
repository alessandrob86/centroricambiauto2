/* Da dove si parte (le filiali, come nella pagina dei contatti) e quale mappa delle strade serve. */
export const FILIALI = {
  Collecchio: { lat: 44.7486985, lon: 10.2086375, zona: "emilia" },
  Fiorenzuola: { lat: 44.918044, lon: 9.9160475, zona: "emilia" },
  Milano: { lat: 45.43418, lon: 9.18263, zona: "milano" },
  Rozzano: { lat: 45.3856362, lon: 9.1466778, zona: "milano" },
  Poggioreale: { lat: 40.8637852, lon: 14.2832043, zona: "napoli" },
  Vomero: { lat: 40.845652, lon: 14.220629, zona: "napoli" },
};
export const partenze = () => Object.entries(FILIALI).map(([nome, f]) => ({ nome, lat: f.lat, lon: f.lon }));

const DI = { emilia: ["PR", "PC", "RE", "CR", "MO", "MN", "PV", "SP", "GE"], milano: ["MI", "MB", "LO", "CO", "VA", "BG", "LC"], napoli: ["NA", "CE", "SA", "AV", "BN"] };
/* I riquadri dei file di public/strade: [sud, ovest, nord, est]. */
export const RIQUADRI = { emilia: [44.35, 9.05, 45.22, 10.8], milano: [45.25, 8.8, 45.66, 9.55], napoli: [40.53, 13.84, 41.05, 14.75] };
const zonaDi = (provincia) => Object.keys(DI).find((z) => DI[z].includes(String(provincia ?? "").trim().toUpperCase())) ?? null;
/** La zona dove sta la maggior parte dei clienti; se non si capisce, quella della filiale. */
export function qualeZona(clienti, filiale) {
  const k = {}; for (const c of clienti) { const z = zonaDi(c.provincia); if (z) k[z] = (k[z] ?? 0) + 1; }
  return Object.entries(k).sort((a, b) => b[1] - a[1])[0]?.[0] ?? FILIALI[filiale]?.zona ?? "emilia";
}
/** Da dove parte, se non l'ha mai scelto: la sua filiale, purché sia nella zona dei suoi clienti. */
export function partenzaSolita(filiale, zona) {
  const f = FILIALI[filiale]?.zona === zona ? filiale : Object.keys(FILIALI).find((n) => FILIALI[n].zona === zona);
  return { nome: f, lat: FILIALI[f].lat, lon: FILIALI[f].lon };
}

const PICCOLE = new Set(["di", "de", "del", "della", "dei", "degli", "delle", "da", "in", "e", "a", "al", "sul", "sulla", "nel", "con", "per"]);
const ROMANO = /^(x{1,3}(ix|iv|v?i{0,3})|ix|iv|vi{1,3}|i{2,3})$/;
/** «FIORENZUOLA D'ARDA» → «Fiorenzuola d'Arda», «VIA XX SETTEMBRE» → «Via XX Settembre». */
export const bello = (s) => String(s ?? "").trim().toLowerCase().replace(/[\p{L}\d]+(?:['’][\p{L}]+)*/gu, (x, i) => {
  if (i && PICCOLE.has(x)) return x;
  if (i && ROMANO.test(x)) return x.toUpperCase();
  const su = (y) => y && y[0].toUpperCase() + y.slice(1), [a, ...r] = x.split(/['’]/);
  if (r.length) return `${i && ["d", "l", "dell", "dall", "nell", "all"].includes(a) ? a : su(a)}'${r.map(su).join("'")}`;
  return x[0].toUpperCase() + x.slice(1);
});
/** Un indirizzo si riscrive solo se è tutto maiuscolo: quello scritto da una persona resta com'è. */
export const viaBella = (s) => (s && s === s.toUpperCase() ? bello(s) : s);
