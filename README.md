# Segmento

**A cross-platform vector diagram editor with editable complex objects and automatic layouts.**

Segmento combines free-form vector drawing with structured diagrams. Draw a workflow from scratch, import an existing SVG or OmniGraffle document, turn a DOT or Mermaid flowchart into editable objects, and refine the result with precise drawing and text tools.

![Segmento workspace: a workflow, Layers panel and shape inspector](docs/manual/images/workspace.jpg)

[Launch the web app](https://ls-cnr.github.io/Segmento/app/1.0/) · [Read the 1.0 manual](https://ls-cnr.github.io/Segmento/1.0/) · [Download v1.0.0](https://github.com/ls-cnr/Segmento/releases/tag/v1.0.0) · [Download the English HTML manual](https://github.com/ls-cnr/Segmento/releases/download/v1.0.0/Segmento-1.0.0-manual-en.zip) · [Report an issue](https://github.com/ls-cnr/Segmento/issues)

The source code, releases and versioned user manual are publicly available.

## What makes Segmento useful

### Complex objects that remain editable

Insert a hierarchy, radial diagram, orthogonal graph, UML class diagram, activity diagram or sequence diagram as a **complex object**. Each object owns its layout and can coexist with ordinary drawing elements on the same canvas. Move and style the whole object, enter its parts to edit individual nodes, or convert it into an ordinary drawing when you need unrestricted control.

- **Hierarchies and radial diagrams:** add roots, children and siblings; adjust direction, spacing and alignment.
- **Orthogonal graphs:** structured nodes and right-angled connection routes.
- **UML classes:** classes, interfaces, abstract classes and enumerations; compartments, attributes, operations, relationship types, roles and multiplicities.
- **Activities and sequences:** swimlanes, pools, participants, lifelines, activations and messages, with diagram-specific controls.

![An editable hierarchical complex object and its layout toolbar](docs/manual/images/complex-objects.jpg)

### Bring existing work with you

- **SVG:** import vector shapes, paths, supported styles and transformations.
- **OmniGraffle (`.graffle`):** open and convert an existing diagram into a new Segmento document.
- **Mermaid:** import a file or paste `graph` / `flowchart` source; choose editable structured objects or independent shapes.
- **DOT / Graphviz:** import graph structure, labels and supported attributes, with Segmento calculating the layout.
- **DXF / DWG:** bring in supported CAD content with unit, scale, space and layer options.

Imports offer previews and report conversion approximations. Mermaid support is limited to flowcharts; conversion is not a guarantee of lossless round-trip fidelity.

![Mermaid source, destination options and import preview](docs/manual/images/import.jpg)

## Download and installation

Choose the browser edition or the native macOS app:

| Edition | Platforms | How to start |
|---|---|---|
| **Web — online** | Windows, macOS and Linux with a recent desktop browser | [Launch Segmento 1.0](https://ls-cnr.github.io/Segmento/app/1.0/). No installation or account required. |
| **Web — downloadable ZIP** | Windows, macOS and Linux with a recent desktop browser and a local HTTP server | Download [Segmento-1.0.0-web.zip](https://github.com/ls-cnr/Segmento/releases/download/v1.0.0/Segmento-1.0.0-web.zip), extract it, then follow the local-start instructions below. |
| **Native macOS** | Apple Silicon (arm64) | Download the DMG from [Releases](https://github.com/ls-cnr/Segmento/releases), open it and copy **Segmento.app** into **Applications**. |

**Language:** the application interface is currently in **Italian**. Text localization is planned for upcoming updates. The README, manual and web-package instructions are in English.

### Use the web edition

The online edition runs directly in your browser. Open or import a diagram, edit it and save your `.oc` document to your computer. Where browser file-access APIs are available, Segmento uses file dialogs; otherwise it uses uploads and downloads. Repeated saves can create separate downloaded copies. Save before closing or reloading a tab.

The web frontend targets modern desktop browsers on Windows, macOS and Linux. Browser checks cover Chromium/WebKit engines on macOS; not every operating-system/browser combination has been validated. Mobile and touch-only use are not a validated 1.0 target. Some shortcut labels retain macOS symbols; use **Ctrl** for the main editing shortcuts on Windows/Linux, or the Commands panel if the browser reserves a shortcut.

To use the downloaded ZIP locally:

1. Extract the **complete** archive and keep its folders together.
2. Install **Python 3** if necessary, then open a terminal in the extracted `Segmento-1.0.0-web` folder.
3. Run the command for your platform:

   ```bash
   # macOS / Linux
   python3 serve.py

   # Windows
   py -3 serve.py
   ```

4. The script opens `http://127.0.0.1:8000/`. Keep the terminal open; press **Ctrl+C** there to stop the server. If the port is occupied, add `--port 8001`.

Any static HTTP server can serve the extracted folder. Open the app through HTTP, rather than double-clicking `index.html`: import libraries and WebAssembly need a server. The ZIP includes application libraries, fonts and WebAssembly; npm, Rust and a desktop installer are not required. Once Python is installed and the ZIP extracted, this local edition can run without an Internet connection. The hosted edition requires an Internet connection to load; it is not an installable offline PWA.

### Native macOS integration

The DMG is locally signed (ad hoc), **not notarized**. No native Windows, Linux, Intel macOS or universal installer is supplied in 1.0; those desktop systems can use the web edition.

The macOS package adds native menus, Finder file associations and **Segmento Quick Look**. Select a saved `.oc` document in Finder and press **Space** to preview its first drawing area. Older documents without a preview need to be opened and saved again; enable Segmento Quick Look if macOS asks you to select a provider. Finder integration is specific to the native app.

## Quick start

1. Choose **Shape** (`Forma`, **S**) and drag a box onto the canvas.
2. Select it and press **Enter** to add its text.
3. Draw a second shape, then use **Line** (`Linea`, **C**) to connect the two shapes.
4. Refine fills, strokes, text and arrowheads in the inspector. Use **Object** (`Oggetto`) for an automatically arranged complex object.
5. Save an editable **`.oc`** document, then export a copy for sharing or printing.

The screenshots show the currently shipped interface, which contains Italian labels. Text localization is planned for upcoming updates. The README and manual are in English, with visible UI labels included where they help identify a control.

## Editing features

| Area | Available tools |
|---|---|
| **Vector drawing** | Geometric and diagram silhouettes, custom paths, pen drawing, point editing, corner rounding, rotation and flipping. |
| **Geometry** | Numeric position and dimensions, selection-handle resizing, constrained drawing and resizing, and keyboard nudging. |
| **Appearance** | Solid, linear, radial, double-gradient and stipple fills; single/double outlines; stroke color and width; dash patterns, joins and caps. |
| **Effects** | Outer shadows behind or in front of shapes, separate inner shadows, text shadows and editable effect parameters. |
| **Text** | Standalone text or text inside shapes; font, size, emphasis, color, typography, wrapping, alignment, padding, fitting and font-relative line height. |
| **Images** | Images inside existing shape bounds, placement modes, opacity and scale; embedded resources in native documents. |
| **Connections** | Straight, curved, orthogonal and Bézier routes; intermediate points; smooth/corner controls; retractable Bézier handles; magnets and self-loops. |
| **Arrowheads** | Graphical tail/head pickers, independent numeric or slider sizes, linked equal sizes and endpoint-style swapping. |
| **Line labels** | Simple, pinned, leader and path-following labels, with editable text and anchor placement. |
| **Line crossings** | None, arc or gap jumps, without turning a visual crossing into a connection. |
| **Selection** | Multiple selection, type filtering, similar-object matching and connected-object selection with depth and direction controls. |
| **Arrangement** | Front/back stacking, stepwise ordering shortcuts, alignment, distribution, rulers, smart guides, angled guide lines and grid snapping. |
| **Reuse** | Duplicate, copy/paste, style copy/paste, modifier-drag copies and configurable grids of copies. |
| **Groups and outlines** | Nested groups, part editing, union/intersection/subtraction of compatible overlapping shapes, and restoration of combined-shape originals. |
| **Document organization** | Functional document tabs, multiple drawing areas, layers, visibility/printability/locking, document-to-area settings inheritance and overrides. |
| **Layers tree** | Drag-and-drop ordering of areas/layers/objects, layer transfers between areas, object transfers between layers and complete-group preservation. |
| **Stencils and styles** | Built-in Basic, Flowchart, Annotations, Wireframe and Software stencils; document palettes, preferred fonts/shapes and reusable `.ocstyle` files. |
| **Object information** | Notes, object data and links/actions where supported. |
| **Navigation** | Smooth drawing zoom, trackpad pinch, two-finger scrolling, temporary pan and fit controls. |
| **History** | Undo/redo for editing operations, including grouping, styling and supported transfers. |

## Native documents and output

Save editable work as **`.oc`**, a ZIP-based document containing JSON, embedded resources and a saved preview. New manifests use `"format": "segmento"`; earlier ZIP documents and their `.ogclone` extension remain readable. The older plain-JSON format is not supported.

Document styles can be shared as **`.ocstyle`**, using `"format": "segmento-style"`. Earlier style files remain readable.

Export **PNG, JPG, GIF, BMP, TIFF, PSD, PDF, EPS, SVG and `.graffle`**, using the available document, canvas, whole-page or selection scope. Resolution, transparency and size variants depend on the chosen format.

PDF retains vectors and selectable Unicode text where supported, while effects that cannot be represented may be rasterized. EPS may flatten complex pages; PSD layers are raster. Keep the `.oc` source and inspect converted output in its destination application.

## User manual

Read the [version 1.0 manual online](https://ls-cnr.github.io/Segmento/1.0/) or choose a version from the [manual index](https://ls-cnr.github.io/Segmento/). For offline use, download **`Segmento-1.0.0-manual-en.zip`** from the release, extract it and open **`index.html`**. The manual works offline, including search, chapter navigation and screenshots.

Its thirteen chapters cover getting started; the workspace; documents/canvases/layers; shapes/text/images; connections/labels; selection/arrangement; groups/shape operations; complex objects/layouts; stencils/styles; import/export; macOS integration; shortcuts; and troubleshooting/limitations.

The HTML sources and chapter content are in [`docs/manual/`](docs/manual/). Rebuild the generated pages after editing `content.json`:

```bash
node scripts/build-manual.mjs
```

## Run from source

Requirements: Node.js/npm and, for the desktop application, Rust. Building macOS and the bundled Quick Look extension also requires Apple’s Command Line Tools.

```bash
git clone https://github.com/ls-cnr/Segmento.git
cd Segmento
npm ci
npm start
```

To run the web editor instead:

```bash
npx http-server . -p 4317 -c-1
```

Open `http://127.0.0.1:4317/index.html` in a recent browser. Use HTTP rather than opening the editor as a `file://` URL, since optional import libraries need to load correctly.

## Build and test

To recreate the web release ZIP (Python 3 required):

```bash
python3 scripts/package-web.py
```

The archive is written to `dist/release-v1.0.0/`. To stage the versioned website after building the manual and web ZIP, run `node scripts/build-pages.mjs`; see [`docs/website/README.md`](docs/website/README.md).


```bash
npm run dist                     # macOS app and DMG on a Mac
npm run test:gui                 # Chromium and WebKit GUI tests
npm run test:gui -- --project=webkit
npm run test:gui:report
```

Desktop builds stage the web frontend automatically. The macOS bundling hook builds the native Quick Look extension. Generated installers are under `src-tauri/target/release/bundle/` and are distributed as release assets, not committed to the source repository.

The GUI suite currently collects **1,358 cases across Chromium and WebKit**. Collection is not an execution result: the final 1.0 refinements were checked with targeted functional tests, native Quick Look checks and Finder verification; the complete suite was not rerun as one final release pass. Historical reports are retained under `docs/`.

The older `test:functional` runner and some scripts in `scripts/tests/` refer to earlier APIs; use the current GUI format tests for `.oc` compatibility checks.

## Current limitations and feedback

- Mermaid import supports flowcharts, not every Mermaid diagram family.
- Custom favorite-shape import and a complete general Settings panel are not implemented.
- Secondary-click context menus are intentionally absent; use the rail, inspector, Commands panel or shortcuts.
- Layer-tree transfers preserve complete groups and complex objects rather than extracting individual members.
- Quick Look shows the saved first area; a separate Finder thumbnail extension is not included.
- Format conversions can approximate unsupported geometry, effects, fonts or semantics.

See the manual’s [troubleshooting chapter](docs/manual/troubleshooting.html) for practical guidance. When [reporting an issue](https://github.com/ls-cnr/Segmento/issues), include version, platform, reproduction steps, expected/actual behavior and a small sample document when shareable.

## License and credits

**Designed and modeled by Luca Sabatucci. Developed by ChatGPT and Claude Code.**

Copyright © 2026 Luca Sabatucci. Segmento is free software under the **GNU General Public License, version 3 or later** (`GPL-3.0-or-later`), without warranty. See [LICENSE](LICENSE).

Third-party components retain their own licenses and attributions. See [NOTICE.md](NOTICE.md) and the notices distributed with the vendor libraries, fonts and other assets.
