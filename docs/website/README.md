# Versioned manual website

The public site is https://ls-cnr.github.io/Segmento/. Each version has its own folder: `/Segmento/1.0/`, `/Segmento/2.0/`.

GitHub Pages serves the root of the dedicated `gh-pages` branch. That branch contains the generated manual, version index and distributable static web app of each version, such as `/app/2.0/`. Native source and historical reports are not part of the website.

To update the current manual:

1. Edit `docs/manual/content.json`, styles or illustrations, then run `node scripts/build-manual.mjs`.
2. Build the browser ZIP with `python3 scripts/package-web.py`.
3. Check out the existing `gh-pages` branch in a separate directory, preserving older version folders.
4. Run `node scripts/build-pages.mjs /absolute/path/to/that/checkout`. The script copies the current manual into the major/minor version from `package.json`; it preserves other version folders and the checkout's Git metadata.
5. Review the generated files, commit and push that branch. GitHub Pages deploys the update.

For a new major/minor release, add its link to `docs/website/index.html` and keep earlier links. Do not regenerate an earlier version from newer manual content. Keep the offline manual ZIP in each GitHub release.

The default staging directory is `dist/pages/`, which is ignored by the application repository. The public file list excludes manual authoring JSON, native source, tests and reports; it includes the browser frontend and its bundled dependencies.
