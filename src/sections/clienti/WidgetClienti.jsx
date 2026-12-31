import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { useAuth } from "../../lib/auth.jsx";
import { getOfficine } from "../../lib/adminApi.js";
import { leggiRichieste } from "./api.js";
import { aperte, citta, corrisponde, permessi } from "./conti.js";
import { CheCiSta } from "../desk/CheCiSta.jsx";
import "./widget.css";

const { useEffect, useMemo, useState } = React;

/* Il riquadro dei clienti: si scrive e il cliente compare qui sotto, un tocco e
   si apre la sua scheda. Senza scrivere dice quanti se ne seguono e mostra i
   primi, quanti ne entrano nello spazio che ha. A chi gestisce dice anche se qualcuno aspetta una
   risposta. */
export default function WidgetClienti({ posto, quanti = Infinity, ordine = "nome", miei = [], vaiA }) {
  const { ruolo, isAdmin } = useAuth();
  const { vedeTutti, gestisce } = permessi({ isAdmin, ruolo });
  const [daDecidere, setDaDecidere] = useState(0);
  const [q, setQ] = useState("");
  const [trovati, setTrovati] = useState(null);
  const t = q.trim();

  useEffect(() => {
    if (!vedeTutti || t.length < 2) { setTrovati(null); return undefined; }
    let vivo = true;
    const attesa = setTimeout(() => {
      getOfficine({ q: t, vista: "tutti", limit: 12 }).then((r) => vivo && setTrovati(r.righe)).catch(() => vivo && setTrovati([]));
    }, 350);
    return () => { vivo = false; clearTimeout(attesa); };
  }, [vedeTutti, t]);

  useEffect(() => {
    if (!gestisce) return undefined;
    let vivo = true;
    leggiRichieste().then((r) => vivo && setDaDecidere(aperte(r).length)).catch(() => {});
    return () => { vivo = false; };
  }, [gestisce]);

  const elenco = useMemo(() => {
    const x = miei.map((c) => ({ ...c, id: c.officina_id }));
    return ordine === "citta" ? x.sort((a, b) => (a.citta ?? "").localeCompare(b.citta ?? "")) : x;
  }, [miei, ordine]);

  const righe = t.length < 2 ? (posto ? elenco.slice(0, quanti) : [])
    : vedeTutti ? trovati : elenco.filter((c) => corrisponde(c, t)).slice(0, 12);
  const tutti = () => vaiA?.("clienti");

  return (
    <div className="clw">
      {daDecidere > 0 && (
        <button type="button" className="clw-avviso" onClick={() => vaiA?.("clienti", "richieste")}>
          <span>{daDecidere === 1 ? "1 richiesta in attesa" : `${daDecidere} richieste in attesa`}</span> <Icon name="chevron-right" size={16} />
        </button>
      )}
      <form onSubmit={(e) => { e.preventDefault(); if (t.length >= 2 && righe?.length) vaiA?.("clienti", righe[0].id); else tutti(); }}>
        <input type="search" className="clw-campo" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off"
          placeholder="Cerca un cliente" aria-label="Cerca un cliente: nome, città, codice o telefono" />
      </form>
      {righe === null ? <p className="clw-nota">Cerco…</p> : righe.length > 0 ? (
        <CheCiSta className="clw-righe" libero={!posto} massimo={posto ? 40 : 5} stile={{ "--colonne": posto ? Math.max(1, Math.min(4, Math.floor((posto.w + 8) / 300))) : 1 }}>
          {righe.map((c) => (
            <button key={c.id} type="button" onClick={() => vaiA?.("clienti", c.id)}>
              <span><b>{c.ragione_sociale}</b><span>{[c.codice_cliente, citta(c)].filter(Boolean).join(" · ")}</span></span>
              <Icon name="chevron-right" size={16} />
            </button>
          ))}
        </CheCiSta>
      ) : t.length >= 2 ? <p className="clw-nota">Nessun cliente per «{t}».{!vedeTutti && " Cercalo nella pagina Clienti: forse non lo segui ancora."}</p> : posto && <div className="dk-ci-sta" />}
      <button type="button" className="dk-altri" onClick={tutti}>
        {miei.length ? (miei.length === 1 ? "Ne segui 1" : `Ne segui ${miei.length}`) : vedeTutti ? "Vedi tutti i clienti" : "Non ne segui ancora nessuno"} <Icon name="chevron-right" size={14} />
      </button>
    </div>
  );
}
