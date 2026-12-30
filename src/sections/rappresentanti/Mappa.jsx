import React from "react";
import { createPortal } from "react-dom";
import { leggiLinea } from "./strade.js";
import { corto } from "./parole.js";

const { useState, useEffect, useRef } = React;

/* La mappa grande del giro: la strada d'oro, le tappe col numero, chi si potrebbe aggiungere. */
const el = (classe, testo, nome, premi) => {
  const b = document.createElement("button"); b.type = "button"; b.className = classe; b.setAttribute("aria-label", nome); b.title = nome;
  const s = document.createElement("span"); s.textContent = testo; b.append(s); b.addEventListener("click", (e) => { e.stopPropagation(); premi(); }); return b;
};
const riga = (linea) => leggiLinea(linea).map(([a, b]) => [b / 1e5, a / 1e5]);

export default function Mappa({ giorni, sel, partenza, perId, suggeriti, fatte, scheda, onTappa, onSuggerito, onGiorno, onChiudi, contenuto, margine }) {
  const nodo = useRef(null), carta = useRef(null), modulo = useRef(null), segni = useRef([]), punti = useRef([]), popup = useRef(null);
  const [pronta, setPronta] = useState(false), [guasta, setGuasta] = useState(false);
  const [casella] = useState(() => Object.assign(document.createElement("div"), { className: "rv-fumetto" }));
  const f = useRef({}); f.current = { onTappa, onSuggerito, onGiorno, onChiudi, margine };
  const inizio = useRef(partenza);

  useEffect(() => {
    let spenta = false, misura = null;
    import("./mappa.js").then(async (m) => {
      if (spenta) return; modulo.current = m;
      const c = await m.creaMappa(nodo.current, { scura: true, centro: inizio.current, zoom: 10 });
      if (spenta) { c.remove(); return; }
      c.addSource("giro", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      const sotto = m.sopraLeStrade(c);
      c.addLayer({ id: "giro-orlo", type: "line", source: "giro", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#1b2120", "line-width": ["get", "orlo"] } }, sotto);
      c.addLayer({ id: "giro", type: "line", source: "giro", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#fdc543", "line-width": ["get", "largo"] } }, sotto);
      c.on("click", () => f.current.onChiudi());
      misura = new ResizeObserver(() => c.resize()); misura.observe(nodo.current);
      carta.current = c; setPronta(true);
    }).catch(() => { if (!spenta) setGuasta(true); });
    return () => { spenta = true; misura?.disconnect(); carta.current?.remove(); carta.current = null; };
  }, []);

  /* la strada e le tappe */
  const chiave = JSON.stringify([sel, giorni.map((g) => [g.linea, g.tappe.map((t) => t.officina)]), partenza, [...fatte]]);
  useEffect(() => {
    if (!pronta) return;
    const c = carta.current, m = modulo.current, quali = giorni.map((g, k) => ({ g, k })).filter(({ g, k }) => g.linea && (sel == null || k === sel));
    c.getSource("giro").setData({ type: "FeatureCollection", features: quali.map(({ g }) => ({ type: "Feature", properties: sel == null ? { largo: 4, orlo: 7 } : { largo: 6, orlo: 11 }, geometry: { type: "LineString", coordinates: riga(g.linea) } })) });
    for (const s of segni.current) s.remove(); segni.current = [];
    const metti = (e, lon, lat, z) => { e.style.zIndex = z; segni.current.push(new m.Marker({ element: e }).setLngLat([lon, lat]).addTo(c)); };
    if (partenza) metti(el("rv-sede", "", `Partenza: ${partenza.nome}`, () => {}), partenza.lon, partenza.lat, 3);
    for (const { g, k } of quali) g.tappe.forEach((t, i) => {
      const p = perId.get(t.officina); if (p?.lat == null) return;
      const fatta = fatte.has(`${t.officina}|${g.data}`);
      if (sel == null) metti(el("rv-tappa piccola", "", `${corto(g.data)}: ${p.nome}`, () => f.current.onGiorno(k)), p.lon, p.lat, 4);
      else metti(el(`rv-tappa${fatta ? " fatta" : ""}`, String(i + 1), `${i + 1}. ${p.nome}`, () => f.current.onTappa(t.officina)), p.lon, p.lat, 5);
    });
    if (sel == null) for (const { g, k } of quali) {   // il nome del giorno sul punto più lontano dalla partenza
      const l = riga(g.linea), p = l.reduce((a, b) => (Math.hypot(b[0] - partenza.lon, b[1] - partenza.lat) > Math.hypot(a[0] - partenza.lon, a[1] - partenza.lat) ? b : a), l[0]);
      metti(el("rv-giorno", corto(g.data), `Apri ${corto(g.data)}`, () => f.current.onGiorno(k)), p[0], p[1], 6);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `chiave` dice quando cambia qualcosa
  }, [pronta, chiave, perId]);

  /* si inquadra quando cambia il giorno, o le tappe di quel giorno */
  const quadro = JSON.stringify([sel, (sel == null ? giorni : [giorni[sel]]).map((g) => g?.linea), partenza]);
  useEffect(() => {
    if (!pronta || !partenza) return;
    const c = carta.current, m = modulo.current, b = new m.LngLatBounds([partenza.lon, partenza.lat], [partenza.lon, partenza.lat]);
    let n = 0; giorni.forEach((g, k) => { if (g.linea && (sel == null || k === sel)) for (const p of riga(g.linea)) { b.extend(p); n += 1; } });
    if (!n) for (const s of suggeriti.slice(0, 40)) { b.extend([s.lon, s.lat]); n += 1; }
    if (n) c.fitBounds(b, { padding: f.current.margine, maxZoom: 14, duration: m.fermo() ? 0 : 900, essential: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `quadro` dice quando
  }, [pronta, quadro, !suggeriti.length]);

  /* chi si potrebbe aggiungere */
  useEffect(() => {
    if (!pronta) return undefined;
    const c = carta.current, m = modulo.current;
    punti.current = suggeriti.map((s) => { const e = el(`rv-punto ${s.tipo}`, "", s.nome, () => f.current.onSuggerito(s.id)); e.style.zIndex = s.tipo === "tempo" ? 1 : 2; return new m.Marker({ element: e }).setLngLat([s.lon, s.lat]).addTo(c); });
    return () => { for (const s of punti.current) s.remove(); punti.current = []; };
  }, [pronta, suggeriti]);

  /* la scheda del cliente toccato, attaccata al suo punto */
  const dovE = scheda && perId.get(scheda);
  useEffect(() => {
    if (!pronta || dovE?.lat == null) return undefined;
    const c = carta.current, m = modulo.current, g = f.current.margine;
    popup.current = new m.Popup({ closeButton: false, closeOnClick: false, maxWidth: "none", offset: 20, className: "rv-scheda-mappa", padding: { left: g.left - 10, top: 70, right: 10, bottom: 10 } }).setLngLat([dovE.lon, dovE.lat]).setDOMContent(casella).addTo(c);
    const p = c.project([dovE.lon, dovE.lat]), w = nodo.current.clientWidth, h = nodo.current.clientHeight;
    if (p.x < g.left - 30 || p.x > w - 30 || p.y < 30 || p.y > h - 30) c.easeTo({ center: [dovE.lon, dovE.lat], padding: { left: g.left, top: 0, right: 0, bottom: 0 }, zoom: Math.max(c.getZoom(), 11), duration: m.fermo() ? 0 : 700 });
    return () => { popup.current?.remove(); popup.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cambia col cliente o col suo punto
  }, [pronta, scheda, dovE?.lat, dovE?.lon, casella]);

  return (
    <>
      <div ref={nodo} className="rv-mappa" aria-label="Mappa del giro" />
      {guasta && <p className="rv-mappa-guasta">La mappa non si carica. Il giro qui accanto funziona lo stesso.</p>}
      {scheda && createPortal(contenuto, casella)}
    </>
  );
}
