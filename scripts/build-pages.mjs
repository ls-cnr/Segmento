// Copyright (C) 2026 Luca Sabatucci
// SPDX-License-Identifier: GPL-3.0-or-later
// Stage versioned manuals and the distributable static web frontend; omit internal reports.
import { readFileSync, readdirSync, mkdirSync, copyFileSync, cpSync, existsSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'docs/manual');
const releaseVersion = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const version = releaseVersion.split('.').slice(0, 2).join('.');
if (!/^\d+\.\d+$/.test(version)) throw new Error('Invalid manual version');
const output = resolve(process.argv[2] || join(root, 'dist/pages'));
if (output === source || source.startsWith(output + '/')) throw new Error('Output must not overwrite manual sources');
const target = join(output, version);
mkdirSync(join(target, 'images'), { recursive: true });
let count = 0;
for (const entry of readdirSync(source, { withFileTypes: true })) {
  if (entry.isFile() && (/\.(html|css|js)$/.test(entry.name) || entry.name === 'license.txt')) {
    copyFileSync(join(source, entry.name), join(target, entry.name)); count++;
  }
}
for (const entry of readdirSync(join(source, 'images'), { withFileTypes: true })) {
  if (entry.isFile() && /\.(png|jpg|svg|webp)$/.test(entry.name)) {
    copyFileSync(join(source, 'images', entry.name), join(target, 'images', entry.name)); count++;
  }
}
const web = join(root, 'dist/web', 'Segmento-' + releaseVersion + '-web');
if (!existsSync(join(web, 'index.html'))) throw new Error('Run python3 scripts/package-web.py first');
cpSync(web, join(output, 'app', version), { recursive: true });
copyFileSync(join(root, 'docs/website/index.html'), join(output, 'index.html'));
copyFileSync(join(root, 'docs/website/.nojekyll'), join(output, '.nojekyll'));
console.log(`Staged ${count} public manual files in ${version}/ and web app in app/${version}/; existing version folders preserved.`);
