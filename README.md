# Segmento

**A vector diagram editor with diagrams that arrange themselves, for macOS, Windows, Linux and the browser.**

Draw freely, or start from a hierarchy, a UML diagram, a Gantt chart or a Mermaid file and keep every part editable.

[![Segmento — Big ideas. Clear connections. Watch the introduction on YouTube.](assets/segmento-promo-thumbnail.jpg)](https://youtu.be/ha3rw-VMzz8)

[Open the web app](https://ls-cnr.github.io/Segmento/app/2.0/) · [Download](https://github.com/ls-cnr/Segmento/releases) · [Read the manual](https://ls-cnr.github.io/Segmento/2.0/) · [Watch the introduction](https://youtu.be/ha3rw-VMzz8) · [Report an issue](https://github.com/ls-cnr/Segmento/issues)

![A workflow in Segmento, with the command bar and the inspector](docs/manual/images/workspace.jpg)

## What you can do

- **Draw:** shapes, polylines, Bézier outlines, gradients, shadows and images. Combine shapes with union, intersection and subtraction.
- **Connect:** straight, curved, orthogonal and Bézier lines that stay attached, with labels and arrowheads. One connection can reach several shapes.
- **Write:** simple text, rich text, and LaTeX formulas, in shapes and on lines.
- **Let the layout work:** hierarchies, radial and orthogonal diagrams, UML classes, activities and sequences, statecharts, entity-relationship and goal models.
- **Plan:** Gantt charts with summaries, milestones, four kinds of dependency, resources and Excel export.
- **Compute:** charts drawn from a data table, and your own shapes written in Lua.
- **Extend:** describe a new kind of diagram with a text profile, and keep it in your library.
- **Keep a style:** palettes, fonts and favorite shapes, also imported from Design Tokens, Adobe ASE or Coolors.

![A Gantt chart with resources and dependencies](docs/manual/images/gantt.jpg)

## Bring your work in, take it out

| | Formats |
|---|---|
| **Open** | Segmento `.oc`, OmniGraffle `.graffle` |
| **Import** | SVG, DXF, DWG, DOT (Graphviz), Mermaid |
| **Export** | PNG, JPG, GIF, BMP, TIFF, PSD, PDF, EPS, SVG, `.graffle`; Mermaid and Excel for the diagrams that support them |

Mermaid import covers flowcharts, sequence, class, state, entity-relationship and Gantt diagrams, mind maps, pie and XY charts. Conversions can lose details, and the import report lists what changed, so keep the original file.

![A Mermaid diagram in the import window](docs/manual/images/import.jpg)

## Install

Download the file for your system from [Releases](https://github.com/ls-cnr/Segmento/releases):

| System | File |
|---|---|
| macOS 12 or later, Apple silicon | `…-macOS-arm64.dmg` |
| macOS 12 or later, Intel | `…-macOS-x64.dmg` |
| Windows 10 or 11 | `…-Windows-x64-setup.exe` |
| Linux, any distribution | `…-Linux-x64.AppImage` |
| Debian, Ubuntu | `…-Linux-x64.deb` |
| Any system, in the browser | `…-web.zip`, or the [online edition](https://ls-cnr.github.io/Segmento/app/2.0/) |

The packages are not signed with a paid certificate, so the first start shows a warning:

- **macOS:** System Settings ▸ Privacy & Security ▸ Open Anyway.
- **Windows:** More info ▸ Run anyway.
- **Linux AppImage:** make the file executable. If the window stays empty, start it with `WEBKIT_DISABLE_DMABUF_RENDERER=1`.

The app tells you when a new version is out and can install it; with the `.deb` package it opens the download page. The interface is in English and Italian.

To run the web ZIP on your computer, extract it, open a terminal in its folder and start `python3 serve.py` (`py -3 serve.py` on Windows). It needs Python 3 and works without a connection.

## First steps

1. Choose **Shape** (`S`) and drag a box. Press Enter and write in it.
2. Draw a second box, then choose **Line** (`C`) and drag from one to the other.
3. Change colors and text in the inspector on the right.
4. Choose **Object** or **Model** for a diagram that arranges itself.
5. Save the `.oc` document, then export a copy to share.

The [manual](https://ls-cnr.github.io/Segmento/2.0/) has fifteen illustrated chapters, in English. Its sources are in [`docs/manual/`](docs/manual/); after editing `content.json`, run `node scripts/build-manual.mjs`.

## Documents

A `.oc` document is a ZIP archive with JSON, images and a preview. The format is described in [FORMATO_OGCLONE.md](docs/FORMATO_OGCLONE.md) (in Italian). Documents from Segmento 1.0 open normally; Segmento 1.0 opens 2.0 documents with a warning.

## Build from source

You need Node.js and, for the desktop app, Rust and the [Tauri requirements](https://tauri.app/start/prerequisites/) for your system.

```bash
git clone https://github.com/ls-cnr/Segmento.git
cd Segmento
npm ci
npm start
```

For the web editor only:

```bash
npx http-server . -p 4317 -c-1
```

Then open `http://127.0.0.1:4317/index.html`.

```bash
npm run dist                     # packages for the current system
npm run test:gui                 # GUI tests in Chromium and WebKit
python3 scripts/package-web.py   # web ZIP, in dist/
```

A version tag starts [the workflow](.github/workflows/release.yml) that builds the packages for the three systems and prepares a draft release.

## License and credits

**Requirements, design and development lead: Luca Sabatucci. Development agents: Claude and ChatGPT.**

Copyright © 2026 Luca Sabatucci. Segmento is free software under the **GNU General Public License, version 3 or later** (`GPL-3.0-or-later`), without warranty. See [LICENSE](LICENSE).

Third-party components keep their own licenses: see [NOTICE.md](NOTICE.md).
