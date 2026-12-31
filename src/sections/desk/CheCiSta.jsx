import React from "react";

const { useLayoutEffect, useRef, useState } = React;

/* Un elenco che mostra solo le righe che entrano INTERE nel riquadro: niente
   voci tagliate a metà, niente barre di scorrimento. Lo misura davvero, quindi
   vale con qualsiasi carattere, foto o numero di colonne.
   `libero`: nessun limite di altezza (sul telefono i riquadri crescono da soli).
   `dopo(visti)`: la riga in fondo («e altre 3»), sempre alta uguale. */
export function CheCiSta({ come: Come = "div", className = "", stile, libero = false, massimo = Infinity, dopo, children }) {
  const rif = useRef(null);
  const voci = React.Children.toArray(children).slice(0, libero ? massimo : Math.min(massimo, 60));
  const [visti, setVisti] = useState(voci.length);

  const misura = () => {
    const el = rif.current;
    if (!el || libero) return;
    const figli = [...el.children];
    figli.forEach((f) => f.removeAttribute("data-fuori"));
    const fondo = el.clientHeight + 1;
    const primo = figli.findIndex((f) => f.offsetTop + f.offsetHeight > fondo);
    const n = primo < 0 ? figli.length : primo;
    figli.forEach((f, i) => { if (i >= n) f.setAttribute("data-fuori", ""); });
    setVisti(n);
  };
  const ultima = useRef(misura);
  ultima.current = misura;
  useLayoutEffect(() => { ultima.current(); });
  useLayoutEffect(() => {
    if (libero || !rif.current) return undefined;
    const o = new ResizeObserver(() => ultima.current());
    o.observe(rif.current);
    return () => o.disconnect();
  }, [libero]);

  return (
    <React.Fragment>
      <Come ref={rif} className={`${libero ? "" : "dk-ci-sta"} ${className}`} style={stile}>{voci}</Come>
      {dopo?.(libero ? voci.length : Math.min(visti, voci.length))}
    </React.Fragment>
  );
}
