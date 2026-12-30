import React from "react";
import * as api from "./api.js";
import * as strada from "./strada.js";
import * as andamento from "../andamento/api.js";
import { conGruppo } from "../andamento/conti.js";
import { SCOPI, nomeGruppo, perAcquisti, delGiorno, daAdesso } from "./suggerisci.js";
import { inAvanti, inCoda } from "./riprogramma.js";
import { SOLITO, festa, sposta, giornoIso, lunediDi, urgenza, metaGoogle } from "./giro.js";
import { qualeZona, partenzaSolita, bello, viaBella } from "./zone.js";
import { giornoNumero, visiteDette } from "./parole.js";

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
const chiave = (v) => `${v.officina}|${v.giorno}`;
const giorniDi = (lunedi, dati) => nuovaSettimana(lunedi).map((g) => ({ ...g, ...(dati?.giorni?.find((x) => x.data === g.data) ?? {}) }));
/** Come si scrive una settimana nel database: solo quello che serve a rivederla. */
const daScrivere = ({ opzioni, giorni }) => ({ v: 1, opzioni, giorni: giorni.map(({ data, gira, dalle, alle, tappe, km, guida, fine, ritorno, linea, tardi }) => ({ data, gira, tappe, km, guida, fine, ritorno, linea, ...(dalle && alle ? { dalle, alle } : {}), ...(tardi ? { tardi } : {}) })) });
/** Quante settimane avanti si può andare: tre mesi. */
export const LONTANO = 12;
/** Di una settimana: quante visite ha, e quali sono ancora da fare. */
const conta = (giorni, fatte, oggi) => ({ visite: giorni.reduce((a, g) => a + g.tappe.length, 0), daFare: giorni.flatMap((g) => (g.data >= oggi ? idDi(g).filter((id) => !fatte.has(`${id}|${g.data}`)).map((id) => [id, g.data]) : [])) });

export function useGiro({ chi, filiale, lunedi, subito }) {
  const [clienti, setClienti] = useState(null);
  const [clientiDi, setClientiDi] = useState(null);    // di chi è l'elenco che si vede: cambiando persona, per un attimo c'è ancora quello di prima
  const [acquisti, setAcquisti] = useState(undefined); // i numeri di Andamento; null = non si possono leggere, undefined = non si sa ancora
  const [porta, setPorta] = useState(null);            // Andamento è chiuso: com'è la sua porta, per aprirla da qui
  const [letture, setLetture] = useState(0);
  const [settimana, setSettimana] = useState(null);
  const [errore, setErrore] = useState(null);
  const [lavoro, setLavoro] = useState(null);          // che cosa sta facendo, detto alla persona
  const [sporco, setSporco] = useState(false);
  const [avviso, setAvviso] = useState(null);
  const [disfa, setDisfa] = useState(null);            // l'ultimo spostamento di giri, per tornare indietro
  const [visite, setVisite] = useState(() => new Set());
  const [extra, setExtra] = useState({});
  const [giroLetture, setGiroLetture] = useState(0);
  const [piano, setPiano] = useState(undefined);       // lunedì → che cosa c'è già in ogni settimana; null = non si riesce a leggere
  const toccati = useRef(false);                       // orari o giorni liberi cambiati a mano e non ancora salvati
  const zona = useMemo(() => (clienti ? qualeZona(clienti, filiale) : null), [clienti, filiale]);
  /* sempre l'ultimo valore, anche dentro un'attesa */
  const ora = useRef({}); ora.current = { clienti, settimana, zona, chi, lunedi };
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

  /* chi compra e chi no lo sa solo Andamento: se l'area è chiusa non si chiede, e quando si chiude si dimentica */
  useEffect(() => {
    let vivo = true; setAcquisti(undefined);
    const guarda = async (leggi) => {
      try {
        const s = await andamento.stato(); if (!vivo) return;
        if (!s?.aperta) { setAcquisti(null); setPorta(s); return; }
        setPorta(null); if (!leggi) return;
        const d = await andamento.numeri({ anno: null, zona: "", agente: s.vede_tutto ? chi : "" }, []), l = await andamento.suoiClienti(d, { anno: null, zona: "", agente: s.vede_tutto ? chi : "" });
        if (vivo) setAcquisti({ d, lista: conGruppo(l, d), diUno: !s.vede_tutto || !!chi });
      } catch { if (vivo && leggi) setAcquisti(null); }
    };
    guarda(true); const t = setInterval(() => guarda(false), 60_000);
    return () => { vivo = false; clearInterval(t); };
  }, [chi, letture]);
  /* codice → perché andarci. Vuota se in Andamento non ci sono ancora dati. */
  const gruppi = useMemo(() => (!acquisti ? acquisti : !clienti ? undefined : acquisti.d.anno ? perAcquisti(clienti, acquisti.lista, acquisti.d, acquisti.diUno) : new Map()), [acquisti, clienti]);

  /* ---------- la settimana ---------- */
  useEffect(() => {
    let vivo = true; setSettimana(null); setSporco(false); setAvviso(null); setExtra({}); passo.current += 1;
    api.giro(lunedi, chi).then((r) => {
      if (!vivo) return;
      const d = r.giro?.dati, z = ora.current.zona;
      setVisite(new Set((r.visite ?? []).map(chiave)));
      const giorni = giorniDi(lunedi, d); toccati.current = false;
      setSettimana({ di: `${chi}|${lunedi}|${giroLetture}`, giorni, salvati: giorni, versione: r.giro?.versione ?? 0, salvatoDa: r.giro?.salvato_da ?? null, opzioni: { ...SOLITO, ...(r.solito ?? {}), ...(d?.opzioni ?? {}) }, z });
    }, (e) => { if (vivo) setErrore(e.message); });
    return () => { vivo = false; };
  }, [chi, lunedi, giroLetture]);

  /* le altre settimane: chi ha già un giro che lo aspetta non si ripropone */
  useEffect(() => {
    if (!subito) return undefined;
    let vivo = true; setPiano(undefined); const primo = lunediDi(new Date()), qui = giornoIso(new Date());
    Promise.all(Array.from({ length: LONTANO + 1 }, async (_, i) => { const l = sposta(primo, 7 * i), r = await api.giro(l, chi); return [l, conta(giorniDi(l, r.giro?.dati), new Set((r.visite ?? []).map(chiave)), qui)]; }))
      .then((x) => { if (vivo) setPiano(new Map(x)); }, () => { if (vivo) setPiano(null); });
    return () => { vivo = false; };
  }, [subito, chi, giroLetture]);

  const perId = useMemo(() => new Map((clienti ?? []).map((c) => [c.id, c])), [clienti]);
  const partenza = useMemo(() => (zona ? settimana?.opzioni.partenza ?? partenzaSolita(filiale, zona) : null), [settimana, zona, filiale]);
  ora.current.partenza = partenza;

  /* ---------- i conti ---------- */
  const assicura = useCallback(async (da = null) => {
    const { clienti: l, zona: z, chi: c } = ora.current, p = da ?? ora.current.partenza; if (!l || !p) throw new Error("Aspetta che finisca di caricare.");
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
    const mio = ++passo.current; setErrore(null); setAvviso(null); setDisfa(null);
    metti((s) => ({ ...s, giorni: s.giorni.map((g, k) => (k in cambi ? { ...g, conti: true, tappe: cambi[k].map((id) => g.tappe.find((t) => t.officina === id) ?? { officina: id, ora: null }) } : g)) }));
    if (segna) setSporco(true);
    try {
      await assicura();
      const r = await Promise.all(Object.entries(cambi).map(async ([k, ids]) => [k, ids.length ? conPosto(conSenza(await strada.giornata({ tappe: ids, opzioni: delGiorno(ora.current.settimana.opzioni, ora.current.settimana.giorni[k]), ordina }), ids)) : VUOTO]));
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
  const altrove = useMemo(() => { const m = new Map(); for (const [l, x] of piano ?? []) if (l !== lunedi) for (const [id, data] of x.daFare) if (!m.has(id)) m.set(id, data); return m; }, [piano, lunedi]);
  /* di una settimana lontana conta com'è messo il cliente quel lunedì, non oggi */
  const allora = lunedi > oggi ? lunedi : oggi;
  const urgenze = useMemo(() => new Map((clienti ?? []).map((c) => { const p = gruppi?.get(c.codice); return [c.id, { gruppo: p?.gruppo ?? null, motivo: p?.motivo ?? null, altrove: altrove.get(c.id) ?? null, u: altrove.has(c.id) ? 0 : urgenza({ vista: c.vista, gruppo: p?.gruppo, peso: p?.peso }, allora) }]; })), [clienti, gruppi, altrove, allora]);
  ora.current.urgenze = urgenze; ora.current.gruppi = gruppi;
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
  const giornoLibero = (k, gira) => { toccati.current = true; metti((s) => ({ ...s, giorni: s.giorni.map((g, i) => (i === k ? { ...g, ...(gira ? {} : VUOTO), dalle: undefined, alle: undefined, gira } : g)) })); setSporco(true); };
  const cambiaOpzioni = async (opzioni) => {
    toccati.current = true; metti((s) => ({ ...s, opzioni })); setSporco(true);
    const p = opzioni.partenza ?? partenzaSolita(filiale, ora.current.zona); ora.current.partenza = p;
    const pieni = Object.fromEntries(ora.current.settimana.giorni.map((g, k) => [k, idDi(g)]).filter(([k, ids]) => ids.length && ora.current.settimana.giorni[k].data >= oggi));
    if (Object.keys(pieni).length) await applica(pieni);
  };
  /** Il giro suggerito. `fra`: i clienti fra cui scegliere; `quando`: per ogni giorno i suoi orari, oppure null se non si gira;
   *  `opzioni`: quanto si lavora; `daCapo`: via le visite che ci sono, altrimenti restano e si riempiono solo i posti liberi. */
  const prepara = async ({ fra, quando, opzioni, daCapo = false }) => {
    const l = inizia("Preparo la settimana…"), di = ora.current.settimana?.di; setErrore(null); setAvviso(null); setDisfa(null);
    try {
      await localizza(); await assicura(); if (ora.current.settimana?.di !== di) return false;
      const s = ora.current.settimana, o = { ...s.opzioni, ...opzioni }, prima = new Set(s.giorni.flatMap(idDi));
      /* non si toccano i giorni passati e quelli in cui una visita è già fatta */
      const fermo = (g) => g.data < oggi || g.tappe.some((t) => visite.has(`${t.officina}|${g.data}`));
      const giorni = s.giorni.map((g, k) => {
        if (fermo(g) || (!quando[k] && g.tappe.length && !daCapo)) return g;
        const pieno = daCapo ? { ...g, ...VUOTO, tardi: undefined } : g; return quando[k] ? { ...pieno, gira: true, dalle: undefined, alle: undefined, ...quando[k] } : { ...pieno, gira: false, dalle: undefined, alle: undefined };
      });
      const aperti = giorni.map((g, k) => (!fermo(g) && quando[k] ? idDi(g) : null)), gia = new Set(giorni.flatMap(idDi));
      const u = {}; for (const [id, x] of ora.current.urgenze) if (x.u > 0 && fra.has(id) && !gia.has(id)) u[id] = x.u;
      const r = await strada.settimana({ giorni: aperti, urgenze: u, opzioni: giorni.map((g) => delGiorno(o, g)) }); if (ora.current.settimana?.di !== di) return false;
      metti((x) => ({ ...x, opzioni: o, giorni: giorni.map((g, k) => (r[k] ? { ...g, tardi: undefined, ...(r[k].tappe.length ? conPosto(conSenza(r[k], idDi(g))) : VUOTO) } : g)) }));
      setSporco(true);
      const messi = ora.current.settimana.giorni.flatMap(idDi).filter((id) => !gia.has(id)), perche = SCOPI.map((q) => [nomeGruppo(q.id, ora.current.gruppi), messi.filter((id) => ora.current.urgenze.get(id)?.gruppo === q.id).length]).filter(([, n]) => n);
      if (!messi.length) setAvviso(gia.size ? "Non ho trovato altri clienti da aggiungere in questi giorni." : "In questi giorni non ci sta nessuna visita. Prova con più tempo o altre zone.");
      else setAvviso({ titolo: `${prima.size && !daCapo ? "Ho aggiunto" : "Ho scelto"} ${messi.length === 1 ? "un cliente" : `${messi.length} clienti`}`, perche });
      return true;
    } catch (e) { setErrore(e.message); return false; } finally { l.fine(); }
  };
  /** Via tutte le visite. Se di questa settimana non c'era ancora niente di salvato non resta niente da salvare. */
  const svuota = () => {
    setErrore(null); setAvviso(null); setDisfa(null); metti((s) => ({ ...s, giorni: s.giorni.map((g) => (g.data >= oggi ? { ...g, ...VUOTO, tardi: undefined } : g)) }));
    setSporco(toccati.current || ora.current.settimana.salvati.some((g) => g.data >= oggi && g.tappe.length > 0));
  };
  const segnaPiano = (lunedi, giorni) => setPiano((m) => m && new Map(m).set(lunedi, conta(giorni, visite, oggi)));

  const salva = async () => {
    const { settimana: s, partenza: p, lunedi: quale } = ora.current; setErrore(null); const l = inizia("Salvo…");
    try {
      const versione = await api.salvaGiro(quale, daScrivere({ opzioni: { ...s.opzioni, partenza: p }, giorni: s.giorni }), s.versione, ora.current.chi);
      segnaPiano(quale, s.giorni);
      if (ora.current.settimana?.di === s.di) { toccati.current = false; metti((x) => ({ ...x, versione, salvati: s.giorni })); setSporco(false); setDisfa(null); }
      return true;
    } catch (e) { setErrore(e.message); return false; } finally { l.fine(); }
  };

  /* ---------- quando un giorno salta ----------
     Un giro può finire in un'altra settimana: si leggono anche quelle dopo, si cambiano tutte insieme e si salva subito. */
  const partenzaDi = (o) => o.partenza ?? partenzaSolita(filiale, ora.current.zona);

  /** Le settimane da quella aperta in poi, con i giorni in fila. Ogni giorno sa che cosa resta da fare e se può ricevere visite. */
  const prossime = async (quante = 5) => {
    const { lunedi: l0, chi: c, settimana: s } = ora.current;
    const altre = await Promise.all(Array.from({ length: quante }, async (_, i) => {
      const lunedi = sposta(l0, 7 * (i + 1)), r = await api.giro(lunedi, c), d = r.giro?.dati;
      return { lunedi, versione: r.giro?.versione ?? 0, opzioni: d ? { ...SOLITO, ...(d.opzioni ?? {}) } : s.opzioni, fatte: new Set((r.visite ?? []).map(chiave)), tutti: giorniDi(lunedi, d) };
    }));
    const fila = [{ lunedi: l0, versione: s.versione, opzioni: s.opzioni, fatte: visite, tutti: s.giorni }, ...altre].map((w) => ({ ...w, opzioni: { ...w.opzioni, partenza: partenzaDi(w.opzioni) } }));
    for (const w of fila) {
      /* chi non è più un suo cliente non si può salvare: si toglie, e quel giorno si rifà */
      w.giorni = w.tutti.map((g) => { const tappe = g.tappe.filter((t) => perId.has(t.officina)); return tappe.length < g.tappe.length ? { ...g, tappe, rotto: true } : g; });
      const presto = daAdesso(w.opzioni);
      w.stato = w.giorni.map((g) => {
        const resta = idDi(g).filter((id) => !w.fatte.has(`${id}|${g.data}`)), iniziato = resta.length < g.tappe.length;
        return { data: g.data, resta, visite: resta.length, iniziato, festa: g.festa, gira: g.gira, buono: g.gira && !iniziato && (g.data > oggi || (g.data === oggi && !!presto && !presto.dalle)) };
      });
    }
    return fila;
  };
  /** Dove andrebbero i giri dei giorni `assenti`: { data del giro → giorno nuovo }. `come`: «avanti» o «coda». */
  const dove = (fila, assenti, come) => (come === "coda" ? inCoda : inAvanti)(fila.flatMap((w) => w.stato).map((x) => ({ ...x, assente: assenti.has(x.data) })));

  /** Salva più settimane, dall'ultima alla prima: se qualcosa va storto si rimette tutto com'era, e nessuna visita si perde. */
  const scrivi = async (lista) => {
    const fatte = [];
    try { for (const x of [...lista].reverse()) { x.versione = await api.salvaGiro(x.lunedi, daScrivere(x), x.versione, ora.current.chi); fatte.push(x); } } catch (e) {
      for (const x of fatte) await api.salvaGiro(x.lunedi, daScrivere(x.prima), x.versione, ora.current.chi).catch(() => {});
      throw e;
    }
    for (const x of lista) segnaPiano(x.lunedi, x.giorni);
    const qui = lista.find((x) => x.lunedi === ora.current.lunedi);
    if (qui) { toccati.current = false; metti((s) => ({ ...s, opzioni: qui.opzioni, giorni: qui.giorni, salvati: qui.giorni, versione: qui.versione })); setSporco(false); }
  };
  const calcola = async (w, g, ids, ordina = false) => {
    if (!ids.length) return { ...VUOTO, tardi: undefined };
    await localizza(); await assicura(w.opzioni.partenza);
    return { tardi: undefined, ...conPosto(conSenza(await strada.giornata({ tappe: ids, opzioni: delGiorno(w.opzioni, g), ordina }), ids)) };
  };
  const orariDi = (w, g) => { const o = delGiorno(w.opzioni, g), p = w.opzioni.partenza; return [o.parti, o.rientro, o.visita, o.pausa, o.pranzo, p.lat, p.lon].join("|"); };
  /** Cambia dei giorni e salva. `cambi`: data → { ids, gira, ordina, giro: il giorno da cui il giro arriva già fatto, pronto: già calcolato }. */
  const riscrivi = async (fila, cambi, testo) => {
    const lista = [];
    for (const w of fila) {
      if (!w.giorni.some((g) => cambi.has(g.data))) continue;
      const giorni = [];
      for (const g of w.giorni) {
        const c = cambi.get(g.data), { rotto, ...pulito } = g;
        if (!c) { giorni.push(rotto ? { ...pulito, ...(await calcola(w, g, idDi(g))) } : g); continue; }
        /* un giro che arriva intero in un giorno con gli stessi orari è già giusto: non serve rifare i conti */
        const da = c.giro, intero = da && !da.g.rotto && idDi(da.g).join() === c.ids.join() && da.g.tappe.every((t) => t.ora || t.lat == null) && orariDi(da.w, da.g) === orariDi(w, g);
        const { tappe, km, guida, fine, ritorno, linea, tardi } = intero ? da.g : c.pronto ?? (await calcola(w, g, c.ids, c.ordina));
        giorni.push({ ...pulito, ...(c.gira === false ? { gira: false, dalle: undefined, alle: undefined } : c.gira ? { gira: true } : {}), tappe, km, guida, fine, ritorno, linea, tardi });
      }
      lista.push({ lunedi: w.lunedi, versione: w.versione, opzioni: w.opzioni, giorni, prima: { opzioni: w.opzioni, giorni: w.giorni.map(({ rotto, ...g }) => (rotto ? { ...g, tappe: g.tappe } : g)) } });
    }
    await scrivi(lista); setAvviso(null); setDisfa({ testo, lista });
  };

  /** I giorni `assenti` saltano. `come`: «avanti», «coda», «dividi» (fra i posti liberi) o «cancella». */
  const nonPosso = async ({ fila: vista, assenti, come }) => {
    const l = inizia("Sistemo i giri…"); setErrore(null);
    try {
      let fila = vista;
      const di = (data) => { for (const w of fila) { const i = w.giorni.findIndex((g) => g.data === data); if (i >= 0) return { w, g: w.giorni[i], s: w.stato[i] }; } return null; };
      const saltano = fila.flatMap((w) => w.stato).filter((x) => assenti.has(x.data)), quante = saltano.reduce((a, x) => a + x.visite, 0), cambi = new Map();
      for (const x of saltano) cambi.set(x.data, { ids: idDi(di(x.data).g).filter((id) => !x.resta.includes(id)), ...(x.iniziato ? {} : { gira: false }) });
      const mese = (data) => data > sposta(ora.current.lunedi, 6), nome = (data) => giornoNumero(data, mese(data));
      let testo;
      if (come === "cancella") { const via = saltano.filter((x) => x.visite); testo = via.length === 1 ? `Ho cancellato il giro di ${nome(via[0].data)}.` : `Ho cancellato ${via.length} giri.`; }
      else if (come === "dividi") {
        const futuri = new Set(fila.flatMap((w) => w.stato).filter((x) => !assenti.has(x.data) && x.data >= oggi).flatMap((x) => x.resta)), tutte = saltano.flatMap((x) => x.resta), gia = tutte.filter((id) => futuri.has(id)).length;
        let resta = tutte.filter((id) => !futuri.has(id)); const dette = [];
        await localizza();
        const conPunto = (id) => ora.current.clienti.find((c) => c.id === id)?.lat != null; let senza = resta.filter((id) => !conPunto(id)); resta = resta.filter(conPunto);
        for (let i = 0; i < fila.length && (resta.length || senza.length); i += 1) {
          const w = fila[i], posti = w.stato.map((x) => (x.buono && !assenti.has(x.data) ? x.resta : null));
          if (posti.some(Boolean) && resta.length) {
            await assicura(w.opzioni.partenza);
            const r = await strada.settimana({ giorni: posti, urgenze: Object.fromEntries(resta.map((id) => [id, 100])), opzioni: w.giorni.map((g) => delGiorno(w.opzioni, g)) });
            r.forEach((d, k) => { const nuovi = d ? idDi(d).filter((id) => resta.includes(id)) : []; if (nuovi.length) { const pronto = { tardi: undefined, ...conPosto(conSenza(d, posti[k])) }; cambi.set(w.giorni[k].data, { ids: idDi(pronto), gira: true, pronto }); dette.push([w.giorni[k].data, nuovi.length]); resta = resta.filter((id) => !nuovi.includes(id)); } });
          }
          /* chi non ha un punto sulla mappa va dove c'è un posto, in fondo: l'indirizzo si sistema prima di partire */
          posti.forEach((p, k) => { if (!p || !senza.length) return; const data = w.giorni[k].data, ids = cambi.get(data)?.ids ?? p, n = Math.max(0, w.opzioni.quante - ids.length), suoi = senza.slice(0, n); if (!suoi.length) return; senza = senza.slice(suoi.length); cambi.set(data, { ids: [...ids, ...suoi], gira: true }); const q = dette.find(([x]) => x === data); if (q) q[1] += suoi.length; else dette.push([data, suoi.length]); });
          if (i === fila.length - 1 && (resta.length || senza.length) && fila.length <= LONTANO) fila = [...fila, ...(await prossime(LONTANO)).slice(fila.length)];
        }
        if (resta.length || senza.length) throw new Error("Nei prossimi tre mesi non c'è posto per tutte queste visite. Prova a metterle in coda.");
        dette.sort((a, b) => (a[0] < b[0] ? -1 : 1));
        testo = `Ho riprogrammato ${dette.length ? `${visiteDette(tutte.length - gia)}: ${dette.map(([data, n]) => `${n} ${nome(data)}`).join(", ")}.` : "le visite."}${gia ? ` ${gia === 1 ? "Una era già in un altro giro." : `${gia} erano già in un altro giro.`}` : ""}`;
      } else {
        let r = dove(fila, assenti, come);
        if ((r.restano.length || fila.at(-1).stato.some((x) => x.visite)) && fila.length <= LONTANO) { fila = await prossime(LONTANO); r = dove(fila, assenti, come); }
        if (r.restano.length) throw new Error("Nei prossimi tre mesi non trovo un giorno libero. Prova a riprogrammare le visite.");
        for (const { da, a } of r.mosse) { const x = di(da); cambi.set(a, { ids: x.s.resta, gira: true, giro: x }); }
        /* un giorno che ha ceduto il suo giro e non ne ha ricevuto un altro non esiste: ogni posto lasciato è subito ripreso */
        const u = r.mosse.at(-1); testo = r.mosse.length === 1 ? `Il giro di ${nome(u.da)} va a ${nome(u.a)}.` : `Ho spostato ${r.mosse.length} giri. L'ultimo arriva a ${nome(u.a)}.`;
      }
      if (!quante) return false;
      await riscrivi(fila, cambi, testo); return true;
    } catch (e) { setErrore(e.message); return false; } finally { l.fine(); }
  };

  /** I giorni in cui si può rimandare una visita, con i minuti di strada in più. */
  const postiPer = async (id, da) => {
    const fila = await prossime(2), esce = [];
    await localizza();
    for (const w of fila) {
      const giorni = w.stato.map((x) => (x.buono && x.data !== da && !x.resta.includes(id) ? x.resta : null)); if (!giorni.some(Boolean)) continue;
      await assicura(w.opzioni.partenza); const m = (await strada.inPiu({ giorni, chi: [id] }))[id]?.minuti;
      giorni.forEach((ids, k) => { if (ids) esce.push({ data: w.giorni[k].data, visite: ids.length, pieno: ids.length >= w.opzioni.quante, piu: m?.[k] ?? null, citta: ids.map((x) => perId.get(x)?.citta) }); });
    }
    return { fila, posti: esce };
  };
  /** Una visita sola passa a un altro giorno, anche di un'altra settimana. Senza `a` si toglie. */
  const rimanda = async ({ fila, id, da, a }) => {
    const l = inizia("Sistemo il giro…"); setErrore(null);
    try {
      const giorno = (data) => fila.flatMap((w) => w.giorni).find((g) => g.data === data), cambi = new Map([[da, { ids: idDi(giorno(da)).filter((x) => x !== id) }]]);
      if (a) cambi.set(a, { ids: [...idDi(giorno(a)), id], gira: true, ordina: true });
      const nome = perId.get(id)?.nome ?? "La visita"; await riscrivi(fila, cambi, a ? `${nome} passa a ${giornoNumero(a, a > sposta(ora.current.lunedi, 6))}.` : `${nome} non è più nel giro.`); return true;
    } catch (e) { setErrore(e.message); return false; } finally { l.fine(); }
  };
  const annulla = async () => {
    const d = disfa; if (!d) return false; const l = inizia("Rimetto com'era…"); setErrore(null);
    try {
      await scrivi(d.lista.map((x) => ({ lunedi: x.lunedi, versione: x.versione, ...x.prima, prima: { opzioni: x.opzioni, giorni: x.giorni } })));
      setDisfa(null); setAvviso("Ho rimesso tutto com'era.");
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
    mio: !chi, clienti, perId, zona, settimana, giorni, partenza, opzioni: settimana?.opzioni ?? SOLITO, errore, setErrore, lavoro: pronto ? lavoro : "Carico il giro…", sporco, avviso, setAvviso, disfa, visite, extra, urgenze, usati, piano, gruppi, porta, rileggiAcquisti: () => setLetture((x) => x + 1), oggi,
    vecchia: lunedi < lunediDi(new Date()), pronto, ricarica: () => { setErrore(null); setGiroLetture((x) => x + 1); },
    aggiungi: sePronto(aggiungi), togli: sePronto(togli), passaA: sePronto(passaA), muovi: sePronto(muovi), metteInOrdine: sePronto(metteInOrdine), giornoLibero: sePronto(giornoLibero), cambiaOpzioni: sePronto(cambiaOpzioni),
    prepara: sePronto(prepara), svuota: sePronto(svuota), salva: sePronto(salva), visita, indirizzoCambiato: sePronto(indirizzoCambiato), prossime: sePronto(prossime), dove, nonPosso: sePronto(nonPosso), postiPer: sePronto(postiPer), rimanda: sePronto(rimanda), annulla: sePronto(annulla), conClienti: !!clienti && clientiDi === `${chi}|${giroLetture}`, meta: (id) => metaGoogle(perId.get(id) ?? {}),
  };
}
