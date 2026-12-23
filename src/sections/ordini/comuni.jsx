import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { titoloProposto, dataOra } from "./calcolo.js";

const { useState, useEffect, useRef } = React;

/* Pezzi in comune fra l'ordine filtri e quello dei lubrificanti: la casella
   della quantità, la barra dell'ordine, i riquadri, le finestre. */

/* ---------- la quantità: − casella + (e il cartone, se c'è) ---------- */
export function Quantita({ valore, onSomma, onImposta, cartone = 0, sola = false, salva = false, etichetta, polo }) {
  const [testo, setTesto] = useState(null);   // null = non sto scrivendo
  const v = Number(valore) || 0;
  if (sola) {
    return <span className={`ord-q sola ${v ? "pieno" : ""}`}><input value={v || ""} readOnly aria-label={etichetta} tabIndex={-1} /></span>;
  }
  const conferma = () => {
    if (testo == null) return;
    const nuovo = Math.max(0, Math.round(Number(String(testo).replace(",", ".")) || 0));
    setTesto(null);
    if (nuovo !== v) onImposta(nuovo);
  };
  return (
    <span className={`ord-q ${v ? "pieno" : ""} ${salva ? "salva" : ""}`} data-polo={polo}>
      {cartone > 1 && (
        <button type="button" className="cartone" disabled={v < 1} onClick={() => onSomma(-Math.min(cartone, v))}
          aria-label={`Rimuovi un cartone (${cartone} pezzi)`} title={`Rimuovi un cartone (${cartone} pezzi)`}>−{cartone}</button>
      )}
      <button type="button" disabled={v < 1} onClick={() => onSomma(-1)} aria-label={`Rimuovi un pezzo: ${etichetta}`}>−</button>
      <input type="text" inputMode="numeric" value={testo ?? (v || "")} placeholder="0" aria-label={etichetta}
        onFocus={(e) => { setTesto(v ? String(v) : ""); e.target.select(); }}
        onChange={(e) => setTesto(e.target.value.replace(/[^\d]/g, ""))}
        onBlur={conferma}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") { setTesto(null); e.currentTarget.blur(); }
        }} />
      <button type="button" onClick={() => onSomma(1)} aria-label={`Aggiungi un pezzo: ${etichetta}`}>+</button>
      {cartone > 1 && (
        <button type="button" className="cartone" onClick={() => onSomma(cartone)}
          aria-label={`Aggiungi un cartone (${cartone} pezzi)`} title={`Aggiungi un cartone (${cartone} pezzi)`}>+{cartone}</button>
      )}
    </span>
  );
}

/* ---------- finestra sopra la pagina ---------- */
export function Finestra({ titolo, onChiudi, children, piede, larga = false }) {
  useEffect(() => {
    const esc = (e) => { if (e.key === "Escape") onChiudi(); };
    document.addEventListener("keydown", esc);
    const prima = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", esc); document.body.style.overflow = prima; };
  }, [onChiudi]);
  return (
    <div className="ord-velo" onMouseDown={(e) => { if (e.target === e.currentTarget) onChiudi(); }}>
      <section className={`ord-finestra ${larga ? "larga" : ""}`} role="dialog" aria-modal="true" aria-label={titolo}>
        <header>
          <h3>{titolo}</h3>
          <button type="button" className="ord-btn leggero piccolo" onClick={onChiudi} aria-label="Chiudi"><Icon name="x" size={16} /></button>
        </header>
        <div className="corpo">{children}</div>
        {piede && <footer>{piede}</footer>}
      </section>
    </div>
  );
}

/* Una domanda «sì / no» in una finestra: chiedi({ titolo, testo, si, rosso }) → Promise<boolean>. */
export function useDomanda() {
  const [d, setD] = useState(null);
  const chiedi = (opz) => new Promise((risolvi) => setD({ ...opz, risolvi }));
  const chiudi = (esito) => { d?.risolvi(esito); setD(null); };
  const finestra = d && (
    <Finestra titolo={d.titolo} onChiudi={() => chiudi(false)}
      piede={<>
        <button type="button" className="ord-btn leggero" onClick={() => chiudi(false)}>{d.no ?? "No, torna indietro"}</button>
        <button type="button" className={`ord-btn ${d.rosso ? "rosso" : "pieno"}`} onClick={() => chiudi(true)} autoFocus>{d.si ?? "Sì"}</button>
      </>}>
      {typeof d.testo === "string" ? <p style={{ margin: 0 }}>{d.testo}</p> : d.testo}
    </Finestra>
  );
  return [chiedi, finestra];
}

/* ---------- riquadro riassuntivo ---------- */
export function Riquadro({ tipo, titolo, grande, unita, children }) {
  return (
    <div className={`ord-riquadro ${tipo ?? ""}`}>
      <h3>{titolo}</h3>
      <div className="grande">{grande}{unita && <small>{unita}</small>}</div>
      {children}
    </div>
  );
}

export function Stato({ stato }) {
  const nome = { bozza: "Bozza", inviato: "Inviato", annullato: "Annullato" }[stato] ?? stato;
  return <span className={`ord-stato ${stato}`}>{nome}</span>;
}

/* ---------- la barra in cima all'ordine ---------- */
export function BarraOrdine({ fornitore, ordini, ordine, azioni, isAdmin, strumenti, chiedi }) {
  const [modTitolo, setModTitolo] = useState(null);
  const [nuovo, setNuovo] = useState(null);
  const campo = useRef(null);
  useEffect(() => { if (modTitolo != null || nuovo != null) campo.current?.focus(); }, [modTitolo != null, nuovo != null]);

  const crea = async () => {
    const t = (nuovo ?? "").trim();
    if (!t) return;
    setNuovo(null);
    await azioni.crea(t);
  };
  const salvaTitolo = async () => {
    const t = (modTitolo ?? "").trim();
    setModTitolo(null);
    if (t && t !== ordine.titolo) await azioni.rinomina(t);
  };

  const formNuovo = nuovo != null && (
    <form className="ord-titolo-modifica" onSubmit={(e) => { e.preventDefault(); crea(); }}>
      <input ref={campo} className="ord-campo" value={nuovo} onChange={(e) => setNuovo(e.target.value)} aria-label="Nome del nuovo ordine" maxLength={120} />
      <button type="submit" className="ord-btn pieno" disabled={!nuovo.trim()}><Icon name="check" size={16} /> Crea</button>
      <button type="button" className="ord-btn leggero" onClick={() => setNuovo(null)}>Annulla</button>
    </form>
  );

  if (!ordine) {
    return (
      <div className="ord-scheda ord-vuoto">
        <strong>Non c'è ancora nessun ordine per {fornitore.nome}.</strong>
        {formNuovo || (
          <button type="button" className="ord-btn rosso" onClick={() => setNuovo(titoloProposto(fornitore))}>
            <Icon name="plus" size={16} /> Nuovo ordine
          </button>
        )}
      </div>
    );
  }

  const bozza = ordine.stato === "bozza";
  return (
    <div className="ord-scheda ord-barra">
      <div className="ord-barra-testa">
        <div className="ord-titolo">
          {modTitolo != null ? (
            <form className="ord-titolo-modifica" onSubmit={(e) => { e.preventDefault(); salvaTitolo(); }}>
              <input ref={campo} className="ord-campo" value={modTitolo} onChange={(e) => setModTitolo(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Escape") setModTitolo(null); }} aria-label="Titolo dell'ordine" maxLength={120} />
              <button type="submit" className="ord-btn pieno" disabled={!modTitolo.trim()}><Icon name="check" size={16} /> Salva</button>
              <button type="button" className="ord-btn leggero" onClick={() => setModTitolo(null)}>Annulla</button>
            </form>
          ) : (
            <>
              <h2><span className="numero">n. {ordine.numero} · </span>{ordine.titolo}</h2>
              <Stato stato={ordine.stato} />
              {bozza && <button type="button" className="ord-btn leggero piccolo" onClick={() => setModTitolo(ordine.titolo)}><Icon name="pencil" size={14} /> Rinomina</button>}
            </>
          )}
        </div>
        <div className="ord-barra-scelta">
          <select className="ord-campo ord-scegli" value={ordine.id} onChange={(e) => azioni.apri(e.target.value)} aria-label="Seleziona l'ordine da aprire">
            {ordini.map((o) => (
              <option key={o.id} value={o.id}>
                n. {o.numero} · {o.titolo} · {o.stato === "bozza" ? "bozza" : o.stato === "inviato" ? `inviato ${o.inviato_il ? new Date(o.inviato_il).toLocaleDateString("it-IT") : ""}` : "annullato"}
              </option>
            ))}
          </select>
          <button type="button" className="ord-btn leggero" onClick={() => setNuovo(titoloProposto(fornitore))}><Icon name="plus" size={16} /> Nuovo ordine</button>
          <button type="button" className="ord-btn leggero" onClick={azioni.aggiorna} title="Aggiorna l'ordine per vedere le modifiche di altri utenti"><Icon name="refresh-cw" size={15} /> Aggiorna</button>
        </div>
      </div>
      {formNuovo}

      {ordine.stato === "inviato" && (
        <div className="ord-nota-inviato">
          <Icon name="lock" size={18} />
          <span>Inviato il {dataOra(ordine.inviato_il)}. Quantità e prezzi sono bloccati ai valori di quella data. Per crearne una copia o correggerlo, usa «Duplica».</span>
        </div>
      )}
      {ordine.stato === "annullato" && (
        <div className="ord-nota-inviato annullato"><Icon name="x" size={18} /><span>Questo ordine è stato annullato e resta visibile solo nello storico.</span></div>
      )}

      <div className="ord-barra-riga">
        {strumenti}
        <span className="spingi" />
        {bozza && (
          <button type="button" className="ord-btn oro" onClick={async () => {
            const ok = await chiedi({
              titolo: "Segnare l'ordine come inviato?",
              testo: "Una volta inviato, l'ordine non potrà più essere modificato: quantità e prezzi resteranno bloccati. Se dovrai correggerlo, potrai usare «Duplica» e lavorare sulla copia.",
              si: "Sì, conferma invio",
            });
            if (ok) await azioni.invia();
          }}><Icon name="truck" size={16} /> Segna come inviato</button>
        )}
        <button type="button" className="ord-btn leggero" onClick={azioni.duplica}><Icon name="copy" size={15} /> Duplica</button>
        {ordine.stato === "inviato" && isAdmin && (
          <button type="button" className="ord-btn leggero" onClick={async () => {
            const ok = await chiedi({ titolo: "Riaprire l'ordine?", testo: "L'ordine tornerà in bozza e sarà di nuovo modificabile. La riapertura verrà registrata a tuo nome.", si: "Sì, riapri" });
            if (ok) await azioni.riapri();
          }}><Icon name="history" size={15} /> Riapri</button>
        )}
        {ordine.stato === "inviato" && (
          <button type="button" className="ord-btn leggero" onClick={async () => {
            const ok = await chiedi({ titolo: "Annullare questo ordine?", testo: "Resterà nello storico come «annullato», con le quantità inserite.", si: "Sì, annulla", rosso: true });
            if (ok) await azioni.annulla();
          }}><Icon name="x" size={15} /> Annulla</button>
        )}
        {ordine.stato !== "inviato" && (
          <button type="button" className="ord-btn leggero" onClick={async () => {
            const ok = await chiedi({ titolo: "Eliminare questo ordine?", testo: `«${ordine.titolo}» verrà eliminato definitivamente con tutte le sue quantità. Non sarà possibile recuperarlo.`, si: "Sì, elimina", rosso: true });
            if (ok) await azioni.elimina();
          }}><Icon name="trash-2" size={15} /> Elimina</button>
        )}
      </div>
    </div>
  );
}

/* Un avviso che sparisce da solo dopo qualche secondo. */
export function useAvviso() {
  const [a, setA] = useState(null);
  const tempo = useRef(null);
  const avvisa = (testo, male = false) => {
    clearTimeout(tempo.current);
    setA({ testo, male });
    tempo.current = setTimeout(() => setA(null), male ? 6000 : 3500);
  };
  useEffect(() => () => clearTimeout(tempo.current), []);
  const nodo = a && <div className={`ord-toast ${a.male ? "male" : ""}`} role="status">{a.testo}</div>;
  return [avvisa, nodo];
}
