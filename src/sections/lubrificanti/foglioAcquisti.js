import { confezione } from "./calcolo.js";

/* Le schede acq_ del foglio Google «Listini L2F e acquisti» e il comparatore.

   Andata (foglio → comparatore): la edge function `acquisti-foglio` legge le schede «acq_<marchio>»;
   qui si confrontano con i costi in vigore e si decide cosa cambierebbe. La pagina mostra il
   confronto e, alla conferma, manda al database ESATTAMENTE le modifiche mostrate.

   Ritorno (comparatore → foglio): per ogni confezione il costo che usa il comparatore (con sconti e
   CONOU), il prezzo di vendita, il motivo per cui si tratta in magazzino; la funzione li scrive in
   fondo alla scheda, con il margine come formula del foglio. */

/** Nome della scheda di un marchio: «acq_» e il nome senza spazi né simboli («Liqui Moly» → «acq_liquimoly»). */
export const schedaDelMarchio = (nome) =>
  "acq_" + String(nome ?? "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "");

export const NOMI_VOCI = {
  listino: "Listino", netto: "Netto", netto_base: "Netto base", netto_10p1: "Netto 10+1", giacenza_finito: "Giacenza finito",
};

/* Sopra questa variazione, o fuori da questa fascia al litro, il prezzo si segnala: spesso è un
   prezzo a confezione scritto nella colonna al litro (o il contrario). */
export const VARIAZIONE_FORTE = 0.25;
const LITRO_MIN = 0.5;
const LITRO_MAX = 100;

const pulito = (c) => String(c ?? "").trim().toUpperCase();
const dataIt = (iso) => (iso ? iso.split("-").reverse().join("/") : "");

/**
 * @param letto       risposta di `acquisti-foglio` (azione «leggi»)
 * @param indici      costruisciIndici(catalogo, acquisto)
 * @param costiVigenti righe aperte di mod_lub_costi: { formato_id, voce, prezzo, valido_dal }
 * @param oggi        "aaaa-mm-gg"
 */
export function confrontaFoglio(letto, indici, costiVigenti, oggi) {
  const vigenti = new Map((costiVigenti ?? []).map((c) => [`${c.formato_id}|${c.voce}`, c]));
  const perScheda = new Map(indici.elencoMarchi.map((m) => [schedaDelMarchio(m.nome), m]));
  const esito = { marchi: [], schedeSenzaMarchio: [], modifiche: [], rinomine: [] };

  for (const s of letto?.schede ?? []) {
    const marchio = perScheda.get(String(s.scheda).toLowerCase());
    if (!marchio) { esito.schedeSenzaMarchio.push(s.scheda); continue; }
    const formati = new Map();
    for (const o of indici.oli.values()) {
      if (o.marchio_id !== marchio.id) continue;
      for (const f of o.formati) if (f.attivo !== false) formati.set(pulito(f.codice), { f, o });
    }
    const r = {
      marchio, scheda: s.scheda, nuovi: [], cambiati: [], invariati: 0, sconosciuti: [], avvisi: 0, mancanti: 0,
      ignorate: s.ignorate ?? [], problemi: (s.problemi ?? []).map((testo) => ({ testo })), rinomine: [],
    };

    /* Quali prezzi usa il marchio (le sue condizioni). Una colonna con un prezzo che il marchio
       non usa non si legge: se no entrerebbe un costo che il comparatore poi ignora. Unica
       eccezione: un solo prezzo usato e una sola colonna di prezzo → quella colonna È quel prezzo,
       qualunque titolo abbia (es. L2F: «Listino €/L» era il netto d'acquisto), e il sito corregge
       il titolo nel foglio alla prossima scrittura. */
    const usate = Array.isArray(indici.regoleDi?.(marchio.id)?.voci_costo) ? indici.regoleDi(marchio.id).voci_costo : [];
    const colonnePrezzo = s.colonne?.prezzi ?? [];
    const comeVoce = new Map();
    if (usate.length === 1 && colonnePrezzo.length === 1 && colonnePrezzo[0].voce !== usate[0]) {
      const c = colonnePrezzo[0];
      const a = `${NOMI_VOCI[usate[0]] ?? usate[0]} ${c.unita === "pezzo" ? "€/pz" : "€/L"}`;
      comeVoce.set(c.voce, usate[0]);
      r.rinomine.push({ da: c.titolo, a });
      esito.rinomine.push({ scheda: s.scheda, da: c.titolo, a });
    } else if (usate.length) {
      for (const c of colonnePrezzo) {
        if (!usate.includes(c.voce)) r.problemi.push({ testo: `La colonna «${c.titolo}» viene ignorata: questo tipo di prezzo non è usato per ${marchio.nome}.` });
      }
    }
    const voceVera = (v) => comeVoce.get(v) ?? v;
    const daLeggere = (v) => !usate.length || usate.includes(voceVera(v));

    const visti = new Set();
    for (const riga of s.righe ?? []) {
      for (const testo of riga.problemi ?? []) r.problemi.push({ riga: riga.riga, codice: riga.codice, testo });
      const x = formati.get(pulito(riga.codice));
      if (!x) {
        if (Object.keys(riga.prezzi ?? {}).length) r.sconosciuti.push({ riga: riga.riga, codice: riga.codice });
        continue;
      }
      visti.add(x.f.id);
      for (const [voceFoglio, { valore, unita }] of Object.entries(riga.prezzi ?? {})) {
        if (!daLeggere(voceFoglio)) continue;
        const voce = voceVera(voceFoglio);
        let litro = valore;
        if (unita === "pezzo") {
          if (!(Number(x.f.litri) > 0)) {
            r.problemi.push({ riga: riga.riga, codice: riga.codice, testo: "prezzo a confezione, ma mancano i litri della confezione" });
            continue;
          }
          litro = valore / Number(x.f.litri);
        }
        litro = Math.round(litro * 10000) / 10000;
        const prima = vigenti.get(`${x.f.id}|${voce}`);
        if (prima && Math.abs(Number(prima.prezzo) - litro) < 0.00005) { r.invariati++; continue; }
        const dal = riga.validoDal ?? oggi;
        if (dal > oggi) {
          r.problemi.push({ riga: riga.riga, codice: riga.codice, testo: `data futura (${dataIt(dal)}): aggiorna dal foglio a partire da quel giorno` });
          continue;
        }
        /* La stessa data del prezzo in vigore è ammessa: corregge il prezzo di quel giorno. */
        if (prima && dal < prima.valido_dal) {
          r.problemi.push({ riga: riga.riga, codice: riga.codice, testo: `«Valido dal» non può essere precedente alla data del prezzo in vigore (${dataIt(prima.valido_dal)})` });
          continue;
        }
        const variazione = prima && Number(prima.prezzo) > 0 ? litro / Number(prima.prezzo) - 1 : null;
        const avviso = (variazione != null && Math.abs(variazione) > VARIAZIONE_FORTE) || litro < LITRO_MIN || litro > LITRO_MAX;
        if (avviso) r.avvisi++;
        (prima ? r.cambiati : r.nuovi).push({
          riga: riga.riga, codice: x.f.codice, olio: x.o.nome, confezione: confezione(x.f), voce,
          prima: prima ? Number(prima.prezzo) : null, dopo: litro, variazione, dal, avviso,
        });
        esito.modifiche.push({ formato_id: x.f.id, voce, prezzo: litro, valido_dal: dal });
      }
    }
    r.mancanti = [...formati.values()].filter(({ f }) => !visti.has(f.id)).length;
    esito.marchi.push(r);
  }
  return esito;
}

/* Le righe che si trattano già in magazzino, da colorare nel foglio (scelta del 27/11/2026):
   Motul quelle del preventivo (hanno il «netto»), Liqui Moly quelle dell'ABC o in giacenza.
   Per gli altri marchi nessuna. */
const IN_MAGAZZINO = {
  acq_motul: (f, voci) => (voci(f.id).has("netto") ? "Preventivo" : null),
  acq_liquimoly: (f, voci, classe) => {
    const c = classe(f.id);
    if (c) return `ABC ${c}`;
    return voci(f.id).has("giacenza_finito") ? "In giacenza" : null;
  },
};

/** Per ogni marchio: le righe da scrivere nel foglio (acquisto e vendita a confezione, magazzino). */
export function righePerFoglio(indici, acquisto) {
  const vociDi = new Map();
  for (const c of acquisto?.costi ?? []) {
    if (!vociDi.has(c.formato_id)) vociDi.set(c.formato_id, new Set());
    vociDi.get(c.formato_id).add(c.voce);
  }
  const classeDi = new Map();
  for (const r of acquisto?.rotazione ?? []) {
    if (!r.classe) continue;
    const prima = classeDi.get(r.formato_id);
    if (!prima || r.classe < prima) classeDi.set(r.formato_id, r.classe);
  }
  const voci = (id) => vociDi.get(id) ?? new Set();
  const classe = (id) => classeDi.get(id) ?? null;

  return indici.elencoMarchi.map((m) => {
    const scheda = schedaDelMarchio(m.nome);
    const regola = IN_MAGAZZINO[scheda];
    const righe = [];
    for (const o of indici.oli.values()) {
      if (o.marchio_id !== m.id) continue;
      for (const f of o.formati) {
        if (f.attivo === false) continue;
        const costo = indici.costoDi({ formato: f, olio: o });
        const magazzino = regola ? regola(f, voci, classe) : null;
        righe.push({
          codice: f.codice,
          acquisto: costo && Number(f.litri) > 0 ? costo.finito * Number(f.litri) : null,
          vendita: indici.prezzi.get(f.id) ?? null,
          magazzino,
          evidenzia: Boolean(magazzino),
        });
      }
    }
    return { scheda, righe };
  });
}
