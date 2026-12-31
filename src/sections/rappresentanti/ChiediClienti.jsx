import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { useAuth } from "../../lib/auth.jsx";
import { cercaOfficineLibere } from "../../lib/internoApi.js";
import { trovaClienti } from "../../lib/trovaClienti.js";
import { Finestra } from "../andamento/comuni.jsx";
import { chiedi, leggiRichieste, ritira } from "../clienti/api.js";
import { aperte, elenco, perche } from "../clienti/conti.js";
import * as api from "./api.js";
import { Casella, nessunCliente } from "./Cerca.jsx";
import { bello } from "./zone.js";

const { useCallback, useEffect, useMemo, useState } = React;
const CHIESTO = { aggiungi: "Hai chiesto di seguirlo", togli: "Hai chiesto di non seguirlo più" };

/* Un rappresentante non si prende un cliente e non lo lascia: lo chiede, e un amministratore
   o un manager risponde. Si cerca il cliente e si tocca un tasto; finché non rispondono si può ritirare. */
export function ChiediClienti() {
  const { isStaff, isAdmin, ruolo } = useAuth(), [aperta, setAperta] = useState(false);
  if (!isStaff || isAdmin || ruolo !== "rappresentante") return null;   // chi gestisce assegna da «Clienti»
  return (
    <div className="rv-chiedi-riga">
      <button type="button" className="rv-btn" onClick={() => setAperta(true)}><Icon name="users" size={16} /> Chiedi o lascia un cliente</button>
      {aperta && <Modulo onChiudi={() => setAperta(false)} />}
    </div>
  );
}

function Modulo({ onChiudi }) {
  const [testo, setTesto] = useState(""), [miei, setMiei] = useState([]), [altri, setAltri] = useState(null), [richieste, setRichieste] = useState(null), [occupato, setOccupato] = useState(null), [detto, setDetto] = useState(null);
  const lunga = useMemo(() => testo.trim().split(/\s+/).sort((a, b) => b.length - a.length)[0] ?? "", [testo]);
  const rileggi = useCallback(async () => { try { setRichieste(await leggiRichieste()); } catch { setRichieste((r) => r ?? []); } }, []);
  useEffect(() => { rileggi(); api.clienti().then(setMiei, () => {}); }, [rileggi]);
  useEffect(() => {
    if (lunga.length < 2) { setAltri(null); return undefined; }
    let vivo = true;
    const t = setTimeout(() => cercaOfficineLibere(lunga, 25).then((r) => vivo && setAltri(r), () => vivo && setAltri([])), 350);
    return () => { vivo = false; clearTimeout(t); };
  }, [lunga]);

  const righe = useMemo(() => {
    if (lunga.length < 2) return [];
    const suoi = new Set(miei.map((c) => c.id)), t = trovaClienti(miei, testo);
    const tutti = (altri ?? []).filter((o) => !suoi.has(o.id) && !o.e_mio).map((o) => ({ id: o.id, nome: o.ragione_sociale, codice: o.codice_cliente, citta: o.citta, di: o.seguito_da_altri ? elenco(o.agenti ?? []) || "un collega" : null }));
    const a = trovaClienti(tutti, testo);
    return [...t.lista.slice(0, t.esatti).map((c) => ({ ...c, mio: true })), ...a.lista.slice(0, a.esatti)].slice(0, 20);
  }, [lunga, testo, miei, altri]);
  const mie = aperte(richieste).filter((r) => r.mia);
  const fai = async (id, gesto, riuscito) => {
    setOccupato(id); setDetto(null);
    try { await gesto(); await rileggi(); setDetto({ testo: riuscito }); }
    catch (e) { setDetto({ testo: perche(e, "La richiesta non è partita. Controlla la connessione e riprova."), male: true }); }
    finally { setOccupato(null); }
  };
  const ritirala = (r) => fai(r.officina_id, () => ritira(r.id), "Richiesta ritirata.");
  const riga = ({ id, nome, sotto, richiesta, mio }) => (
    <li key={id}>
      <span className="chi"><b>{nome}</b>{sotto && <small>{sotto}</small>}{richiesta && <small className="esito">{CHIESTO[richiesta.tipo]}: aspetti la risposta</small>}</span>
      <span className="tasti">{richiesta
        ? <button type="button" className="rv-btn piccolo" disabled={occupato === id} onClick={() => ritirala(richiesta)}>Ritira</button>
        : <button type="button" className={`rv-btn piccolo ${mio ? "" : "pieno"}`} disabled={occupato === id} aria-label={`${mio ? "Chiedi di non seguirlo più" : "Chiedi di seguirlo"}: ${nome}`}
          onClick={() => fai(id, () => chiedi(id, mio ? "togli" : "aggiungi", null), "Richiesta mandata. Quando rispondono te lo dice la campanella.")}>{mio ? "Lascialo" : "Chiedilo"}</button>}</span>
    </li>
  );

  return (
    <Finestra titolo="Chiedi o lascia un cliente" onChiudi={onChiudi}>
      <div className="rv-foglio">
        <Casella testo={testo} setTesto={setTesto} />
        {detto && <p className={detto.male ? "rv-errore" : "rv-fatto"} role="status">{detto.testo}</p>}
        {lunga.length >= 2 ? (
          righe.length ? <ul className="rv-clienti stretti">{righe.map((c) => riga({ id: c.id, nome: c.nome, mio: c.mio, richiesta: mie.find((r) => r.officina_id === c.id),
            sotto: [c.codice, bello(c.citta), c.mio ? "è fra i tuoi" : c.di ? `lo segue ${c.di}` : null].filter(Boolean).join(" · ") }))}</ul>
            : <p role="status">{altri === null ? "Cerco…" : nessunCliente(testo)}</p>
        ) : mie.length > 0 ? (
          <ul className="rv-clienti stretti">{mie.map((r) => riga({ id: r.officina_id, nome: r.ragione_sociale, richiesta: r }))}</ul>
        ) : <p className="rv-dove">Cerca un cliente. Un amministratore o un manager riceve la tua richiesta e risponde.</p>}
      </div>
    </Finestra>
  );
}
