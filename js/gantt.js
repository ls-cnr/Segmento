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
  const DEFAULTS = { unit: 'day', unitWidth: 24, rowHeight: 28, stub: 12, nameWidth: 160, headerHeight: 22, startDate: '',
    nameCol: true, resources: false, resourceWidth: 120, dates: false, percent: false, barLabels: false, majorOn: false, major: '', totalUnits: 0 };
  // The header: a row with the periods (weeks, months, years) above the row with the units
  const TOP = 18, headH = (L) => TOP + Math.max(0, +L.headerHeight || 0);
  // The widths of the fixed columns
  const COLW = { start: 66, due: 66, dur: 56, pct: 44 };
  // The periods a darker line can mark, for each unit (the first is the default)
  const MAJORS = { day: ['week', 'month', 'quarter', 'year'], week: ['month', 'quarter', 'year'], month: ['quarter', 'year'] };
  // The columns on the left, each optional: the names, the resources, start · due · duration, the % complete
  const cols = (L) => {
    const list = []; let x = 0;
    const add = (key, w) => { if (w > 0) { list.push({ key, x, w }); x += w; } };
    if (L.nameCol !== false) add('name', Math.max(0, +L.nameWidth || 0));
    if (L.resources) add('res', Math.max(0, +L.resourceWidth || 0));
    if (L.dates) { add('start', COLW.start); add('due', COLW.due); add('dur', COLW.dur); }
    if (L.percent) add('pct', COLW.pct);
    return { list, left: x };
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
    const x0 = o0.x + cols(L).left, y0 = o0.y + headH(L);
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
    const C = cols(L), left = C.left, HH = headH(L);
    const rows = [];
    let end = 0;
    for (const { o, depth, hidden } of T.rows) {
      const s = span(o, T, memo); end = Math.max(end, s.end);
      if (hidden) continue;
      rows.push({ o, depth, kind: kindOf(o), y: o0.y + HH + rows.length * R, collapsed: kindOf(o) === 'summary' && !!o.gantt.collapsed, summary: kindOf(o) === 'summary' && (T.kids.get(o.id) || []).length > 0 });
    }
    // the length of the project, when set, makes the grid at least that long
    const units = Math.max(10, end + 2, Math.max(0, int(L.totalUnits)));
    const columns = C.list.map(c => ({ ...c, x: o0.x + c.x })), nm = columns.find(c => c.key === 'name');
    const x0 = o0.x, xn = nm ? nm.x + nm.w : o0.x, xt = o0.x + left, y0 = o0.y, ym = o0.y + TOP, yh = o0.y + HH, y1 = yh + Math.max(1, rows.length) * R, x1 = xt + units * U;
    return { x0, xn, xt, x1, y0, ym, yh, y1, U, R, units, rows, columns, unit: L.unit, startDate: L.startDate || '', labels: labels(L, U, units),
      groups: groups(L, units), weekend: weekend(L, units), names: !!nm, resources: columns.some(c => c.key === 'res'), barLabels: !!L.barLabels,
      majors: L.majorOn ? majors(L, units) : [], conf: L };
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
  const lang = () => (window.I18n && I18n.lang) || 'en';
  const fmt = (o) => new Intl.DateTimeFormat(lang(), { timeZone: 'UTC', ...o });
  const date0 = (L) => { const d = /^\d{4}-\d{2}-\d{2}$/.test(L.startDate || '') ? new Date(L.startDate + 'T00:00:00Z') : null; return d && !isNaN(d) ? d : null; };
  // The date of unit k
  function dateAt(L, d0, k) {
    const d = new Date(d0);
    if (L.unit === 'month') d.setUTCMonth(d.getUTCMonth() + k); else d.setUTCDate(d.getUTCDate() + k * (L.unit === 'week' ? 7 : 1));
    return d;
  }
  // A unit as a date (with a start date) or as its number, counted from 1: what the Start and Due columns show.
  // end: k is where an element ends (its last unit is k, counted from 1)
  function unitText(L, k, end) {
    const d0 = date0(L); if (!d0) return String(end ? Math.max(1, k) : k + 1);
    const d = dateAt(L, d0, k), p = (n) => String(n).padStart(2, '0');
    return L.unit === 'month' ? `${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}` : `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${String(d.getUTCFullYear()).slice(2)}`;
  }
  // What a column shows for an element (the Excel export writes the same)
  function cellText(key, o, L) {
    const g = o.gantt, k = kindOf(o);
    if (key === 'name') return String(o.text || '').split('\n')[0];
    if (key === 'res') return k === 'task' && Array.isArray(g.resources) ? g.resources.join(', ') : '';
    if (key === 'start') return unitText(L, g.start);
    if (key === 'due') return k === 'milestone' ? unitText(L, g.start) : unitText(L, g.start + g.duration, true);
    if (key === 'dur') return String(g.duration);
    if (key === 'pct') return k === 'milestone' ? '' : `${g.progress}%`;
    return '';
  }
  // The periods of the row above the units: weeks for days, months for weeks, years for months. With a start date they
  // follow the calendar (weeks from Monday), without they are 7 days, 4 weeks, 12 months. [{ k0, k1, text }]
  function groups(L, units) {
    const P = { day: 'week', week: 'month', month: 'year' }[L.unit] || 'week', d0 = date0(L), out = [];
    if (d0) {
      const key = (d) => P === 'year' ? d.getUTCFullYear() : P === 'month' ? d.getUTCFullYear() * 12 + d.getUTCMonth() : Math.floor((d.getTime() / 864e5 + 3) / 7);
      let k0 = 0, n = 1;
      for (let k = 1; k <= units; k++) {
        if (k < units && key(dateAt(L, d0, k)) === key(dateAt(L, d0, k - 1))) continue;
        const d = dateAt(L, d0, k0);
        const text = P === 'year' ? String(d.getUTCFullYear()) : P === 'month' ? fmt({ month: 'short', year: 'numeric' }).format(d)
          : `${I18n.t('gantt.group.week', { n })} · ${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
        out.push({ k0, k1: k, text }); k0 = k; n++;
      }
      return out;
    }
    const len = { week: 7, month: 4, year: 12 }[P];
    for (let k0 = 0, n = 1; k0 < units; k0 += len, n++) out.push({ k0, k1: Math.min(units, k0 + len), text: I18n.t('gantt.group.' + P, { n }) });
    return out;
  }
  // Saturdays and Sundays, for days with a start date
  function weekend(L, units) {
    const d0 = date0(L); if (!d0 || L.unit !== 'day') return [];
    const out = []; for (let k = 0; k < units; k++) { const w = dateAt(L, d0, k).getUTCDay(); if (w === 0 || w === 6) out.push(k); }
    return out;
  }
  function labels(L, U, units) {
    const d0 = /^\d{4}-\d{2}-\d{2}$/.test(L.startDate || '') ? new Date(L.startDate + 'T00:00:00Z') : null;
    const text = (k) => {
      if (!d0 || isNaN(d0)) return String(k + 1); // the first unit is 1
      const d = dateAt(L, d0, k);
      if (L.unit === 'month') return fmt({ month: 'short' }).format(d); // the year is in the row above
      if (L.unit === 'week') return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      return fmt({ weekday: 'narrow' }).format(d).toUpperCase(); // the week is in the row above
    };
    const wide = Math.max(...[0, Math.max(0, units - 1)].map(k => text(k).length)) * 6.2 + 6;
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
    const c = g.columns.find(c => c.key === 'name'), x = c.x + 8 + r.depth * 14;
    return { x, y: r.y, w: Math.max(40, c.x + c.w - x - 4), h: g.R };
  }
  // Every resource named in the Gantt, sorted
  const allResources = (layer) => [...new Set(layer.objects.filter(o => isEl(o) && kindOf(o) === 'task').flatMap(o => Array.isArray(o.gantt.resources) ? o.gantt.resources : []))].sort((a, b) => a.localeCompare(b));
  // What is drawn behind the bars: { rects, lines, texts }. A text has a box (x, y, w, h), an alignment and a font; the
  // texts of a column carry its key (col) and, for the names, the element (id). The screen (js/render.js), Convert to
  // Drawing and .graffle (App.ganttAsShapes) draw this same picture.
  function picture(layer) {
    const g = grid(layer), L = g.conf, rects = [], lines = [], texts = [];
    const line = '#d5d9e1', soft = '#eceef3', small = { family: 'Helvetica', size: 10, color: '#4a5568' };
    const R = (x, y, w, h, fill, stroke, cls) => rects.push({ x, y, w, h, fill, stroke, cls });
    const Ln = (x1, y1, x2, y2, color, width = 1, cls) => lines.push({ x1, y1, x2, y2, color, width, cls });
    const T = (x, y, w, h, text, font, align = 'left', more) => texts.push({ x, y, w, h, text, font: { ...small, ...font }, align, ...more });
    R(g.x0, g.y0, g.x1 - g.x0, g.y1 - g.y0, '#ffffff', line, 'gantt-frame');
    R(g.x0, g.y0, g.x1 - g.x0, g.yh - g.y0, '#f4f6fa', line, 'gantt-header');
    for (const k of g.weekend) R(g.xt + k * g.U, g.ym, g.U, g.y1 - g.ym, '#f1f2f5', 'none', 'gantt-weekend');
    for (let k = 1; k < g.units; k++) Ln(g.xt + k * g.U, g.yh, g.xt + k * g.U, g.y1, soft);
    g.rows.forEach((r, i) => { if (i) Ln(g.x0, r.y, g.x1, r.y, soft); });
    // the two rows of the header: the periods, then the units
    Ln(g.xt, g.ym, g.x1, g.ym, line);
    for (const p of g.groups) {
      if (p.k0) Ln(g.xt + p.k0 * g.U, g.y0, g.xt + p.k0 * g.U, g.ym, line);
      T(g.xt + p.k0 * g.U + 4, g.y0, Math.max(8, (p.k1 - p.k0) * g.U - 6), g.ym - g.y0, p.text, { bold: true }, 'left', { cls: 'gantt-group' });
    }
    const step = g.labels.length > 1 ? g.labels[1].k - g.labels[0].k : 1;
    for (const t of g.labels) {
      Ln(g.xt + t.k * g.U, g.yh - 4, g.xt + t.k * g.U, g.yh, '#9aa3b2');
      T(g.xt + t.k * g.U + (step > 1 ? 3 : 0), g.ym, step > 1 ? step * g.U - 3 : g.U, g.yh - g.ym, t.text, {}, step > 1 ? 'left' : 'center', { cls: 'gantt-tick' });
    }
    for (const k of g.majors) Ln(g.xt + k * g.U, g.y0, g.xt + k * g.U, g.y1, '#7d8596', 1.2, 'gantt-major');
    // the columns on the left
    const titles = { name: 'gantt.nameColumn', res: 'gantt.resourceColumn', start: 'gantt.col.start', due: 'gantt.col.due', dur: 'gantt.col.dur', pct: 'gantt.col.pct' };
    const centered = (key) => ['start', 'due', 'dur', 'pct'].includes(key);
    for (const c of g.columns) {
      Ln(c.x + c.w, g.y0, c.x + c.w, g.y1, line);
      // the title; the duration has its unit below, in the row of the units
      if (c.key === 'dur') {
        T(c.x + 4, g.y0, c.w - 8, g.ym - g.y0, I18n.t('gantt.col.durShort'), { bold: true }, 'center', { cls: 'gantt-col-title', col: c.key });
        T(c.x + 4, g.ym, c.w - 8, g.yh - g.ym, I18n.t('gantt.unitShort.' + (L.unit || 'day')), {}, 'center', { cls: 'gantt-col-unit', col: c.key });
      } else T(c.x + (centered(c.key) ? 4 : 6), g.y0, c.w - (centered(c.key) ? 8 : 10), g.yh - g.y0, I18n.t(c.key === 'pct' ? 'gantt.col.pctShort' : titles[c.key]), { bold: true }, centered(c.key) ? 'center' : 'left', { cls: 'gantt-col-title', col: c.key });
      for (const r of g.rows) {
        const f = r.o.font || {}, size = Math.min(+f.size || 12, g.R * .6), text = cellText(c.key, r.o, L);
        if (!text) continue;
        if (c.key === 'name') {
          const x = c.x + 8 + r.depth * 14;
          T(x, r.y, Math.max(10, c.x + c.w - x - 4), g.R, text, { family: f.family || 'Helvetica', size, color: f.color || '#1d1d1f', bold: r.kind === 'summary' || !!f.bold, italic: !!f.italic }, 'left', { cls: 'gantt-name', col: c.key, id: r.o.id });
        } else T(c.x + 4, r.y, c.w - 8, g.R, text, { size: Math.min(size, 11), bold: r.kind === 'summary' }, centered(c.key) ? 'center' : 'left', { cls: c.key === 'res' ? 'gantt-res' : 'gantt-cell', col: c.key, id: r.o.id });
      }
    }
    return { g, rects, lines, texts };
  }
  function bounds(layer) { const g = grid(layer); return { x: g.x0, y: g.y0, w: g.x1 - g.x0, h: g.y1 - g.y0 }; }

  window.Gantt = { DEFAULTS, MAJORS, COLW, majorOf, nameBox, cellText, unitText, picture, allResources, DEPS, depOf, placeNew, isEl, kindOf, tree, span, apply, grid, bounds, dragOf, snapOf, readBack };
})();
