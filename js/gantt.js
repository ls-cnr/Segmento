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
  const DEFAULTS = { unit: 'day', unitWidth: 24, rowHeight: 28, stub: 12, nameWidth: 160, headerHeight: 26, startDate: '' };
  const KINDS = ['task', 'summary', 'milestone'];
  const isEl = (o) => !!o && o.type !== 'line' && !!o.gantt && typeof o.gantt === 'object';
  const kindOf = (o) => KINDS.includes(o.gantt.kind) ? o.gantt.kind : 'task';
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

  // Lays the rows out: places and sizes every element, writes the derived values of the summaries.
  function apply(layer) {
    const L = conf(layer), T = tree(layer), memo = new Map();
    const o0 = L.origin || { x: 0, y: 0 }, U = Math.max(2, +L.unitWidth || 24), R = Math.max(10, +L.rowHeight || 28);
    const x0 = o0.x + Math.max(0, +L.nameWidth || 0), y0 = o0.y + Math.max(0, +L.headerHeight || 0);
    let i = 0;
    for (const { o, hidden } of T.rows) {
      const k = kindOf(o), s = span(o, T, memo);
      if (k === 'summary') { o.gantt.start = s.start; o.gantt.duration = s.end - s.start; o.gantt.progress = s.progress; }
      if (k === 'milestone') o.gantt.duration = 0;
      if (hidden) { o.layoutHidden = true; continue; }
      delete o.layoutHidden;
      const top = y0 + i * R;
      if (k === 'milestone') { const d = Math.round(R * .6); o.shape = 'Diamond'; o.w = d; o.h = d; o.x = x0 + s.start * U - d / 2; o.y = top + (R - d) / 2; }
      else { const h = Math.round(R * (k === 'summary' ? .64 : .5)); o.w = Math.max(2, (s.end - s.start) * U); o.h = h; o.x = x0 + s.start * U; o.y = top + (R - h) / 2; }
      if (o.rotation) o.rotation = 0;
      o.layoutAt = { x: o.x, y: o.y };
      i++;
    }
    // a dependency with an end in a hidden row is hidden with it (phase 4 hooks them to the summary)
    for (const l of layer.objects) if (l.type === 'line') {
      const a = T.byId.get(l.from), b = T.byId.get(l.to);
      if ((a && a.layoutHidden) || (b && b.layoutHidden)) l.layoutHidden = true; else delete l.layoutHidden;
    }
    return true;
  }

  // What is drawn around the bars: the header, the column of the names, the grid. Rows: [{ o, depth, kind, y, collapsed, summary }].
  function grid(layer) {
    const L = conf(layer), T = tree(layer), memo = new Map();
    const o0 = L.origin || { x: 0, y: 0 }, U = Math.max(2, +L.unitWidth || 24), R = Math.max(10, +L.rowHeight || 28);
    const NW = Math.max(0, +L.nameWidth || 0), HH = Math.max(0, +L.headerHeight || 0);
    const rows = [];
    let end = 0;
    for (const { o, depth, hidden } of T.rows) {
      const s = span(o, T, memo); end = Math.max(end, s.end);
      if (hidden) continue;
      rows.push({ o, depth, kind: kindOf(o), y: o0.y + HH + rows.length * R, collapsed: kindOf(o) === 'summary' && !!o.gantt.collapsed, summary: kindOf(o) === 'summary' && (T.kids.get(o.id) || []).length > 0 });
    }
    const units = Math.max(10, end + 2);
    const x0 = o0.x, xt = o0.x + NW, y0 = o0.y, yh = o0.y + HH, y1 = yh + Math.max(1, rows.length) * R, x1 = xt + units * U;
    return { x0, xt, x1, y0, yh, y1, U, R, units, rows, unit: L.unit, startDate: L.startDate || '', labels: labels(L, U, units) };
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
  function bounds(layer) { const g = grid(layer); return { x: g.x0, y: g.y0, w: g.x1 - g.x0, h: g.y1 - g.y0 }; }

  window.Gantt = { DEFAULTS, KINDS, isEl, kindOf, tree, span, apply, grid, bounds };
})();
