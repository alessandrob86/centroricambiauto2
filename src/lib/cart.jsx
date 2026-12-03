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
    const qty = item.quantita ?? 1;
    setItems((prev) => {
      const i = prev.findIndex((x) => x.key === key);
      if (i >= 0) {
        const next = [...prev];
        next[i] = { ...next[i], quantita: next[i].quantita + qty };
        return next;
      }
      return [...prev, { ...item, key, quantita: qty }];
    });
  }, [setItems]);

  const setQty = useCallback((key, qty) => {
    setItems((prev) =>
      qty <= 0
        ? prev.filter((x) => x.key !== key)
        : prev.map((x) => (x.key === key ? { ...x, quantita: qty } : x)),
    );
  }, [setItems]);

  const remove = useCallback((key) => {
    setItems((prev) => prev.filter((x) => x.key !== key));
  }, [setItems]);

  const clear = useCallback(() => setItems(() => []), [setItems]);
  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);

  const value = useMemo(() => {
    const count = items.reduce((s, x) => s + x.quantita, 0);
    const totale = items.reduce((s, x) => s + (x.prezzo ?? 0) * x.quantita, 0);
    return { items, count, totale, add, setQty, remove, clear, isOpen, open, close, ivaIncl, setIvaIncl };
  }, [items, add, setQty, remove, clear, isOpen, open, close, ivaIncl]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart deve essere usato dentro <CartProvider>");
  return ctx;
};
