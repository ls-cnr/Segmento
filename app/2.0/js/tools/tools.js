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

/* Segmento — the tools, one object each (docs/ANALISI_PATTERN.md §5.4, phase F3).
 *
 *   Tools.define('line', {
 *     // where it shows
 *     key: 'c', num: '3', icon: 'line', hint, extra,        // the palette, the keys (Settings ▸ Keyboard); palette: false → not there
 *     rail: { order: 30, icon: 'conversion_path' },         // its button in the bar on the left (one, or a list)
 *     name: 'Wall',                                         // only for a tool without texts tool.<id> or rail.<id>
 *     // what it is
 *     style: 'line',      // the style new objects take: shape (default), line, text; null: it draws nothing
 *     drag: 'newline',    // the drag it starts, for the hints of the modifier keys (js/interact/interact.js)
 *     writes: true,       // it needs a layer that can be written
 *     deselects: true,    // choosing it clears the selection
 *     inspector: { title, base: [boxes], optional: [boxes], opens: [boxes] },
 *     state: { pen: null },                  // its fields in App, back to these values when the tool changes
 *     // what it does; p: the point on the page, I: the intentions of the keys, K: the helpers of js/app.js
 *     first(p, e, I, K) { return true; },    // before everything, also in guide mode; true: done
 *     down(p, e, I, K) { K.start({ kind: 'newline', … }); },   // K.start: a drag begins, its handler goes on
 *     hover(p, e, I, K) {},                  // the pointer moves without a drag
 *     dblclick(p, e, target, o) {},
 *     onKey(e, drag) { return true; },       // a key while the tool is on; true: done
 *     press() {},                            // its key is pressed (default: the tool is chosen)
 *     leave() {},                            // before another tool is chosen
 *     hints() { return [{ key, text, id }]; },   // the line of keys in the command bar, instead of the drag's
 *   });
 *
 * A tool is one file in js/tools/: js/app.js, js/ui.js and js/modern.js do not name any (tests/gui/CB-…). */
(function () {
  'use strict';
  const all = new Map(), listeners = [], tr = (k) => I18n.t(k);
  const nameOf = (t) => [`tool.${t.id}`, `rail.${t.id}`].filter(k => I18n.has(k)).map(tr)[0] || t.name || t.id;

  const Tools = window.Tools = {
    HOME: 'select', // the tool to go back to
    PAN: 'hand',    // the one of the space bar and of the middle button
    define(id, spec) {
      const t = { ...spec, id, named: spec.name };
      Object.defineProperty(t, 'name', { get: () => nameOf({ id, name: spec.name }), enumerable: true }); // in the current language
      all.set(id, t);
      if (window.App && t.state) Object.assign(App, structuredClone(t.state));
      for (const fn of listeners) fn(t);
      return t;
    },
    get(id) { return all.get(id) || null; },
    get current() { return all.get(App.tool) || null; },
    list() { return [...all.values()]; },
    // In the order of their number keys and declarations: the palette, the keys, the list of shortcuts.
    palette() { return Tools.list().filter(t => t.palette !== false).sort((a, b) => (a.order ?? 100) - (b.order ?? 100)); },
    // The buttons of the bar on the left: { tool, order, icon, attr, text, … }.
    rail() { return Tools.list().flatMap(t => [t.rail || []].flat().map(r => ({ ...r, tool: t }))).sort((a, b) => (a.order ?? 1000) - (b.order ?? 1000)); },
    // The style new objects take with a tool; null: the tool draws nothing.
    style(id) { const t = all.get(id); return !t || t.style === undefined ? 'shape' : t.style; },
    clearState() { for (const t of all.values()) if (t.state) Object.assign(App, structuredClone(t.state)); },
    // Does the pressed key choose a tool? True if it did. The letters may be the user's own (js/keymap.js).
    press(k) {
      const letter = (t) => t.key && (window.Keymap ? Keymap.combo('tool:' + t.id, t.key) : t.key) === k;
      const t = Tools.palette().find(t => letter(t) || t.num === k);
      if (!t) return false;
      if (t.press && letter(t)) t.press(); else App.setTool(t.id);
      return true;
    },
    // The double click that ends a gesture is not a double click on the drawing.
    quiet: 0,
    ignoreDoubleClick(ms = 600) { Tools.quiet = performance.now() + ms; },
    onChange(fn) { listeners.push(fn); },
  };
  Object.defineProperty(window, 'TOOLS_LIST', { get: () => Tools.palette() });
})();
