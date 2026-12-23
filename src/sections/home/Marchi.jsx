import React from "react";
import { useFermo } from "./motore.js";

/* I marchi trattati (elenco fornito dall'azienda, giugno 2026). I file stanno in
   assets/brands/<slug>.svg|png|webp: senza file si vede il nome scritto, e basta
   aggiungerlo con lo slug giusto perché il logo compaia.
   dark: true → fondo scuro, per i loghi pubblicati solo in versione bianca. */
const MARCHI = [
  /* L2F è il nostro marchio: l'unico chip cliccabile della fascia → www.l2f.it */
  { name: "L2F", slug: "l2f", href: "https://www.l2f.it" },
  { name: "Bosch", slug: "bosch" },
  /* dark: true → chip charcoal, per i loghi pubblicati solo in versione bianca */
  { name: "Xenergy", slug: "xenergy", dark: true },
  { name: "Valeo", slug: "valeo" },
  { name: "LuK", slug: "luk" },
  { name: "Sachs", slug: "sachs" },
  { name: "Brembo", slug: "brembo" },
  { name: "TRW", slug: "trw" },
  { name: "Kühner", slug: "kuhner" },
  { name: "INA", slug: "ina" },
  { name: "Liqui Moly", slug: "liqui-moly" },
  { name: "Japanparts", slug: "japanparts" },
  { name: "Varta", slug: "varta" },
  { name: "Purflux", slug: "purflux" },
  { name: "NGK", slug: "ngk" },
  { name: "MANN-FILTER", slug: "mann-filter" },
  { name: "Exide", slug: "exide" },
  { name: "febi", slug: "febi", dark: true },
  { name: "Gates", slug: "gates" },
  { name: "Unigom", slug: "unigom" },
  { name: "Akron Malò", slug: "akron-malo" },
  { name: "OCAP", slug: "ocap" },
  { name: "Graf", slug: "graf" },
  { name: "Saleri", slug: "saleri" },
  { name: "ContiTech", slug: "contitech" },
  { name: "MOOG", slug: "moog" },
  { name: "Meat & Doria", slug: "meat-doria" },
  { name: "Blue Print", slug: "blue-print", dark: true },
  { name: "Monroe", slug: "monroe" },
  { name: "Denso", slug: "denso" },
  { name: "UFI", slug: "ufi" },
  { name: "Jrone", slug: "jrone" },
  { name: "KYB", slug: "kyb" },
  { name: "Dayco", slug: "dayco" },
  { name: "Elring", slug: "elring" },
  { name: "Fasano", slug: "fasano" },
  { name: "Osram", slug: "osram" },
  { name: "Philips", slug: "philips" },
  { name: "Ecotechnics", slug: "ecotechnics" },
  { name: "Metelli", slug: "metelli" },
  { name: "Pierburg", slug: "pierburg" },
  { name: "WIX Filters", slug: "wix" },
  { name: "Castrol", slug: "castrol" },
  { name: "FAG", slug: "fag" },
  { name: "Miraglio", slug: "miraglio" },
  { name: "Corteco", slug: "corteco" },
  { name: "FAI", slug: "fai" },
  { name: "Victor Reinz", slug: "victor-reinz" },
  { name: "Repsol", slug: "repsol" },
  { name: "GSP", slug: "gsp" },
  { name: "Asso Marmitte", slug: "asso-marmitte" },
  { name: "MTS", slug: "mts" },
  { name: "Imasaf", slug: "imasaf" },
  { name: "SNR", slug: "snr" },
  { name: "Krios", slug: "krios" },
  { name: "CTR", slug: "ctr" },
  { name: "Selenia", slug: "selenia" },
  { name: "Wynn's", slug: "wynns" },
  { name: "Beru", slug: "beru" },
  { name: "Textar", slug: "textar" },
  { name: "LPR", slug: "lpr" },
  { name: "Errecom", slug: "errecom", dark: true },
  { name: "Yuasa", slug: "yuasa", dark: true },
];

const LOGHI = Object.fromEntries(
  Object.entries(import.meta.glob("../../assets/brands/*.{svg,png,webp}", { eager: true, query: "?url", import: "default" }))
    .map(([path, url]) => [path.split("/").pop().replace(/\.[^.]+$/, ""), url])
);
const TERZO = Math.ceil(MARCHI.length / 3);
const FILE = [MARCHI.slice(0, TERZO), MARCHI.slice(TERZO, TERZO * 2), MARCHI.slice(TERZO * 2)];

function Marchio({ b, copia }) {
  const src = LOGHI[b.slug];
  const dentro = src ? <img src={src} alt={copia ? "" : b.name} loading="lazy" decoding="async" /> : <span>{b.name}</span>;
  const classe = "hm-marchio" + (b.dark ? " scuro" : "") + (b.href ? " nostro" : "");
  if (b.href) return <a className={classe} href={b.href} target="_blank" rel="noopener noreferrer" title={`${b.name}: scopri il marchio`} tabIndex={copia ? -1 : undefined}>{dentro}</a>;
  return <span className={classe} title={b.name}>{dentro}</span>;
}

/* Tre file che corrono in versi opposti. Lo scorrimento della pagina le spinge,
   il mouse le accelera o le inverte: verso il bordo destro corrono a destra. */
export function Marchi() {
  const fermo = useFermo(), sez = React.useRef(null), file = React.useRef([]), mouse = React.useRef(null);
  React.useEffect(() => {
    if (fermo) return undefined;
    const st = FILE.map((_, i) => ({ x: 0, verso: i % 2 ? 1 : -1, meta: 0 })); let raf = 0, prima = 0, y = window.scrollY, spinta = 0;
    const misura = () => st.forEach((s, i) => { s.meta = (file.current[i]?.scrollWidth || 0) / 2; });
    const passo = (t) => {
      const dt = Math.min(0.05, prima ? (t - prima) / 1000 : 0.016); prima = t;
      const y1 = window.scrollY; spinta += ((y1 - y) / dt - spinta) * Math.min(1, dt * 6); y = y1;
      st.forEach((s, i) => {
        if (!s.meta) return; const m = mouse.current;
        const v = m == null ? s.verso * (34 + i * 8) : s.verso * 34 * (1 - Math.abs(m)) + m * 420;
        s.x += (v + s.verso * Math.max(-900, Math.min(900, spinta * 0.35))) * dt; s.x = ((s.x % s.meta) + s.meta) % s.meta - s.meta;
        file.current[i].style.transform = `translate3d(${s.x.toFixed(1)}px,0,0)`;
      });
      raf = requestAnimationFrame(passo);
    };
    const occhio = new IntersectionObserver(([v]) => { cancelAnimationFrame(raf); raf = 0; if (v.isIntersecting) { misura(); prima = 0; y = window.scrollY; raf = requestAnimationFrame(passo); } }, { rootMargin: "120px" });
    occhio.observe(sez.current);
    const largo = new ResizeObserver(misura); file.current.forEach((f) => f && largo.observe(f));
    return () => { occhio.disconnect(); largo.disconnect(); cancelAnimationFrame(raf); };
  }, [fermo]);
  const muovi = (e) => { if (e.pointerType === "touch") return; const r = e.currentTarget.getBoundingClientRect(); mouse.current = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2)); };
  return (
    <section ref={sez} className="hm-marchi">
      <div className="hm-largo"><h2 className="hm-h">Solo grandi marchi</h2><p className="hm-lead">I principali marchi di ricambi, tutti sullo stesso scaffale.</p></div>
      <div className={"hm-file" + (fermo ? " ferme" : "")} onPointerMove={muovi} onPointerLeave={() => { mouse.current = null; }}>
        {FILE.map((f, i) => (
          <div key={i} ref={(e) => { file.current[i] = e; }} className="hm-fila">
            <div>{f.map((b) => <Marchio key={b.slug} b={b} />)}</div>
            {!fermo && <div aria-hidden="true">{f.map((b) => <Marchio key={b.slug} b={b} copia />)}</div>}
          </div>
        ))}
      </div>
    </section>
  );
}
