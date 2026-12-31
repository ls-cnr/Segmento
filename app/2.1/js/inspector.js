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
 *         fields: [{ label, type, property, params }], // controls built by the factory in Fields
 *         body: () => html,                     // custom sections can provide their own body
 *         update: (pane, ctx) => { … },          // shows the selection's values (ctx: sel, o, group, diagram, ui)
 *         on: { change(e, ctx) { … return true } }, // its own events, if any
 *         late: true,                            // updated after the generic values (layers, connections)
 *       })
 *     The panes of the classic inspector (js/ui-inspector.js) are described too, with their `page` (object, properties,
 *     canvas, document) and `icon`: the four pages are built from here.
 *
 *   - LAYOUTS (in the registry of kinds, js/kinds.js): which sections a kind of selection shows, in order, and its
 *     heading. A kind names its layout; the module that brings the kind declares it:
 *       Kinds.layout('computed', { sections: [['computed','open'], ['geometry','closed'], …],
 *                                  heading: ctx => ({ title, subtitle, glyph }) })
 *
 *   - BOXES (here): several sections shown as one, each with its small title. A layout names a box like a section:
 *       Inspector.box('shadows', [['shadow', ctx => …], 'textShadow'])   // title: pane.shadows; a condition hides a part
 *     The sections stay what they are (fields, events, values): a layout may still name one by itself.
 *
 * Who writes here: js/inspector.js the basic sections and layouts; js/inspector-schema.js the standard panes; js/computed-ui.js the
 * Computed shape; js/profile-ui.js the parts of a Script; js/inspector-sections.js groups; js/app/uml.js,
 * multipart.js, diagrams.js and script.js the sections of their domains.
 */
(function () {
  'use strict';
  const sections = new Map(), boxes = new Map();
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

  const sectionBody = spec => spec.fields ? Fields.inspectorRows(spec.fields) : spec.body?.() || '';

  const Inspector = {
    HEADS, opIcon, helpers: { tr, tx, ta, esc, $, $$, icon },

    // A section. Describing it again replaces it, in its place.
    section(id, spec) { sections.set(id, { id, title: 'pane.' + id, ...spec }); learn(spec.fields || [], '', id); return Inspector; },
    // A box: sections shown together. parts: [section | [section, ctx → shown]]; main: the part without its own title.
    box(id, parts, { title = 'pane.' + id, main = null } = {}) {
      boxes.set(id, { id, title, main, parts: parts.map(p => Array.isArray(p) ? { id: p[0], shown: p[1] } : { id: p, shown: null }) });
      return Inspector;
    },
    boxOf(id) { return boxes.get(id) || null; },
    boxes() { return [...boxes.values()]; },
    // The rules a declaration gives to a property (§1.5): read(o) and write(o, value, how) replace the path when the
    // value is not one property; clamp(value, relative) keeps a written value valid. Null: the plain path.
    binding(path) { return bindings.get(path) || null; },
    // The declared minimum of a numeric property: a value written outright never goes below it.
    minimum(path) { return minimums.has(path) ? minimums.get(path) : null; },
    // The name of the step of undo of a property: its own (undo), else the label of its row.
    undoName(path) { const key = undoNames.get(path); return key ? I18n.t(key) : ''; },
    // A named condition on the selection, for visible and active: fn(ctx) → true/false, or a string for an
    // inactive control with that reason.
    condition(name, fn) { conditions.set(name, fn); return Inspector; },
    // Apply visible and active to every row and button that declares them (ctx: what the conditions read).
    rules(root, ctx) {
      const test = (names, el) => {
        for (const raw of names.split(' ')) {
          const not = raw.startsWith('!'), fn = conditions.get(not ? raw.slice(1) : raw);
          if (!fn) { console.warn('Inspector: unknown condition', raw); continue; }
          const r = fn(ctx, el), holds = r === true;   // a string: does not hold, and says why
          if (holds === not) return { ok: false, reason: typeof r === 'string' && !not ? r : '' };
        }
        return { ok: true };
      };
      for (const el of root.querySelectorAll('[data-visible]')) {
        const on = test(el.dataset.visible, el).ok;
        el.classList.toggle('hidden', !on); if (el.matches('button')) el.hidden = !on;
      }
      for (const el of root.querySelectorAll('[data-active]')) {
        const r = test(el.dataset.active, el), why = r.ok ? '' : r.reason || (el.dataset.reason ? I18n.t(el.dataset.reason) : '');
        const controls = el.matches('button, input, select') ? [el] : [...el.querySelectorAll('input, button, select')];
        for (const c of controls) { c.disabled = !r.ok; }
        el.classList.toggle('disabled-row', !r.ok && el.classList.contains('irow'));
        if (el.classList.contains('irow')) el.title = why; else if (!r.ok || el.dataset.reasonShown) { el.title = why; el.dataset.reasonShown = why ? '1' : ''; }
      }
    },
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
    html(page, render) { return Inspector.list({ page }).map(s => render(s.id, s.title, s.icon, sectionBody(s), s.for || 'any')).join(''); },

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
        ctx.diagram = A.selectedDiagram();
        if (ctx.diagram) ctx.layout = 'diagram';
      }
      return ctx;
    },
    // The heading of a layout: { title, subtitle, glyph }.
    heading(ctx) { const L = Kinds.layoutOf(ctx.layout); return L?.heading ? L.heading(ctx) : { title: '', subtitle: '', glyph: 'near_me' }; },

    // A section of the modern inspector, as an element (closed until the inspector opens it).
    build(id) {
      const s = sections.get(id) || boxes.get(id); if (!s) return null;
      const el = document.createElement('section'); el.className = 'pane collapsed'; el.dataset.pane = id;
      el.innerHTML = `<header><span class="disc">▸</span><span class="pane-title"${tx(s.title)}</span><span class="pane-summary"></span></header><div class="pane-body">${sectionBody(s)}</div>`;
      Fields.bindInspectorHelp(el);
      return el;
    },
    // Show the selection in every section that has something to show; late: the sections updated after the
    // generic values of the controls.
    update(ctx, paneOf, late = false) {
      for (const s of sections.values()) {
        if ((!s.update && !s.target) || !!s.late !== late) continue;
        const pane = paneOf(s.id); if (!pane) continue;
        if (s.target) showModel(s, pane, ctx);
        if (s.update) s.update(pane, ctx);
      }
    },
    // An event inside a section, to the section: true if it took care of it.
    dispatch(type, e, ctx) {
      const id = e.target.closest?.('.pane')?.dataset.pane, s = id && sections.get(id);
      if (s?.target && writeModel(s, type, e, ctx || Inspector.context(window.App.selectedObjects()))) return true;
      return !!(s?.on?.[type] && s.on[type](e, ctx));
    },
  };

  // What the declarations tell beyond their markup: the read/write rules (params.bind) and the names for undo.
  const bindings = new Map(), undoNames = new Map(), conditions = new Map(), minimums = new Map();
  // The controls of a section with target(ctx) (the object it edits): binding 'model', identifier → { read(o),
  // write(o, value), visible(o), active(o) → true or the reason it is off, parse(text) }.
  const models = new Map();
  const ruleFn = rule => typeof rule === 'function' ? rule : null;
  function learn(fields, label = '', sid = '') {
    for (const f of fields) {
      if (!f || f.render) continue;
      const rowLabel = f.label || label;
      for (const c of f.controls || [f]) {
        const p = c.params || {};
        const props = Array.isArray(c.property) ? c.property : [c.property];
        if (p.binding === 'model' && sid) {
          const b = p.bind || {};
          models.set(sid + ':' + c.property, { type: c.type, read: b.read || (o => c.property.split('.').reduce((v, k) => v?.[k], o)),
            write: b.write, parse: b.parse, visible: ruleFn(c.visible) || ruleFn(f.visible), active: ruleFn(c.active) || ruleFn(f.active) });
        } else if (p.bind && typeof c.property === 'string') bindings.set(c.property, p.bind);
        if (typeof p.min === 'number' && typeof c.property === 'string' && /^number/.test(c.type || '')) minimums.set(c.property, p.min);
        for (const prop of props) if (typeof prop === 'string' && prop && !undoNames.has(prop)) {
          const name = f.undo || c.undo || rowLabel || p.ariaLabel;
          if (name) undoNames.set(prop, name);
        }
        if (Array.isArray(p.fields)) learn(p.fields, rowLabel, sid);
        if (Array.isArray(p.items)) learn(p.items.map(item => ({ label: item.label ?? item.text, property: item.property, params: item })), rowLabel, sid);
      }
    }
  }
  // Show the object of a section with target in its model controls: value, mixed state, visible and active.
  function showModel(s, pane, ctx) {
    const o = s.target(ctx); if (!o) return;
    const locked = !!window.App?.isLocked(o);
    for (const el of pane.querySelectorAll('[data-model]')) {
      const m = models.get(s.id + ':' + el.dataset.model); if (!m) continue;
      const row = el.closest('.irow, .field-wide') || el.closest('.field-number') || el;
      if (m.visible) row.hidden = !m.visible(o);
      const active = m.active ? m.active(o) : true, on = active === true && !locked;
      for (const c of (el.closest('.field-number') || el).querySelectorAll('input, button, select, textarea')) c.disabled = !on;
      if (el.matches('input, select, textarea')) el.disabled = !on;
      row.title = typeof active === 'string' ? active : '';
      if (el === document.activeElement && el.type !== 'checkbox') continue; // keep what the user is typing
      const value = m.read(o);
      if (el.type === 'checkbox') el.checked = !!value;
      else if (el.matches('.field-text input, textarea.field-multi')) Fields.setText(el, value);
      else if (!el.matches('input, select, textarea, button')) el.textContent = value == null ? '' : String(value); // a readout
      else el.value = value == null ? '' : String(value);
      if (el.matches('select') && window.Fields?.updateSelectPreview && el.closest('.field-select-preview')) Fields.updateSelectPreview(el);
    }
  }
  // A change or a step (− and +) in a model control: write it through the declared rule.
  function writeModel(s, type, e, ctx) {
    const el = e.target.closest?.('[data-model]'); if (!el || !['change', 'step'].includes(type)) return false;
    const m = models.get(s.id + ':' + el.dataset.model), o = s.target(ctx);
    if (!m || !o || !m.write || el.disabled) return !!m;
    let value = el.type === 'checkbox' ? el.checked : el._validValue ?? el.value; // a text with wrong lines: the right ones
    if (type === 'step') value = (Number(m.read(o)) || 0) + e.delta;
    else if (m.parse) value = m.parse(value);
    else if (/^number/.test(m.type || '')) value = Number(value);
    m.write(o, value);
    return true;
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Built-in sections of the modern inspector.
  const options = (values, prefix) => values.map(value => [value, prefix + value]);
  Inspector
    .section('arrowheads', {
      fields: [
        ...['tail', 'head'].map(property => ({ label: 'ins.' + property, type: 'select/preview', property, params: {
          options: options(HEADS, 'arrow.heads.'), ariaLabel: `arrow.${property}Kind`,
          preview: kind => Fields.arrowPreview(kind, property),
        } })),
        { label: 'ins.size', type: 'number/pair+link+slider', property: ['tailScale', 'headScale'], params: {
          first: ['arrowTail', 'arrow.tailSize'], second: ['arrowHead', 'arrow.headSize'],
          linkLabel: 'arrow.equalSizes', linkVariant: 'lock', sliders: { min: 0, max: 400, step: 1, scale: 100, unit: '%' },
        } },
      ],
    })
    .section('label', {
      fields: [
        { label: 'label.mode', type: 'select/text', property: 'labelMode', params: {
          ariaLabel: 'label.modeAria', options: options(['simple', 'pinned', 'leader', 'path'], 'label.modes.'),
        } },
        { label: 'label.pathStyle', type: 'select/text', property: 'labelPath', visible: 'labelAlongPath', params: {
          ariaLabel: 'label.pathStyleAria', options: options(['rainbow', 'skew', 'ribbon', 'stair'], 'label.paths.'),
        } },
        { label: 'label.side', type: 'select/text', property: 'labelSide', visible: 'labelAlongPath', params: {
          ariaLabel: 'label.sideAria', options: options(['above', 'on', 'below'], 'label.sides.'),
        } },
        { render: () => `<p class="hint" data-visible="labelAnchored"${tx('label.anchorHint')}</p>` },
      ],
    })
    .section('magnets', {
      fields: [{ label: 'ins.magnets', type: 'select/text', property: 'magnets', params: {
        options: [['0', 'ins.noMagnets'], ['4', 'ins.fourSides'], ['corners', 'ins.fourCorners'], ['8', 'ins.eightAround'], ['12', 'ins.twelveAround'], ['16', 'ins.sixteenAround'], ['vertices', 'ins.shapeVertices'], ['vertices-sides', 'ins.verticesAndSides'], ['lr', 'ins.leftAndRightDense'], ['tb', 'ins.topAndBottomDense'], ['dense', 'ins.denseMagnets']],
      } }],
    })
    .section('navigation', {
      fields: [{ type: 'buttons/two', property: ['guides', 'outline'], bare: true, params: { buttons: [
        { binding: 'modern-action', text: 'navigation.guides' },
        { binding: 'modern-action', text: 'navigation.outline' },
      ] } }],
    })
    .section('inheritance', {
      late: true,
      fields: [
        { type: 'slot', bare: true, params: { tag: 'p', className: 'hint', attrs: { 'data-inheritance-summary': '' } } },
        // two long commands: one full-width button each (§4.17), not a pair that cuts their text
        { type: 'buttons/one', property: 'reset-all-inheritance', bare: true, params: { binding: 'modern-action', text: 'inheritance.resetAll' } },
        { type: 'buttons/one', property: 'push-all-inheritance', bare: true, params: { binding: 'modern-action', text: 'inheritance.pushAll', title: 'inheritance.pushAllTitle' } },
      ],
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
      fields: [
        { label: 'common.name', type: 'text', property: 'name', params: { binding: 'layer-k', ariaLabel: 'layer.nameAria' } },
        { label: 'layer.state', type: 'checkbox/group', property: 'layer', params: { ariaLabel: 'pane.layer', binding: 'layer-k',
          items: ['visible', 'printable', 'locked'].map(property => ({ property, text: 'layer.' + property })) } },
        { label: 'layer.drawing', type: 'readout', property: '', params: { className: 'draw-state', attrs: { 'data-layer-draw-state': '' } } },
        { type: 'buttons/one', property: 'draw-on-layer', params: { binding: 'modern-action', icon: 'edit', text: 'layer.drawOnThis' } },
        { label: 'layer.objects', type: 'readout', property: '', params: { binding: 'layer-count' } },
        { type: 'buttons/two', property: ['duplicate-layer', 'delete-layer'], params: { buttons: [
          { binding: 'modern-action', text: 'menu.canvas.duplicateLayer' },
          { binding: 'modern-action', text: 'menu.canvas.deleteLayer' },
        ] } },
      ],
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
    .section('line-connections', {
      title: 'pane.connections', late: true,
      fields: [
        { label: 'connections.tail', type: 'readout', property: 'from', params: { binding: 'connection-end', className: 'connection-end' } },
        { label: 'connections.head', type: 'readout', property: 'to', params: { binding: 'connection-end', className: 'connection-end' } },
      ],
      update(pane, ctx) {
        const lines = ctx.sel.filter(o => o.type === 'line');
        if (!lines.length) return;
        const { objName } = window.UI.parts;
        const name = id => {
          if (!id) return tr('connections.freeEnd');
          const target = window.App.find(id);
          return target?.text || objName(target || { type: 'shape', shape: 'Rectangle' });
        };
        for (const readout of $$('[data-connection-end]', pane)) {
          const field = readout.dataset.connectionEnd;
          const names = lines.map(line => name(line[field]));
          const value = names.every(n => n === names[0]) ? names[0] : tr('common.mixed');
          readout.textContent = value;
          readout.title = value;
        }
      },
    });

  // The boxes made of several sections.
  const everySimple = ctx => ctx.sel.every(o => o.type === 'line' || window.App.textModeOf(o) === 'simple'); // Rich and Math texts have no typography
  Inspector
    .box('textLayout', ['textPosition', ['typography', everySimple]])
    // a text without an outline casts only the shadow of its letters, a shape without a text only its own
    .box('shadows', [['shadow', ctx => !ctx.sel.length || ctx.sel.some(o => !o.isText || window.ModernUI.hasOutline(o))],
      ['textShadow', ctx => !ctx.sel.length || ctx.sel.some(o => o.isText || (o.type !== 'line' && !!o.text))]])
    .box('magnetsConnections', ['magnets', 'connections'])
    .box('outline', ['shape', 'fill', 'stroke']);

  // ---------------------------------------------------------------------------------------------------------------
  // The basic layouts: a shape, a line, a text, several objects. Each row: [section, 'open' | 'closed' | 'opt',
  // condition]; open/closed: shown, open or closed the first time (then each layout remembers its own choice);
  // opt: missing until added with its "+" button (or until the object uses it); the condition says when it exists.
  const single = (ctx) => {
    const o = ctx.o, kind = ctx.ui.kind(o), M = window.Model, objName = window.UI.parts.objName;
    return {
      title: kind === 'line' ? tr('ins.connector') : objName(o),
      subtitle: kind === 'line' ? tr('ins.lineSubtitle', { from: tr(o.from ? 'ins.attached' : 'ins.free'), to: tr(o.to ? 'ins.attached' : 'ins.free') }) : kind === 'text' ? tr('ins.textSubtitle') : tr('ins.shapeSubtitle', { shape: M.shapeLabel(o.shape) }),
      glyph: kind === 'line' ? 'conversion_path' : kind === 'text' ? 'title' : 'crop_square',
    };
  };
  Kinds
    .layout('shape', { heading: single, sections: [['geometry', 'closed'], ['shape', 'open'], ['stroke', 'open'], ['fill', 'opt'], ['text', 'opt'], ['textLayout', 'closed', 'text'], ['image', 'opt'], ['shadows', 'opt'], ['magnetsConnections', 'opt'], ['action', 'opt'], ['data', 'opt'], ['note', 'opt']] })
    .layout('line', { heading: single, sections: [['stroke', 'open'], ['path', 'open'], ['arrowheads', 'opt'], ['label', 'opt'], ['text', 'opt'], ['shadow', 'opt'], ['line-connections', 'opt'], ['data', 'opt'], ['note', 'opt']] })
    .layout('text', { heading: single, sections: [['geometry', 'closed'], ['text', 'open'], ['textLayout', 'opt'], ['outline', 'opt'], ['shadows', 'opt'], ['magnetsConnections', 'opt'], ['action', 'opt'], ['data', 'opt'], ['note', 'opt']] })
    .layout('multi', {
      heading: ctx => ({ title: tr('ins.nObjects', { n: ctx.sel.length }), subtitle: tr('ins.commonProperties'), glyph: 'select_all' }),
// the order of a shape, then what concerns the lines; of only lines, the order of a line
      sections: [['geometry', 'closed', 'nonLine'], ['stroke', 'closed'], ['path', 'closed', 'allLines'], ['arrowheads', 'closed', 'allLines'], ['label', 'closed', 'allLines'], ['fill', 'closed', 'nonLine'], ['text', 'closed'], ['textLayout', 'closed', 'nonLine'],
        ['shadows', 'closed', 'nonLine'], ['shadow', 'closed', 'allLines'], ['path', 'closed', 'anyLine'], ['label', 'closed', 'anyLine'], ['line-connections', 'closed', 'allLines']],
    });

  window.Inspector = Inspector;
})();
