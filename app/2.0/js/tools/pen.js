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

/* Segmento — the Polyline tool (js/tools/tools.js): a click for each vertex; on the first one it closes, Return or a
 * double click leave it open. App.pen: { pts, last }, the vertices placed so far, or null. */
(function () {
  'use strict';
  // The part drawn so far, up to the pointer.
  function penGhost(p) {
    const pts = [...App.pen.pts, p];
    const z = App.zoom;
    App.ghost = `<path d="M${pts.map(q => `${q.x} ${q.y}`).join(' L')}" fill="none" stroke="#2f7cf6" stroke-width="${1 / z}"/>` +
      App.pen.pts.map((q, i) => `<rect x="${q.x - 3 / z}" y="${q.y - 3 / z}" width="${6 / z}" height="${6 / z}" fill="${i ? '#fff' : '#2f7cf6'}" stroke="#2f7cf6" stroke-width="${1 / z}"/>`).join('');
    App.renderOverlay();
  }

  Tools.define('pen', {
    order: 5, key: 'e', num: '5', icon: 'polyline', rail: { order: 40, svg: () => Icons.polyline }, writes: true, deselects: true, state: { pen: null },
    down(p, e, I, K) {
      const q = { x: K.snap(p.x), y: K.snap(p.y) }, now = performance.now();
      if (!App.pen) App.pen = { pts: [q] };
      else {
        const f = App.pen.pts[0], l = App.pen.last;
        if (App.pen.pts.length > 2 && Math.hypot(f.x - q.x, f.y - q.y) < 6 / App.zoom) { App.finishPen(true); return; }
        // a double click leaves it open: the browser sends no dblclick here (the preview under the pointer is redrawn
        // between the two clicks), so the second click, close in time and place to the last one, finishes it
        if (l && now - l.t < 450 && Math.hypot(l.x - e.clientX, l.y - e.clientY) < 6) { App.finishPen(false); return; }
        App.pen.pts.push(q);
      }
      App.pen.last = { t: now, x: e.clientX, y: e.clientY };
      penGhost(q);
    },
    hover(p) { if (App.pen) penGhost(p); },
    dblclick() { if (App.pen) { App.pen.pts.pop(); App.finishPen(false); } },
    onKey(e) {
      if (!App.pen) return false;
      if (e.key === 'Enter') { App.finishPen(false); return true; }
      if (e.key === 'Escape') { App.pen = null; App.ghost = ''; App.renderOverlay(); window.CommandBar?.render(); return true; }
      return false;
    },
    leave() { if (App.pen) App.finishPen(false); },
    // how to add a vertex, close it, leave it open, cancel (from the start: it is not obvious)
    hints() {
      if (App.editingId) return null;
      const n = App.pen ? App.pen.pts.length : 0, tr = I18n.t;
      return [{ key: tr('hint.click'), text: tr(n ? 'hint.polyNext' : 'hint.polyFirst'), id: 'poly-add' },
        ...(n >= 3 ? [{ key: tr('hint.click'), text: tr('hint.polyClose'), id: 'poly-close' }] : []),
        ...(n >= 2 ? [{ key: I18n.keys('↩'), text: tr('hint.polyOpen'), id: 'poly-open' }] : []),
        ...(n ? [{ key: 'Esc', text: tr('hint.polyCancel'), id: 'poly-cancel' }] : [])];
    },
  });

  Object.assign(App, {
    finishPen(close) {
      const pen = this.pen; this.pen = null; this.ghost = ''; Tools.ignoreDoubleClick();
      if (!pen || pen.pts.length < 2 || !this.writableLayer()) { this.renderOverlay(); return; }
      // open: a line through the vertices (straight segments, the style of the lines); closed: a shape
      if (!close) {
        const pts = pen.pts.filter((p, i, a) => !i || Math.hypot(p.x - a[i - 1].x, p.y - a[i - 1].y) > 0.01);
        if (pts.length < 2) { this.renderOverlay(); return; }
        this.checkpoint();
        const l = this.makeLine(pts[0], pts[pts.length - 1]);
        l.points = pts.map(p => ({ x: p.x, y: p.y })); l.lineType = 'straight'; delete l.ortho;
        this.addObject(l);
        this.selection = [l.id];
        this.changed();
        this.toolDone();
        return;
      }
      const xs = pen.pts.map(p => p.x), ys = pen.pts.map(p => p.y);
      const x = Math.min(...xs), y = Math.min(...ys);
      const w = Math.max(1, Math.max(...xs) - x), h = Math.max(1, Math.max(...ys) - y);
      this.checkpoint();
      const o = this.makeShape(x, y, w, h, 'shape', { shape: 'Custom', closed: true, points: pen.pts.map(p => [(p.x - x) / w, (p.y - y) / h]) });
      this.addObject(o);
      this.selection = [o.id];
      this.changed();
      this.toolDone();
    },
  });
})();
