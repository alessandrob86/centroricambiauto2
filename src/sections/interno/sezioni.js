/* Le sezioni dell'area interna: i conti, senza React (si provano da soli).

   Un'area sola al posto di due pagine (area interna e back-office): sei
   sezioni divise per mestiere, e dentro ogni sezione le sue voci. Una voce
   apre o una scheda dell'area interna (#/interno/<codice>, i moduli della
   tabella `moduli_interni`) o un pannello del back-office (#/admin/<codice>).

   Qui si decide solo cosa MOSTRARE. Chi può fare cosa lo decidono i permessi
   dei moduli e le regole del database: una voce in più non dà un permesso. */

/** `chi`: assente = chi ha il modulo; «gestisce» = admin, manager, finanza;
 *  «admin» = solo amministratore. `seManca`: la voce c'è solo per chi NON ha
 *  quel modulo (i clienti si gestiscono anche con la pagina spenta). */
export const SEZIONI = [
  { codice: "mia", nome: "La mia pagina", corto: "Home", icona: "timer", voci: [
    { pagina: "interno", codice: "home", nome: "La mia pagina" },
  ] },
  { codice: "banco", nome: "Al banco", icona: "wrench", voci: [
    { pagina: "interno", codice: "ricambi", nome: "Ricambi" },
    { pagina: "interno", codice: "lub", nome: "Lubrificanti" },
  ] },
  { codice: "fornitori", nome: "Ordini ai fornitori", icona: "truck", voci: [
    { pagina: "interno", codice: "ordini_fornitori", nome: "Ordini ai fornitori" },
  ] },
  { codice: "vendite", nome: "Vendite", icona: "megaphone", voci: [
    { pagina: "interno", codice: "schede", nome: "Materiale e promozioni" },
    { pagina: "interno", codice: "bacheca", nome: "Annunci" },
    { pagina: "interno", codice: "statistiche", nome: "Statistiche" },
  ] },
  { codice: "negozio", nome: "Negozio online", icona: "store", voci: [
    { pagina: "admin", codice: "ordini", nome: "Ordini dal negozio", chi: "admin" },
    { pagina: "admin", codice: "prodotti", nome: "Prodotti e prezzi", chi: "admin" },
    { pagina: "admin", codice: "impostazioni", nome: "Foglio e categorie", chi: "admin" },
  ] },
  { codice: "amministrazione", nome: "Amministrazione", icona: "users", voci: [
    { pagina: "interno", codice: "clienti", nome: "Clienti" },
    { pagina: "admin", codice: "officine", nome: "Clienti", chi: "gestisce", seManca: "clienti" },
    { pagina: "admin", codice: "personale", nome: "Persone e permessi", chi: "admin" },
    { pagina: "admin", codice: "attivita", nome: "Accessi al sito", chi: "admin" },
  ] },
];

/** Non sta nella barra: si apre toccando la propria foto. */
export const FUORI_BARRA = new Set(["profilo"]);

/** Le sezioni che questa persona vede, con le sole voci che le spettano.
 *  Un modulo nuovo che nessuno ha ancora messo in una sezione non sparisce:
 *  ha una sezione sua, col suo nome: «Altre pagine» non diceva che cosa c'era. */
export function sezioniVisibili(schede, { isAdmin = false, puoGestire = false } = {}) {
  const abilitate = new Map((schede ?? []).map((s) => [s.codice, s]));
  const puo = (v) => {
    if (v.pagina === "interno") return abilitate.has(v.codice);
    if (v.seManca && abilitate.has(v.seManca)) return false;
    return v.chi === "admin" ? isAdmin : isAdmin || puoGestire;
  };
  const out = SEZIONI
    .map((s) => ({ ...s, voci: s.voci.filter(puo) }))
    .filter((s) => s.voci.length > 0)
    /* un manager in «Amministrazione» ha solo i clienti: si chiama per nome */
    .map((s) => (s.codice === "amministrazione" && s.voci.length === 1 ? { ...s, nome: s.voci[0].nome } : s));
  const sistemate = new Set(SEZIONI.flatMap((s) => s.voci).filter((v) => v.pagina === "interno").map((v) => v.codice));
  const orfane = (schede ?? []).filter((s) => !sistemate.has(s.codice) && !FUORI_BARRA.has(s.codice));
  for (const s of orfane) out.push({ codice: `solo-${s.codice}`, nome: s.nome, icona: "menu", voci: [{ pagina: "interno", codice: s.codice, nome: s.nome }] });
  return out;
}

const uguali = (a, b) => a?.pagina === b?.pagina && a?.codice === b?.codice;

/** La sezione e la voce in cui ci si trova, o null (per esempio sul profilo). */
export function doveSono(sezioni, qui) {
  for (const sezione of sezioni) {
    const voce = sezione.voci.find((v) => uguali(v, qui));
    if (voce) return { sezione, voce };
  }
  return null;
}

/** L'indirizzo di una voce, per `onNavigate`. */
export const rotta = (v) => `${v.pagina}/${v.codice}`;

/** Le voci fisse in basso sul telefono; tutto il resto sta in «Menu». */
const IN_BASSO = ["mia", "banco", "vendite"];

export function barraTelefono(sezioni) {
  return {
    fisse: IN_BASSO.map((c) => sezioni.find((s) => s.codice === c)).filter(Boolean),
    altre: sezioni.filter((s) => !IN_BASSO.includes(s.codice)),
  };
}
