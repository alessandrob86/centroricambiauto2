import { rinnova } from "../../lib/dispensa.js";

/* Le voci della dispensa di «Ricambi»: le usano la pagina e i riquadri, così il
   catalogo letto da uno è già pronto per l'altro. Le regole sono in
   src/lib/dispensa.js; sul dispositivo niente prezzi. */
const api = () => import("./api.js");
const ORA = 3600 * 1000;

export const LAMPADE = {
  chiave: "ric:lampade",
  leggi: async () => (await api()).caricaLampade(),
  /* senza prezzo: si vede appena il database risponde. Se il listino L2F non è arrivato, la copia di prima è migliore */
  perDisco: (d) => (d.l2fMancanti ? undefined : { ...d, lampade: d.lampade.map(({ prezzo: _prezzo, ...l }) => l) }),
};
export const CATALOGHI = { chiave: "ric:cataloghi", leggi: async () => (await api()).caricaCataloghi(), perDisco: (d) => d };
/* le foto pesano e non cambiano quasi mai: si richiedono due volte al giorno */
export const FOTO = { chiave: "ric:foto", leggi: async () => (await api()).caricaFoto(), perDisco: (d) => d, fresco: 12 * ORA, discoBasta: 12 * ORA };

/** Dopo aver salvato una lampada. */
export const rileggiLampade = () => rinnova(LAMPADE);
