import React from "react";
import { Button } from "../../components/ds/Button.jsx";
import { Magnetic } from "../../components/shared.jsx";
import { useScena, useFermo, sveglia, rampa, spezzata, mescola, stringi } from "./motore.js";
import { caricatore, MISURE, primo, quello } from "./fotogrammi.js";
import tracce from "./tracce.json";
import candela from "../../assets/home/davanti/candela.webp";
import pistone from "../../assets/home/davanti/pistone.webp";
import cifra from "../../assets/logos/cra35-cifra-scuro.svg?raw";
import locandina from "../../assets/home/magazzino.webp";
import video from "../../assets/home/magazzino.mp4";
import videoTelefono from "../../assets/home/magazzino-telefono.mp4";

/* ============================================================
   L'apertura. La ruota prende il posto dell'ingranaggio del marchio e il
   triangolo rosso le punta al mozzo. Scorrendo si smonta, si allontana e
   intorno arriva tutto il resto dell'auto; poi si guarda da vicino, si
   attraversa la gomma e si entra nel magazzino vero.
   ============================================================ */

/* quanta strada → quale fotogramma. I tratti piatti sono le soste di lettura. */
const REGIA = [[0, 0], [0.05, 5], [0.29, 49], [0.40, 55], [0.485, 69], [0.56, 72], [0.645, 83], [0.70, 86], [0.80, 101], [0.845, 104], [0.95, 119], [1, 119]];
const PEZZI = [
  { id: "gomma", nome: "Pneumatici" }, { id: "disco", nome: "Dischi freno" }, { id: "pinza", nome: "Pinze e pastiglie" },
  { id: "cuscinetto", nome: "Cuscinetti" }, { id: "ammortizzatore", nome: "Ammortizzatori" },
];
/* Le famiglie di ricambi, disegnate con team/strumenti/home-3d/famiglie.py. Escono dalla ruota e si
   mettono intorno: `largo` e `alto` dicono dove, in parti dello schermo. In largo la colonna di sinistra
   finisce sopra il testo, quella di destra arriva in fondo; in alto stanno tutte sopra il testo. */
const IMMAGINI = import.meta.glob("../../assets/home/famiglie/*.webp", { eager: true, query: "?url", import: "default" });
const FAMIGLIE = [
  { id: "carrozzeria", nome: "Carrozzeria", largo: [0.085, 0.235], alto: [0.18, 0.125], turno: 0, giro: -50 },
  { id: "marmitte", nome: "Marmitte", largo: [0.9, 0.145], alto: [0.82, 0.875], turno: 1, giro: 70 },
  { id: "filtri", nome: "Filtri", largo: [0.245, 0.265], alto: [0.82, 0.125], turno: 2, giro: -80 },
  { id: "bauli", nome: "Bauli e portapacchi", largo: [0.742, 0.18], alto: [0.5, 0.875], turno: 3, giro: 40 },
  { id: "parabrezza", nome: "Parabrezza", largo: [0.085, 0.735], alto: [0.5, 0.125], turno: 4, giro: 60 },
  { id: "lubrificanti", nome: "Lubrificanti", largo: [0.9, 0.467], alto: [0.18, 0.375], turno: 5, giro: -60 },
  { id: "distribuzione", nome: "Distribuzione", largo: [0.245, 0.765], alto: [0.18, 0.625], turno: 6, giro: 90 },
  { id: "sospensioni", nome: "Sospensioni", largo: [0.742, 0.513], alto: [0.82, 0.375], turno: 7, giro: -70 },
  { id: "additivi", nome: "Additivi", largo: [0.9, 0.789], alto: [0.82, 0.625], turno: 8, giro: 55 },
  { id: "freni", nome: "Freni", largo: [0.742, 0.846], alto: [0.18, 0.875], turno: 9, giro: -90 },
].map((z) => ({ ...z, foto: IMMAGINI[`../../assets/home/famiglie/${z.id}.webp`] }));
/* La sosta delle famiglie: quanti schermi dura, e a che punto del racconto si apre. */
const SOSTA = 1.9, APRE = 0.40;
const TAN = Math.tan((31 * Math.PI) / 180);   // l'apertura del triangolo nel marchio

function Film({ rif }) {
  /* il video si carica solo quando la scena ne ha bisogno: vedi `accendi` */
  return <video ref={rif} className="hm-film" muted loop playsInline preload="none" aria-hidden="true" tabIndex={-1} />;
}

export function Apertura({ onNavigate }) {
  const fermo = useFermo();
  return fermo ? <Ferma onNavigate={onNavigate} /> : <Viva onNavigate={onNavigate} />;
}

function Titolo({ onNavigate }) {
  return (
    <React.Fragment>
      <p className="hm-dal">Dal 1992 al tuo fianco</p>
      <h1 className="hm-h hm-h-apre">
        <span><b>Il vero</b></span>{" "}<span><b>specialista</b></span>{" "}<span><b>dei ricambi</b></span>
      </h1>
      <p className="hm-sotto">
        Un ampio assortimento per auto, microcar e moto. Serviamo centinaia di officine e carrozzerie con i principali marchi di ricambi.
      </p>
      <div className="hm-azioni">
        <Magnetic><Button variant="primary" size="lg" onClick={() => onNavigate("contatti")}>Richiedi un preventivo</Button></Magnetic>
        <button type="button" className="hm-link" onClick={() => onNavigate("sedi")}>Scopri le sedi</button>
      </div>
      <p className="hm-mondi">Auto · Moto · Microcar · Elettrico</p>
    </React.Fragment>
  );
}
function Magazzino({ onNavigate }) {
  return (
    <React.Fragment>
      <h2 className="hm-h hm-h-mag"><span>4.500 mq</span> di magazzino</h2>
      <div className="hm-mag-sotto">
        <p>
          Nati a Napoli nel 1992, siamo diventati un punto di riferimento per i ricambi in Italia: magazzino fornito, consegne rapide e persone che conoscono il mestiere.
        </p>
        <Magnetic><Button variant="accent" size="lg" onClick={() => onNavigate("chisiamo")}>Scopri la nostra storia</Button></Magnetic>
      </div>
    </React.Fragment>
  );
}

function TestoFamiglie() {
  return (
    <React.Fragment>
      <h2 className="hm-h">La ruota è solo l'<em>inizio</em></h2>
      <p>Dalla carrozzeria alla marmitta, dai filtri al parabrezza: ricambi e accessori per tutta l'auto.</p>
    </React.Fragment>
  );
}

function Viva({ onNavigate }) {
  const binario = React.useRef(null), palco = React.useRef(null), tela = React.useRef(null), film = React.useRef(null), filmVero = React.useRef(null);
  const rosso = React.useRef(null), fondo = React.useRef(null), ombra = React.useRef(null), davanti = React.useRef([]);
  const testi = React.useRef([]), segni = React.useRef([]), cue = React.useRef(null), famiglie = React.useRef([]);
  const [viste, setViste] = React.useState(false);   // le immagini delle famiglie: arrivano insieme ai fotogrammi, dopo il testo
  const st = React.useRef({ formato: null, cassa: null, disegnato: "", acceso: false, arrivo: 0, W: 0, H: 0, T: 0, cima: 0, su: 0, lato: 0 });
  const sporca = React.useCallback(() => { st.current.disegnato = ""; sveglia(); }, []);

  React.useEffect(() => {
    /* la foto del magazzino si vede solo in fondo alla scena: viaggia con i fotogrammi, non prima del testo */
    const parti = () => { st.current.cassa?.tutti(); setViste(true); if (filmVero.current) filmVero.current.poster = locandina; };
    /* il resto dei fotogrammi: al primo segno di movimento, o con calma dopo il caricamento */
    const quando = () => setTimeout(parti, navigator.connection?.saveData ? 60000 : 1200);
    if (document.readyState === "complete") quando(); else window.addEventListener("load", quando, { once: true });
    window.addEventListener("scroll", parti, { passive: true, once: true });
    const misura = new ResizeObserver(() => {
      const s = st.current; s.W = palco.current.clientWidth; s.H = palco.current.clientHeight;
      const t = testi.current[0]; s.T = t.offsetTop + Math.max(...[...t.children].map((e) => (e.offsetHeight ? e.offsetTop + e.offsetHeight : 0)));   // dove finisce il testo
      s.cima = t.offsetTop; s.su = testi.current[5].offsetTop;   // sotto la testata, e dove comincia il testo delle famiglie
      sporca();
    });
    misura.observe(palco.current); misura.observe(testi.current[5]); [...testi.current[0].children].forEach((e) => misura.observe(e));
    return () => { misura.disconnect(); window.removeEventListener("load", quando); window.removeEventListener("scroll", parti); st.current.cassa?.ferma(); st.current = { formato: null, cassa: null, disegnato: "", acceso: false, arrivo: 0, W: 0, H: 0, T: 0, cima: 0, su: 0, lato: 0 }; };
  }, [sporca]);

  useScena(binario, (strada, { vw, vh, mouse, dt, r }) => {
    const s = st.current, c = tela.current; if (!c || !s.W) return false;
    const formato = vw / vh < 0.95 ? "alto" : "largo", alto = formato === "alto";
    if (formato !== s.formato) { s.cassa?.ferma(); s.formato = formato; s.cassa = caricatore(formato, sporca); if (window.scrollY > 0 || document.readyState === "complete") s.cassa.tutti(); s.disegnato = ""; }
    /* la sosta: il racconto si ferma sulla ruota smontata e `q` fa entrare e uscire le famiglie */
    const schermi = strada * (r.height - vh) / vh, resto = Math.max(0.1, (r.height - vh) / vh - SOSTA), q = stringi((schermi - APRE * resto) / SOSTA);
    const p = q > 0 && q < 1 ? APRE : stringi((schermi - q * SOSTA) / resto), insieme = rampa(q, 0, 0.32) * (1 - rampa(q, 0.8, 1));
    const f = spezzata(p, REGIA), [fw, fh] = MISURE[formato];
    const { W, H } = s, mx = alto ? 0 : mouse.x, my = alto ? 0 : mouse.y;

    /* ———— dove sta la ruota: in apertura spostata, poi al centro ———— */
    /* da 60 a 97 e dopo 112 i pezzi escono dal fotogramma: lì deve coprire tutto lo schermo */
    const contiene = mescola(Math.min(W / fw, H / fh), alto ? W / fw : Math.min(W / fw, H / fh), rampa(f, 44, 58)), copre = Math.max(W / fw, H / fh);
    const piena = alto ? rampa(f, 104, 113) : Math.max(rampa(f, 50, 60) * (1 - rampa(f, 97, 101)), rampa(f, 104, 112));
    const inizio = 1 - rampa(f, 6, 40);
    const alza = rampa(f, 57, 64) * (1 - rampa(f, 86, 92));   // in primo piano sale un po', per far posto al testo
    const grande = mescola(contiene, copre * (1.01 + (alto ? 0 : alza * 0.23)), piena) * (1 + inizio * (alto ? 0.20 : -0.06));
    /* lo spazio di una famiglia, e la ruota piccola quanto basta per stare in mezzo a loro */
    const bassa = !alto && H < 520, sinistra = s.su - (alto ? 18 : 16), destra = H - (bassa ? 12 : 26), cella = alto ? (sinistra - s.cima) / 4 : Math.min((destra - s.cima) / 3, (sinistra - s.cima) / 2);
    const piccola = alto ? Math.min((W * 0.37) / (fw * 0.832), (cella * 1.94) / (fh * 0.566)) : Math.min((W * 0.325) / (fw * 0.774), (H * 0.42) / (fh * 0.532)), scala = mescola(grande, piccola, insieme);
    const dx0 = W / 2 - (fw * grande) / 2 + inizio * W * (alto ? 0.12 : 0.20) - mx * 12 * (0.35 + inizio);
    const dy0 = H / 2 - (fh * grande) / 2 + (alto ? inizio * (Math.max(H * 0.81, s.T + 0.215 * fh * grande + 4) - H / 2) - (1 - inizio) * (1 - rampa(f, 88, 98)) * H * 0.075 - alza * Math.max(0, (fh * grande - H) / 2) * 0.7 : inizio * H * 0.045 - H * 0.11 * alza) - my * 9 * (0.35 + inizio);
    /* con le famiglie intorno la ruota sta in mezzo allo spazio libero */
    const cx = mescola(dx0 + (fw * grande) / 2, W * 0.5 - mx * 8 - (alto ? 0 : fw * scala * 0.044), insieme), cy = mescola(dy0 + (fh * grande) / 2, alto ? (s.cima + s.su) / 2 : s.cima + (H - s.cima) * 0.46, insieme), dx = cx - (fw * scala) / 2, dy = cy - (fh * scala) / 2;
    /* all'arrivo la ruota entra rotolando da destra; se si è già più giù, no */
    const im = s.cassa.prendi(f);
    if (im && s.arrivo < 1) s.arrivo = p > 0.02 ? 1 : Math.min(1, s.arrivo + dt / 1.5);
    const manca = Math.pow(1 - s.arrivo, 4), fuori = manca * W * 0.62;

    /* ———— la ruota ———— */
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5), cw = Math.round(W * dpr), ch = Math.round(H * dpr);
    const chiave = `${im?.src}|${cw}|${ch}|${dx.toFixed(1)}|${dy.toFixed(1)}|${scala.toFixed(4)}|${manca.toFixed(4)}`;
    if (im && chiave !== s.disegnato) {
      if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
      const g = c.getContext("2d"); g.clearRect(0, 0, cw, ch); g.imageSmoothingQuality = "high"; g.save();
      if (manca > 0.0005) { g.translate((cx + fuori) * dpr, cy * dpr); g.rotate(manca * 2.6); g.translate(-cx * dpr, -cy * dpr); }
      g.drawImage(im, dx * dpr, dy * dpr, fw * scala * dpr, fh * scala * dpr); g.restore(); s.disegnato = chiave;
    }
    ombra.current.style.transform = `translate(${cx + fuori + W * 0.012 + mx * 10}px, ${cy + H * 0.045 + my * 8}px) scale(${(fh * scala * (alto ? 0.52 : 1)) / 1000})`;
    ombra.current.style.opacity = 1 - rampa(f, 10, 28);

    /* ———— il triangolo: parte dal mozzo, poi si allarga e copre tutto ———— */
    const k = rampa(f, 9, 33), ax = mescola(cx + fuori + mx * 7, -(H * 0.8) / TAN, k), ay = cy + my * 5, mezza = (W * 1.02 - ax) * TAN;
    rosso.current.style.clipPath = k > 0.995 ? "none" : `polygon(${ax}px ${ay}px, 102% ${ay - mezza}px, 102% ${ay + mezza}px)`;
    fondo.current.style.transform = `translate3d(${-p * W * 1.1 - mx * 26}px, ${-my * 14 + p * H * 0.5}px, 0) scale(${1 + p * 1.6})`;
    fondo.current.style.visibility = k > 0.995 ? "hidden" : "visible";

    /* ———— i pezzi in primo piano, sfocati: il livello più vicino ———— */
    davanti.current.forEach((el, i) => {
      if (!el) return; const v = [1.9, 2.7][i] ?? 2, giro = [-26, 34][i] ?? 0;
      el.style.transform = `translate3d(${-mx * (34 + i * 26)}px, ${-p * H * v * 3.2 - my * (22 + i * 14)}px, 0) rotate(${p * giro * 9}deg)`; el.style.visibility = f > 30 ? "hidden" : "visible";
    });

    /* ———— i testi ———— */
    const scena = (i, a, b, c0, d, sali = 60, c1 = 0) => {
      const el = testi.current[i]; if (!el) return; const entra = a === null ? 1 : rampa(f, a, b), esce = Math.max(c1, c0 === null ? 0 : rampa(f, c0, d)), o = entra * (1 - esce);
      el.style.opacity = o; el.style.visibility = o < 0.01 ? "hidden" : "visible"; el.style.transform = `translate3d(${-mx * 5}px, ${(1 - entra) * sali - esce * sali * 1.3}px, 0)`;
    };
    scena(0, null, 0, 7, 19, 90); scena(1, 38, 45, 57, 62, 60, rampa(q, 0, 0.1)); scena(2, 63, 68, 73, 77); scena(3, 79, 83, 86, 89);
    { const el = testi.current[5], entra = rampa(q, 0.1, 0.26), esce = rampa(q, 0.77, 0.86), o = entra * (1 - esce); el.style.opacity = o; el.style.visibility = o < 0.01 ? "hidden" : "visible"; el.style.transform = `translate3d(${-mx * 5}px, ${(1 - entra) * 60 + esce * 40}px, 0)`; }

    /* ———— le famiglie: escono dalla ruota, si mettono intorno, poi passano oltre chi guarda ———— */
    const lato = Math.round(Math.max(36, Math.min(W * (alto ? 0.30 : 0.15), cella - (alto ? 26 : bassa ? 30 : 44))));
    if (lato !== s.lato) { s.lato = lato; famiglie.current.forEach((el) => { if (el) el.style.width = `${lato}px`; }); }
    FAMIGLIE.forEach((z, i) => {
      const el = famiglie.current[i]; if (!el) return;
      const k0 = stringi((q - 0.06 - z.turno * 0.027) / 0.25), k = 1 - Math.pow(1 - k0, 3), via = rampa(q, 0.8 + (9 - z.turno) * 0.006, 1), o = stringi(k0 * 5) * (1 - rampa(via, 0.45, 0.95));
      el.style.visibility = o < 0.01 ? "hidden" : "visible"; if (o < 0.01) return;
      const [x, y] = z[formato], tx = (x - (bassa && x > 0.5 ? (x - 0.5) * 0.14 : 0)) * W, ty = s.cima + y * ((alto || x < 0.5 ? sinistra : destra) - s.cima) - (alto ? 9 : 12), quanto = k * (1 + via * 1.7) + (1 - via) * Math.max(0, q - 0.4) * 0.04, vicino = 6 + (i % 3) * 9;
      el.style.opacity = o; el.style.transform = `translate3d(${cx + (tx - cx) * quanto - lato / 2 - mx * vicino}px, ${cy + (ty - cy) * quanto - lato / 2 - my * vicino}px, 0) scale(${mescola(0.12, 1, k) * (1 + via * 1.5)})`;
      el.firstChild.style.transform = `rotate(${(1 - k) * z.giro - via * z.giro * 0.35}deg)`; el.lastChild.style.opacity = rampa(k0, 0.6, 1) * (1 - rampa(via, 0, 0.25));
    });
    cue.current.style.opacity = 1 - rampa(p, 0.005, 0.03);

    /* ———— le etichette sui pezzi smontati ———— */
    const T = tracce[formato], i0 = stringi(Math.round(f) - T.da, 0, T.a - T.da);
    PEZZI.forEach((z, i) => {
      const el = segni.current[i]; if (!el) return; const o = rampa(f, 41 + i, 46 + i) * (1 - rampa(f, 57, 60)) * (1 - rampa(q, 0, 0.07)); el.style.opacity = o; el.style.visibility = o < 0.01 ? "hidden" : "visible";
      if (o > 0) { const [x, y] = T.pezzi[z.id][i0]; const X = dx + x * fw * scala; el.style.transform = `translate(${X}px, ${dy + y * fh * scala}px)`; el.style.setProperty("--lungo", `${i < 3 ? X - 20 : W - 20 - X}px`); el.style.setProperty("--su", rampa(f, 41 + i, 47 + i)); }
    });

    /* ———— dentro la gomma: il magazzino ———— */
    const fi = stringi(f - T.bucoDa, 0, T.buco.length - 1), b0 = T.buco[Math.floor(fi)], b1 = T.buco[Math.ceil(fi)], mezzo = fi % 1;
    const vede = rampa(f, 93.5, 95.5); let raggio = 1;
    if (vede > 0 && b0 && b1) {
      const b = b0.map((v, i) => mescola(v, b1[i], mezzo)); raggio = b[2] * fw * scala; const tutto = f >= 117.5;
      film.current.style.clipPath = tutto ? "none" : `ellipse(${raggio * 1.01}px ${b[3] * fh * scala * 1.01}px at ${dx + b[0] * fw * scala}px ${dy + b[1] * fh * scala}px)`;
    }
    film.current.style.opacity = vede; film.current.style.visibility = vede < 0.01 ? "hidden" : "visible";
    filmVero.current.style.transform = `scale(${mescola(1.32, 1.02, rampa(f, 96, 119))})`;
    const m = testi.current[4], om = rampa(f, 97, 102), sm = stringi((raggio * 2) / (W * (alto ? 1.05 : 0.98)), 0.2, 1);
    m.style.opacity = om; m.style.visibility = om < 0.01 ? "hidden" : "visible"; m.style.transform = `scale(${sm})`; m.style.setProperty("--resto", rampa(f, 114, 118.5));
    if (f > 60 && !s.acceso) { s.acceso = true; const v = filmVero.current; v.src = alto ? videoTelefono : video; v.preload = "auto"; v.load(); }
    if (s.acceso) { const v = filmVero.current; if (vede > 0 && v.paused) v.play().catch(() => {}); else if (vede === 0 && !v.paused) v.pause(); }
    return s.arrivo > 0 && s.arrivo < 1;
  }, { morbido: 8 });

  return (
    <section ref={binario} className="hm-binario">
      <div ref={palco} className="hm-palco">
        <div ref={fondo} className="hm-fondo35" aria-hidden="true" dangerouslySetInnerHTML={{ __html: cifra }} />
        <div ref={rosso} className="hm-rosso" aria-hidden="true" />
        <div className="hm-ruota" aria-hidden="true">
          <div ref={ombra} className="hm-ombra" style={{ opacity: 0 }} />{/* la accende la scena, quando sa dov'è la ruota */}
        </div>
        <div ref={film} className="hm-buco" style={{ opacity: 0, visibility: "hidden" }}><Film rif={filmVero} /><div className="hm-velo" aria-hidden="true" /></div>
        <ul className="hm-famiglie">
          {FAMIGLIE.map((z, i) => <li key={z.id} ref={(e) => { famiglie.current[i] = e; }} style={{ visibility: "hidden" }}><img src={viste ? z.foto : undefined} alt="" width={480} height={480} decoding="async" /><b>{z.nome}</b></li>)}
        </ul>
        <canvas ref={tela} className="hm-tela" aria-hidden="true" />
        <img ref={(e) => { davanti.current[0] = e; }} className="hm-davanti hm-davanti-a" src={candela} alt="" width={290} height={338} aria-hidden="true" />
        <img ref={(e) => { davanti.current[1] = e; }} className="hm-davanti hm-davanti-b" src={pistone} alt="" width={302} height={462} aria-hidden="true" />

        <div ref={(e) => { testi.current[0] = e; }} className="hm-testo hm-apre"><Titolo onNavigate={onNavigate} /></div>
        <div ref={(e) => { testi.current[1] = e; }} className="hm-testo hm-basso" style={{ opacity: 0, visibility: "hidden" }}>
          <h2 className="hm-h"><em>65.000</em> prodotti codificati</h2>
          <p>Ampia scelta e prezzi competitivi, solo dai principali marchi di ricambi.</p>
        </div>
        <div ref={(e) => { testi.current[2] = e; }} className="hm-testo hm-basso stretto" style={{ opacity: 0, visibility: "hidden" }}>
          <h2 className="hm-h">Tutto per frenare</h2>
          <p>Dischi, pastiglie e pinze: Brembo, TRW, Textar, LPR.</p>
        </div>
        <div ref={(e) => { testi.current[3] = e; }} className="hm-testo hm-alto-destra" style={{ opacity: 0, visibility: "hidden" }}>
          <h2 className="hm-h">Tutto per tenere la strada</h2>
          <p>Ammortizzatori e cuscinetti: Monroe, KYB, Sachs, FAG, SNR.</p>
        </div>
        {PEZZI.map((z, i) => (
          <span key={z.id} ref={(e) => { segni.current[i] = e; }} className={"hm-segno hm-segno-" + z.id} style={{ opacity: 0, visibility: "hidden" }} aria-hidden="true"><b>{z.nome}</b></span>
        ))}
        <div ref={(e) => { testi.current[4] = e; }} className="hm-testo hm-mag" style={{ opacity: 0, visibility: "hidden" }}><Magazzino onNavigate={onNavigate} /></div>
        <div ref={(e) => { testi.current[5] = e; }} className="hm-testo hm-basso hm-basso-famiglie" style={{ opacity: 0, visibility: "hidden" }}><TestoFamiglie /></div>
        <div ref={cue} className="hm-scorri" aria-hidden="true"><i /></div>
      </div>
    </section>
  );
}

/* Chi ha chiesto meno movimento vede le stesse cose, ferme e una sotto l'altra. */
function Ferma({ onNavigate }) {
  return (
    <section className="hm-ferma">
      <div className="hm-ferma-apre">
        <div className="hm-rosso" aria-hidden="true" />
        <img src={primo("largo")} alt="Una ruota con la scritta Centro Ricambi Auto, 35 anni, sulla gomma" />
        <div className="hm-testo hm-apre"><Titolo onNavigate={onNavigate} /></div>
      </div>
      <div className="hm-ferma-pezzi">
        <img src={quello("largo", 52)} alt="La ruota smontata: cerchio, gomma, disco, pinza, pastiglie, cuscinetto e ammortizzatore" />
        <div className="hm-ferma-testi">
          <div><h2 className="hm-h"><em>65.000</em> prodotti codificati</h2><p>Ampia scelta e prezzi competitivi, solo dai principali marchi di ricambi.</p></div>
          <div><h3>Tutto per frenare</h3><p>Dischi, pastiglie e pinze: Brembo, TRW, Textar, LPR.</p></div>
          <div><h3>Tutto per tenere la strada</h3><p>Ammortizzatori e cuscinetti: Monroe, KYB, Sachs, FAG, SNR.</p></div>
        </div>
      </div>
      <div className="hm-ferma-famiglie">
        <TestoFamiglie />
        <ul>{FAMIGLIE.map((z) => <li key={z.id}><img src={z.foto} alt="" width={480} height={480} loading="lazy" /><b>{z.nome}</b></li>)}</ul>
      </div>
      <div className="hm-ferma-mag"><img src={locandina} alt="Una corsia del magazzino" /><div className="hm-velo" /><div className="hm-testo hm-mag"><Magazzino onNavigate={onNavigate} /></div></div>
    </section>
  );
}
