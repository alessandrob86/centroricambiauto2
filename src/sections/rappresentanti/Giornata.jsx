import React from "react";
import { Icon } from "../../components/Icon.jsx";
import { useAuth } from "../../lib/auth.jsx";
import { Finestra, Freccia, NelPeriodo } from "../andamento/comuni.jsx";
import { Ingresso } from "../andamento/index.jsx";
import * as andamento from "../andamento/api.js";
import { euro, ultimiMesi, periodo, annoPeso, clientePeriodo, nomePeriodo, meseAnno } from "../andamento/conti.js";
import { lungo, visiteDette, tempoDetto } from "./parole.js";

const { useState, useEffect, useMemo } = React;

/* ============================================================
   IL RIEPILOGO DELLA GIORNATA — le visite di quel giorno, e per ogni cliente quanto compra rispetto a prima.
   Gli importi stanno dietro la password di Andamento: si leggono qui dentro e, quando l'area si chiude, spariscono.
   ============================================================ */

/* gli ultimi dodici mesi vanno avanti da soli, un mese alla volta */
const DURATE = [12, 6, 3, 1];
const detto = (n) => (n === 1 ? "Ultimo mese" : `Ultimi ${n} mesi`);

export default function Giornata({ g, k, onChiudi }) {
  const { user } = useAuth(), d = g.giorni[k], aperto = g.gruppi instanceof Map;
  const [dati, setDati] = useState(null), [errore, setErrore] = useState(null), [volta, setVolta] = useState(0);
  const [n, setN] = useState(12), [contro, setContro] = useState("anno");
  const clienti = d.tappe.map((t) => ({ t, c: g.perId.get(t.officina) })), codici = clienti.map((x) => x.c?.codice ?? "").join("|");

  useEffect(() => {
    if (!aperto) { setDati(null); return undefined; }
    let vivo = true; setErrore(null);
    /* chi segue un cliente insieme a un collega non ne vede il fatturato, se conta per l'altro */
    const uno = async (codice) => { try { return [codice, (await andamento.cliente(codice)).valori]; } catch (e) { if (/^Questo cliente/.test(e.message)) return [codice, null]; throw e; } };
    Promise.all([andamento.mesi(), Promise.all([...new Set(codici.split("|").filter(Boolean))].map(uno))]).then(([mesi, l]) => { if (vivo) setDati({ mesi, di: new Map(l) }); }, (e) => {
      if (!vivo) return; if (e instanceof andamento.AreaChiusa) g.rileggiAcquisti(); else setErrore(e.message);
    });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cambia solo con l'area, i clienti e «Riprova»
  }, [aperto, codici, volta]);

  const conti = useMemo(() => {
    if (!dati) return null;
    const pronti = DURATE.map((x) => ({ n: x, ...ultimiMesi(dati.mesi, x) })).filter((x) => x.da); if (!pronti.length) return { pronti };
    const s = pronti.find((x) => x.n === n) ?? pronti[0], per = (c) => periodo(dati.mesi, { da: s.da, a: s.a, contro: c });
    /* dodici mesi: quelli prima e quelli dell'anno prima sono gli stessi */
    const p = per(s.n === 12 ? "anno" : contro), righe = new Map([...dati.di].map(([codice, valori]) => [codice, valori && clientePeriodo(valori, p, annoPeso(dati.mesi, p.a))]));
    const viste = [...righe.values()].filter(Boolean), somma = (q) => viste.reduce((a, x) => a + (Number(x[q]) || 0), 0);
    const voce = p.prima ? "ora_c" : "ora", tot = { ora: somma(voce), prima: p.prima ? somma("prima") : null };
    return { pronti, s, p, righe, voce, tot, cima: Math.max(1, ...viste.flatMap((x) => [x[voce], x.prima ?? 0])), siPuo: { anno: !!per("anno").prima, prima: !!per("prima").prima } };
  }, [dati, n, contro]);

  const fatta = (id) => g.visite.has(`${id}|${d.data}`), fatte = d.tappe.filter((t) => fatta(t.officina)).length;
  const p = conti?.p, largo = (v) => `${Math.max(0, ((Number(v) || 0) / conti.cima) * 100)}%`;
  const pillola = (id, su, testo, fai, spento = false) => <button key={id} type="button" aria-pressed={su} disabled={spento} onClick={fai}>{testo}</button>;

  return (
    <Finestra titolo={lungo(d.data)} onChiudi={onChiudi}>
      <div className="rv-sug rv-foglio alto rv-giornata">
        <p className="sunto"><b>{visiteDette(d.tappe.length)}</b>{fatte > 0 && <> · {fatte === 1 ? "1 fatta" : `${fatte} fatte`}</>} · {d.km} km · {tempoDetto(d.guida || 0)} in auto{d.fine && <> · rientro {d.fine}</>}</p>
        {!aperto ? (
          <section className="rv-sug-porta">
            {g.gruppi === undefined ? <p role="status">Un momento…</p> : g.porta ? <><p>Per vedere quanto comprano i clienti di questa giornata, apri Andamento.</p><Ingresso dentro utente={user?.id} stato={g.porta} onAperta={g.rileggiAcquisti} /></>
              : <><p>Non riesco a leggere gli acquisti.</p><button type="button" className="rv-btn" onClick={g.rileggiAcquisti}><Icon name="refresh-cw" size={16} /> Riprova</button></>}
          </section>
        ) : errore ? <section className="rv-sug-porta"><p role="alert">{errore}</p><button type="button" className="rv-btn" onClick={() => setVolta(volta + 1)}><Icon name="refresh-cw" size={16} /> Riprova</button></section>
          : !conti ? <p role="status">Carico i numeri…</p> : !p ? <p>In Andamento non ci sono ancora mesi interi da confrontare.</p> : (
            <section className="periodo">
              <div className="rv-sug-zone" role="group" aria-label="Periodo">{conti.pronti.map((x) => pillola(x.n, x.n === conti.s.n, detto(x.n), () => setN(x.n)))}</div>
              {conti.s.n !== 12 && (
                <div className="rv-sug-zone contro" role="group" aria-label="Confronta con">
                  {pillola("anno", contro === "anno", "Contro l'anno prima", () => setContro("anno"), !conti.siPuo.anno && contro !== "anno")}
                  {pillola("prima", contro === "prima", conti.s.n === 1 ? "Contro il mese prima" : `Contro i ${conti.s.n} mesi prima`, () => setContro("prima"), !conti.siPuo.prima && contro !== "prima")}
                </div>
              )}
              <p className="quando">{p.prima ? <><span><i className="ora" /> {nomePeriodo(p.ora)}</span><span><i className="prima" /> {nomePeriodo(p.prima)}</span></> : <span><i className="ora" /> {nomePeriodo(p.mesi)}</span>}</p>
              {!p.prima ? <p>Per il confronto servono i dati di {nomePeriodo(p.servono)}, che non sono in Andamento.</p>
                : p.ora.length < p.interi.length && <p>Confronto {p.ora.length} mesi su {p.interi.length}: in Andamento manca {nomePeriodo(p.servono.filter((q) => !p.prima.includes(q)))}.</p>}
            </section>
          )}
        <NelPeriodo.Provider value={true}>
          {p && <div className="insieme"><b>Tutti insieme</b><span><b>{euro(conti.tot.ora)}</b>{conti.tot.prima != null && <small>prima {euro(conti.tot.prima)} <Freccia ora={conti.tot.ora} prima={conti.tot.prima} /></small>}</span></div>}
          <ol>
            {clienti.map(({ t, c }, i) => {
              const r = p && conti.righe.get(c?.codice), si = fatta(t.officina), motivo = aperto && g.urgenze.get(t.officina)?.motivo, niente = r && !r[conti.voce] && !r.prima;
              return (
                <li key={t.officina}>
                  <span className={`num${si ? " fatta" : ""}`}>{si ? <Icon name="check" size={15} strokeWidth={3} /> : i + 1}</span>
                  <span className="chi"><b>{c?.nome ?? "Cliente"}</b><small>{[t.ora, c?.citta, si && "fatta", motivo].filter(Boolean).join(" · ")}</small></span>
                  {p && (r ? (
                    <span className="soldi">
                      <b>{euro(r[conti.voce])}</b>
                      {r.prima != null && !niente && <small>prima {euro(r.prima)} <Freccia ora={r[conti.voce]} prima={r.prima} /></small>}
                    </span>
                  ) : <span className="soldi"><small>{c?.codice && dati.di.has(c.codice) ? "Conta per un collega" : "Nessun acquisto"}</small></span>)}
                  {r && !niente && <span className="barre" aria-hidden="true"><i className="ora" style={{ width: largo(r[conti.voce]) }} />{r.prima != null && <i className="prima" style={{ width: largo(r.prima) }} />}</span>}
                  {r?.ultimo && (!r[conti.voce] || g.urgenze.get(t.officina)?.gruppo === "fermi") && <small className="ultimo">Ultimo acquisto: {meseAnno(r.ultimo)}</small>}
                </li>
              );
            })}
          </ol>
        </NelPeriodo.Provider>
      </div>
    </Finestra>
  );
}
