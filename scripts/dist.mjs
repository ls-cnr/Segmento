// Copyright (C) 2026 Luca Sabatucci
// SPDX-License-Identifier: GPL-3.0-or-later
// npm run dist: builds the app with Tauri. With the update key (~/.tauri/segmento-updater.key, or the
// path in SEGMENTO_UPDATER_KEY) the build also signs the update package Segmento.app.tar.gz, which
// scripts/latest-json.mjs puts in latest.json; without it the app is built all the same, without the package.
// SEGMENTO_UPDATE_URL=<url of a latest.json> builds an app that checks that file instead of the site's,
// to try an update before publishing it. Extra arguments go to `tauri build`.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const env = { ...process.env, CI: 'true' };
const key = process.env.SEGMENTO_UPDATER_KEY || join(homedir(), '.tauri', 'segmento-updater.key');
const config = {};
if (env.TAURI_SIGNING_PRIVATE_KEY) {
  env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD ??= ''; // given by GitHub Actions from the repository's secrets
} else if (existsSync(key)) {
  env.TAURI_SIGNING_PRIVATE_KEY = key;
  env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD ??= '';
} else {
  console.warn(`No update key at ${key}: building without the signed update package.`);
  config.bundle = { createUpdaterArtifacts: false };
}
if (process.env.SEGMENTO_UPDATE_URL) {
  const url = process.env.SEGMENTO_UPDATE_URL;
  config.plugins = { updater: { endpoints: [url], ...(url.startsWith('http:') ? { dangerousInsecureTransportProtocol: true } : {}) } };
  config.identifier = 'local.omniclone.app.updatetrial'; // its own settings and storage, apart from the real app's
}
if (process.env.SEGMENTO_BUILD_VERSION) config.version = process.env.SEGMENTO_BUILD_VERSION; // only for those trials
const args = ['tauri', 'build', ...process.argv.slice(2)];
if (Object.keys(config).length) args.push('--config', JSON.stringify(config));
const r = spawnSync(process.execPath, [join(import.meta.dirname, '..', 'node_modules/@tauri-apps/cli/tauri.js'), ...args.slice(1)], { stdio: 'inherit', env });
process.exit(r.status ?? 1);
