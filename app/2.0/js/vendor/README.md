polygon-clipping 0.15.7 (MIT) — https://github.com/mfogel/polygon-clipping
File: dist/polygon-clipping.umd.min.js from the npm package, unchanged (splaytree and robust-predicates bundled, MIT/Unlicense). Defines window.polygonClipping.
Used by the shape operations (Unione, Intersezione, Sottrai).

dxf 5.3.1 (MIT, Ben Nortier) — https://github.com/skymakerolof/dxf
File: dist/dxf.js from the npm package, unchanged (lodash and vecks bundled, MIT). Defines window.dxf.
Licence: dxf-LICENSE. Used by the DXF/DWG import (js/importer.js), loaded only when needed.

dotparser 1.1.1 (MIT, Andrei Kashcha) — https://github.com/anvaka/dotparser
File: dist/dotparser.min.js from the npm package, unchanged. Defines window.dotParser.
Licence: dotparser-LICENSE. Used by the DOT (Graphviz) import, loaded only when needed.

libredwg-web 0.9.10 (GPL-3.0) — https://github.com/mlightcad/libredwg-web, built from GNU LibreDWG
(https://www.gnu.org/software/libredwg/, GPL-3.0-or-later).
Files: libredwg/libredwg-web.js and libredwg/libredwg-web.wasm (the raw module, folder wasm/ of the npm
package), unchanged. Licence text: libredwg/COPYING. The sources are those of the two projects above.
Used by the DWG import only: the DWG file is turned into DXF text (dwg_write_dxf) and read like a DXF.
Loaded only when a DWG is imported. Because of this module the program, as distributed, falls under the GPL-3.0.

wasmoon 1.16.0 (MIT, Gabriel Francisco) — https://github.com/ceifa/wasmoon
Files: wasmoon/wasmoon.js (dist/index.js of the npm package, renamed) and wasmoon/glue.wasm (Lua 5.4, MIT), unchanged.
Defines window.wasmoon. Licences: wasmoon/LICENSE, wasmoon/LUA-LICENSE. Runs the scripts of the Computed shapes
(js/computed.js), loaded only when a Computed shape has to be computed.
wasmoon/glue.wasm.js is glue.wasm as base64, used by pages opened as file:// (browsers do not let them read
glue.wasm); regenerate it whenever glue.wasm changes.


CodeMirror 6 (MIT, Marijn Haverbeke and others) — https://codemirror.net
File: codemirror/codemirror.js, built from the npm packages codemirror 6.0.2, @codemirror/view, state, language,
commands, lint and legacy-modes (Lua and YAML modes) by scripts/vendor/codemirror (npm install && npm run build), versions in
its package-lock.json. Defines window.CM. Licence: codemirror/LICENSE (the same MIT text for every package).
Used by the script editor of the Computed shapes (js/computed-ui.js) and the profile editor of the Script objects (js/profile-ui.js), loaded only when an editor opens.


yaml 2.9.1 (ISC, Eemeli Aro) — https://eemeli.org/yaml/
File: yaml/yaml.js, built from the npm package by scripts/vendor/yaml (npm install && npm run build). Defines
window.YAML (parseDocument, LineCounter and the node tests). Licence: yaml/LICENSE. Reads the domain profiles of
the Script complex objects (js/profile.js), with the line and column of every value; loaded only when a profile has
to be read.

MathJax 3.2.2 (Apache-2.0, MathJax Consortium) — https://www.mathjax.org, https://github.com/mathjax/MathJax
File: mathjax/tex-svg-full.js (es5/tex-svg-full.js of the npm package mathjax@3.2.2), unchanged. Licence: mathjax/LICENSE.
Defines window.MathJax. Turns the LaTeX of a text into SVG paths (js/math.js); loaded only when the first formula has
to be drawn. Configured with fontCache "none", so every formula is self-contained paths.
