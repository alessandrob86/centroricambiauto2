import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "./",
  // Due pagine: il sito, e quella a parte per i rappresentanti (solo Andamento).
  build: { rollupOptions: { input: { index: "index.html", rappresentanti: "rappresentanti.html" } } },
});
