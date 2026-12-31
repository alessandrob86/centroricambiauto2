/* Le voci della dispensa dei lubrificanti (regole in src/lib/dispensa.js).
   Sul dispositivo vanno marchi, oli e alternative; prezzi, costi e condizioni mai:
   quelli vivono in memoria e spariscono chiudendo la pagina. */
export const CATALOGO = {
  chiave: "lub:catalogo",
  leggi: async () => (await import("./api.js")).caricaCatalogo(),
  perDisco: (d) => ({ ...d, prezzi: [], prezziCasa: [], prezziInArrivo: true }),
};
export const ACQUISTO = { chiave: "lub:acquisto", leggi: async () => (await import("./api.js")).caricaAcquisto() };
