import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { leggiTestoFiltri, leggiTestoLubrificanti } from "./incolla.js";
import { NOME_POLO, numero } from "./calcolo.js";

const { useState, useMemo } = React;

/* «Incolla dal gestionale»: si copia la schermata della proposta d'ordine
   (anche più pagine e più filiali di seguito), si incolla qui, si guarda
   l'anteprima e poi si mette nell'ordine in un colpo solo (o tutto o niente). */
export default function Incolla({ lubrificanti = false, cerca, attuale, onApplica, bloccato }) {
  const [testo, setTesto] = useState("");
  const [letto, setLetto] = useState(false);
  const [forza, setForza] = useState("");
  const [predefinito, setPredefinito] = useState("fio");
  const [sostituisci, setSostituisci] = useState(false);
  const [unita, setUnita] = useState("pezzi");
  const [lavoro, setLavoro] = useState(false);

  const esito = useMemo(() => {
    if (!letto || !testo.trim()) return null;
    const opz = { cerca, poloPredefinito: predefinito, forza: forza || null };
    return lubrificanti ? leggiTestoLubrificanti(testo, { ...opz, unita }) : leggiTestoFiltri(testo, opz);
  }, [letto, testo, cerca, predefinito, forza, unita, lubrificanti]);

  const applica = async () => {
    if (!esito?.righe.length) return;
    setLavoro(true);
    try {
      await onApplica(esito.righe.map((r) => ({ tipo: r.tipo, articolo: r.id, polo: r.polo, quantita: r.quantita })), sostituisci);
      setTesto("");
      setLetto(false);
    } finally {
      setLavoro(false);
    }
  };

  const tipoNome = (t) => (t === "kit" ? "kit" : t === "formato" ? "olio" : "filtro");

  return (
    <details className="ord-scheda ord-pannello ord-incolla">
      <summary>
        <Icon name="file-text" size={18} /> Incolla dal gestionale (GRIS30)
        <small>Copia la schermata della proposta e incollala qui</small>
        <span className="freccia"><Icon name="chevron-down" size={18} /></span>
      </summary>
      <div className="ord-pannello-corpo">
        {bloccato && <div className="ord-avviso">L'ordine non è in bozza: apri o crea una bozza per incollare.</div>}
        <textarea className="ord-campo" value={testo} disabled={bloccato}
          onChange={(e) => { setTesto(e.target.value); setLetto(false); }}
          placeholder={"Incolla qui il testo della schermata, per esempio:\nFiliale . . . 01 Fiorenzuola\nLDF-ABC123   descrizione   > 12,00"}
          aria-label="Testo copiato dal gestionale" />
        <div className="ord-opzioni">
          <label className="ord-etichetta">Filiale
            <select className="ord-campo" value={forza} onChange={(e) => setForza(e.target.value)}>
              <option value="">Rileva dal testo (consigliato)</option>
              <option value="fio">Tutto a Fiorenzuola</option>
              <option value="nap">Tutto a Napoli</option>
            </select>
          </label>
          {!forza && (
            <label className="ord-etichetta">Se la filiale non è indicata<select className="ord-campo" value={predefinito} onChange={(e) => setPredefinito(e.target.value)}>
                <option value="fio">Fiorenzuola</option>
                <option value="nap">Napoli</option>
              </select>
            </label>
          )}
          {lubrificanti && (
            <label className="ord-etichetta">Unità di misura<select className="ord-campo" value={unita} onChange={(e) => setUnita(e.target.value)}>
                <option value="pezzi">Pezzi o taniche</option>
                <option value="cartoni">Cartoni</option>
              </select>
            </label>
          )}
          <label className="ord-etichetta">Quantità nell'ordine<select className="ord-campo" value={sostituisci ? "s" : "a"} onChange={(e) => setSostituisci(e.target.value === "s")}>
              <option value="a">Somma a quelle già presenti</option>
              <option value="s">Sostituisci quelle già presenti</option>
            </select>
          </label>
          <button type="button" className="ord-btn pieno" disabled={!testo.trim() || bloccato} onClick={() => setLetto(true)}>
            <Icon name="search" size={16} /> Analizza testo</button>
          {testo && <button type="button" className="ord-btn leggero" onClick={() => { setTesto(""); setLetto(false); }}>Svuota</button>}
        </div>

        {esito && (
          <div className="ord-anteprima">
            <div className="ord-avviso">
              Riconosciuti <b>{esito.totali.riconosciuti}</b> codici · a Fiorenzuola <b>{numero(esito.totali.pezziFio)}</b> pezzi,
              a Napoli <b>{numero(esito.totali.pezziNap)}</b>
              {lubrificanti && esito.totali.litri != null && <> · <b>{numero(esito.totali.litri, 1)}</b> litri</>}
              {esito.totali.sconosciuti > 0 && <> · <b style={{ color: "var(--cra-red)" }}>{esito.totali.sconosciuti}</b> non riconosciuti</>}
              {esito.filiali.length > 0 && (
                <div style={{ marginTop: 4 }}>Filiali trovate: {esito.filiali.map((f) => `${f.nome} → ${NOME_POLO[f.polo]} (${f.righe} ${f.righe === 1 ? "riga" : "righe"})`).join(" · ")}</div>
              )}
            </div>

            {esito.daControllare.length > 0 && (
              <div className="ord-avviso">
                <b>Da controllare ({esito.daControllare.length})</b>
                <ul>{esito.daControllare.slice(0, 30).map((d, i) => <li key={i}>Riga {d.riga}: <b>{d.codice}</b>: {d.motivo}</li>)}</ul>
              </div>
            )}
            {esito.doppioni.length > 0 && (
              <div className="ord-avviso">
                <b>Codici ripetuti per la stessa filiale (verranno sommati)</b>
                <ul>{esito.doppioni.slice(0, 30).map((d, i) => <li key={i}><b>{d.codice}</b> · {d.filiale} · {d.volte} volte</li>)}</ul>
              </div>
            )}
            {esito.sconosciuti.length > 0 && (
              <div className="ord-avviso rosso">
                <b>Non riconosciuti: esclusi dall'ordine</b>
                <ul>{esito.sconosciuti.slice(0, 40).map((s, i) => <li key={i}>Riga {s.riga}: <b>{s.codice}</b> × {s.quantita} ({NOME_POLO[s.polo]})</li>)}</ul>
              </div>
            )}

            {esito.righe.length > 0 && (
              <div className="ord-scorri">
                <table>
                  <thead><tr><th>Codice</th><th>Articolo</th><th>Polo</th><th>Attuale</th><th>Incollata</th><th>Finale</th></tr></thead>
                  <tbody>
                    {esito.righe.map((r) => {
                      const ora = attuale(r.tipo, r.id, r.polo);
                      return (
                        <tr key={`${r.tipo}${r.id}${r.polo}`}>
                          <td><b>{r.codice}</b></td>
                          <td>{tipoNome(r.tipo)}</td>
                          <td>{NOME_POLO[r.polo]}</td>
                          <td className="n">{ora || ""}</td>
                          <td className="n">{sostituisci ? "=" : "+"}{r.quantita}</td>
                          <td className="n">{sostituisci ? r.quantita : ora + r.quantita}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="ord-barra-riga">
              <button type="button" className="ord-btn rosso" disabled={!esito.righe.length || lavoro || bloccato} onClick={applica}>
                <Icon name="check" size={16} /> {lavoro ? "Inserimento…" : `Inserisci nell'ordine (${esito.righe.length})`}
              </button>
            </div>
          </div>
        )}
      </div>
    </details>
  );
}
