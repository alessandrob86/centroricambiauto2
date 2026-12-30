/* Come si dicono le cose nel giro. Senza React. */
import { daIso } from "./giro.js";

export const GIORNI = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
export const nomeGiorno = (iso) => GIORNI[daIso(iso).getDay()];
export const corto = (iso) => { const g = nomeGiorno(iso); return g[0].toUpperCase() + g.slice(1, 3); };
export const lungo = (iso) => { const d = daIso(iso), g = nomeGiorno(iso); return `${g[0].toUpperCase()}${g.slice(1)} ${d.getDate()} ${MESI[d.getMonth()]}`; };
/** «lunedì 4», e con il mese se serve: «martedì 12 gennaio». */
export const giornoNumero = (iso, mese = false) => { const d = daIso(iso); return `${nomeGiorno(iso)} ${d.getDate()}${mese ? ` ${MESI[d.getMonth()]}` : ""}`; };
export function nomeSettimana(lunedi, venerdi) {
  const a = daIso(lunedi), b = daIso(venerdi);
  return a.getMonth() === b.getMonth() ? `${a.getDate()} – ${b.getDate()} ${MESI[b.getMonth()]}` : `${a.getDate()} ${MESI[a.getMonth()].slice(0, 3)} – ${b.getDate()} ${MESI[b.getMonth()].slice(0, 3)}`;
}
export const visiteDette = (n) => (n === 1 ? "1 visita" : `${n} visite`);
export const tempoDetto = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ""}`);
export const minutiDetti = (m) => (m === 1 ? "1 minuto" : `${m} minuti`);

/** «Parma e dintorni», «Felino e Langhirano»: dove si va quel giorno. */
export function dove(citta) {
  const k = new Map(); for (const c of citta) if (c) k.set(c, (k.get(c) ?? 0) + 1);
  const l = [...k].sort((a, b) => b[1] - a[1]); if (!l.length) return "";
  if (l.length === 1) return l[0][0];
  if (l.length === 2) return `${l[0][0]} e ${l[1][0]}`;
  return l[0][1] >= citta.length / 2 ? `${l[0][0]} e dintorni` : `${l[0][0]}, ${l[1][0]} e altri`;
}

export function daQuanto(vista, oggi) {
  if (!vista) return "Mai segnata una visita";
  const g = Math.round((daIso(oggi) - daIso(vista)) / 86400000);
  if (g <= 0) return "Visto oggi";
  if (g < 7) return g === 1 ? "Visto ieri" : `Visto ${g} giorni fa`;
  if (g < 60) { const s = Math.round(g / 7); return s === 1 ? "Visto una settimana fa" : `Visto ${s} settimane fa`; }
  return `Visto ${Math.round(g / 30)} mesi fa`;
}
/** I gruppi che sulla mappa hanno un colore loro. */
export const SEGNATI = new Set(["fermi", "calo"]);

/** L'indirizzo è da controllare prima di andarci? `forte`: il programma non è riuscito a trovarlo bene. */
export function daControllare(c) {
  if (!c || c.controllato) return null;
  return { forte: c.preciso !== "civico", testo: c.preciso === "civico" ? "Da controllare" : c.lat == null || c.preciso === "paese" ? "Indirizzo da trovare" : "Indirizzo da controllare" };
}
