/*
Copyright (C) 2026 Luca Sabatucci
SPDX-License-Identifier: GPL-3.0-or-later

This file is part of Segmento.
Segmento is free software: you can redistribute it and/or modify it under the
terms of the GNU General Public License as published by the Free Software
Foundation, either version 3 of the License, or (at your option) any later version.
Segmento is distributed WITHOUT ANY WARRANTY; without even the implied warranty
of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See LICENSE for details.
*/

/* Segmento core — what the drawing engine asks of the application around it (phase F6, docs/ANALISI_DUE_PRODOTTI.md).
 * The core never names a bar, a panel or a window: it calls Shell, and each application says what happens.
 *
 *   Shell.use({ refreshBar() { MyBar.draw(); }, shortcut(e) { return MyKeys.run(e); } })
 *
 * Every entry has a harmless answer of its own, so the core also works in a page with the drawing area only.
 * Segmento's answers are in js/segmento-shell.js. The files of the core are listed in core.json. */
(function () {
  'use strict';
  const nothing = () => {};
  const ROOT = new URL('..', document.currentScript.src); // the folder the core is in
  const Shell = {
    use(answers) {
      for (const k of Object.keys(answers)) if (!(k in Shell)) throw new Error('Shell: unknown entry ' + k);
      return Object.assign(Shell, answers);
    },

    file: (path) => new URL(path, ROOT).href, // a file of the core loaded when needed, wherever the core is

    /* ----- keys and pointer ----- */
    shortcut: (e) => false,          // a key the drawing area does not use itself; true → done
    keysChanged: nothing,            // the user changed a shortcut (js/keymap.js)
    pointer: nothing,                // (text) where the pointer is, in the area's unit
    zooming: nothing,                // (zoom) while a zoom gesture lasts; at its end comes the 'view' notice

    /* ----- bars and panels ----- */
    refreshBar: nothing,             // a mode began or ended (pen, moving an image, copies in a grid)
    refreshPanels: nothing,          // (what) a result arrived later: a script, or 'values' for a formula
    placeBar: (el) => { document.body.append(el); }, // where a mode's own bar goes
    closeBars: nothing,              // another mode's bar is about to open
    say: (text) => App.toast(text),  // a short notice

    /* ----- the drawing ----- */
    overlay: () => '',               // more SVG over the drawing
    sizeNote: (box) => '',           // more text in the size badge while drawing or resizing
    colors: () => [],                // the document's palette, for the series of a script

    /* ----- documents ----- */
    open: (bytes, path, handle, name) => App.openBytes(bytes, path, handle, name),
    saveAll: () => App.saveFile(),   // before the window closes; false → stay
    startZoom: nothing,              // a new document is on screen
    readOther: (bytes, name) => null, // a file that is not .oc: a promise of its document, or null
    writeOther: null,                // (sheets) → { data, warnings, preview } for the formats marked `native` (js/export.js)
    cleanShape: null,                // (shape) → a valid custom shape of the document, or null
    cleanStyles: null,               // (kit) → the document's styles, valid; throws when they cannot be read

    /* ----- what a tool inserts ----- */
    choose: nothing,                 // (kind, button) the list of what a tool inserts, next to its button
    newComputed: () => Computed.create('template'), // the shape the Computed tool draws
    computedDrawn: nothing,          // (o) it has just been drawn
    placeModel: (point) => false,    // the Model tool; true → placed
  };
  window.Shell = Shell;
})();
