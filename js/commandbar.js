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
 *   1. the commands of the selection: those its kind puts in view (Kinds.bar), then «More ▾» with the others; they
 *      come from the command registry (js/commands.js), so the bar, the menus and the Commands panel stay the same;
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
  const TAIL = ['arrange.bringToFront', 'arrange.bringForward', 'arrange.sendBackward', 'arrange.sendToBack', 'edit.duplicate',
    'format.copyStyle', 'format.pasteStyle', 'arrange.lock', 'arrange.unlock', 'edit.delete'];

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
      const c = Commands.get(id);
      out.push({ id, text: label(c, given), icon: c.icon && window.Icons && Icons[c.icon] ? c.icon : null,
        on: Commands.enabled(id, sel) && !(ORDER.has(id) && sel.every(o => A().isLocked(o))), checked: c.checked ? !!c.checked(sel) : null,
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
    KEYS,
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
      const { shown, more } = B ? place(B.shown, [...B.more, ...tail], sel) : { shown: [], more: [] };
      // the keys only while something is dragged: what ⇧ ⌥ ⌘ do to that drag
      const dragging = !!(App.currentDrag && App.currentDrag());
      const kind = dragging ? dragKind(ctx) : null, H = kind ? Interact.hints(kind) : {};
      const creating = false;
      const lbar = $('#layout-bar'), layout = !!lbar && !lbar.hidden;
      const picking = App.tool === 'multipart' && !(App.currentDrag && App.currentDrag());
      const choosing = !dragging && window.Chooser ? Chooser.mode() : null;
      // inside «Edit parts» there is no Exit button: the hints say that Esc goes back to the whole object
      const focus = !!App.focusGroup && !dragging && !picking && !choosing;
      const hints = Object.keys(H).length || picking || choosing || focus ? H : null;
      bar.hidden = busy || (!shown.length && !more.length && !layout && !hints);
      // below the rulers when they are shown, so the bar does not cover them
      { const r = document.getElementById('ruler-h'), host = bar.offsetParent, rb = r && r.offsetHeight ? r.getBoundingClientRect() : null;
        bar.style.top = rb && host ? `${Math.max(8, Math.round(rb.bottom - host.getBoundingClientRect().top + 6))}px` : ''; }
      this.state = { layout: ctx?.layout || null, shown: shown.map(x => x.id), more: more.map(x => x.id), drag: kind };
      if (bar.hidden) return;
      // 0. what the Metamodel or Computed tool will insert
      let ch = $('#command-choose', bar);
      if (!ch) { ch = document.createElement('div'); ch.id = 'command-choose'; ch.className = 'cb-row cb-chooser'; $('.cb-commands', bar).before(ch); ch.addEventListener('change', (e) => { if (e.target.dataset.choose) Chooser.change(e.target); }); ch.addEventListener('click', (e) => { const b = e.target.closest('[data-choose-act]'); if (b) Chooser.act(b.dataset.chooseAct); }); ch.addEventListener('keydown', (e) => e.stopPropagation()); }
      const ckey = JSON.stringify([I18n.lang, choosing, choosing && window.ProfileLib ? ProfileLib.list().length : 0]);
      if (ch._key !== ckey) { ch._key = ckey; ch.innerHTML = choosing ? Chooser.html(choosing) : ''; }
      ch.hidden = !choosing;
      // 1. the commands
      const row = $('.cb-commands', bar);
      const key = JSON.stringify([I18n.lang, shown, more]);
      if (row._key !== key) {
        row._key = key;
        // a command with a state (the Point editor) is a toggle: lit and aria-pressed while on
        row.innerHTML = shown.map(x => `<button type="button" data-bar-cmd="${x.id}"${x.checked === null ? '' : ` aria-pressed="${x.checked}" class="${x.checked ? 'mode-on' : ''}"`}${x.on ? '' : ' disabled'}${x.icon ? ` title="${esc(x.text)}"` : ''}>${x.icon ? `<span class="cb-icon" aria-hidden="true">${Icons[x.icon]}</span>` : ''}<span class="cb-label">${esc(x.text)}</span></button>`).join('') +
          (more.length ? `<button type="button" class="cb-more" data-bar-more aria-haspopup="menu">${esc(tr('cb.more'))} ▾</button>` : '');
      }
      row.hidden = !shown.length && !more.length;
      row._more = more;
      // 3. the keys
      const hrow = $('.cb-hints', bar), hkey = JSON.stringify([I18n.lang, kind, H, creating, picking, choosing, focus]);
      if (hrow._key !== hkey) {
        hrow._key = hkey;
        hrow.innerHTML = choosing ? `<span class="cb-hint">${esc(Chooser.hint(choosing))}</span><span class="cb-hint"><kbd>Esc</kbd>${esc(tr('hint.esc'))}</span>` : picking ? `<span class="cb-hint">${esc(tr('hint.multipartTool'))}</span><span class="cb-hint"><kbd>Esc</kbd>${esc(tr('hint.finish'))}</span>` : Object.entries(H).map(([k, t]) => `<span class="cb-hint" data-intent="${k}"><kbd>${KEYS[k]}</kbd>${esc(t)}</span>`).join('') +
          (creating ? `<span class="cb-hint"><kbd>Esc</kbd>${esc(tr('hint.esc'))}</span>` : '') +
          (focus ? `<span class="cb-hint" data-hint="exit-parts"><kbd>Esc</kbd>${esc(tr('hint.exitParts'))}</span>` : '');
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
        const m = e.target.closest('[data-bar-more]'); if (!m) return;
        const r = m.getBoundingClientRect(), list = $('.cb-commands', bar)._more || [];
        window.UI.popupMenu(list.map(x => ({ label: x.text, enabled: x.on, action: () => Commands.run(x.id) })), r.left, r.bottom + 4);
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
    .bar('shape', { shown: ['edit.pointEditor', ...front, 'edit.similarObjects', 'sagoma.unlink'], more: ['edit.connectedObjects'] })
    .bar('text', { shown: [...front, 'edit.similarObjects'], more: ['arrange.sizeToFitText', 'edit.connectedObjects'] })
    .bar('line', { shown: [['line.swapEnds', 'arrow.swapEnds'], 'line.detachFrom', 'line.detachTo', ...front], more: ['edit.connectedObjects', 'edit.similarObjects'] })
    .bar('multi', {
      shown: ['arrange.group', 'shape.union', 'shape.difference', 'shape.intersection', 'multipart.join'],
      more: ['arrange.leftEdges', 'arrange.horizontalCenters', 'arrange.rightEdges', 'arrange.topEdges', 'arrange.verticalCenters', 'arrange.bottomEdges',
        'arrange.distributeHorizontally', 'arrange.distributeVertically', 'arrange.makeSameWidth', 'arrange.makeSameHeight'],
    })
    .bar('group', { shown: ['arrange.ungroup', ...front], more: ['edit.similarObjects'] })
    .bar('compound', { shown: ['edit.pointEditor', 'shape.restore', ...front] });
})();
