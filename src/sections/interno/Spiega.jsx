import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { useSchermoPiccolo } from "./moduli.js";

/* La riga che spiega una pagina. Da computer sta scritta in cima, come prima.
   Sul telefono occupava mezzo schermo prima di arrivare al lavoro: lì è una
   riga sola, «Come funziona», e chi ne ha bisogno la apre con un tocco. */
export function Spiega({ classe = "dip-regola", children }) {
  const piccolo = useSchermoPiccolo();
  if (!piccolo) return <p className={classe}>{children}</p>;
  return (
    <details className="nav-int-spiega">
      <summary><Icon name="info" size={17} /> Come funziona</summary>
      <p className={classe}>{children}</p>
    </details>
  );
}
