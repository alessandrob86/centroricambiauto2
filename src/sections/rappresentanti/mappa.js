/* Lo sfondo delle mappe di «Rappresentanti»: OpenFreeMap, come la pagina delle sedi (gratuito, senza chiave).
   Scuro coi colori del marchio per il giro, chiaro per controllare un indirizzo. Si carica a parte: MapLibre pesa. */
import "maplibre-gl/dist/maplibre-gl.css";
import { Map as Carta, Marker, Popup, LngLatBounds, NavigationControl, setWorkerUrl } from "maplibre-gl";
import indirizzoLavoratore from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";

setWorkerUrl(indirizzoLavoratore);
export { Marker, Popup, LngLatBounds };

const IN_ITALIANO = ["coalesce", ["get", "name:it"], ["get", "name:latin"], ["get", "name"]];
const SCURI = {
  background: { "background-color": "#1f2524" }, water: { "fill-color": "#152228" }, waterway: { "line-color": "#22363f" },
  landuse_residential: { "fill-color": "#2a3230", "fill-opacity": .75 }, landuse_park: { "fill-color": "#212a27" }, building: { "fill-color": "#2a3230", "fill-outline-color": "#343d3a" },
  highway_minor: { "line-color": "#39423f" }, highway_path: { "line-color": "#2d3533" }, highway_major_casing: { "line-color": "#1b2120" }, highway_major_inner: { "line-color": "#525d59" }, highway_major_subtle: { "line-color": "#434d49" },
  highway_motorway_casing: { "line-color": "#1b2120" }, highway_motorway_inner: { "line-color": "#6d7975" }, highway_motorway_subtle: { "line-color": "#56615d" },
};
/* La mappa chiara serve a riconoscere un posto: strade ben staccate dal fondo, case visibili e numeri civici. */
const CHIARI = {
  background: { "background-color": "#e6ebe9" }, landuse_residential: { "fill-color": "#e6ebe9" }, park: { "fill-color": "#d5e0d8" }, landcover_wood: { "fill-color": "#d3ddd6" }, water: { "fill-color": "#b3cbd0" }, waterway: { "line-color": "#b3cbd0" }, building: { "fill-color": "#cbd3cf", "fill-outline-color": "#b7c1bc" },
  highway_minor: { "line-color": "#ffffff", "line-opacity": 1 }, highway_path: { "line-color": "#f6f8f7" }, highway_major_casing: { "line-color": "#aab4af" }, highway_motorway_casing: { "line-color": "#aab4af" }, highway_motorway_bridge_casing: { "line-color": "#aab4af" }, highway_major_subtle: { "line-color": "#ffffff" },
  "highway-name-minor": { "text-color": "#3d4643", "text-halo-color": "#ffffff", "text-halo-width": 1.4 }, "highway-name-major": { "text-color": "#272d2b", "text-halo-color": "#ffffff", "text-halo-width": 1.4 },
};
const NUMERI = { id: "numeri-civici", type: "symbol", source: "openmaptiles", "source-layer": "housenumber", minzoom: 16.3, layout: { "text-field": ["get", "housenumber"], "text-font": ["Noto Sans Regular"], "text-size": 12, "text-padding": 3 }, paint: { "text-color": "#4b5350", "text-halo-color": "#ffffff", "text-halo-width": 1.2 } };
const TOGLI = /^(railway|landcover_wood|landcover_glacier|landcover_ice|road_oneway|aeroway|boundary_country|place_state|place_country)/;

async function stile(scura) {
  const r = await fetch(`https://tiles.openfreemap.org/styles/${scura ? "dark" : "positron"}`);
  if (!r.ok) throw new Error("La mappa non si carica.");
  const s = await r.json();
  s.layers = s.layers.filter((l) => !scura || !TOGLI.test(l.id));
  for (const l of s.layers) {
    if (l.layout?.["text-field"] && JSON.stringify(l.layout["text-field"]).includes("name")) l.layout["text-field"] = IN_ITALIANO;
    if (!scura) { if (CHIARI[l.id]) l.paint = { ...l.paint, ...CHIARI[l.id] }; if (/^highway-name/.test(l.id)) l.layout["text-size"] = 13; continue; }
    if (SCURI[l.id]) l.paint = { ...l.paint, ...SCURI[l.id] };
    if (/^place_/.test(l.id)) l.layout = { ...l.layout, "text-transform": "none", "text-letter-spacing": 0, "text-size": /city/.test(l.id) ? 18 : /town/.test(l.id) ? 15 : /village/.test(l.id) ? 14 : 13 };
    if (/^place_/.test(l.id)) l.paint = { ...l.paint, "text-color": /city|town/.test(l.id) ? "#e2e7e4" : "#aeb8b3", "text-halo-color": "#1b2120", "text-halo-width": 1.4, "text-halo-blur": 0 };
    if (/^highway_name/.test(l.id)) l.paint = { ...l.paint, "text-color": "#8f9a95", "text-halo-color": "#1b2120", "text-halo-width": 1.2 };
  }
  if (!scura) {
    /* un bordo sotto le vie piccole, che nello stile di partenza non c'è */
    const i = s.layers.findIndex((l) => l.id === "highway_minor"), v = s.layers[i];
    if (v) s.layers.splice(i, 0, { ...v, id: "vie-orlo", minzoom: 13, layout: { ...v.layout }, paint: { "line-color": "#aab4af", "line-width": ["interpolate", ["exponential", 1.55], ["zoom"], 13, 2.6, 16, 9, 20, 26] } });
    if (v) v.paint = { ...v.paint, "line-width": ["interpolate", ["exponential", 1.55], ["zoom"], 13, 1.6, 16, 7, 20, 23] };
    s.layers.push(NUMERI);
  }
  return s;
}

export async function creaMappa(nodo, { scura = false, centro, zoom = 10, piccola = false }) {
  const carta = new Carta({ container: nodo, style: await stile(scura), center: [centro.lon, centro.lat], zoom, maxZoom: 18, minZoom: 5, dragRotate: false, pitchWithRotate: false, touchPitch: false, fadeDuration: 150,
    attributionControl: { compact: true },
    locale: { "NavigationControl.ZoomIn": "Avvicina", "NavigationControl.ZoomOut": "Allontana", "AttributionControl.ToggleAttribution": "Da dove viene la mappa", "Map.Title": "Mappa", "Popup.Close": "Chiudi", "Marker.Title": "Segno sulla mappa" } });
  carta.touchZoomRotate.disableRotation(); carta.keyboard.disableRotation();
  carta.addControl(new NavigationControl({ showCompass: false }), "bottom-right");
  await new Promise((r) => { if (carta.isStyleLoaded()) r(); else carta.once("load", r); });
  /* sul telefono la scritta di chi fa la mappa si riduce alla «i»: aperta coprirebbe mezza mappa */
  if (piccola) { const a = nodo.querySelector(".maplibregl-ctrl-attrib"); a?.classList.remove("maplibregl-compact-show"); a?.removeAttribute("open"); }
  return carta;
}
/** Il primo strato sopra le strade: lì sotto si disegna il giro, e i nomi dei paesi restano leggibili. */
export function sopraLeStrade(carta) { const l = carta.getStyle().layers; let u = -1; l.forEach((x, i) => { if (x.type !== "symbol") u = i; }); return l[u + 1]?.id; }
export const fermo = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
