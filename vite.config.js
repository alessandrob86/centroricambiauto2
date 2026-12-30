import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "./",
  // Due pagine: il sito, e quella a parte per i rappresentanti.
  // Il lavoratore della mappa arriva come «.mjs»: non tutti i server lo dichiarano JavaScript, e allora
  // il browser lo rifiuta e la mappa resta vuota. Con «.js» non c'è dubbio.
  build: {
    rollupOptions: {
      input: { index: "index.html", rappresentanti: "rappresentanti.html" },
      output: { assetFileNames: (a) => (a.names?.some((n) => n.endsWith(".mjs")) ? "assets/[name]-[hash].js" : "assets/[name]-[hash][extname]") },
    },
  },
});
