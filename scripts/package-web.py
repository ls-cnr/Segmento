#!/usr/bin/env python3
# Copyright (C) 2026 Luca Sabatucci
# SPDX-License-Identifier: GPL-3.0-or-later
"""Build a standalone static web ZIP, including local startup instructions."""
from pathlib import Path
import json
import re
import shutil
import zipfile

root = Path(__file__).resolve().parent.parent
version = json.loads((root / 'package.json').read_text())['version']
assert re.fullmatch(r'\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?', version), 'Invalid release version'
name = 'Segmento-' + version + '-web'
target = root / 'dist/web' / name
if target.exists():
    shutil.rmtree(target)
target.mkdir(parents=True)
# Repository-only media (README pictures and examples) stays out of the app package.
REPO_ONLY = ['.DS_Store', '._*', '__pycache__', 'segmento-promo-thumbnail.jpg', 'readme']
for item in ['index.html', 'css', 'js', 'assets', 'LICENSE', 'NOTICE.md']:
    source = root / item
    if source.is_dir():
        shutil.copytree(source, target / item, ignore=shutil.ignore_patterns(*REPO_ONLY))
    else:
        shutil.copy2(source, target / item)
for item in ['serve.py', 'README.txt']:
    shutil.copy2(root / 'scripts/web' / item, target / item)
release = root / 'dist' / ('release-v' + version)
release.mkdir(parents=True, exist_ok=True)
archive = release / (name + '.zip')
with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED) as z:
    for path in sorted(target.rglob('*')):
        if path.is_file():
            z.write(path, name + '/' + str(path.relative_to(target)))
with zipfile.ZipFile(archive) as z:
    assert z.testzip() is None
print('Built ' + str(archive.relative_to(root)) + ' (' + str(archive.stat().st_size) + ' bytes)')
