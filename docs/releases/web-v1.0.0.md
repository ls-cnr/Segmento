# Segmento 1.0.0 web distribution

Date: 7 December 2026.

## Distribution

- Hosted static editor: https://ls-cnr.github.io/Segmento/app/1.0/.
- Release archive: `Segmento-1.0.0-web.zip`, with 43 files including the frontend, fonts, vendor libraries, LibreDWG WebAssembly, licenses, instructions and `serve.py`.
- The local launcher uses only Python 3's standard library, binds to loopback and supports an alternate port or an automatically chosen port (`--port 0`).
- No application behavior was changed. The native macOS DMG is unchanged.
- README, manual, site landing page and release notes now distinguish the web edition from native macOS integration and state that the interface is currently Italian, with text localization planned for upcoming updates.

## Checks

- Extracted the actual release ZIP and started its bundled launcher from outside the package directory, using an automatically selected port.
- Verified archive integrity and required resources, including bundled font data and the DWG WebAssembly module. No dependency installation or build tools are needed to run the extracted frontend.
- Verified HTTP responses and byte equality for the entry point, importer, icon font and WebAssembly. WebAssembly is served as `application/wasm`.
- In a browser, drew a rectangle, edited its text, invoked Save (the UI returned to clean state), imported a Mermaid flowchart as a three-part complex object and checked its generated layout.
- Generated PNG and SVG export previews, invoked SVG Export and observed the completion message. No browser errors or warnings were reported.
- Automated download-event capture timed out in the embedded test browser; these UI checks do not constitute a byte-level saved-document round trip.
- Checked 16 staged HTML pages and 593 local file/anchor references without missing targets.

The new packaging was checked on macOS. Historical GUI checks cover Chromium and WebKit; Windows, Linux, Firefox, mobile and every browser/OS combination were not newly exercised. Web file access depends on browser capabilities, with uploads/downloads as fallbacks. Native Finder integration remains specific to the macOS app.

## Published-site verification

GitHub Pages finished deploying the web edition. Its entry point, manual and WebAssembly resource returned HTTP 200; the WebAssembly content type is correct. The live nested-path app loaded successfully, dynamically loaded the DOT parser, imported a DOT graph as a three-part complex object and undid that import. No browser errors or warnings were reported. All four release asset digests match their local files.
