import React from "react";
import { useFermo } from "./motore.js";
import { MARCHI, LOGHI } from "../../lib/marchi.js";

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
