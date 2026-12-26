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

/* Segmento — operations on shapes: union, difference, intersection and their undoing.
 * Part of the App object (js/app.js): these methods were in js/app.js until the refactoring split it by domain
 * (docs/ANALISI_REFACTORING.md §10, phase C6). Loaded right after js/app.js. */
(function () {
  const App = window.App, M = window.Model, R = window.Render;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const tr = (k, p) => I18n.t(k, p);
  Object.assign(App, {
    /* ----- align and distribute (moved here from js/app.js) ----- */
    // The units of the selection, in the order they were selected: what a click selects moves as one (a group or a
    // complex object keeps the places of the objects inside it). The first is the pivot.
    selectionUnits() {
      const c = this.canvas(), units = [];
      for (const o of this.selectedObjects()) {
        if (this.isLocked(o)) continue;
        const u = M.unitOf(c, o, this.focusGroup) ?? M.unitOf(c, o); if (units.some(x => x.id === u)) continue;
        const objs = M.unitObjects(c, u).filter(x => !this.isLocked(x)), shapes = objs.filter(x => x.type !== 'line');
        if (!shapes.length) continue;
        units.push({ id: u, objs, box: M.bbox(shapes, this.find) });
      }
      return units;
    },
    // The pivot of a selection of two units or more: it stays still when aligning, and the others are cut out of it.
    pivotUnit() { const u = this.editingId ? [] : this.selectionUnits(); return u.length >= 2 ? u[0] : null; },
    // A click on one of the selected objects (without moving it) makes it the pivot: its unit goes first.
    setPivot(id) {
      const o = this.find(id); if (!o || !this.selection.includes(id)) return;
      const c = this.canvas(), ids = M.unitObjects(c, M.unitOf(c, o, this.focusGroup) ?? M.unitOf(c, o)).map(x => x.id).filter(x => this.selection.includes(x));
      this.selection = [...ids, ...this.selection.filter(x => !ids.includes(x))];
      this.renderOverlay();
      this.listeners.forEach(fn => fn({ selection: true }));
    },
    // A purple dashed outline around the pivot.
    pivotOverlay() {
      const u = this.selectedDiagram && this.selectedDiagram() ? null : this.pivotUnit(); if (!u) return '';
      const z = this.zoom, m = 7 / z, b = u.box;
      return `<rect class="pivot-outline" data-pivot="${u.id}" x="${b.x - m}" y="${b.y - m}" width="${b.w + 2 * m}" height="${b.h + 2 * m}" rx="${2 / z}" fill="none" stroke="#9b3fe0" stroke-width="${1.5 / z}" stroke-dasharray="${5 / z} ${3 / z}" pointer-events="none"/>`;
    },
    align(kind, toCanvas) {
      const c = this.canvas(), units = this.selectionUnits();
      if (!units.length) return;
      this.checkpoint();
      const ref = toCanvas || units.length === 1 ? { x: 0, y: 0, w: c.width, h: c.height } : units[0].box;
      const move = (u, x, y) => this.moveObjects(u.objs, x - u.box.x, y - u.box.y);
      units.forEach(u => {
        if (u.box === ref) return;
        const b = u.box;
        if (kind === 'left') move(u, ref.x, b.y);
        if (kind === 'right') move(u, ref.x + ref.w - b.w, b.y);
        if (kind === 'hcenter') move(u, ref.x + ref.w / 2 - b.w / 2, b.y);
        if (kind === 'top') move(u, b.x, ref.y);
        if (kind === 'bottom') move(u, b.x, ref.y + ref.h - b.h);
        if (kind === 'vcenter') move(u, b.x, ref.y + ref.h / 2 - b.h / 2);
      });
      if (kind === 'spreadH' || kind === 'spreadV') {
        const h = kind === 'spreadH';
        const s = [...units].sort((a, b) => h ? a.box.x - b.box.x : a.box.y - b.box.y);
        if (s.length > 2) {
          const first = s[0].box, last = s[s.length - 1].box;
          const total = h ? (last.x + last.w - first.x) : (last.y + last.h - first.y);
          const sizes = s.reduce((t, u) => t + (h ? u.box.w : u.box.h), 0);
          const gap = (total - sizes) / (s.length - 1);
          let pos = h ? first.x : first.y;
          s.forEach(u => { if (h) { move(u, pos, u.box.y); pos += u.box.w + gap; } else { move(u, u.box.x, pos); pos += u.box.h + gap; } });
        }
      }
      this.changed();
    },

    /* ----- shape operations (Operazioni con le forme) ----- */
    // Selected shapes, back to front (layer order, then order in the layer); null unless every selected object can take part.
    shapeOpTargets() {
      const sel = this.selectedObjects();
      if (sel.length < 2 || !sel.every(o => Kinds.can(o, 'operand') && Kinds.can(o, 'modify'))) return null; // shapes, not locked, not the parts of a closed reference
      const order = new Map(); let k = 0;
      this.canvas().layers.forEach(l => l.objects.forEach(o => order.set(o.id, k++)));
      return [...sel].sort((a, b) => order.get(a.id) - order.get(b.id));
    },
    // { union, intersection, difference: { ok, reason } } for the selection, cached until the selection or the document changes.
    shapeOpState() {
      const objs = this.shapeOpTargets();
      if (!objs) return null;
      const key = JSON.stringify(objs);
      const piv = this.pivotFirst(objs), key2 = key + '|' + piv[0].id;
      if (this._shapeOpCache && this._shapeOpCache.key === key2) return this._shapeOpCache.state;
      const state = {};
      for (const op of ['union', 'intersection', 'difference']) { const r = M.shapeOperation(op === 'difference' ? piv : objs, op); state[op] = { ok: r.ok, reason: r.reason }; }
      this._shapeOpCache = { key: key2, state };
      return state;
    },
    // Replaces the selected shapes with one Compound shape; the originals are kept inside it to be restored.
    // The operands with the pivot (the first selected) first: the difference keeps it and cuts the others out.
    pivotFirst(objs) { const id = this.selection.find(x => objs.some(o => o.id === x)), p = objs.find(o => o.id === id) || objs[0]; return [p, ...objs.filter(o => o !== p)]; },
    combineShapes(op) {
      const objs = this.shapeOpTargets(); if (!objs) return null;
      const ops = op === 'difference' ? this.pivotFirst(objs) : objs;
      const r = M.shapeOperation(ops, op); if (!r.ok) return null;
      this.checkpoint();
      const back = objs[0], layer = this.layerOf(back.id), at = layer.objects.indexOf(back);
      const box = M.normalisePolygons(r.result);
      const o = M.clone(ops[0]);
      o.id = M.uid();
      for (const k of ['text', 'image', 'rotation', 'flipH', 'flipV', 'points', 'closed', 'textFit']) delete o[k];
      Object.assign(o, { shape: 'Compound', radius: 0, x: box.x, y: box.y, w: box.w, h: box.h, polygons: box.polygons });
      const groups = new Set(objs.map(x => x.group || null));
      if (groups.size === 1 && back.group) o.group = back.group; else delete o.group;
      const ids = new Set(objs.map(x => x.id)), links = [];
      this.allObjects().forEach(l => {
        if (l.type !== 'line') return;
        for (const k of ['from', 'to']) if (l[k] && ids.has(l[k])) {
          links.push({ line: l.id, key: k, id: l[k], magnet: l[k + 'Magnet'] ?? null });
          l[k] = o.id; delete l[k + 'Magnet'];
        }
      });
      o.combined = { op, originals: M.clone(objs), box: { x: box.x, y: box.y, w: box.w, h: box.h }, links };
      this.canvas().layers.forEach(l => { l.objects = l.objects.filter(x => !ids.has(x.id)); });
      layer.objects.splice(Math.min(at, layer.objects.length), 0, o);
      this.selection = [o.id];
      this.changed();
      return o.id;
    },
    // Puts the original shapes back, following any move or resize of the combined shape.
    restoreShapes(o = this.selectedObjects()[0]) {
      if (!o || !o.combined || this.isLocked(o)) return null;
      this.checkpoint();
      const comb = o.combined, b = comb.box, sx = o.w / (b.w || 1), sy = o.h / (b.h || 1);
      const layer = this.layerOf(o.id), at = layer.objects.indexOf(o), remap = {};
      const back = comb.originals.map(src => {
        const x = M.clone(src);
        if (this.find(x.id)) { remap[x.id] = M.uid(); x.id = remap[x.id]; } else remap[x.id] = x.id;
        x.x = o.x + (x.x - b.x) * sx; x.y = o.y + (x.y - b.y) * sy; x.w *= sx; x.h *= sy;
        if (x.group && !M.groupById(this.canvas(), x.group)) { if (o.group) x.group = o.group; else delete x.group; }
        return x;
      });
      comb.links.forEach(k => {
        const l = this.find(k.line);
        if (!l || l[k.key] !== o.id) return;
        l[k.key] = remap[k.id]; if (k.magnet != null) l[k.key + 'Magnet'] = k.magnet;
      });
      layer.objects.splice(at, 1, ...back);
      this.selection = back.map(x => x.id);
      this.changed();
      return this.selection;
    },
  });

  // Commands of operations on shapes (js/commands.js).
  const operands = (sel) => sel.length >= 2 && sel.every(o => Kinds.can(o, 'operand'));
  // why an operation is off (the note that was in the Group box of the inspector): in the tooltip of its tile
  const whyOff = (op) => () => { const st = App.shapeOpState(); return !st ? I18n.t('group.opsOnlyShapes') : st[op] && !st[op].ok ? st[op].reason || '' : ''; };
  for (const op of ['union', 'difference', 'intersection']) Commands.define('shape.' + op, { label: 'group.' + op, group: 'structure', applies: operands, whyOff: whyOff(op), enabled: () => !!App.shapeOpState()?.[op]?.ok, run: () => App.combineShapes(op) });
  Commands.define('shape.restore', { label: 'compound.restore', group: 'structure', applies: (sel) => sel.length === 1 && !!sel[0].combined, run: () => App.restoreShapes() });
  Commands.decorate('shape.union', { order: 30, important: true }).decorate('shape.intersection', { order: 31, important: true }).decorate('shape.difference', { order: 32, important: true }).decorate('shape.restore', { order: 33, important: true });
})();
