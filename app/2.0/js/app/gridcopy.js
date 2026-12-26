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

/* Segmento — copies on a grid (⇧⌥ drag): the bar, the preview, the copies.
 * Part of the App object (js/app.js): these methods were in js/app.js until the refactoring split it by domain
 * (docs/ANALISI_REFACTORING.md §10, phase C6). Loaded right after js/app.js. */
(function () {
  const App = window.App, M = window.Model, R = window.Render;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const tr = (k, p) => I18n.t(k, p);
  Object.assign(App, {
    /* ----- multiple copy: Shift+Option drag, then a grid of copies ----- */
    // origIds: the dragged originals; copyIds: the copy just made, dx/dy its offset.
    openGridCopy(origIds, copyIds, dx, dy) {
      const origs = origIds.map(id => this.find(id)).filter(Boolean), bb = M.bbox(origs, this.find);
      if (!bb) return;
      const horiz = Math.abs(dx) >= Math.abs(dy);
      const g = { origIds, copyIds, rows: horiz ? 1 : 2, cols: horiz ? 2 : 1, copyCell: horiz ? [0, 1] : [1, 0], at: { x: dx, y: dy } };
      if (horiz) { g.sx = Math.round(dx); g.sy = Math.round(bb.h + Math.max(0, Math.abs(dx) - bb.w)); }
      else { g.sy = Math.round(dy); g.sx = Math.round(bb.w + Math.max(0, Math.abs(dy) - bb.h)); }
      g.release = { x: dx, y: dy };
      this.gridCopy = g;
      this.placeGridCopy();
      this.showGridCopyBar();
      this.render();
    },
    // A copy of the selection beside it (on the right), then the grid of copies: the bar's «Duplicate».
    duplicateGrid() {
      const origs = this.selectedObjects().filter(o => !this.laidOut(o)); if (!origs.length || !this.writableLayer()) return;
      const ids = origs.map(o => o.id), bb = M.bbox(origs, this.find); if (!bb) return;
      this.checkpoint(tr('cb.short.edit.duplicateGrid'));
      const snap = this.snapshotGroups(origs), copies = this.cloneObjects(snap.objs, 0, snap.groups), layer = this.layerOf(ids[0]);
      copies.forEach(c => this.addObject(c, layer));
      const dx = Math.round(bb.w + 20);
      this.moveObjects(copies, dx, 0);
      this.selection = copies.map(c => c.id);
      this.openGridCopy(ids, this.selection.slice(), dx, 0);
    },
    // Cells of the grid other than the original, as offsets.
    gridCells(g = this.gridCopy) {
      const out = [];
      for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) if (r || c) out.push({ r, c, x: c * g.sx, y: r * g.sy });
      return out;
    },
    gridHasCopyCell(g = this.gridCopy) { return g.copyCell[0] < g.rows && g.copyCell[1] < g.cols; },
    // The copy already made follows its cell while the values change.
    placeGridCopy() {
      const g = this.gridCopy, copies = g.copyIds.map(id => this.find(id)).filter(Boolean);
      const want = { x: g.copyCell[1] * g.sx, y: g.copyCell[0] * g.sy };
      this.moveObjects(copies, want.x - g.at.x, want.y - g.at.y);
      g.at = want;
    },
    showGridCopyBar() {
      let bar = $('#grid-copy');
      if (!bar) {
        bar = document.createElement('div'); bar.id = 'grid-copy'; bar.className = 'grid-copy'; bar.setAttribute('role', 'dialog'); bar.setAttribute('data-i18n-aria-label', 'gridCopy.title');
        bar.innerHTML = `<b data-i18n="gridCopy.title"></b>
          <label data-i18n-title="gridCopy.rowsTitle"><span data-i18n="gridCopy.rows"></span> <input type="number" min="1" max="50" step="1" data-grid="rows"></label>
          <label data-i18n-title="gridCopy.colsTitle"><span data-i18n="gridCopy.cols"></span> <input type="number" min="1" max="50" step="1" data-grid="cols"></label>
          <label data-i18n-title="gridCopy.stepX">↔ <input type="number" step="any" data-grid="sx"><i data-grid-unit></i></label>
          <label data-i18n-title="gridCopy.stepY">↕ <input type="number" step="any" data-grid="sy"><i data-grid-unit></i></label>
          <span class="grid-count" data-grid-count></span>
          <span class="cb-foot"><button type="button" class="push" data-grid-cancel data-i18n="common.cancel"></button><button type="button" class="push primary" data-grid-ok data-i18n="common.ok"></button></span>`;
        I18n.apply(bar);
        window.CommandBar.slot().append(bar);
        bar.addEventListener('input', (e) => {
          const k = e.target.dataset.grid, g = this.gridCopy; if (!k || !g) return;
          let v = +e.target.value; if (!Number.isFinite(v) || e.target.value === '') return;
          if (k === 'rows' || k === 'cols') v = Math.max(1, Math.min(50, Math.round(v)));
          else v = v * M.measure(this.canvas()).f; // the steps are typed in the area's unit
          g[k] = v; this.placeGridCopy(); this.render(); this.updateGridCopyBar();
        });
        bar.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); this.confirmGridCopy(); }
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.cancelGridCopy(); }
        });
        bar.addEventListener('click', (e) => {
          if (e.target.closest('[data-grid-ok]')) this.confirmGridCopy();
          if (e.target.closest('[data-grid-cancel]')) this.cancelGridCopy();
        });
        bar.addEventListener('pointerdown', (e) => e.stopPropagation());
      }
      window.PasteStyle?.close(); window.SelectMore?.close(); window.SaveShape?.close();
      bar.hidden = false;
      const u = M.measure(this.canvas());
      for (const k of ['rows', 'cols']) $(`[data-grid="${k}"]`, bar).value = this.gridCopy[k];
      for (const k of ['sx', 'sy']) $(`[data-grid="${k}"]`, bar).value = Math.round(this.gridCopy[k] / u.f * 100) / 100;
      bar.querySelectorAll('[data-grid-unit]').forEach(el => { el.textContent = u.abbr; });
      this.updateGridCopyBar();
      window.CommandBar.render();
    },
    updateGridCopyBar() {
      const g = this.gridCopy, bar = $('#grid-copy'); if (!g || !bar) return;
      const n = g.rows * g.cols - 1;
      $('[data-grid-count]', bar).textContent = tr(n === 1 ? 'gridCopy.count1' : 'gridCopy.count', { n });
    },
    closeGridCopyBar() { const bar = $('#grid-copy'); if (bar) bar.hidden = true; this.gridCopy = null; window.CommandBar?.render(); },
    // Keeps only the first copy, where it was released.
    cancelGridCopy() {
      const g = this.gridCopy; if (!g) return;
      const copies = g.copyIds.map(id => this.find(id)).filter(Boolean);
      this.moveObjects(copies, g.release.x - g.at.x, g.release.y - g.at.y);
      this.closeGridCopyBar();
      this.selection = copies.map(o => o.id);
      this.changed();
    },
    confirmGridCopy() {
      const g = this.gridCopy; if (!g) return;
      const origs = g.origIds.map(id => this.find(id)).filter(Boolean);
      if (!origs.length) { this.closeGridCopyBar(); return; }
      this.checkpoint();
      const layer = this.layerOf(origs[0].id), made = [];
      const keep = this.gridHasCopyCell(g);
      for (const cell of this.gridCells(g)) {
        if (keep && cell.r === g.copyCell[0] && cell.c === g.copyCell[1]) { made.push(...g.copyIds); continue; }
        const snap = this.snapshotGroups(origs), copies = this.cloneObjects(snap.objs, 0, snap.groups);
        copies.forEach(c => this.addObject(c, layer));
        this.moveObjects(copies, cell.x, cell.y);
        made.push(...copies.map(c => c.id));
      }
      if (!keep) {
        const ids = new Set(g.copyIds);
        this.detachConnections(ids);
        this.canvas().layers.forEach(l => { l.objects = l.objects.filter(o => !ids.has(o.id)); });
      }
      this.closeGridCopyBar();
      this.selection = made.filter(id => this.find(id));
      this.changed();
    },
    // Preview: the cells still to be made, drawn faintly from the originals.
    gridCopyOverlay() {
      const g = this.gridCopy; if (!g) return '';
      const html = g.origIds.map(id => { const el = document.querySelector(`#content .obj[data-id="${id}"]`); return el ? el.outerHTML.replace(/ data-id="[^"]*"/g, '') : ''; }).join('');
      const keep = this.gridHasCopyCell(g);
      return this.gridCells(g).filter(c => !(keep && c.r === g.copyCell[0] && c.c === g.copyCell[1]))
        .map(c => `<g class="grid-ghost" data-cell="${c.r},${c.c}" transform="translate(${c.x} ${c.y})" opacity=".4" pointer-events="none">${html}</g>`).join('');
    },
    markGridCopy() {
      const g = this.gridCopy, out = g && !this.gridHasCopyCell(g) ? new Set(g.copyIds) : null;
      $$('#content .obj').forEach(el => el.classList.toggle('grid-excluded', !!out && out.has(el.dataset.id)));
    },
  });
})();
