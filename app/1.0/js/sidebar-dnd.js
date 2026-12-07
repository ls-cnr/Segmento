/* Copyright (C) 2026 Luca Sabatucci
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
// Dragging in the Layers tree moves whole units; diagram/group parts stay together.
(function () {
  'use strict';
  const A = () => window.App, M = window.Model;
  const ROW = '.canvas-row, .layer-row, .group-row, .obj-row';
  const MIME = 'application/x-segmento-sidebar';
  let drag = null;
  const canvas = id => A().doc.canvases.find(c => c.id === id);
  function describe(row) {
    const c = A().doc.canvases[+row.dataset.ci];
    if (!c) return null;
    if (row.classList.contains('canvas-row')) return { kind: 'area', canvas: c.id, id: c.id };
    if (row.dataset.layer) return { kind: 'layer', canvas: c.id, id: row.dataset.layer };
    const o = row.dataset.obj && c.layers.flatMap(l => l.objects).find(o => o.id === row.dataset.obj);
    const unit = o ? M.unitOf(c, o) : M.groupAncestry(c, row.dataset.group).at(-1);
    const objects = unit && M.unitObjects(c, unit), layer = objects?.length && c.layers.find(l => l.objects.includes(objects[0]));
    return layer ? { kind: 'object', canvas: c.id, layer: layer.id, id: unit } : null;
  }
  // A connection cannot resolve an object in another area. Freeze only the ends
  // crossing the transfer boundary; internal connections and group IDs survive.
  function migration(from, to, objects) {
    if (from === to) return () => {};
    const ids = new Set(objects.map(o => o.id));
    const gids = new Set(objects.flatMap(o => M.groupChain(from, o)));
    if ([...gids].some(id => M.groupObjects(from, id).some(o => !ids.has(o.id)))) return null;
    const find = id => from.layers.flatMap(l => l.objects).find(o => o.id === id);
    const detach = [];
    for (const l of from.layers.flatMap(l => l.objects).filter(o => o.type === 'line')) {
      let route;
      for (const [field, index] of [['from', 0], ['to', l.points.length - 1]]) {
        if (!l[field] || ids.has(l.id) === ids.has(l[field])) continue;
        route ||= M.routePoints(l, find);
        detach.push({ line: l, field, index, point: { ...(field === 'from' ? route[0] : route.at(-1)) } });
      }
    }
    return () => {
      for (const { line, field, index, point } of detach) {
        Object.assign(line.points[index], { x: point.x, y: point.y });
        line[field] = null; delete line[field + 'Magnet'];
      }
      const groups = (from.groups || []).filter(g => gids.has(g.id));
      from.groups = (from.groups || []).filter(g => !gids.has(g.id));
      to.groups = [...(to.groups || []), ...groups];
    };
  }
  function activate(to, layer, objects = []) {
    const app = A();
    app.focusGroup = null; app.selPoint = null; app.selVertex = null;
    app.switchCanvas(app.doc.canvases.indexOf(to));
    app.activeLayerId = layer.id; app.selection = objects.map(o => o.id);
    window.ModernUI?.resetSelectionView();
  }
  function plan(source, target, side) {
    const app = A(), from = canvas(source?.canvas), to = canvas(target?.canvas);
    if (!from || !to || source.doc !== app.doc) return null;
    if (source.kind === 'area') {
      if (target.kind !== 'area' || source.id === target.id) return null;
      const list = [...app.doc.canvases], active = app.canvas();
      list.splice(list.indexOf(from), 1); list.splice(list.indexOf(to) + (side === 'after' ? 1 : 0), 0, from);
      if (list.every((x, i) => x === app.doc.canvases[i])) return null;
      return () => { app.doc.canvases = list; app.ci = list.indexOf(active); };
    }
    if (source.kind === 'layer') {
      if (!['area', 'layer'].includes(target.kind)) return null;
      const layer = from.layers.find(l => l.id === source.id);
      if (!layer || layer.locked || source.id === target.id) return null;
      const list = to.layers.filter(l => l !== layer), next = target.kind === 'layer' && list.find(l => l.id === target.id);
      if (target.kind === 'layer' && !next) return null;
      list.splice(next ? list.indexOf(next) + (side === 'after' ? 1 : 0) : list.length, 0, layer);
      if (from === to && list.every((x, i) => x === from.layers[i])) return null;
      const transfer = migration(from, to, layer.objects); if (!transfer) return null;
      return () => {
        transfer();
        if (from !== to) {
          from.layers = from.layers.filter(l => l !== layer);
          if (!from.layers.length) from.layers.push(M.newLayer('Layer 1'));
        }
        to.layers = list;
        if (from !== to) activate(to, layer);
      };
    }
    if (source.kind !== 'object' || !['object', 'layer'].includes(target.kind)) return null;
    const units = source.ids || [source.id];
    const objects = [...new Set(units.flatMap(id => M.unitObjects(from, id)))], ids = new Set(objects.map(o => o.id));
    const sources = from.layers.filter(l => l.objects.some(o => ids.has(o.id)));
    const dst = to.layers.find(l => l.id === (target.kind === 'layer' ? target.id : target.layer));
    if (!objects.length || !sources.length || !dst || sources.some(l => l.locked) || dst.locked || objects.some(o => o.locked)) return null;
    // Level-wide automatic layouts have semantic membership: leave their nodes to the layout tools.
    if (sources.some(l => l.layout) || dst.layout || (target.kind === 'object' && units.includes(target.id))) return null;
    const rest = dst.objects.filter(o => !ids.has(o.id));
    let index = rest.length; // object list is rendered in reverse: dropping on a layer puts it in front
    if (target.kind === 'object') {
      const targets = M.unitObjects(to, target.id).filter(o => rest.includes(o));
      if (!targets.length) return null;
      const positions = targets.map(o => rest.indexOf(o));
      index = side === 'before' ? Math.max(...positions) + 1 : Math.min(...positions);
    }
    const moving = sources.flatMap(l => l.objects.filter(o => ids.has(o.id)));
    const transfer = migration(from, to, moving); if (!transfer) return null;
    rest.splice(index, 0, ...moving);
    if (sources.length === 1 && sources[0] === dst && rest.every((o, i) => o === dst.objects[i])) return null;
    return () => {
      transfer();
      for (const src of sources) if (src !== dst) src.objects = src.objects.filter(o => !ids.has(o.id));
      dst.objects = rest;
      activate(to, dst, moving);
    };
  }
  function clearMarks() { document.querySelectorAll('.tree-drop-before, .tree-drop-after, .tree-drop-into').forEach(el => el.classList.remove('tree-drop-before', 'tree-drop-after', 'tree-drop-into')); }
  function destination(e) {
    const row = e.target.closest(ROW), target = row && describe(row);
    if (!drag || !target) return null;
    const r = row.getBoundingClientRect(), side = e.clientY < r.top + r.height / 2 ? 'before' : 'after';
    const apply = plan(drag, target, side);
    return apply ? { row, target, side, apply } : null;
  }
  window.SidebarDnD = {
    init() {
      const body = document.querySelector('#sb-body');
      const sourceFor = row => {
        const source = describe(row); if (!source) return null;
        if (source.kind === 'object' && source.canvas === A().canvas().id) {
          const selected = A().selectedObjects(), c = A().canvas();
          if (selected.some(o => M.unitOf(c, o) === source.id)) source.ids = [...new Set(selected.map(o => M.unitOf(c, o)))];
        }
        return { ...source, doc: A().doc };
      };
      const finish = dest => {
        if (!dest) return;
        A().commitTextEdit(); A().checkpoint(); dest.apply();
        A().changed(); window.ModernUI?.refresh();
      };
      const mark = dest => {
        clearMarks(); if (!dest) return;
        dest.row.classList.add(drag.kind !== dest.target.kind ? 'tree-drop-into' : 'tree-drop-' + dest.side);
      };
      // Pointer dragging works consistently in WKWebView as well as browsers,
      // without depending on the operating system's native HTML drag session.
      let pointer = null, suppressClick = false;
      const cleanup = () => {
        if (pointer && body.hasPointerCapture(pointer.id)) body.releasePointerCapture(pointer.id);
        pointer = null; drag = null; clearMarks();
        body.querySelectorAll('.tree-dragging').forEach(el => el.classList.remove('tree-dragging'));
      };
      body.addEventListener('pointerdown', e => {
        suppressClick = false;
        const row = e.target.closest(ROW);
        if (e.button !== 0 || !row || e.target.closest('input,button,.layer-toggles') || window.ModernUI?.panelName !== 'layers') return;
        pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, row, active: false, source: sourceFor(row) };
        if (!pointer.source) pointer = null;
      });
      window.addEventListener('pointermove', e => {
        if (!pointer || e.pointerId !== pointer.id) return;
        if (!pointer.active) {
          if (Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) < 5) return;
          pointer.active = true; drag = pointer.source;
          pointer.row.classList.add('tree-dragging'); body.setPointerCapture(pointer.id);
        }
        e.preventDefault();
        const target = document.elementFromPoint(e.clientX, e.clientY);
        const dest = target && body.contains(target) ? destination({ target, clientY: e.clientY }) : null;
        mark(dest);
        const r = body.getBoundingClientRect();
        if (target && body.contains(target)) {
          if (e.clientY < r.top + 30) body.scrollTop -= 12;
          else if (e.clientY > r.bottom - 30) body.scrollTop += 12;
        }
      }, { passive: false });
      window.addEventListener('pointerup', e => {
        if (!pointer || e.pointerId !== pointer.id) return;
        if (pointer.active) {
          e.preventDefault(); suppressClick = true;
          const target = document.elementFromPoint(e.clientX, e.clientY);
          finish(target && body.contains(target) ? destination({ target, clientY: e.clientY }) : null);
        }
        cleanup();
      });
      body.addEventListener('click', e => { if (suppressClick) { suppressClick = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
      window.addEventListener('pointercancel', cleanup);
      window.addEventListener('keydown', e => { if (e.key === 'Escape' && pointer?.active) { e.preventDefault(); suppressClick = true; cleanup(); } });
      window.addEventListener('blur', cleanup);
      // Do not turn rename fields, disclosure controls or visibility toggles into drag handles.
      body.addEventListener('dragstart', e => {
        if (pointer) { e.preventDefault(); return; }
        const row = e.target.closest(ROW);
        if (!row || e.target.closest('input, button, .layer-toggles') || window.ModernUI?.panelName !== 'layers') { e.preventDefault(); return; }
        drag = sourceFor(row); if (!drag) { e.preventDefault(); return; }
        const { doc, ...source } = drag;
        e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData(MIME, JSON.stringify(source));
        e.dataTransfer.setData('text/plain', row.querySelector('.row-name')?.textContent || '');
        row.classList.add('tree-dragging');
      });
      body.addEventListener('dragover', e => {
        clearMarks(); const dest = destination(e); if (!dest) return;
        e.preventDefault(); e.dataTransfer.dropEffect = 'move';
        const into = drag.kind !== dest.target.kind;
        dest.row.classList.add(into ? 'tree-drop-into' : 'tree-drop-' + dest.side);
        const r = body.getBoundingClientRect();
        if (e.clientY < r.top + 30) body.scrollTop -= 12;
        else if (e.clientY > r.bottom - 30) body.scrollTop += 12;
      });
      body.addEventListener('drop', e => {
        const dest = destination(e); clearMarks();
        if (!dest) return;
        e.preventDefault(); e.stopPropagation();
        finish(dest); drag = null;
      });
      body.addEventListener('dragend', () => { drag = null; clearMarks(); body.querySelectorAll('.tree-dragging').forEach(el => el.classList.remove('tree-dragging')); });
    },
  };
})();
