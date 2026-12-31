import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

/* Le immagini delle promozioni, disegnate da OpenAI: sfondo, prodotto senza il suo
 * sfondo, logo della promozione, testi e prezzo, nel formato scelto. Il sito ci
 * appoggia solo i loghi veri di CRA e dei marchi (src/sections/promozioni/
 * disegno.js), che non si devono ridisegnare.
 *
 * POST { azione: "stato" }  → la chiave funziona? che modello si usa? (gratis)
 * POST { azione: "crea", campagna, formato, titolo, modi, base, … } → { ids, modi }:
 *        una proposta per ogni modo chiesto. «abbellita» rifinisce l'immagine
 *        standard fatta dal sito (`base`), «sfondo» ne cambia solo lo sfondo,
 *        «libera» inventa tutto. I disegni vanno avanti da soli, e la pagina
 *        guarda le righe di `promo_immagini` finché non sono pronte. Con `da` (un
 *        disegno già fatto) si rifà uguale in un'altra forma; con `da` e `simili`
 *        se ne fanno altri tre in quello stile; con `da` e `correzione` si cambia
 *        solo quello che si chiede.
 * POST { azione: "scegli", tieni: [id], scarta: [id] } → tiene quelle scelte e
 *        cancella le altre proposte.
 *
 * La usa solo chi è abilitato in «Persone e permessi → Chi vede cosa» (ruolo o
 * persona): lo controlla `modulo_abilitato`, non la pagina. A OpenAI vanno i
 * testi della promozione col suo prezzo pubblico, le istruzioni, la foto del
 * prodotto e l'immagine standard, che dice le stesse cose: mai costi, clienti o
 * nomi di persone.
 *
 * Segreti: OPENAI_API_KEY. Modello, qualità e tetto del mese stanno in
 * `promo_ia` e si cambiano dalla pagina.
 */

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

const OPENAI = Deno.env.get("OPENAI_URL") ?? "https://api.openai.com/v1";
const BUCKET = "cra-interno";
/* L'ultimo che conosciamo: vale se l'elenco dei modelli non si può leggere, o
   se uno più nuovo rifiuta la richiesta. */
const MODELLO_NOTO = "gpt-image-2.6-sunburst";
/* Il server ha 150 secondi in tutto: qualcuno serve per salvare. */
const TEMPO = Number(Deno.env.get("PROMO_TEMPO_MS") ?? 135_000);
const MAX_FOTO = 8_000_000;
/* L'immagine standard arriva già scritta come testo: un JPEG da 1600 punti ne occupa mezzo milione. */
const MAX_BASE = 6_000_000;
/* Dollari per un milione di gettoni, dalla pagina dei prezzi di OpenAI (30/12/2026). */
const PREZZI = { testo: 5, immagine: 8, uscita: 30 };

/* ---------- La regia ----------
   Ogni immagine nasce da due cose: l'ambiente dell'ARTICOLO (una batteria non sta
   dove sta un olio) e l'umore della PROMOZIONE (luce, stagione, colori). La scena
   può essere spettacolare, ma i colori restano tre e dietro le scritte si calma. */

/* `idee`: tre spunti da film per le scene inventate. A ogni proposta ne tocca uno
   diverso, e ChatGPT lo reinventa intorno al prodotto. */
type Campagna = { toni: string; umore: string; logo: string; idee: string[] };
/* Le stesse chiavi di src/sections/promozioni/campagne.js. */
const CAMPAGNE: Record<string, Campagna> = {
  mese: { toni: "charcoal grey with a touch of warm gold", umore: "calm and premium, one warm key light from the side",
    logo: "letters built like a polished chrome-and-gold emblem from a car grille, with a small torn calendar page tucked behind them",
    idee: ["the product stands on the edge of a colossal polished gear that turns like a carousel, golden dust falling through the light",
      "a blank calendar page as big as a building tears open and the product comes out through the tear, wrapped in golden light",
      "a theatre whose curtains are made of brushed steel, opening on the product"] },
  lampo: { toni: "black and golden yellow", umore: "speed: a few long streaks of golden light passing behind the product",
    logo: "letters leaning forward at full speed, struck through by a real electric arc shaped like a lightning bolt, a few sparks flying off",
    idee: ["the product bursts through a wall of black glass, frozen in mid-air with thousands of golden splinters around it",
      "a storm cloud inside a dark hall: a golden lightning bolt strikes the ground right behind the product and lights up the whole scene",
      "a gigantic stopwatch lying flat as a stage, its hands made of golden light, the product racing around the dial"] },
  blackfriday: { toni: "deep black with thin gold rim light", umore: "elegant and theatrical, a glossy black floor with a soft reflection",
    logo: "huge glossy black letters with glowing gold edges, bursting out of a torn price tag, one thin red stripe",
    idee: ["a huge black vault door swings open and golden light pours out around the product",
      "a black silk cloth as big as a room is pulled away in one gesture, revealing the product in mid-air",
      "a night skyline made of tall glossy black price tags, all blank, with the product shining on the highest one"] },
  natale: { toni: "deep red, dark green and a little gold", umore: "a magical Christmas evening, warm lights glowing in the dark, a little snow in the air",
    logo: "chunky enamel letters in cream and gold with a little snow resting on top, wrapped by a string of lights whose bulbs are tiny spark plugs",
    idee: ["a Christmas tree built entirely of chrome spanners, gears and sockets, glowing with warm lights, the product at its foot like the best present",
      "a glass snow globe as big as a car with the product inside and snow whirling around it",
      "a sleigh made of engine parts flying over a snowy town at night, carrying the product"] },
  gomme: { toni: "graphite grey with a touch of gold", umore: "cool daylight on wet asphalt with faint tyre tracks",
    logo: "letters moulded in tyre rubber with real tread on their sides and pale edges, wrapped around half of a shining alloy wheel, with gold wheel nuts",
    idee: ["a mountain road whose bends are the tread of a gigantic tyre, the product standing on the highest bend",
      "a wave of rainwater thrown up by a spinning wheel, frozen in mid-air like an arch around the product",
      "a lighthouse made of stacked alloy wheels in the fog, with the product glowing at the top as its light"] },
  estate: { toni: "deep sea blue with warm sunlight", umore: "late-afternoon sun from one side, long crisp shadows, a feeling of fresh air",
    logo: "letters like a chrome badge from a vintage convertible, a golden sun rising behind them shaped like a steering wheel, a light breath of cool air",
    idee: ["an open car bonnet that turns into a beach: turquoise water, warm sand, the product standing on the shore",
      "on one side the asphalt melts in the heat, on the other a cool blue breeze freezes it, and the product stands exactly on the border",
      "a small iceberg floating in a warm summer sea at sunset, the product standing on top of it"] },
  inverno: { toni: "midnight blue and ice white", umore: "cold still air, a light mist and very fine snow, one small warm light far away",
    logo: "massive letters carved out of clear blue ice, fresh snow on top and icicles below, lit from behind by a warm car headlight that glows through the ice",
    idee: ["the product breaks out of a block of clear ice, splinters flying, a warm glow coming from inside",
      "a frozen lake at night with the product in the middle and cracks of golden light spreading from it under the ice",
      "a snowstorm that stops in a perfect circle around the product: inside the circle it is warm and calm"] },
  novita: { toni: "deep red fading to black", umore: "a reveal: one spotlight from above on a round pedestal, darkness around",
    logo: "solid white-and-gold letters bursting out of a wooden crate that has just been opened, rays of light and a few splinters",
    idee: ["a red velvet curtain tens of metres high opens on the product, light running down its folds",
      "a wooden crate has landed from the sky and its sides fall open like petals around the product",
      "a launch pad at night, the product ready for lift-off among clouds of smoke lit red from below"] },
  fineserie: { toni: "white and light grey with a touch of red", umore: "bright, clean and minimal, one soft shadow",
    logo: "bold red letters painted on a strip of workshop barrier tape, stretched and about to snap, with a worn ink-stamp texture",
    idee: ["a gigantic hourglass in a white space, its last red grains falling around the product",
      "an endless, empty white hall with one single product left, under a spotlight",
      "a huge sheet of white paper torn in the middle, the product coming through the tear"] },
  kit: { toni: "dark green and charcoal", umore: "neat and ordered, soft light from above",
    logo: "cream letters fitted like tools into the cut foam of an open tool case, with a spanner and a bolt lying beside them",
    idee: ["an exploded view: every piece of the product floats in the air in perfect order, as if time had stopped",
      "a toolbox as big as a theatre, open like a stage, with the product as its star",
      "the movement of a giant mechanical watch, with the pieces of the product fitting into it like gears"] },
  anni35: { toni: "golden yellow and charcoal", umore: "a celebration, elegant: a little gold confetti falling, far out of focus",
    logo: "a big number 35 as a polished car emblem with gear teeth around it, crossed spanners like a laurel, charcoal and red on gold, a little confetti",
    idee: ["a gigantic birthday cake made of polished gears and pistons, with fountains of sparks instead of candles",
      "a golden road winding through big gear-shaped arches towards the horizon, the product at its start",
      "golden fireworks shaped like gears and spanners bursting over a dark town"] },
  libera: { toni: "charcoal grey, neutral", umore: "confident and energetic, warm light from one side",
    logo: "bold three-dimensional letters built around one clever visual idea that comes from the meaning of the words",
    idee: ["take the name of the promotion literally and turn it into a spectacular film set around the product",
      "the product as a gigantic monument in a city square made of mechanical parts, lit by the headlights of the cars around it",
      "a miniature world of roads, hills and tiny cars in which the product is as tall as a skyscraper"] },
};

const MONDI: Array<[RegExp, string]> = [
  [/batteri|accumulator|avviator|booster/i, "an open engine bay in near darkness, only the edges of the metal catching the light, a faint electric glow near the product"],
  [/lampad|\bled\b|xenon|\bfar[oi]\b|fanal|\bluc[ei]\b/i, "an empty road at night with thin fog, one soft beam of light crossing the frame behind the product"],
  [/\boli[oi]\b|lubrific|\b\d{1,2}w-?\d{2}\b|\batf\b|\bgrass[oi]\b/i, "dark brushed metal with one slow ribbon of golden oil flowing behind the product"],
  [/\bfren|pastigli|pasticch|\bdisc(o|hi)\b|\bpinz|ganasc/i, "the surface of a large brake disc, out of focus, with a hint of heat glow"],
  [/clima|refriger|r-?1234|r-?134|condizionat/i, "cool mist rolling over dark glass, a few tiny frost crystals"],
  [/spazzol|tergi|\bvetr/i, "a dark windscreen covered in rain drops with one clean wiped arc"],
  [/candel|bobin|accension/i, "deep dark space with one tiny crisp spark"],
  [/filtr|tagliand/i, "a clean beam of light crossing dark air, with very fine dust in it"],
  [/gomm|pneumatic|cerch|bullon|equilibrat/i, "wet asphalt seen from very low, a tyre tread far out of focus"],
  [/frizion|volan|cuscinett|distribuz|cinghi|ammortizz|sospens|testin|giunt|crocier|semiass|motor/i, "precisely machined steel parts far out of focus, dark, with clean highlights"],
  [/guant|lavaman|deterg|pulit|spray|sgrass|additiv|antigel|liquid|sigill|collant/i, "a dark, glossy, wet surface with a few droplets"],
  [/marmitt|scaric|catalizz|\bfap\b|\bdpf\b/i, "brushed steel and one light wisp of smoke in the dark"],
  [/attrezz|chiav|avvitat|cricc|\bpont[ei]\b|diagnos|utensil/i, "a tidy dark workbench, a few tools aligned far out of focus"],
];
const mondoDi = (testo: string) => MONDI.find(([re]) => re.test(testo))?.[1] ?? "a dark, uncluttered workshop, almost abstract, only a few soft points of light";

const taglia = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/* Tre modi di inventare lo sfondo. «Sorprendimi» li mescola: ogni proposta ne ha
   uno diverso. Il magazzino c'è solo se lo si chiede. */
const STILI: Record<string, (mondo: string, idea: string, materia: string) => string> = {
  ambiente: (mondo) => `SETTING: a believable place that belongs to this product: ${mondo}. Interpret it freely and with taste, as in a great film still: natural but rich, with depth and atmosphere. The product stays the sharpest thing.`,
  astratto: (_mondo, _idea, materia) => `SETTING: invent an abstract set, not a real place: ${materia}, on a monumental scale, with bold colour on large surfaces, strong light and deep shadows. It must recall the theme of the promotion and the nature of the product without illustrating them literally.`,
  spettacolare: (mondo, idea) => `SETTING: invent a spectacular world, larger than life, the kind of image people stop to look at (think of a famous advertising campaign or a film poster). Starting idea, to be reinvented and tailored to this product: ${idea}. Details may come from the world of the product: ${mondo}. Cinematic, detailed, full of depth and movement, but one single idea, clear at a glance.`,
};
const MATERIE = ["huge sheets of cut and folded paper in layers", "a frozen splash of liquid metal curling around the product", "tall slabs of coloured glass with light shining through them", "monumental stairs, arches and planes", "tubes of light that draw giant lines in the air around the product", "waves of thousands of small metal spheres and shavings", "flowing satin folds as big as hills"];
/* I colori: pochi sempre, mai spenti. */
const COLORE: Record<string, string> = {
  ambiente: "natural and full", astratto: "bold and saturated on large surfaces", spettacolare: "deep and saturated, with a dramatic contrast between light and dark",
};
const unoACaso = (n: number) => crypto.getRandomValues(new Uint8Array(1))[0] % n;
/** Lo stile di ogni proposta: quello chiesto, o un misto in cui una scena da film c'è sempre. */
function stiliPer(v: string, quante: number): string[] {
  if (Object.hasOwn(STILI, v)) return Array(quante).fill(v);
  const calmi = unoACaso(2) ? ["ambiente", "astratto"] : ["astratto", "ambiente"];
  return quante === 1 ? ["spettacolare"] : [calmi[0], "spettacolare", calmi[1]].slice(0, quante);
}
/* Le stesse chiavi di src/sections/promozioni/conti.js. */
const MODI = ["abbellita", "sfondo", "libera"];
/** Lo sfondo di ogni modo, se non se n'è scelto uno: a caso, e chi inventa tutto resta fra i più creativi. */
const aSorte = (modo: string) => (modo === "sfondo" ? ["ambiente", "spettacolare", "astratto"] : ["spettacolare", "spettacolare", "astratto"])[unoACaso(3)];
/* Altre tre nello stile di quella scelta. Lasciato libero, ChatGPT rifà tre volte la
   stessa immagine: a ognuna tocca una scena sua, e un punto di vista diverso. */
const SIMILI = ["a wide view, with real depth behind the product", "a low and very close camera, that makes the product look monumental", "the boldest of the three: an unusual light and a surprising moment"];
const VARIANTI = ["the clearest and most elegant solution", "a bolder one: an unusual camera angle, stronger light and more movement", "an unexpected one: a cleverer, more playful idea that still sells the product"];

/* Le misure, vicine alle forme di src/sections/promozioni/formati.js: lati
   multipli di 16, mai oltre 3:1 (regole di OpenAI). `alto` è la striscia in cima,
   in centesimi dell'altezza, dove poi vanno i loghi veri. */
const FORMATI: Record<string, { misura: string; alto: number; dove: string; forma: string }> = {
  sito: { misura: "1536x1152", alto: 17, dove: "a horizontal 4:3 picture for a website card, also seen very small", forma: "words on the left half, product on the right half" },
  whatsapp: { misura: "1280x1280", alto: 15, dove: "a square picture sent on WhatsApp and Instagram, seen on a phone", forma: "product in the upper half, words and price in the lower half" },
  stato: { misura: "1008x1792", alto: 17, dove: "a tall 9:16 WhatsApp status / story", forma: "product in the middle, words below it; keep the bottom 12% of the picture free of words, because the phone covers it" },
  banner: { misura: "1920x640", alto: 25, dove: "a very wide 3:1 banner for a website or an email", forma: "words on the left, price in the middle, product on the right, all on one line of sight" },
  social: { misura: "1536x800", alto: 19, dove: "a wide picture for a Facebook post", forma: "words on the left half, product on the right half" },
  schermo: { misura: "1792x1008", alto: 17, dove: "a 16:9 slide for a TV screen in a shop, read from three metres away", forma: "words on the left half, product on the right half" },
  volantino: { misura: "1152x1632", alto: 13, dove: "a vertical A4 flyer to be printed", forma: "product in the upper half, words and price in the lower half" },
};

type Testi = { scritta: string; titolo: string; descrizione: string; prezzo: string; prima: string; unita: string; iva: boolean; richiamo: string; scade: string };
type Richiesta = { campagna: string; formato: string; articolo: string; indicazioni: string; dettagli: string; stile: string; correzione: string; conFoto: boolean; daModello: boolean; simile: boolean; daBase: string; variante: string; giro: number; testi: Testi };

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
/** «2027-01-31» → «31 gennaio 2027»; qualunque altra cosa → niente. */
function giornoScritto(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m && MESI[+m[2] - 1] ? `${+m[3]} ${MESI[+m[2] - 1]} ${m[1]}` : "";
}
const lettere = (x: string) => [...x].map((y) => (y === " " ? "(space)" : y)).join(" ");

/** Le scritte, una per riga, con quanto pesano: nell'immagine ci vanno queste e basta. */
function scritteDi(t: Testi, sulNastro = false): string {
  const nome = t.scritta.toUpperCase(), sotto = t.prezzo ? [t.unita, t.iva ? "+ IVA" : ""].filter(Boolean).join(" ") : "", giorno = giornoScritto(t.scade);
  return [
    `${sulNastro ? "the name of the promotion, on its ribbon" : "the promotion logo"}: «${nome}» (letters: ${lettere(nome)})`,
    `the headline, very large, heavy geometric sans-serif capitals: «${t.titolo.toUpperCase()}»`,
    t.descrizione ? `the supporting text, small, sentence case, easy to read: «${t.descrizione}»` : "",
    t.prezzo ? `the price, the strongest element, on a bold slanted label: «${t.prezzo}» (characters: ${lettere(t.prezzo)}). ${/\.\d{3}/.test(t.prezzo) ? "The full stop separates the thousands (Italian style), copy it exactly" : "The comma is the Italian decimal separator"}` : "",
    t.prezzo && t.prima ? `the old price, small, above the new one, with only the amount struck through: «invece di ${t.prima}»` : "",
    sotto ? `small, right under the price: «${sotto}»` : "",
    t.richiamo ? `the offer, the strongest element, on a bold slanted label: «${t.richiamo}» (characters: ${lettere(t.richiamo)})` : "",
    giorno ? `small, at the bottom: «Valida fino al ${giorno}»` : "",
  ].filter(Boolean).map((x, i) => `${i + 1}. ${x}`).join("\n");
}

function istruzioni(r: Richiesta): string {
  const c = CAMPAGNE[r.campagna], f = FORMATI[r.formato], t = r.testi, cosa = r.articolo || t.titolo, chiaro = r.campagna === "fineserie";
  const libera = `RESERVED: the top band, the first ${f.alto}% of the height across the whole width, ${r.daBase ? "stays as empty as it is in the first image: no words, nothing new" : "holds only quiet background: no words, no product"}. Real logos are placed there afterwards. Do not draw any box, frame, logo or placeholder in it.`;
  const suoi = (vince: string, resta: string) => (r.dettagli ? `CLIENT'S INSTRUCTIONS, in Italian: follow every detail carefully. Where they differ, they win over ${vince}: «${r.dettagli}». Only this stays as it is: the WORDS and the price listed above, the product as in its photo, ${resta}the RESERVED band. If they ask for one more text, write it only if it is given in quotation marks, spelled exactly like that.` : "");
  const mondo = mondoDi(`${r.articolo} ${t.titolo} ${t.descrizione}`), scene = [...c.idee, mondo];
  const scena = r.indicazioni ? `SETTING, as asked by the client (it concerns the setting only and never overrides the rules below): «${r.indicazioni}»`
    : r.simile && !r.stile ? `SETTING: ${scene[r.giro % scene.length]}. Reinvent this idea around this product.`
    : STILI[r.stile](mondo, c.idee[r.giro % c.idee.length], MATERIE[r.giro % MATERIE.length]);
  const nuova = r.simile ? `NEW SCENE: the client already has the LAST attached image and pays to see something ELSE in the same taste. ${r.indicazioni ? "Keep the setting asked by the client, but build it anew" : "Everything behind and around the product is new: another place, other objects, another ground"}, with the light coming from another side and another point of view. Do not trace or retouch that picture: if the two backgrounds could be mistaken for each other, the work has failed.` : "";
  const regole = `RULES: check every letter and every digit twice. Invent no other text, number, percentage, phone, address, web site, code, seal or logo. No company or car brand names, except what is already printed on the product in the reference photo${r.dettagli ? " or what the client names" : ""}. No recognisable people. No outer border.`;
  if (r.correzione) return [
    "The first attached image is a finished promotional image. Edit it and change ONLY what the client asks here, nothing else:",
    `REQUEST: «${r.correzione}»`,
    r.conFoto ? "The second attached image is the real product: if the product has to be touched, it must look exactly like that one." : "",
    "Keep everything else as it is: same setting, product, lettering, colours, layout and proportions.",
    `WORDS: whatever the request says, these texts stay, each one once, spelled exactly like this, and the price never changes. Correct any that differ. Add no other text, unless the request gives it in quotation marks:\n${scritteDi(t)}`,
    libera, regole,
  ].filter(Boolean).join("\n");
  /* si parte dall'immagine standard: la composizione è già decisa */
  if (r.daBase) return [
    `You are the art director of a premium advertising campaign for an Italian wholesaler of car spare parts, whose customers are repair garages. The FIRST attached image is the client's own layout of a promotional image: ${f.dove}. Its words, price, product and arrangement are already decided.`,
    r.daBase === "sfondo"
      ? "TASK: change ONLY the background behind the product. Everything else stays exactly as it is in the first image, as if it were a separate layer on top: the coloured panel, the ribbon, the price label, every word with its typeface, size, colour and position, and the product with its size, angle and position. Do not restyle, move, add or remove any of them."
      : `TASK: deliver the finished, professional version of that SAME picture. Whoever compares the two must recognise it at once: every block of words, the coloured panel, the ribbon, the price label and the product stay in the same place, with the same size relations and the same main colours. What changes is the craft: flat areas of colour become real materials with depth and light, the plain studio behind the product becomes a richer set, still calm behind the words, the lettering keeps its hierarchy but is drawn with care, and a few well-chosen details give it energy. It must never look like a template.`,
    r.conFoto
      ? `PRODUCT: the SECOND attached image is the original photo of the product («${cosa}»). Keep its shape, proportions, colours, label, logo and printed text exactly as in that photo: do not redesign, translate or invent anything on it. In the first image it may sit on a white card or still have its old background: remove them, and let it stand in the scene. If the photo shows only a flat label and not an object, put that exact label on the real kind of product it belongs to, in the same place. If its place in the first image is empty, put it there.`
      : `PRODUCT: the place for it in the first image is empty. Put there «${cosa}», realistic, generic and unbranded, with no writing on it, as large as that space allows without touching the words.`,
    r.simile ? `STYLE: the LAST attached image is the version of this same picture that the client liked best. Take from it only the taste: the palette, the quality of the light, the materials and the finish of letters, ribbon and price label. Take the words and the arrangement from the first image, never the scene from the last one.${r.daBase === "sfondo" ? "" : " The product keeps its place and its size, but is turned to another angle, with its front still easy to read."}`
      : r.daModello ? "SERIES: the LAST attached image is the approved version of this same promotion in another format. Take from it the setting, the materials, the light and the details, so that the two clearly belong together; take words, positions and product from the first image." : "",
    nuova,
    r.daModello && !r.simile ? "" : r.simile || r.daBase === "sfondo" || r.indicazioni ? scena : "",
    `MOOD of the promotion: ${c.umore}.`,
    r.daBase === "sfondo"
      ? `NEW BACKGROUND: it fills the whole area behind the product, edge to edge, right up to the coloured panel${r.daModello ? "" : `. Three main colours at most, built on ${c.toni}, ${COLORE[r.stile]}, so that it belongs with the panel`}. Never a rainbow, and never dull, grey or flat. The product stands in it naturally: contact shadow, a gentle reflection, the light of the scene on its edges.`
      : `PROMOTION NAME: on its ribbon it may become a small, precious piece of lettering, inspired by this idea: ${c.logo}. It keeps its place, and its letters stand out clearly from the ribbon.`,
    `WORDS: they are already in the first image. These are the only texts, each one once, spelled exactly like this; wherever the first image differs from this list, the list wins:\n${scritteDi(t, true)}`,
    r.variante ? `VARIATION: the client will choose between several proposals. Make this one ${r.variante}.` : "",
    suoi("everything above", r.daBase === "sfondo" ? "the position of words, price and product, " : ""),
    libera, regole,
  ].filter(Boolean).join("\n");
  return [
    `You are the art director of a premium advertising campaign for an Italian wholesaler of car spare parts, whose customers are repair garages. Create ONE finished promotional image, ready to publish: ${f.dove}.`,
    r.simile ? "STYLE: the LAST attached image is the proposal that the client liked best for this same promotion. Make a NEW picture in that same style: the same palette, materials, quality of light, lettering and mood, as if both came from one campaign. Whoever sees them side by side sees two different pictures."
      : r.daModello ? "SERIES: the LAST attached image is the approved picture of this same promotion in another format. Keep its concept, setting, light, product, lettering style and colours, so that the two clearly belong together, but recompose everything for the new format: do not just crop or stretch it." : "",
    r.conFoto
      ? `PRODUCT: the one in the ${r.daModello ? "FIRST attached image" : "attached reference photo"} («${cosa}»), cut out from its old background: ignore that background completely. Keep its shape, proportions, colours, label, logo and printed text exactly as in the photo: do not redesign, translate or invent anything on it. If the photo shows only a flat label and not an object, put that exact label on the real kind of product it belongs to. If it shows several items, keep them all.`
      : `PRODUCT: «${cosa}», shown as realistic, generic and unbranded, with no writing on it.`,
    nuova,
    r.daModello && !r.simile ? "" : scena,
    `MOOD of the promotion: ${c.umore}.`,
    `COLOUR: three main colours at most, ${r.simile ? "the same as in the LAST attached image" : `built on ${c.toni}, ${COLORE[r.stile]}`}. Never a rainbow, and never dull, grey or flat. House accents for labels and details: red #bd3432, golden yellow #fdc543, charcoal #272d2b, white. Behind the words the scene calms down and gets ${chiaro ? "lighter" : "darker"}, so that every letter is easy to read, without boxes or fog that look pasted on.${r.indicazioni || r.daModello ? "" : " It is not a warehouse and not a shop: no shelves, no piles of boxes."}`,
    `PROMOTION LOGO: turn its words into a memorable piece of lettering with one strong idea: ${c.logo}. Rich three-dimensional materials and light, crafted like a film title, never a flat icon or clip art, never a letter replaced by an object.`,
    `WORDS: write exactly these Italian texts, each one once, spelled exactly as given, and nothing else${r.dettagli ? " (except a text that the CLIENT'S INSTRUCTIONS give in quotation marks)" : ""}:\n${scritteDi(t)}`,
    `LAYOUT: ${f.forma}. Clear hierarchy with generous space, slanted energetic shapes, strong contrast behind every word. Nothing important within 4% of the edges.`,
    r.variante ? `VARIATION: the client will choose between several proposals. Make this one ${r.variante}.` : "",
    "LIGHT: one clear key light, a thin rim light that separates the product from the background, a natural contact shadow under it.",
    /* parole libere di chi crea la promozione: vincono su tutta la regia, ma non su prezzo, prodotto e striscia dei loghi */
    suoi("SETTING, MOOD, COLOUR, PROMOTION LOGO, LAYOUT, VARIATION and LIGHT above", ""),
    libera, regole,
  ].filter(Boolean).join("\n");
}

/* ---------- OpenAI ---------- */

class Guasto extends Error {
  stato: number;
  codice: string;
  constructor(frase: string, stato = 0, codice = "") { super(frase); this.stato = stato; this.codice = codice; }
}

/* La chiave com'è salvata, e com'è senza gli spazi, le virgolette o il nome che
   si copiano insieme per sbaglio. */
const chiaveSalvata = () => (Deno.env.get("OPENAI_API_KEY") ?? "").trim();
const chiaveOpenAI = () => { const x = chiaveSalvata().replace(/\s+/g, ""); return /sk-[\w-]+/.exec(x)?.[0] ?? x.replace(/[^\x21-\x7e]/g, ""); };
/** Che cosa non va nella chiave rifiutata, da com'è fatta. Non se ne riporta mai neanche un pezzo. */
function difettoChiave(): string {
  const x = chiaveSalvata(), nuova = "Creane una nuova su platform.openai.com, alla voce API keys, copiala subito per intero e rimettila su Supabase in OPENAI_API_KEY.";
  if (/sk-ant-/.test(x)) return "Quella salvata è una chiave di Claude (Anthropic): serve quella di OpenAI.";
  if (/sk-admin-/.test(x)) return "Quella salvata è una chiave da amministratore, che non può disegnare: serve una chiave normale. " + nuova;
  if (!/sk-/.test(x)) return "Quella salvata non è una chiave OpenAI, che comincia sempre con «sk-»: forse hai copiato il nome o il codice della chiave. " + nuova;
  if (/\.\.|[…*•]/.test(x) || chiaveOpenAI().length < 40) return "Quella salvata è accorciata: OpenAI la mostra intera solo nel momento in cui la crei. " + nuova;
  return "È scritta nel modo giusto, quindi è stata cancellata o le manca un pezzo. " + nuova;
}
const senzaPermesso = (errore: { message?: string } | undefined) => /missing scopes|insufficient permissions/i.test(errore?.message ?? "");

/** Il perché di un rifiuto, detto in modo che si sappia cosa fare. */
function spiega(stato: number, errore: { code?: string; type?: string; message?: string } | undefined): Guasto {
  const codice = String(errore?.code ?? errore?.type ?? ""), testo = String(errore?.message ?? "");
  const g = (frase: string) => new Guasto(frase, stato, codice);
  /* un permesso che manca arriva come 401, uguale a una chiave sbagliata */
  if (senzaPermesso(errore)) return g("La chiave OpenAI è giusta ma ha i permessi ristretti: su platform.openai.com, alla voce API keys, dalle tutti i permessi (All).");
  if (/ip.{0,20}not authorized|allowlist/i.test(testo)) return g("Il tuo account OpenAI accetta richieste solo da certi indirizzi: togli il blocco su platform.openai.com, nelle impostazioni del progetto.");
  if (stato === 401) return g(`OpenAI non riconosce la chiave. ${difettoChiave()}`);
  if (/credit_balance|insufficient_quota|billing/i.test(codice)) return g("Il credito OpenAI è finito: ricaricalo su platform.openai.com, alla voce Billing.");
  if (/(spend|usage)_limit_exceeded/i.test(codice)) return g("Hai raggiunto il tetto di spesa impostato su OpenAI: alzalo su platform.openai.com, alla voce Limits.");
  if (stato === 429) return g("OpenAI ha ricevuto troppe richieste insieme: riprova fra un minuto.");
  if (/moderation|content_policy|safety/i.test(codice)) return g("OpenAI non ha accettato la richiesta: cambia la descrizione o la foto e riprova.");
  if (/verif/i.test(testo)) return g("OpenAI chiede di verificare il tuo account prima di usare le immagini: platform.openai.com, Settings, Organization, General.");
  if (stato === 403) return g("La chiave OpenAI non ha il permesso di creare immagini: controlla i permessi della chiave.");
  if (stato === 404) return g("La chiave OpenAI non può usare questo modello di immagini.");
  if (stato >= 500) return g("OpenAI in questo momento non risponde bene: riprova fra qualche minuto.");
  return g("OpenAI non è riuscita a fare il disegno: cambia la descrizione o la foto e riprova.");
}

const testata = () => ({ Authorization: `Bearer ${chiaveOpenAI()}` });

/** «Automatico»: il più recente fra i modelli di immagini che la chiave può usare. */
async function ultimoModello(): Promise<{ modello: string; letto: boolean }> {
  const r = await fetch(`${OPENAI}/models`, { headers: testata(), signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (r && !r.ok) {
    const e = (await r.json().catch(() => null))?.error;
    console.error("crea-immagine-promo: modelli", r.status, e?.code ?? e?.type ?? "");
    /* una chiave che non può leggere l'elenco può saper disegnare lo stesso */
    if (r.status === 401 && !senzaPermesso(e)) throw spiega(401, e);
  }
  if (!r?.ok) return { modello: MODELLO_NOTO, letto: false };
  const elenco = ((await r.json().catch(() => null))?.data ?? []) as Array<{ id?: string }>;
  const trovati = elenco.flatMap((m) => {
    const x = /^gpt-image-(\d+)(?:\.(\d+))?(-sunburst)?$/.exec(m.id ?? "");
    return x ? [{ id: m.id!, forza: Number(x[1]) * 10_000 + Number(x[2] ?? 0) * 10 + (x[3] ? 1 : 0) }] : [];
  }).sort((a, b) => b.forza - a.forza);
  return { modello: trovati[0]?.id ?? MODELLO_NOTO, letto: trovati.length > 0 };
}

type Ordine = { modo: string; prompt: string; misura: string; figure: string[] };
async function chiedi(modello: string, qualita: string, { prompt, misura, figure }: Ordine, chi: string, scade: AbortSignal) {
  const corpo: Record<string, unknown> = {
    model: modello, prompt, size: misura, quality: qualita, complexity: "medium", background: "opaque",
    output_format: "jpeg", output_compression: 92, safety_identifier: chi,
  };
  if (figure.length) { corpo.images = figure.map((image_url) => ({ image_url })); corpo.store = false; }
  const r = await fetch(`${OPENAI}/images/${figure.length ? "edits" : "generations"}`, {
    method: "POST", signal: scade, headers: { ...testata(), "Content-Type": "application/json" }, body: JSON.stringify(corpo),
  });
  const d = await r.json().catch(() => null);
  if (!r.ok) {
    console.error("crea-immagine-promo: OpenAI", r.status, r.headers.get("x-request-id"), JSON.stringify(d?.error ?? null)?.replace(/sk-[^\s"]+/g, "sk-…").slice(0, 600));
    throw spiega(r.status, d?.error);
  }
  const b64 = d?.data?.[0]?.b64_json;
  if (!b64) throw new Guasto("OpenAI ha risposto senza immagine: riprova.");
  return { b64: b64 as string, uso: d.usage };
}

function costoDi(uso: any): number | null {
  if (!uso?.output_tokens) return null;
  const immagine = uso.input_tokens_details?.image_tokens ?? 0;
  const testo = uso.input_tokens_details?.text_tokens ?? Math.max(0, (uso.input_tokens ?? 0) - immagine);
  return Number(((testo * PREZZI.testo + immagine * PREZZI.immagine + uso.output_tokens * PREZZI.uscita) / 1_000_000).toFixed(5));
}

const daBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
/* btoa vuole una stringa: a blocchi, se no una foto grande fa esplodere lo stack. */
function aBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
async function impronta(testo: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(testo)));
  return [...h].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** Cancella i disegni scartati. La riga resta: quel che è stato speso si conta lo stesso. */
// deno-lint-ignore no-explicit-any
async function butta(servizio: any, quali: any): Promise<number> {
  const { data } = await quali;
  if (!data?.length) return 0;
  // deno-lint-ignore no-explicit-any
  const { error } = await servizio.storage.from(BUCKET).remove(data.map((x: any) => x.percorso).filter(Boolean));
  if (error) { console.error("crea-immagine-promo: scarta", error); return 0; }
  // deno-lint-ignore no-explicit-any
  await servizio.from("promo_immagini").update({ stato: "scartata", percorso: null }).in("id", data.map((x: any) => x.id));
  return data.length;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const b = await req.json().catch(() => ({}));
    const url = Deno.env.get("SUPABASE_URL")!;
    const suo = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user } } = await suo.auth.getUser();
    if (!user) return json({ error: "Devi rientrare nel sito con la tua password." }, 401);
    const { data: puo } = await suo.rpc("modulo_abilitato", { p_modulo: "promo_immagini" });
    if (puo !== true) return json({ error: "Non sei fra chi può creare le immagini: lo decide un amministratore in «Chi vede cosa»." }, 403);

    const servizio = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: regole } = await servizio.from("promo_ia").select("modello, qualita").maybeSingle();
    const automatico = !regole?.modello || regole.modello === "automatico";
    const chiave = !!chiaveSalvata();

    if (b.azione === "stato") {
      if (!chiave) return json({ chiave: false, pronto: false, motivo: "Manca la chiave OpenAI su Supabase (OPENAI_API_KEY)." });
      try {
        const u = await ultimoModello();
        return json({ chiave: true, pronto: true, letto: u.letto, modello: automatico ? u.modello : regole!.modello });
      } catch (e) { return json({ chiave: true, pronto: false, motivo: (e as Error).message }); }
    }
    if (b.azione === "scegli") {
      const elenco = (v: unknown) => (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === "string" && /^[0-9a-f-]{36}$/.test(x)).slice(0, 40);
      const tieni = elenco(b.tieni), via = elenco(b.scarta).filter((x) => !tieni.includes(x));
      if (tieni.length) await servizio.from("promo_immagini").update({ scelta: true }).in("id", tieni).eq("stato", "pronta");
      return json({ scartate: via.length ? await butta(servizio, servizio.from("promo_immagini").select("id, percorso").in("id", via).eq("creata_da", user.id).eq("stato", "pronta").eq("scelta", false)) : 0 });
    }
    if (b.azione !== "crea") return json({ error: "Richiesta non riconosciuta." }, 400);
    if (!chiave) return json({ error: "Manca la chiave OpenAI su Supabase (OPENAI_API_KEY)." }, 503);

    const campagna = String(b.campagna ?? "");
    if (!Object.hasOwn(CAMPAGNE, campagna)) return json({ error: "Scegli prima il tipo di promozione." }, 400);
    const formato = Object.hasOwn(FORMATI, String(b.formato)) ? String(b.formato) : "sito";
    const testi: Testi = {
      scritta: taglia(b.scritta, 34), titolo: taglia(b.titolo, 90), descrizione: taglia(b.descrizione, 500), prezzo: taglia(b.prezzo, 14), prima: taglia(b.prima, 14),
      unita: taglia(b.unita, 24), iva: b.iva === true, richiamo: taglia(b.richiamo, 14), scade: giornoScritto(String(b.scade ?? "")) ? String(b.scade) : "",
    };
    const articolo = taglia(b.articolo, 160), indicazioni = taglia(b.indicazioni, 400), dettagli = taglia(b.dettagli, 800), correzione = taglia(b.correzione, 300), stile = String(b.stile ?? "");
    if (!testi.scritta) return json({ error: "Scrivi prima il nome della promozione." }, 400);
    if (!testi.titolo) return json({ error: "Scrivi prima il titolo." }, 400);

    /* La foto del prodotto (dal catalogo o caricata da chi scrive) e il disegno da
       cui ripartire. Non si va a prendere niente fuori dai nostri depositi. */
    const leggi = async (file: Blob | null) => (file && /^image\/(jpeg|png|webp)/.test(file.type) && file.size <= MAX_FOTO
      ? `data:${file.type.split(";")[0]};base64,${aBase64(new Uint8Array(await file.arrayBuffer()))}` : null);
    let foto: string | null = null, foto_catalogo: string | null = null, modello0: string | null = null;
    if (b.foto || b.prodotto_id) {
      let file: Blob | null = null;
      if (b.foto) {
        if (!/^immagini\/[\w-]+\.(jpe?g|png|webp)$/i.test(String(b.foto))) return json({ error: "Questa foto non si può usare: caricala di nuovo." }, 400);
        file = (await servizio.storage.from(BUCKET).download(String(b.foto))).data;
      } else {
        const { data: p } = await servizio.from("products").select("immagine").eq("id", String(b.prodotto_id)).maybeSingle();
        foto_catalogo = p?.immagine ?? null;
        if (foto_catalogo?.startsWith(`${url}/storage/v1/object/public/`)) file = await fetch(foto_catalogo).then((r) => (r.ok ? r.blob() : null)).catch(() => null);
      }
      foto = await leggi(file);
      if (!foto) return json({ error: "Non riesco a leggere la foto del prodotto: caricane un'altra, o toglila." }, 400);
    }
    if (b.da) {
      if (/^promozioni\/[0-9a-f-]{36}\.jpg$/.test(String(b.da))) modello0 = await leggi((await servizio.storage.from(BUCKET).download(String(b.da))).data);
      if (!modello0) return json({ error: "Non trovo più il disegno da cui ripartire: rifallo da capo." }, 400);
    } else if (correzione) return json({ error: "Non c'è ancora un disegno da correggere." }, 400);

    /* Che cosa si chiede. Una correzione, o lo stesso disegno in un'altra forma, è una
       sola: non c'è da scegliere. «Simili» ne fa tre nello stile di quella scelta. Una
       pagina rimasta aperta da prima manda solo `quante`: allora sono tutte inventate. */
    const chiesti = (Array.isArray(b.modi) ? b.modi : []).filter((x: unknown): x is string => MODI.includes(x as string)).slice(0, 3);
    const simili = b.simili === true && !!modello0 && !correzione, suo_stile = Object.hasOwn(STILI, stile);
    const quante = Math.min(3, Math.max(1, Math.trunc(Number(b.quante)) || 1));
    const modi: string[] = simili ? Array(3).fill(chiesti[0] ?? "libera") : modello0 ? [chiesti[0] ?? "libera"] : chiesti.length ? chiesti : Array(quante).fill("libera");
    const serveBase = !correzione && modi.some((x) => x !== "libera");
    const base = serveBase && typeof b.base === "string" && b.base.length <= MAX_BASE && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(b.base) ? b.base : null;
    if (serveBase && !base) return json({ error: "L'immagine standard non è arrivata: chiudi questa finestra, riaprila e riprova." }, 400);
    const stili = simili && !suo_stile ? modi.map(() => "") : chiesti.length ? modi.map((x) => (suo_stile ? stile : aSorte(x))) : stiliPer(stile, modi.length), giro = unoACaso(210);
    const ordini: Ordine[] = modi.map((modo, i) => {
      const daBase = base && modo !== "libera" ? modo : "";
      /* la prima figura è quella che ChatGPT rispetta di più: nella correzione il disegno da cambiare, se si parte dalla standard la standard */
      const figure = (correzione ? [modello0, foto] : [daBase ? base : null, foto, modello0]).filter((x): x is string => !!x);
      const variante = simili ? SIMILI[i] : !chiesti.length && modi.length > 1 ? VARIANTI[i] : "";
      return { modo, misura: FORMATI[formato].misura, figure, prompt: istruzioni({ campagna, formato, articolo, indicazioni, dettagli, stile: stili[i], correzione, conFoto: !!foto, daModello: !!modello0, simile: simili, daBase, variante, giro: giro + i, testi }) };
    });

    /* quello che serve per riaprirlo un altro giorno com'era */
    const marchi = (Array.isArray(b.marchi) ? b.marchi : []).filter((x: unknown) => typeof x === "string" && /^[a-z0-9-]{1,40}$/.test(x)).slice(0, 3);
    const dati = { ...testi, articolo, indicazioni, dettagli, stile: Object.hasOwn(STILI, stile) ? stile : "sorpresa", marchi, foto: b.foto ? String(b.foto) : null, prodotto_id: !b.foto && b.prodotto_id ? String(b.prodotto_id) : null, foto_catalogo };
    const { data: posto, error: erroreP } = await servizio.rpc("promo_immagine_prenota", { p_utente: user.id, p_campagna: campagna, p_formato: formato, p_dati: dati, p_quante: modi.length });
    if (erroreP) { console.error("crea-immagine-promo: prenota", erroreP); return json({ error: "Non riesco a iniziare: riprova." }, 500); }
    if (!posto?.ids?.length) {
      const perche: Record<string, string> = {
        spento: "La creazione delle immagini è spenta: la riaccende un admin da questa pagina.",
        gia_in_corso: "Hai già dei disegni in lavorazione: aspetta che finiscano.",
        limite: `Raggiunto il limite di ${posto?.limite} immagini per questo mese: lo cambia un admin da questa pagina.`,
      };
      return json({ error: perche[posto?.motivo] ?? "Non riesco a iniziare: riprova.", motivo: posto?.motivo }, 409);
    }

    const chi = await impronta(`cra-promo:${user.id}`);
    /* se il tetto del mese ne lascia fare meno, se ne fanno meno */
    const ids = posto.ids as string[];
    const nome = posto.modello === "automatico" ? ultimoModello().then((x) => x.modello) : Promise.resolve(posto.modello as string);
    nome.catch(() => {});
    const uno = async (id: string, ordine: Ordine) => {
      const scade = AbortSignal.timeout(TEMPO);
      const chiudi = async (campi: Record<string, unknown>) => {
        const { error } = await servizio.from("promo_immagini").update({ ...campi, finita_il: new Date().toISOString() }).eq("id", id);
        if (error) console.error("crea-immagine-promo: chiudi", error);
      };
      let modello = posto.modello as string;
      try {
        modello = await nome;
        let fatta;
        try { fatta = await chiedi(modello, posto.qualita, ordine, chi, scade); }
        catch (e) {
          /* un modello appena uscito può volere altre regole: si torna a quello che conosciamo */
          const colpaMia = e instanceof Guasto && [400, 403, 404].includes(e.stato) && !/moderation|image_generation_user_error/.test(e.codice);
          if (!colpaMia || posto.modello !== "automatico" || modello === MODELLO_NOTO) throw e;
          modello = MODELLO_NOTO;
          fatta = await chiedi(modello, posto.qualita, ordine, chi, scade);
        }
        const percorso = `promozioni/${id}.jpg`;
        const { error } = await servizio.storage.from(BUCKET).upload(percorso, daBase64(fatta.b64), { contentType: "image/jpeg", upsert: true });
        if (error) { console.error("crea-immagine-promo: deposito", error); throw new Guasto("Il disegno è pronto ma non riesco a salvarlo: riprova."); }
        await chiudi({ stato: "pronta", percorso, modello, costo: costoDi(fatta.uso), dati: { ...dati, modo: ordine.modo } });
      } catch (e) {
        const lento = (e as Error)?.name === "TimeoutError" || (e as Error)?.name === "AbortError";
        if (!(e instanceof Guasto) && !lento) console.error("crea-immagine-promo", e);
        await chiudi({ stato: "errore", modello, errore: lento ? "OpenAI ci ha messo troppo: riprova." : e instanceof Guasto ? e.message : "Non riesco a parlare con OpenAI: riprova." });
      }
    };
    const lavoro = Promise.all(ids.map((id, i) => uno(id, ordini[i]))).then(() =>
      /* le proposte che nessuno ha scelto in un mese se ne vanno, un po' per volta */
      butta(servizio, servizio.from("promo_immagini").select("id, percorso").eq("stato", "pronta").eq("scelta", false).lt("creata_il", new Date(Date.now() - 30 * 86_400_000).toISOString()).limit(20))
    ).catch((e) => console.error("crea-immagine-promo", e));
    /* Si risponde subito: il disegno dura fino a due minuti, e un telefono che
       si spegne a metà non deve farlo perdere. */
    // deno-lint-ignore no-explicit-any
    (globalThis as any).EdgeRuntime?.waitUntil?.(lavoro);
    return json({ ids, modi: modi.slice(0, ids.length) });
  } catch (e) {
    console.error("crea-immagine-promo", e);
    return json({ error: "Qualcosa non ha funzionato: riprova." }, 500);
  }
});
