import React from "react";
import { Icon } from "../../components/Icon.jsx";
import * as api from "./api.js";
import { giorno } from "./conti.js";
import { useDati, useAzione, Attesa, Finestra } from "./comuni.jsx";
import { dispositivo, disponibile, segno, segna, attivaQui, prepara, attiva, entra, spenta } from "./impronta.js";

const { useState, useEffect, useRef } = React;

/* ============================================================
   ENTRARE SENZA PASSWORD: con l'impronta, Face ID o Windows Hello.

   Si attiva da dentro, quindi dopo aver scritto la password almeno una volta
   su quel dispositivo. La password resta e funziona sempre.
   ============================================================ */

/** La sfida pronta in anticipo, finché serve. Se non arriva (niente rete, funzione che manca) resta la password. */
function useSfida(cosa, serve) {
  const sfida = useRef(null);
  const [arrivata, setArrivata] = useState(null);
  useEffect(() => {
    if (!serve) return undefined;
    let vivo = true;
    prepara(cosa).then((s) => { if (vivo) { sfida.current = s; setArrivata(s); } }, () => {});
    return () => { vivo = false; };
  }, [cosa, serve]);
  /* Una sfida si usa una volta: al secondo tentativo se ne chiede un'altra. */
  const usa = () => { const s = sfida.current; sfida.current = null; return s; };
  return [arrivata, usa];
}

/** Sulla porta: il pulsante grande, se su questo dispositivo è attiva. */
export function useSenzaPassword(utente, bloccato) {
  const [pronta, setPronta] = useState(() => !bloccato && attivaQui(utente));
  const [spentaQui, setSpentaQui] = useState(false);
  const [sfida, usa] = useSfida("entra", pronta);
  const spegni = () => { setPronta(false); setSpentaQui(true); };
  useEffect(() => { if (sfida && spenta(utente, sfida)) spegni(); }, [sfida, utente]);
  const prova = async () => {
    const r = await entra(utente, usa());
    if (r.spenta) { spegni(); return null; }
    if (r.ok) { const s = await api.stato(); if (s?.aperta) return s; }
    throw new Error("Non ha funzionato. Riprova, oppure scrivi la password.");
  };
  return { pronta, spentaQui, prova };
}

const Attivazione = ({ utente, sfida, testo, onFatto, classe = "pieno" }) => {
  const az = useAzione();
  const vai = () => az.fai(async () => {
    const r = await attiva(utente, sfida());
    if (r.ok) onFatto(); else if (!r.annullato) throw new Error("L'attivazione non è riuscita. Riprova.");
  });
  return (
    <>
      <button type="button" className={`and-btn ${classe}`} disabled={az.occupato} onClick={vai}><Icon name="fingerprint" size={17} /> {az.occupato ? "Un momento…" : testo}</button>
      {az.errore && <p className="and-errore" role="alert">{az.errore}</p>}
    </>
  );
};

/** Dentro, dopo la password: si propone una volta sola per dispositivo. */
export function Proposta({ utente }) {
  const [chiede, setChiede] = useState(false);
  const [fatto, setFatto] = useState(false);
  useEffect(() => {
    let vivo = true;
    if (!segno(utente)) disponibile().then((si) => { if (vivo) setChiede(si); });
    return () => { vivo = false; };
  }, [utente]);
  const [sfida, usa] = useSfida("attiva", chiede);
  const d = dispositivo();
  if (fatto) return <p className="and-scheda and-fatta" role="status"><Icon name="check-circle-2" size={18} /> <span>Fatto. Da adesso su {d.questo} entri con {d.come}.</span></p>;
  if (!chiede || !sfida) return null;
  return (
    <section className="and-scheda and-proposta" aria-label="Entrare senza password">
      <Icon name="fingerprint" size={34} />
      <div>
        <h2>La prossima volta entra con {d.come}</h2>
        <p>Su {d.questo} non dovrai riscrivere la password.{d.nome === "Computer Windows" ? " Va bene anche il PIN del computer." : ""}</p>
        <div className="and-riga">
          <Attivazione utente={utente} sfida={usa} testo="Attiva" onFatto={() => setFatto(true)} />
          <button type="button" className="and-btn leggero" onClick={() => { segna(utente, "dopo"); setChiede(false); }}>Non ora</button>
        </div>
      </div>
    </section>
  );
}

/** In fondo alla pagina: per attivarla più avanti, o per togliere un dispositivo. Se il database non risponde
 *  sull'impronta (il sito può uscire prima di lui) non si mostra: resta la password. */
export function SenzaPassword({ utente }) {
  const [si, setSi] = useState(false);
  const [risponde, setRisponde] = useState(false);
  const [aperta, setAperta] = useState(false);
  useEffect(() => {
    let vivo = true;
    disponibile().then((x) => { if (vivo) setSi(x); });
    api.impronte().then(() => { if (vivo) setRisponde(true); }, () => {});
    return () => { vivo = false; };
  }, []);
  if (!risponde || (!si && !attivaQui(utente))) return null;
  return (
    <>
      <button type="button" className="and-btn leggero piccolo and-senza" onClick={() => setAperta(true)}><Icon name="fingerprint" size={16} /> Entrare senza password</button>
      {aperta && <Dispositivi utente={utente} si={si} onChiudi={() => setAperta(false)} />}
    </>
  );
}

function Dispositivi({ utente, si, onChiudi }) {
  const { dati, errore, ricarica } = useDati(() => api.impronte(), []);
  const [qui, setQui] = useState(() => segno(utente));
  const manca = si && (!qui || qui === "dopo");
  const [, usa] = useSfida("attiva", manca);
  const az = useAzione(), d = dispositivo();
  const togli = (id) => az.fai(() => api.improntaTogli(id)).then((r) => {
    if (!r.ok) return;
    if (id === qui || (qui === "si" && dati.mie.length === 1)) { segna(utente, null); setQui(null); }
    ricarica();
  });
  return (
    <Finestra titolo="Entrare senza password" onChiudi={onChiudi} piede={<button type="button" className="and-btn pieno" onClick={onChiudi}>Fatto</button>}>
      {manca && <><p>Su {d.questo} puoi entrare con {d.come}, senza riscrivere la password.</p>
        <Attivazione utente={utente} sfida={usa} testo={`Attiva su ${d.questo}`} classe="" onFatto={() => { setQui(segno(utente)); ricarica(); }} /></>}
      {!manca && qui && <p>Su {d.questo} entri con {d.come}. La password funziona sempre.</p>}
      {errore && <p className="and-errore" role="alert">{errore}</p>}
      {!dati && !errore && <Attesa testo="Un momento…" />}
      {dati?.mie.length > 0 && (
        <ul className="and-dispositivi">
          {dati.mie.map((x) => (
            <li key={x.id}>
              <span>{x.nome}{x.id === qui && <b> (questo)</b>}<small>{x.usata_il ? `Usato il ${giorno(x.usata_il)}` : `Attivato il ${giorno(x.creata_il)}`}</small></span>
              <button type="button" className="and-btn leggero rosso piccolo" disabled={az.occupato} aria-label={`Togli ${x.nome}`} onClick={() => togli(x.id)}>Togli</button>
            </li>
          ))}
        </ul>
      )}
      {az.errore && <p className="and-errore" role="alert">{az.errore}</p>}
    </Finestra>
  );
}
