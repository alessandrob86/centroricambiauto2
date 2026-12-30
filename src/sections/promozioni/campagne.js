/* I tipi di promozione: come si chiamano, con che colori e quale disegnino.
   Le stesse chiavi stanno in supabase/functions/crea-immagine-promo (CAMPAGNE):
   aggiungendone una qui va aggiunta anche là, se no il disegno non parte. */

/* I segni dei pulsanti (icone Lucide, ISC). Nell'immagine non ci vanno: lì il
   nome della promozione lo disegna ChatGPT, ogni volta con un'idea sua. */
const SEGNI = {
  stella: ["M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z", "M20 3v4", "M22 5h-4", "M4 17v2", "M5 18H3"],
  calendario: ["M8 2v4", "M16 2v4", "M3 4h18v18H3z", "M3 10h18", "M8 14h.01", "M12 14h.01", "M16 14h.01", "M8 18h.01", "M12 18h.01", "M16 18h.01"],
  fulmine: ["M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"],
  borsa: ["M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z", "M3 6h18", "M16 10a4 4 0 0 1-8 0"],
  abete: ["m17 14 3 3.3a1 1 0 0 1-.7 1.7H4.7a1 1 0 0 1-.7-1.7L7 14h-.3a1 1 0 0 1-.7-1.7L9 9h-.2A1 1 0 0 1 8 7.3L12 3l4 4.3a1 1 0 0 1-.8 1.7H15l3 3.3a1 1 0 0 1-.7 1.7H17Z", "M12 22v-3"],
  ruota: ["M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0", "M6 12c0-1.7.7-3.2 1.8-4.2", "M10 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0", "M18 12c0 1.7-.7 3.2-1.8 4.2"],
  sole: ["M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0", "M12 2v2", "M12 20v2", "m4.93 4.93 1.41 1.41", "m17.66 17.66 1.41 1.41", "M2 12h2", "M20 12h2", "m6.34 17.66-1.41 1.41", "m19.07 4.93-1.41 1.41"],
  neve: ["M2 12h20", "M12 2v20", "m20 16-4-4 4-4", "m4 8 4 4-4 4", "m16 4-4 4-4-4", "m8 20 4-4 4 4"],
  megafono: ["m3 11 18-5v12L3 14v-3z", "M11.6 16.8a3 3 0 1 1-5.8-1.6"],
  cartellino: ["M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z", "M7 7.5a.5.5 0 1 0 1 0a.5.5 0 1 0-1 0"],
  scatole: ["M2.97 12.92A2 2 0 0 0 2 14.63v3.24a2 2 0 0 0 .97 1.71l3 1.8a2 2 0 0 0 2.06 0L12 19v-5.5l-5-3-4.03 2.42Z", "m7 16.5-4.74-2.85", "m7 16.5 5-3", "M7 16.5v5.17", "M12 13.5V19l3.97 2.38a2 2 0 0 0 2.06 0l3-1.8a2 2 0 0 0 .97-1.71v-3.24a2 2 0 0 0-.97-1.71L17 10.5l-5 3Z", "m17 16.5-5-3", "m17 16.5 4.74-2.85", "M17 16.5v5.17", "M7.97 4.42A2 2 0 0 0 7 6.13v4.37l5 3 5-3V6.13a2 2 0 0 0-.97-1.71l-3-1.8a2 2 0 0 0-2.06 0l-3 1.8Z", "M12 8 7.26 5.15", "m12 8 4.74-2.85", "M12 13.5V8"],
  regalo: ["M3 8h18v4H3z", "M12 8v13", "M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7", "M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"],
  matita: ["M12 20h9", "M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z", "m15 5 3 3"],
};

const ORO = "#fdc543", ROSSO = "#bd3432", SCURO = "#272d2b", NERO = "#1b201f", BIANCO = "#ffffff";

/* scena = il colore dello sfondo semplice, quando non è quello della fascia;
   fondo = la fascia coi testi, testo = le scritte, nastro = la striscia col nome
   della promozione, prezzo = il cartellino. Ogni coppia si legge (almeno 4,5:1). */
export const CAMPAGNE = [
  { id: "mese", nome: "Promozione del mese", segno: SEGNI.calendario, fondo: SCURO, testo: BIANCO, nastro: [ORO, NERO], prezzo: [ROSSO, BIANCO] },
  { id: "lampo", nome: "Offerta lampo", segno: SEGNI.fulmine, scena: "#2b2d2a", fondo: ORO, testo: NERO, nastro: [NERO, ORO], prezzo: [NERO, ORO] },
  { id: "blackfriday", nome: "Black Friday", segno: SEGNI.borsa, scena: "#2a2c2c", fondo: "#0c0e0e", testo: BIANCO, nastro: [ROSSO, BIANCO], prezzo: [ORO, NERO] },
  { id: "natale", nome: "Offerta di Natale", segno: SEGNI.abete, fondo: "#8c2422", testo: BIANCO, nastro: [BIANCO, "#8c2422"], prezzo: [ORO, NERO] },
  { id: "gomme", nome: "Cambio gomme", segno: SEGNI.ruota, fondo: "#353c3a", testo: BIANCO, nastro: [ORO, NERO], prezzo: [ORO, NERO] },
  { id: "estate", nome: "Estate e clima", breve: "Speciale estate", segno: SEGNI.sole, fondo: "#0d5470", testo: BIANCO, nastro: [ORO, NERO], prezzo: [ORO, NERO] },
  { id: "inverno", nome: "Inverno e batterie", breve: "Speciale inverno", segno: SEGNI.neve, fondo: "#1c3557", testo: BIANCO, nastro: [BIANCO, "#1c3557"], prezzo: [ROSSO, BIANCO] },
  { id: "novita", nome: "Novità", segno: SEGNI.megafono, fondo: ROSSO, testo: BIANCO, nastro: [ORO, NERO], prezzo: [NERO, BIANCO] },
  { id: "fineserie", nome: "Fine serie", segno: SEGNI.cartellino, scena: "#cdd2d0", fondo: BIANCO, testo: NERO, nastro: [ROSSO, BIANCO], prezzo: [ROSSO, BIANCO] },
  { id: "kit", nome: "Kit e pacchetti", breve: "Offerta kit", segno: SEGNI.scatole, fondo: "#225c48", testo: BIANCO, nastro: [BIANCO, "#225c48"], prezzo: [ORO, NERO] },
  { id: "anni35", nome: "35 anni CRA", breve: "35 anni insieme", segno: SEGNI.regalo, scena: "#2b2d2a", fondo: ORO, testo: NERO, nastro: [ROSSO, BIANCO], prezzo: [NERO, ORO] },
  { id: "libera", nome: "Nome a scelta", breve: "", segno: SEGNI.matita, fondo: SCURO, testo: BIANCO, nastro: [ROSSO, BIANCO], prezzo: [ORO, NERO] },
];
export const campagnaDi = (id) => CAMPAGNE.find((c) => c.id === id) ?? CAMPAGNE[0];
/** La scritta che va sull'immagine, se chi scrive non ne mette una sua. */
export const scrittaDi = (c) => c.breve ?? c.nome;
export const STELLA = SEGNI.stella;
