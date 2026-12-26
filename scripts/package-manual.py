#!/usr/bin/env python3
# Copyright (C) 2026 Luca Sabatucci
# SPDX-License-Identifier: GPL-3.0-or-later
"""Build the offline ZIP of the manual (the same public files as scripts/build-pages.mjs)."""
from pathlib import Path
import json
import zipfile

root = Path(__file__).resolve().parent.parent
version = json.loads((root / 'package.json').read_text())['version']
name = 'Segmento-' + version + '-manual-en'
source = root / 'docs/manual'
files = [p for p in source.iterdir() if p.suffix in ('.html', '.css', '.js') or p.name == 'license.txt']
files += [p for p in (source / 'images').iterdir() if p.suffix in ('.png', '.jpg', '.svg', '.webp')]
archive = root / 'dist' / ('release-v' + version) / (name + '.zip')
archive.parent.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED) as z:
    for path in sorted(files):
        z.write(path, name + '/' + str(path.relative_to(source)))
print('Built ' + str(archive.relative_to(root)) + ' (' + str(len(files)) + ' files)')
