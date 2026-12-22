// Copyright (C) 2026 Luca Sabatucci
// SPDX-License-Identifier: GPL-3.0-or-later
// Copies what `tauri build` left into dist/ci/packages with the names of the release (scripts/latest-json.mjs).
import { readdirSync, copyFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const id = process.argv[2], v = JSON.parse(readFileSync('package.json', 'utf8')).version;
const bundle = join('src-tauri/target', process.argv[3] || '', 'release/bundle'), out = 'dist/ci/packages';
mkdirSync(out, { recursive: true });
let n = 0;
for (const [dir, ext] of [['dmg', '.dmg'], ['macos', '.app.tar.gz'], ['nsis', '-setup.exe'], ['appimage', '.AppImage'], ['deb', '.deb']]) {
  if (!existsSync(join(bundle, dir))) continue;
  for (const f of readdirSync(join(bundle, dir))) for (const end of [ext, ext + '.sig']) if (f.endsWith(end)) {
    const name = `Segmento-${v}-${id}${end}`;
    copyFileSync(join(bundle, dir, f), join(out, name)); console.log(name); n++;
  }
}
if (!n) { console.error('no packages found'); process.exit(1); }
