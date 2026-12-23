import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { MASSIMO } from "../../lib/cart.jsx";

const { useEffect, useState } = React;

/* La quantità: − e + per uno in più o in meno, e in mezzo il numero, che si
   può anche scrivere. Per dieci pezzi non servono nove tocchi.
   Il numero scritto vale subito, mentre lo si scrive: sull'iPhone la tastiera
   dei numeri non ha Invio, e chi scrive 12 e tocca «Manda» deve mandarne 12. */
export function Quantita({ valore, onCambia, di = "", grande = false }) {
  const [testo, setTesto] = useState(String(valore));
  useEffect(() => { setTesto((t) => (parseInt(t, 10) === valore ? t : String(valore))); }, [valore]);

  const scrivi = (grezzo) => {
    const cifre = grezzo.replace(/\D/g, "");
    const n = parseInt(cifre, 10);
    if (Number.isFinite(n) && n > MASSIMO) { setTesto(String(MASSIMO)); onCambia(MASSIMO); return; }
    setTesto(cifre);
    if (Number.isFinite(n) && n >= 1 && n !== valore) onCambia(n);
  };
  return (
    <div className={`store-qta2 ${grande ? "grande" : ""}`} role="group" aria-label={`Quantità${di ? ` di ${di}` : ""}`}>
      <button type="button" onClick={() => onCambia(Math.max(1, valore - 1))} disabled={valore <= 1} aria-label="Uno in meno">
        <Icon name="minus" size={16} />
      </button>
      <input type="text" inputMode="numeric" autoComplete="off" value={testo} aria-label={`Quantità${di ? ` di ${di}` : ""}`}
        onChange={(e) => scrivi(e.target.value)}
        onBlur={() => setTesto(String(valore))}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
      <button type="button" onClick={() => onCambia(Math.min(MASSIMO, valore + 1))} disabled={valore >= MASSIMO} aria-label="Uno in più">
        <Icon name="plus" size={16} />
      </button>
    </div>
  );
}
