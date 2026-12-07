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
import { cpSync, rmSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'web-dist');
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const p of ['index.html', 'css', 'js', 'assets', 'LICENSE', 'NOTICE.md']) cpSync(join(root, p), join(out, p), { recursive: true });
console.log('staged web app in web-dist/');
