import React from "react";
/* Il logo dei 35 anni (1992–2027). «testata» è la versione stretta e lunga per
   l'intestazione: quella orizzontale ufficiale, alta 46px, non si leggerebbe. */
import testataChiaro from "../../assets/logos/cra35-testata-chiaro.svg";
import testataScuro from "../../assets/logos/cra35-testata-scuro.svg";
import testataOro from "../../assets/logos/cra35-testata-oro.svg";
import orizzontaleChiaro from "../../assets/logos/cra35-orizzontale-chiaro.svg";
import orizzontaleScuro from "../../assets/logos/cra35-orizzontale-scuro.svg";
import mark from "../../assets/logos/cra-mark.png";

export { mark as craMark };

const FILE = {
  testata: { chiaro: testataChiaro, scuro: testataScuro, oro: testataOro, misure: [1902, 400] },
  orizzontale: { chiaro: orizzontaleChiaro, scuro: orizzontaleScuro, oro: orizzontaleScuro, misure: [2716, 1289] },
};

/** variant: «testata» | «orizzontale». fondo: «scuro» | «chiaro» | «oro» (il colore su cui sta). */
export function Logo({ variant = "testata", fondo = "chiaro", height = 48, alt = "Centro Ricambi Auto, 35 anni", style = {}, ...rest }) {
  const f = FILE[variant] || FILE.testata, src = fondo === "scuro" ? f.chiaro : fondo === "oro" ? f.oro : f.scuro;
  return <img src={src} alt={alt} width={f.misure[0]} height={f.misure[1]} style={{ height: typeof height === "number" ? `${height}px` : height, width: "auto", display: "block", ...style }} {...rest} />;
}
