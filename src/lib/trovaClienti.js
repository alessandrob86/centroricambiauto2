/* Cercare un cliente scrivendo come viene: nome, numero o città. Senza React e senza rete.

   Il numero: gli zeri davanti non contano (1234, 001234 e 00001234 sono lo stesso), e nemmeno punti e spazi (1.234).
   Il nome: non contano punti, accenti, apostrofi, maiuscole, ordine delle parole, S.r.l. e simili; «off.» è «officina».
   Se scritto così non c'è nessuno, si guarda chi gli somiglia (una lettera sbagliata, in più, in meno o scambiata).
   Sul numero invece non si indovina: con una cifra sbagliata si finirebbe da un altro cliente. */

const semplice = (s) => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const senzaZeri = (s) => s.replace(/^0+(?=.)/, "");

/* «a b c auto» → «abc auto»: le sigle puntate diventano una parola. */
const unite = (t) => t.replace(/(^| )([a-z](?: [a-z])+)(?= |$)/g, (_, p, s) => p + s.replace(/ /g, ""));
const fratelli = (t) => t.replace(/(^| )(?:f lli|flli)(?= |$)/g, "$1fratelli");
const INTERE = { off: "officina", offic: "officina", autoff: "autofficina", mecc: "meccanica", carr: "carrozzeria", carrozz: "carrozzeria", elettr: "elettrauto", soc: "societa", coop: "cooperativa", ric: "ricambi" };

/* Parole che chi cerca può mettere o no. */
const FORME = new Set(["srl", "srls", "snc", "sas", "spa", "ss", "scarl", "coop", "societa", "soc", "ditta"]);
const VUOTE = new Set(["e", "ed", "di", "del", "della", "dei", "de", "la", "il", "lo", "le", "c", "ec"]);
const NUMERO = new Set(["cod", "codice", "cliente", "numero", "num", "nr", "n", "c"]);
const inizioForma = (q) => q.length < 5 && [...FORME].some((f) => f.startsWith(q));

const schede = new WeakMap();
/* Le parole attaccate una all'altra, ricordando dove comincia ognuna: così «autorossi» trova «Auto Rossi» e «abc» trova «A.B.C.». */
function attaccate(parole) {
  let testo = ""; const inizi = [];
  for (const p of parole) { inizi.push(testo.length); testo += p; }
  return { testo, inizi };
}
function scheda(c, leggi) {
  let s = schede.get(c);
  if (s?.leggi === leggi) return s;
  const { nome, codici, citta } = leggi(c);
  const parole = fratelli(semplice(nome)).split(" ").map((p) => INTERE[p] ?? p);
  const cod = (codici ?? []).filter(Boolean).map((x) => semplice(x).replace(/ /g, ""));
  s = { leggi, nome: attaccate(parole), citta: attaccate(semplice(citta).split(" ").filter(Boolean)), codici: cod, nudi: cod.map(senzaZeri) };
  schede.set(c, s);
  return s;
}

/* Quanto bene `q` sta in un testo: 4 la parola intera, 3 l'inizio di una parola, 2 in mezzo; 0 niente. */
function dentro(q, { testo, inizi }) {
  let meglio = 0;
  for (let i = testo.indexOf(q); i >= 0; i = testo.indexOf(q, i + 1)) {
    const n = inizi.indexOf(i), fine = i + q.length;
    if (n >= 0) { if (fine === testo.length || inizi.includes(fine)) return 4; meglio = 3; }
    else if (!meglio && q.length >= 3) {
      const taglia = inizi.some((x) => x > i && x < fine);   // a cavallo di due parole: solo se è lungo, sennò è un caso
      if (!taglia || q.length >= 6) meglio = 2;
    }
  }
  return meglio;
}

/* Quanti sbagli ci sono fra quello che è scritto e l'inizio di `t` (lettera in più, in meno, diversa, due scambiate). */
function sbagli(q, t, max) {
  let prima = null, sopra = Array.from({ length: t.length + 1 }, (_, j) => j);
  for (let i = 1; i <= q.length; i += 1) {
    const riga = [i]; let minimo = i;
    for (let j = 1; j <= t.length; j += 1) {
      let v = Math.min(sopra[j] + 1, riga[j - 1] + 1, sopra[j - 1] + (q[i - 1] === t[j - 1] ? 0 : 1));
      if (prima && j > 1 && q[i - 1] === t[j - 2] && q[i - 2] === t[j - 1]) v = Math.min(v, prima[j - 2] + 1);
      riga.push(v); if (v < minimo) minimo = v;
    }
    if (minimo > max) return max + 1;
    prima = sopra; sopra = riga;
  }
  return Math.min(...sopra);
}
function somiglia(q, { testo, inizi }) {
  if (q.length < 4 || /\d/.test(q)) return 0;
  const max = q.length >= 8 ? 2 : 1; let meglio = 0;
  for (const i of inizi) {
    const t = testo.slice(i, i + q.length + max), n = sbagli(q, t, max);
    if (n <= max) meglio = Math.max(meglio, 1.5 - n / 4 - (q[0] === t[0] ? 0 : .5));
  }
  return meglio;
}

/* Il numero cliente: è lui, comincia così, ce l'ha dentro. */
function numero(cifre, s) {
  const n = senzaZeri(cifre); let meglio = 0;
  s.codici.forEach((intero, i) => {
    const nudo = s.nudi[i];
    if (nudo === n) meglio = 5;
    else if (nudo.startsWith(n)) meglio = Math.max(meglio, 3.5);
    else if (n.length >= 3 && intero.includes(n)) meglio = Math.max(meglio, 2);
  });
  return meglio;
}

function leggiDomanda(testo) {
  const grezzo = String(testo ?? "").trim();
  /* solo cifre, con punti, spazi o trattini in mezzo: è un numero cliente */
  if (/\d/.test(grezzo) && /^[\d\s.,'\-/#]+$/.test(grezzo)) { const n = grezzo.replace(/\D/g, ""); return /^0+$/.test(n) ? [] : [{ q: n, numero: true, solo: true }]; }
  let parole = fratelli(unite(semplice(grezzo))).split(" ").filter(Boolean).map((p) => (/^[o0]+\d+$/.test(p) ? p.replace(/o/g, "0") : p));   // la O al posto dello zero
  const cifre = parole.filter((p) => /^\d+$/.test(p));
  if (cifre.length && parole.every((p) => /^\d+$/.test(p) || NUMERO.has(p))) { const n = cifre.join(""); return /^0+$/.test(n) ? [] : [{ q: n, numero: true, solo: true }]; }
  const utili = parole.filter((p) => !FORME.has(p) && !VUOTE.has(p));
  if (utili.length) parole = utili;
  return parole.map((q, i) => ({ q, numero: /^\d+$/.test(q), forse: i > 0 && i === parole.length - 1 && inizioForma(q) }));
}

const DI_SOLITO = (c) => ({ nome: c.nome, codici: [c.codice, ...(c.vecchi ?? [])], citta: c.citta });

/** Chi si sta cercando, dal più probabile. `lista`: i clienti; `esatti`: quanti sono scritti proprio così, gli altri dopo gli somigliano;
    `cerca`: c'è davvero qualcosa da cercare (con la casella vuota, o con soli zeri, tornano tutti). */
export function trovaClienti(clienti, testo, leggi = DI_SOLITO) {
  const domanda = leggiDomanda(testo);
  if (!domanda.length) return { lista: clienti, esatti: clienti.length, cerca: false };
  /* di ogni cliente: la somma dei voti e il voto più basso; niente se una parola non c'è */
  const giro = (voto, fra) => {
    const presi = [];
    for (const c of fra) {
      const s = scheda(c, leggi); let somma = 0, minimo = 9, tutte = true;
      for (const d of domanda) { const v = voto(d, s); if (!v && !d.forse) { tutte = false; break; } somma += v; if (v) minimo = Math.min(minimo, v); }
      if (tutte && somma) presi.push({ somma, minimo, c });
    }
    return presi.sort((a, b) => b.somma - a.somma);
  };
  const esatto = ({ q, numero: n }, s) => {
    const nome = dentro(q, s.nome), nudo = senzaZeri(q);
    const codice = n ? numero(q, s) : nudo.length >= 3 && s.nudi.some((x) => x.startsWith(nudo)) ? 5 : 0;
    return Math.max(nome && nome + .5, dentro(q, s.citta), codice);
  };
  const cosi = giro(esatto, clienti), lista = cosi.map((x) => x.c);
  /* se qualcuno comincia proprio così basta lui; sennò si guarda anche chi somiglia («rosi» sta dentro «Ambrosio», ma forse è «Rossi») */
  if (domanda.some((d) => d.solo) || cosi.some((x) => x.minimo >= 3)) return { lista, esatti: lista.length, cerca: true };
  const gia = new Set(lista);
  const altri = giro((d, s) => esatto(d, s) || somiglia(d.q, s.nome) || somiglia(d.q, s.citta), clienti.filter((c) => !gia.has(c)));
  return { lista: [...lista, ...altri.map((x) => x.c)], esatti: lista.length, cerca: true };
}
