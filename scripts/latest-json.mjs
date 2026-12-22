// Copyright (C) 2026 Luca Sabatucci
// SPDX-License-Identifier: GPL-3.0-or-later
// latest.json: the file the app and the web read to learn of a new version (docs/ANALISI_AGGIORNAMENTI.md §3).
// version, pub_date, notes and platforms are the format of tauri-plugin-updater; release, web, manual and
// notes_<lang> are for the notice. platforms lists only the update packages that exist: a build made with the
// update key leaves Segmento.app.tar.gz(.sig) in the bundle folder, and this copies it, renamed, into
// dist/release-v<version>/ to be attached to the GitHub release.
// Run alone: node scripts/latest-json.mjs [output file] — default dist/pages/latest.json.
import { readFileSync, writeFileSync, existsSync, copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// a value of the Info.plist next to the package: it must be this version of the real app, not a trial build (scripts/dist.mjs)
const plistValue = (file, key) => { try { return new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`).exec(readFileSync(file, 'utf8'))?.[1]; } catch (e) { return undefined; } };
const IDENTIFIER = JSON.parse(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../src-tauri/tauri.conf.json'), 'utf8')).identifier;

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://ls-cnr.github.io/Segmento';
const REPO = 'https://github.com/ls-cnr/Segmento';
// Tauri's bundle folder → the name of the package on the release and the updater's target
const PACKAGES = [
  { target: 'darwin-aarch64', file: 'src-tauri/target/release/bundle/macos/Segmento.app.tar.gz', plist: 'src-tauri/target/release/bundle/macos/Segmento.app/Contents/Info.plist', name: (v) => `Segmento-${v}-macOS-arm64.app.tar.gz` },
  { target: 'darwin-x86_64', name: (v) => `Segmento-${v}-macOS-x64.app.tar.gz` },
  { target: 'windows-x86_64', name: (v) => `Segmento-${v}-Windows-x64-setup.exe` },
  { target: 'linux-x86_64', name: (v) => `Segmento-${v}-Linux-x64.AppImage` },
];

export function latestJson({ version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version, date = new Date() } = {}) {
  const minor = version.split('.').slice(0, 2).join('.');
  const notes = (lang) => { const p = join(root, 'docs/release-notes', `${version}${lang ? '.' + lang : ''}.md`); return existsSync(p) ? readFileSync(p, 'utf8').trim() : ''; };
  const out = {
    version,
    pub_date: date.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    notes: notes(''),
    notes_it: notes('it'),
    release: `${REPO}/releases/tag/v${version}`,
    web: `${SITE}/app/${minor}/`,
    manual: `${SITE}/${minor}/`,
  };
  const platforms = {};
  for (const p of PACKAGES) {
    // built by .github/workflows/release.yml: the package and its signature are already in the release folder
    const ready = join(root, 'dist', 'release-v' + version, p.name(version));
    if (existsSync(ready) && existsSync(ready + '.sig')) {
      platforms[p.target] = { url: `${REPO}/releases/download/v${version}/${p.name(version)}`, signature: readFileSync(ready + '.sig', 'utf8').trim() };
      continue;
    }
    if (!p.file) continue;
    const file = join(root, p.file);
    if (!existsSync(file) || !existsSync(file + '.sig')) continue;
    const plist = join(root, p.plist), built = [plistValue(plist, 'CFBundleShortVersionString'), plistValue(plist, 'CFBundleIdentifier')];
    if (built[0] !== version || built[1] !== IDENTIFIER) { console.warn(`${p.file} is ${built[1]} ${built[0]}, not ${IDENTIFIER} ${version}: left out of latest.json`); continue; }
    const release = join(root, 'dist', 'release-v' + version);
    mkdirSync(release, { recursive: true });
    copyFileSync(file, join(release, p.name(version)));
    platforms[p.target] = { url: `${REPO}/releases/download/v${version}/${p.name(version)}`, signature: readFileSync(file + '.sig', 'utf8').trim() };
  }
  if (Object.keys(platforms).length) out.platforms = platforms;
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const target = resolve(process.argv[2] || join(root, 'dist/pages/latest.json'));
  mkdirSync(dirname(target), { recursive: true });
  const data = latestJson();
  writeFileSync(target, JSON.stringify(data, null, 2) + '\n');
  console.log(`wrote ${target}: ${data.version}${data.platforms ? ' with ' + Object.keys(data.platforms).join(', ') : ' (no update packages)'}`);
}
