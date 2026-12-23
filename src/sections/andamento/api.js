import { supabase } from "../../lib/supabase.js";

/* Le chiamate di «Andamento». Le tabelle non si leggono mai direttamente: il
   database risponde solo da queste funzioni, e ognuna ricontrolla chi chiede e
   se la password è stata scritta. Qui non si conserva niente: né nel browser
   né in memoria fuori dalla pagina. */

/** L'area si è richiusa (tempo scaduto, password cambiata): si torna alla porta. */
export class AreaChiusa extends Error {}

const GUASTO = "C'è stato un problema. Controlla la connessione e riprova.";

async function chiama(nome, parametri) {
  const { data, error } = await supabase.rpc(nome, parametri);
  if (!error) return data;
  if (error.code === "AND01") throw new AreaChiusa();
  /* Le frasi scritte da noi sono in italiano; quelle del database no, e non si mostrano. */
  const nostra = error.code === "P0001" || (error.code === "42501" && /^(non hai|solo|questo)/.test(error.message ?? ""));
  if (error.code === "57014") throw new Error("Ci ha messo troppo. Carica un anno alla volta.");
  throw new Error(nostra ? `${error.message[0].toUpperCase()}${error.message.slice(1)}.` : GUASTO);
}

export const stato = () => chiama("and_stato");
/** Il database non dice se la password è giusta (chi attacca ne approfitterebbe): si guarda subito dopo com'è lo stato. */
export const entra = async (parola) => { await chiama("and_entra", { p_parola: parola }); return stato(); };
export const esci = () => chiama("and_esci");
export const resta = () => chiama("and_resta");

export const riepilogo = ({ anno, mese, zona, agente }) => chiama("and_riepilogo", { p_anno: anno ?? null, p_zona: zona || null, p_agente: agente || null, p_mese: mese || null });
const elenco = ({ anno, mese, zona, agente }) => chiama("and_clienti", { p_anno: anno, p_zona: zona || null, p_agente: agente || null, p_mese: mese || null });
/** I clienti dell'anno. Se l'anno prima è caricato (`anni`), `prima_anno` è quanto hanno comprato in tutto quell'anno. */
export async function clienti({ anni, ...f }) {
  const [lista, prima] = await Promise.all([elenco(f), anni?.includes(f.anno - 1) ? elenco({ ...f, anno: f.anno - 1, mese: null }) : null]);
  if (!prima) return lista;
  const di = new Map(prima.map((c) => [c.codice, Number(c.ora) || 0]));
  return lista.map((c) => ({ ...c, prima_anno: di.get(c.codice) ?? 0 }));
}
export const cliente = (codice) => chiama("and_cliente", { p_codice: codice });

/** Segue dei clienti in prima persona? Può capitare anche a un manager. Se non si riesce a saperlo, vede tutti come sempre. */
export const seguoClienti = () => chiama("and_seguo");

/** Un cliente che ha cambiato codice: i due diventano uno, e si possono separare di nuovo. */
export const cercaCliente = (testo) => chiama("and_cerca", { p_testo: testo });
export const unisci = (vecchio, nuovo) => chiama("and_unisci", { p_vecchio: vecchio, p_nuovo: nuovo });
export const dividi = (vecchio) => chiama("and_dividi", { p_vecchio: vecchio });
/** Per chi conta il fatturato, fra quelli che seguono il cliente. */
export const contaPer = (codice, dipendente) => chiama("and_conta_per", { p_codice: codice, p_dipendente: dipendente });

export const persone = () => chiama("and_persone");
export const password = (dipendente, parola) => chiama("and_password", { p_dipendente: dipendente, p_parola: parola });
export const sblocca = (dipendente) => chiama("and_sblocca", { p_dipendente: dipendente });
/* La pagina a parte: un account che apre solo quest'area, senza il sito. */
export const paginaDai = (dipendente) => chiama("and_solo_dai", { p_dipendente: dipendente });
export const paginaTogli = (dipendente) => chiama("and_solo_togli", { p_dipendente: dipendente });
export const apriSito = (dipendente) => chiama("and_solo_sito", { p_dipendente: dipendente });

export const contenuto = () => chiama("and_contenuto");
/** `fino`: il giorno a cui si ferma il file («2026-12-23»), se lo dice. */
export const carica = ({ voce, origine, righe, sostituisci, prova, fino }) =>
  chiama("and_carica", { p_voce: voce, p_origine: origine, p_righe: righe, p_sostituisci: sostituisci, p_prova: prova, p_fino: fino ?? null });
export const togli = (voce, anno) => chiama("and_togli", { p_voce: voce, p_anno: anno });
export const annulla = (id) => chiama("and_annulla", { p_caricamento: id });
