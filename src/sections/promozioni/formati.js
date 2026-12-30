/* Le forme dell'immagine, con il posto di ogni cosa nella bozza. Le stesse chiavi
   stanno in supabase/functions/crea-immagine-promo, con la misura da chiedere.

   `testa` è la striscia in cima, in parti dell'altezza, che ChatGPT lascia libera
   per i loghi veri. `u` è la misura dei caratteri rispetto alla forma «Per il
   sito»; `base` è dove si appoggia il cartellino del prezzo. */
export const FORMATI = {
  sito: { nome: "Per il sito", nota: "le schede", w: 1600, h: 1200, testa: 0.15, u: 1, lato: true,
    scena: [600, 0, 1000, 1200], fascia: [[0, 0], [800, 0], [640, 1200], [0, 1200]], logo: { x: 72, y: 66, h: 100 }, nastro: { y: 226, h: 78 },
    testo: { x: 72, y: 356, w: 580, fino: 812 }, prezzo: { x: 0, base: 1056, max: 900, h: 214 }, fine: { x: 72, y: 1132, w: 560 }, marchi: { x: 1552, y: 48, w: 208, h: 112 } },
  whatsapp: { nome: "WhatsApp", nota: "quadrata, anche Instagram", w: 1500, h: 1500, testa: 0.13, u: 1,
    scena: [0, 0, 1500, 1010], fascia: [[0, 985], [1500, 895], [1500, 1500], [0, 1500]], logo: { x: 56, y: 42, h: 92, linguetta: [[0, 0], [580, 0], [536, 176], [0, 176]] }, nastro: { y: 924, h: 84 },
    testo: { x: 72, y: 1062, w: 780, fino: 1390 }, prezzo: { x: 1500, base: 1300, max: 640, h: 214, destra: true }, fine: { x: 72, y: 1444, w: 1000 }, marchi: { x: 1452, y: 42, w: 208, h: 112 } },
  stato: { nome: "Stato WhatsApp", nota: "e storie", w: 1080, h: 1920, testa: 0.15, u: 0.92,
    scena: [0, 0, 1080, 1060], fascia: [[0, 1030], [1080, 960], [1080, 1920], [0, 1920]], logo: { x: 44, y: 150, h: 82, linguetta: [[0, 110], [510, 110], [472, 272], [0, 272]] }, nastro: { y: 972, h: 78 },
    testo: { x: 60, y: 1100, w: 960, fino: 1440 }, prezzo: { x: 0, base: 1664, max: 860, h: 210 }, fine: { x: 60, y: 1744, w: 960 }, marchi: { x: 1040, y: 142, w: 160, h: 88 } },
  banner: { nome: "Banner", nota: "largo, per siti ed email", w: 1920, h: 640, testa: 0.23, u: 0.72, lato: true,
    scena: [1180, 0, 740, 640], fascia: [[0, 0], [1330, 0], [1220, 640], [0, 640]], logo: { x: 56, y: 40, h: 72 }, nastro: { y: 142, h: 56 },
    testo: { x: 56, y: 232, w: 640, fino: 540 }, prezzo: { x: 742, base: 424, max: 520, h: 180, sciolto: true }, fine: { x: 56, y: 592, w: 640 }, marchi: { x: 1892, y: 28, w: 144, h: 78 } },
  social: { nome: "Facebook", nota: "post con un link", w: 1800, h: 945, testa: 0.17, u: 0.86, lato: true,
    scena: [720, 0, 1080, 945], fascia: [[0, 0], [900, 0], [760, 945], [0, 945]], logo: { x: 64, y: 50, h: 82 }, nastro: { y: 176, h: 66 },
    testo: { x: 64, y: 284, w: 660, fino: 640 }, prezzo: { x: 0, base: 828, max: 860, h: 180 }, fine: { x: 64, y: 892, w: 640 }, marchi: { x: 1760, y: 38, w: 176, h: 95 } },
  schermo: { nome: "Schermo", nota: "TV e monitor in negozio", w: 1920, h: 1080, testa: 0.15, u: 0.95, lato: true,
    scena: [760, 0, 1160, 1080], fascia: [[0, 0], [960, 0], [800, 1080], [0, 1080]], logo: { x: 72, y: 58, h: 92 }, nastro: { y: 202, h: 74 },
    testo: { x: 72, y: 324, w: 690, fino: 740 }, prezzo: { x: 0, base: 944, max: 900, h: 204 }, fine: { x: 72, y: 1016, w: 660 }, marchi: { x: 1872, y: 44, w: 200, h: 108 } },
  volantino: { nome: "Volantino A4", nota: "da stampare", w: 1414, h: 2000, testa: 0.11, u: 1.14,
    scena: [0, 0, 1414, 1120], fascia: [[0, 1085], [1414, 1000], [1414, 2000], [0, 2000]], logo: { x: 60, y: 46, h: 104, linguetta: [[0, 0], [650, 0], [602, 200], [0, 200]] }, nastro: { y: 1016, h: 94 },
    testo: { x: 76, y: 1170, w: 1262, fino: 1560 }, prezzo: { x: 0, base: 1836, max: 1100, h: 250 }, fine: { x: 76, y: 1928, w: 1262 }, marchi: { x: 1362, y: 46, w: 208, h: 114 } },
};
