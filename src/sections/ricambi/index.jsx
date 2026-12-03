import React from "react";
import { Icon } from "../../components/Icon.jsx";
import * as api from "./api.js";
import { dimentica } from "./cache.js";
import Lampade from "./Lampade.jsx";
import CatalogoMisura from "./CatalogoMisura.jsx";
import { cerca as cercaLampada } from "./lampade.js";
import { capisci, cercaInFamiglia, valoreMisura, misureDelTipo } from "./misure.js";
import "./stile.css";
import "./catalogo.css";

const { useState, useEffect, useMemo, useCallback } = React;

/* ============================================================
   RICAMBI — i cataloghi per trovare il pezzo giusto al banco.

   Si entra da una pagina sola: in alto una casella che cerca in TUTTI i
   cataloghi (un codice, un EAN, due misure, un'auto) e dice dove ha trovato;
   sotto, un riquadro grande per ogni catalogo. Ogni catalogo ha poi la sua
   pagina, fatta per come si cerca quel pezzo: le lampade per attacco, le
   crociere per misura.
   La supervisione dei cataloghi è dei manager (`puoGestire`); il database
   lascia scrivere solo a loro e all'amministratore.

   Dal Desk e dalle notifiche si arriva già nel posto giusto con `fuoco`:
   «lampade:H7», «crociere:q=27x82», «crociere:id=…».
   ============================================================ */

function leggiFuoco(fuoco) {
  if (typeof fuoco !== "string" || !fuoco.includes(":")) return null;
  const [vista, resto] = [fuoco.slice(0, fuoco.indexOf(":")), fuoco.slice(fuoco.indexOf(":") + 1)];
  if (vista === "lampade") return { vista, fuoco };
  if (resto.startsWith("q=")) return { vista, richiesta: { q: decodeURIComponent(resto.slice(2)), quando: Date.now() } };
  if (resto.startsWith("id=")) return { vista, richiesta: { id: resto.slice(3), quando: Date.now() } };
  return { vista };
}

export default function Ricambi(props) {
  const { puoGestire, fuoco } = props;
  const [vista, setVista] = useState("home");
  const [richiesta, setRichiesta] = useState(null);
  const [fuocoLampade, setFuocoLampade] = useState(null);
  const [famiglie, setFamiglie] = useState(null);
  const [articoli, setArticoli] = useState({});
  const [foto, setFoto] = useState({});
  const [lampade, setLampade] = useState([]);
  const [errore, setErrore] = useState(null);

  const carica = useCallback(async () => {
    setErrore(null);
    try {
      const [fam, lamp] = await Promise.all([api.caricaFamiglie(), api.caricaLampade().catch(() => ({ lampade: [] }))]);
      const perFamiglia = {};
      await Promise.all(fam.map(async (f) => { perFamiglia[f.codice] = await api.caricaArticoli(f.codice); }));
      setFamiglie(fam);
      setArticoli(perFamiglia);
      setLampade(lamp.lampade ?? []);
      // le foto dopo: la ricerca funziona già senza
      for (const f of fam) api.caricaFoto(f.codice).then((m) => setFoto((x) => ({ ...x, ...m })));
    } catch (e) { setErrore(e.message); }
  }, []);
  useEffect(() => { carica(); }, [carica]);

  useEffect(() => {
    const f = leggiFuoco(fuoco);
    if (!f) return;
    setVista(f.vista);
    if (f.vista === "lampade") setFuocoLampade(f.fuoco);
    if (f.richiesta) setRichiesta(f.richiesta);
  }, [fuoco]);

  const aggiornaArticolo = useCallback((riga) => {
    dimentica();
    setArticoli((tutti) => ({
      ...tutti,
      [riga.famiglia]: (tutti[riga.famiglia] ?? []).map((a) => (a.id === riga.id ? { ...a, ...riga } : a)),
    }));
  }, []);

  const apri = (v, opzioni = {}) => {
    setVista(v);
    setRichiesta(opzioni.richiesta ? { ...opzioni.richiesta, quando: Date.now() } : null);
    setFuocoLampade(opzioni.fuoco ?? null);
    window.scrollTo?.({ top: 0, behavior: "smooth" });
  };

  if (errore) {
    return (
      <div className="ric-vuoto">
        <strong><Icon name="alert-circle" size={16} /> {errore}</strong>
        <button type="button" className="adm-btn ghost mini" onClick={carica}><Icon name="refresh-cw" size={13} /> Riprova</button>
      </div>
    );
  }
  if (!famiglie) return <div className="ric-vuoto">Caricamento dei cataloghi…</div>;

  const famiglia = famiglie.find((f) => f.codice === vista);
  const titolo = vista === "lampade" ? "LED o alogena?" : famiglia?.nome ?? "Ricambi";
  const spiega = vista === "lampade"
    ? "Scegli l'attacco e confronta forma, colore della luce e uso su strada."
    : famiglia?.spiega ?? "Cerca in tutti i cataloghi, oppure scegli quello che ti serve.";

  return (
    <div className="ric-radice">
      <header className="ric-testata">
        {vista !== "home" ? (
          <button type="button" className="ric-indietro" onClick={() => apri("home")}>
            <Icon name="chevron-left" size={16} /> Tutti i cataloghi
          </button>
        ) : null}
        {/* Nell'ingresso il nome c'è già nella barra sopra. */}
        {vista !== "home" && <h2 className="ric-testata-titolo">{titolo}</h2>}
        <p className="ric-testata-spiega">{spiega}</p>
        {vista !== "home" && <div className="ric-striscia" />}
      </header>

      {vista === "home" && (
        <Ingresso famiglie={famiglie} articoli={articoli} lampade={lampade} apri={apri} />
      )}
      {vista === "lampade" && <Lampade puoGestire={puoGestire} fuoco={fuocoLampade} />}
      {famiglia && (
        <CatalogoMisura famiglia={famiglia} articoli={articoli[famiglia.codice] ?? []} foto={foto}
          puoGestire={puoGestire} richiesta={richiesta} onAggiornato={aggiornaArticolo} />
      )}
    </div>
  );
}

/* La pagina d'ingresso: una casella per tutto, poi i cataloghi. */
function Ingresso({ famiglie, articoli, lampade, apri }) {
  const [testo, setTesto] = useState("");
  const t = testo.trim();

  const trovati = useMemo(() => {
    if (!t) return null;
    const lamp = cercaLampada(lampade, t);
    const fam = famiglie.map((f) => {
      const { capito, risultati } = cercaInFamiglia(articoli[f.codice] ?? [], f, t, { tolleranza: Number(f.tolleranza ?? 0.5) });
      return { famiglia: f, capito, risultati };
    });
    return { lamp, fam };
  }, [t, lampade, famiglie, articoli]);

  const capito = t ? capisci(t) : null;
  const nessuno = trovati && !trovati.lamp.attacco && !trovati.lamp.lampada && trovati.fam.every((f) => f.risultati.length === 0);

  return (
    <div className="ric-ingresso">
      <div className="ric-cerca">
        <label className="ric-cerca-box grande">
          <Icon name="search" size={22} />
          <input type="search" value={testo} onChange={(e) => setTesto(e.target.value)} autoComplete="off" autoFocus
            placeholder="Codice, EAN, misure (27x82), attacco (H7) o auto" aria-label="Cerca in tutti i cataloghi" />
        </label>
        {capito && capito.tipo !== "vuoto" && (
          <p className="ric-sotto">Cerco in tutti i cataloghi per <b>{capito.tipo === "misura" ? "misura" : capito.tipo === "codice" ? "codice" : "auto o attacco"}</b>.</p>
        )}
      </div>

      {trovati && (
        <div className="ric-trovati">
          {trovati.lamp.attacco && (
            <button type="button" className="ric-trovato" onClick={() => apri("lampade", { fuoco: `lampade:${trovati.lamp.attacco}` })}>
              <span className="ric-trovato-dove"><Icon name="lightbulb" size={16} /> Lampade</span>
              <b>{trovati.lamp.lampada ? trovati.lamp.lampada.nome : `Tutte le lampade con attacco ${trovati.lamp.attacco}`}</b>
              {trovati.lamp.lampada && <span className="ric-sotto">attacco {trovati.lamp.attacco}</span>}
              <Icon name="chevron-right" size={18} />
            </button>
          )}
          {trovati.fam.filter((f) => f.risultati.length > 0).map(({ famiglia: f, risultati }) => (
            <div key={f.codice} className="ric-trovati-gruppo">
              <div className="ric-trovati-testa">
                <span className="ric-trovato-dove"><Icon name="wrench" size={16} /> {f.nome}</span>
                <span className="ric-sotto">{risultati.length} {risultati.length === 1 ? "pezzo" : "pezzi"}</span>
              </div>
              {risultati.slice(0, 5).map((r) => (
                <button key={r.articolo.id} type="button" className="ric-trovato" onClick={() => apri(f.codice, { richiesta: { q: t, id: r.articolo.id } })}>
                  <b>{r.articolo.marca ? `${r.articolo.marca} ` : ""}{r.articolo.codice}</b>
                  <span className="ric-sotto">
                    {f.tipi?.find((x) => x.codice === r.articolo.tipo)?.nome}
                    {" · "}
                    {misureDelTipo(f, r.articolo.tipo).filter((m) => r.articolo.misure?.[m.chiave] != null).slice(0, 3)
                      .map((m) => `${m.nome} ${valoreMisura(r.articolo.misure[m.chiave])}`).join(" · ")}
                  </span>
                  <Icon name="chevron-right" size={18} />
                </button>
              ))}
              {risultati.length > 5 && (
                <button type="button" className="ric-pillola" onClick={() => apri(f.codice, { richiesta: { q: t } })}>Vedi tutti in {f.nome} ({risultati.length}) →</button>
              )}
            </div>
          ))}
          {nessuno && <div className="ric-vuoto">Nessun pezzo trovato per «{t}». Controlla cosa hai scritto o entra in un catalogo qui sotto.</div>}
        </div>
      )}

      <div className="ric-cataloghi">
        <button type="button" className="ric-catalogo-tessera" onClick={() => apri("lampade")}>
          <Icon name="lightbulb" size={26} />
          <b>LED o alogena?</b>
          <span>Lampade per attacco: forma, luce, uso su strada</span>
          <em>{lampade.filter((l) => l.stato !== "tolta").length} lampade</em>
        </button>
        {famiglie.map((f) => (
          <button key={f.codice} type="button" className="ric-catalogo-tessera" onClick={() => apri(f.codice)}>
            <Icon name="wrench" size={26} />
            <b>{f.nome}</b>
            <span>{f.spiega}</span>
            <em>{(articoli[f.codice] ?? []).length} pezzi</em>
          </button>
        ))}
      </div>
    </div>
  );
}
