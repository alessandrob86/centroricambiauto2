import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { formatEuro } from "../../lib/craCatalog.js";
import { parsePrezzo } from "../../lib/numeri.js";
import { getListini, getPrezziCliente, getPrezziMatrice, getRigheCatalogo, removePrezzoCliente, setPrezzoCliente } from "../../lib/adminApi.js";
import { Detto } from "./Detto.jsx";

const { useEffect, useMemo, useState } = React;

/* ============================================================
   PREZZI DI UN SOLO CLIENTE (solo amministratore)

   Le categorie coprono i gruppi: nord, sud, vip. Quando un prezzo riguarda una
   officina sola, una colonna in più nella matrice non è la risposta: con cento
   clienti diventa illeggibile, e comunque un prezzo speciale è un fatto del
   cliente, non del catalogo. Quindi sta nella sua scheda.

   Ordine di precedenza, applicato dal database: prezzo del cliente → prezzo
   della sua categoria → prezzo base.
   ============================================================ */
export function Prezzi({ cliente, categoriaNome }) {
  const [aperto, setAperto] = useState(false);
  const [base, setBase] = useState(null);      // { righe, listini, matrice }
  const [stato, setStato] = useState(null);    // { listinoId, prezzi }
  const [q, setQ] = useState("");
  const [bozza, setBozza] = useState({});      // rigaId → testo digitato
  const [busy, setBusy] = useState(false);
  const [detto, setDetto] = useState(null);

  useEffect(() => {
    let vivo = true;
    getPrezziCliente(cliente.id)
      .then((r) => vivo && setStato(r))
      .catch(() => vivo && setDetto({ testo: "Non riesco a leggere i prezzi di questo cliente.", tono: "male" }));
    return () => { vivo = false; };
  }, [cliente.id]);

  // il catalogo è grande e serve solo a chi apre: si scarica lì
  useEffect(() => {
    if (!aperto || base) return undefined;
    let vivo = true;
    Promise.all([getRigheCatalogo(), getListini(), getPrezziMatrice()])
      .then(([righe, listini, matrice]) => vivo && setBase({ righe, listini, matrice }))
      .catch(() => vivo && setDetto({ testo: "Non riesco a leggere il catalogo.", tono: "male" }));
    return () => { vivo = false; };
  }, [aperto, base]);

  /** Che cosa paga oggi per una riga di catalogo: il prezzo della sua categoria
   *  se c'è, altrimenti il prezzo base. Fa vedere da dove si parte. */
  const oggi = useMemo(() => {
    const cont = base?.listini.find((l) => (l.categorie ?? []).includes(cliente.categoria_cliente));
    return (r) => (cont ? base.matrice?.[r.quale]?.[cont.id]?.[r.id] : undefined) ?? r.base ?? null;
  }, [base, cliente.categoria_cliente]);

  const indice = useMemo(() => new Map((base?.righe ?? []).map((r) => [r.id, r])), [base]);
  const impostati = useMemo(() => (stato?.prezzi ?? []).map((p) => ({ ...p, riga: indice.get(p.id) })).filter((p) => p.riga)
    .sort((a, b) => String(a.riga.codice).localeCompare(String(b.riga.codice))), [stato, indice]);

  /** Ricerca nel catalogo, escludendo ciò che ha già un prezzo suo. */
  const risultati = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    const gia = new Set((stato?.prezzi ?? []).map((p) => p.id));
    return (base?.righe ?? []).filter((r) => !gia.has(r.id))
      .filter((r) => t.split(/\s+/).every((w) => `${r.codice} ${r.nome}`.toLowerCase().includes(w))).slice(0, 8);
  }, [base, q, stato]);

  const salva = async (riga, testo) => {
    const prezzo = parsePrezzo(testo);
    if (prezzo == null || Number.isNaN(prezzo)) { setDetto({ testo: "Scrivi un prezzo valido, per esempio 19,90.", tono: "male" }); return; }
    setBusy(true); setDetto(null);
    try {
      const listinoId = await setPrezzoCliente(cliente.id, cliente.ragione_sociale, riga.quale, riga.id, prezzo);
      setStato((s) => ({ listinoId, prezzi: [...(s?.prezzi ?? []).filter((p) => p.id !== riga.id), { quale: riga.quale, id: riga.id, prezzo }] }));
      setBozza((b) => ({ ...b, [riga.id]: "" }));
      setQ("");
      setDetto({ testo: `${riga.codice}: per questo cliente ${formatEuro(prezzo)}.` });
    } catch { setDetto({ testo: "Salvataggio non riuscito. Riprova.", tono: "male" }); }
    finally { setBusy(false); }
  };

  const togli = async (riga) => {
    if (!stato?.listinoId) return;
    setBusy(true); setDetto(null);
    try {
      await removePrezzoCliente(stato.listinoId, riga.quale, riga.id);
      setStato((s) => ({ ...s, prezzi: (s?.prezzi ?? []).filter((p) => p.id !== riga.id) }));
      setDetto({ testo: `${riga.codice}: torna al prezzo di prima.` });
    } catch { setDetto({ testo: "Non riesco a togliere il prezzo. Riprova.", tono: "male" }); }
    finally { setBusy(false); }
  };

  /* formatEuro(null) dice "su richiesta": in vetrina va bene, qui no. */
  const cifra = (n) => (n == null ? "—" : formatEuro(n));
  const altrimenti = categoriaNome ? `paga i prezzi della categoria ${categoriaNome}` : "paga il prezzo base";
  const quanti = stato?.prezzi.length ?? 0;

  return (
    <section className="cl-blocco">
      <h3 className="cl-blocco-titolo"><Icon name="receipt-text" size={18} /> Prezzi dedicati {quanti > 0 && <span className="cl-conta">{quanti}</span>}</h3>
      <Detto {...detto} />
      <p className="cl-nota">
        {stato === null ? "Carico…" : quanti ? `Ha ${quanti} ${quanti === 1 ? "prezzo concordato" : "prezzi concordati"}; per il resto ${altrimenti}.` : `Nessun prezzo concordato: ${altrimenti}.`}
      </p>
      {!aperto ? (
        <button type="button" className="adm-btn ghost" onClick={() => setAperto(true)}>{quanti ? "Vedi e modifica" : "Aggiungi un prezzo"}</button>
      ) : !base ? <p className="cl-nota">Carico il catalogo…</p> : (
        <React.Fragment>
          <label className="adm-fld">
            <span>Cerca l'articolo</span>
            <input type="search" value={q} placeholder="codice o nome" onChange={(e) => { setQ(e.target.value); setDetto(null); }} />
          </label>
          {q.trim() && risultati.length === 0 && <p className="cl-nota">Nessun articolo trovato, oppure ha già un prezzo qui sotto.</p>}
          <ul className="cl-prezzi">
            {risultati.map((r) => (
              <li key={r.id}>
                <span><b>{r.nome}</b><span className="cl-nota">{r.codice} · paga {cifra(oggi(r))}</span></span>
                <form className="cl-prezzo" onSubmit={(e) => { e.preventDefault(); salva(r, bozza[r.id]); }}>
                  <input type="text" inputMode="decimal" value={bozza[r.id] ?? ""} placeholder="0,00" aria-label={`Prezzo per ${r.codice}`}
                    onChange={(e) => setBozza((b) => ({ ...b, [r.id]: e.target.value }))} />
                  <button type="submit" className="adm-btn mini" disabled={busy || !String(bozza[r.id] ?? "").trim()}>Imposta</button>
                </form>
              </li>
            ))}
            {!q.trim() && impostati.map((p) => (
              <li key={p.id}>
                <span><b>{p.riga.nome}</b><span className="cl-nota">{p.riga.codice} · altrimenti {cifra(oggi(p.riga))}</span></span>
                <span className="cl-prezzo">
                  <input key={p.prezzo} type="text" inputMode="decimal" defaultValue={String(p.prezzo).replace(".", ",")} aria-label={`Prezzo concordato per ${p.riga.codice}`}
                    onBlur={(e) => { const v = parsePrezzo(e.target.value); if (v != null && !Number.isNaN(v) && v !== Number(p.prezzo)) salva(p.riga, e.target.value); }}
                    onKeyDown={(e) => { if (e.key === "Enter") e.target.blur(); }} />
                  <button type="button" className="adm-btn ghost mini" disabled={busy} onClick={() => togli(p.riga)}>Togli</button>
                </span>
              </li>
            ))}
          </ul>
        </React.Fragment>
      )}
    </section>
  );
}
