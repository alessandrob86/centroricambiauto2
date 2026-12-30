/* Il motore del giro: tiene in memoria le strade di una zona e risponde alle domande della pagina.
   Gira in un lavoratore a parte (lavoratore.js), così lo schermo non si ferma mai. */
import * as S from "./strade.js";
import { leggiIndirizzi, trovaIndirizzo, trovaComuni } from "./indirizzi.js";
import * as G from "./giro.js";

/* Quando la strada non c'è: fuori dalla mappa si stima, su un'isola si conta il traghetto. */
const STIMA = (a, b) => (S.inLinea(a, b) * 1.35) / (52 / 3.6), TRAGHETTO = 95 * 60;
const CANDIDATI = 130;

export function motore() {
  let g = null, ind = null, punti = [], agganci = [], righe = new Map(), posto = new Map();
  const snoda = (p) => (g && p ? S.aggancia(g, p) : null);
  const riga = (a) => {
    let r = righe.get(a);
    if (!r) {
      const d = agganci[a] ? S.daUno(g, agganci[a]) : null;
      r = new Float32Array(punti.length);
      for (let b = 0; b < punti.length; b++) {
        const f = a === b ? { secondi: 0 } : d && agganci[b] ? S.finoA(g, d, agganci[b]) : null;
        r[b] = f ? f.secondi : STIMA(punti[a], punti[b]) + (d && agganci[b] ? TRAGHETTO : 0);
      }
      righe.set(a, r);
    }
    return r;
  };
  const sec = (a, b) => (a === b ? 0 : riga(a)[b]);
  const indice = (id) => posto.get(id);

  /** Una giornata intera: ordine, orari, chilometri e il disegno della strada. */
  function giornata(tappe, opzioni, ordina) {
    let r = tappe.map(indice).filter((x) => x != null);
    if (ordina) r = G.inOrdine(r, sec);
    if (!r.length) return { tappe: [], km: 0, guida: 0, fine: null, ritorno: null, linea: "" };
    const fermate = [0, ...r, 0], pezzi = [], linea = [];
    for (let i = 1; i < fermate.length; i++) {
      const a = fermate[i - 1], b = fermate[i], d = agganci[a] && agganci[b] ? S.finoA(g, S.daUno(g, agganci[a], [agganci[b]]), agganci[b], true) : null;
      const s = d ?? { secondi: sec(a, b), metri: S.inLinea(punti[a], punti[b]) * 1.35, linea: [punti[a], punti[b]] };
      pezzi.push({ min: Math.max(1, Math.round(s.secondi / 60)), km: s.metri / 1000, stima: !d });
      for (const p of s.linea) linea.push(p);
    }
    const t = G.orari(pezzi.map((p) => p.min * 60), opzioni), u = pezzi[pezzi.length - 1], km = (x) => Math.round(x * 10) / 10;
    return {
      tappe: r.map((x, i) => ({ officina: punti[x].id, ora: G.orario(G.tondo(t.arrivi[i])), min: pezzi[i].min, km: km(pezzi[i].km), stima: pezzi[i].stima || undefined })),
      km: Math.round(pezzi.reduce((a, p) => a + p.km, 0)), guida: pezzi.reduce((a, p) => a + p.min, 0), fine: G.orario(G.tondo(t.fine)), ritorno: { min: u.min, km: km(u.km) },
      tardi: t.fine > G.minuti(opzioni.rientro) + 10 || undefined, linea: S.scriviLinea(S.snellisci(linea, 14)),
    };
  }

  return {
    carica(strade, indirizzi) { if (strade) { g = S.leggiStrade(strade); righe = new Map(); agganci = punti.map(snoda); } if (indirizzi) ind = leggiIndirizzi(indirizzi); },
    /** Il punto di ogni indirizzo scritto; `no` se non si trova. */
    trova: (lista) => lista.map((x) => { const r = ind && trovaIndirizzo(ind, x); return r ? { id: x.id, lat: r.punto[0] / 1e5, lon: r.punto[1] / 1e5, preciso: r.preciso, trovato: r.trovato } : { id: x.id, lat: null, lon: null, preciso: "no" }; }),
    conosce: (citta, provincia) => !!(ind && trovaComuni(ind, citta, provincia).length),
    /** `partenza` e `clienti`: { id, lat, lon }. Il primo posto della tabella è la partenza. */
    clienti(partenza, clienti) {
      const nuovi = [partenza, ...clienti.filter((c) => c.lat != null)].map((c) => Object.assign([Math.round(c.lat * 1e5), Math.round(c.lon * 1e5)], { id: c.id }));
      punti = nuovi; agganci = punti.map(snoda); righe = new Map(); posto = new Map(punti.map((p, i) => [p.id, i])); posto.delete(partenza.id);
    },
    giornata: ({ tappe, opzioni, ordina = false }) => giornata(tappe, opzioni, ordina),
    /** Prepara i giorni liberi. `giorni`: elenchi di clienti già scelti, oppure null se quel giorno non si gira; `opzioni`: una per giorno. */
    settimana({ giorni, urgenze, opzioni }) {
      const messi = giorni.map((d) => d && d.map(indice).filter((x) => x != null)), gia = new Set(messi.flatMap((d) => d ?? []));
      const c = Object.entries(urgenze).map(([id, u]) => ({ i: indice(id), urgenza: u })).filter((x) => x.i != null && !gia.has(x.i) && x.urgenza > 0).sort((a, b) => b.urgenza - a.urgenza || sec(0, a.i) - sec(0, b.i)).slice(0, CANDIDATI);
      const r = G.prepara({ clienti: c, giorni: messi, sec, opzioni });
      return r.map((d, k) => d && giornata(d.map((x) => punti[x].id), opzioni[k], false));
    },
    /** Per ogni cliente fuori dal giro: in che giorno costa meno strada, e quanti minuti in più. */
    inPiu({ giorni, chi }) {
      const messi = giorni.map((d) => d && d.map(indice).filter((x) => x != null)), esce = {};
      /* la strada dal cliente alla tappa vale quanto quella al contrario: si fanno i conti solo dalle tappe */
      const quasi = (a, b) => (righe.has(a) || a === 0 || messi.some((d) => d?.includes(a)) ? sec(a, b) : sec(b, a));
      for (const id of chi) {
        const x = indice(id); if (x == null) continue; let m = null;
        const per = messi.map((d) => (d ? Math.max(0, Math.round(G.infila(d, x, quasi).piu / 60)) : null));
        per.forEach((v, k) => { if (v != null && (m == null || v < per[m])) m = k; });
        esce[id] = { giorno: m, minuti: per };
      }
      return esce;
    },
  };
}
