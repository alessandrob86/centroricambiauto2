import React from "react";
import { Icon } from "../../components/Icon.jsx";
import * as api from "./api.js";
import * as strada from "./strada.js";
import { bello, viaBella, RIQUADRI } from "./zone.js";

const { useState, useEffect, useRef, useCallback } = React;

/* ============================================================
   L'INDIRIZZO DI UN CLIENTE — quello dell'anagrafica, le altre sedi, o uno nuovo.
   Il segno sta fermo in mezzo: si sposta la mappa sotto finché è sul posto giusto.
   L'anagrafica non si tocca: qui si decide solo dove va il giro.
   ============================================================ */

const vicino = (a, b) => a && b && Math.abs(a.lat - b.lat) < 4e-5 && Math.abs(a.lon - b.lon) < 4e-5;
const chiave = (s) => s.id ?? "anagrafica";
const ZOOM = { civico: 17, persona: 17, via: 15.5, paese: 13.5, no: 11 };

export default function Sede({ cliente, zona, partenza, telefono, prossimo, onProssimo, onChiudi, onCambiato }) {
  const [sedi, setSedi] = useState(null), [scelta, setScelta] = useState(null), [nuova, setNuova] = useState(null);
  const [errore, setErrore] = useState(null), [occupato, setOccupato] = useState(null), [fatto, setFatto] = useState(false), [togli, setTogli] = useState(false);
  const [centro, setCentro] = useState(null), [mossa, setMossa] = useState(false);      // dove sta il segno adesso, e se l'ha messo una persona
  const [mappa, setMappa] = useState("carico");
  const nodo = useRef(null), carta = useRef(null), modulo = useRef(null), dialogo = useRef(null), chiudi = useRef(onChiudi); chiudi.current = onChiudi;

  const leggi = useCallback(async (quale) => {
    const l = (await api.sedi(cliente.id)).map((s) => ({ ...s, citta: bello(s.citta), via: viaBella(s.via), ...(s.anagrafica && s.lat == null && cliente.lat != null && !cliente.nome_sede ? { lat: cliente.lat, lon: cliente.lon, preciso: cliente.preciso } : {}) }));
    setSedi(l); setScelta(quale ?? chiave(l.find((s) => s.usato) ?? l[0])); return l;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- il cliente non cambia finché la finestra è aperta
  }, [cliente.id]);
  useEffect(() => { leggi().catch((e) => setErrore(e.message)); }, [leggi]);

  useEffect(() => {
    const prima = document.activeElement, scorre = document.body.style.overflow; document.body.style.overflow = "hidden"; dialogo.current?.focus();
    const tasto = (e) => {
      if (e.key === "Escape") { chiudi.current(); return; }
      if (e.key !== "Tab") return;
      const f = [...dialogo.current.querySelectorAll("button, input, a[href], canvas[tabindex]")].filter((x) => !x.disabled && x.offsetParent);
      if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === dialogo.current)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener("keydown", tasto);
    return () => { document.removeEventListener("keydown", tasto); document.body.style.overflow = scorre; prima?.focus?.(); };
  }, []);

  const s = sedi?.find((x) => chiave(x) === scelta) ?? null;
  const vola = useCallback((p, zoom) => {
    setCentro({ lat: p.lat, lon: p.lon });
    const c = carta.current; if (!c) return;
    c.easeTo({ center: [p.lon, p.lat], zoom, duration: modulo.current.fermo() ? 0 : 650, essential: true });
  }, []);

  /* la mappa si apre quando si sa dove guardare */
  const primo = useRef(null);
  useEffect(() => {
    if (!sedi || primo.current) return undefined;
    const q = sedi.find((x) => chiave(x) === scelta), p = q?.lat != null ? q : partenza; primo.current = true; if (q?.lat != null) setCentro({ lat: q.lat, lon: q.lon });
    let spenta = false;
    import("./mappa.js").then(async (m) => {
      modulo.current = m; const c = await m.creaMappa(nodo.current, { piccola: telefono, centro: p, zoom: q?.lat != null ? ZOOM[q.preciso] ?? 15 : 10 });
      if (spenta) { c.remove(); return; }
      const u = new ResizeObserver(() => c.resize()); u.observe(nodo.current);
      /* solo quello che muove una persona: gli spostamenti fatti dal programma non contano */
      c.on("moveend", (e) => { if (!e.originalEvent) return; const x = c.getCenter(); setCentro({ lat: x.lat, lon: x.lng }); setMossa(true); setFatto(false); });
      carta.current = c; setMappa("pronta");
    }).catch(() => { if (!spenta) setMappa("guasta"); });
    return () => { spenta = true; carta.current?.remove(); carta.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- si apre una volta sola
  }, [!!sedi]);

  /* le altre sedi restano sulla mappa, piccole */
  useEffect(() => {
    if (mappa !== "pronta" || !sedi) return undefined;
    const l = sedi.filter((x) => x.lat != null && (nuova || chiave(x) !== scelta)).map((x) => {
      const e = document.createElement("button"); e.type = "button"; e.className = "rv-altra-sede"; e.setAttribute("aria-label", [x.nome, x.via].filter(Boolean).join(", ")); e.onclick = () => scegli(x);
      return new modulo.current.Marker({ element: e }).setLngLat([x.lon, x.lat]).addTo(carta.current);
    });
    return () => { for (const x of l) x.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `scegli` cambia a ogni disegno
  }, [mappa, sedi, scelta, !!nuova]);

  function scegli(x) { setNuova(null); setScelta(chiave(x)); setMossa(false); setFatto(false); setErrore(null); setTogli(false); if (x.lat != null) vola(x, ZOOM[x.preciso] ?? 15); else setCentro(null); }

  const conferma = async () => {
    setOccupato("conferma"); setErrore(null);
    try {
      /* se il segno non è stato spostato si rimanda il punto com'era, senza arrotondarlo */
      const p = mossa || s.lat == null ? centro : s;
      const id = await api.confermaSede(cliente.id, s.id, p.lat, p.lon); await leggi(id); setMossa(false); setFatto(true); await onCambiato();
    } catch (e) { setErrore(e.message); } finally { setOccupato(null); }
  };
  const salvaNuova = async (e) => {
    e.preventDefault(); if (!nuova.via.trim() || !nuova.citta.trim()) { setErrore("Scrivi la via e il comune."); return; }
    if (!nuova.trovato && !mossa) { setErrore("Metti prima il segno sul posto giusto: sposta la mappa, o usa «Sono qui davanti adesso»."); return; }
    setOccupato("nuova"); setErrore(null);
    try { const id = await api.nuovaSede(cliente.id, { nome: nuova.nome.trim(), via: nuova.via.trim(), citta: bello(nuova.citta), provincia: nuova.provincia, ...centro }); setNuova(null); await leggi(id); setMossa(false); setFatto(true); await onCambiato(); } catch (x) { setErrore(x.message); } finally { setOccupato(null); }
  };
  const viaSede = async () => { setOccupato("togli"); setErrore(null); try { await api.togliSede(s.id); setTogli(false); const l = await leggi(); const q = l.find((x) => x.usato) ?? l[0]; if (q.lat != null) vola(q, ZOOM[q.preciso] ?? 15); await onCambiato(); } catch (x) { setErrore(x.message); } finally { setOccupato(null); } };

  /* mentre scrive la via il segno ci va da solo: la cerca il programma, sul posto */
  const cercata = nuova ? `${nuova.via.trim()}|${nuova.citta.trim()}` : null, ultima = useRef(null);
  useEffect(() => {
    if (!nuova || nuova.via.trim().length < 5 || nuova.citta.trim().length < 3 || ultima.current === cercata) return undefined;
    const t = setTimeout(async () => {
      ultima.current = cercata;
      try {
        await strada.serveIndirizzi(zona); const [r] = await strada.trova([{ id: "n", via: nuova.via, citta: nuova.citta, provincia: nuova.provincia }]);
        if (ultima.current !== cercata || r.lat == null) return;
        if (!nuova.qui) { setMossa(false); vola(r, ZOOM[r.preciso]); }
        setNuova((n) => n && { ...n, trovato: r.preciso === "paese" ? null : r.trovato, preciso: r.preciso });
      } catch { /* si mette il segno a mano */ }
    }, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- conta quello che ha scritto
  }, [cercata]);

  const quiDavanti = () => {
    if (!navigator.geolocation) { setErrore("Questo telefono non dice dove si trova."); return; }
    setOccupato("qui"); setErrore(null);
    navigator.geolocation.getCurrentPosition((p) => {
      setOccupato(null); const q = { lat: p.coords.latitude, lon: p.coords.longitude }, r = RIQUADRI[zona];
      setMossa(true); setFatto(false); if (nuova) setNuova({ ...nuova, qui: true }); vola(q, 17.5);
      if (p.coords.accuracy > 80 || (r && (q.lat < r[0] || q.lat > r[2] || q.lon < r[1] || q.lon > r[3]))) setErrore("La posizione del telefono è poco precisa: controlla che il segno sia sul posto giusto.");
    }, (e) => { setOccupato(null); setErrore(e.code === 1 ? "Il telefono non ci lascia vedere dove sei. Permetti la posizione a questo sito e riprova." : "Non riesco a sapere dove sei. Riprova all'aperto, o sposta la mappa sotto il segno."); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });
  };

  const altri = (sedi?.length ?? 1) - 1, spostato = mossa && s?.lat != null && !vicino(centro, s);
  const suggerimento = nuova ? (nuova.trovato && !mossa ? `Trovata: ${nuova.trovato}` : "Sposta la mappa sotto il segno") : !s ? null : s.lat == null && !mossa ? "Non so dov'è: sposta la mappa sotto il segno" : s.preciso === "paese" && !mossa ? "Ho trovato solo il paese: sposta la mappa sotto il segno" : s.preciso === "via" && !mossa ? "Non sono sicuro del punto esatto: metti il segno sul posto giusto" : "Se non è qui, sposta la mappa sotto il segno";
  return (
    <div className="rv-velo" onMouseDown={(e) => { if (e.target === e.currentTarget && !telefono) onChiudi(); }}>
      <section ref={dialogo} tabIndex={-1} className="rv-sede-finestra" role="dialog" aria-modal="true" aria-label={`Indirizzo di ${cliente.nome}`}>
        <header><button type="button" onClick={() => (nuova ? scegli(s ?? sedi[0]) : onChiudi())} aria-label={nuova ? "Indietro" : "Torna al giro"}><Icon name="chevron-left" size={22} /></button><h2>{cliente.nome}</h2></header>
        <div className="rv-sede-mappa">
          <div ref={nodo} />
          {mappa === "pronta" && <svg className="rv-segno" width="58" height="58" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-8 12.5-8 12.5S4 15 4 10a8 8 0 0 1 16 0Z" fill="#bd3432" stroke="#fff" strokeWidth="1.5" /><circle cx="12" cy="10" r="3" fill="#fff" /></svg>}
          {mappa === "pronta" && suggerimento && <p>{suggerimento}</p>}
          {mappa === "guasta" && <p className="ferma">La mappa non si carica. Controlla la connessione e riapri.</p>}
        </div>
        {nuova ? (
          <form onSubmit={salvaNuova}>
            <div className="corpo">
              <h3>Indirizzo nuovo</h3>
              <button type="button" className="rv-btn grande" onClick={quiDavanti} disabled={occupato === "qui"}><Icon name="locate" size={20} /> {occupato === "qui" ? "Cerco dove sei…" : "Sono qui davanti adesso"}</button>
              <div className="rv-modulo">
                <label>Via e numero<input className="rv-campo" value={nuova.via} autoComplete="off" onChange={(e) => setNuova({ ...nuova, via: e.target.value, trovato: null })} /></label>
                <div className="due"><label>Comune<input className="rv-campo" value={nuova.citta} autoComplete="off" onChange={(e) => setNuova({ ...nuova, citta: e.target.value, trovato: null })} /></label>
                  <label>Che cos'è<input className="rv-campo" value={nuova.nome} maxLength={60} placeholder="es. magazzino" autoComplete="off" onChange={(e) => setNuova({ ...nuova, nome: e.target.value })} /></label></div>
              </div>
              {errore && <p className="rv-errore" role="alert"><Icon name="alert-circle" size={16} /> <span>{errore}</span></p>}
            </div>
            <footer><button type="submit" className="rv-btn oro grande" disabled={!!occupato || !centro}>{occupato === "nuova" ? "Salvo…" : "Salva per questo cliente"}</button></footer>
          </form>
        ) : (
          <div className="parte">
            <div className="corpo">
              <h3>{altri > 0 ? "Qual è l'indirizzo giusto?" : "L'indirizzo è giusto?"}</h3>
              {!sedi && !errore && <p role="status">Un momento…</p>}
              <div role="radiogroup" aria-label="Indirizzi di questo cliente" className="rv-sedi">
                {sedi?.map((x) => { const su = chiave(x) === scelta; return (
                  <button key={chiave(x)} type="button" role="radio" aria-checked={su} className={su ? "su" : ""} onClick={() => scegli(x)}>
                    <i /><span><b>{x.via || "Senza via"}</b><small>{[x.citta, x.anagrafica ? "dall'anagrafica" : x.nome ?? "aggiunto", x.controllato_il && "controllato"].filter(Boolean).join(" · ")}</small></span>
                  </button>
                ); })}
                {sedi && <button type="button" className="nuovo" onClick={() => { setNuova({ via: "", citta: cliente.citta ?? "", provincia: cliente.provincia, nome: "", trovato: null }); setMossa(false); setFatto(false); setErrore(null); }}><Icon name="plus" size={20} /> {altri > 0 ? "Nessuno di questi: lo scrivo io" : "È sbagliato: lo scrivo io"}</button>}
              </div>
              {telefono && s && <button type="button" className="rv-btn" onClick={quiDavanti} disabled={occupato === "qui"}><Icon name="locate" size={18} /> {occupato === "qui" ? "Cerco dove sei…" : "Sono qui davanti: metti il segno"}</button>}
              {s && !s.anagrafica && (togli ? <p className="rv-sicuro">Tolgo questo indirizzo? <button type="button" disabled={!!occupato} onClick={viaSede}>Sì</button><button type="button" onClick={() => setTogli(false)}>No</button></p> : <button type="button" className="rv-testo" onClick={() => setTogli(true)}>Togli questo indirizzo</button>)}
              {errore && <p className="rv-errore" role="alert"><Icon name="alert-circle" size={16} /> <span>{errore}</span></p>}
            </div>
            <footer>
              {fatto ? (
                <><p className="rv-fatto" role="status"><Icon name="check" size={20} strokeWidth={3} /> Controllato. Il giro usa questo indirizzo.</p>{prossimo ? <button type="button" className="rv-btn oro grande" onClick={() => onProssimo(prossimo)}>Controlla il prossimo</button> : <button type="button" className="rv-btn grande" onClick={onChiudi}>Torna al giro</button>}</>
              ) : <button type="button" className="rv-btn oro grande" disabled={!s || !!occupato || !centro} onClick={conferma}>{occupato === "conferma" ? "Salvo…" : spostato ? "Sì, è dove ho messo il segno" : "Sì, è qui"}</button>}
            </footer>
          </div>
        )}
      </section>
    </div>
  );
}
