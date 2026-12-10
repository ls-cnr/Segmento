// Copies the benchmark page and the two engines into dist/, the folder this Tauri app serves.
import { cpSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url)), src = join(here, '..'), out = join(here, 'dist');
rmSync(out, { recursive: true, force: true }); mkdirSync(out);
for (const f of ['bench.html', 'bench.js', 'cases.js', 'engines.js',
  'node_modules/wasmoon/dist/index.js', 'node_modules/wasmoon/dist/glue.wasm', 'node_modules/fengari-web/dist/fengari-web.js'])
  cpSync(join(src, f), join(out, f), { recursive: true });
console.log('staged dist/');
