import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { giro } from "./lavoro.js";

/* «Ordini ai fornitori» ↔ schede «filtri» e «kit» del foglio Google «Listini L2F e acquisti».
 *
 *   POST {}                  allinea foglio e Ordini
 *   POST { scelte: [...] }   lo stesso, applicando le decisioni prese sulla pagina
 *                            ({ tipo, id, campo, tieni: "ordini" | "foglio", foglio, ordini })
 *
 * Che cosa è cambiato lo calcola il server (confronta.js): dal browser non arriva nessun
 * prezzo da scrivere. Escono solo le colonne della vista ord_foglio_atteso: mai il prezzo
 * d'acquisto. I prezzi dei due siti non cambiano qui: cambiano con sync-catalogo.
 *
 * Chi può: le stesse persone che vedono la sezione (ordini_fornitori_ok()).
 * Secret: GOOGLE_SA_KEY (lo stesso di sync-catalogo). Id del foglio: CATALOGO_SPREADSHEET_ID,
 * oppure app_config.acquisti_spreadsheet_id (dal 27/11/2026 è lo stesso foglio).
 */

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

/* ---------- token Google del service account (come in acquisti-foglio) ---------- */
function b64url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function pemToPkcs8(pem: string): Uint8Array {
  const body = pem.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, "").replace(/\s+/g, "");
  return Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
}
async function tokenGoogle(saRaw: string): Promise<string> {
  let sa: { client_email?: string; private_key?: string };
  try { sa = JSON.parse(saRaw); } catch { throw new Error("GOOGLE_SA_KEY non è un JSON valido"); }
  if (!sa.client_email || !sa.private_key) throw new Error("GOOGLE_SA_KEY senza client_email/private_key");
  const now = Math.floor(Date.now() / 1000);
  const enc = new TextEncoder();
  const unsigned = `${b64url(enc.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })))}.${b64url(enc.encode(JSON.stringify({
    iss: sa.client_email, scope: "https://www.googleapis.com/auth/spreadsheets",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
  })))}`;
  const key = await crypto.subtle.importKey("pkcs8", pemToPkcs8(sa.private_key).buffer as ArrayBuffer, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(unsigned)));
  const resp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${b64url(sig)}` }),
  });
  const data = await resp.json();
  if (!resp.ok || !data.access_token) throw new Error(`token Google rifiutato: ${data.error_description ?? data.error ?? resp.status}`);
  return data.access_token as string;
}

/** Accetta l'id puro o l'indirizzo intero del foglio. */
function idFoglio(v: string): string {
  const s = v.trim();
  const m = s.match(/\/spreadsheets\/d\/([a-zA-Z0-9\-_]+)/);
  return m ? m[1] : s.split(/[/?#]/)[0];
}

type Scelta = { tipo: string; id: string; campo: string; tieni: string; foglio?: number; ordini?: number };
function scelteValide(x: unknown): Scelta[] {
  if (!Array.isArray(x)) return [];
  return x.slice(0, 500).filter((s) =>
    s && ["filtro", "kit"].includes(s.tipo) && typeof s.id === "string" &&
    ["listino", "netto", "riga"].includes(s.campo) && ["ordini", "foglio"].includes(s.tieni));
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "usa POST" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const utente = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user } } = await utente.auth.getUser();
    if (!user) return json({ error: "Devi accedere." }, 401);
    const { data: puo, error: ePuo } = await utente.rpc("ordini_fornitori_ok");
    if (ePuo || puo !== true) return json({ error: "Non hai accesso agli ordini ai fornitori." }, 403);

    const saRaw = Deno.env.get("GOOGLE_SA_KEY");
    if (!saRaw) return json({ error: "Manca il secret GOOGLE_SA_KEY." }, 500);
    const servizio = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    let id = Deno.env.get("CATALOGO_SPREADSHEET_ID") ?? "";
    if (!id) {
      const { data: cfg } = await servizio.from("app_config").select("value").eq("key", "acquisti_spreadsheet_id").maybeSingle();
      id = String(cfg?.value ?? "");
    }
    id = idFoglio(id);
    if (!id) return json({ error: "Manca l'id del foglio nelle impostazioni." }, 500);

    const body = await req.json().catch(() => ({}));
    const token = await tokenGoogle(saRaw);

    const google = async (metodo: string, percorso: string, corpo?: unknown) => {
      const resp = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}${percorso}`, {
        method: metodo,
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok) return data;
      const msg = data?.error?.message ?? `errore ${resp.status}`;
      if (resp.status === 403) throw new Error(`L'account del sito non può ${metodo === "POST" ? "modificare" : "leggere"} il foglio: controlla la condivisione. (${msg})`);
      if (resp.status === 404) throw new Error("Foglio non trovato.");
      throw new Error(`Google Sheets: ${msg}`);
    };
    const chiama = async (nome: string, argomenti: Record<string, unknown>) => {
      const { data, error } = await servizio.rpc(nome, argomenti);
      if (error) throw new Error(error.message);
      return data;
    };

    const esito = await giro({
      google,
      db: {
        inizia: () => chiama("ord_foglio_inizia", { p_secondi: 60 }),
        chiudi: (chiave: string, p: unknown) => chiama("ord_foglio_chiudi", { p_chiave: chiave, p }),
        lascia: (chiave: string) => chiama("ord_foglio_lascia", { p_chiave: chiave }),
      },
      scelte: scelteValide(body?.scelte),
    });
    if (esito.occupato) return json({ error: "Il foglio è occupato da un altro aggiornamento. Riprova tra poco.", occupato: true }, 409);
    return json({ ok: true, ora: new Date().toISOString(), ...esito });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
