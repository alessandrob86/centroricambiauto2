/* I fotogrammi della ruota: prima il primo, poi uno ogni otto, poi quelli in
   mezzo. Così scorrendo subito c'è già qualcosa da vedere, e chi non scorre
   scarica solo il primo. */
const elenco = (m) => Object.entries(m).sort(([a], [b]) => a.localeCompare(b)).map(([p, url]) => ({ n: Number(p.match(/(\d+)\.webp$/)[1]), url }));
const LARGO = elenco(import.meta.glob("../../assets/home/ruota-largo/*.webp", { eager: true, query: "?url", import: "default" }));
const ALTO = elenco(import.meta.glob("../../assets/home/ruota-alto/*.webp", { eager: true, query: "?url", import: "default" }));
export const MISURE = { largo: [1440, 810], alto: [720, 1280] };
export const primo = (formato) => (formato === "alto" ? ALTO : LARGO)[0]?.url;
export const quello = (formato, n) => (formato === "alto" ? ALTO : LARGO).reduce((a, b) => (Math.abs(b.n - n) < Math.abs(a.n - n) ? b : a)).url;

export function caricatore(formato, pronto) {
  const lista = formato === "alto" ? ALTO : LARGO, img = new Array(lista.length); let vivo = true, partito = false;
  const carica = (i) => new Promise((fine) => {
    if (img[i] || !vivo) return fine();
    const im = new Image(); im.decoding = "async"; img[i] = im;
    im.onload = () => { im.pronta = true; if (vivo) pronto(); fine(); }; im.onerror = () => { img[i] = undefined; fine(); }; im.src = lista[i].url;
  });
  carica(0);
  const tutti = async () => {
    if (partito || !vivo) return; partito = true;
    const ordine = []; for (const salto of [8, 4, 2, 1]) for (let i = 0; i < lista.length; i += salto) if (!ordine.includes(i)) ordine.push(i);
    const fila = async () => { while (vivo && ordine.length) await carica(ordine.shift()); };
    await Promise.all(Array.from({ length: 6 }, fila));
  };
  return {
    tutti, ferma: () => { vivo = false; },
    /** l'immagine già pronta più vicina al fotogramma chiesto */
    prendi(f) {
      let i = 0; while (i < lista.length - 1 && Math.abs(lista[i + 1].n - f) <= Math.abs(lista[i].n - f)) i++;
      for (let d = 0; d < lista.length; d++) { if (img[i - d]?.pronta) return img[i - d]; if (img[i + d]?.pronta) return img[i + d]; }
      return null;
    },
  };
}
