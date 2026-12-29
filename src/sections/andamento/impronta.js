import * as api from "./api.js";

/* L'impronta e Face ID (passkey): il dialogo con il telefono.

   Nel browser resta solo un segno, «su questo dispositivo è attiva», per sapere quale pulsante mostrare:
   non è un segreto e da solo non apre niente. La chiave vera sta nel telefono, che la usa solo dopo aver
   riconosciuto la persona. */

const inTesto = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const inByte = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** Che dispositivo è, e come si chiama qui il riconoscimento. */
export function dispositivo(ua = navigator.userAgent, tocchi = navigator.maxTouchPoints, schermo = window.screen) {
  /* gli iPhone con il tasto tondo hanno lo schermo più corto */
  if (/iPhone/.test(ua)) return { nome: "iPhone", questo: "questo iPhone", come: Math.max(schermo.height, schermo.width) / Math.min(schermo.height, schermo.width) < 2 ? "Touch ID" : "Face ID" };
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && tocchi > 1)) return { nome: "iPad", questo: "questo iPad", come: "Face ID o Touch ID" };
  if (/Macintosh/.test(ua)) return { nome: "Mac", questo: "questo Mac", come: "Touch ID" };
  if (/Android/.test(ua)) return { nome: "Android", questo: "questo telefono", come: "l'impronta" };
  if (/Windows/.test(ua)) return { nome: "Computer Windows", questo: "questo computer", come: "Windows Hello" };
  return { nome: "Dispositivo", questo: "questo dispositivo", come: "l'impronta" };
}

/** Il dispositivo sa riconoscere la persona? */
export async function disponibile() {
  try { return !!(await window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable?.()); } catch { return false; }
}

/* Il segno: l'id dell'impronta attivata qui, «si» quando c'è ma non si sa quale, «dopo» per chi ha detto «Non ora». */
const nome = (utente) => `and-impronta-${utente}`;
export const segno = (utente) => { try { return localStorage.getItem(nome(utente)); } catch { return null; } };
export const segna = (utente, v) => { try { if (v) localStorage.setItem(nome(utente), v); else localStorage.removeItem(nome(utente)); } catch { /* il browser non conserva niente: resta la password */ } };
export const attivaQui = (utente) => { const s = segno(utente); return !!s && s !== "dopo"; };

const scaduta = (s) => !s || Date.now() - s.presa > 4 * 60_000;     // nel database vale cinque minuti
/** La sfida si chiede prima che la persona prema: Safari vuole che il riconoscimento parta subito dopo il tocco. */
export const prepara = async (cosa) => ({ ...(await api.improntaInizia(cosa)), presa: Date.now() });

const RIFIUTO = /NotAllowedError|AbortError/;

/** Attiva l'impronta su questo dispositivo. Torna { ok } oppure { annullato }. */
export async function attiva(utente, pronta) {
  const s = scaduta(pronta) ? await prepara("attiva") : pronta;
  let c;
  try {
    c = await navigator.credentials.create({ publicKey: {
      challenge: inByte(s.sfida), rp: { id: window.location.hostname, name: "Andamento CRA" },
      user: { id: new TextEncoder().encode(s.chi), name: s.nome, displayName: s.nome },
      pubKeyCredParams: [-7, -8, -257].map((alg) => ({ type: "public-key", alg })),
      authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "preferred", userVerification: "required" },
      excludeCredentials: s.impronte.map((id) => ({ type: "public-key", id: inByte(id) })), attestation: "none", timeout: 120_000,
    } });
  } catch (e) {
    if (e?.name === "InvalidStateError") { segna(utente, "si"); return { ok: true }; }     // qui c'è già: ce l'ha portata l'account del telefono
    return { ok: false, annullato: RIFIUTO.test(e?.name) };
  }
  const ok = await api.improntaControlla({ cosa: "attiva", nome: dispositivo().nome, risposta: {
    id: c.id, rawId: inTesto(c.rawId), type: c.type, clientExtensionResults: {},
    response: { clientDataJSON: inTesto(c.response.clientDataJSON), attestationObject: inTesto(c.response.attestationObject) },
  } });
  if (ok) segna(utente, c.id);
  return { ok };
}

/** Apre l'area. Torna { ok } oppure { ok: false, spenta }: `spenta` = l'impronta di questo dispositivo non vale più. */
export async function entra(utente, pronta) {
  const s = scaduta(pronta) ? await prepara("entra") : pronta;
  if (spenta(utente, s)) return { ok: false, spenta: true };
  let c;
  try {
    c = await navigator.credentials.get({ publicKey: {
      challenge: inByte(s.sfida), rpId: window.location.hostname, userVerification: "required", timeout: 120_000,
      allowCredentials: s.impronte.map((id) => ({ type: "public-key", id: inByte(id), transports: ["internal"] })),
    } });
  } catch { return { ok: false }; }
  const ok = await api.improntaControlla({ cosa: "entra", risposta: {
    id: c.id, rawId: inTesto(c.rawId), type: c.type, clientExtensionResults: {},
    response: { clientDataJSON: inTesto(c.response.clientDataJSON), authenticatorData: inTesto(c.response.authenticatorData),
      signature: inTesto(c.response.signature), userHandle: c.response.userHandle ? inTesto(c.response.userHandle) : undefined },
  } });
  if (ok) segna(utente, c.id);
  return { ok };
}

/** Il database non conosce più l'impronta di questo dispositivo (tolta, o password cambiata): il segno si leva. */
export function spenta(utente, s) {
  const qui = segno(utente);
  if (s.sfida && (qui === "si" || s.impronte.includes(qui))) return false;
  segna(utente, null);
  return true;
}
