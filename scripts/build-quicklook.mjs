/* Copyright (C) 2026 Luca Sabatucci
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
if (process.platform !== 'darwin') process.exit(0);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const base = resolve(root, 'src-tauri/quicklook');
const bundle = resolve(base, 'build/SegmentoQuickLook.appex');
const contents = resolve(bundle, 'Contents'), macos = resolve(contents, 'MacOS');
mkdirSync(macos, { recursive: true });
const target = process.env.TAURI_ENV_TARGET_TRIPLE || process.arch;
const arches = target.includes('universal') ? ['arm64', 'x86_64'] : [target.includes('x86_64') || target === 'x64' ? 'x86_64' : 'arm64'];
for (const arch of arches) execFileSync('xcrun', ['clang', '-arch', arch, '-mmacosx-version-min=11.0', '-fobjc-arc', '-fapplication-extension', '-O2', '-framework', 'Cocoa', '-framework', 'QuickLookUI', '-lz', '-Wl,-e,_NSExtensionMain', resolve(base, 'Preview.m'), '-o', resolve(macos, arches.length === 1 ? 'SegmentoQuickLook' : `SegmentoQuickLook-${arch}`)], { stdio: 'inherit' });
if (arches.length > 1) execFileSync('xcrun', ['lipo', '-create', ...arches.map(a => resolve(macos, `SegmentoQuickLook-${a}`)), '-output', resolve(macos, 'SegmentoQuickLook')], { stdio: 'inherit' });
writeFileSync(resolve(contents, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>local.omniclone.app.quicklook</string>
<key>CFBundleName</key><string>Segmento Quick Look</string>
<key>CFBundleDisplayName</key><string>Segmento Quick Look</string>
<key>CFBundleExecutable</key><string>SegmentoQuickLook</string>
<key>CFBundlePackageType</key><string>XPC!</string>
<key>CFBundleShortVersionString</key><string>1.0.0</string>
<key>CFBundleVersion</key><string>1.0.0</string>
<key>LSMinimumSystemVersion</key><string>11.0</string>
<key>NSExtension</key><dict>
<key>NSExtensionPointIdentifier</key><string>com.apple.quicklook.preview</string>
<key>NSExtensionPrincipalClass</key><string>SegmentoPreviewController</string>
<key>NSExtensionAttributes</key><dict>
<key>QLSupportedContentTypes</key><array><string>app.segmento.document</string></array>
<key>QLSupportsSearchableItems</key><false/>
<key>QLIsDataBasedPreview</key><false/>
</dict></dict></dict></plist>`);
execFileSync('codesign', ['--force', '--sign', '-', '--entitlements', resolve(base, 'Entitlements.plist'), bundle], { stdio: 'inherit' });
console.log('Built Segmento Quick Look extension');
