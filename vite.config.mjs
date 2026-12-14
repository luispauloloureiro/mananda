import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

// Em desenvolvimento o plugin do React injeta um script inline (fast refresh),
// então a CSP do index.html é relaxada apenas no modo "serve".
// No build de produção a CSP estrita (sem unsafe-inline/eval em scripts) é mantida.
function devCsp() {
  return {
    name: "mananda-dev-csp",
    apply: "serve",
    transformIndexHtml(html) {
      return html.replace(
        /<meta http-equiv="Content-Security-Policy"[^>]*>/,
        `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws://localhost:5173 http://localhost:5173" />`
      );
    },
  };
}

export default defineConfig({
  root: path.resolve(here, "src/renderer"),
  base: "./",
  plugins: [react(), devCsp()],
  build: {
    outDir: path.resolve(here, "dist/renderer"),
    emptyOutDir: true,
  },
  server: { port: 5173, strictPort: true },
  test: {
    root: here,
    include: ["tests/**/*.test.js"],
    environment: "node",
  },
});
