// Copyright (C) 2026 Luca Sabatucci
// SPDX-License-Identifier: GPL-3.0-or-later
// The release version lives in package.json only. This writes it into js/version.js (read by the page)
// and src-tauri/Cargo.toml; tauri.conf.json reads package.json by itself. With --check it changes
// nothing and fails when a copy is out of date (stage-web.mjs runs it before every app build).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) throw new Error('Invalid version in package.json: ' + version);
const check = process.argv.includes('--check');
const files = {
  'js/version.js': (s) => s.replace(/APP_VERSION = '[^']*'/, `APP_VERSION = '${version}'`),
  'src-tauri/Cargo.toml': (s) => s.replace(/^version = "[^"]*"/m, `version = "${version}"`),
};
const stale = [];
for (const [rel, fix] of Object.entries(files)) {
  const p = join(root, rel), before = readFileSync(p, 'utf8'), after = fix(before);
  if (after === before) continue;
  if (check) stale.push(rel); else writeFileSync(p, after);
}
if (stale.length) { console.error(`Version ${version} of package.json is not in ${stale.join(', ')}: run node scripts/sync-version.mjs`); process.exit(1); }
console.log(check ? `version ${version} is consistent` : `version ${version} written`);
