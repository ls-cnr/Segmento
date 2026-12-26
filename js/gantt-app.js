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

/* Segmento — the Gantt in the application: what it adds to App, how it is drawn, its commands, its settings and its
 * sections of the inspector. A module (phase F4): the engine knows it only through Layout.define, Kinds.diagram and
 * Kinds.drawing, and works without it. Its rules and its geometry are in js/gantt.js. */
(function () {
  'use strict';
  const App = window.App, M = window.Model, R = window.Render, esc = R.esc, measureText = R.measureText;
  const $ = (s, r = document) => r.querySelector(s);
  const tr = (k, p) => I18n.t(k, p);

  Object.assign(App, {
    isGantt(h) { return !!(h && h.layout && h.layout.type === 'gantt'); },
    // A new element of a Gantt: its kind, its look (a task light, a summary dark, a milestone a black diamond)
    ganttElement(kind, x, y) {
      const o = this.makeShape(x, y, 72, 14);
      o.gantt = { kind, start: 0, duration: kind === 'milestone' ? 0 : 1, progress: 0, order: 0 };
      o.text = ''; o.radius = kind === 'milestone' ? 0 : 3;
      const look = { task: ['#d6e6ff', '#3a5a8c'], summary: ['#3a5a8c', '#24406b'], milestone: ['#1d1d1f', '#1d1d1f'] }[kind];
      o.fill = { ...o.fill, type: 'solid', color: look[0] }; o.stroke = { ...o.stroke, color: look[1], width: 1 };
      if (kind === 'milestone') o.shape = 'Diamond';
      o.font = { ...o.font, bold: false }; // in the column of the names a summary is bold anyway
      return o;
    },
    ganttOf(o) { const h = o && this.autoLayer(o); return this.isGantt(h) ? h : null; },
    // Closes or opens a summary of a Gantt (its triangle, the command bar's Close/Open)
    ganttToggle(id) {
      const o = this.find(id); if (!o || !o.gantt || Gantt.kindOf(o) !== 'summary') return;
      const h = this.ganttOf(o); if (!h || h.locked) return;
      this.checkpoint(); o.gantt.collapsed = !o.gantt.collapsed; if (!o.gantt.collapsed) delete o.gantt.collapsed;
      this.changed();
    },
    // + Task, + Summary, + Milestone: a new element after the selected one (Gantt.placeNew), selected
    ganttAdd(kind) {
      const h = this.workingLayoutLayer(); if (!this.isGantt(h) || h.locked) return;
      const sel = this.selectedObjects().filter(o => o.gantt && o.type !== 'line');
      this.checkpoint();
      const at = Gantt.placeNew(h, sel.length === 1 ? sel[0] : null), o = this.ganttElement(kind, 0, 0);
      o.text = tr('gantt.new.' + kind);
      Object.assign(o.gantt, { order: at.order, start: at.start }); if (at.parent) o.gantt.parent = at.parent;
      if (kind === 'task') o.gantt.duration = 2;
      const ref = this.find(h.objects.find(x => x.gantt)?.id); if (ref) o.font = M.clone(ref.font);
      this.addObject(o, h); this.selection = [o.id]; this.changed();
    },
    // Start, duration or progress of an element of a Gantt, from the inspector (a summary's are derived)
    setGanttField(o, k, v) {
      if (!o || !o.gantt || this.isLocked(o) || !this.ganttOf(o) || Gantt.kindOf(o) === 'summary' || !['start', 'duration', 'progress'].includes(k)) return;
      let n = Math.round(+v); if (!Number.isFinite(n)) return;
      n = k === 'progress' ? Math.max(0, Math.min(100, n)) : k === 'duration' ? Math.max(Gantt.kindOf(o) === 'task' ? 1 : 0, n) : Math.max(0, n);
      if (n === +o.gantt[k]) { this.changed(); return; }
      this.edit(() => { o.gantt[k] = n; });
    },
    // «Export as Excel»: the working Gantt (or the one of the selection) as an .xlsx table, downloaded
    async ganttExcel() {
      const h = this.workingLayoutLayer && this.workingLayoutLayer();
      if (!this.isGantt(h) || !window.GanttXlsx) return null;
      const data = await GanttXlsx.build(h), base = String(h.name || this.doc.title || 'Gantt').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Gantt';
      this.download(base + '.xlsx', data, GanttXlsx.MIME);
      return data;
    },
    // A press on a name in the column of a Gantt: selects its element; a second press soon after edits the name (the
    // first redraws the name, so the browser sends no dblclick). The press must not take the focus from the editor.
    ganttNameClick(id, e) {
      const o = this.find(id), h = o && this.ganttOf(o); if (!o || !h) return;
      const last = this._ganttNameClick, now = performance.now(); this._ganttNameClick = { id: o.id, t: now };
      if (last && last.id === o.id && now - last.t < 450) { e.preventDefault(); this._ganttNameClick = null; this.beginTextEdit(o); return; }
      if (this.focusGroup !== h.id) this.enterFocus(h.id);
      this.selection = [o.id]; this.changed();
    },
    // The name of an element of a Gantt (the inspector's Name field); one line
    setGanttName(o, v) {
      if (!o || !o.gantt || this.isLocked(o) || !this.ganttOf(o)) return;
      const t = String(v || '').replace(/\s*\n\s*/g, ' ').trim(); if (t === (o.text || '')) return;
      this.edit(() => { o.text = t; });
    },
    // The resources assigned to an element of a Gantt: a list of names, without repeats
    setGanttResources(o, list) {
      if (!o || !o.gantt || o.gantt.kind !== 'task' || this.isLocked(o) || !this.ganttOf(o)) return;
      const r = [...new Set((list || []).map(x => String(x).trim()).filter(Boolean))];
      if (JSON.stringify(r) === JSON.stringify(o.gantt.resources || [])) return;
      this.edit(() => { if (r.length) o.gantt.resources = r; else delete o.gantt.resources; });
    },
    setGanttDep(line, k) {
      if (!line || this.isLocked(line) || !Gantt.DEPS.includes(k) || line.ganttDep === k || !this.ganttOf(line)) return;
      this.edit(() => { line.ganttDep = k; });
    },
    // What a Gantt draws by itself (frame, header, grid, ticks, column of the names) as shapes and lines of a drawing:
    // for «Convert to Drawing» and for the .graffle export (the same picture as js/render.js ganttGrid)
    ganttAsShapes(h) {
      if (!this.isGantt(h) || !window.Gantt) return [];
      const P = Gantt.picture(h), g = P.g, out = [];
      const rect = (x, y, w, hh, fill, stroke) => { const s = this.makeShape(x, y, w, hh); s.text = ''; s.fill = fill && fill !== 'none' ? { ...s.fill, type: 'solid', color: fill } : { ...s.fill, type: 'none' }; s.stroke = stroke && stroke !== 'none' ? { ...s.stroke, color: stroke, width: 1 } : { ...s.stroke, type: 'none' }; out.push(s); return s; };
      const seg = (x1, y1, x2, y2, color, width) => { const l = this.makeLine({ x: x1, y: y1 }, { x: x2, y: y2 }); l.stroke = { ...l.stroke, color, width, pattern: 'solid' }; l.head = 'none'; l.tail = 'none'; l.lineType = 'straight'; out.push(l); };
      const text = (x, y, w, hh, str, font, align = 'left') => { const s = rect(x, y, w, hh, null, 'none'); s.text = str; s.font = { ...s.font, bold: false, italic: false, ...font }; s.textAlign = align; s.vAlign = 'middle'; s.wrap = false; s.margin = 0; return s; };
      for (const r of P.rects) rect(r.x, r.y, r.w, r.h, r.fill, r.stroke);
      for (const q of P.lines) seg(q.x1, q.y1, q.x2, q.y2, q.color, q.width);
      for (const t of P.texts) text(t.x, t.y, t.w, t.h, t.text, t.font, t.align);
      // the names in the bars, over the bars (the caller moves these in front)
      if (g.barLabels) for (const r of g.rows) {
        const o = r.o, f = o.font || {}, size = Math.min(+f.size || 12, g.R * .6), name = String(o.text || '').split('\n')[0]; if (!name) continue;
        const font = { family: f.family || 'Helvetica', size, bold: r.kind === 'summary' || !!f.bold, italic: !!f.italic };
        const pad = r.summary && o.w >= 14 ? 16 : 4, w = R.measureText ? R.measureText(name, font).width : name.length * size * .55, inside = r.kind !== 'milestone' && w + pad + 4 <= o.w;
        text(inside ? o.x + pad : o.x + o.w + 5, r.y, Math.max(w + 6, 20), g.R, name, { ...font, color: inside && r.kind === 'summary' ? '#ffffff' : (f.color || '#1d1d1f') }).layoutFront = true;
      }
      return out;
    },
  });

  /* ---------- drawing ---------- */
  // Gantt (js/gantt.js): the header with the units or the dates, the column of the names (indented, a triangle on the
  // summaries), the lines of the rows and of the units, behind the bars.
  function ganttGrid(l) {
    const P = Gantt.picture(l), g = P.g;
    let s = '';
    // the frame is the Gantt's background: a click on it is a click on the whole object (js/app.js, objAt)
    for (const r of P.rects) s += `<rect${r.cls ? ` class="${r.cls}"` : ''}${r.cls === 'gantt-frame' ? ` data-gantt-host="${l.id}" pointer-events="all"` : ''} x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${r.fill}" stroke="${r.stroke}"/>`;
    for (const q of P.lines) s += `<line${q.cls ? ` class="${q.cls}"` : ''} x1="${q.x1}" y1="${q.y1}" x2="${q.x2}" y2="${q.y2}" stroke="${q.color}"${q.width !== 1 ? ` stroke-width="${q.width}"` : ''}/>`;
    // each column clips its texts
    for (const c of g.columns) s += `<clipPath id="gantt-${c.key}-${l.id}"><rect x="${c.x}" y="${g.y0}" width="${Math.max(0, c.w - 3)}" height="${g.y1 - g.y0}"/></clipPath>`;
    for (const t of P.texts) {
      const f = t.font, cy = t.y + t.h / 2, x = t.align === 'center' ? t.x + t.w / 2 : t.align === 'right' ? t.x + t.w : t.x;
      s += `<text${t.cls ? ` class="${t.cls}"` : ''}${t.id ? ` data-gantt-${t.cls === 'gantt-name' ? 'name' : t.cls === 'gantt-res' ? 'res' : 'cell'}="${t.id}"` : ''}${t.col ? ` clip-path="url(#gantt-${t.col}-${l.id})"` : ''} x="${x}" y="${cy + f.size * .35}"${t.align === 'center' ? ' text-anchor="middle"' : t.align === 'right' ? ' text-anchor="end"' : ''} font-family="${esc(f.family || 'Helvetica')}" font-size="${f.size}"${f.bold ? ' font-weight="bold"' : ''}${f.italic ? ' font-style="italic"' : ''} fill="${esc(f.color || '#1d1d1f')}">${esc(t.text)}</text>`;
    }
    let hits = '';
    // the cells of the names, to click (select) and click again (edit): outside the clip, which WebKit does not hit-test through
    const nc = g.columns.find(c => c.key === 'name');
    if (nc) for (const r of g.rows) { const x = nc.x + 8 + r.depth * 14 - 2; hits += `<rect class="gantt-name-hit" data-gantt-name="${r.o.id}" x="${x}" y="${r.y}" width="${Math.max(10, nc.x + nc.w - x - 4)}" height="${g.R}" fill="transparent" pointer-events="all" style="cursor:text"/>`; }
    return `<g class="gantt-grid" pointer-events="none">${s}${hits}</g>`;
  }
  // The triangle of a summary, inside its bar: closes or opens it (js/app.js, the pointer)
  function ganttTwisty(r, x, cy, color) {
    return `<rect class="gantt-twisty-hit" data-gantt-twisty="${r.o.id}" x="${x - 3}" y="${cy - 7}" width="14" height="14" fill="transparent" pointer-events="all" style="cursor:pointer"><title>${esc(tr(r.collapsed ? 'gantt.expand' : 'gantt.collapse'))}</title></rect>` +
      `<path class="gantt-twisty" pointer-events="none" data-gantt-twisty="${r.o.id}" d="${r.collapsed ? `M${x + 1} ${cy - 4}L${x + 7} ${cy}L${x + 1} ${cy + 4}Z` : `M${x} ${cy - 3}L${x + 8} ${cy - 3}L${x + 4} ${cy + 3}Z`}" fill="${color}"/>`;
  }
  // Over the bars: the triangle of each summary (in its bar) and, with «Names in the bars», the names: inside the bar
  // when they fit (white on a summary), else just after it; a milestone's after the diamond.
  function ganttBarLabels(l, ctx) {
    const g = Gantt.grid(l); let s = '';
    for (const r of g.rows) {
      const o = r.o, f = o.font || {}, size = Math.min(+f.size || 12, g.R * .6), cy = o.y + o.h / 2;
      const tw = r.summary && o.w >= 14;
      if (tw) s += ganttTwisty(r, o.x + 4, cy, '#ffffff');
      if (!g.barLabels || (ctx && ctx.editingId === o.id)) continue;
      const name = String(o.text || '').split('\n')[0]; if (!name) continue;
      const font = { family: f.family || 'Helvetica', size, bold: r.kind === 'summary' || !!f.bold, italic: !!f.italic };
      const pad = tw ? 16 : 4, w = measureText(name, font).width, inside = r.kind !== 'milestone' && w + pad + 4 <= o.w;
      const x = inside ? o.x + pad : o.x + o.w + 5, fill = inside && r.kind === 'summary' ? '#ffffff' : (f.color || '#1d1d1f');
      s += `<text class="gantt-bar-label" data-gantt-name="${o.id}" x="${x}" y="${cy + size * .35}" font-family="${esc(font.family)}" font-size="${size}"${font.bold ? ' font-weight="bold"' : ''}${font.italic ? ' font-style="italic"' : ''} fill="${esc(fill)}">${esc(name)}</text>`;
    }
    return s ? `<g class="gantt-bar-labels" pointer-events="none">${s}</g>` : '';
  }
  // Gantt (js/gantt.js): the done part of a task, a darker band from its start, inside the bar's outline
  function ganttProgress(o, d, pfx) {
    const p = o.gantt && (o.gantt.kind || 'task') === 'task' ? Math.max(0, Math.min(100, +o.gantt.progress || 0)) : 0; if (!p) return '';
    const id = `${pfx}gp-${o.id}`;
    return `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs><rect class="gantt-progress" x="0" y="0" width="${o.w * p / 100}" height="${o.h}" fill="#000" fill-opacity=".25" clip-path="url(#${id})" pointer-events="none"/>`;
  }

  /* ---------- its settings, in the inspector (js/modern.js layoutBar) ---------- */
  function params(L, { seg, sliderGroup, parameter, numberSlider, title, op, sep }) {
    const ganttVisibility = () => {
      const items = ['nameCol', 'barLabels', 'resources', 'dates', 'percent'].map(property => {
        const text = 'lb.' + property;
        return { property, text, tooltip: text + '.t', checked: property === 'nameCol' ? L.nameCol !== false : !!L[property] };
      });
      return Fields.inspectorControl({ type: 'subgroup', params: {
        title: 'lb.visibility', className: 'lb-item', fields: [
          { type: 'checkbox/group', params: { ariaLabel: 'lb.visibilityOptions', binding: 'layout-k', items } },
        ],
      } });
    };
    const ganttPeriods = () => {
      const periods = Gantt.MAJORS[L.unit] || Gantt.MAJORS.day;
      return periods.map(period => {
        const title = 'lb.major.' + period, short = 'lb.major.short.' + period;
        return [period, periods.length === 4 && I18n.has(short) ? short : title, title, title];
      });
    };
    return `<div class="lb-row">${title('lb.title.gantt')}`+
            seg('unit', 'lb.label.unit', [['day',tr('lb.unit.day'),tr('lb.unit.day.t')],['week',tr('lb.unit.week'),tr('lb.unit.week.t')],['month',tr('lb.unit.month'),tr('lb.unit.month.t')]])+
            sliderGroup('lb.gridSize', ['unitWidth','rowHeight',...(L.nameCol!==false?['nameWidth']:[])])+ganttVisibility()+
            (L.resources?Fields.inspectorRows([numberSlider('resourceWidth', true)]):'')+
            parameter('lb.show', 'lb.major.t', 'checkbox', 'majorOn', { text: 'lb.major', checked: L.majorOn })+
            (L.majorOn?seg('major', 'lb.label.majorEvery', ganttPeriods(), Gantt.majorOf(L)):'')+
            parameter('lb.label.totalUnits', 'lb.totalUnits.t', 'number/single', 'totalUnits', { min: 1, max: 2000, step: 1, unit: tr('lb.totalUnits.' + (L.unit || 'day')), placeholderKey: 'lb.totalUnits.auto', validation: { min: 1, message: 'ins.needPositive' }, attrs: { value: +L.totalUnits || '' } })+
            parameter('lb.label.startDate', 'lb.startDate.t', 'date', 'startDate', { optional: true, attrs: { value: L.startDate || '' } })+'</div>'+
            `<div class="lb-row lb-ops">${op('gantt-task',tr('gantt.add.task'),tr('gantt.add.task.t'))+op('gantt-summary',tr('gantt.add.summary'),tr('gantt.add.summary.t'))+op('gantt-milestone',tr('gantt.add.milestone'),tr('gantt.add.milestone.t'))+sep+op('gantt-collapse',tr('gantt.collapse'),tr('gantt.collapse.t'),' data-gantt-collapse-label')+sep+op('gantt-excel',tr('gantt.excel.short'),tr('gantt.excel.t'))}</div>`;
  }

  // The parts it draws that take the pointer: its background (the whole object), the names, the triangles.
  const dataOf = (target) => (target && target.dataset) || {};
  Layout.define('gantt', {
    defaults: Gantt.DEFAULTS,
    apply(layer) { Layout.unrotate(layer.objects); return Gantt.apply(layer); },
    bounds: Gantt.bounds, frame: Gantt.bounds,
    // the elements are moved and stretched by hand, the Gantt puts them on the grid; the dependencies are its
    owns: (o) => o.type === 'line' && !!o.ganttDep,
    signature: (e) => [e.ganttDep, e.points.length],
    part: (o) => o.gantt,
    back: ganttGrid, front: ganttBarLabels,
    hit(target) {
      const frame = target.closest && target.closest('[data-gantt-host]'); if (frame) return { host: frame.dataset.ganttHost };
      const name = dataOf(target).ganttName; return name ? { text: name } : null;
    },
    press(target, e) {
      const { ganttTwisty: t, ganttName: n } = dataOf(target);
      if (t) App.ganttToggle(t); else if (n) App.ganttNameClick(n, e); // a summary closes or opens; a name in the column
      return !!(t || n);
    },
    textBox: (o, h) => o.gantt ? Gantt.nameBox(o, h) || { x: o.x, y: o.y, w: Math.max(o.w, 120), h: Math.max(o.h, 18) } : null,
    dragOf: Gantt.dragOf, snap: Gantt.snapOf,
    asShapes: (h) => App.ganttAsShapes(h), expand: true,
    ops: ['layout.gantt-task', 'layout.gantt-summary', 'layout.gantt-milestone', '|', 'layout.gantt-collapse', 'layout.gantt-excel', 'diagram.convert'],
    params, quiet: ['startDate', 'totalUnits'],
    sliders: { unitWidth: ['lb.slider.unitWidth',6,80,1,'pt','lb.slider.unitWidth.t'],
      rowHeight: ['lb.slider.rowHeight',16,60,1,'pt','lb.slider.rowHeight.t'],
      nameWidth: ['lb.slider.nameWidth',0,400,10,'pt','lb.slider.nameWidth.t'],
      resourceWidth: ['lb.slider.resourceWidth',40,400,10,'len','lb.slider.resourceWidth.t'] },
    sync(pr, L) { Fields.syncDate($('[data-date-input][data-layout-k="startDate"]', pr), L.startDate || ''); },
  });
  // The bar of an element: the done part, and no text of its own (the names are in the column, or drawn over the bars)
  Kinds.drawing('gantt', { match: o => !!o.gantt && o.type !== 'line', over: ganttProgress, text: () => '', oneLine: true });
  Kinds.diagram('gantt', {
    order: 70, type: 'gantt', list: 'model',
    create({ L, put }) { // a summary with two tasks and a milestone (docs/ANALISI_GANTT.md)
      const el = (k, text, g) => { const o = put(App.ganttElement(k, 0, 0)); o.text = text; Object.assign(o.gantt, g); return o; };
      const s = el('summary', tr('diagram.gantt.project'), { order: 0 });
      const a = el('task', tr('diagram.gantt.analysis'), { parent: s.id, order: 0, start: 0, duration: 3, progress: 100 });
      const d = el('task', tr('diagram.gantt.development'), { parent: s.id, order: 1, start: 3, duration: 5, progress: 40 });
      const m = el('milestone', tr('diagram.gantt.release'), { parent: s.id, order: 2, start: 8 });
      for (const [p, q] of [[a, d], [d, m]]) put(App.makeLine(M.center(p), M.center(q), p.id, q.id)).ganttDep = 'FS';
      L.totalUnits = 10; // the «Project length» field shows the length of the grid, not 0
    },
  });

  /* ---------- commands and capabilities ---------- */
  const wl = () => App.workingLayoutLayer(), writable = () => { const l = wl(); return !!l && !l.locked; }, isType = () => () => App.isGantt(wl());
  const ganttSummary = () => { const s = App.selectedObjects(), o = s.length === 1 && s[0].gantt && s[0].type !== 'line' ? s[0] : null; return o && Gantt.kindOf(o) === 'summary' ? o : null; };
  for (const k of ['task', 'summary', 'milestone']) Commands.define('layout.gantt-' + k, { label: 'gantt.add.' + k, group: 'structure', icon: 'gantt' + k[0].toUpperCase() + k.slice(1), applies: isType('gantt'), enabled: writable, run: () => App.ganttAdd(k) });
  Commands.define('layout.gantt-excel', { label: 'gantt.excel', icon: 'excelExport', group: 'structure', applies: isType('gantt'), run: () => App.ganttExcel() });
  Commands.define('layout.gantt-collapse', { label: () => (ganttSummary()?.gantt.collapsed ? 'gantt.expand' : 'gantt.collapse'), icon: 'collapse', group: 'structure', applies: isType('gantt'),
    enabled: () => { const sum = ganttSummary(); return writable() && !!sum && wl().objects.some(x => x.gantt && x.gantt.parent === sum.id); },
    run: () => { const o = App.selectedObjects()[0]; if (o) App.ganttToggle(o.id); } });
  Kinds.trait('gantttask', { match: o => !!o.gantt && o.type !== 'line' && Gantt.kindOf(o) === 'task', caps: { resizeAcross: false } })
    .trait('ganttfixed', { match: o => !!o.gantt && o.type !== 'line' && Gantt.kindOf(o) !== 'task', caps: { resize: false } });

  // The kind of a dependency of a Gantt (docs/ANALISI_GANTT.md): FS, SS, FF, SF, chosen in the inspector.
  {
    const { tr, $, $$ } = Inspector.helpers;
    const A = () => window.App;
    const ICONS = {
      FS: '<rect x="2" y="2" width="10" height="5" rx="1"/><rect x="16" y="11" width="10" height="5" rx="1"/><path d="M12 4.5h2v9h1.5"/>',
      SS: '<rect x="5" y="2" width="10" height="5" rx="1"/><rect x="9" y="11" width="10" height="5" rx="1"/><path d="M5 4.5H2.5v9h5.5"/>',
      FF: '<rect x="4" y="2" width="10" height="5" rx="1"/><rect x="8" y="11" width="12" height="5" rx="1"/><path d="M14 4.5h11v9h-3.5"/>',
      SF: '<rect x="16" y="2" width="10" height="5" rx="1"/><rect x="2" y="11" width="10" height="5" rx="1"/><path d="M16 4.5h-2v9h-0.5"/>',
    };
    Kinds.kind('ganttdep', { order: 50, match: o => o.type === 'line' && !!o.ganttDep && !!App.ganttOf(o) });
    Inspector.section('ganttdep', {
      target: ctx => ctx.o?.type === 'line' && ctx.o.ganttDep ? ctx.o : null,
      fields: [
        { label: 'gantt.depKind', type: 'select/preview', property: 'ganttDep',
          params: { binding: 'model', popupId: 'field-choice-gantt-dep', options: Gantt.DEPS.map(key => [key, 'gantt.depNames.' + key]),
            preview: key => `<svg viewBox="0 0 28 18" width="36" height="16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" aria-hidden="true">${ICONS[key]}</svg>`,
            bind: { read: l => l.ganttDep, write: (l, value) => A().setGanttDep(l, value) } } },
        { type: 'readout', bare: true, property: 'depHint', params: { tag: 'p', className: 'hint', binding: 'model', attrs: { 'data-gantt-dep-hint': '' },
          bind: { read: l => tr('gantt.deps.' + l.ganttDep) } } },
      ],
    });
    Kinds
      .bar('ganttdep', { shown: ['line.editLabel'], more: ['edit.connectedObjects'] })
      .layout('ganttdep', {
        sections: [['ganttdep', 'open'], ['stroke', 'closed'], ['label', 'opt'], ['line-connections', 'closed'], ['data', 'opt'], ['note', 'opt']],
        heading: ctx => ({ title: tr('pane.ganttdep'), subtitle: tr('gantt.depNames.' + ctx.o.ganttDep), glyph: 'conversion_path' }),
      });
  }
  // An element of a Gantt: its kind, start, duration and progress (a summary's are derived: shown, not editable).
  {
    const { tr, $, $$ } = Inspector.helpers;
    const A = () => window.App;
    Kinds.kind('ganttel', { order: 50, match: o => o.type !== 'line' && !!o.gantt && !!App.ganttOf(o) });
    // start is shown counted from 1; a summary's values are derived from its elements, a milestone has only a start
    const field = (key, min, max) => ({ label: 'gantt.field.' + key, type: 'number/single', property: key,
      visible: o => Gantt.kindOf(o) !== 'milestone' || key === 'start',
      active: o => Gantt.kindOf(o) !== 'summary' || tr('gantt.derived'),
      params: { binding: 'model', min, max, step: 1, unit: key === 'progress' ? '%' : '', bind: {
        read: o => Math.round(+o.gantt[key] || 0) + (key === 'start' ? 1 : 0),
        write: (o, value) => A().setGanttField(o, key, value - (key === 'start' ? 1 : 0)),
      } },
    });
    const suggestions = 'gantt-res-list';
    Inspector.section('ganttel', {
      target: ctx => ctx.o?.gantt ? ctx.o : null,
      fields: [
        { label: 'gantt.field.name', type: 'text', property: 'name',
          params: { binding: 'model', bind: { read: o => String(o.text || '').split('\n')[0], write: (o, value) => A().setGanttName(o, value) } } },
        { type: 'slot', bare: true, params: { tag: 'p', className: 'hint', attrs: { 'data-gantt-kind': '' } } },
        field('start', 1), field('duration', 1), field('progress', 0, 100),
        { type: 'slot', bare: true, params: { tag: 'p', className: 'hint', attrs: { 'data-gantt-el-hint': '' } } },
        { label: 'gantt.field.resources', type: 'tags', property: 'resources', className: 'gantt-res-edit', params: {
          suggestions, noun: 'gantt.resource', placeholderKey: 'gantt.resAdd', entryLabel: 'gantt.addResource',
        } },
      ],
      update(up, ctx) {
        const o = ctx.o && ctx.o.gantt ? ctx.o : null; if (!o) return;
        const k = Gantt.kindOf(o), locked = A().isLocked(o);
        $('[data-gantt-kind]', up).textContent = tr('gantt.kinds.' + k);
        $('[data-gantt-el-hint]', up).textContent = k === 'summary' ? tr('gantt.derived') : '';
        const res = Array.isArray(o.gantt.resources) ? o.gantt.resources : [];
        const list = $('[data-field-tags="resources"]', up), input = $('[data-tags-entry]', list);
        Fields.setTags(list, res, { disabled: locked, removeLabel: name => tr('gantt.resRemoveNamed', { name }) });
        const available = Gantt.allResources(A().ganttOf(o)).filter(name => !res.includes(name));
        const datalist = $(`#${suggestions}`, list);
        if (datalist._key !== JSON.stringify(available)) {
          datalist._key = JSON.stringify(available);
          datalist.replaceChildren(...available.map(name => new Option(name, name)));
        }
        if (list.dataset.object !== o.id) { input.value = ''; list.dataset.object = o.id; }
        $('.gantt-res-edit', up).hidden = o.gantt.kind !== 'task'; // resources are assigned to tasks
      },
      on: {
        tags(e) {
          const o = A().selectedObjects()[0];
          if (e.detail.property !== 'resources' || !o?.gantt || A().isLocked(o)) return false;
          const now = o.gantt.resources || [];
          if (e.detail.add) A().setGanttResources(o, [...now, ...e.detail.add.filter(name => !now.some(x => x.toLowerCase() === name.toLowerCase()))]);
          else A().setGanttResources(o, now.filter(name => name !== e.detail.remove));
          return true;
        },
        keydown(e) {
          const nm = e.target.closest('[data-model="name"]');
          if (e.key === 'Enter' && nm) { e.preventDefault(); nm.blur(); return true; }
          return false;
        },
      },
    });
    Kinds.bar('ganttel', { shown: ['edit.connectedObjects'], more: ['edit.similarObjects'] });
    Kinds.layout('ganttel', {
      sections: [['ganttel', 'open'], ['fill', 'closed'], ['stroke', 'closed'], ['text', 'closed'], ['textLayout', 'closed'], ['data', 'opt'], ['note', 'opt']],
      heading: ctx => ({ title: String(ctx.o.text || '').split('\n')[0] || tr('gantt.kinds.' + Gantt.kindOf(ctx.o)), subtitle: tr('gantt.kinds.' + Gantt.kindOf(ctx.o)), glyph: 'schema' }),
    });
  }
})();
