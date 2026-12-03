import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { COLONNE_SITO, formulaMargine, intervalli, leggiScheda, lettera, posizioniColonneSito } from "./foglio.js";

/* Le schede «acq_…» del foglio Google «Listini L2F e acquisti» ↔ comparatore lubrificanti dell'area interna.
 *
 * Dal 27/11/2026 è il foglio unico: le schede del catalogo (batterie, lampade, lubrificanti, filtri,
 * pastiglie) le legge sync-catalogo, queste «acq_» le legge questa funzione. Contiene i prezzi
 * d'acquisto: è condiviso solo con chi li deve vedere e con il service account.
 *
 *   POST { azione: "leggi" }
 *     legge le schede «acq_<marchio>» e restituisce le righe. NON scrive nel database: il
 *     confronto e la conferma li fa la pagina «Listini e condizioni», che poi salva con la
 *     funzione SQL mod_lub_applica_costi (una transazione, regole di accesso del database).
 *
 *   POST { azione: "scrivi", schede: [{ scheda, righe: [{ codice, acquisto, vendita, magazzino, evidenzia }] }] }
 *     scrive in fondo a ogni scheda le colonne Acquisto €/pz, Vendita €/pz, Margine % (formula)
 *     e Magazzino, e colora le righe con evidenzia = true.
 *
 * Solo amministratori (is_admin() del database). Secret: GOOGLE_SA_KEY (lo stesso di sync-catalogo).
 * Id del foglio: app_config.acquisti_spreadsheet_id (o env ACQUISTI_SPREADSHEET_ID).
 */

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

/* ---------- token Google del service account (lettura e scrittura dei fogli) ---------- */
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

/* ---------- Sheets API ---------- */
const API = "https://sheets.googleapis.com/v4/spreadsheets";
const q = (titolo: string) => `'${titolo.replace(/'/g, "''")}'`;

async function google(url: string, token: string, init: RequestInit = {}) {
  const resp = await fetch(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}`, "Content-Type": "application/json" } });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const msg = data?.error?.message ?? `errore ${resp.status}`;
    if (resp.status === 403) throw new Error(`L'account del sito non ha i permessi di ${init.method === "POST" || init.method === "PUT" ? "modifica" : "lettura"} sul foglio: controlla la condivisione. (${msg})`);
    if (resp.status === 404) throw new Error("Foglio non trovato: controlla l'id in app_config.acquisti_spreadsheet_id.");
    throw new Error(`Google Sheets: ${msg}`);
  }
  return data;
}

type Scheda = { sheetId: number; title: string; gridProperties?: { columnCount?: number } };

async function schedeAcquisto(id: string, token: string): Promise<Scheda[]> {
  const meta = await google(`${API}/${encodeURIComponent(id)}?fields=sheets.properties(sheetId,title,gridProperties)`, token);
  return (meta.sheets ?? [])
    .map((s: { properties: Scheda }) => s.properties)
    .filter((p: Scheda) => /^acq_/i.test(p.title));
}

async function leggi(id: string, token: string) {
  const schede = await schedeAcquisto(id, token);
  if (!schede.length) return { schede: [] };
  const params = schede.map((s: { title: string }) => `ranges=${encodeURIComponent(q(s.title))}`).join("&");
  const data = await google(`${API}/${encodeURIComponent(id)}/values:batchGet?${params}&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`, token);
  return {
    schede: schede.map((s: { title: string }, i: number) => {
      const letta = leggiScheda((data.valueRanges?.[i]?.values ?? []) as unknown[][]);
      return { scheda: s.title, ...letta };
    }),
  };
}

type RigaSito = { codice: string; acquisto: number | null; vendita: number | null; magazzino: string | null; evidenzia: boolean };

type Rinomina = { da: string; a: string };

async function scrivi(id: string, token: string, richiesta: { scheda: string; righe: RigaSito[]; rinomina?: Rinomina[] }[]) {
  const schede = await schedeAcquisto(id, token);
  const perTitolo = new Map(schede.map((s) => [s.title, s]));
  const valori: { range: string; values: unknown[][] }[] = [];
  const allarga: unknown[] = [];
  const formati: unknown[] = [];
  const esito: { scheda: string; righe: number; evidenziate: number }[] = [];
  const params = richiesta.map((r) => `ranges=${encodeURIComponent(q(r.scheda))}`).join("&");
  const lette = await google(`${API}/${encodeURIComponent(id)}/values:batchGet?${params}&valueRenderOption=UNFORMATTED_VALUE`, token);

  richiesta.forEach((r, i) => {
    const s = perTitolo.get(r.scheda);
    if (!s) return;
    const celle = (lette.valueRanges?.[i]?.values ?? []) as unknown[][];
    const titoli = (celle[0] ?? []).map((t) => String(t ?? ""));
    const iCodice = titoli.findIndex((t) => t.trim().toLowerCase() === "codice");
    const iLitri = titoli.findIndex((t) => t.trim().toLowerCase() === "litri");
    if (iCodice < 0) return;
    const pos = posizioniColonneSito(titoli) as Record<string, number>;
    const [cA, cV, cM, cG] = COLONNE_SITO.map((n) => pos[n]);
    const prima = Math.min(cA, cV, cM, cG);
    const ultima = Math.max(cA, cV, cM, cG);
    const perCodice = new Map(r.righe.map((x) => [String(x.codice).trim().toUpperCase(), x]));
    const nRighe = celle.length;
    const blocco: unknown[][] = [];
    const daColorare: number[] = [];
    for (let k = 0; k < nRighe; k++) {
      const riga = new Array(ultima - prima + 1).fill("");
      if (k === 0) {
        COLONNE_SITO.forEach((n) => { riga[pos[n] - prima] = n; });
      } else {
        const codice = String(celle[k]?.[iCodice] ?? "").trim().toUpperCase();
        const x = codice ? perCodice.get(codice) : undefined;
        if (x) {
          if (x.acquisto != null) riga[cA - prima] = Math.round(x.acquisto * 100) / 100;
          if (x.vendita != null) riga[cV - prima] = Math.round(x.vendita * 100) / 100;
          riga[cM - prima] = formulaMargine(k + 1, cA, cV);
          riga[cG - prima] = x.magazzino ?? "";
          if (x.evidenzia) daColorare.push(k + 1);
        }
      }
      blocco.push(riga);
    }
    valori.push({ range: `${q(s.title)}!${lettera(prima)}1:${lettera(ultima)}${nRighe}`, values: blocco });
    /* Titoli di colonna da correggere (es. L2F «Listino €/L» → «Netto €/L»): solo titoli esistenti
       e mai le colonne scritte dal sito. */
    for (const x of r.rinomina ?? []) {
      const c = titoli.findIndex((t) => t.trim() === String(x.da ?? "").trim());
      if (c >= 0 && c < prima && String(x.a ?? "").trim()) valori.push({ range: `${q(s.title)}!${lettera(c)}1`, values: [[String(x.a).trim()]] });
    }

    const sid = s.sheetId;
    /* Se la scheda ha meno colonne di quelle che servono, prima si allarga. */
    const colonneOra = s.gridProperties?.columnCount ?? 0;
    if (ultima + 1 > colonneOra) allarga.push({ appendDimension: { sheetId: sid, dimension: "COLUMNS", length: ultima + 1 - colonneOra } });
    formati.push({ updateDimensionProperties: { range: { sheetId: sid, dimension: "COLUMNS", startIndex: prima, endIndex: ultima + 1 }, properties: { pixelSize: 110 }, fields: "pixelSize" } });
    const tutta = { sheetId: sid, startRowIndex: 1, endRowIndex: nRighe, startColumnIndex: 0, endColumnIndex: ultima + 1 };
    formati.push(
      { repeatCell: { range: tutta, cell: { userEnteredFormat: { backgroundColor: { red: 1, green: 1, blue: 1 } } }, fields: "userEnteredFormat.backgroundColor" } },
      ...intervalli(daColorare).map(([da, a]) => ({
        repeatCell: {
          range: { sheetId: sid, startRowIndex: da - 1, endRowIndex: a, startColumnIndex: 0, endColumnIndex: ultima + 1 },
          cell: { userEnteredFormat: { backgroundColor: { red: 0.851, green: 0.918, blue: 0.827 } } },
          fields: "userEnteredFormat.backgroundColor",
        },
      })),
      {
        repeatCell: {
          range: { sheetId: sid, startRowIndex: 0, endRowIndex: 1, startColumnIndex: prima, endColumnIndex: ultima + 1 },
          cell: { userEnteredFormat: { backgroundColor: { red: 0.122, green: 0.22, blue: 0.392 }, textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } }, horizontalAlignment: "CENTER", wrapStrategy: "WRAP" } },
          fields: "userEnteredFormat.backgroundColor,userEnteredFormat.textFormat.bold,userEnteredFormat.textFormat.foregroundColor,userEnteredFormat.horizontalAlignment,userEnteredFormat.wrapStrategy",
        },
      },
      ...[cA, cV].map((c) => ({
        repeatCell: { range: { sheetId: sid, startRowIndex: 1, endRowIndex: nRighe, startColumnIndex: c, endColumnIndex: c + 1 }, cell: { userEnteredFormat: { numberFormat: { type: "NUMBER", pattern: "0.00" } } }, fields: "userEnteredFormat.numberFormat" },
      })),
      { repeatCell: { range: { sheetId: sid, startRowIndex: 1, endRowIndex: nRighe, startColumnIndex: cM, endColumnIndex: cM + 1 }, cell: { userEnteredFormat: { numberFormat: { type: "PERCENT", pattern: "0.0%" } } }, fields: "userEnteredFormat.numberFormat" } },
    );
    /* «Litri» col formato automatico: «1» e «0,85», senza la virgola finale di «0.###». */
    if (iLitri >= 0) {
      formati.push({ repeatCell: { range: { sheetId: sid, startRowIndex: 1, endRowIndex: nRighe, startColumnIndex: iLitri, endColumnIndex: iLitri + 1 }, cell: { userEnteredFormat: {} }, fields: "userEnteredFormat.numberFormat" } });
    }
    esito.push({ scheda: s.title, righe: r.righe.length, evidenziate: daColorare.length });
  });

  if (allarga.length) {
    await google(`${API}/${encodeURIComponent(id)}:batchUpdate`, token, { method: "POST", body: JSON.stringify({ requests: allarga }) });
  }
  if (valori.length) {
    await google(`${API}/${encodeURIComponent(id)}/values:batchUpdate`, token, {
      method: "POST", body: JSON.stringify({ valueInputOption: "USER_ENTERED", data: valori }),
    });
  }
  if (formati.length) {
    await google(`${API}/${encodeURIComponent(id)}:batchUpdate`, token, { method: "POST", body: JSON.stringify({ requests: formati }) });
  }
  return { schede: esito };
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
    const { data: admin, error: eAdmin } = await utente.rpc("is_admin");
    if (eAdmin || admin !== true) return json({ error: "Solo l'amministratore può aggiornare dal foglio." }, 403);

    const saRaw = Deno.env.get("GOOGLE_SA_KEY");
    if (!saRaw) return json({ error: "Manca il secret GOOGLE_SA_KEY." }, 500);
    let id = Deno.env.get("ACQUISTI_SPREADSHEET_ID") ?? "";
    if (!id) {
      const servizio = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      const { data: cfg } = await servizio.from("app_config").select("value").eq("key", "acquisti_spreadsheet_id").maybeSingle();
      id = String(cfg?.value ?? "").trim();
    }
    const m = id.match(/\/spreadsheets\/d\/([a-zA-Z0-9\-_]+)/);
    if (m) id = m[1];
    if (!id) return json({ error: "Manca l'id del foglio (app_config.acquisti_spreadsheet_id)." }, 500);

    const body = await req.json().catch(() => ({}));
    const token = await tokenGoogle(saRaw);
    const link = `https://docs.google.com/spreadsheets/d/${id}/edit`;
    if (body?.azione === "leggi") return json({ link, ...(await leggi(id, token)) });
    if (body?.azione === "scrivi") {
      if (!Array.isArray(body.schede)) return json({ error: "schede mancanti" }, 400);
      return json({ link, ...(await scrivi(id, token, body.schede)) });
    }
    return json({ error: "azione sconosciuta: usa «leggi» o «scrivi»" }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
