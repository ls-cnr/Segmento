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

/* Segmento — multipart connections: a centre with two or more branches.
 * Part of the App object (js/app.js): these methods were in js/app.js until the refactoring split it by domain
 * (docs/ANALISI_REFACTORING.md §10, phase C6). Loaded right after js/app.js. */
(function () {
  const App = window.App, M = window.Model, R = window.Render;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const tr = (k, p) => I18n.t(k, p);
  const HUB_STYLES = ['point', 'circle', 'square', 'triangle', 'label'];
  Object.assign(App, {
    /* ----- multipart connections ----- */
    // A multipart connection is a centre node (a small shape with `multipart`, drawn as a dark dot, or as a pill with
    // its label) and branches: ordinary lines from it to the shapes it joins. One branch may be the source
    // (`branch: 'source'`, no head); the others take the head of the connection (multipart.head).
    isHub(o) { return Kinds.is(o, 'hub'); },
    // In a Script, a relation is a line or the centre of a multipart connection (its type is a `multipart` relation).
    isRel(o) { return !!o && (o.type === 'line' || this.isHub(o)); },
    // The two nodes a relation joins: a line's ends; for a multipart centre, its source and its first target.
    relEnds(o) {
      if (o.type === 'line') return [this.find(o.from), this.find(o.to)];
      const bs = this.hubBranches(o), s = bs.find(l => l.branch === 'source'), t = bs.find(l => l.branch !== 'source' && l.to);
      return [s && this.find(s.to), t && this.find(t.to)];
    },
    hubBranches(hub) { return hub ? this.allObjects().filter(l => l.type === 'line' && l.from === hub.id) : []; },
    makeHub(x, y, label = '') {
      const o = this.makeShape(x - 6, y - 6, 12, 12, 'shape', { shape: 'Circle', multipart: {}, text: '' });
      o.fill = { ...o.fill, type: 'solid', color: '#1d1d1f' }; o.stroke = { ...o.stroke, color: '#1d1d1f', width: 1, pattern: 'solid' };
      o.font = { ...o.font, size: 10, bold: true, color: '#1d1d1f' }; o.shadow = null; o.magnets = null;
      if (label) { o.text = label; this.fitHub(o); }
      return o;
    },
    // The style of the centre (multipart.style): a small dot, a circle, a square, a triangle, or a label (a pill around
    // the text, with or without an outline: multipart.outline). Without a style: a label if it has a text, a dot otherwise.
    hubStyle(o) { const s = o && o.multipart && o.multipart.style; return HUB_STYLES.includes(s) ? s : (String(o && o.text || '').trim() ? 'label' : 'point'); },
    // The look follows the style (same centre).
    fitHub(o) {
      const c = M.center(o), t = String(o.text || '').trim(), st = this.hubStyle(o), dark = '#1d1d1f';
      if (st !== 'label') {
        const [shape, w, h] = { point: ['Circle', 10, 10], circle: ['Circle', 16, 16], square: ['Rectangle', 12, 12], triangle: ['Triangle', 14, 13] }[st];
        Object.assign(o, { shape, radius: 0, w, h, text: '' });
        if (o.stroke.type === 'none') o.stroke = { ...o.stroke, type: 'single', color: dark };
        o.x = c.x - o.w / 2; o.y = c.y - o.h / 2;
        return;
      }
      o.stroke = { ...o.stroke, type: o.multipart.outline === false ? 'none' : 'single' };
      if (t) { const w = Math.max(24, Math.ceil(R.measureText(t, { ...o.font, size: o.font?.size || 10 }).width + 14)), h = Math.max(16, Math.round((o.font?.size || 10) * 1.2 + 6)); Object.assign(o, { shape: 'Rectangle', radius: h / 2, w, h }); if (o.fill.color === '#1d1d1f') o.fill = { ...o.fill, color: '#ffffff' }; }
      else { Object.assign(o, { shape: 'Circle', radius: 0, w: 12, h: 12 }); if (o.fill.color === '#ffffff') o.fill = { ...o.fill, color: '#1d1d1f' }; }
      o.x = c.x - o.w / 2; o.y = c.y - o.h / 2;
    },
    makeBranch(hub, to, end, source = false) {
      const l = this.makeLine(M.center(hub), end || M.center(to), hub.id, to ? to.id : null);
      l.head = source ? 'none' : (hub.multipart.head || 'none'); l.tail = 'none';
      if (source) l.branch = 'source';
      if (hub.group) l.group = hub.group;
      return l;
    },
    // Joins the selected shapes with a multipart connection; the first one selected is its source.
    multipartJoin(ids = this.selection) {
      const shapes = ids.map(id => this.find(id)).filter(o => o && o.type !== 'line' && !o.multipart && !this.isLocked(o));
      if (shapes.length < 2) return null;
      const layer = this.layerOf(shapes[0].id); if (!layer || layer.locked) return null;
      this.checkpoint();
      const [src, ...tos] = shapes, a = M.center(src), cs = tos.map(o => M.center(o)), m = { x: cs.reduce((t, p) => t + p.x, 0) / cs.length, y: cs.reduce((t, p) => t + p.y, 0) / cs.length };
      const hub = this.makeHub((a.x + m.x) / 2, (a.y + m.y) / 2);
      if (src.group && shapes.every(o => o.group === src.group)) hub.group = src.group;
      this.addObject(hub, layer);
      this.addObject(this.makeBranch(hub, src, null, true), layer);
      for (const o of tos) this.addObject(this.makeBranch(hub, o), layer);
      this.selection = [hub.id];
      this.changed();
      return hub;
    },
    // The Multipart tool (U2): a click on the source shape, then a click on each target; a click on empty space or Esc
    // finishes. The first target creates the connection (one undo step), each further target adds a branch (one step).
    multipartPick(o) {
      const st = this.mpPick || (this.mpPick = { src: null, hub: null });
      if (!o || o.type === 'line' || o.multipart || this.isLocked(o)) { this.multipartToolEnd(); return; }
      if (!st.src) { st.src = o.id; this.select(o.id); return; }
      if (o.id === st.src) return;
      if (!st.hub) { const hub = this.multipartJoin([st.src, o.id]); if (hub) st.hub = hub.id; return; }
      const hub = this.find(st.hub); if (!hub) { this.multipartToolEnd(); return; }
      if (this.hubBranches(hub).some(l => l.to === o.id)) return;
      this.checkpoint();
      this.addObject(this.makeBranch(hub, o), this.layerOf(hub.id));
      this.selection = [hub.id];
      this.changed();
    },
    multipartToolEnd() {
      const hub = this.mpPick && this.mpPick.hub && this.find(this.mpPick.hub);
      this.mpPick = null;
      this.toolDone();
      if (hub) this.select(hub.id); else this.select([]);
    },
    // A new branch from the centre node, its end free below it (to be dragged onto a shape), selected.
    multipartAdd(hub) {
      if (!this.isHub(hub) || this.isLocked(hub)) return null;
      this.checkpoint();
      const n = this.hubBranches(hub).length, c = M.center(hub), l = this.makeBranch(hub, null, { x: c.x + (n % 2 ? 1 : -1) * 20 * Math.ceil(n / 2), y: c.y + 70 });
      this.addObject(l, this.layerOf(hub.id));
      this.selection = [l.id];
      this.changed();
      return l;
    },
    setHub(hub, k, v) {
      if (!this.isHub(hub) || this.isLocked(hub)) return;
      if (k === 'label') { v = String(v ?? '').trim(); if ((hub.text || '') === v) return; this.checkpoint(); hub.text = v;
        if (v) hub.multipart = { ...hub.multipart, style: 'label' };
        else { hub.multipart = { ...hub.multipart, style: 'point' }; hub.fill = { ...hub.fill, type: 'solid', color: '#1d1d1f' }; } // no label: back to a dot
        this.fitHub(hub); }
      else if (k === 'style') { if (!HUB_STYLES.includes(v) || this.hubStyle(hub) === v) return; this.checkpoint(); hub.multipart = { ...hub.multipart, style: v }; if (v === 'label' && !String(hub.text || '').trim()) hub.text = tr('multipart.labelDefault');
        const dark = '#1d1d1f'; hub.fill = { ...hub.fill, type: 'solid', color: v === 'circle' || v === 'label' ? '#ffffff' : dark }; hub.stroke = { ...hub.stroke, color: dark, width: v === 'circle' ? 1.5 : 1 };
        this.fitHub(hub); }
      else if (k === 'outline') { const on = v === true || v === 'true'; if ((hub.multipart.outline !== false) === on) return; this.checkpoint(); hub.multipart = { ...hub.multipart, outline: on }; this.fitHub(hub); }
      else if (k === 'head') { if ((hub.multipart.head || 'none') === v) return; this.checkpoint(); hub.multipart = { ...hub.multipart, head: v }; for (const l of this.hubBranches(hub)) if (l.branch !== 'source') l.head = v; }
      else if (k === 'source') { const l = this.find(v); if (!l || l.from !== hub.id) return; this.checkpoint(); for (const b of this.hubBranches(hub)) { if (b === l) { b.branch = 'source'; b.head = 'none'; } else if (b.branch === 'source') { delete b.branch; b.head = hub.multipart.head || 'none'; } } }
      else return;
      this.changed();
    },
  });

  // Kinds and commands of multipart connections (js/kinds.js, js/commands.js).
  // The centre has no points of its own to edit: the Point editor would turn it into a blot away from its branches.
  Kinds.trait('hub', { match: o => o.type !== 'line' && !!o.multipart, caps: { pointEdit: false, resize: false } })
    // a branch: its end at the centre does not move by hand
    .trait('branch', { match: o => o.type === 'line' && !!o.from && !!window.App && App.isHub(App.find(o.from)), caps: { detachFrom: false } })
    .kind('hub', { order: 90, match: o => Kinds.is(o, 'hub') && !(o.ptype && App.scriptOf(o)) });
  Commands.define('multipart.addBranch', { label: 'multipart.add', group: 'structure', applies: (sel) => sel.length === 1 && App.isHub(sel[0]), run: (sel) => App.multipartAdd(sel[0]) });
  Commands.define('multipart.join', { label: 'multipart.join', group: 'structure', applies: (sel) => sel.filter(o => o.type !== 'line' && !o.multipart).length >= 2, run: () => App.multipartJoin() });
  Commands.decorate('multipart.addBranch', { icon: 'plus', order: 35, important: true }).decorate('multipart.join', { icon: 'multipart', order: 35, important: true });

  // The inspector's sections and layouts of multipart connections (js/inspector.js, js/kinds.js); in js/inspector-sections.js until
  // phase C6 of the refactoring.
  {
    const { tr, tx, ta, esc, $, $$ } = Inspector.helpers;
    const A = () => window.App, M = () => window.Model, objName = (o) => window.UI.parts.objName(o);
    Inspector
      // ---- the centre node of a multipart connection: its label, the heads of its branches, new branches ----------
      .section('multipart', {
        body: () => `<div class="irow"><span class="ilabel"${tx('multipart.style')}</span><span class="ictl"><select class="popup" data-hub="style"${ta('aria-label', 'multipart.style')}>${HUB_STYLES.map(k => `<option value="${k}">${esc(tr('multipart.style.' + k))}</option>`).join('')}</select></span></div>` +
          `<div class="irow" data-hub-label-row><span class="ilabel"${tx('multipart.label')}</span><span class="ictl"><input class="field" type="text" data-hub="label"${ta('placeholder', 'multipart.labelNone')}${ta('aria-label', 'multipart.label')}></span></div>` +
          `<div class="irow" data-hub-label-row><span class="ilabel"></span><span class="ictl"><label class="check"><input type="checkbox" data-hub="outline"><span${tx('multipart.outline')}</span></label></span></div>` +
          `<div class="irow"><span class="ilabel"></span><span class="ictl"><span class="hint" data-hub-count></span></span></div>`,
        update(hp, ctx) {
          const App = A(), o = ctx.o && App.isHub(ctx.o) ? ctx.o : null; if (!o) return;
          const lab = hp.querySelector('[data-hub="label"]'); if (document.activeElement !== lab) lab.value = o.text || ''; lab.readOnly = !!(o.ptype && App.scriptOf(o));
          const st = App.hubStyle(o); hp.querySelector('[data-hub="style"]').value = st;
          for (const r of hp.querySelectorAll('[data-hub-label-row]')) r.hidden = st !== 'label';
          hp.querySelector('[data-hub="outline"]').checked = o.multipart.outline !== false;
          const bs = App.hubBranches(o);
          hp.querySelector('[data-hub-count]').textContent = tr('multipart.branches', { n: bs.length });
          for (const x of hp.querySelectorAll('[data-hub]')) x.disabled = App.isLocked(o);
        },
        on: { change(e) { const he = e.target.closest('[data-hub]'); if (!he) return false; const o = A().selectedObjects()[0]; if (A().isHub(o)) A().setHub(o, he.dataset.hub, he.type === 'checkbox' ? he.checked : he.value); return true; } },
      });
    Kinds
      // the centre node of a multipart connection
      .layout('hub', {
        sections: () => [['multipart', 'open'], ['fill', 'closed'], ['stroke', 'closed'], ...(App.selectedObjects().every(o => App.isHub(o) && App.hubStyle(o) === 'label') ? [['font', 'open']] : []), ['data', 'opt'], ['note', 'opt']],
        heading: ctx => ({ title: tr('pane.multipart'), subtitle: tr('ins.multipartSubtitle', { n: A().hubBranches(ctx.o).length }), glyph: 'hub' }),
      })
      .bar('hub', { shown: ['multipart.addBranch'] });
  }
})();
