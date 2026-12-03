import React from "react";

/* I disegni dei pezzi a misura, con le quote. Servono due volte: nella guida
   «Come si misura» (con la quota che si sta spiegando in rosso) e nella
   scheda del pezzo, quando manca la foto. `valori` scrive i numeri veri. */

const Quota = ({ attiva, children }) => <g className={`ric-quota ${attiva ? "attiva" : ""}`}>{children}</g>;

export function DisegnoTripode({ evidenzia = null, valori = {} }) {
  const v = (k, testo) => (valori[k] != null ? `${testo} ${valori[k]}` : testo);
  return (
    <svg viewBox="0 0 340 240" className="ric-disegno-pezzo" role="img" aria-label="Disegno di un tripode con le misure">
      {/* Davanti: mozzo con i denti e tre bracci con i rulli. Ogni quota ha
          il suo spazio libero, così le scritte non si toccano. */}
      <circle cx="105" cy="118" r="34" className="pezzo" />
      <circle cx="105" cy="118" r="17" className="foro" />
      {Array.from({ length: 22 }).map((_, i) => {
        const a = (i / 22) * Math.PI * 2;
        return <line key={i} x1={105 + Math.cos(a) * 17} y1={118 + Math.sin(a) * 17} x2={105 + Math.cos(a) * 13} y2={118 + Math.sin(a) * 13} className="dente" />;
      })}
      {[-90, 30, 150].map((g) => {
        const a = (g * Math.PI) / 180;
        const x = 105 + Math.cos(a) * 62, y = 118 + Math.sin(a) * 62;
        return (
          <g key={g}>
            <line x1={105 + Math.cos(a) * 30} y1={118 + Math.sin(a) * 30} x2={x} y2={y} className="braccio" />
            <circle cx={x} cy={y} r="22" className="rullo" />
            <circle cx={x} cy={y} r="9" className="foro" />
          </g>
        );
      })}
      {/* Ø rullo: sopra il rullo in alto */}
      <Quota attiva={evidenzia === "diametro"}>
        <path d="M83 28 H127 M83 22 V34 M127 22 V34" />
        <text x="105" y="16" textAnchor="middle">{v("diametro", "Ø rullo")}</text>
      </Quota>
      {/* denti: giù dal mozzo, tra i due rulli in basso */}
      <Quota attiva={evidenzia === "denti"}>
        <path d="M105 152 V204" />
        <text x="105" y="222" textAnchor="middle">{v("denti", "Denti")}</text>
      </Quota>
      {/* Di lato: le due altezze, con le scritte a destra */}
      <g transform="translate(215 25)">
        <rect x="0" y="45" width="34" height="70" className="pezzo" />
        <rect x="6" y="5" width="22" height="40" className="rullo" />
        <rect x="6" y="115" width="22" height="40" className="rullo" />
        <Quota attiva={evidenzia === "h_rullo"}>
          <path d="M40 5 V45 M35 5 H45 M35 45 H45" />
          <text x="48" y="30" textAnchor="start">{v("h_rullo", "H rullo")}</text>
        </Quota>
        <Quota attiva={evidenzia === "h_tot"}>
          <path d="M62 45 V115 M57 45 H67 M57 115 H67" />
          <text x="66" y="134" textAnchor="middle">{v("h_tot", "H tot.")}</text>
        </Quota>
      </g>
    </svg>
  );
}

export function DisegnoCardanica({ evidenzia = null, valori = {} }) {
  const v = (k, testo) => (valori[k] != null ? `${testo} ${valori[k]}` : testo);
  return (
    <svg viewBox="0 0 280 230" className="ric-disegno-pezzo" role="img" aria-label="Disegno di una crociera cardanica con le misure">
      {/* croce */}
      <rect x="40" y="100" width="200" height="30" rx="4" className="pezzo" />
      <rect x="125" y="30" width="30" height="170" rx="4" className="pezzo" />
      <circle cx="140" cy="115" r="10" className="foro" />
      {/* quattro bussole */}
      <rect x="22" y="92" width="26" height="46" rx="3" className="rullo" />
      <rect x="232" y="92" width="26" height="46" rx="3" className="rullo" />
      <rect x="117" y="14" width="46" height="26" rx="3" className="rullo" />
      <rect x="117" y="190" width="46" height="26" rx="3" className="rullo" />
      {/* gole dei seeger */}
      <path d="M58 100 V130 M222 100 V130" className="seeger" />
      <Quota attiva={evidenzia === "diametro"}>
        <path d="M8 92 V138 M3 92 H13 M3 138 H13" />
        <text x="6" y="180" textAnchor="start">{v("diametro", "Ø bussola")}</text>
      </Quota>
      <Quota attiva={evidenzia === "l1"}>
        <path d="M22 72 H258 M22 66 V78 M258 66 V78" />
        <text x="200" y="62" textAnchor="middle">{v("l1", "L1")}</text>
      </Quota>
      <Quota attiva={evidenzia === "l2"}>
        <path d="M58 150 H222 M58 144 V156 M222 144 V156" />
        <text x="200" y="172" textAnchor="middle">{v("l2", "L2")}</text>
      </Quota>
    </svg>
  );
}

/** Il disegno giusto per il tipo, o niente se il tipo non ne ha uno. */
export function DisegnoPezzo({ tipo, ...resto }) {
  if (tipo === "TRIPODE") return <DisegnoTripode {...resto} />;
  if (tipo === "CARDANICA") return <DisegnoCardanica {...resto} />;
  return null;
}
