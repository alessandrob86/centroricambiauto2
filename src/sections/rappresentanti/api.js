import { supabase } from "../../lib/supabase.js";
import { chiama as funzione } from "../../lib/funzioni.js";

/* Le chiamate di «Rappresentanti». Come per Andamento, le tabelle non si leggono mai direttamente:
   ogni funzione ricontrolla chi chiede e di chi è il cliente (team/sql/rappresentanti.sql). */

const GUASTO = "C'è stato un problema. Controlla la connessione e riprova.";
async function chiama(nome, parametri) {
  const { data, error } = await supabase.rpc(nome, parametri);
  if (!error) return data;
  const nostra = error.code === "P0001" || (error.code === "42501" && /^(non hai|questo)/.test(error.message ?? ""));
  throw new Error(nostra ? `${error.message[0].toUpperCase()}${error.message.slice(1)}.` : GUASTO);
}

export const inizio = () => chiama("rap_inizio");
export const clienti = (agente) => chiama("rap_clienti", { p_agente: agente ?? null });
export const salvaPunti = (punti, agente) => chiama("rap_punti", { p_punti: punti, p_agente: agente ?? null });
export const sedi = (officina) => chiama("rap_sedi", { p_officina: officina });
export const confermaSede = (officina, id, lat, lon) => chiama("rap_sede_conferma", { p_officina: officina, p_id: id ?? null, p_lat: lat, p_lon: lon });
export const nuovaSede = (officina, { nome, via, cap, citta, provincia, lat, lon }) =>
  chiama("rap_sede_nuova", { p_officina: officina, p_nome: nome || null, p_via: via, p_cap: cap || null, p_citta: citta, p_provincia: provincia || null, p_lat: lat, p_lon: lon, p_usa: true });
export const togliSede = (id) => chiama("rap_sede_togli", { p_id: id });

export const giro = (lunedi, agente) => chiama("rap_giro", { p_lunedi: lunedi, p_agente: agente ?? null });
export const salvaGiro = (lunedi, dati, versione, agente) => chiama("rap_giro_salva", { p_lunedi: lunedi, p_dati: dati, p_versione: versione ?? 0, p_agente: agente ?? null });
export const visita = (officina, giorno, fatta) => chiama("rap_visita", { p_officina: officina, p_giorno: giorno, p_fatta: fatta });

export const promozioni = () => chiama("rap_promozioni");
export const promozione = (scheda) => chiama("rap_promozione", { p_scheda: scheda });
export const promoCliente = (officina) => chiama("rap_promo_cliente", { p_officina: officina });
export const diceNo = (scheda, officina, note) => chiama("rap_promo_no", { p_scheda: scheda, p_officina: officina, p_note: note || null });
export const riapri = (scheda, officina) => chiama("rap_promo_riapri", { p_scheda: scheda, p_officina: officina });
/** La proposta parte per l'ufficio ordini, com'è sempre stato: al cliente non arriva niente. */
export const proponi = ({ scheda, officina, quantita, note, documento }) =>
  funzione("invia-proposta-scheda", { scheda_id: scheda, officina_id: officina, quantita, note: note || null, documento: documento || null }, "Proposta non inviata. Controlla la connessione e riprova.");

/** Le locandine stanno in un deposito privato: l'indirizzo vale un'ora. */
export async function immagine(percorso) {
  if (!percorso) return null;
  if (/^https?:\/\//i.test(percorso)) return percorso;
  const { data } = await supabase.storage.from("cra-interno").createSignedUrl(percorso, 3600);
  return data?.signedUrl ?? null;
}
