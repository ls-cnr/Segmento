// Copyright (C) 2026 Luca Sabatucci
// SPDX-License-Identifier: GPL-3.0-or-later
// Stage versioned manuals and the distributable static web frontend; omit internal reports.
import { readFileSync, readdirSync, mkdirSync, copyFileSync, cpSync, existsSync, writeFileSync } from 'node:fs';
import { latestJson } from './latest-json.mjs';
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
// The home page opens its examples in the app (?example=…): example.js, in the gh-pages branch, loads them
if (existsSync(join(output, 'example.js'))) {
  const page = join(output, 'app', version, 'index.html'), html = readFileSync(page, 'utf8');
  if (!html.includes('</body>')) throw new Error('No </body> in the web app: the examples of the home page would not open');
  writeFileSync(page, html.replace('</body>', '<script src="../../example.js"></script></body>'));
}
// The home page and its pictures now live in the gh-pages branch, where they are edited: never replaced here (they are
// made only in an empty folder). Its version and download links (releases/download/vX.Y.Z) are updated there by hand.
if (!existsSync(join(output, 'index.html'))) {
  copyFileSync(join(root, 'docs/website/index.html'), join(output, 'index.html'));
  copyFileSync(join(root, 'assets/readme/Segmento-2.0-Launch.png'), join(output, 'social.png'));
}
copyFileSync(join(root, 'docs/website/.nojekyll'), join(output, '.nojekyll'));
// the file the app and the web check for a new version (scripts/latest-json.mjs)
const latest = latestJson({ version: releaseVersion });
writeFileSync(join(output, 'latest.json'), JSON.stringify(latest, null, 2) + '\n');
if (!latest.notes) console.warn(`No docs/release-notes/${releaseVersion}.md: latest.json has no notes`);
if (!latest.platforms) console.warn('No signed update package: the app will offer «Download» instead of «Install and restart»');
console.log(`Staged ${count} public manual files in ${version}/ and web app in app/${version}/; existing version folders preserved.`);
