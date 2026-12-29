import React from "react";
import { supabase } from "./supabase.js";

const { createContext, useContext, useEffect, useState, useCallback } = React;

/**
 * Contesto auth CRA — port del pattern l2f sull'anagrafica condivisa.
 *
 * Un account può essere DUE cose, e non sono la stessa:
 *
 *   `officine`   — il CLIENTE. stato ('in_attesa'|'attiva'|'sospesa'),
 *                  origine ('cra'|'l2f'), cra_abilitata / l2f_abilitata,
 *                  is_admin.
 *   `dipendenti` — il PERSONALE CRA. ruolo (admin, manager, rappresentante,
 *                  centralino, dipendente) e filiale (`zona_id`).
 *
 * Un dipendente non ha una riga officine: senza questa distinzione finirebbe
 * nel cancello "account in attesa di attivazione", che è pensato per i
 * clienti non ancora approvati.
 *
 * "Attiva su CRA" = stato 'attiva' E cra_abilitata (la RLS applica lo
 * stesso cancello lato database: qui serve solo a far combaciare la UI).
 */
const AuthContext = createContext(undefined);

export const AuthProvider = ({ children }) => {
  const [session, setSession] = useState(null);
  const [officina, setOfficina] = useState(null);
  const [dipendente, setDipendente] = useState(null);
  const [avvio, setAvvio] = useState(null);
  const [andamento, setAndamento] = useState(false);
  const [loading, setLoading] = useState(true);

  /** Carica in parallelo le due identità possibili dell'utente e il posto
   *  dove vuole atterrare. Le tre domande partono insieme: in fila
   *  costerebbero tre giri di rete a ogni apertura di pagina. */
  const loadProfilo = useCallback(async (userId) => {
    if (!userId) {
      setOfficina(null);
      setDipendente(null);
      setAvvio(null);
      return null;
    }
    const [off, dip, av] = await Promise.all([
      supabase.from("officine").select("*").eq("user_id", userId).maybeSingle(),
      supabase.from("dipendenti").select("*, zone(id, nome)").eq("user_id", userId).eq("attivo", true).maybeSingle(),
      supabase.rpc("avvio_utente"),
    ]);
    setOfficina(off.data ?? null);
    setDipendente(dip.data ?? null);
    const dove = av.data ?? null;
    setAvvio(dove);
    return dove;
  }, []);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      await loadProfilo(data.session?.user?.id);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      loadProfilo(s?.user?.id);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfilo]);

  /* Il pulsante «Andamento» compare solo a chi ha ricevuto la password di
     quell'area. Si chiede dopo, senza far aspettare la pagina, e solo per i
     ruoli che possono averla. Qui si decide cosa mostrare: chi può vedere i
     numeri lo decide il database, a ogni domanda. */
  const ruoloDip = dipendente?.ruolo ?? null, idDip = dipendente?.id ?? null;
  useEffect(() => {
    setAndamento(false);
    if (!idDip || !["admin", "manager", "finanza", "rappresentante"].includes(ruoloDip)) return undefined;
    let vivo = true;
    supabase.rpc("and_stato").then(({ data }) => { if (vivo) setAndamento(!!data); }, () => {});
    return () => { vivo = false; };
  }, [idDip, ruoloDip]);

  /* Restituisce anche dove atterrare. Il profilo si ricarica comunque da
     solo al cambio di sessione, ma arriva un attimo dopo: la pagina di
     accesso deve sapere subito dove mandare la persona, altrimenti la
     manda in home e basta. */
  const signIn = useCallback(async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    return { avvio: await loadProfilo(data.user?.id) };
  }, [loadProfilo]);

  const signUp = useCallback(async (d) => {
    // I dati officina viaggiano nei user_metadata: un trigger DB crea la riga
    // officine (stato 'in_attesa') alla creazione utente, senza problemi di RLS.
    // origine:'cra' fa sì che all'attivazione si accenda cra_abilitata.
    // `invito`: senza un codice valido il database rifiuta la registrazione.
    // Con il codice la aggancia alla scheda giusta. Prima quel mestiere lo
    // faceva la partita IVA, che però è un dato pubblico: bastava conoscerla
    // per prendersi l'anagrafica di un cliente vero.
    const { data, error } = await supabase.auth.signUp({
      email: d.email,
      password: d.password,
      options: {
        emailRedirectTo: `${window.location.origin}/#/login`,
        data: {
          ragione_sociale: d.ragione_sociale,
          piva: d.piva ?? "",
          telefono: d.telefono ?? "",
          citta: d.citta ?? "",
          invito: d.invito ?? "",
          origine: "cra",
        },
      },
    });
    // Un rifiuto del database arriva come guasto 500 senza spiegazioni: chi chiama guarda `stato`.
    if (error) return { error: error.message, stato: error.status };
    // Email già registrata (anche da L2F): il servizio non lo dice con un errore.
    if (data.user && !data.user.identities?.length) return { error: "already registered" };
    if (data.session?.user?.id) {
      await loadProfilo(data.session.user.id);
      return {};
    }
    // Nessuna sessione → è richiesta la conferma email prima del login.
    return { needsConfirm: true };
  }, [loadProfilo]);

  /** Rimanda l'email di conferma: il codice è già stato usato, quindi non ci si può registrare da capo. */
  const rimandaConferma = useCallback(async (email) => {
    const { error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: `${window.location.origin}/#/login` } });
    return error ? { error: error.message } : {};
  }, []);

  const signOut = useCallback(async () => {
    if (andamento) await supabase.rpc("and_esci").then(() => {}, () => {});   // chi esce dal sito richiude anche l'area
    await supabase.auth.signOut();
    setOfficina(null);
    setDipendente(null);
  }, [andamento]);

  const refreshOfficina = useCallback(
    () => loadProfilo(session?.user?.id),
    [loadProfilo, session],
  );

  /* Due domande diverse, che prima erano una sola.
     ENTRARE nel negozio: un'officina attiva e abilitata, oppure un
     dipendente a cui l'amministratore ha aperto il CRA Store — quello vede
     i prezzi base, e serve per consultare stando al telefono con un cliente.
     PROPORRE un ordine: solo un'officina. La proposta è intestata a un
     cliente, e un dipendente non è un cliente: lasciargli riempire il
     carrello per poi fermarlo all'ultimo passo sarebbe peggio che non
     mostrarglielo. */
  const officinaAttiva = officina?.stato === "attiva" && officina?.cra_abilitata === true;
  const internoAlNegozio = dipendente?.attivo === true && dipendente?.cra_abilitata === true;
  const craActive = officinaAttiva || internoAlNegozio;
  const isStaff = !!dipendente;

  const value = {
    session,
    user: session?.user ?? null,
    officina,
    /** Riga `dipendenti` con la filiale agganciata, o null se non è personale CRA. */
    dipendente,
    loading,
    /** Può ENTRARE nel CRA Store: officina abilitata, oppure personale a cui
     *  è stato aperto. Non basta per ordinare: vedi `puoProporre`. */
    isActive: craActive,
    /** Può inviare una proposta d'ordine. Solo un'officina: l'ordine porta il
     *  nome di un cliente, e la funzione che manda l'email verifica che
     *  quell'officina sia di chi la sta mandando. */
    puoProporre: officinaAttiva,
    /** Loggato ma non ancora operativo su CRA. Il personale NON ci finisce:
     *  quel cancello è per i clienti in attesa di approvazione. */
    isPending: !!session && !craActive && !isStaff,
    /** Personale CRA: ha accesso al modulo interno. */
    isStaff,
    /** admin | manager | finanza | rappresentante | centralino | dipendente | null.
     *  Finanza fa quello che fa un manager: i due viaggiano insieme ovunque,
     *  e nel database la domanda si fa con is_manager(), non col nome. */
    ruolo: dipendente?.ruolo ?? null,
    /** Filiale di appartenenza: è il filtro dei contenuti interni. */
    zona: dipendente?.zone ?? null,
    /** Dove atterra dopo il login: codice di una scheda dell'area interna,
     *  'sito' per la home pubblica, null per chi non è personale. */
    avvio,
    /** Ha la password di «Andamento», l'area privata con il fatturato. */
    andamento,
    /** Back-office CRA e L2F: l'admin cliente storico o un dipendente admin. */
    isAdmin: officina?.is_admin === true || dipendente?.ruolo === "admin",
    signIn,
    signUp,
    rimandaConferma,
    signOut,
    refreshOfficina,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

/** Un codice d'invito è buono? Risponde anche a chi non ha ancora un
 *  account — serve al modulo di registrazione mentre si scrive. Torna
 *  { valido, per } dove `per` è la ragione sociale della scheda collegata:
 *  chi ha il codice ha già diritto di sapere a quale cliente corrisponde.
 *  `muto` = non si è potuto controllare: non è colpa del codice. */
export async function controllaInvito(codice) {
  const c = String(codice ?? "").trim();
  if (c.length < 9) return { valido: false, per: null };
  const { data, error } = await supabase.rpc("invito_valido", { p_codice: c });
  if (error) return { valido: false, per: null, muto: true };
  return data ?? { valido: false, per: null };
}

/** Dalla preferenza alla rotta vera. Sta fuori dal contesto perché serve a
 *  chi decide la navigazione, non solo a chi legge lo stato. */
export const rottaDiAvvio = (avvio) =>
  (!avvio || avvio === "sito" ? "home" : `interno/${avvio}`);

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth deve essere usato dentro <AuthProvider>");
  return ctx;
};
