import React from "react";
import { Icon } from "../../components/Icon.jsx";
import {
  contaEtichetteLocali, caricaEtichette, spostaEtichette, baseEtichette,
  contaDocumentiLocali, caricaDocumenti, spostaDocumenti, baseDocumenti,
  rinominaMedia, mediaNonUsati, togliMediaNonUsati, mediaAppenaCaricati,
} from "../../lib/adminApi.js";

const { useEffect, useState, useCallback } = React;

/* ============================================================
   ETICHETTE PRODOTTO — dal sito al deposito condiviso.

   Operazione da fare una volta sola. Il catalogo è uno e lo leggono due siti:
   finché le foto sono percorsi come «/labels/x.webp» funzionano solo dove
   qualcuno ha copiato quella cartella. Nel deposito, invece, le vede chiunque.
   ============================================================ */
/** Un trasloco: carica i file scelti, poi riscrive il catalogo.
 *  Sempre in quest'ordine — al contrario il catalogo punterebbe, per qualche
 *  secondo, a file che non sono ancora arrivati. */
function Trasloco({ titolo, spiega, cartella, base, conta, carica, sposta, esitoTesto, setErr, accetta, icona }) {
  const [stato, setStato] = useState(null);
  const [fase, setFase] = useState("attesa");   // attesa | carico | riscrivo | fatto
  const [avanz, setAvanz] = useState({ fatti: 0, totale: 0 });
  const [esito, setEsito] = useState(null);

  /* I file che nessun prodotto richiama più: restano dopo una rinomina o
     quando il selettore di cartelle si porta dietro roba che non c'entra.
     Non danno fastidio, ma nessuno sa più quali siano — e non saperlo è il
     motivo per cui poi non si cancellano mai. */
  const [inutili, setInutili] = useState(null);
  const [recenti, setRecenti] = useState(0);
  const [pulendo, setPulendo] = useState(false);

  const aggiorna = useCallback(() => {
    conta().then(setStato).catch(() => setErr("Non riesco a contare i file da spostare."));
    mediaNonUsati(cartella).then(setInutili).catch(() => setInutili(null));
    mediaAppenaCaricati(cartella).then(setRecenti).catch(() => setRecenti(0));
  }, [conta, cartella, setErr]);
  useEffect(() => { aggiorna(); }, [aggiorna]);

  const pulisci = async () => {
    const peso = (inutili.reduce((t, f) => t + f.byte, 0) / 1048576).toFixed(1);
    const elenco = inutili.slice(0, 12).map((f) => `· ${f.nome}`).join("\n");
    const altri = inutili.length > 12 ? `\n… e altri ${inutili.length - 12}` : "";
    if (!window.confirm(
      `Tolgo ${inutili.length} file dal deposito (${peso} MB)?\n\n${elenco}${altri}\n\n`
      + "Nessuno di questi è richiamato da un prodotto. Non si recuperano.")) return;
    setPulendo(true);
    try {
      // Si passano i nomi appena letti, non «tutto ciò che non serve»: fra la
      // lettura e adesso qualcuno potrebbe averne ricollegato uno.
      await togliMediaNonUsati(cartella, inutili.map((f) => f.nome));
      aggiorna();
    } catch (e) { setErr(String(e?.message || "Pulizia non riuscita.")); }
    finally { setPulendo(false); }
  };

  const scegli = async (files) => {
    if (!files?.length) return;
    setEsito(null);
    setFase("carico");
    setAvanz({ fatti: 0, totale: files.length });
    try {
      const car = await carica(files, (fatti, totale) => setAvanz({ fatti, totale }));
      if (car.caricati === 0) {
        setErr("Nessun file caricato: controlla di aver scelto la cartella giusta.");
        setFase("attesa");
        return;
      }
      setFase("riscrivo");
      // Prima i rinominati, finché il catalogo porta ancora il vecchio nome:
      // dopo si riscrive il percorso, e i due passi non si darebbero fastidio
      // ma in quest'ordine si legge meglio cos'è successo.
      await rinominaMedia(cartella, car.rinominati);
      const sp = await sposta();
      setEsito({ ...car, ...sp });
      setFase("fatto");
      aggiorna();
    } catch (e) {
      setErr(String(e?.message || "Lo spostamento non è riuscito."));
      setFase("attesa");
    }
  };

  return (
    <div className="adm-card" style={{ marginBottom: "var(--space-5)" }}>
      <h3 className="adm-h3">{titolo}</h3>
      {spiega(stato)}

      {stato?.riferimenti === 0 && (
        <p className="adm-sub">
          <Icon name="check-circle-2" size={14} color="#2E7D4F" />{" "}
          Nessun prodotto punta più a un percorso locale: il trasloco è finito.
          Il pulsante serve ancora per <b>sostituire</b> un file già collegato —
          stesso nome, contenuto nuovo — e in quel caso il prodotto se ne accorge
          da solo. Per <b>attaccare</b> una scheda a un prodotto che non ce l'ha,
          invece, non basta: il file salirebbe col nome del fornitore e resterebbe
          scollegato, come i {inutili?.length ?? "file"} qui sotto. Si fa da
          <b> Prodotti → Modifica → Schede in PDF</b>.
        </p>
      )}

      <label className="adm-btn" style={{ cursor: fase === "attesa" ? "pointer" : "default", marginTop: "10px" }}>
        <Icon name={icona} size={15} />
        {fase === "carico" ? `Carico… ${avanz.fatti} di ${avanz.totale}`
          : fase === "riscrivo" ? "Riscrivo il catalogo…"
            : `Scegli la cartella ${cartella}`}
        <input type="file" hidden multiple accept={accetta} webkitdirectory="" directory=""
          disabled={fase !== "attesa"} onChange={(e) => scegli(e.target.files)} />
      </label>

      {fase === "carico" && avanz.totale > 0 && (
        <span className="dip-barra-quota" style={{ display: "block", height: 10, marginTop: "10px" }}>
          <span style={{ display: "block", height: "100%", background: "var(--cra-red)", width: `${(avanz.fatti / avanz.totale) * 100}%` }} />
        </span>
      )}

      {esito && (
        <React.Fragment>
          <p className="adm-sub" style={{ marginTop: "10px" }}>
            <Icon name="check-circle-2" size={14} color="#2E7D4F" /> {esitoTesto(esito)}
          </p>

          {/* Un file rifiutato sparisce senza rumore: qui deve leggersi il nome,
              sennò ci si accorge del buco solo quando un cliente apre il link. */}
          {esito.errori?.length > 0 && (
            <div className="adm-sub" style={{ marginTop: "8px", color: "var(--cra-red)" }}>
              <Icon name="triangle-alert" size={14} />{" "}
              <b>{esito.errori.length} non sono passati:</b>
              <ul style={{ margin: "4px 0 0 18px" }}>
                {esito.errori.map((e) => <li key={e}>{e}</li>)}
              </ul>
            </div>
          )}

          {esito.rinominati?.length > 0 && (
            <div className="adm-sub" style={{ marginTop: "8px", opacity: 0.85 }}>
              <Icon name="pencil" size={14} />{" "}
              <b>{esito.rinominati.length} rinominati</b> — il deposito non accetta
              parentesi quadre, accenti e simili. Il catalogo è stato aggiornato di conseguenza.
              <ul style={{ margin: "4px 0 0 18px" }}>
                {esito.rinominati.map((r) => <li key={r.leggibile}>{r.leggibile}</li>)}
              </ul>
            </div>
          )}
        </React.Fragment>
      )}

      <p className="adm-sub" style={{ marginTop: "8px", opacity: 0.75 }}>
        Destinazione: <code>{base()}</code>
      </p>

      {inutili?.length > 0 && (
        <div className="adm-sub" style={{ marginTop: "10px", paddingTop: "10px", borderTop: "1px solid var(--border-subtle, #e2e0da)" }}>
          <b>{inutili.length} file nel deposito non sono richiamati da nessun prodotto</b>
          {" "}({(inutili.reduce((t, f) => t + f.byte, 0) / 1048576).toFixed(1)} MB).
          Restano dopo una rinomina, o quando il selettore si porta dietro una sottocartella.
          {recenti > 0 && (
            <> I <b>{recenti}</b> caricati nelle ultime 24 ore non sono in elenco: quasi sempre
            sono lavoro in corso, non ancora agganciato a un prodotto.</>
          )}
          <details style={{ marginTop: "6px" }}>
            <summary style={{ cursor: "pointer" }}>Vedi quali</summary>
            <ul style={{ margin: "6px 0 0 18px" }}>
              {inutili.map((f) => (
                <li key={f.nome}>{f.nome} <span style={{ opacity: 0.7 }}>· {Math.round(f.byte / 1024)} kB</span></li>
              ))}
            </ul>
          </details>
          <button className="adm-btn ghost mini" style={{ marginTop: "8px" }}
            disabled={pulendo} onClick={pulisci}>
            <Icon name="trash-2" size={13} /> {pulendo ? "Tolgo…" : `Togli i ${inutili.length} file`}
          </button>
        </div>
      )}
    </div>
  );
}

export function EtichetteProdotto({ setErr }) {
  return (
    <React.Fragment>
      <Trasloco
        setErr={setErr}
        titolo="Foto dei prodotti nel deposito"
        cartella="labels" icona="image-plus" accetta="image/*"
        base={baseEtichette} conta={contaEtichetteLocali}
        carica={caricaEtichette} sposta={spostaEtichette}
        spiega={(s) => (
          <p className="adm-sub">
            {s?.riferimenti === 0 ? (
              <React.Fragment>
                Le foto del catalogo stanno nel deposito condiviso, dove le leggono{" "}
                <b>CRA Store e L2F</b> — e anche una terza vetrina domani.
              </React.Fragment>
            ) : (
              <React.Fragment>
                {s ? <b>{s.prodotti} prodotti</b> : "Alcuni prodotti"} hanno la foto scritta come percorso
                del sito (<code>/labels/…</code>). Funziona solo dove quella cartella è stata copiata, ma il
                catalogo è uno solo e lo leggono <b>CRA Store e L2F</b>. Nel deposito condiviso la vedono
                entrambi — e anche una terza vetrina domani.
              </React.Fragment>
            )}
            <br />Scegli la cartella <code>public/labels</code> del progetto L2F.
          </p>
        )}
        esitoTesto={(e) => (
          <React.Fragment>
            <b>{e.caricati}</b> file nel deposito
            {e.principali + e.galleria > 0
              ? <React.Fragment> · <b>{e.principali}</b> foto principali e{" "}
                <b>{e.galleria}</b> gallerie riscritte.</React.Fragment>
              : " · il catalogo puntava già al posto giusto."}
          </React.Fragment>
        )}
      />

      <Trasloco
        setErr={setErr}
        titolo="Schede tecniche e di sicurezza"
        cartella="chimico" icona="file-text" accetta="application/pdf"
        base={baseDocumenti} conta={contaDocumentiLocali}
        carica={caricaDocumenti} sposta={spostaDocumenti}
        spiega={(s) => (
          <p className="adm-sub">
            {s?.riferimenti === 0 ? (
              <React.Fragment>
                Schede tecniche e <b>schede di sicurezza</b> stanno nel deposito condiviso e si
                aprono da entrambi i siti. Per un prodotto chimico la scheda di sicurezza deve
                essere raggiungibile: se ne arriva una nuova, si ricarica da qui.
              </React.Fragment>
            ) : (
              <React.Fragment>
                {s ? <b>{s.riferimenti} documenti</b> : "I documenti"} puntano a <code>/chimico/…</code>,
                una cartella che sta in <code>_sources</code> e <b>non viene pubblicata da nessuno dei due
                siti</b>: oggi quei link sono rotti dappertutto. Fra questi ci sono{" "}
                <b>{s ? s.sicurezza : "diverse"} schede di sicurezza</b>, che per un prodotto chimico devono
                essere raggiungibili.
              </React.Fragment>
            )}
            <br />Scegli la cartella <code>_sources/chimico</code> del progetto L2F.
          </p>
        )}
        esitoTesto={(e) => (
          <React.Fragment>
            <b>{e.caricati}</b> documenti nel deposito
            {e.tecniche + e.sicurezza > 0
              ? <React.Fragment> · <b>{e.tecniche}</b> schede tecniche e{" "}
                <b>{e.sicurezza}</b> di sicurezza ora raggiungibili.</React.Fragment>
              : " · il catalogo puntava già al posto giusto."}
          </React.Fragment>
        )}
      />
    </React.Fragment>
  );
}
