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

/* Segmento — the command bar at the top of the drawing (docs/ANALISI_REFACTORING.md §6.2 and §10, phase U1).
 *
 * It appears for every selection and for every drawing tool, always in the same place, and has up to three parts:
 *   1. the commands of the selection, as tiles (an icon above, a short name below) and mini panels (related commands
 *      under a title): in the order of priority of the selection's kind, as many as the bar's width holds, then Duplicate,
 *      Lock or Unlock, Delete; when they do not all fit, «More» opens a second row with the others. They come from the command registry (js/commands.js), so the bar, the menus and the
 *      Commands panel stay the same;
 *   2. the complex object being worked on: its operations are the first panel of the row (#layout-bar), named after its
 *      kind; its parameters are in the inspector (#layout-params, js/modern.js);
 *   3. what the modifier keys do now (⇧ constrain, ⌥ alternate, ⌘ free, ⇧⌥ special): the hints that the handler of
 *      the drag declares (js/interact/), for the tool, the selection, or the drag in progress; while dragging, the
 *      keys held down are lit.
 * The sheet starts below the bar (css/modern.css), so at rest the bar does not cover the drawing.
 */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const A = () => window.App;
  const tr = (k, p) => I18n.t(k, p);
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
  const KEYS = { constrain: '⇧', alternate: '⌥', free: MAC ? '⌘' : 'Ctrl', special: '⇧⌥' };
  const CREATE = new Set(['shape', 'text', 'computed', 'object', 'diagram']);
  let held = { constrain: false, alternate: false, free: false, special: false };
  // The stacking order does not change for locked objects (the menus allow it and do nothing).
  const ORDER = new Set(['arrange.bringToFront', 'arrange.bringForward', 'arrange.sendBackward', 'arrange.sendToBack']);

  // The icon of each command in the bar, when the command does not name its own.
  const ICON = {
    'arrange.bringForward': 'forward', 'arrange.sendBackward': 'backward', 'edit.similarObjects': 'similar', 'edit.connectedObjects': 'connected',
    'arrange.sizeToFitText': 'fitText', 'line.detachFrom': 'detachTail', 'line.detachTo': 'detachHead', 'line.editLabel': 'label',
    'arrange.group': 'group', 'arrange.ungroup': 'ungroup', 'shape.union': 'union', 'shape.difference': 'difference',
    'shape.intersection': 'intersection', 'shape.restore': 'restore',
    'arrange.leftEdges': 'alLeft', 'arrange.horizontalCenters': 'alHCenter', 'arrange.rightEdges': 'alRight',
    'arrange.topEdges': 'alTop', 'arrange.verticalCenters': 'alVCenter', 'arrange.bottomEdges': 'alBottom',
    'arrange.distributeHorizontally': 'spreadH', 'arrange.distributeVertically': 'spreadV',
    'arrange.makeSameWidth': 'sameWidth', 'arrange.makeSameHeight': 'sameHeight',
    'edit.duplicate': 'duplicate', 'format.copyStyle': 'dropper', 'format.pasteStyle': 'pasteStyle',
    'computed.convert': 'convert', 'diagram.convert': 'convert', 'diagram.exitParts': 'chevronLeft',
    'script.editProfile': 'editProfile', 'script.restyle': 'brush', 'script.updateProfile': 'refresh',
    'script.saveToLibrary': 'library', 'script.exportProfile': 'share',
  };
  const iconOf = (id, c) => { const k = (c && c.icon) || ICON[id] || (/^script\.(grow|add)\./.test(id) ? 'plus' : 'dot'); return window.Icons && Icons[k] ? k : 'dot'; };
  // The name under the icon: a short one when the languages have it (cb.short.<id>), without a leading sign (＋ ⇲ ⤒ ⇹: the
  // icon says it).
  const shortOf = (id, text) => (I18n.has('cb.short.' + id) ? tr('cb.short.' + id) : String(text).replace(/^[＋+⇲⤒⇹]\s*/, ''));

  // Sizes (css/modern.css): a tile is at least 58px wide, in a panel at least 46px, and as wide as its name on one line;
  // tiles are 4px apart, in a panel 2px; a panel adds 3px of padding and a 1px border on each side.
  const TILE = 58, GAP = 4, PTILE = 46, PGAP = 2, PEDGE = 8, PSEP = 7;
  // The bar's widths: the largest that the drawing area holds (40px of margin), never elastic.
  const WIDTHS = [1000, 820, 620, 480];
  let ctx2d = null, family = '';
  const textWidth = (t, px, upper) => {
    ctx2d = ctx2d || document.createElement('canvas').getContext('2d');
    ctx2d.font = `${upper ? 600 : 400} ${px}px ${family || 'system-ui'}`;
    const s = upper ? String(t).toUpperCase() : String(t);
    return ctx2d.measureText(s).width + (upper ? s.length * px * 0.04 : 0);
  };
  const tileWidth = (x, min) => Math.max(min, Math.ceil(textWidth(x.short, 10)) + 10);

  // One tile: the icon above, the short name below (one line); the full name in the tooltip.
  function tile(x, w = tileWidth(x, TILE)) {
    const st = x.checked === null || x.checked === undefined ? '' : ` aria-pressed="${x.checked}"`;
    // a disabled command that can say why: the reason after its name in the tooltip
    const tip = x.why ? `${x.text} — ${x.why}` : x.text;
    // an operation of the layout keeps its old name (data-layout-op) next to the command's
    const op = x.id.startsWith('layout.') ? ` data-layout-op="${x.id.slice(7)}"` : '';
    return `<button type="button" class="cb-tile${x.checked ? ' mode-on' : ''}" data-bar-cmd="${x.id}"${op}${st}${x.on ? '' : ' disabled'} style="width:${w}px" title="${esc(tip)}" aria-label="${esc(tip)}">` +
      `<span class="cb-icon" aria-hidden="true">${Icons[x.icon]}</span><span class="cb-label">${esc(x.short)}</span></button>`;
  }
  // A command of the registry as a tile.
  function commandTile(id, sel = A().selectedObjects()) {
    const c = Commands.get(id); if (!c) return '';
    const text = label(c, null);
    return tile({ id, text, short: shortOf(id, text), icon: iconOf(id, c), on: Commands.enabled(id, sel), checked: c.checked ? !!c.checked(sel) : null });
  }

  // Mini panels: related commands shown together under a title, never split between the row and «More». A bar lists a
  // panel as '@name'; inside a panel each command can have its own short name (cb.p.<id>). '|' is a divider.
  const PANELS = {
    select: { title: 'cb.panel.select', members: ['edit.similarObjects', 'edit.connectedObjects'] },
    flip: { title: 'cb.panel.flip', members: ['shape.flipH', 'shape.flipV'] },
    order: { title: 'cb.panel.order', members: ['arrange.bringToFront', 'arrange.bringForward', 'arrange.sendBackward', 'arrange.sendToBack'] },
    combine: { title: 'cb.panel.combine', members: ['shape.union', 'shape.intersection', 'shape.difference'] },
    align: { title: 'cb.panel.align', members: ['arrange.leftEdges', 'arrange.horizontalCenters', 'arrange.rightEdges', 'arrange.topEdges', 'arrange.verticalCenters', 'arrange.bottomEdges'] },
    spread: { title: 'cb.panel.spread', members: ['arrange.distributeVertically', 'arrange.distributeHorizontally'] },
    make: { title: 'cb.panel.make', members: ['arrange.makeSameWidth', 'arrange.makeSameHeight'] },
    style: { title: 'cb.panel.style', members: ['format.copyStyle', 'format.pasteStyle'] },
    computed: { title: 'cb.panel.computed', members: ['computed.editScript', 'computed.saveToLibrary', 'computed.convert'] },
  };
  // The complex object being worked on: its operations as a panel, first in the row, named after its kind. A Script's
  // «+ Type» take the place of the generic + Node, + Child, + Sibling.
  const LAYOUT_OPS = {
    hierarchical: ['layout.add-child', 'layout.add-sibling', 'layout.collapse', 'layout.mermaid', 'diagram.convert'],
    radial: ['layout.add-child', 'layout.add-sibling', 'layout.collapse', 'layout.branch-axis', 'layout.mermaid', 'diagram.convert'],
    orthogonal: ['layout.add-node', 'layout.compact', 'layout.mermaid', 'diagram.convert'],
    swimlane: ['layout.lane-add', 'layout.pool-add', 'layout.add-node', '|', 'layout.pool-remove', 'layout.lane-detach', 'layout.mermaid', 'diagram.convert'],
    gantt: ['layout.gantt-task', 'layout.gantt-summary', 'layout.gantt-milestone', '|', 'layout.gantt-collapse', 'layout.gantt-excel', 'diagram.convert'],
  };
  const GROW = ['layout.add-node', 'layout.add-child', 'layout.add-sibling'];
  function layoutPanel() {
    const App = A(), layer = App.workingLayoutLayer && App.workingLayoutLayer(), L = layer && window.Layout && Layout.config(layer);
    if (!L || !LAYOUT_OPS[L.type]) return null;
    let members = LAYOUT_OPS[L.type], name = null;
    if (App.isScript && App.isScript(layer)) {
      // a Script: the profile's «+ Type», the layout's other operations, then Script and To library before To drawing;
      // the panel takes the metamodel's name (Goal model, Statechart…)
      const k6 = [0, 1, 2, 3, 4, 5], ops = members.filter(id => !GROW.includes(id) && id !== 'diagram.convert');
      members = [...k6.map(k => 'script.grow.' + k), ...k6.map(k => 'script.add.' + k), ...ops, 'script.editProfile', 'script.saveToLibrary', 'diagram.convert'];
      const P = App.scriptP && App.scriptP(layer), n = P && P.name;
      name = (n && typeof n === 'object' ? n[I18n.lang] || n.en || Object.values(n)[0] : n) || (P && P.id) || null;
    }
    const title = 'cb.panel.' + (L.type === 'orthogonal' ? (L.kind === 'class' ? 'class' : 'orthogonal')
      : L.type === 'swimlane' ? (L.kind === 'sequence' || L.kind === 'activity' ? L.kind : 'lanes') : L.type);
    return { id: 'layout', title, name, members, layout: true };
  }
  // At the end of every bar, always in view: Duplicate (with the grid of copies), Lock or Unlock, Delete.
  const END = ['edit.duplicateGrid', 'arrange.lock', 'arrange.unlock', 'edit.delete'];
  // What a bar has in «More» when it does not place them itself.
  const DEFAULT_MORE = ['@order', '@style'];
  // Pairs where only one makes sense at a time: the second when the selection says so, else the first.
  const EXCLUSIVE = [
    ['arrange.lock', 'arrange.unlock', (sel) => sel.length > 0 && sel.every(o => A().isLocked(o))],   // all locked: Unlock
    ['arrange.group', 'arrange.ungroup', () => !!A().selectedGroup()],                                // a group: Ungroup
  ];

  // The label of a command: its own (a key of the languages, a function, or a menu label), or the one given in the bar.
  function label(c, given) {
    if (given) return tr(given);
    const l = typeof c.label === 'function' ? c.label() : c.label;
    return l && I18n.has(l) ? tr(l) : String(l || c.id);
  }
  const entry = (e) => (Array.isArray(e) ? { id: e[0], given: e[1] } : { id: e, given: null });
  // The units of the bar, in the order of priority its kind gives (left to right): single tiles and panels; more: true
  // for those always in «More», end: true for Duplicate, Lock, Delete.
  function build(B, sel) {
    const seen = new Set();
    const item = (id, given) => {
      if (seen.has(id) || !window.Commands.has(id) || !Commands.applies(id, sel)) return null;
      seen.add(id);
      const c = Commands.get(id), text = label(c, given);
      const on = Commands.enabled(id, sel) && !(ORDER.has(id) && sel.every(o => A().isLocked(o)));
      // an operation of the layout explains itself in the tooltip (lb.op.<op>.t)
      const key = id.startsWith('layout.') ? (typeof c.label === 'function' ? c.label() : c.label) : null;
      const tipText = key && I18n.has(key + '.t') ? tr(key + '.t') : text;
      return { id, text: tipText, short: shortOf(id, text), icon: iconOf(id, c), on, why: !on && c.whyOff ? c.whyOff(sel) || '' : '', checked: c.checked ? !!c.checked(sel) : null };
    };
    const panelUnit = (P, flags) => {
      const tiles = [];
      for (const id of P.members) {
        if (id === '|') { if (tiles.length && !tiles[tiles.length - 1].sep) tiles.push({ sep: true }); continue; }
        const t = item(id); if (t) tiles.push({ ...t, short: I18n.has('cb.p.' + t.id) ? tr('cb.p.' + t.id) : t.short });
      }
      while (tiles.length && tiles[tiles.length - 1].sep) tiles.pop();
      return tiles.length ? { panel: P, tiles, ...flags } : null;
    };
    const out = [];
    const add = (list, flags) => (list || []).forEach(e => {
      if (typeof e === 'string' && e[0] === '@') { const P = PANELS[e.slice(1)]; const u = P && panelUnit({ id: e.slice(1), ...P }, flags); if (u) out.push(u); return; }
      const { id, given } = entry(e), t = item(id, given); if (t) out.push({ tiles: [t], ...flags });
    });
    const lp = layoutPanel(); if (lp) { const u = panelUnit(lp, {}); if (u) out.push(u); }
    if (B) {
      const listed = new Set([...B.shown, ...B.more].map(e => (typeof e === 'string' ? e : e[0])));
      add(B.shown, {});
      add([...B.more, ...(B.tail === false ? [] : DEFAULT_MORE.filter(p => !listed.has(p)))], { more: true });
      if (B.tail !== false) add(END, { end: true });
    }
    // the pairs: drop the one that does not apply now
    for (const [a, b, second] of EXCLUSIVE) {
      const has = (id) => out.some(u => u.tiles.some(t => t.id === id));
      if (has(a) && has(b)) { const drop = second(sel) ? a : b; out.forEach(u => { u.tiles = u.tiles.filter(t => t.id !== drop); }); }
    }
    const units = out.filter(u => u.tiles.some(t => !t.sep));
    // the width of each unit: a panel is as wide as its tiles (and its title)
    for (const u of units) {
      if (!u.panel) { u.widths = [tileWidth(u.tiles[0], TILE)]; u.width = u.widths[0]; continue; }
      u.widths = u.tiles.map(t => (t.sep ? PSEP : tileWidth(t, PTILE)));
      const inner = u.widths.reduce((s, w) => s + w, 0) + (u.tiles.length - 1) * PGAP;
      const title = Math.ceil(textWidth(u.panel.name || tr(u.panel.title), 9.5, true)) + 8;
      if (title > inner) u.widths = u.widths.map((w, i) => (u.tiles[i].sep ? w : w + (title - inner) / u.tiles.filter(t => !t.sep).length));
      u.width = Math.max(inner, title) + PEDGE;
    }
    return units;
  }
  // Which units are in view: as many as the width holds, in order of priority, then Duplicate, Lock, Delete; when not all
  // fit, «More» goes before them and takes the rest (the first unit that does not fit sends the following ones too). When
  // even the first unit does not fit, Lock, then Duplicate, then Delete give it their place.
  function arrange(units, width) {
    const sum = (l) => l.reduce((t, u) => t + u.width, 0) + Math.max(0, l.length - 1) * GAP;
    const first = units.filter(u => !u.more && !u.end), forced = units.filter(u => u.more);
    let end = units.filter(u => u.end);
    if (!forced.length && sum([...first, ...end]) <= width) return { shown: [...first, ...end], more: [] };
    const yielded = [], give = ['arrange.lock', 'arrange.unlock', 'edit.duplicateGrid', 'edit.delete'];
    while (first.length && end.length && sum([first[0], ...end]) + 2 * GAP + TILE > width) {
      const u = end.find(e => give.includes(e.tiles[0].id) && give.indexOf(e.tiles[0].id) === Math.min(...end.map(x => give.indexOf(x.tiles[0].id)).filter(i => i >= 0))) || end[0];
      end = end.filter(e => e !== u); yielded.push(u);
    }
    const shown = [], more = [];
    let used = sum(end) + (end.length ? GAP : 0) + TILE; // «More»
    for (const u of first) {
      if (!more.length && used + GAP + u.width <= width) { shown.push(u); used += GAP + u.width; } else more.push(u);
    }
    return { shown: [...shown, ...end], more: [...more, ...forced, ...yielded.reverse()] };
  }
  function unitHTML(u) {
    if (!u.panel) return tile(u.tiles[0], u.widths[0]);
    const title = u.panel.name || tr(u.panel.title), id = u.panel.layout ? ' id="layout-bar"' : '';
    return `<div class="cb-panel"${id} role="group" data-cb-panel="${u.panel.id}" aria-label="${esc(title)}"><div class="cb-panel-title">${esc(title)}</div>` +
      `<div class="cb-panel-tiles">${u.tiles.map((t, i) => (t.sep ? '<span class="cb-psep" aria-hidden="true"></span>' : tile(t, Math.round(u.widths[i])))).join('')}</div></div>`;
  }

  // Which drag the keys are about now: the one in progress, the tool's, or the one the selection would start.
  function dragKind(ctx) {
    const d = A().currentDrag && A().currentDrag();
    if (d) return d.kind;
    const tool = A().tool;
    if (tool === 'line') return 'newline';
    if (CREATE.has(tool)) return 'create';
    if (tool !== 'select' || !ctx || !ctx.sel.length) return null;
    if (ctx.layout === 'line' || ctx.layout === 'umlline' || ctx.layout === 'pline') return 'point';
    if (A().pointEdit && A().pointTarget()) return 'vertex';
    const o = ctx.sel[0];
    if (ctx.sel.length === 1 && A().laidOut && A().laidOut(o)) return 'layout-reparent';
    if (ctx.layout === 'diagram') return 'layout-move';
    return 'move';
  }

  const CommandBar = {
    KEYS, commandTile,
    // The kind of selection the bar is showing (the inspector's layout), the commands in view and in «More», the drag
    // its hints are about (for the tests).
    state: null,
    // The place, between the commands and the keys, for the panel of a command under way: Paste style, the grid of
    // copies, Similar and Connected objects, Save as shape. One at a time.
    slot() {
      let el = $('#command-slot');
      if (!el) { el = document.createElement('div'); el.id = 'command-slot'; el.className = 'cb-slot'; $('#command-hints').before(el); }
      return el;
    },
    render() {
      const bar = $('#command-bar'); if (!bar || !window.ModernUI?.ready) return;
      const App = A(), sel = App.selectedObjects();
      const busy = !!App.editingId || !!App.guideMode; // one bar at the top at a time
      const slotOn = !busy && [...this.slot().children].some(c => !c.hidden);
      const ctx = sel.length ? Inspector.context(sel, ModernUI) : null;
      const B = ctx && Kinds.barOf(ctx.layout);
      // the keys, always: while something is dragged what ⇧ ⌥ ⌘ do to that drag (lit while held); otherwise, after
      // «When dragging the selection, press:», what they would do to the drag the selection (or the tool) starts
      const dragging = !!(App.currentDrag && App.currentDrag());
      const kind = dragKind(ctx), H = kind ? Interact.hints(kind, dragging ? App.currentDrag() : null) : {};
      const lead = dragging || !kind ? '' : kind === 'create' ? 'hint.dragDrawing' : kind === 'newline' ? 'hint.dragLine' : kind === 'vertex' ? 'hint.dragPoint' : 'hint.dragSelection';
      const creating = false;
      const picking = App.tool === 'multipart' && !(App.currentDrag && App.currentDrag());
      // the Polyline tool: how to add a vertex, close it, leave it open, cancel (from the start: it is not obvious)
      const tracing = App.tool === 'pen' && !App.editingId ? (App.pen ? App.pen.pts.length : 0) : -1;
      const choosing = !dragging && window.Chooser ? Chooser.mode() : null;
      const hints = Object.keys(H).length || picking || choosing || tracing >= 0 ? H : null;
      // the bar's width: the largest of WIDTHS the drawing area holds
      const host = bar.parentElement, avail = host ? host.clientWidth - 40 : 640;
      const size = WIDTHS.find(w => w <= avail) || Math.max(320, avail);
      if (bar.style.width !== size + 'px') bar.style.width = size + 'px';
      family = family || getComputedStyle(bar).fontFamily;
      const units = busy ? [] : build(B, sel);
      bar.hidden = busy || (!units.length && !hints && !slotOn);
      // below the rulers when they are shown, so the bar does not cover them
      { const r = document.getElementById('ruler-h'), host = bar.offsetParent, rb = r && r.offsetHeight ? r.getBoundingClientRect() : null;
        bar.style.top = rb && host ? `${Math.max(8, Math.round(rb.bottom - host.getBoundingClientRect().top + 6))}px` : ''; }
      const { shown, more } = arrange(units, size - 20);
      const ids = (l) => l.flatMap(u => u.tiles.filter(t => !t.sep).map(t => t.id));
      this.state = { layout: ctx?.layout || null, shown: ids(shown), more: ids(more), panels: [...shown, ...more].filter(u => u.panel).map(u => u.panel.id), width: size, drag: kind };
      if (bar.hidden) return;
      // 0. what the Metamodel or Computed tool will insert
      let ch = $('#command-choose', bar);
      if (!ch) { ch = document.createElement('div'); ch.id = 'command-choose'; ch.className = 'cb-row cb-chooser'; $('.cb-commands', bar).before(ch); ch.addEventListener('change', (e) => { if (e.target.dataset.choose) Chooser.change(e.target); }); ch.addEventListener('click', (e) => { const b = e.target.closest('[data-choose-act]'); if (b) Chooser.act(b.dataset.chooseAct); }); ch.addEventListener('keydown', (e) => e.stopPropagation()); }
      const ckey = JSON.stringify([I18n.lang, choosing, choosing && window.ProfileLib ? ProfileLib.list().length : 0]);
      if (ch._key !== ckey) { ch._key = ckey; ch.innerHTML = choosing ? Chooser.html(choosing) : ''; }
      ch.hidden = !choosing;
      // 1. the commands
      const row = $('.cb-commands', bar);
      let over = $('.cb-overflow', bar);
      if (!over) { over = document.createElement('div'); over.className = 'cb-overflow'; over.id = 'command-more'; row.after(over); }
      const key = JSON.stringify([I18n.lang, shown, more, size]);
      if (row._key !== key) {
        // the same commands in «More»: it stays open; others (a new selection): it closes
        const same = row._ids === JSON.stringify(ids(more)); if (!same) bar._moreOpen = false;
        row._key = key; row._ids = JSON.stringify(ids(more));
        // a command with a state (the Point editor) is a toggle: lit and aria-pressed while on
        row.innerHTML = shown.map(unitHTML).join('') +
          (more.length ? `<button type="button" class="cb-tile cb-more" data-bar-more aria-expanded="false" aria-controls="command-more" title="${esc(tr('cb.more'))}"><span class="cb-icon" aria-hidden="true">${Icons.more}</span><span class="cb-label">${esc(tr('cb.more'))}</span></button>` : '');
        over.innerHTML = more.map(unitHTML).join('');
      }
      row.hidden = !shown.length && !more.length;
      row.inert = over.inert = !!App.gridCopy; // while the copies are being laid out, OK or Cancel first
      row._more = more;
      over.hidden = !more.length || !bar._moreOpen;
      const mb = $('[data-bar-more]', row); if (mb) { mb.setAttribute('aria-expanded', String(!over.hidden)); mb.classList.toggle('mode-on', !over.hidden); }
      // 3. the keys
      const hrow = $('.cb-hints', bar), hkey = JSON.stringify([I18n.lang, kind, H, lead, creating, picking, choosing, Math.min(tracing, 3)]);
      if (hrow._key !== hkey) {
        hrow._key = hkey;
        const hint = (k, t, data) => `<span class="cb-hint"${data ? ` data-hint="${data}"` : ''}>${k ? `<kbd>${esc(k)}</kbd>` : ''}${esc(t)}</span>`;
        hrow.innerHTML = tracing >= 0 ? hint(tr('hint.click'), tr(tracing ? 'hint.polyNext' : 'hint.polyFirst'), 'poly-add') +
            (tracing >= 3 ? hint(tr('hint.click'), tr('hint.polyClose'), 'poly-close') : '') +
            (tracing >= 2 ? hint('↩', tr('hint.polyOpen'), 'poly-open') : '') +
            (tracing ? hint('Esc', tr('hint.polyCancel'), 'poly-cancel') : '')
          : choosing ? `<span class="cb-hint">${esc(Chooser.hint(choosing))}</span><span class="cb-hint"><kbd>Esc</kbd>${esc(tr('hint.esc'))}</span>` : picking ? `<span class="cb-hint">${esc(tr('hint.multipartTool'))}</span><span class="cb-hint"><kbd>Esc</kbd>${esc(tr('hint.finish'))}</span>` : (lead && Object.keys(H).length ? `<span class="cb-hint cb-lead">${esc(tr(lead))}</span>` : '') + Object.entries(H).map(([k, t]) => `<span class="cb-hint" data-intent="${k}"><kbd>${window.Keymap ? Keymap.modLabel(k) : KEYS[k]}</kbd>${esc(t)}</span>`).join('') +
          (creating ? `<span class="cb-hint"><kbd>Esc</kbd>${esc(tr('hint.esc'))}</span>` : '');
        // one line: the lead-in yields its place when the keys need all of it
        hrow.classList.remove('no-lead');
        if (!hrow.hidden && hrow.scrollWidth > hrow.clientWidth + 1) hrow.classList.add('no-lead');
      }
      hrow.hidden = !hints;
      this.light();
    },
    // Lights the keys held down (special wins over constrain and alternate: it is both).
    light() {
      const hrow = $('#command-hints'); if (!hrow) return;
      const on = A().currentDrag && A().currentDrag() ? held : {};
      for (const s of hrow.querySelectorAll('[data-intent]')) {
        const k = s.dataset.intent;
        s.classList.toggle('on', !!on[k] && !(on.special && (k === 'constrain' || k === 'alternate')));
      }
    },
    init() {
      const bar = $('#command-bar'); if (!bar) return;
      bar.addEventListener('click', (e) => {
        const b = e.target.closest('[data-bar-cmd]');
        if (b && !b.disabled) { Commands.run(b.dataset.barCmd); return; }
        // «More» opens (and closes) the second row of tiles
        const m = e.target.closest('[data-bar-more]'); if (!m) return;
        bar._moreOpen = !bar._moreOpen; this.render();
      });
      // the keys held down, while a drag is in progress
      let dragOn = false;
      const read = (e) => {
        const d = !!(A().currentDrag && A().currentDrag());
        if (d !== dragOn) { dragOn = d; this.render(); }
        const I = Interact.intents(e), was = JSON.stringify(held);
        held = { constrain: I.constrain, alternate: I.alternate, free: I.free, special: I.special };
        if (JSON.stringify(held) !== was) this.light();
      };
      for (const t of ['pointermove', 'pointerdown', 'keydown', 'keyup']) window.addEventListener(t, read, true);
      window.addEventListener('pointerup', () => setTimeout(() => { if (dragOn && !(A().currentDrag && A().currentDrag())) { dragOn = false; this.render(); } }), true);
      window.addEventListener('pointerdown', () => requestAnimationFrame(() => this.render()), true);
      window.addEventListener('pointerup', () => requestAnimationFrame(() => this.render()), true);
    },
  };
  window.CommandBar = CommandBar;

  // The commands of the basic kinds of selection, in order of priority (left to right); the domains add theirs next to
  // their inspector layouts (computed-ui.js, app/multipart.js, app/uml.js, app/diagrams.js, app/script.js, shapelib.js).
  // Every bar ends with Duplicate, Lock or Unlock, Delete; Order and Style go to «More» when a bar does not place them.
  Kinds
    .bar('shape', { shown: ['edit.pointEditor', 'image.pan', '@select', '@flip', '@order', '@style', 'shape.saveAs'] })
    .bar('text', { shown: ['arrange.sizeToFitText', '@order', '@select', '@style'] })
    .bar('line', { shown: ['line.editLabel', ['line.swapEnds', 'arrow.swapEnds'], 'line.toShape', '@select', '@order', '@style'], more: ['line.detachFrom', 'line.detachTo'] })
    .bar('multi', { shown: ['arrange.group', 'arrange.ungroup', '@align', '@spread', '@combine', '@order', '@make', '@style', 'multipart.join'], more: ['@flip'] })
    .bar('group', { shown: ['arrange.ungroup', '@order', '@select', '@style'] })
    .bar('compound', { shown: ['edit.pointEditor', 'shape.restore', '@flip', '@order', '@style', 'shape.saveAs'] });
})();
