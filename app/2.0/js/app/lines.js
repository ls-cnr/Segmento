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

/* Segmento — lines: hit testing, the points of a line, line types, loose ends.
 * Part of the App object (js/app.js): these methods were in js/app.js until the refactoring split it by domain
 * (docs/ANALISI_REFACTORING.md §10, phase C6). Loaded right after js/app.js. */
(function () {
  const App = window.App, M = window.Model, R = window.Render;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const tr = (k, p) => I18n.t(k, p);
  Object.assign(App, {
    // A line passing within reach of p (its magnets are shown while connecting).
    lineNear(p, exclude = []) {
      const reach = 8 / this.zoom;
      for (const o of [...this.allObjects()].reverse()) {
        if (o.type !== 'line' || exclude.includes(o.id) || this.layerOf(o.id)?.visible === false) continue;
        const r = M.routePoints(o, this.find);
        for (let i = 1; i < r.length; i++) {
          const a = r[i - 1], b = r[i], dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1;
          const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l));
          if (Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy) < reach) return o;
        }
      }
      return null;
    },
    // A line from a shape to the same shape: a loop outside its right side (Model.loopSide); the Path box picks another side.
    // (Before, two fixed points were added on the right while the ends stayed on their magnets: the route crossed the shape.)
    ensureSelfLoop(line) {
      if (!line.from || line.from !== line.to || line.points.length !== 2 || line.loop) return;
      const shape = this.find(line.from); if (!shape || shape.type === 'line') return;
      line.loop = 'right';
    },
    detachEnd(line, which) {
      if (this.laidOut(line)) return; // an automatic layout keeps its arrows attached
      const r = M.routePoints(line, this.find);
      if (which === 0) { Object.assign(line.points[0], r[0]); line.from = null; }
      else { Object.assign(line.points[line.points.length - 1], r[r.length - 1]); line.to = null; }
    },
    /* ----- line control points ----- */
    selectedLine() {
      const o = this.selection.length === 1 ? this.find(this.selection[0]) : null;
      return o && o.type === 'line' ? o : null;
    },
    addLinePoint(line, p) {
      if (this.isLocked(line)) return null;
      this.checkpoint();
      if (line.lineType === 'orthogonal') { M.splitOrtho(line, p, this.find); this.selPoint = null; this.changed(); return null; } // a stretch in two halves
      const i = M.insertPoint(line, p, this.find);
      this.selPoint = { id: line.id, index: i };
      this.changed();
      return i;
    },
    removeLinePoint(line = this.selectedLine(), i = this.selPoint && this.selPoint.index) {
      if (!line || this.isLocked(line) || i == null || i <= 0 || i >= line.points.length - 1) return false;
      this.checkpoint();
      M.removePoint(line, i);
      this.selPoint = null;
      this.changed();
      return true;
    },
    setLinePointCorner(corner, line = this.selectedLine(), i = this.selPoint && this.selPoint.index) {
      if (!line || this.isLocked(line) || i == null) return;
      this.checkpoint();
      M.setPointCorner(line, i, corner, this.find);
      this.changed();
    },
    retractLineHandles(line = this.selectedLine(), i = this.selPoint && this.selPoint.index) {
      if (!line || line.lineType !== 'bezier' || this.isLocked(line) || !Number.isInteger(i) || !line.points[i]) return;
      this.checkpoint();
      M.ensureHandles(line, this.find);
      Object.assign(line.points[i].h, { ix: 0, iy: 0, ox: 0, oy: 0 });
      line.points[i].corner = true;
      this.changed();
    },
    // The drag of a stretch of an orthogonal line on its own (js/interact/edit.js).
    stretchDrag(o, k) {
      const parts = M.orthoParts(o, this.find); k += parts.shift || 0;
      const horiz = (parts.dir === 'h') === (k % 2 === 0);
      // it lines up with the stretches and the ends beside it
      const near = [...parts.c.filter((v, i) => i !== k && (i - k) % 2 === 0), ...[parts.a, parts.b].map(p => horiz ? p.y : p.x)];
      return { kind: 'stretch', o, k, horiz, parts, near, v: parts.c[k], moved: false };
    },
    straightenLine(line = this.selectedLine()) {
      if (!line || this.isLocked(line) || (line.points.length < 3 && !line.ortho)) return;
      this.checkpoint(); delete line.ortho;
      line.points = [line.points[0], line.points[line.points.length - 1]];
      line.points.forEach(p => { delete p.h; delete p.corner; });
      this.selPoint = null;
      this.changed();
    },
    setLineType(type, lines = this.selectedObjects().filter(o => o.type === 'line')) {
      lines = lines.filter(o => !this.isLocked(o));
      if (!lines.length) return;
      this.checkpoint();
      lines.forEach(l => { if (type !== l.lineType) M.leaveOrtho(l, this.find); if (type === 'bezier' && l.lineType !== 'bezier') M.ensureHandles(Object.assign(l, { lineType: 'curved' }), this.find); l.lineType = type; });
      this.changed();
    },

    lockSelection(lock) {
      this.checkpoint();
      this.selectedObjects().forEach(o => { o.locked = lock; });
      this.changed();
    },
    // A free line whose two ends meet (within 1 pt): it can become a custom shape, filled, with the line's stroke
    closedLine(o) {
      if (!o || o.type !== 'line' || this.laidOut(o) || o.multipart) return false;
      const r = M.routePoints(o, this.find); if (r.length < 4) return false;
      const a = r[0], b = r[r.length - 1];
      return Math.hypot(a.x - b.x, a.y - b.y) <= 1;
    },
    // «Turn into Shape»: the line becomes a closed custom shape in its place (one step of Undo)
    lineToShape(o) {
      if (!this.closedLine(o) || this.isLocked(o)) return null;
      const r = M.routePoints(o, this.find).slice(0, -1).filter((p, i, a) => !i || Math.hypot(p.x - a[i - 1].x, p.y - a[i - 1].y) > 0.01);
      const xs = r.map(p => p.x), ys = r.map(p => p.y), x = Math.min(...xs), y = Math.min(...ys);
      const w = Math.max(1, Math.max(...xs) - x), h = Math.max(1, Math.max(...ys) - y);
      this.checkpoint();
      const s = this.makeShape(x, y, w, h, 'shape', { shape: 'Custom', closed: true, points: r.map(p => [(p.x - x) / w, (p.y - y) / h]) });
      s.stroke = M.clone(o.stroke); if (o.text) s.text = o.text; if (o.group) s.group = o.group;
      const layer = this.layerOf(o.id), i = layer.objects.indexOf(o);
      layer.objects.splice(i, 1, s); // in the line's place in the stacking order
      for (const l of this.allObjects()) if (l.type === 'line') { if (l.from === o.id) { l.from = s.id; delete l.fromMagnet; } if (l.to === o.id) { l.to = s.id; delete l.toMagnet; } }
      this.selection = [s.id];
      this.changed();
      return s;
    },
  });

  // Commands of lines (js/commands.js).
  const detach = (which) => () => { const field = which ? 'to' : 'from', lines = App.selectedObjects().filter(o => o.type === 'line' && !App.isLocked(o) && !App.laidOut(o) && o[field]); if (!lines.length) return; App.checkpoint(); for (const line of lines) App.detachEnd(line, which); App.changed(); };
  const attached = (field) => (sel) => sel.some(o => o.type === 'line' && !App.laidOut(o) && o[field] && (field !== 'from' || Kinds.can(o, 'detachFrom')));
  // Add or change the label of a line (its text): in the command bar, as the line's first command
  Commands.define('line.editLabel', { label: () => { const l = App.selectedLine && App.selectedLine(); return l && l.text ? 'cmd.editLabel' : 'cmd.addLabel'; }, group: 'edit', order: 1, important: true,
    applies: (sel) => sel.length === 1 && sel[0].type === 'line' && Kinds.can(sel[0], 'textEdit') !== false && !App.isLocked(sel[0]),
    run: (sel) => App.beginTextEdit(sel[0]) });
  Commands.define('line.toShape', { label: 'cmd.lineToShape', icon: 'shape', group: 'edit', order: 2, important: true,
    applies: (sel) => sel.length === 1 && App.closedLine(sel[0]), enabled: (sel) => !App.isLocked(sel[0]), run: (sel) => App.lineToShape(sel[0]) });
  Commands.define('line.detachFrom', { label: 'connections.detachTail', group: 'edit', applies: attached('from'), run: detach(0) });
  Commands.define('line.detachTo', { label: 'connections.detachHead', group: 'edit', applies: attached('to'), run: detach(1) });
  Commands.decorate('line.detachFrom', { order: 45, important: true }).decorate('line.detachTo', { order: 46, important: true }).decorate('line.reverse', { icon: 'swap', order: 40, important: true }).decorate('line.swapEnds', { icon: 'swap', order: 40, important: true });
})();
