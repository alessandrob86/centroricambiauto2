/* Ricambi › Lampade: i conti, senza React (si provano da soli).

   Due fonti, una forma sola:
   - `ric_lampade`: le lampade degli altri marchi (OSRAM…) e quelle di serie,
     scritte dai manager;
   - il catalogo L2F (scheda «lampade» del foglio): si legge e basta.
   Ogni lampada diventa un oggetto con gli stessi campi, così la pagina non
   deve sapere da dove arriva. */

/** «h7 », «H 7», «p21/5w» → «H7», «P21/5W». */
export function normAttacco(s) {
  return String(s ?? "").toUpperCase().replace(/\s+/g, "").trim();
}

/** Prima gli attacchi che si chiedono di più al banco, poi gli altri in ordine. */
const PRIMA = ["H7", "H4", "H1", "H11", "H8", "H15", "H3", "HB3", "HB4", "H9", "H16", "H18", "H19", "HIR2",
  "D1S", "D2S", "D3S", "D5S", "W5W", "C5W", "P21W", "P21/5W", "W21/5W"];

export function ordineAttacchi(a, b) {
  const ia = PRIMA.indexOf(a), ib = PRIMA.indexOf(b);
  if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  return a.localeCompare(b, "it", { numeric: true });
}

/* Dal testo del foglio L2F ai numeri: «4500 lm», «6000K», «19W per lampada». */
const primoNumero = (s) => {
  const m = String(s ?? "").replace(",", ".").match(/\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
};
const conUnita = (s, unita) => (new RegExp(unita, "i").test(String(s ?? "")) ? primoNumero(s) : null);

function raffreddamentoDa(testo) {
  const t = String(testo ?? "").toLowerCase();
  if (!t) return null;
  if (/fanless|senza ventola|dissipatore/.test(t) && !/ventola (interna|compatta|\d)/.test(t)) return "dissipatore";
  if (/ventola/.test(t)) return "ventola";
  return null;
}

/** Una lampada del catalogo L2F nella forma comune. `prezzo` = prezzo base, se c'è. */
export function daL2F(p, prezzo) {
  const a = p.attributi ?? {};
  const canbus = String(a.canbus ?? "").trim().toLowerCase();
  return {
    id: `l2f:${p.id}`,
    fonte: "l2f",
    marca: "L2F",
    linea: a.linea ?? null,
    nome: p.nome,
    codice: p.codice_l2f,
    attacchi: a.attacco ? [normAttacco(a.attacco)] : [],
    tecnologia: "led",
    lumen: conUnita(a.specifica, "lm"),
    lumen_2: null,
    lumenDichiarati: true,
    kelvin: primoNumero(a.kelvin ?? a.temperatura),
    watt: conUnita(a.potenza, "w"),
    watt_2: null,
    durata_ore: null,
    strada: "verificare",
    raffreddamento: raffreddamentoDa(a.raffreddamento),
    raffreddamentoTesto: a.raffreddamento ?? null,
    canbus: canbus === "" ? null : canbus.startsWith("s"),
    uso: a.utilizzo ?? null,
    nota: null,
    prezzo: prezzo ?? null,
    foto: p.immagine ?? null,
    link_scheda: null,
    l2f_equivalenti: [],
    stato: "in_vendita",
    ordine: 20,
  };
}

/** Una riga di `ric_lampade` nella forma comune. */
export function daTabella(r) {
  return {
    ...r,
    fonte: r.marca === "Di serie" ? "serie" : "marca",
    attacchi: (r.attacchi ?? []).map(normAttacco),
    lumenDichiarati: false,
    canbus: null,
    prezzo: r.prezzo_vendita ?? null,
    l2f_equivalenti: r.l2f_equivalenti ?? [],
  };
}

/** Tutti gli attacchi che hanno almeno una lampada da mostrare. */
export function elencoAttacchi(lampade, conTolte = false) {
  const s = new Set();
  for (const l of lampade) {
    if (!conTolte && l.stato === "tolta") continue;
    for (const a of l.attacchi) s.add(a);
  }
  return [...s].sort(ordineAttacchi);
}

const PESO_FONTE = { serie: 0, marca: 1, l2f: 2 };
const PESO_STRADA = { si: 0, lista: 1, verificare: 2, no: 3 };

/** Le lampade di un attacco: prima quella di serie, poi le altre marche
 *  (prima quelle che si montano su strada), poi le L2F. */
export function perAttacco(lampade, attacco, { conTolte = false, soloStrada = false } = {}) {
  const a = normAttacco(attacco);
  return lampade
    .filter((l) => l.attacchi.includes(a))
    .filter((l) => conTolte || l.stato !== "tolta")
    .filter((l) => !soloStrada || l.strada === "si" || l.strada === "lista")
    .sort((x, y) =>
      (PESO_FONTE[x.fonte] - PESO_FONTE[y.fonte])
      || (PESO_STRADA[x.strada] - PESO_STRADA[y.strada])
      || ((x.ordine ?? 0) - (y.ordine ?? 0))
      // dalla meno potente alla più potente: Velox, Focus, Matrix, Nova, Extreme
      || ((x.lumen ?? 0) - (y.lumen ?? 0))
      || x.nome.localeCompare(y.nome, "it", { numeric: true }));
}

/** Cosa c'è per un attacco, in numeri (il riquadro della propria pagina).
 *  Le lampade di serie non si contano: sono il riferimento, non la scelta. */
export function riepilogoAttacco(lampade, attacco) {
  const tutte = perAttacco(lampade, attacco);
  const marche = tutte.filter((l) => l.fonte === "marca");
  return {
    strada: marche.filter((l) => l.strada === "si" || l.strada === "lista").length,
    fuori: marche.filter((l) => l.strada === "no").length,
    l2f: tutte.filter((l) => l.fonte === "l2f").length,
    esaurimento: marche.filter((l) => l.stato === "esaurimento").length,
    totale: tutte.length,
  };
}

/** Per ogni lampada, le altre che le corrispondono (in tutte e due le direzioni):
 *  una OSRAM che dice «KLH7EXTREME» e la L2F KLH7EXTREME si indicano a vicenda. */
export function equivalenze(lampade) {
  const perCodice = new Map(lampade.filter((l) => l.codice).map((l) => [String(l.codice).toUpperCase(), l]));
  const mappa = new Map();
  const lega = (a, b) => {
    if (!mappa.has(a.id)) mappa.set(a.id, []);
    if (!mappa.get(a.id).includes(b)) mappa.get(a.id).push(b);
  };
  for (const l of lampade) {
    for (const c of l.l2f_equivalenti ?? []) {
      const altra = perCodice.get(String(c).toUpperCase());
      if (altra) { lega(l, altra); lega(altra, l); }
    }
  }
  return mappa;
}

/** Cosa ha scritto chi cerca: un attacco («h7») o un codice / nome di lampada.
 *  Torna { attacco, lampada } (uno dei due può essere null). */
export function cerca(lampade, testo) {
  const t = String(testo ?? "").trim();
  if (!t) return { attacco: null, lampada: null };
  const comeAttacco = normAttacco(t);
  if (lampade.some((l) => l.attacchi.includes(comeAttacco))) return { attacco: comeAttacco, lampada: null };
  const pulito = (s) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const p = pulito(t);
  if (p.length < 3) return { attacco: null, lampada: null };
  const trovata = lampade.find((l) => pulito(l.codice) === p || pulito(l.ean) === p)
    ?? lampade.find((l) => pulito(l.codice).includes(p) || pulito(l.nome).includes(p));
  return trovata ? { attacco: trovata.attacchi[0] ?? null, lampada: trovata } : { attacco: null, lampada: null };
}

/** Quante volte la luce della lampada di serie (solo per i valori misurati). */
export function rispettoAllaSerie(lampada, serie) {
  if (!lampada?.lumen || !serie?.lumen || lampada.lumenDichiarati || lampada === serie) return null;
  return lampada.lumen / serie.lumen;
}

/* Colore della luce: da gradi Kelvin a un colore che si può disegnare
   (approssimazione di Tanner Helland, abbastanza per far vedere la differenza). */
export function coloreDaKelvin(k) {
  const t = k / 100;
  let r, g, b;
  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
    b = 255;
  }
  const c = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${c(r)}, ${c(g)}, ${c(b)})`;
}

export const KELVIN_MIN = 2500;
export const KELVIN_MAX = 7000;

export const strisciaKelvin = (() => {
  const passi = [];
  for (let k = KELVIN_MIN; k <= KELVIN_MAX; k += 500) {
    passi.push(`${coloreDaKelvin(k)} ${(((k - KELVIN_MIN) / (KELVIN_MAX - KELVIN_MIN)) * 100).toFixed(1)}%`);
  }
  return `linear-gradient(90deg, ${passi.join(", ")})`;
})();

export const posizioneKelvin = (k) =>
  Math.max(0, Math.min(100, ((k - KELVIN_MIN) / (KELVIN_MAX - KELVIN_MIN)) * 100));

/** Il colore detto a parole, come lo direbbe un banconista. */
export function coloreAParole(k) {
  if (!k) return null;
  if (k < 3600) return "gialla";
  if (k < 4800) return "bianco caldo";
  if (k < 6200) return "bianca";
  return "bianca, un po' azzurrina";
}

/* Numeri all'italiana, sempre con il punto delle migliaia: il formato del
   browser scrive «5000» ma «12.000», e una accanto all'altra sembrano sbagliate. */
const migliaia = (intero) => intero.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** 5000 → «5.000», 0.8 → «0,8», 77.90 → «77,9». */
export function numeroIt(n, cifre = 0) {
  if (n == null || !Number.isFinite(Number(n))) return "";
  const [i, d = ""] = Number(n).toFixed(cifre).split(".");
  const dec = d.replace(/0+$/, "");
  return migliaia(i) + (dec ? `,${dec}` : "");
}

/** Prezzi: sempre due decimali. 38.6 → «38,60», 1234.5 → «1.234,50». */
export function euro(n) {
  if (n == null || !Number.isFinite(Number(n))) return "";
  const [i, d] = Number(n).toFixed(2).split(".");
  return `${migliaia(i)},${d}`;
}
