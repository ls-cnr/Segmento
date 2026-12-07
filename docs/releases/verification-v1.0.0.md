# Segmento 1.0.0 release preparation

Date: 7 December 2026.

## Documentation checks

- README and the 13-chapter HTML manual are in English.
- Seven real application screenshots cover the workspace, complex objects, connections, styles, stencils, Mermaid import and SVG export.
- All 14 HTML pages declare English; 567 local file/anchor references were checked without missing targets.
- Desktop rendering, Mermaid search results and chapter navigation were checked in a browser.
- The 390 × 844 responsive layout and expandable chapter navigation were checked; document width remained 390 pixels.
- The manual ZIP passed archive integrity checks and includes 26 files, including its overview, all chapters, scripts, stylesheet, images and license.
- The manual has no external runtime dependencies. Direct `file://` opening could not be exercised in the automated browser because that protocol is disallowed; the packaged relative links and assets were validated statically.
- Documentation JavaScript passed Node syntax checks. No application behavior was changed during documentation preparation.

## macOS package

The release DMG is a byte-for-byte copy of the previously verified 7 December build with `.oc` format, shadow performance and Quick Look refinements. Its SHA-256 is `994c0cdd2a89982d3bf079d44d01c530c5987cb9a95bffdf845f0ba47b30fa96`.

The earlier build report records strict/deep code-signature verification, disk-image verification, targeted functional checks and Finder Quick Look verification. The build is arm64, ad hoc signed and not notarized. See `docs/REPORT_OC_OMBRE_QUICKLOOK_2026-12-07.md` for those results.

No new application build or full application test-suite run was performed for this documentation-only preparation. Test collection is not reported as a successful test run.

## Publication

Target: `ls-cnr/Segmento`, tag `v1.0.0`. The repository was initially private and made public after explicit owner approval on 7 December 2026.

Release assets are prepared under the ignored `dist/release-v1.0.0/` directory: the macOS DMG, English manual ZIP, web distribution ZIP and `SHA256SUMS`. Release notes are in `docs/releases/v1.0.0.md`. A dedicated `gh-pages` branch publishes only the manual, with a version index and a `1.0/` folder.

The release is published with all original three assets. Their GitHub-reported digests were checked against the local packages. GitHub Pages was enabled after the owner approved making the repository public; the initial private-repository attempt was rejected by the current GitHub plan.

The later web distribution and documentation update is recorded in `docs/releases/web-v1.0.0.md`. The release now includes four assets, with checksums covering its three downloadable packages.
