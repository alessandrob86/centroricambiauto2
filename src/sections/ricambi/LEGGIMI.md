# La scheda «Ricambi» dell'area interna (`ricambi`)

> Cosa fa il modulo, non come. Stato: prima versione (28/11/2026), una famiglia sola: le lampade.

## A cosa serve

Cataloghi per trovare il pezzo giusto al banco, fatti per chi ha il cliente davanti: una casella, bottoni
grandi, disegni al posto delle sigle. Le prossime famiglie (crociere a misura, cuffie, Fiat 500 d'epoca)
entrano qui come voci in più.

## Lampade: «LED o alogena?»

Si sceglie l'attacco (o si scrive un codice, anche l'EAN) e compaiono, una accanto all'altra:

1. la lampada **di serie** (alogena, xeno o a incandescenza) come riferimento: ci sono solo
   i valori di luce confermati da una fonte, gli altri restano vuoti, e il colore è indicativo;
2. le lampade delle **altre marche** (oggi OSRAM), prima quelle che si montano su strada;
3. le lampade **L2F** con lo stesso attacco, dalla meno potente alla più potente.

Ogni scheda ha le stesse righe nello stesso ordine: forma (foto o disegno), su strada sì / solo auto in
lista / solo fuori strada, colore della luce, quanta luce, dati, prezzo, frase da dire al cliente.

- Le luci L2F sono «dichiarate dal produttore» e non si confrontano con quelle misurate delle OSRAM.
- Una lampada può dire a quale L2F corrisponde (`l2f_equivalenti`): l'abbinamento si vede sulle due schede.
- Stato: in vendita, fino a esaurimento, tolta. Le tolte le vedono solo i manager.

## I dati

| Dove | Cosa | Chi scrive |
|---|---|---|
| `ric_lampade` | lampade delle altre marche e di serie | manager, finanza, amministratore |
| catalogo `products` (scheda «lampade» del foglio) | lampade L2F | il foglio, con «Aggiorna dal foglio» |

La tabella e i dati di partenza sono nello script `ric_lampade.sql` (fuori dal repository, eseguito dal
SQL Editor di Supabase). Il sito L2F non usa `ric_lampade`.

## La pagina d'ingresso

Una casella che cerca in tutti i cataloghi (codice, EAN, misure, attacco, auto) e dice dove ha trovato;
sotto, un riquadro grande per ogni catalogo. Dal Desk e dai link si arriva già nel posto giusto con
`fuoco`: `lampade:H7`, `crociere:q=27x82`, `crociere:id=…`.

## Cataloghi a misura (crociere, poi cuffie…)

Un motore solo (`CatalogoMisura.jsx`, conti in `misure.js`). La descrizione di ogni catalogo sta nel
database (`ric_famiglie`): i tipi, le misure di ogni tipo, la guida «Come si misura», la tolleranza di
partenza (crociere ±0,5 mm, come nel catalogo HTML di prima). Una famiglia nuova non tocca il codice,
salvo il disegno del pezzo (`Disegni.jsx`).

- **Una casella**: due o tre numeri sono misure, lettere e cifre o un numero lungo sono un codice, il resto
  è un'auto. Sotto c'è sempre scritto cosa ha capito, e un tocco lo corregge.
- **Per misura**: ogni numero va sulla misura che gli torna meglio (i denti esatti), entro la tolleranza;
  risultati dal più vicino, con lo scarto accanto («uguale», «−0,2»). I pezzi vecchi non compaiono, salvo
  la spunta; per codice si trovano sempre.
- **Alternative**: stesso tipo, e stesse misure (tutte quelle in comune, almeno due, diametro compreso,
  entro 0,3 mm) oppure lo stesso codice originale. Si vedono nella riga e nella scheda del pezzo.
- **Manager**: segnano un pezzo verificato (il database scrive chi e quando), da verificare o vecchio con
  il sostituto, e scrivono le note per il banco.

| Tabella | Cosa |
|---|---|
| `ric_famiglie` | un catalogo: tipi, misure, guida, esempi, tolleranza |
| `ric_articoli` | un pezzo: tipo, marca, codice, misure (JSON), note, stato, foto |
| `ric_codici` | codici del pezzo: fornitore, originale (OE), alias, nostro; `codice_norm` senza segni |
| `ric_applicazioni` | su quali auto va (quando il fornitore lo dice) |

Leggono tutti i dipendenti, scrivono manager, finanza e amministratore. Gli script per creare le tabelle e
caricare i dati sono fuori dal repository (eseguiti dal SQL Editor di Supabase): i dati dei cataloghi dei
fornitori non vanno nel codice.

## I riquadri del Desk

- `r_lampade` («LED o alogena?»): gli attacchi più chiesti; un tocco apre le lampade con l'attacco scelto.
- `r_crociere` («Crociere per misura»): si scrivono le misure e si apre il catalogo con la ricerca fatta.

- Compaiono subito e chiedono i dati dopo: le lampade appena aperta la pagina, le crociere solo quando
  si tocca la casella (`cache.js`: in memoria per dieci minuti, si svuota quando un manager cambia qualcosa).
- Sul telefono stanno in cima alla pagina personale (`STRUMENTI_TELEFONO` in `Interno.jsx`).
