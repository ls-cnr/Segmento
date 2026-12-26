/*
Copyright (C) 2026 Luca Sabatucci
SPDX-License-Identifier: GPL-3.0-or-later

This file is part of Segmento.
Segmento is free software: you can redistribute it and/or modify it under the
terms of the GNU General Public License as published by the Free Software
Foundation, either version 3 of the License, or (at your option) any later version.
Segmento is distributed WITHOUT ANY WARRANTY; without even the implied warranty
of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See LICENSE for details.
*/

// Copies the web app (index.html, css/, js/) into web-dist/, the folder Tauri bundles.
import { cpSync, rmSync, mkdirSync, appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
execFileSync(process.execPath, [join(root, 'scripts/sync-version.mjs'), '--check'], { stdio: 'inherit' }); // the page must say the version Tauri builds
const out = join(root, 'web-dist');
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
// the README's pictures and examples stay out of the app
const REPO_ONLY = ['assets/readme', 'assets/segmento-promo-thumbnail.jpg'].map((p) => join(root, p));
for (const p of ['index.html', 'css', 'js', 'assets', 'LICENSE', 'NOTICE.md']) cpSync(join(root, p), join(out, p), { recursive: true, filter: (f) => !REPO_ONLY.includes(f) });
// a build for trying an update before publishing it checks another latest.json (scripts/dist.mjs)
if (process.env.SEGMENTO_UPDATE_URL) appendFileSync(join(out, 'js/version.js'), `window.SEGMENTO_UPDATE_URL = ${JSON.stringify(process.env.SEGMENTO_UPDATE_URL)};\n`);
// …and with SEGMENTO_UPDATE_AUTOINSTALL=1 installs what it finds by itself, to try the whole path unattended
if (process.env.SEGMENTO_UPDATE_URL && process.env.SEGMENTO_UPDATE_AUTOINSTALL === '1') appendFileSync(join(out, 'js/version.js'), 'window.SEGMENTO_UPDATE_AUTOINSTALL = true;\n');
console.log('staged web app in web-dist/');
