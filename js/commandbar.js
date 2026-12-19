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
 *   1. the commands of the selection, as tiles (an icon above, a short name below): as many as the bar's fixed width
 *      holds, the important ones first; when they do not all fit, the last tile is «More», which opens a second row of
 *      tiles with the others. They come from the command registry (js/commands.js), so the bar, the menus and the
 *      Commands panel stay the same;
 *   2. the complex object being worked on: its parameters and operations (#layout-bar, drawn by js/modern.js);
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
  // What every bar has at the end of «More», unless its kind says tail: false.
  const TAIL = ['arrange.bringToFront', 'arrange.bringForward', 'arrange.sendBackward', 'arrange.sendToBack', 'edit.duplicateGrid',
    'format.copyStyle', 'format.pasteStyle', 'arrange.lock', 'arrange.unlock', 'edit.delete'];

  // The icon of each command in the bar, when the command does not name its own.
  const ICON = {
    'arrange.bringForward': 'forward', 'arrange.sendBackward': 'backward', 'edit.similarObjects': 'similar', 'edit.connectedObjects': 'connected',
    'sagoma.unlink': 'unlink', 'arrange.sizeToFitText': 'fitText', 'line.detachFrom': 'detachTail', 'line.detachTo': 'detachHead', 'line.editLabel': 'label',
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
  // The name under the icon: a short one when the languages have it (cb.short.<id>), without a leading «+» (the icon says it).
  const shortOf = (id, text) => (I18n.has('cb.short.' + id) ? tr('cb.short.' + id) : String(text).replace(/^[＋+]\s*/, ''));
  // One tile: the icon above, the short name below; the full name in the tooltip.
  function tile(x) {
    const st = x.checked === null || x.checked === undefined ? '' : ` aria-pressed="${x.checked}"`;
    // a disabled command that can say why: the reason after its name in the tooltip
    const tip = x.why ? `${x.text} — ${x.why}` : x.text;
    return `<button type="button" class="cb-tile${x.checked ? ' mode-on' : ''}" data-bar-cmd="${x.id}"${st}${x.on ? '' : ' disabled'} title="${esc(tip)}" aria-label="${esc(tip)}">` +
      `<span class="cb-icon" aria-hidden="true">${Icons[x.icon]}</span><span class="cb-label">${esc(x.short)}</span></button>`;
  }
  // A command of the registry as a tile (the «+ Type» of a Script in the layout row, js/modern.js).
  function commandTile(id, sel = A().selectedObjects()) {
    const c = Commands.get(id); if (!c) return '';
    const text = label(c, null);
    return tile({ id, text, short: shortOf(id, text), icon: iconOf(id, c), on: Commands.enabled(id, sel), checked: c.checked ? !!c.checked(sel) : null });
  }
  // How many tiles a row of the bar holds (CSS: .cb-tile is 64px wide, 4px apart; in a panel 52px, 2px apart,
  // inside 3px of padding and a 1px border).
  const TILE = 64, GAP = 4, PTILE = 52, PGAP = 2, PEDGE = 8;
  // Mini panels: related commands shown together under a title, never split between the row and «More».
  // Inside a panel each command has its own short name (cb.p.<id>).
  const PANELS = [
    { id: 'select', title: 'cb.panel.select', members: ['edit.similarObjects', 'edit.connectedObjects'] },
    { id: 'bring', title: 'cb.panel.bring', members: ['arrange.bringToFront', 'arrange.bringForward', 'arrange.sendBackward', 'arrange.sendToBack'] },
    { id: 'combine', title: 'cb.panel.combine', members: ['shape.union', 'shape.intersection', 'shape.difference'] },
    { id: 'align', title: 'cb.panel.align', members: ['arrange.leftEdges', 'arrange.horizontalCenters', 'arrange.rightEdges', 'arrange.topEdges', 'arrange.verticalCenters', 'arrange.bottomEdges'] },
    { id: 'spread', title: 'cb.panel.spread', members: ['arrange.distributeVertically', 'arrange.distributeHorizontally'] },
    { id: 'make', title: 'cb.panel.make', members: ['arrange.makeSameWidth', 'arrange.makeSameHeight'] },
  ];
  // Pairs where only one makes sense at a time: the second when the selection says so, else the first.
  const EXCLUSIVE = [
    ['arrange.lock', 'arrange.unlock', (sel) => sel.length > 0 && sel.every(o => A().isLocked(o))],   // all locked: Unlock
    ['arrange.group', 'arrange.ungroup', () => !!A().selectedGroup()],                                // a group: Ungroup
  ];
  // The placed commands as units: a single tile, or a panel with its members in the panel's order.
  function units(items, sel) {
    for (const [a, b, second] of EXCLUSIVE) {
      const x = items.find(i => i.id === a), y = items.find(i => i.id === b);
      if (x && y) items = items.filter(i => i !== (second(sel) ? x : y));
    }
    const byId = new Map(items.map(x => [x.id, x])), used = new Set(), out = [];
    for (const x of items) {
      if (used.has(x.id)) continue;
      const P = PANELS.find(p => p.members.includes(x.id));
      if (!P) { used.add(x.id); out.push({ tiles: [x], order: x.order, important: x.important, width: TILE }); continue; }
      const tiles = P.members.map(id => byId.get(id)).filter(Boolean).map(t => ({ ...t, short: I18n.has('cb.p.' + t.id) ? tr('cb.p.' + t.id) : t.short }));
      tiles.forEach(t => used.add(t.id));
      out.push({ panel: P, tiles, order: Math.min(...tiles.map(t => t.order)), important: tiles.some(t => t.important),
        width: tiles.length * PTILE + (tiles.length - 1) * PGAP + PEDGE });
    }
    return out;
  }
  function unitHTML(u) {
    if (!u.panel) return tile(u.tiles[0]);
    const title = tr(u.panel.title);
    return `<div class="cb-panel" role="group" data-cb-panel="${u.panel.id}" aria-label="${esc(title)}"><div class="cb-panel-title">${esc(title)}</div>` +
      `<div class="cb-panel-tiles">${u.tiles.map(tile).join('')}</div></div>`;
  }

  // The label of a command: its own (a key of the languages, a function, or a menu label), or the one given in the bar.
  function label(c, given) {
    if (given) return tr(given);
    const l = typeof c.label === 'function' ? c.label() : c.label;
    return l && I18n.has(l) ? tr(l) : String(l || c.id);
  }
  const entry = (e) => (Array.isArray(e) ? { id: e[0], given: e[1] } : { id: e, given: null });
  // The commands of the lists that apply to the selection, with their state. Where each goes is the command's own: its
  // order (left to right) and whether it is important (a button) or not («More»); a command that does not say keeps
  // the place its kind gave it (the first list in view, the second in «More»), after the ordered ones.
  function place(shownList, moreList, sel) {
    const seen = new Set(), out = [];
    [[shownList, true], [moreList, false]].forEach(([list, inView]) => (list || []).map(entry).forEach(({ id, given }, i) => {
      if (seen.has(id) || !window.Commands.has(id) || !Commands.applies(id, sel)) return;
      seen.add(id);
      const c = Commands.get(id), text = label(c, given);
      const on = Commands.enabled(id, sel) && !(ORDER.has(id) && sel.every(o => A().isLocked(o)));
      out.push({ id, text, short: shortOf(id, text), icon: iconOf(id, c), on, why: !on && c.whyOff ? c.whyOff(sel) || '' : '', checked: c.checked ? !!c.checked(sel) : null,
        important: c.important === undefined ? inView : !!c.important, order: c.order === undefined ? 75 + i / 100 : c.order });
    }));
    out.sort((a, b) => a.order - b.order);
    return { shown: out.filter(x => x.important), more: out.filter(x => !x.important) };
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
    render() {
      const bar = $('#command-bar'); if (!bar || !window.ModernUI?.ready) return;
      const App = A(), sel = App.selectedObjects();
      const busy = !!App.editingId || !!App.gridCopy || !!App.guideMode; // one bar at the top at a time
      const ctx = sel.length ? Inspector.context(sel, ModernUI) : null;
      const B = ctx && Kinds.barOf(ctx.layout);
      const tail = B && B.tail !== false ? TAIL.filter(id => !B.shown.some(e => entry(e).id === id) && !B.more.some(e => entry(e).id === id)) : [];
      const placed = B ? place(B.shown, [...B.more, ...tail], sel) : { shown: [], more: [] };
      // the keys only while something is dragged: what ⇧ ⌥ ⌘ do to that drag
      const dragging = !!(App.currentDrag && App.currentDrag());
      const kind = dragging ? dragKind(ctx) : null, H = kind ? Interact.hints(kind) : {};
      const creating = false;
      const lbar = $('#layout-bar'), layout = !!lbar && !lbar.hidden;
      const picking = App.tool === 'multipart' && !(App.currentDrag && App.currentDrag());
      // the Polyline tool: how to add a vertex, close it, leave it open, cancel (from the start: it is not obvious)
      const tracing = App.tool === 'pen' && !App.editingId ? (App.pen ? App.pen.pts.length : 0) : -1;
      const choosing = !dragging && window.Chooser ? Chooser.mode() : null;
      const hints = Object.keys(H).length || picking || choosing || tracing >= 0 ? H : null;
      const any = placed.shown.length + placed.more.length;
      bar.hidden = busy || (!any && !layout && !hints);
      // below the rulers when they are shown, so the bar does not cover them
      { const r = document.getElementById('ruler-h'), host = bar.offsetParent, rb = r && r.offsetHeight ? r.getBoundingClientRect() : null;
        bar.style.top = rb && host ? `${Math.max(8, Math.round(rb.bottom - host.getBoundingClientRect().top + 6))}px` : ''; }
      // as many units (tiles and panels) as the fixed width holds: the important ones first, then the others; when they
      // do not all fit, the last place is «More» and the rest go to the second row. Each row keeps the commands' order.
      const width = Math.max(0, bar.clientWidth - 20) || 620, byOrder = (l) => l.slice().sort((a, b) => a.order - b.order);
      const us = units([...placed.shown, ...placed.more], sel), need = us.reduce((t, u) => t + u.width, 0) + Math.max(0, us.length - 1) * GAP;
      let shown = us, more = [];
      if (need > width) {
        shown = []; more = []; let used = TILE; // the place of «More»
        // Delete and Duplicate are always in view (they close the row), then the important ones, then the others
        const last = (u) => u.tiles.some(t => t.id === 'edit.delete' || t.id === 'edit.duplicateGrid');
        for (const u of [...us.filter(last), ...us.filter(u => !last(u) && u.important), ...us.filter(u => !last(u) && !u.important)]) {
          // the first that does not fit sends the rest to «More» too: a less important one does not take the place of a panel
          if (!more.length && used + GAP + u.width <= width) { shown.push(u); used += GAP + u.width; } else more.push(u);
        }
      }
      shown = byOrder(shown); more = byOrder(more);
      const ids = (l) => l.flatMap(u => u.tiles.map(t => t.id));
      this.state = { layout: ctx?.layout || null, shown: ids(shown), more: ids(more), panels: [...shown, ...more].filter(u => u.panel).map(u => u.panel.id), drag: kind };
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
      const key = JSON.stringify([I18n.lang, shown, more]);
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
      row._more = more;
      over.hidden = !more.length || !bar._moreOpen;
      const mb = $('[data-bar-more]', row); if (mb) { mb.setAttribute('aria-expanded', String(!over.hidden)); mb.classList.toggle('mode-on', !over.hidden); }
      // 3. the keys
      const hrow = $('.cb-hints', bar), hkey = JSON.stringify([I18n.lang, kind, H, creating, picking, choosing, Math.min(tracing, 3)]);
      if (hrow._key !== hkey) {
        hrow._key = hkey;
        const hint = (k, t, data) => `<span class="cb-hint"${data ? ` data-hint="${data}"` : ''}>${k ? `<kbd>${esc(k)}</kbd>` : ''}${esc(t)}</span>`;
        hrow.innerHTML = tracing >= 0 ? hint(tr('hint.click'), tr(tracing ? 'hint.polyNext' : 'hint.polyFirst'), 'poly-add') +
            (tracing >= 3 ? hint(tr('hint.click'), tr('hint.polyClose'), 'poly-close') : '') +
            (tracing >= 2 ? hint('↩', tr('hint.polyOpen'), 'poly-open') : '') +
            (tracing ? hint('Esc', tr('hint.polyCancel'), 'poly-cancel') : '')
          : choosing ? `<span class="cb-hint">${esc(Chooser.hint(choosing))}</span><span class="cb-hint"><kbd>Esc</kbd>${esc(tr('hint.esc'))}</span>` : picking ? `<span class="cb-hint">${esc(tr('hint.multipartTool'))}</span><span class="cb-hint"><kbd>Esc</kbd>${esc(tr('hint.finish'))}</span>` : Object.entries(H).map(([k, t]) => `<span class="cb-hint" data-intent="${k}"><kbd>${window.Keymap ? Keymap.modLabel(k) : KEYS[k]}</kbd>${esc(t)}</span>`).join('') +
          (creating ? `<span class="cb-hint"><kbd>Esc</kbd>${esc(tr('hint.esc'))}</span>` : '');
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

  // The commands in view for the basic kinds of selection; the domains add theirs next to their inspector layouts
  // (computed-ui.js, app/multipart.js, app/uml.js, app/diagrams.js, app/script.js, shapelib.js).
  const front = ['arrange.bringToFront', 'arrange.sendToBack'];
  Kinds
    .bar('shape', { shown: ['edit.pointEditor', 'image.pan', ...front, 'edit.similarObjects', 'sagoma.unlink'], more: ['edit.connectedObjects'] })
    .bar('text', { shown: [...front, 'edit.similarObjects'], more: ['arrange.sizeToFitText', 'edit.connectedObjects'] })
    .bar('line', { shown: ['line.editLabel', 'line.toShape', ['line.swapEnds', 'arrow.swapEnds'], 'line.detachFrom', 'line.detachTo', ...front], more: ['edit.connectedObjects', 'edit.similarObjects'] })
    .bar('multi', {
      shown: ['arrange.group', 'shape.union', 'shape.difference', 'shape.intersection', 'multipart.join'],
      more: ['arrange.leftEdges', 'arrange.horizontalCenters', 'arrange.rightEdges', 'arrange.topEdges', 'arrange.verticalCenters', 'arrange.bottomEdges',
        'arrange.distributeHorizontally', 'arrange.distributeVertically', 'arrange.makeSameWidth', 'arrange.makeSameHeight'],
    })
    .bar('group', { shown: ['arrange.ungroup', ...front], more: ['edit.similarObjects'] })
    .bar('compound', { shown: ['edit.pointEditor', 'shape.restore', ...front] });
})();
