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

/* Segmento — the Gantt diagram (layout.type "gantt", docs/ANALISI_GANTT.md). Its elements are the shapes of the complex
 * object with a `gantt` record { kind: task | summary | milestone, start, duration, progress, order, parent, collapsed }:
 * start and duration are whole units from the start of the project (0); the end is never stored, always start +
 * duration. One row per element, in the order of the tree (a summary, then its children by `order`); a collapsed
 * summary hides the rows below it. A summary's start, duration and progress follow from its children. On the left, a
 * column with the names (the elements' texts), indented by level; above, a header with the units (0, 1, 2…) or, with a
 * start date, the dates. */
(function () {
  'use strict';
  const DEFAULTS = { unit: 'day', unitWidth: 24, rowHeight: 28, stub: 12, nameWidth: 160, headerHeight: 26, startDate: '',
    resources: false, resourceWidth: 120, barLabels: false, majorOn: false, major: '' };
  // The periods a darker line can mark, for each unit (the first is the default)
  const MAJORS = { day: ['week', 'month', 'quarter', 'year'], week: ['month', 'quarter', 'year'], month: ['quarter', 'year'] };
  // The columns on the left: the names (none when they are written in the bars), then the resources (optional)
  const cols = (L) => {
    // with the names in the bars, a narrow strip keeps the triangles of the summaries inside the frame
    const NW = L.barLabels ? 18 : Math.max(0, +L.nameWidth || 0), RW = L.resources ? Math.max(0, +L.resourceWidth || 0) : 0;
    return { NW, RW, left: NW + RW };
  };
  const KINDS = ['task', 'summary', 'milestone'];
  const isEl = (o) => !!o && o.type !== 'line' && !!o.gantt && typeof o.gantt === 'object';
  const kindOf = (o) => KINDS.includes(o.gantt.kind) ? o.gantt.kind : 'task';
  const DEPS = ['FS', 'SS', 'FF', 'SF'];
  const int = (v, d = 0) => Number.isFinite(+v) ? Math.round(+v) : d;
  const conf = (layer) => ({ ...DEFAULTS, ...(layer.layout || {}) });

  // The elements in row order: { rows: [{ o, depth, hidden }], byId, kids, parentOf }. A parent that is missing, is not
  // a summary or would make a loop is ignored (the element is a root).
  function tree(layer) {
    const els = layer.objects.filter(isEl), byId = new Map(els.map(o => [o.id, o])), index = new Map(els.map((o, i) => [o.id, i]));
    const parentOf = new Map();
    for (const o of els) {
      const p = byId.get(o.gantt.parent);
      if (!p || p === o || kindOf(p) !== 'summary') continue;
      let up = p, loop = false; for (let n = 0; up && n < els.length; n++) { if (up === o) { loop = true; break; } up = byId.get(parentOf.get(up.id)); }
      if (!loop) parentOf.set(o.id, p.id);
    }
    const kids = new Map(), roots = [];
    for (const o of els) { const p = parentOf.get(o.id); if (p) { if (!kids.has(p)) kids.set(p, []); kids.get(p).push(o); } else roots.push(o); }
    const sort = (a) => a.sort((x, y) => int(x.gantt.order, index.get(x.id)) - int(y.gantt.order, index.get(y.id)) || index.get(x.id) - index.get(y.id));
    const rows = [];
    const walk = (list, depth, hidden) => { for (const o of sort(list)) { rows.push({ o, depth, hidden }); walk(kids.get(o.id) || [], depth + 1, hidden || (kindOf(o) === 'summary' && !!o.gantt.collapsed)); } };
    walk(roots, 0, false);
    return { rows, byId, kids, parentOf };
  }
  // Start, end and progress of an element; a summary's from its children (an empty summary keeps its own).
  function span(o, T, memo = new Map()) {
    if (memo.has(o.id)) return memo.get(o.id);
    const k = kindOf(o), g = o.gantt, kids = T.kids.get(o.id) || [];
    let r;
    if (k === 'summary' && kids.length) {
      memo.set(o.id, { start: 0, end: 0, progress: 0 }); // a guard
      const s = kids.map(c => span(c, T, memo)), start = Math.min(...s.map(x => x.start)), end = Math.max(...s.map(x => x.end));
      const w = s.map(x => x.end - x.start), tot = w.reduce((a, b) => a + b, 0);
      r = { start, end, progress: tot ? Math.round(s.reduce((a, x, i) => a + x.progress * w[i], 0) / tot) : 0 };
    } else {
      const start = Math.max(0, int(g.start)), dur = k === 'milestone' ? 0 : Math.max(k === 'task' ? 1 : 0, int(g.duration, 1));
      r = { start, end: start + dur, progress: k === 'task' ? Math.max(0, Math.min(100, int(g.progress))) : 0 };
    }
    memo.set(o.id, r); return r;
  }

  // What the user did by hand since the last layout becomes data (the layout then puts everything back on the grid):
  // a bar moved along the time changes its start (a summary moves what it contains), a task stretched changes its
  // start and duration, an element moved to another row changes its order and its summary.
  function readBack(layer, L, T) {
    const o0 = L.origin || { x: 0, y: 0 }, U = Math.max(2, +L.unitWidth || 24), R = Math.max(10, +L.rowHeight || 28);
    const xt = o0.x + cols(L).left;
    const els = [...T.byId.values()].filter(o => o.layoutAt && !o.layoutHidden);
    const dx = (o) => o.x - o.layoutAt.x, dy = (o) => o.y - o.layoutAt.y;
    const sized = (o) => o.layoutAt.w !== undefined && Math.abs(o.w - o.layoutAt.w) > .5;
    const movedX = (o) => Math.abs(dx(o)) > .5, movedY = (o) => Math.abs(dy(o)) > .5;
    const under = (s) => { const out = []; const go = (id) => (T.kids.get(id) || []).forEach(c => { out.push(c); go(c.id); }); go(s.id); return out; };
    let changed = false;
    // along the time
    for (const o of els) {
      const k = kindOf(o), g = o.gantt;
      if (k === 'task' && sized(o)) {
        const s = Math.max(0, Math.round((o.x - xt) / U)), e = Math.round((o.x + o.w - xt) / U);
        g.start = s; g.duration = Math.max(1, e - s); changed = true;
      } else if (k === 'milestone' && movedX(o)) { g.start = Math.max(0, Math.round((o.x + o.w / 2 - xt) / U)); changed = true; }
      else if (k === 'task' && movedX(o)) { g.start = Math.max(0, int(g.start) + Math.round(dx(o) / U)); changed = true; }
      else if (k === 'summary' && movedX(o)) { // in a block: what was not dragged with it follows
        const rest = under(o).filter(c => kindOf(c) !== 'summary' && !(c.layoutAt && movedX(c)));
        let du = Math.round(dx(o) / U);
        if (rest.length) du = Math.max(du, -Math.min(...rest.map(c => int(c.gantt.start))));
        rest.forEach(c => { c.gantt.start = int(c.gantt.start) + du; });
        changed = true;
      }
    }
    // to another row: the first element moved up or down whose summary was not moved with it
    const vis = T.rows.filter(r => !r.hidden).map(r => r.o);
    const root = els.find(o => movedY(o) && Math.abs(dy(o)) >= R / 2 && !(T.parentOf.get(o.id) && (() => { const p = T.byId.get(T.parentOf.get(o.id)); return p.layoutAt && movedY(p); })()));
    if (root) {
      const sub = new Set([root.id, ...under(root).map(c => c.id)]);
      const i = vis.indexOf(root), rest = vis.filter(o => !sub.has(o.id));
      const p = Math.max(0, Math.min(rest.length, i + Math.round(dy(root) / R)));
      const prev = rest[p - 1], next = rest[p];
      let parent = null, after = null; // the new summary, and the sibling it comes after
      if (prev && kindOf(prev) === 'summary' && !prev.gantt.collapsed) parent = prev.id;
      else if (prev) { parent = T.parentOf.get(prev.id) || null; after = prev.id; }
      else if (next) parent = T.parentOf.get(next.id) || null;
      const oldParent = T.parentOf.get(root.id) || null;
      const sibs = (pid) => (pid ? T.kids.get(pid) || [] : [...T.byId.values()].filter(o => !T.parentOf.get(o.id))).filter(o => o !== root);
      const order = (list) => list.forEach((o, n) => { o.gantt.order = n; });
      const ordered = (pid) => { const list = sibs(pid); return T.rows.map(r => r.o).filter(o => list.includes(o)); }; // as the rows are now
      const list = ordered(parent), at = after ? list.findIndex(o => o.id === after) + 1 : 0;
      list.splice(at, 0, root); order(list);
      if (oldParent !== parent) order(ordered(oldParent));
      if (parent) root.gantt.parent = parent; else delete root.gantt.parent;
      changed = true;
    }
    return changed;
  }

  // Lays the rows out: places and sizes every element, writes the derived values of the summaries.
  // The data of an element as the Gantt uses it: a known kind, whole numbers not below 0, a task at least 1 long,
  // a milestone 0, progress 0–100 (a file may say otherwise: it is put right at the first layout)
  function tidy(o) {
    const g = o.gantt, k = kindOf(o);
    if (g.kind !== k) g.kind = k;
    g.start = Math.max(0, int(g.start)); g.order = int(g.order);
    g.duration = k === 'milestone' ? 0 : Math.max(k === 'task' ? 1 : 0, int(g.duration, 1));
    g.progress = Math.max(0, Math.min(100, int(g.progress)));
    if (g.parent !== undefined && typeof g.parent !== 'string') delete g.parent;
    if (g.collapsed !== undefined && g.collapsed !== true) delete g.collapsed;
    if (g.resources !== undefined) { const r = Array.isArray(g.resources) ? [...new Set(g.resources.map(x => String(x).trim()).filter(Boolean))] : []; if (r.length) g.resources = r; else delete g.resources; }
  }
  function apply(layer) {
    const L = conf(layer);
    layer.objects.filter(isEl).forEach(tidy);
    let T = tree(layer);
    if (readBack(layer, L, T)) T = tree(layer);
    const memo = new Map();
    const o0 = L.origin || { x: 0, y: 0 }, U = Math.max(2, +L.unitWidth || 24), R = Math.max(10, +L.rowHeight || 28);
    const x0 = o0.x + cols(L).left, y0 = o0.y + Math.max(0, +L.headerHeight || 0);
    let i = 0;
    for (const { o, hidden } of T.rows) {
      const k = kindOf(o), s = span(o, T, memo);
      if (k === 'summary') { o.gantt.start = s.start; o.gantt.duration = s.end - s.start; o.gantt.progress = s.progress; }
      if (k === 'milestone') o.gantt.duration = 0;
      if (hidden) {
        o.layoutHidden = true; delete o.layoutAt;
        let up = T.byId.get(T.parentOf.get(o.id)); while (up && up.layoutHidden) up = T.byId.get(T.parentOf.get(up.id));
        if (up) Object.assign(o, { x: up.x, y: up.y, w: up.w, h: up.h });
        continue;
      }
      delete o.layoutHidden;
      const top = y0 + i * R;
      if (k === 'milestone') { const d = Math.round(R * .6); o.shape = 'Diamond'; o.w = d; o.h = d; o.x = x0 + s.start * U - d / 2; o.y = top + (R - d) / 2; }
      else { const h = Math.round(R * (k === 'summary' ? .64 : .5)); o.w = Math.max(2, (s.end - s.start) * U); o.h = h; o.x = x0 + s.start * U; o.y = top + (R - h) / 2; }
      if (o.rotation) o.rotation = 0;
      o.layoutAt = { x: o.x, y: o.y, w: o.w, h: o.h };
      i++;
    }
    // the dependencies: a line between two elements
    const S = Math.max(0, +L.stub || 12);
    for (const l of layer.objects) if (l.type === 'line') {
      const a = T.byId.get(l.from), b = T.byId.get(l.to);
      if (!depOf(l, T)) { delete l.ganttDep; continue; }
      // an end in a closed summary: the dependency goes to the summary's edges; inside one summary it is hidden
      const shown = (o) => { while (o && o.layoutHidden) o = T.byId.get(T.parentOf.get(o.id)); return o; };
      const va = shown(a), vb = shown(b);
      if (!va || !vb || va === vb) { l.layoutHidden = true; continue; }
      delete l.layoutHidden;
      route(l, va, vb, S, R);
    }
    return true;
  }

  // A line is a dependency when it joins two different elements of the Gantt; its kind (FS by default) decides its look.
  function depOf(l, T) {
    const a = T.byId.get(l.from), b = T.byId.get(l.to);
    if (!a || !b || a === b) return null;
    if (!DEPS.includes(l.ganttDep)) l.ganttDep = 'FS';
    return l.ganttDep;
  }
  // The orthogonal path of a dependency from A (predecessor) to B (successor). It leaves A and enters B horizontally,
  // with a straight stretch of S before the first and after the last bend. FS from the right of A to the left of B
  // (a "Z", five segments when B starts before A ends, passing halfway between the two rows), SS on the left
  // (a "C"), FF on the right (a reversed "C"), SF from the left of A to the right of B.
  function route(l, a, b, S, R) {
    const k = l.ganttDep, outR = k === 'FS' || k === 'FF', inL = k === 'FS' || k === 'SS';
    const pa = { x: outR ? a.x + a.w : a.x, y: a.y + a.h / 2 }, pb = { x: inL ? b.x : b.x + b.w, y: b.y + b.h / 2 };
    const ya = pa.y, yb = pb.y, mid = ya + (yb >= ya ? 1 : -1) * R / 2; // the line between the row of A and the next one towards B
    let pts;
    if (k === 'SS') { const m = Math.min(pa.x, pb.x) - S; pts = [{ x: m, y: ya }, { x: m, y: yb }]; }
    else if (k === 'FF') { const m = Math.max(pa.x, pb.x) + S; pts = [{ x: m, y: ya }, { x: m, y: yb }]; }
    else {
      const dir = k === 'FS' ? 1 : -1, ax = pa.x + dir * S, bx = pb.x - dir * S; // the ends of the two stubs
      if (Math.abs(ya - yb) < .5 && dir * (pb.x - pa.x) > 0) pts = []; // same row, in the right order: straight
      else if (dir * (bx - ax) >= 0) pts = [{ x: ax, y: ya }, { x: ax, y: yb }]; // room for the stubs: three segments
      else pts = [{ x: ax, y: ya }, { x: ax, y: mid }, { x: bx, y: mid }, { x: bx, y: yb }]; // B before the end of A: five
    }
    l.points = [pa, ...pts, pb];
    l.fromPort = { fx: outR ? 1 : 0, fy: .5 }; l.toPort = { fx: inL ? 0 : 1, fy: .5 };
    l.lineType = 'straight'; l.head = 'filledArrow'; l.tail = 'none';
  }

  // What is drawn around the bars: the header, the column of the names, the grid. Rows: [{ o, depth, kind, y, collapsed, summary }].
  function grid(layer) {
    const L = conf(layer), T = tree(layer), memo = new Map();
    const o0 = L.origin || { x: 0, y: 0 }, U = Math.max(2, +L.unitWidth || 24), R = Math.max(10, +L.rowHeight || 28);
    const { NW, left } = cols(L), HH = Math.max(0, +L.headerHeight || 0);
    const rows = [];
    let end = 0;
    for (const { o, depth, hidden } of T.rows) {
      const s = span(o, T, memo); end = Math.max(end, s.end);
      if (hidden) continue;
      rows.push({ o, depth, kind: kindOf(o), y: o0.y + HH + rows.length * R, collapsed: kindOf(o) === 'summary' && !!o.gantt.collapsed, summary: kindOf(o) === 'summary' && (T.kids.get(o.id) || []).length > 0 });
    }
    const units = Math.max(10, end + 2);
    const x0 = o0.x, xn = o0.x + NW, xt = o0.x + left, y0 = o0.y, yh = o0.y + HH, y1 = yh + Math.max(1, rows.length) * R, x1 = xt + units * U;
    return { x0, xn, xt, x1, y0, yh, y1, U, R, units, rows, unit: L.unit, startDate: L.startDate || '', labels: labels(L, U, units),
      names: NW > 0 && !L.barLabels, resources: !!L.resources && left > NW, barLabels: !!L.barLabels, majors: L.majorOn ? majors(L, units) : [] };
  }
  // The period a darker line marks: one of MAJORS[unit]
  const majorOf = (L) => { const m = MAJORS[L.unit] || MAJORS.day; return m.includes(L.major) ? L.major : m[0]; };
  // Where a period starts (k > 0): with a start date at the real calendar (weeks on Monday), without at fixed lengths
  function majors(L, units) {
    const P = majorOf(L), d0 = /^\d{4}-\d{2}-\d{2}$/.test(L.startDate || '') ? new Date(L.startDate + 'T00:00:00Z') : null, out = [];
    if (d0 && !isNaN(d0)) {
      const at = (k) => { const d = new Date(d0); if (L.unit === 'month') d.setUTCMonth(d.getUTCMonth() + k); else d.setUTCDate(d.getUTCDate() + k * (L.unit === 'week' ? 7 : 1)); return d; };
      const key = (d) => P === 'year' ? d.getUTCFullYear() : P === 'quarter' ? d.getUTCFullYear() * 4 + Math.floor(d.getUTCMonth() / 3) : P === 'month' ? d.getUTCFullYear() * 12 + d.getUTCMonth()
        : Math.floor((d.getTime() / 864e5 + 3) / 7); // weeks from Monday
      for (let k = 1; k < units; k++) if (key(at(k)) !== key(at(k - 1))) out.push(k);
      return out;
    }
    const len = { day: { week: 7, month: 30, quarter: 91, year: 365 }, week: { month: 4, quarter: 13, year: 52 }, month: { quarter: 3, year: 12 } }[L.unit || 'day'][P];
    for (let k = len; k < units; k += len) out.push(k);
    return out;
  }
  // The labels of the header: every k units, so that they do not touch. Relative (0, 1, 2…) or, with a start date, dates.
  function labels(L, U, units) {
    const d0 = /^\d{4}-\d{2}-\d{2}$/.test(L.startDate || '') ? new Date(L.startDate + 'T00:00:00Z') : null;
    const text = (k) => {
      if (!d0 || isNaN(d0)) return String(k);
      const d = new Date(d0);
      if (L.unit === 'month') { d.setUTCMonth(d.getUTCMonth() + k); return `${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`; }
      d.setUTCDate(d.getUTCDate() + k * (L.unit === 'week' ? 7 : 1));
      return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    };
    const wide = Math.max(...[0, units].map(k => text(k).length)) * 6.2 + 8;
    const step = Math.max(1, Math.ceil(wide / U));
    const out = []; for (let k = 0; k < units; k += step) out.push({ k, text: text(k) });
    return out;
  }
  // Dragging elements of a Gantt: the steps (one unit across, one row down) and what moves with them (what a summary
  // contains). null when the objects are not all elements of one Gantt.
  function dragOf(objs, layerOf) {
    if (!objs.length || !objs.every(isEl)) return null;
    const layer = layerOf(objs[0]); if (!layer || !layer.layout || layer.layout.type !== 'gantt' || objs.some(o => layerOf(o) !== layer)) return null;
    const L = conf(layer), T = tree(layer), more = [];
    const go = (id) => (T.kids.get(id) || []).forEach(c => { if (!objs.includes(c) && !more.includes(c)) more.push(c); go(c.id); });
    objs.filter(o => kindOf(o) === 'summary').forEach(o => go(o.id));
    return { U: Math.max(2, +L.unitWidth || 24), R: Math.max(10, +L.rowHeight || 28), more };
  }
  // Resizing a task: its ends stay on the units (at least one unit long).
  function snapOf(o, layer) {
    if (!isEl(o) || !layer || !layer.layout || layer.layout.type !== 'gantt') return null;
    const L = conf(layer), U = Math.max(2, +L.unitWidth || 24), xt = (L.origin || { x: 0 }).x + cols(L).left;
    return { U, x: (v) => xt + Math.max(0, Math.round((v - xt) / U)) * U };
  }
  // Where a new element goes: { parent, order, start }. After the selected element, in its summary, starting where it
  // ends; inside a selected summary, at the end of it; with nothing selected, at the end of the Gantt.
  function placeNew(layer, sel) {
    const T = tree(layer), memo = new Map(), at = sel && T.byId.get(sel.id);
    const sibs = (pid) => (pid ? T.kids.get(pid) || [] : [...T.byId.values()].filter(o => !T.parentOf.get(o.id)));
    const shift = (pid, from) => sibs(pid).forEach(o => { if (int(o.gantt.order) >= from) o.gantt.order = int(o.gantt.order) + 1; });
    if (at && kindOf(at) === 'summary' && !at.gantt.collapsed) {
      const kids = sibs(at.id), sp = span(at, T, memo);
      return { parent: at.id, order: kids.length ? Math.max(...kids.map(o => int(o.gantt.order))) + 1 : 0, start: kids.length ? sp.end : sp.start };
    }
    if (at) {
      const pid = T.parentOf.get(at.id) || null, order = int(at.gantt.order) + 1; shift(pid, order);
      return { parent: pid, order, start: span(at, T, memo).end };
    }
    const roots = sibs(null);
    return { parent: null, order: roots.length ? Math.max(...roots.map(o => int(o.gantt.order))) + 1 : 0, start: 0 };
  }
  // The cell of the name of an element in the column of the names (where its name is edited), or null
  function nameBox(o, layer) {
    if (!isEl(o) || !layer || !layer.layout || layer.layout.type !== 'gantt') return null;
    const g = grid(layer), r = g.rows.find(r => r.o === o); if (!r || !g.names) return null; // with the names in the bars: edited on the bar
    const x = g.x0 + 8 + r.depth * 14 + 12;
    return { x, y: r.y, w: Math.max(40, g.xn - x - 4), h: g.R };
  }
  // Every resource named in the Gantt, sorted
  const allResources = (layer) => [...new Set(layer.objects.filter(o => isEl(o) && kindOf(o) === 'task').flatMap(o => Array.isArray(o.gantt.resources) ? o.gantt.resources : []))].sort((a, b) => a.localeCompare(b));
  function bounds(layer) { const g = grid(layer); return { x: g.x0, y: g.y0, w: g.x1 - g.x0, h: g.y1 - g.y0 }; }

  window.Gantt = { DEFAULTS, MAJORS, majorOf, nameBox, allResources, DEPS, depOf, placeNew, isEl, kindOf, tree, span, apply, grid, bounds, dragOf, snapOf, readBack };
})();
