import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { verifyAuthenticationResponse, verifyRegistrationResponse } from "npm:@simplewebauthn/server@14.2.1";

/* «Andamento» con l'impronta o Face ID: controlla la firma fatta dal telefono.
 *
 * L'impronta e il volto non arrivano mai qui: restano nel telefono, che manda solo una firma.
 * Chi chiede e quale sfida stava usando lo dice il database, con il gettone della persona;
 * l'esito si scrive con la chiave di servizio, che ha soltanto questa funzione.
 *
 * Riceve { cosa: "attiva" | "entra", risposta, nome }. Risponde { ok }: il perché di un no
 * resta nei registri, a chi prova non si spiega niente.
 */

/* Gli indirizzi del sito. Un'impronta vale solo su quello dove è stata attivata. */
const SITI = (Deno.env.get("ANDAMENTO_SITI") ??
  "https://spontaneous-duckanoo-35348b.netlify.app,https://www.centroricambiautosrl.it,https://centroricambiautosrl.it").split(",");

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const scrivi = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const leggi = (t: string) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function controlla(gettone: string, corpo: any): Promise<boolean> {
  const { cosa, risposta, nome } = corpo ?? {};
  if ((cosa !== "attiva" && cosa !== "entra") || typeof risposta?.id !== "string") return false;
  const { challenge, origin } = JSON.parse(new TextDecoder().decode(leggi(risposta.response.clientDataJSON)));
  if (typeof challenge !== "string" || !SITI.includes(origin)) return false;
  const sito = new URL(origin).hostname;

  const url = Deno.env.get("SUPABASE_URL")!, solo = { auth: { persistSession: false, autoRefreshToken: false } };
  const lui = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { ...solo, global: { headers: { Authorization: gettone } } });
  const { data: preso, error } = await lui.rpc("and_impronta_prendi", { p_cosa: cosa, p_sfida: challenge, p_id: cosa === "entra" ? risposta.id : null });
  if (error) throw error;
  if (!preso) return false;

  const servizio = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, solo);
  const chi = { p_sessione: preso.sessione, p_dipendente: preso.dipendente };
  const attesi = { response: risposta, expectedChallenge: challenge, expectedOrigin: origin, expectedRPID: sito, requireUserVerification: true };

  if (cosa === "attiva") {
    const v = await verifyRegistrationResponse(attesi);
    if (!v.verified) return false;
    const c = v.registrationInfo.credential;
    const r = await servizio.rpc("and_impronta_salva", {
      ...chi, p_id: c.id, p_chiave: scrivi(c.publicKey), p_contatore: c.counter, p_nome: String(nome ?? "").slice(0, 40), p_sito: sito,
    });
    if (r.error) throw r.error;
    return r.data === true;
  }

  if (preso.sito !== sito) return false;
  const v = await verifyAuthenticationResponse({
    ...attesi, credential: { id: risposta.id, publicKey: leggi(preso.chiave), counter: Number(preso.contatore) },
  });
  if (!v.verified) return false;
  const r = await servizio.rpc("and_impronta_apri", { ...chi, p_id: risposta.id, p_contatore: v.authenticationInfo.newCounter });
  if (r.error) throw r.error;
  return r.data === true;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ ok: false }, 405);
  const gettone = req.headers.get("Authorization");
  if (!gettone) return json({ ok: false }, 401);
  try {
    return json({ ok: await controlla(gettone, await req.json()) });
  } catch (e) {
    console.error("andamento-impronta:", (e as Error)?.message ?? e);
    return json({ ok: false });
  }
});
