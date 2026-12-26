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

/* Segmento — its answers to the core (js/shell.js): the tabs, the command bar, the inspector, the windows.
 * Another application has a file like this one, with its own interface. */
(function () {
  'use strict';
  const tr = (k, p) => I18n.t(k, p);
  const modern = () => window.ModernUI?.ready ? ModernUI : null;
  const tabs = () => window.Documents?.ready ? Documents : null;
  Shell.use({
    shortcut: (e) => !!(window.UI && UI.handleShortcut(e)),
    keysChanged() { window.CommandBar?.render?.(); window.UI?.refreshShortcuts?.(); },
    pointer(text) { const el = document.getElementById('status-coords'); if (el) el.textContent = text; },
    zooming(z) { const el = document.getElementById('zoom-pop'); if (el) el.textContent = `${Math.round(z * 100)}%`; },

    refreshBar() { window.CommandBar?.render(); },
    refreshPanels(what) { if (what === 'values') window.UI?.kit?.impl?.refreshInspectorValues?.(); else modern()?.inspector(); },
    placeBar(el) { CommandBar.slot().append(el); },
    closeBars() { window.PasteStyle?.close(); window.SelectMore?.close(); window.SaveShape?.close(); },
    say(text) { window.UI?.flash?.(text); },

    overlay: () => modern()?.overlay() || '',
    sizeNote(box) { const n = modern()?.sizeMatches(box).length || 0; return n ? tr('badge.sameSize', { n }) : ''; },
    colors: () => window.StyleKit?.colorsFor?.('fill') || [],

    open: (bytes, path, handle, name) => tabs() ? Documents.open(bytes, path, handle, name) : App.openBytes(bytes, path, handle, name),
    saveAll: () => tabs() ? Documents.saveAllBeforeClose() : App.saveFile(),
    startZoom() { window.StartZoom?.apply(); },
    readOther: (bytes, name) => window.Graffle && Graffle.sniff(bytes) ? Graffle.read(bytes, name) : null,
    writeOther: (sheets) => Graffle.write(sheets),
    cleanShape: (shape) => ShapeLib.clean(shape),
    cleanStyles: (kit) => StyleKit.sanitize(kit),

    choose(kind, button) { window.Chooser?.flyout(kind, button); },
    newComputed: () => window.Chooser ? Chooser.computedSpec() : Computed.create('template'),
    // the empty script: straight to the editor; the others draw at once
    computedDrawn(o) { if (!o.computed.preset && window.ScriptEditor && (window.Chooser ? Chooser.opensEditor() : true)) ScriptEditor.open(o); },
    placeModel(point) { if (!window.Chooser) return false; Chooser.placeMetamodel(point); return true; },
  });
})();
