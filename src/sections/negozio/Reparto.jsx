import React from "react";
import { Icon } from "../../components/Icon.jsx";

const { useEffect, useMemo, useRef, useState } = React;

const piano = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** «Freni › Dischi»: il nome intero di un reparto. */
export function nomeReparto(categorie, id) {
  const c = categorie.find((x) => x.id === id);
  if (!c) return null;
  const padre = c.parent_id ? categorie.find((x) => x.id === c.parent_id) : null;
  return padre ? `${padre.nome} › ${c.nome}` : c.nome;
}

/* La scelta del reparto. Si apre dentro la scheda, non sopra: sul telefono
   un menu a tendina largo come lo schermo copre quello che si sta facendo.
   Righe grandi da toccare; una casella per cercare; un reparto con dei
   sottoreparti si apre e mostra i suoi, con «Tutti i reparti» per tornare. */
export function SceltaReparto({ categorie, value, onChange }) {
  const [aperta, setAperta] = useState(false);
  const [q, setQ] = useState("");
  const [macro, setMacro] = useState(null);
  const cerca = useRef(null);
  const bottone = useRef(null);

  const macros = useMemo(() => categorie.filter((c) => !c.parent_id), [categorie]);
  const figli = (id) => categorie.filter((c) => c.parent_id === id);
  const scelto = nomeReparto(categorie, value);

  const chiudi = () => { setAperta(false); setQ(""); bottone.current?.focus(); };
  useEffect(() => {
    if (!aperta) return undefined;
    cerca.current?.focus();
    const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); chiudi(); } };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [aperta]);

  const apri = () => {
    const c = categorie.find((x) => x.id === value);
    setMacro(c?.parent_id ?? null);
    setQ(""); setAperta(true);
  };
  const scegli = (id) => { onChange(id); chiudi(); };

  const t = piano(q.trim());
  const trovati = t
    ? categorie.filter((c) => c.parent_id || figli(c.id).length === 0)
      .filter((c) => piano(nomeReparto(categorie, c.id)).includes(t))
    : null;
  const voci = trovati ?? (macro ? figli(macro) : macros);

  return (
    <div className="ng-rep">
      <button ref={bottone} type="button" className="ng-rep-scelto" onClick={() => (aperta ? chiudi() : apri())} aria-expanded={aperta}>
        <span>{scelto ?? "Nessun reparto"}</span>
        <Icon name={aperta ? "chevron-up" : "chevron-down"} size={18} />
      </button>
      {aperta && (
        <div className="ng-rep-pannello">
          <input ref={cerca} type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca un reparto"
            placeholder="Cerca: dischi, candele, olio…" autoComplete="off" />
          {!trovati && macro && (
            <button type="button" className="ng-rep-voce su" onClick={() => setMacro(null)}>
              <Icon name="chevron-left" size={18} /> <span>Tutti i reparti</span>
            </button>
          )}
          <ul>
            {voci.length === 0 && <li className="ng-aiuto">Nessun reparto con questo nome.</li>}
            {voci.map((c) => {
              const sotto = !trovati && !macro ? figli(c.id).length : 0;
              return (
                <li key={c.id}>
                  <button type="button" className={`ng-rep-voce ${c.id === value ? "on" : ""}`} aria-current={c.id === value ? "true" : undefined}
                    onClick={() => (sotto ? setMacro(c.id) : scegli(c.id))}>
                    <span>{trovati ? nomeReparto(categorie, c.id) : c.nome}</span>
                    {sotto > 0 ? <span className="ng-rep-quanti">{sotto} <Icon name="chevron-right" size={16} /></span>
                      : c.id === value ? <Icon name="check" size={18} /> : null}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="ng-tasti">
            {value && <button type="button" className="adm-btn ghost" onClick={() => scegli(null)}><Icon name="x" size={16} /> Nessun reparto</button>}
            <button type="button" className="adm-btn ghost" onClick={chiudi}>Chiudi</button>
          </div>
        </div>
      )}
    </div>
  );
}
