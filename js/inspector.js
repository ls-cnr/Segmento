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

/* Segmento — the inspector built from descriptions (docs/ANALISI_REFACTORING.md §10, phase C4).
 *
 * The inspector does not know any kind of object. It asks two registries:
 *
 *   - SECTIONS (here): what a section is. Each module describes, once, the sections it brings:
 *       Inspector.section('computed', {
 *         title: 'pane.computed',               // language key of its title
 *         body: () => html,                     // its controls, built with the catalogue of fields (js/fields.js)
 *         update: (pane, ctx) => { … },          // shows the selection's values (ctx: sel, o, group, diagram, ui)
 *         on: { change(e, ctx) { … return true } }, // its own events, if any
 *         late: true,                            // updated after the generic values (layers, connections)
 *       })
 *     The panes of the classic inspector (js/ui.js) are described too, with their `page` (object, properties,
 *     canvas, document) and `icon`: the four pages are built from here.
 *
 *   - LAYOUTS (in the registry of kinds, js/kinds.js): which sections a kind of selection shows, in order, and its
 *     heading. A kind names its layout; the module that brings the kind declares it:
 *       Kinds.layout('computed', { sections: [['computed','open'], ['geometry','closed'], …],
 *                                  heading: ctx => ({ title, subtitle, glyph }) })
 *
 * Who writes here: js/inspector.js the basic sections and layouts; js/ui.js the classic panes; js/computed-ui.js the
 * Computed shape; js/profile-ui.js the parts of a Script; js/inspector-sections.js the sections of the domains still
 * inside js/app.js (UML, multipart connections, complex objects, groups), until phase C6 moves them out.
 */
(function () {
  'use strict';
  const sections = new Map();
  const tr = (...a) => I18n.t(...a), tx = (...a) => I18n.text(...a), ta = (...a) => I18n.attr(...a);
  const esc = (s) => Fields.esc(s);
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const icon = n => `<span class="ms" aria-hidden="true">${n}</span>`;
  // The heads of a line, in the order of the menus.
  const HEADS = ['none', 'filledArrow', 'openArrow', 'sharpArrow', 'hollowArrow', 'filledDiamond', 'openDiamond', 'filledCircle', 'openCircle', 'bar', 'crowFoot', 'one', 'zeroOrOne', 'oneOrMany', 'zeroOrMany'];
  // The icon of an operation with shapes (union, intersection, subtraction).
  const opIcon = (op) => {
    const a = '<rect x="2" y="2" width="10" height="10" rx="1"', b = '<circle cx="12" cy="12" r="5.5"';
    const clip = `<defs><clipPath id="op-${op}-a"><rect x="2" y="2" width="10" height="10" rx="1"/></clipPath></defs>`;
    return `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">${clip}${op === 'union' ? `${a} fill="currentColor"/>${b} fill="currentColor"/>` : op === 'intersection' ? `${a} fill="none" stroke="currentColor"/>${b} fill="none" stroke="currentColor"/><circle cx="12" cy="12" r="5.5" fill="currentColor" clip-path="url(#op-${op}-a)"/>` : `${a} fill="currentColor"/>${b} fill="#fff" stroke="currentColor"/>`}</svg>`;
  };

  const Inspector = {
    HEADS, opIcon, helpers: { tr, tx, ta, esc, $, $$, icon },

    // A section. Describing it again replaces it, in its place.
    section(id, spec) { sections.set(id, { id, title: 'pane.' + id, ...spec }); return Inspector; },
    get(id) { return sections.get(id) || null; },
    has(id) { return sections.has(id); },
    // The sections, in the order they were described; { page } keeps those of one page of the classic inspector,
    // { page: null } those of the modern inspector only.
    list(filter = {}) {
      let out = [...sections.values()];
      if ('page' in filter) out = out.filter(s => (s.page || null) === filter.page);
      return out;
    },
    // The classic panes of a page, as HTML; render(id, title, icon, body, for) draws one pane.
    html(page, render) { return Inspector.list({ page }).map(s => render(s.id, s.title, s.icon, s.body ? s.body() : '', s.for || 'any')).join(''); },

    // Which layout a selection shows, and the context its sections are updated with.
    //   one object → the layout of its kind; several → 'multi', or the layout of the group they make
    //   (a group, a reference to a custom shape, a complex object).
    context(sel, ui) {
      const A = window.App, M = window.Model;
      const ctx = { sel, o: sel.length === 1 ? sel[0] : null, group: null, diagram: null, ui, layout: '' };
      if (sel.length === 1) ctx.layout = Kinds.of(sel[0])?.layout || ui?.kind(sel[0]) || 'shape';
      else if (sel.length > 1) ctx.layout = 'multi';
      ctx.group = sel.length > 1 ? A.selectedGroup() : null;
      if (ctx.group) {
        const g = M.groupById(A.canvas(), ctx.group);
        ctx.layout = 'group';
        if (g && Kinds.ofGroup(g)?.name === 'sagomaRef' && window.ShapeLib?.find(g.sagoma)) ctx.layout = 'sagoma';
        ctx.diagram = A.selectedDiagram();
        if (ctx.diagram) ctx.layout = 'diagram';
      }
      return ctx;
    },
    // The heading of a layout: { title, subtitle, glyph }.
    heading(ctx) { const L = Kinds.layoutOf(ctx.layout); return L?.heading ? L.heading(ctx) : { title: '', subtitle: '', glyph: 'near_me' }; },

    // A section of the modern inspector, as an element (closed until the inspector opens it).
    build(id) {
      const s = sections.get(id); if (!s) return null;
      const el = document.createElement('section'); el.className = 'pane collapsed'; el.dataset.pane = id;
      el.innerHTML = `<header><span class="disc">▸</span><span class="pane-title"${tx(s.title)}</span><span class="pane-summary"></span></header><div class="pane-body">${s.body ? s.body() : ''}</div>`;
      return el;
    },
    // Show the selection in every section that has something to show; late: the sections updated after the
    // generic values of the controls.
    update(ctx, paneOf, late = false) {
      for (const s of sections.values()) {
        if (!s.update || !!s.late !== late) continue;
        const pane = paneOf(s.id); if (pane) s.update(pane, ctx);
      }
    },
    // An event inside a section, to the section: true if it took care of it.
    dispatch(type, e, ctx) {
      const id = e.target.closest?.('.pane')?.dataset.pane, s = id && sections.get(id);
      return !!(s?.on?.[type] && s.on[type](e, ctx));
    },
  };

  // ---------------------------------------------------------------------------------------------------------------
  // The basic sections of the modern inspector: their controls are those of the classic panes, moved here by
  // js/modern.js (arrows, label, magnets), or their own (connections of a line, navigation, inheritance, layer).
  Inspector
    .section('arrows', { body: () => '' })
    .section('label', { body: () => `<div class="irow"><span class="ilabel"${tx('label.mode')}</span><span class="ictl"><select class="popup" data-k="labelMode"${ta('aria-label', 'label.modeAria')}>${['simple', 'pinned', 'leader', 'path'].map(v => `<option value="${v}"${tx('label.modes.' + v)}</option>`).join('')}</select></span></div><div class="irow when-label-path"><span class="ilabel"${tx('label.pathStyle')}</span><span class="ictl"><select class="popup" data-k="labelPath"${ta('aria-label', 'label.pathStyleAria')}>${['rainbow', 'skew', 'ribbon', 'stair'].map(v => `<option value="${v}"${tx('label.paths.' + v)}</option>`).join('')}</select></span></div><div class="irow when-label-path"><span class="ilabel"${tx('label.side')}</span><span class="ictl"><select class="popup" data-k="labelSide"${ta('aria-label', 'label.sideAria')}>${['above', 'on', 'below'].map(v => `<option value="${v}"${tx('label.sides.' + v)}</option>`).join('')}</select></span></div><p class="hint when-label-anchor"${tx('label.anchorHint')}</p>` })
    .section('magnets', { body: () => '' })
    .section('hops', { body: () => `<div class="irow"><span class="ilabel"${tx('hops.crossings')}</span><span class="ictl"><select class="popup" data-k="hops"><option value="none"${tx('hops.none')}</option><option value="arc"${tx('hops.arc')}</option><option value="gap"${tx('hops.gap')}</option></select></span></div><p class="hint"${tx('hops.hint')}</p>` })
    .section('navigation', { body: () => `<button class="push" data-modern-action="guides"${tx('navigation.guides')}</button> <button class="push" data-modern-action="outline"${tx('navigation.outline')}</button>` })
    // the area: which sections follow the master area and which are its own
    .section('inheritance', {
      late: true,
      body: () => `<p class="hint" data-inheritance-summary></p><button class="push" data-modern-action="reset-all-inheritance"${tx('inheritance.resetAll')}</button> <button class="push" data-modern-action="push-all-inheritance"${ta('title', 'inheritance.pushAllTitle')}${tx('inheritance.pushAll')}</button>`,
      update(inh, ctx) {
        if (ctx.ui?.entity !== 'area') return;
        const A = window.App, M = window.Model; M.ensureInheritance(A.doc);
        const inherit = A.canvas().inherit, own = M.SECTIONS.filter(id => !inherit[id]);
        $('[data-inheritance-summary]', inh).textContent = own.length ? tr('inheritance.summary', { sections: own.map(id => ctx.ui.paneName(id)).join(', ') }) : tr('inheritance.allFollow');
        $('[data-modern-action="reset-all-inheritance"]', inh).disabled = !own.length; $('[data-modern-action="push-all-inheritance"]', inh).disabled = !own.length;
      },
    })
    // a layer chosen in the Layers panel
    .section('layer-props', {
      title: 'pane.layer', late: true,
      body: () => `<div class="irow"><span class="ilabel"${tx('common.name')}</span><span class="ictl"><input class="field" type="text" data-layer-k="name"${ta('aria-label', 'layer.nameAria')}></span></div>` +
        ['visible', 'printable', 'locked'].map(k => `<div class="irow"><span class="ilabel"></span><span class="ictl"><label class="check"><input type="checkbox" data-layer-k="${k}"><span${tx('layer.' + k)}</span></label></span></div>`).join('') +
        `<div class="irow"><span class="ilabel"${tx('layer.drawing')}</span><span class="ictl layer-facts"><span class="draw-state" data-layer-draw-state></span><button class="push" data-modern-action="draw-on-layer">${icon('edit')} <span${tx('layer.drawOnThis')}</span></button></span></div>` +
        `<div class="irow"><span class="ilabel"${tx('layer.objects')}</span><span class="ictl"><span data-layer-count></span></span></div>` +
        `<div class="irow"><span class="ilabel"></span><span class="ictl"><button class="push" data-modern-action="duplicate-layer"${tx('menu.canvas.duplicateLayer')}</button><button class="push" data-modern-action="delete-layer"${tx('menu.canvas.deleteLayer')}</button></span></div>`,
      update(pane, ctx) {
        const ui = ctx.ui, layer = ui?.selectedLayer(); if (!layer) return;
        const A = window.App, target = A.writableLayer(), drawing = target?.id === layer.id;
        for (const el of $$('[data-layer-k]', pane)) { if (el.type === 'checkbox') el.checked = !!layer[el.dataset.layerK]; else if (el !== document.activeElement) el.value = ui.layerName(layer); }
        $('[data-layer-draw-state]', pane).innerHTML = drawing ? `${icon('edit')}${esc(tr('layer.drawingLayer'))}` : esc(layer.locked ? tr('layer.lockedHint') : (target ? tr('layer.drawingOn', { name: ui.layerName(target) }) : tr('layer.noDrawingLayer')));
        $('[data-modern-action="draw-on-layer"]', pane).hidden = drawing || layer.locked;
        $('[data-layer-count]', pane).textContent = String(layer.objects.length);
        $('[data-modern-action="delete-layer"]', pane).disabled = A.canvas().layers.length < 2;
        pane.classList.remove('collapsed');
      },
    })
    // the ends of the selected lines: what they are attached to, and how to free them
    .section('line-connections', {
      title: 'pane.connections', late: true,
      body: () => `<div class="connection-summary"></div><div class="detach-actions"><button class="push" data-modern-action="detach-from"${tx('connections.detachTail')}</button><button class="push" data-modern-action="detach-to"${tx('connections.detachHead')}</button></div>`,
      update(pane, ctx) {
        const A = window.App, objName = (o) => window.UI.parts.objName(o), lines = ctx.sel.filter(o => o.type === 'line');
        if (!lines.length) return;
        const endName = field => { const names = lines.map(o => o[field] ? (A.find(o[field])?.text || objName(A.find(o[field]) || { type: 'shape', shape: 'Rectangle' })) : tr('connections.freeEnd')); return names.every(n => n === names[0]) ? names[0] : tr('common.mixed'); };
        $('.connection-summary', pane).innerHTML = `<div><span>${esc(tr('connections.tail'))}</span><b>${esc(endName('from'))}</b></div><div><span>${esc(tr('connections.head'))}</span><b>${esc(endName('to'))}</b></div>`;
        for (const [action, field] of [['detach-from', 'from'], ['detach-to', 'to']]) $(`[data-modern-action="${action}"]`, pane).disabled = !lines.some(o => o[field] && !A.isLocked(o) && !A.laidOut(o));
      },
    });

  // ---------------------------------------------------------------------------------------------------------------
  // The basic layouts: a shape, a line, a text, several objects. Each row: [section, 'open' | 'closed' | 'opt',
  // condition]; open/closed: shown, open or closed the first time (then each layout remembers its own choice);
  // opt: missing until added with its "+" button (or until the object uses it); the condition says when it exists.
  const single = (ctx) => {
    const o = ctx.o, kind = ctx.ui.kind(o), M = window.Model, objName = window.UI.parts.objName;
    return {
      title: kind === 'line' ? tr('ins.connector') : objName(o),
      subtitle: kind === 'line' ? tr('ins.lineSubtitle', { from: tr(o.from ? 'ins.attached' : 'ins.free'), to: tr(o.to ? 'ins.attached' : 'ins.free') }) : kind === 'text' ? tr('ins.textSubtitle') : tr('ins.shapeSubtitle', { shape: (o.sagoma && window.ShapeLib?.find(o.sagoma)?.name) || M.shapeLabel(o.shape) }),
      glyph: kind === 'line' ? 'conversion_path' : kind === 'text' ? 'title' : 'crop_square',
    };
  };
  Kinds
    .layout('shape', { heading: single, sections: [['geometry', 'closed'], ['shape', 'open'], ['fill', 'opt'], ['stroke', 'open'], ['text-group', 'opt'], ['typo', 'opt', 'text'], ['textshadow', 'opt', 'text'], ['shadow', 'opt'], ['image', 'opt'], ['magnets', 'opt'], ['connections', 'closed'], ['action', 'opt'], ['data', 'opt'], ['note', 'opt']] })
    .layout('line', { heading: single, sections: [['stroke', 'open'], ['line', 'open'], ['arrows', 'opt'], ['label', 'opt'], ['shadow', 'opt'], ['hops', 'opt'], ['line-connections', 'closed'], ['data', 'opt'], ['note', 'opt']] })
    .layout('text', { heading: single, sections: [['geometry', 'closed'], ['font', 'open'], ['typo', 'opt'], ['textpos', 'open'], ['outline-group', 'opt'], ['shadow', 'opt', 'outline'], ['textshadow', 'opt'], ['action', 'opt'], ['data', 'opt'], ['note', 'opt']] })
    .layout('multi', {
      heading: ctx => ({ title: tr('ins.nObjects', { n: ctx.sel.length }), subtitle: tr('ins.commonProperties'), glyph: 'select_all' }),
      sections: [['geometry', 'closed', 'nonLine'], ['align', 'open', 'nonLine'], ['group', 'open'], ['fill', 'closed', 'nonLine'], ['shadow', 'closed'], ['stroke', 'closed'], ['font', 'closed', 'nonLine'], ['textpos', 'closed', 'nonLine'], ['typo', 'closed', 'nonLine'], ['textshadow', 'closed', 'anyText'], ['arrows', 'closed', 'allLines'], ['line', 'closed', 'allLines'], ['hops', 'closed', 'anyLine'], ['label', 'closed', 'anyLine'], ['line-connections', 'closed', 'allLines']],
    });

  window.Inspector = Inspector;
})();
