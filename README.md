<a href="https://ls-cnr.github.io/Segmento/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/readme/Segmento-2.0-Launch-Night.png">
    <img alt="Segmento 2.0 — One canvas. Many ways to draw. Free and open source." src="assets/readme/Segmento-2.0-Launch.png" width="100%">
  </picture>
</a>

<p align="center">
  <strong><a href="https://ls-cnr.github.io/Segmento/">Website</a></strong>　·　<a href="https://ls-cnr.github.io/Segmento/app/2.0/">Try online</a>　·　<a href="https://github.com/ls-cnr/Segmento/releases/latest">Download</a>　·　<a href="https://ls-cnr.github.io/Segmento/2.0/">Manual</a>　·　<a href="https://ls-cnr.github.io/Segmento/academy/">Academy</a>
</p>

Segmento is a free, open-source diagram editor for **macOS, Windows, Linux and the web**. Sketch an idea by hand, turn it into a UML model or plan a project with a Gantt chart. When you change the structure, Segmento can rearrange the diagram for you.

## Try it with a bike-sharing project

How does a rider unlock a bike? What information does the system need? How long will it take to launch? Explore three views of the same project.

| Download an editable example | Try this in Segmento |
| --- | --- |
| [UML classes](https://github.com/ls-cnr/Segmento/raw/main/assets/readme/classes.oc) | Add an attribute to the Rider class. |
| [Sequence diagram](https://github.com/ls-cnr/Segmento/raw/main/assets/readme/sequence.oc) | Follow the unlock request and edit a message. |
| [Gantt chart](https://github.com/ls-cnr/Segmento/raw/main/assets/readme/gantt.oc) | Change a task’s duration and check its dependencies. |

Click a link to download the `.oc` file, then choose **Open** in Segmento. You can save your own version or export a PDF.

![The Segmento workspace with drawing tools on the left and the inspector on the right](docs/manual/images/workspace.jpg)

## What can you draw?

- **Technical diagrams.** Connect shapes with lines that stay attached as you move them. Add labels, arrowheads and typeset math.
- **Software models.** Build UML class, sequence and activity diagrams, statecharts, entity–relationship diagrams and goal models.
- **Project plans.** Link tasks, assign resources, set milestones and export a Gantt chart to Excel.
- **Charts and functions.** Plot a function or turn a table into a chart. Edit the values to update the drawing.
- **Your own objects.** Use Lua to draw a custom component from data, or describe a modeling language and its rules in YAML.

## Work with other tools

Open OmniGraffle files or import SVG, DXF, DWG, Graphviz DOT and Mermaid diagrams. Check the import report for changes and keep a copy of the original.

Export to PDF, SVG, EPS, PNG, JPG, GIF, BMP, TIFF, PSD or OmniGraffle. Selected diagram types also support Mermaid or Excel export.

## Get started

<details>
<summary><strong>Install on macOS, Windows or Linux, or run the web edition offline</strong></summary>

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

</details>

<details>
<summary><strong>Draw your first diagram</strong></summary>

1. Choose **Shape** (`S`) and drag a box. Press Enter and write in it.
2. Draw a second box, then choose **Line** (`C`) and drag from one to the other.
3. Change colors and text in the inspector on the right.
4. Choose **Object** or **Model** for a diagram that arranges itself.
5. Save the `.oc` document, then export a copy to share.

The [manual](https://ls-cnr.github.io/Segmento/2.0/) has fifteen illustrated chapters, in English. Its sources are in [`docs/manual/`](docs/manual/); after editing `content.json`, run `node scripts/build-manual.mjs`.

</details>

## Build from source

<details>
<summary><strong>Set up the development environment and run the tests</strong></summary>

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

</details>

## Document format


A `.oc` document is a ZIP archive with JSON, images and a preview. The format is described in [FORMATO_OGCLONE.md](docs/FORMATO_OGCLONE.md) (in Italian). Documents from Segmento 1.0 open normally; Segmento 1.0 opens 2.0 documents with a warning.

[Report a bug or suggest a feature](https://github.com/ls-cnr/Segmento/issues)

## License and credits

**Requirements, design and development lead: Luca Sabatucci. Development agents: Claude and ChatGPT.**

Copyright © 2026 Luca Sabatucci. Segmento is free software under the **GNU General Public License, version 3 or later** (`GPL-3.0-or-later`), without warranty. See [LICENSE](LICENSE).

Third-party components keep their own licenses: see [NOTICE.md](NOTICE.md).
