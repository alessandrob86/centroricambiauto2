import React from "react";
import { useAuth } from "./auth.jsx";

const { createContext, useContext, useEffect, useMemo, useState, useCallback } = React;

/**
 * Carrello CRA Store — port del pattern l2f.
 * Riga: { key, product_id, variant_id, codice, nome, imballo, prezzo, quantita, immagine }
 * La CHIAVE è la variante quando esiste, altrimenti il prodotto: due formati
 * dello stesso olio devono restare due righe distinte.
 * Persistito in localStorage: sopravvive a refresh e navigazione hash.
 *
 * v3: un carrello per account. Con un nome solo per tutti, sullo stesso
 * computer (il PC del banco) l'officina che entrava dopo trovava i pezzi di
 * quella uscita prima. Ora ognuno ritrova il suo, e chi non ha fatto
 * l'accesso non ne ha. Il vecchio carrello comune (v2) si butta: non si sa
 * di chi fosse.
 */
const PREFISSO = "cra_cart_v3:";
const VECCHIO = "cra_cart_v2";
const CartContext = createContext(undefined);
const NESSUNA = [];
/** Una quantità oltre questa è quasi sempre un dito scivolato. */
export const MASSIMO = 999;

const chiaveDi = (utente) => (utente ? PREFISSO + utente : null);

function load(chiave) {
  if (!chiave) return [];
  try {
    const raw = localStorage.getItem(chiave);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const CartProvider = ({ children }) => {
  const { user } = useAuth();
  const chiave = chiaveDi(user?.id);
  /* Righe e proprietario viaggiano insieme: così il salvataggio non può
     scrivere le righe di uno sotto il nome di un altro mentre si cambia
     account. */
  const [carrello, setCarrello] = useState(() => ({ chiave, items: load(chiave) }));
  const [isOpen, setIsOpen] = useState(false);
  /* L'ultima cosa aggiunta e l'ultima tolta: servono a «Annulla» e «Rimetti».
     Chi sbaglia rimedia con un tocco, invece di rispondere a una domanda prima. */
  const [ultimo, setUltimo] = useState(null);
  const [tolto, setTolto] = useState(null);
  // preferenza visualizzazione prezzi: con o senza IVA (persistita)
  const [ivaIncl, setIvaIncl] = useState(() => {
    try { return localStorage.getItem("cra_iva_incl") === "1"; } catch { return false; }
  });

  useEffect(() => {
    try { localStorage.removeItem(VECCHIO); } catch { /* ignora */ }
  }, []);

  // Entra o esce qualcuno: si carica il suo carrello e si chiude il pannello.
  useEffect(() => {
    setCarrello((c) => (c.chiave === chiave ? c : { chiave, items: load(chiave) }));
    setIsOpen(false);
    setUltimo(null);
    setTolto(null);
  }, [chiave]);

  useEffect(() => {
    if (!carrello.chiave) return;
    try {
      localStorage.setItem(carrello.chiave, JSON.stringify(carrello.items));
    } catch {
      /* quota / private mode: ignora */
    }
  }, [carrello]);

  // Nel disegno prima del cambio non si mostrano le righe dell'account di prima.
  const items = carrello.chiave === chiave ? carrello.items : NESSUNA;
  const setItems = useCallback((f) => setCarrello((c) => ({ ...c, items: f(c.items) })), []);

  useEffect(() => {
    try { localStorage.setItem("cra_iva_incl", ivaIncl ? "1" : "0"); } catch { /* ignora */ }
  }, [ivaIncl]);

  const add = useCallback((item) => {
    const key = item.variant_id ?? item.product_id;
    const qty = Math.max(1, Math.min(MASSIMO, item.quantita ?? 1));
    /* «Annulla» toglie quello che è entrato davvero: vicino al massimo è meno. */
    const prima = items.find((x) => x.key === key)?.quantita ?? 0;
    setUltimo({ key, quantita: Math.min(MASSIMO, prima + qty) - prima, nome: item.nome, quando: Date.now() });
    setItems((prev) => {
      const i = prev.findIndex((x) => x.key === key);
      if (i >= 0) {
        const next = [...prev];
        next[i] = { ...next[i], quantita: Math.min(MASSIMO, next[i].quantita + qty) };
        return next;
      }
      return [...prev, { ...item, key, quantita: qty }];
    });
  }, [items, setItems]);

  /** Riallinea i prezzi delle righe a quelli di oggi: { chiave → prezzo }.
   *  Una riga che il catalogo non conosce più tiene il suo. */
  const aggiornaPrezzi = useCallback((prezzi) => {
    setItems((prev) => {
      let cambiato = false;
      const next = prev.map((x) => {
        if (!prezzi.has(x.key) || prezzi.get(x.key) === x.prezzo) return x;
        cambiato = true;
        return { ...x, prezzo: prezzi.get(x.key) };
      });
      return cambiato ? next : prev;
    });
  }, [setItems]);
  const dimenticaUltimo = useCallback(() => setUltimo(null), []);

  const remove = useCallback((key) => {
    const i = items.findIndex((x) => x.key === key);
    if (i >= 0) setTolto({ item: items[i], indice: i, quando: Date.now() });
    setItems((prev) => prev.filter((x) => x.key !== key));
  }, [items, setItems]);

  const setQty = useCallback((key, qty) => {
    if (qty <= 0) { remove(key); return; }
    setItems((prev) => prev.map((x) => (x.key === key ? { ...x, quantita: Math.min(MASSIMO, qty) } : x)));
  }, [setItems, remove]);

  /** Toglie quello che è appena entrato (non tutta la riga, se c'era già). */
  const annullaUltimo = useCallback(() => {
    if (!ultimo) return;
    setItems((prev) => prev
      .map((x) => (x.key === ultimo.key ? { ...x, quantita: x.quantita - ultimo.quantita } : x))
      .filter((x) => x.quantita > 0));
    setUltimo(null);
  }, [ultimo, setItems]);

  /** Rimette la riga appena tolta, al suo posto. */
  const rimetti = useCallback(() => {
    if (!tolto) return;
    setItems((prev) => (prev.some((x) => x.key === tolto.item.key) ? prev
      : [...prev.slice(0, tolto.indice), tolto.item, ...prev.slice(tolto.indice)]));
    setTolto(null);
  }, [tolto, setItems]);

  const clear = useCallback(() => { setItems(() => []); setUltimo(null); setTolto(null); }, [setItems]);
  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);

  const value = useMemo(() => {
    const count = items.reduce((s, x) => s + x.quantita, 0);
    // al centesimo: 0,1 + 0,2 non deve diventare 0,30000000000000004 nell'ordine
    const totale = Math.round(items.reduce((s, x) => s + (x.prezzo ?? 0) * x.quantita, 0) * 100) / 100;
    return { items, count, totale, add, setQty, remove, clear, isOpen, open, close, ivaIncl, setIvaIncl, ultimo, annullaUltimo, tolto, rimetti, aggiornaPrezzi, dimenticaUltimo };
  }, [items, add, setQty, remove, clear, isOpen, open, close, ivaIncl, ultimo, annullaUltimo, tolto, rimetti, aggiornaPrezzi, dimenticaUltimo]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart deve essere usato dentro <CartProvider>");
  return ctx;
};
