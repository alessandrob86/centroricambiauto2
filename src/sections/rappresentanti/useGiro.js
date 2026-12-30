import React from "react";
import * as api from "./api.js";
import * as strada from "./strada.js";
import * as andamento from "../andamento/api.js";
import { conGruppo } from "../andamento/conti.js";
import { SOLITO, festa, sposta, giornoIso, lunediDi, urgenza, metaGoogle } from "./giro.js";
import { qualeZona, partenzaSolita, bello, viaBella } from "./zone.js";

const { useState, useRef, useEffect, useCallback, useMemo } = React;

/* ============================================================
   LO STATO DEL GIRO: i clienti di una persona, la sua settimana e i conti delle strade.
   La pagina sul computer e la guida sul telefono usano lo stesso. Le strade si caricano solo
   quando servono: in viaggio il giro è già tutto scritto, e il telefono non scarica niente.
   ============================================================ */

const leggibile = (c) => ({ ...c, citta: bello(c.citta), via: viaBella(c.via) });
const VUOTO = { tappe: [], km: 0, guida: 0, fine: null, ritorno: null, linea: "" };
const nuovaSettimana = (lunedi) => [0, 1, 2, 3, 4].map((i) => { const data = sposta(lunedi, i), f = festa(data); return { data, festa: f, gira: !f, ...VUOTO }; });
const idDi = (g) => g.tappe.map((t) => t.officina);
const vicini = (a, b) => Math.abs(a - b) < 2e-5;

export function useGiro({ chi, filiale, lunedi, subito }) {
  const [clienti, setClienti] = useState(null);
  const [clientiDi, setClientiDi] = useState(null);    // di chi è l'elenco che si vede: cambiando persona, per un attimo c'è ancora quello di prima
  const [gruppi, setGruppi] = useState(undefined);     // codice → fermi/calo/…; null = Andamento è chiuso, undefined = non si sa ancora
  const [settimana, setSettimana] = useState(null);
  const [errore, setErrore] = useState(null);
  const [lavoro, setLavoro] = useState(null);          // che cosa sta facendo, detto alla persona
  const [sporco, setSporco] = useState(false);
  const [avviso, setAvviso] = useState(null);
  const [visite, setVisite] = useState(() => new Set());
  const [extra, setExtra] = useState({});
  const [giroLetture, setGiroLetture] = useState(0);
  const zona = useMemo(() => (clienti ? qualeZona(clienti, filiale) : null), [clienti, filiale]);
  /* sempre l'ultimo valore, anche dentro un'attesa */
  const ora = useRef({}); ora.current = { clienti, settimana, zona, gruppi, chi, lunedi };
  /* più lavori insieme (i punti, le strade, la settimana): si vede l'ultimo, e ognuno toglie solo il suo */
  const lavori = useRef([]);
  const inizia = useCallback((testo) => {
    const x = { testo }, mostra = () => setLavoro(lavori.current.at(-1)?.testo ?? null);
    lavori.current = [...lavori.current, x]; mostra();
    return { dice: (s) => { x.testo = s; mostra(); }, fine: () => { lavori.current = lavori.current.filter((y) => y !== x); mostra(); } };
  }, []);
  const caricati = useRef(null);                       // per chi e da dove sono pronti i conti
  const passo = useRef(0);

  /* ---------- i clienti ---------- */
  useEffect(() => {
    let vivo = true; setClienti(null); setErrore(null); caricati.current = null;
    api.clienti(chi).then((l) => { if (vivo) { setClienti(l.map(leggibile)); setClientiDi(`${chi}|${giroLetture}`); } }, (e) => { if (vivo) setErrore(e.message); });
    return () => { vivo = false; };
  }, [chi, giroLetture]);
  useEffect(() => strada.spegni, []);

  /* chi non compra più lo sa solo Andamento: se l'area è chiusa non si chiede, e quando si chiude si dimentica */
  useEffect(() => {
    let vivo = true;
    const guarda = async (leggi) => {
      try {
        const s = await andamento.stato(); if (!vivo) return;
        if (!s?.aperta) { setGruppi(null); return; }
        if (!leggi) return;
        const d = await andamento.numeri({ anno: null, zona: "", agente: s.vede_tutto ? chi : "" }, []), l = await andamento.suoiClienti(d, { anno: null, zona: "", agente: s.vede_tutto ? chi : "" });
        if (vivo) setGruppi(new Map(conGruppo(l, d).filter((c) => c.gruppo).map((c) => [c.codice, c.gruppo])));
      } catch { if (vivo) setGruppi(null); }
    };
    guarda(true); const t = setInterval(() => guarda(false), 60_000);
    return () => { vivo = false; clearInterval(t); };
  }, [chi]);

  /* ---------- la settimana ---------- */
  useEffect(() => {
    let vivo = true; setSettimana(null); setSporco(false); setAvviso(null); setExtra({}); passo.current += 1;
    api.giro(lunedi, chi).then((r) => {
      if (!vivo) return;
      const d = r.giro?.dati, z = ora.current.zona;
      setVisite(new Set((r.visite ?? []).map((v) => `${v.officina}|${v.giorno}`)));
      const giorni = nuovaSettimana(lunedi).map((g) => ({ ...g, ...(d?.giorni?.find((x) => x.data === g.data) ?? {}) }));
      setSettimana({ di: `${chi}|${lunedi}|${giroLetture}`, giorni, versione: r.giro?.versione ?? 0, salvatoDa: r.giro?.salvato_da ?? null, opzioni: { ...SOLITO, ...(r.solito ?? {}), ...(d?.opzioni ?? {}) }, z });
    }, (e) => { if (vivo) setErrore(e.message); });
    return () => { vivo = false; };
  }, [chi, lunedi, giroLetture]);

  const perId = useMemo(() => new Map((clienti ?? []).map((c) => [c.id, c])), [clienti]);
  const partenza = useMemo(() => (zona ? settimana?.opzioni.partenza ?? partenzaSolita(filiale, zona) : null), [settimana, zona, filiale]);
  ora.current.partenza = partenza;

  /* ---------- i conti ---------- */
  const assicura = useCallback(async () => {
    const { clienti: l, zona: z, partenza: p, chi: c } = ora.current; if (!l || !p) throw new Error("Aspetta che finisca di caricare.");
    await strada.serveStrade(z);
    const firma = JSON.stringify([c, p.lat, p.lon, l.map((x) => [x.id, x.lat, x.lon])]);
    if (caricati.current !== firma) { caricati.current = firma; await strada.clienti({ id: "partenza", ...p }, l); }
  }, []);

  /** Dà un punto agli indirizzi che non ce l'hanno ancora: succede la prima volta e quando ne arriva uno nuovo. */
  const cerca = useRef(null);
  const localizza = useCallback(() => {
    const { chi: c, clienti: l } = ora.current; if (!(l ?? []).some((x) => x.firma)) return Promise.resolve(false);
    if (cerca.current?.c !== c) { const p = localizzaOra().finally(() => { if (cerca.current?.p === p) cerca.current = null; }); cerca.current = { c, p }; }
    return cerca.current.p;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- usa solo riferimenti
  }, []);
  const localizzaOra = async () => {
    const { clienti: l, zona: z, chi: c } = ora.current, senza = (l ?? []).filter((x) => x.firma);
    if (!senza.length) return false;
    await strada.serveIndirizzi(z);
    const t = new Map((await strada.trova(senza.map((x) => ({ id: x.id, via: x.via, citta: x.citta, provincia: x.provincia })))).map((x) => [x.id, x]));
    if (ora.current.chi !== c) return false;
    const nuovi = ora.current.clienti.map((x) => { const p = t.get(x.id); return p && x.firma ? { ...x, lat: p.lat, lon: p.lon, preciso: p.preciso, firma: null } : x; });
    ora.current.clienti = nuovi; setClienti(nuovi);
    /* se il salvataggio non riesce non importa: la prossima volta li ritrova */
    api.salvaPunti(senza.map((x) => { const p = t.get(x.id); return { officina: x.id, firma: x.firma, lat: p.lat, lon: p.lon, preciso: p.preciso }; }), c).catch(() => {});
    return true;
  };

  const metti = useCallback((f) => { const s = ora.current.settimana; if (s) { ora.current.settimana = f(s); setSettimana(ora.current.settimana); } }, []);
  const conPosto = useCallback((g) => ({ ...g, tappe: g.tappe.map((t) => { const c = ora.current.clienti.find((x) => x.id === t.officina); return { ...t, lat: c?.lat ?? null, lon: c?.lon ?? null }; }) }), []);
  /* le tappe senza un punto sulla mappa restano nel giro, in fondo e senza orario */
  const conSenza = (g, ids) => ({ ...g, tappe: [...g.tappe, ...ids.filter((id) => !g.tappe.some((t) => t.officina === id)).map((officina) => ({ officina, ora: null, min: null, km: null }))] });

  /** Cambia le tappe di uno o più giorni e rifà i conti solo di quelli. `cambi`: { indice: [clienti] }. */
  const applica = useCallback(async (cambi, { ordina = false, segna = true } = {}) => {
    const mio = ++passo.current; setErrore(null);
    metti((s) => ({ ...s, giorni: s.giorni.map((g, k) => (k in cambi ? { ...g, conti: true, tappe: cambi[k].map((id) => g.tappe.find((t) => t.officina === id) ?? { officina: id, ora: null }) } : g)) }));
    if (segna) setSporco(true);
    try {
      await assicura();
      const r = await Promise.all(Object.entries(cambi).map(async ([k, ids]) => [k, ids.length ? conPosto(conSenza(await strada.giornata({ tappe: ids, opzioni: ora.current.settimana.opzioni, ordina }), ids)) : VUOTO]));
      metti((s) => ({ ...s, giorni: s.giorni.map((g, k) => { const x = r.find(([q]) => Number(q) === k); return x && idDi(g).slice().sort().join() === cambi[k].slice().sort().join() ? { ...g, tardi: undefined, ...x[1], conti: false } : g; }) }));
      return true;
    } catch (e) { if (mio === passo.current) setErrore(e.message); metti((s) => ({ ...s, giorni: s.giorni.map((g) => ({ ...g, conti: false })) })); return false; }
  }, [assicura, conPosto, metti]);

  /* appena ci sono clienti e settimana: si trovano i punti che mancano e si rifanno i giorni che non tornano più */
  const pronto = !!clienti && !!settimana && settimana.di === `${chi}|${lunedi}|${giroLetture}` && clientiDi === `${chi}|${giroLetture}`;
  ora.current.pronto = pronto;
  useEffect(() => {
    if (!pronto) return undefined;
    let vivo = true;
    (async () => {
      let l = null; const dice = (s) => { if (l) l.dice(s); else l = inizia(s); };
      try {
        const senza = clienti.some((c) => c.firma), miei = new Set(clienti.map((c) => c.id));
        const spariti = settimana.giorni.flatMap(idDi).filter((id) => !miei.has(id)).length;
        const usati = new Set(settimana.giorni.flatMap(idDi));
        if (senza && (subito || clienti.some((c) => c.firma && usati.has(c.id)))) { dice("Cerco i tuoi clienti sulla mappa…"); await localizza(); if (!vivo) return; }
        if (subito) { dice("Carico le strade…"); await assicura(); if (!vivo) return; }
        const di = new Map(ora.current.clienti.map((c) => [c.id, c])), rifai = {};
        settimana.giorni.forEach((g, k) => {
          const buone = g.tappe.filter((t) => di.has(t.officina));
          if (g.tappe.length && g.data >= giornoIso(new Date()) && (buone.length < g.tappe.length || buone.some((t) => { const c = di.get(t.officina); return c.lat != null && (t.lat == null || !vicini(t.lat, c.lat) || !vicini(t.lon, c.lon)); }))) rifai[k] = buone.map((t) => t.officina);
        });
        if (Object.keys(rifai).length) { await applica(rifai); if (spariti && vivo) setAvviso(spariti === 1 ? "Un cliente non è più fra i tuoi: l'ho tolto dal giro." : `${spariti} clienti non sono più fra i tuoi: li ho tolti dal giro.`); }
      } catch (e) { if (vivo) setErrore(e.message); } finally { l?.fine(); }
    })();
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- si fa una volta per ogni settimana aperta
  }, [pronto, chi, lunedi, giroLetture, subito]);

  /* ---------- chi si potrebbe aggiungere ---------- */
  const oggi = giornoIso(new Date());
  const urgenze = useMemo(() => new Map((clienti ?? []).map((c) => { const gruppo = gruppi?.get(c.codice) ?? null; return [c.id, { gruppo, u: urgenza({ vista: c.vista, gruppo }, oggi) }]; })), [clienti, gruppi, oggi]);
  ora.current.urgenze = urgenze;
  const usati = useMemo(() => new Set((settimana?.giorni ?? []).flatMap(idDi)), [settimana]);
  const firmaGiorni = settimana ? settimana.giorni.map((g) => `${g.gira ? 1 : 0}${idDi(g).join()}${g.conti ? "…" : ""}`).join("/") : "";
  useEffect(() => {
    if (!subito || !pronto || lavoro || firmaGiorni.includes("…")) return undefined;
    let vivo = true;
    const chiVa = [...urgenze].filter(([id, x]) => !usati.has(id) && x.u > 0 && perId.get(id)?.lat != null).map(([id]) => id);
    assicura().then(() => strada.inPiu({ giorni: ora.current.settimana.giorni.map((g) => (g.gira && g.data >= oggi ? idDi(g) : null)), chi: chiVa })).then((r) => { if (vivo) setExtra(r); }, () => {});
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- basta quando cambiano le tappe o i clienti
  }, [subito, pronto, lavoro, firmaGiorni, urgenze]);

  /* ---------- quello che si può fare ---------- */
  /* mentre arriva la settimana ci sono già i suoi giorni, vuoti: la pagina non sparisce e non si tocca niente finché non è pronta */
  const vuoti = useMemo(() => nuovaSettimana(lunedi), [lunedi]), giorni = pronto ? settimana.giorni : vuoti;
  const sePronto = (f) => (...a) => (ora.current.pronto ? f(...a) : Promise.resolve(false));
  const aggiungi = (id, k) => {
    const g = ora.current.settimana.giorni[k], ids = idDi(g); if (ids.includes(id)) return Promise.resolve(true);
    metti((s) => ({ ...s, giorni: s.giorni.map((x, i) => (i === k ? { ...x, gira: true } : x)) }));
    return applica({ [k]: [...ids, id] }, { ordina: true });
  };
  const togli = (id, k) => applica({ [k]: idDi(ora.current.settimana.giorni[k]).filter((x) => x !== id) });
  const passaA = (id, da, a) => { const g = ora.current.settimana.giorni; metti((s) => ({ ...s, giorni: s.giorni.map((x, i) => (i === a ? { ...x, gira: true } : x)) })); return applica({ [da]: idDi(g[da]).filter((x) => x !== id), [a]: [...idDi(g[a]).filter((x) => x !== id), id] }, { ordina: true }); };
  const muovi = (id, k, verso) => { const ids = idDi(ora.current.settimana.giorni[k]), i = ids.indexOf(id), j = i + verso; if (j < 0 || j >= ids.length) return null; [ids[i], ids[j]] = [ids[j], ids[i]]; return applica({ [k]: ids }); };
  const metteInOrdine = (k) => applica({ [k]: idDi(ora.current.settimana.giorni[k]) }, { ordina: true });
  const giornoLibero = (k, gira) => { metti((s) => ({ ...s, giorni: s.giorni.map((g, i) => (i === k ? { ...g, ...(gira ? {} : VUOTO), gira } : g)) })); setSporco(true); };
  const cambiaOpzioni = async (opzioni) => {
    metti((s) => ({ ...s, opzioni })); setSporco(true);
    const p = opzioni.partenza ?? partenzaSolita(filiale, ora.current.zona); ora.current.partenza = p;
    const pieni = Object.fromEntries(ora.current.settimana.giorni.map((g, k) => [k, idDi(g)]).filter(([k, ids]) => ids.length && ora.current.settimana.giorni[k].data >= oggi));
    if (Object.keys(pieni).length) await applica(pieni);
  };
  /** Il programma sceglie i clienti e riempie i giorni; quello che c'è già resta. */
  const prepara = async () => {
    const l = inizia("Preparo la settimana…"), di = ora.current.settimana?.di; setErrore(null); setAvviso(null);
    try {
      await localizza(); await assicura(); if (ora.current.settimana?.di !== di) return;
      const s = ora.current.settimana, u = {}; for (const [id, x] of ora.current.urgenze) if (x.u > 0) u[id] = x.u;
      const aperti = s.giorni.map((g) => (g.gira && g.data >= oggi ? idDi(g) : null)), altrove = new Set(s.giorni.filter((_, k) => !aperti[k]).flatMap(idDi)); for (const id of altrove) delete u[id];
      const r = await strada.settimana({ giorni: aperti, urgenze: u, opzioni: s.opzioni }); if (ora.current.settimana?.di !== di) return;
      const prima = s.giorni.reduce((a, g) => a + g.tappe.length, 0); let dopo = 0;
      metti((x) => ({ ...x, giorni: x.giorni.map((g, k) => (r[k] ? { ...g, tardi: undefined, ...(r[k].tappe.length ? conPosto(conSenza(r[k], idDi(g))) : VUOTO) } : g)) }));
      for (const g of ora.current.settimana.giorni) dopo += g.tappe.length;
      if (dopo > prima) setSporco(true); else setAvviso("Non ho trovato altri clienti da aggiungere in questi giorni.");
    } catch (e) { setErrore(e.message); } finally { l.fine(); }
  };
  const svuota = () => { metti((s) => ({ ...s, giorni: s.giorni.map((g) => (g.data >= oggi ? { ...g, ...VUOTO } : g)) })); setSporco(true); };

  const salva = async () => {
    const s = ora.current.settimana, p = ora.current.partenza; setErrore(null); const l = inizia("Salvo…");
    try {
      const dati = { v: 1, opzioni: { ...s.opzioni, partenza: p }, giorni: s.giorni.map(({ data, gira, tappe, km, guida, fine, ritorno, linea, tardi }) => ({ data, gira, tappe, km, guida, fine, ritorno, linea, ...(tardi ? { tardi } : {}) })) };
      const versione = await api.salvaGiro(ora.current.lunedi, dati, s.versione, ora.current.chi);
      if (ora.current.settimana?.di === s.di) { metti((x) => ({ ...x, versione })); setSporco(false); }
      return true;
    } catch (e) { setErrore(e.message); return false; } finally { l.fine(); }
  };

  const visita = async (id, giorno, fatta) => {
    const k = `${id}|${giorno}`, scrivi = (si) => setVisite((v) => { const n = new Set(v); if (si) n.add(k); else n.delete(k); return n; });
    scrivi(fatta); setErrore(null);
    try { await api.visita(id, giorno, fatta); return true; } catch (e) { scrivi(!fatta); setErrore(e.message); return false; }
  };

  /** Un indirizzo è stato controllato o cambiato: si rileggono i clienti e si rifanno i giorni dove c'è lui. */
  const indirizzoCambiato = async (id) => {
    const l = (await api.clienti(ora.current.chi)).map(leggibile), vecchi = new Map(ora.current.clienti.map((c) => [c.id, c]));
    const nuovi = l.map((c) => (c.firma && vecchi.get(c.id)?.lat != null ? { ...c, lat: vecchi.get(c.id).lat, lon: vecchi.get(c.id).lon, preciso: vecchi.get(c.id).preciso, firma: null } : c));
    const prima = vecchi.get(id), dopo = nuovi.find((c) => c.id === id); ora.current.clienti = nuovi; setClienti(nuovi);
    if (prima && dopo && prima.lat != null && vicini(prima.lat, dopo.lat) && vicini(prima.lon, dopo.lon)) return false;
    const cambi = Object.fromEntries(ora.current.settimana.giorni.map((g, k) => [k, idDi(g)]).filter(([k, ids]) => ids.includes(id) && ora.current.settimana.giorni[k].data >= oggi));
    if (!Object.keys(cambi).length) return false;
    await applica(cambi); return true;
  };

  return {
    clienti, perId, zona, settimana, giorni, partenza, opzioni: settimana?.opzioni ?? SOLITO, errore, setErrore, lavoro: pronto ? lavoro : "Carico il giro…", sporco, avviso, setAvviso, visite, extra, urgenze, usati, gruppi, oggi,
    vecchia: lunedi < lunediDi(new Date()), pronto, ricarica: () => { setErrore(null); setGiroLetture((x) => x + 1); },
    aggiungi: sePronto(aggiungi), togli: sePronto(togli), passaA: sePronto(passaA), muovi: sePronto(muovi), metteInOrdine: sePronto(metteInOrdine), giornoLibero: sePronto(giornoLibero), cambiaOpzioni: sePronto(cambiaOpzioni),
    prepara: sePronto(prepara), svuota: sePronto(svuota), salva: sePronto(salva), visita, indirizzoCambiato: sePronto(indirizzoCambiato), conClienti: !!clienti && clientiDi === `${chi}|${giroLetture}`, meta: (id) => metaGoogle(perId.get(id) ?? {}),
  };
}
