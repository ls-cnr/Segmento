# Computed shape — prototipo della fase 0

Confronto tra due motori Lua per le Computed shape: **wasmoon** (Lua 5.4 in WebAssembly) e **Fengari** (Lua 5.3 in JavaScript). Non fa parte dell'app.

```bash
npm install
npm run bench          # Chromium e WebKit; BROWSER=webkit o ONLY=wasmoon per restringere
```

- `cases.js`: il preludio isolante e gli script di prova, uguali per i due motori. Il preludio gestisce l'ambiente, il tempo limite con `debug.sethook` e la codifica del risultato.
- `engines.js`: i due adattatori con la stessa interfaccia.
- `bench.js`, `bench.html`: le misure nella pagina.
- `bench.mjs`: avvia un server locale, apre i due browser con Playwright e scrive `results.json` e `pie-*.png`.

Nella WebView dell'app desktop (Tauri, protocollo `tauri://`, come Segmento):

```bash
node tauri/stage.mjs
cd tauri && cargo build && ./target/debug/segmento-proto-bench   # stampa BENCH-RESULT {…} ed esce
```

Risultati e scelta: `docs/ANALISI_COMPUTED_SHAPE.md` §4.5.
