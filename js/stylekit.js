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

// Stili: the user's palette of colours, fonts and favourite shapes.
// The inspector shows only these choices (plus whatever the selection already uses).
// The style belongs to the document (doc.styleKit, saved and undone with it) and travels as a .ocstyle file.
// A document without one uses the default style.
(function () {
  'use strict';
  const M = window.Model;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const tr = (k, p) => I18n.t(k, p);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (n) => `<span class="ms" aria-hidden="true">${n}</span>`;
  const FORMAT = 'segmento-style';
  const LEGACY_FORMAT = 'omniclone-style';
  const ROLES = Object.defineProperties({}, Object.fromEntries(['fill', 'stroke', 'text'].map(k => [k, { enumerable: true, get: () => tr('sk.role.' + k) }])));
  const SWATCH_PATH = { fill: 'fill.color', stroke: 'stroke.color', text: 'font.color' };
  const HEX = /^#[0-9a-f]{6}$/i;
  const CUSTOM = /^sagoma:[a-z0-9][a-z0-9_-]{0,47}$/i; // a custom shape of the document (js/shapelib.js)

  const parts = () => window.UI.parts;
  const baseFonts = () => parts().FONTS;
  function defaults() {
    const colors = [...parts().SWATCHES];
    return { format: FORMAT, version: 1, name: tr('sk.defaultName'),
      colors: { mode: 'shared', shared: [...colors], fill: [...colors], stroke: [...colors], text: [...colors] },
      names: {}, fonts: [...baseFonts()], shapes: [...M.SHAPE_NAMES] };
  }
  // Accepts anything (a file, a document) and returns a valid kit; throws only on a foreign file.
  function sanitize(raw, strict) {
    if (strict && (!raw || ![FORMAT, LEGACY_FORMAT].includes(raw.format))) throw new Error(tr('sk.err.notStyle'));
    const d = defaults(), k = raw && typeof raw === 'object' ? raw : {};
    const list = (v, ok, fallback) => { const out = Array.isArray(v) ? [...new Set(v.filter(ok))] : []; return out.length ? out : [...fallback]; };
    const col = (v, fb) => list(Array.isArray(v) ? v.map(c => String(c).toLowerCase()) : v, c => HEX.test(c), fb);
    const c = k.colors || {};
    const shared = col(c.shared, d.colors.shared);
    return { format: FORMAT, version: 1, name: String(k.name || d.name).slice(0, 60),
      colors: { mode: c.mode === 'separate' ? 'separate' : 'shared', shared,
        fill: col(c.fill, shared), stroke: col(c.stroke, shared), text: col(c.text, shared) },
      names: Object.fromEntries(Object.entries(k.names && typeof k.names === 'object' ? k.names : {}).map(([h, n]) => [String(h).toLowerCase(), String(n).trim().slice(0, 40)]).filter(([h, n]) => HEX.test(h) && n)),
      fonts: list(k.fonts, f => typeof f === 'string' && f.trim().length > 0 && f.length < 80, d.fonts).map(f => f.trim()),
      shapes: list(k.shapes, s => M.SHAPE_NAMES.includes(s) || CUSTOM.test(s), d.shapes) };
  }
  const A = () => window.App;
  const OPEN_KEY = 'segmento.styles.open', RECENT_KEY = 'segmento.styles.recent';
  // The styles that come with the app (docs/ANALISI_PANNELLO_STILI.md §5, S4); more can be added here.
  const INCLUDED = [
    ['blueprint', { colors: ['#0b3d91', '#1f5fbf', '#4a8fe7', '#9cc3f5', '#dbe9fb', '#ffffff', '#0a2540', '#f2f7fd'], fonts: ['Menlo', 'Avenir Next', 'Helvetica Neue', 'Courier New'],
      shapes: ['Rectangle', 'Circle', 'Diamond', 'Hexagon', 'Cylinder', 'Parallelogram', 'Triangle', 'Arrow'] }],
    ['pastel', { colors: ['#ffd6e0', '#ffe5b4', '#fff5ba', '#d4f0c0', '#c6e7ff', '#d9d2ff', '#f1d4ff', '#f4f4f4', '#7a6f8f', '#ffffff'], fonts: ['Avenir Next', 'Gill Sans', 'Optima', 'Helvetica Neue'],
      shapes: ['Rectangle', 'Circle', 'Cloud', 'Star', 'Hexagon', 'Diamond', 'Note', 'Callout'] }],
    ['mono', { colors: ['#000000', '#262626', '#4d4d4d', '#737373', '#999999', '#bfbfbf', '#e0e0e0', '#ffffff'], fonts: ['Helvetica', 'Times New Roman', 'Courier New', 'Georgia'],
      shapes: ['Rectangle', 'Circle', 'Diamond', 'Triangle', 'Hexagon', 'Cylinder', 'Document'] }],
  ];
  function includedKit(id) {
    const e = INCLUDED.find(([x]) => x === id); if (!e) return null;
    const d = e[1];
    return sanitize({ format: FORMAT, name: tr('sk.included.' + id), colors: { mode: 'shared', shared: d.colors }, fonts: d.fonts, shapes: d.shapes.filter(n => M.SHAPE_NAMES.includes(n)) });
  }
  // the standard colours of the new-colour pop-up: vivid, pale, greys
  const STANDARD = ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#00c7be', '#0ea5e9', '#007aff', '#5856d6',
    '#ffd5d2', '#ffe8c7', '#fff3bf', '#d3f5dc', '#c7f3f0', '#cfeefc', '#cfe4ff', '#e0dffb',
    '#000000', '#262626', '#434343', '#5e5e5e', '#7f7f7f', '#9e9e9e', '#b7b7b7', '#d0d0d0',
    '#a2845e', '#af52de', '#ff2d55', '#e0e0e0', '#ececec', '#f5f5f5', '#fafafa', '#ffffff'];
  function hsvHex({ h, s, v }) {
    const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
    return '#' + [f(5), f(3), f(1)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
  }
  function hexHsv(hex) {
    const n = parseInt(String(hex).slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    let h = 0;
    if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: (h * 60 + 360) % 360, s: max ? d / max : 0, v: max };
  }
  // Fonts installed on this computer, among the common ones (browsers do not list them): a font is there when text in
  // it measures differently from every generic fallback.
  const FONT_CANDIDATES = ['American Typewriter', 'Andale Mono', 'Arial', 'Arial Black', 'Arial Narrow', 'Arial Rounded MT Bold', 'Avenir', 'Avenir Next', 'Avenir Next Condensed',
    'Baskerville', 'Big Caslon', 'Bodoni 72', 'Bradley Hand', 'Brush Script MT', 'Calibri', 'Cambria', 'Candara', 'Century Gothic', 'Chalkboard', 'Chalkboard SE', 'Chalkduster', 'Charter',
    'Cochin', 'Comic Sans MS', 'Consolas', 'Constantia', 'Copperplate', 'Corbel', 'Courier', 'Courier New', 'DejaVu Sans', 'DejaVu Serif', 'DIN Alternate', 'DIN Condensed', 'Didot',
    'Franklin Gothic Medium', 'Futura', 'Garamond', 'Geneva', 'Georgia', 'Gill Sans', 'Helvetica', 'Helvetica Neue', 'Herculanum', 'Hoefler Text', 'Impact', 'Iowan Old Style',
    'Liberation Mono', 'Liberation Sans', 'Liberation Serif', 'Lucida Console', 'Lucida Grande', 'Lucida Sans Unicode', 'Marker Felt', 'Menlo', 'Monaco', 'Noteworthy', 'Noto Sans', 'Noto Serif',
    'Optima', 'Palatino', 'Palatino Linotype', 'Papyrus', 'Phosphate', 'Rockwell', 'Segoe Print', 'Segoe UI', 'SF Mono', 'SF Pro', 'Skia', 'Snell Roundhand', 'Tahoma', 'Times', 'Times New Roman',
    'Trattatello', 'Trebuchet MS', 'Ubuntu', 'Verdana', 'Zapfino'];
  let installed = null;
  function installedFonts() {
    if (installed) return installed;
    const c = document.createElement('canvas').getContext('2d'), probe = 'mmmmmmmmmmlliWW@#0', base = ['monospace', 'serif', 'sans-serif'];
    const w = (font) => { c.font = `72px ${font}`; return c.measureText(probe).width; };
    const ref = base.map(w);
    installed = FONT_CANDIDATES.filter(f => base.some((b, i) => w(`'${f}', ${b}`) !== ref[i]));
    return installed;
  }

  const Kit = window.StyleKit = {
    _key: undefined, _kit: null,
    // The active document's style (sanitised once per change).
    get kit() {
      const raw = A()?.doc?.styleKit, key = raw ? JSON.stringify(raw) : '';
      if (key !== this._key) { this._key = key; this._kit = raw ? sanitize(raw) : defaults(); }
      return this._kit;
    },
    init() {
      document.addEventListener('click', (e) => { if (e.target.closest?.('[data-sagoma-unlink]')) window.ShapeLib?.unlink(window.App.targets().map(o => o.id)); });
      this.applyInspector(); this._shown = this.viewKey();
      // undo/redo, opening a file and switching tabs all go through App.changed()
      A().on(() => { const v = this.viewKey(); if (v !== this._shown) { this._shown = v; this.applyInspector(); this.render(); } });
    },
    viewKey() { const k = this.kit; void k; return this._key + '|' + JSON.stringify(A()?.doc?.shapes || []); },
    /* custom shapes in the style */
    isCustom: (n) => CUSTOM.test(String(n)),
    shapeDef(n) { return this.isCustom(n) ? window.ShapeLib?.find(n.slice(7)) || null : null; },
    shapeName(n) { return this.isCustom(n) ? (this.shapeDef(n)?.name || n.slice(7)) : M.shapeLabel(n); },
    shapeIconOf(n, size) { return this.isCustom(n) ? window.ShapeLib.icon(this.shapeDef(n), size) : this.shapeIcon(n, size); },
    kitShapes() { return this.kit.shapes.filter(n => !this.isCustom(n) || this.shapeDef(n)); },
    library() { return [...M.SHAPE_NAMES, ...(window.ShapeLib?.defs() || []).filter(window.ShapeLib.simple).map(d => 'sagoma:' + d.id)]; },
    // One undo step that may change both the style and the document's custom shapes.
    withDoc(fn) {
      const app = A(); app.checkpoint();
      const k = JSON.parse(JSON.stringify(this.kit));
      fn(k, app.doc);
      app.doc.styleKit = sanitize(k); app.changed();
    },
    // A style with the definitions of its custom shapes (.ocstyle version 2, recent styles).
    bundle(kit) {
      const k = JSON.parse(JSON.stringify(kit)), defs = k.shapes.filter(n => this.isCustom(n)).map(n => this.shapeDef(n)).filter(Boolean);
      if (defs.length) { k.version = 2; k.customShapes = defs; } else k.version = 1;
      return k;
    },
    // Gives the document a style, adding the custom shapes it brings (renamed if the document has another with that id).
    adopt(raw) {
      const kit = sanitize(raw), defs = (Array.isArray(raw?.customShapes) ? raw.customShapes : []).map(d => window.ShapeLib?.clean(d)).filter(Boolean);
      this.withDoc((k, doc) => {
        const ids = defs.length ? window.ShapeLib.merge(doc, defs) : [], map = new Map(defs.map((d, i) => ['sagoma:' + d.id, 'sagoma:' + ids[i]]));
        Object.assign(k, kit, { shapes: kit.shapes.map(n => map.get(n) || n) });
      });
      return this.kit;
    },
    colorsFor(role) { const c = this.kit.colors; return c.mode === 'shared' ? c.shared : c[role]; },
    isDefault() { return !A()?.doc?.styleKit; },
    set(kit) { A().checkpoint(); A().doc.styleKit = sanitize(kit); A().changed(); },
    update(fn) { const k = JSON.parse(JSON.stringify(this.kit)); fn(k); this.set(k); },
    reset() { if (this.isDefault()) return; A().checkpoint(); delete A().doc.styleKit; A().changed(); },
    serialize() { return JSON.stringify(this.bundle(this.kit), null, 2); },

    /* ---------- inspector ---------- */
    // Rebuilds the colour swatches, the font menu and the shape picker from the kit.
    applyInspector() {
      if (!this.kit) return;
      const ins = $('#inspector'); if (!ins) return;
      const scope = [ins, $('#property-store')].filter(Boolean);
      const each = (sel, fn) => scope.forEach(r => $$(sel, r).forEach(fn));
      // the font pane gets its own row of swatches, after the colour well
      each('[data-k="font.color"]', well => {
        const row = well.closest('.irow'); if (!row || row.nextElementSibling?.querySelector('[data-swatch="font.color"]')) return;
        row.insertAdjacentHTML('afterend', '<div class="irow font-swatches"><span class="ilabel"></span><span class="ictl"><span class="swatches" data-swatch="font.color"></span></span></div>');
      });
      for (const [role, path] of [...Object.entries(SWATCH_PATH), ['fill', 'fill.color2']]) // the gradient's second colour uses the fill colours too
        each(`.swatches[data-swatch="${path}"]`, s => { s.innerHTML = this.colorsFor(role).map(c => `<i style="background:${c}" data-c="${c}" title="${esc(this.colorLabel(c))}"></i>`).join(''); });
      each('.shape-picker', p => {
        if (!p.nextElementSibling?.matches('.sagoma-ref')) p.insertAdjacentHTML('afterend', '<div class="sagoma-ref" hidden><span class="sagoma-ref-t"></span><button type="button" class="push" data-sagoma-unlink></button></div>');
        $$('[data-sagoma]', p).forEach(b => b.remove());
        for (const d of (window.ShapeLib?.defs() || []).filter(window.ShapeLib.simple))
          p.insertAdjacentHTML('beforeend', `<button data-shape="sagoma:${esc(d.id)}" data-sagoma="${esc(d.id)}" title="${esc(d.name)}" aria-label="${esc(d.name)}">${window.ShapeLib.icon(d, 26)}</button>`);
      });
      each('select[data-k="font.family"]', sel => { sel.innerHTML = this.kit.fonts.map(f => `<option value="${esc(f)}" style="font-family:'${esc(f)}'">${esc(f)}</option>`).join(''); });
      this.syncSelection();
    },
    // Values the selection already uses stay available even if the style leaves them out.
    syncSelection() {
      if (!this.kit) return;
      const A = window.App, ts = A?.targets ? A.targets() : [];
      const used = (get) => [...new Set(ts.map(get).filter(Boolean))];
      const fonts = used(o => o.font?.family), shapes = used(o => o.type !== 'line' && (o.sagoma ? 'sagoma:' + o.sagoma : o.shape));
      $$('select[data-k="font.family"]').forEach(sel => {
        $$('option[data-extra]', sel).forEach(o => o.remove());
        for (const f of fonts) if (!this.kit.fonts.includes(f)) sel.insertAdjacentHTML('beforeend', `<option value="${esc(f)}" data-extra title="${esc(tr('sk.notInStyle'))}">${esc(tr('sk.outOfStyle', { font: f }))}</option>`);
      });
      $$('.shape-picker').forEach(p => { // the style's shapes first, in its order
        const by = new Map($$('[data-shape]', p).map(b => [b.dataset.shape, b]));
        for (const n of [...this.kit.shapes, ...this.library().filter(n => !this.kit.shapes.includes(n))]) { const b = by.get(n); if (b) p.append(b); }
      });
      $$('.shape-picker [data-shape]').forEach(b => { b.hidden = !this.kit.shapes.includes(b.dataset.shape) && !shapes.includes(b.dataset.shape); });
      // a referenced custom shape: its outline comes from the shape; Unlink makes it a copy
      const SLr = window.ShapeLib, rg = SLr ? [...new Set(ts.map(o => SLr.refGroup(o)).filter(Boolean))] : [];
      const refs = [...ts.filter(o => o.type !== 'line' && o.sagoma), ...rg], one = refs.length && refs.every(o => o.sagoma === refs[0].sagoma) ? SLr?.find(refs[0].sagoma) : null;
      $$('.shape-picker + .sagoma-ref').forEach(box => {
        box.hidden = !refs.length;
        if (!refs.length) return;
        $('.sagoma-ref-t', box).textContent = one ? tr('shp.refNote', { name: one.name }) : tr('shp.refNoteMany', { n: refs.length });
        const b = $('[data-sagoma-unlink]', box); b.textContent = tr('shp.unlink'); b.title = tr('shp.unlinkHint'); b.disabled = ts.every(o => window.App.isLocked(o));
      });
      // «Save the selection as a shape» follows the selection
      const sv = $('#style-panel [data-sk-action="save-shape"]');
      if (sv) { const ok = !!this.selectedShape(); sv.disabled = !ok; if (ok) sv.removeAttribute('title'); else sv.title = tr('shp.selectOne'); }
    },

    /* ---------- panel (docs/ANALISI_PANNELLO_STILI.md §2) ----------
       A card with the style's name opens the style menu (included and recent styles, rename, file, reset); colours,
       fonts and shapes are sections that close to a summary, like the inspector's. Every change is one undo step. */
    host() {
      let el = $('#style-panel');
      if (!el) {
        el = document.createElement('div'); el.id = 'style-panel'; el.hidden = true;
        ($('#modern-panel-content') || $('#sidebar')).after(el);
        el.addEventListener('click', (e) => this.onClick(e));
        el.addEventListener('change', (e) => this.onChange(e));
        el.addEventListener('input', (e) => this.onInput(e));
        el.addEventListener('keydown', (e) => this.onKey(e));
        el.addEventListener('dragstart', (e) => this.onDragStart(e));
        el.addEventListener('dblclick', (e) => this.onDblClick(e));
        el.addEventListener('dragover', (e) => this.onDragOver(e));
        el.addEventListener('dragleave', (e) => { e.target.closest?.('[data-sk-item]')?.classList.remove('drop-before', 'drop-after'); });
        el.addEventListener('drop', (e) => this.onDrop(e));
        el.addEventListener('dragend', () => $$('.drop-before,.drop-after', el).forEach(x => x.classList.remove('drop-before', 'drop-after')));
        el.addEventListener('pointerdown', (e) => this.onPointer(e));
        document.addEventListener('pointerdown', (e) => { // the menu and the pop-ups close on a click elsewhere
          if (!this.ui.menu && !this.ui.pop) return;
          if (e.target.closest?.('.sk-menu,.sk-pop,[data-sk-action="menu"],[data-sk-action="new-color"],[data-sk-action="add-font"],[data-sk-action="add-shape"],[data-sk-action="save-shape"]')) return;
          this.ui.menu = false; this.ui.pop = null; this.render();
        }, true);
      }
      return el;
    },
    // What the panel shows that is not the style: open sections, the colour picked, menus and pop-ups.
    ui: { open: null, sel: null, tab: 'fill', menu: false, pop: null, renaming: false, nc: null, fontQ: '', fontI: 0, shapeName: '' },
    openSections() {
      if (!this.ui.open) { try { this.ui.open = JSON.parse(localStorage.getItem(OPEN_KEY)) || { colors: true }; } catch (e) { this.ui.open = { colors: true }; } }
      return this.ui.open;
    },
    toggleSection(s) { const o = this.openSections(); o[s] = !o[s]; try { localStorage.setItem(OPEN_KEY, JSON.stringify(o)); } catch (e) { /* this session only */ } this.render(); },
    roleNow() { return this.kit.colors.mode === 'shared' ? 'shared' : this.ui.tab; },
    // the objects of this area that use a colour (for its role; any colour role in a single palette)
    usersOf(hex, role) {
      const paths = role === 'shared' ? Object.values(SWATCH_PATH) : [SWATCH_PATH[role]];
      const get = (o, p) => p.split('.').reduce((v, k) => v && v[k], o);
      return (A()?.canvas()?.layers || []).flatMap(l => l.objects).filter(o => paths.some(p => String(get(o, p) || '').toLowerCase() === hex));
    },
    fontsInUse() {
      const out = new Set();
      for (const c of A()?.doc?.canvases || []) for (const l of c.layers) for (const o of l.objects) if (o.font?.family) out.add(o.font.family);
      return out;
    },
    shapeIcon(n, size = 22) { return `<svg viewBox="-2 -2 24 20" width="${size}" height="${Math.round(size * 20 / 24)}"><path d="${M.SHAPES[n](20, 16, 3, {})}" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>`; },
    render() {
      const el = $('#style-panel'); if (!el || el.hidden) return;
      const k = this.kit, c = k.colors, open = this.openSections(), u = this.ui;
      const sep = c.mode !== 'shared', role = this.roleNow(), list = c[role];
      if (u.sel && (u.sel.role !== role || !list.includes(u.sel.hex))) u.sel = null;
      const head = (s, title, ic, summary, count) => `<header class="sk-head" data-sk-toggle="${s}" role="button" tabindex="0" aria-expanded="${!!open[s]}"><span class="disc">›</span>${icon(ic)}<span class="sk-title">${esc(title)}</span><span class="sk-sum">${open[s] ? `<small>${esc(count)}</small>` : summary}</span></header>`;
      const more = (n) => n > 0 ? `<small>+${n}</small>` : '';
      // colours
      const all = sep ? [...new Set([...c.fill, ...c.stroke, ...c.text])] : c.shared;
      const colSum = `<span class="sk-dots">${all.slice(0, 6).map(x => `<i style="background:${x}"></i>`).join('')}</span>${more(all.length - 6)}`;
      const sel = u.sel, users = sel ? this.usersOf(sel.hex, role) : [];
      const colors = `<section class="sk-sec${open.colors ? ' open' : ''}" data-sk-section="colors">${head('colors', tr('sk.colors'), 'palette', colSum, sep ? tr('sk.nPalettes', { n: 3 }) : String(c.shared.length))}
        <div class="sk-body">
          <label class="sk-switch"><span>${esc(tr('sk.separateSwitch'))}</span><input type="checkbox" role="switch" data-sk-separate${sep ? ' checked' : ''}></label>
          ${sep ? `<div class="seg sk-tabs" role="tablist">${['fill', 'stroke', 'text'].map(r => `<button type="button" role="tab" data-sk-tab="${r}" class="${u.tab === r ? 'on' : ''}" aria-selected="${u.tab === r}">${esc(ROLES[r])}</button>`).join('')}</div>` : ''}
          <div class="sk-swatches" data-sk-role="${role}" data-sk-list="colors">${list.map(x => `<button type="button" class="sk-chip${sel && sel.hex === x ? ' on' : ''}" draggable="true" data-sk-item="${x}" data-sk-color="${x}" title="${esc(this.colorLabel(x))}" aria-label="${esc(this.colorLabel(x))}" aria-pressed="${!!(sel && sel.hex === x)}"><i style="background:${x}"></i></button>`).join('')}<button type="button" class="sk-add" data-sk-action="new-color" title="${esc(tr('sk.addColor'))}" aria-label="${esc(tr('sk.addColor'))}">${icon('add')}</button></div>
          ${u.pop === 'color' ? this.newColorPop() : ''}
          ${sel ? `<div class="sk-cur"><i style="background:${sel.hex}"></i><input class="field sk-cname" data-sk-color-name value="${esc(k.names[sel.hex] || '')}" placeholder="${esc(tr('sk.colorNoName'))}" aria-label="${esc(tr('sk.colorName'))}"><input class="field sk-chex" data-sk-color-hex value="${sel.hex.toUpperCase()}" aria-label="${esc(tr('sk.colorHex'))}" spellcheck="false"><button type="button" class="sk-icon" data-sk-action="remove-color" title="${esc(tr('sk.removeColor', { col: sel.hex }))}" aria-label="${esc(tr('sk.removeColor', { col: sel.hex }))}">${icon('delete')}</button></div>
          <div class="sk-use"><span data-sk-users>${esc(users.length ? tr(users.length === 1 ? 'sk.usedBy1' : 'sk.usedBy', { n: users.length }) : tr('sk.unused'))}</span>${users.length ? `<button type="button" class="sk-link" data-sk-action="select-users">${esc(tr('sk.selectUsers'))}</button>` : ''}</div>` : ''}
          <p class="hint">${esc(tr(sep ? 'sk.separateHint2' : 'sk.dragColorsHint'))}</p>
        </div></section>`;
      // fonts
      const inUse = this.fontsInUse();
      const fonts = `<section class="sk-sec${open.fonts ? ' open' : ''}" data-sk-section="fonts">${head('fonts', tr('sk.fonts'), 'text_fields', `<span class="sk-fsum">${esc(k.fonts.slice(0, 2).join(', '))}</span>${more(k.fonts.length - 2)}`, String(k.fonts.length))}
        <div class="sk-body">
          <div class="sk-fonts" data-sk-list="fonts">${k.fonts.map(f => `<div class="sk-font" draggable="true" data-sk-item="${esc(f)}" data-sk-font="${esc(f)}"><span class="grip" aria-hidden="true">⠿</span><span class="fname" style="font-family:'${esc(f)}'">${esc(f)}</span>${inUse.has(f) ? `<small>${esc(tr('sk.inUse'))}</small>` : ''}<button type="button" data-sk-remove-font="${esc(f)}" title="${esc(tr('sk.removeFont', { name: f }))}" aria-label="${esc(tr('sk.removeFont', { name: f }))}">×</button></div>`).join('')}</div>
          <button type="button" class="sk-pill" data-sk-action="add-font">${icon('add')} ${esc(tr('sk.addFont'))}</button>
          ${u.pop === 'font' ? this.fontPop() : ''}
        </div></section>`;
      // shapes (built-in and custom ones of the document)
      const ks = this.kitShapes(), avail = this.library().filter(n => !k.shapes.includes(n)), one = this.selectedShape();
      const custom = ks.filter(n => this.isCustom(n));
      const shapes = `<section class="sk-sec${open.shapes ? ' open' : ''}" data-sk-section="shapes">${head('shapes', tr('sk.shapes'), 'shapes', `<span class="sk-ssum">${ks.slice(0, 4).map(n => this.shapeIconOf(n, 14)).join('')}</span>${more(ks.length - 4)}`, String(ks.length))}
        <div class="sk-body">
          <div class="sk-shapes" data-sk-list="shapes">${ks.map(n => `<div class="sk-shape${this.isCustom(n) ? ' custom' : ''}" draggable="true" data-sk-item="${esc(n)}" data-sk-shape="${esc(n)}" title="${esc(this.shapeName(n))}">${this.shapeIconOf(n, 22)}<button type="button" data-sk-remove-shape="${esc(n)}" title="${esc(tr('sk.removeShape', { name: this.shapeName(n) }))}" aria-label="${esc(tr('sk.removeShape', { name: this.shapeName(n) }))}">×</button></div>`).join('')}${avail.length ? `<button type="button" class="sk-shape sk-add-shape" data-sk-action="add-shape" title="${esc(tr('sk.addShape'))}" aria-label="${esc(tr('sk.addShape'))}">${icon('add')}</button>` : ''}</div>
          ${u.pop === 'shape' ? `<div class="sk-pop sk-shape-pop" role="dialog" aria-label="${esc(tr('sk.addShape'))}"><div class="sk-shapes">${avail.map(n => `<button type="button" class="sk-shape${this.isCustom(n) ? ' custom' : ''}" data-sk-add-shape="${esc(n)}" title="${esc(this.shapeName(n))}" aria-label="${esc(this.shapeName(n))}">${this.shapeIconOf(n, 22)}</button>`).join('')}</div></div>` : ''}
          ${u.pop === 'save-shape' ? this.saveShapePop() : ''}
          <div class="sk-shape-actions">
            <button type="button" class="push" data-sk-action="save-shape"${one ? '' : ` disabled title="${esc(tr('shp.selectOne'))}"`}>${icon('add')} ${esc(tr('shp.saveSel'))}</button>
            <button type="button" class="push" data-sk-action="import-shapes">${icon('upload')} ${esc(tr('shp.import'))}</button>
            <button type="button" class="push" data-sk-action="export-shapes"${custom.length ? '' : ` disabled title="${esc(tr('shp.noneToExport'))}"`}>${icon('download')} ${esc(tr('shp.export'))}</button>
          </div>
          <p class="hint">${esc(tr('shp.hint'))}</p>
          <input type="file" data-sk-shapes-file hidden>
        </div></section>`;
      const sub = this.isDefault() ? tr('sk.defaultStyle') : tr('sk.docStyle');
      el.innerHTML = `<div class="sk">
        <p class="sk-sub">${esc(tr('sk.subtitle'))}</p>
        <div class="sk-card-wrap"><div class="sk-card${u.menu ? ' on' : ''}" data-sk-action="menu" role="button" tabindex="0" aria-haspopup="menu" aria-expanded="${u.menu}"><span class="sk-aa">Aa</span><span class="sk-card-t">${u.renaming ? `<input class="field" type="text" data-sk-name value="${esc(k.name)}" aria-label="${esc(tr('sk.name'))}">` : `<strong data-sk-title>${esc(k.name)}</strong>`}<small>${esc(sub)}</small></span>${icon('expand_more')}</div>
        ${u.menu ? this.menu() : ''}</div>
        ${colors}${fonts}${shapes}
        <input type="file" data-sk-file hidden></div>`;
      if (u.renaming) { const i = $('[data-sk-name]', el); i.focus(); i.select(); }
      if (u.pop === 'font') { const i = $('[data-sk-font-search]', el); if (i && document.activeElement !== i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
      if (u.pop === 'color') this.paintPicker();
    },
    // The one shape a «Save as shape» would use: a single shape (not a line, a text, a group or a Computed shape).
    // What «Save as shape» starts from: one shape, or one whole group (not a complex object) → { gid, objs, name }.
    selectedShape() {
      const app = A(), sel = app?.selection || [];
      const gid = sel.length > 1 && app.selectedGroup ? app.selectedGroup() : null;
      if (gid) {
        const c = app.canvas(), g = M.groupById(c, gid);
        if (!g || g.layout) return null;
        const objs = M.groupObjects(c, gid);
        return objs.some(o => o.type !== 'line' && o.shape !== 'Computed') ? { gid, objs, name: g.sagoma ? (window.ShapeLib.find(g.sagoma)?.name || g.name) : g.name } : null;
      }
      if (sel.length !== 1) return null;
      const o = app.find(sel[0]);
      return o && o.type !== 'line' && !o.isText && o.shape !== 'Computed' ? o : null;
    },
    saveShapePop() {
      const v = this.ui.shapeName, same = (window.ShapeLib?.defs() || []).find(d => d.name.toLowerCase() === v.trim().toLowerCase());
      return `<div class="sk-pop sk-save-pop" role="dialog" aria-label="${esc(tr('shp.saveSel'))}">
        <div class="sk-pop-label">${esc(tr('shp.name'))}</div>
        <input class="field" data-sk-shape-name value="${esc(v)}" aria-label="${esc(tr('shp.name'))}">
        <p class="hint" data-sk-shape-note>${same ? esc(tr('shp.replaceNote', { name: same.name, n: window.ShapeLib.usedBy(same.id) })) : esc(tr(this.selectedShape()?.gid ? 'shp.saveNoteGroup' : 'shp.saveNote'))}</p>
        <div class="sk-pop-foot"><button type="button" class="push" data-sk-action="cancel-shape">${esc(tr('common.cancel'))}</button><button type="button" class="push default" data-sk-action="confirm-shape"${v.trim() ? '' : ' disabled'}>${esc(tr(same ? 'shp.replace' : 'shp.save'))}</button></div></div>`;
    },
    saveShape() {
      const o = this.selectedShape(), name = this.ui.shapeName.trim(); if (!o || !name) return;
      const SL = window.ShapeLib, same = SL.defs().find(d => d.name.toLowerCase() === name.toLowerCase());
      const made = o.gid ? SL.fromGroup(o.objs, name) : { def: SL.fromObject(A().find(o.id), name), lost: [] };
      if (!made || !made.def) return;
      // a simple shape and one with several parts cannot replace each other: the shapes that use it would break
      if (same && SL.multi(same) !== SL.multi(made.def)) { this.flash(tr(SL.multi(same) ? 'shp.err.isMulti' : 'shp.err.isSimple', { name: same.name })); return; }
      let id;
      this.withDoc((k, doc) => {
        const def = made.def;
        doc.shapes = doc.shapes || [];
        if (same) { def.id = same.id; def.name = same.name; doc.shapes[doc.shapes.findIndex(d => d.id === same.id)] = def; }
        else { def.id = SL.uniqueId(name, new Set(doc.shapes.map(d => d.id))); doc.shapes.push(def); }
        id = def.id;
        // the shapes that refer to it follow the new outline (their box stays); copies and the source stay as they are
        for (const u of SL.users(id)) A().keepMagnets(u, () => { const b = { x: u.x, y: u.y, w: u.w, h: u.h }; SL.apply(u, def); Object.assign(u, b); });
        for (const { c, g } of SL.groupUsers(id)) SL.rebuildGroup(c, g, def);
        if (!k.shapes.includes('sagoma:' + id)) k.shapes.push('sagoma:' + id);
      });
      this.ui.pop = null; this.render();
      const lost = (made.lost || []).map(x => tr('shp.lost.' + x)).join(', ');
      this.flash(tr(same ? 'shp.replaced' : 'shp.saved', { name: same ? same.name : name }) + (lost ? ' · ' + tr('shp.lostNote', { what: lost }) : ''));
    },
    async importShapes(file) {
      const SL = window.ShapeLib;
      try {
        const r = await SL.readFile(file);
        if (!r.defs.length) { this.flash(tr('shp.err.none', { name: file.name })); return; }
        this.withDoc((k, doc) => { for (const id of SL.merge(doc, r.defs)) if (!k.shapes.includes('sagoma:' + id)) k.shapes.push('sagoma:' + id); });
        const lost = (r.lost || []).map(x => tr('shp.lost.' + x)).join(', ');
        this.flash(tr(r.defs.length === 1 ? 'shp.imported1' : 'shp.imported', { n: r.defs.length, name: r.defs[0].name }) + (lost ? ' · ' + tr('shp.lostNote', { what: lost }) : ''));
      } catch (err) {
        this.flash(err.ogclone ? `«${file.name}» ${err.message}` : err.message);
      }
    },
    async exportShapes() {
      const defs = this.kitShapes().filter(n => this.isCustom(n)).map(n => this.shapeDef(n));
      if (!defs.length) return;
      const name = `${this.kit.name.replace(/[\\/:*?"<>|]+/g, '-') || 'Sagome'}.ocshapes`;
      await this.saveAs(name, window.ShapeLib.serialize(defs), 'ocshapes', tr('shp.fileType'), tr('shp.exported', { name, n: defs.length }));
    },
    colorLabel(hex) { const n = this.kit.names[hex]; return n ? `${n} · ${hex.toUpperCase()}` : hex.toUpperCase(); },

    /* the style menu: included and recent styles, then the style as a whole */
    menu() {
      const cur = this.kit, isDef = this.isDefault(), same = (k) => !isDef && k.name === cur.name && JSON.stringify(sanitize(k).colors) === JSON.stringify(cur.colors);
      const items = [['default', tr('sk.defaultName'), isDef], ...INCLUDED.map(([id]) => ['inc:' + id, includedKit(id).name, same(includedKit(id))]),
        ...this.recents().map((k, i) => ['rec:' + i, k.name, same(k)])];
      return `<div class="sk-menu" role="menu">
        <div class="sk-mhead">${esc(tr('sk.recentStyles'))}</div>
        ${items.map(([id, name, on]) => `<button type="button" role="menuitemradio" aria-checked="${on}" data-sk-pick="${esc(id)}" class="${on ? 'on' : ''}"><span class="sk-aa">Aa</span><span>${esc(name)}</span>${on ? icon('check') : ''}</button>`).join('')}
        <hr><button type="button" role="menuitem" data-sk-action="rename">${icon('edit')}${esc(tr('sk.rename'))}</button>
        <button type="button" role="menuitem" data-sk-action="save">${icon('download')}${esc(tr('sk.saveFile'))}</button>
        <button type="button" role="menuitem" data-sk-action="load">${icon('folder_open')}${esc(tr('sk.loadFile'))}</button>
        <hr><button type="button" role="menuitem" data-sk-action="reset"${isDef ? ' disabled' : ''}>${icon('restart_alt')}${esc(tr('sk.reset'))}</button></div>`;
    },
    recents() { try { const v = JSON.parse(localStorage.getItem(RECENT_KEY)); return Array.isArray(v) ? v.filter(k => k && typeof k === 'object').map(k => Object.assign(sanitize(k), Array.isArray(k.customShapes) ? { customShapes: k.customShapes } : {})) : []; } catch (e) { return []; } },
    remember(kit) {
      if (!kit || INCLUDED.some(([id]) => includedKit(id).name === kit.name)) return;
      const k = this.bundle(sanitize(kit)), list = this.recents().filter(x => x.name !== k.name);
      list.unshift(k);
      try { localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 6))); } catch (e) { /* this session only */ }
    },
    pick(id) {
      if (id === 'default') { if (!this.isDefault()) this.remember(this.kit); this.reset(); return; }
      const k = id.startsWith('inc:') ? includedKit(id.slice(4)) : this.recents()[+id.slice(4)];
      if (!k) return;
      if (!this.isDefault()) this.remember(this.kit);
      this.adopt(k); this.flash(tr('sk.loaded', { name: k.name }));
    },

    /* the new-colour pop-up: standard colours, a picker (saturation and value, hue), the hex code */
    newColorPop() {
      const nc = this.ui.nc || (this.ui.nc = { h: 199, s: 0.94, v: 0.91 }), hex = this.ncHex();
      return `<div class="sk-pop sk-color-pop" role="dialog" aria-label="${esc(tr('sk.newColor'))}">
        <div class="sk-pop-head"><strong>${esc(tr('sk.newColor'))}</strong><button type="button" class="sk-link" data-sk-action="system-color">${esc(tr('sk.systemPicker'))}</button><input type="color" data-sk-system-color value="${hex}" hidden></div>
        <div class="sk-pop-label">${esc(tr('sk.standardColors'))}</div>
        <div class="sk-std">${STANDARD.map(x => `<button type="button" data-sk-std="${x}" style="background:${x}" title="${x.toUpperCase()}" aria-label="${x.toUpperCase()}"></button>`).join('')}</div>
        <div class="sk-pop-label">${esc(tr('sk.picker'))}</div>
        <div class="sk-sv" data-sk-sv style="background-color:hsl(${nc.h},100%,50%)"><span class="knob" style="left:${nc.s * 100}%;top:${(1 - nc.v) * 100}%"></span></div>
        <input type="range" class="sk-hue" data-sk-hue min="0" max="359" value="${Math.round(nc.h)}" aria-label="${esc(tr('sk.hue'))}">
        <div class="sk-nrow"><i data-sk-nc-preview style="background:${hex}"></i><input class="field" data-sk-nc-hex value="${hex.toUpperCase()}" aria-label="${esc(tr('sk.colorHex'))}" spellcheck="false"></div>
        <div class="sk-pop-foot"><button type="button" class="push" data-sk-action="cancel-color">${esc(tr('common.cancel'))}</button><button type="button" class="push default" data-sk-action="add-color">${esc(tr('common.add'))}</button></div></div>`;
    },
    paintPicker() {
      const el = this.host(), nc = this.ui.nc, hex = this.ncHex();
      const sv = $('[data-sk-sv]', el); if (!sv) return;
      sv.style.backgroundColor = `hsl(${nc.h},100%,50%)`; const kn = $('.knob', sv); kn.style.left = nc.s * 100 + '%'; kn.style.top = (1 - nc.v) * 100 + '%';
      $('[data-sk-nc-preview]', el).style.background = hex;
      const hx = $('[data-sk-nc-hex]', el); if (document.activeElement !== hx) hx.value = hex.toUpperCase();
      const hue = $('[data-sk-hue]', el); if (document.activeElement !== hue) hue.value = Math.round(nc.h);
    },
    ncHex() { return this.ui.ncExact || hsvHex(this.ui.nc); },
    addColor(hex) {
      hex = String(hex || '').toLowerCase(); if (!HEX.test(hex)) { this.flash(tr('sk.badHex')); return; }
      const role = this.roleNow();
      if (this.kit.colors[role].includes(hex)) { this.flash(tr('sk.alreadyIn', { name: hex })); return; }
      this.ui.pop = null; this.ui.sel = { role, hex };
      this.update(k => { k.colors[role].push(hex); });
    },

    /* the font pop-up: the installed fonts that match what is typed */
    fontPop() {
      const q = this.ui.fontQ.trim().toLowerCase(), have = new Set(this.kit.fonts.map(f => f.toLowerCase()));
      const found = installedFonts().filter(f => !q || f.toLowerCase().includes(q)).slice(0, 8);
      const typed = this.ui.fontQ.trim();
      if (typed && !found.some(f => f.toLowerCase() === typed.toLowerCase())) found.push(typed); // a name typed in full, even if not detected
      this._fontHits = found;
      const i = Math.min(this.ui.fontI, Math.max(0, found.length - 1));
      return `<div class="sk-pop sk-font-pop" role="dialog" aria-label="${esc(tr('sk.addFont'))}">
        <div class="sk-search">${icon('search')}<input class="field" type="search" data-sk-font-search value="${esc(this.ui.fontQ)}" placeholder="${esc(tr('sk.searchFonts'))}" aria-label="${esc(tr('sk.searchFonts'))}"></div>
        <div class="sk-hits" role="listbox">${found.map((f, n) => { const dup = have.has(f.toLowerCase()); return `<button type="button" role="option" data-sk-hit="${esc(f)}" class="${n === i ? 'on' : ''}" aria-selected="${n === i}"${dup ? ' disabled' : ''}><span style="font-family:'${esc(f)}'">${esc(f)}</span>${dup ? `<small>${esc(tr('sk.already'))}</small>` : n === i ? '<small>↵</small>' : ''}</button>`; }).join('') || `<p class="hint">${esc(tr('sk.noFonts'))}</p>`}</div>
        <div class="sk-pop-hint">${esc(tr('sk.fontPopHint'))}</div></div>`;
    },
    addFont(name) {
      const f = String(name || '').trim(); if (!f) return;
      if (this.kit.fonts.some(x => x.toLowerCase() === f.toLowerCase())) { this.flash(tr('sk.alreadyIn', { name: f })); return; }
      this.ui.pop = null; this.ui.fontQ = ''; this.ui.fontI = 0;
      this.update(k => { k.fonts.push(f); });
    },

    /* ---------- events ---------- */
    flash(msg) { window.UI?.flash?.(msg); },
    onClick(e) {
      const t = e.target, u = this.ui;
      const tg = t.closest('[data-sk-toggle]'); if (tg) { this.toggleSection(tg.dataset.skToggle); return; }
      const pk = t.closest('[data-sk-pick]'); if (pk) { u.menu = false; this.pick(pk.dataset.skPick); this.render(); return; }
      const tab = t.closest('[data-sk-tab]'); if (tab) { u.tab = tab.dataset.skTab; u.sel = null; this.render(); return; }
      const chip = t.closest('[data-sk-color]'); if (chip) { const hex = chip.dataset.skColor; u.sel = u.sel && u.sel.hex === hex ? null : { role: this.roleNow(), hex }; this.render(); return; }
      const std = t.closest('[data-sk-std]'); if (std) { u.nc = hexHsv(std.dataset.skStd); u.ncExact = std.dataset.skStd; this.paintPicker(); return; }
      const rf = t.closest('[data-sk-remove-font]');
      if (rf) { const f = rf.dataset.skRemoveFont; if (this.kit.fonts.length < 2) { this.flash(tr('sk.needFont')); return; } this.update(k => { k.fonts = k.fonts.filter(x => x !== f); }); return; }
      const rs = t.closest('[data-sk-remove-shape]');
      if (rs) {
        const n = rs.dataset.skRemoveShape; if (this.kitShapes().length < 2) { this.flash(tr('sk.needShape')); return; }
        // a custom shape nobody uses leaves the document too
        this.withDoc((k, doc) => { k.shapes = k.shapes.filter(x => x !== n); const id = n.slice(7); if (this.isCustom(n) && !window.ShapeLib.usedBy(id) && doc.shapes) { doc.shapes = doc.shapes.filter(d => d.id !== id); if (!doc.shapes.length) delete doc.shapes; } });
        return;
      }
      const as = t.closest('[data-sk-add-shape]'); if (as) { const n = as.dataset.skAddShape; u.pop = this.library().some(x => x !== n && !this.kit.shapes.includes(x)) ? 'shape' : null; this.update(k => { k.shapes.push(n); }); return; }
      const hit = t.closest('[data-sk-hit]'); if (hit && !hit.disabled) { this.addFont(hit.dataset.skHit); return; }
      const action = t.closest('[data-sk-action]')?.dataset.skAction; if (!action) return;
      if (action === 'menu') { if (u.renaming) return; u.menu = !u.menu; u.pop = null; this.render(); return; }
      if (action === 'rename') { u.menu = false; u.renaming = true; this.render(); return; }
      if (action === 'save') { u.menu = false; this.render(); this.saveFile(); return; }
      if (action === 'load') { u.menu = false; this.render(); $('[data-sk-file]', this.host()).click(); return; }
      if (action === 'reset') { u.menu = false; if (!this.isDefault()) this.remember(this.kit); this.reset(); this.flash(tr('sk.resetDone')); this.render(); return; }
      if (action === 'new-color') { u.pop = u.pop === 'color' ? null : 'color'; u.nc = u.sel ? hexHsv(u.sel.hex) : u.nc; u.ncExact = u.sel?.hex || null; this.render(); return; }
      if (action === 'cancel-color') { u.pop = null; this.render(); return; }
      if (action === 'add-color') { this.addColor(this.ncHex()); return; }
      if (action === 'system-color') { $('[data-sk-system-color]', this.host())?.click(); return; }
      if (action === 'remove-color') {
        const { role, hex } = u.sel || {}; if (!hex) return;
        if (this.kit.colors[role].length < 2) { this.flash(tr('sk.needColor')); return; }
        u.sel = null; this.update(k => { k.colors[role] = k.colors[role].filter(x => x !== hex); }); return;
      }
      if (action === 'select-users') { const ids = this.usersOf(u.sel.hex, u.sel.role).map(o => o.id); A().select(ids); A().render?.(); window.ModernUI?.refresh?.(); return; }
      if (action === 'add-font') { u.pop = u.pop === 'font' ? null : 'font'; u.fontQ = ''; u.fontI = 0; this.render(); return; }
      if (action === 'add-shape') { u.pop = u.pop === 'shape' ? null : 'shape'; this.render(); return; }
      if (action === 'save-shape') {
        const o = this.selectedShape(); if (!o) return;
        u.pop = u.pop === 'save-shape' ? null : 'save-shape';
        const gName = o.gid && o.name && o.name !== 'Gruppo' ? o.name : '';
        u.shapeName = gName || (o.sagoma && window.ShapeLib.find(o.sagoma)?.name) || String((o.gid ? '' : o.name || o.text) || '').trim().split('\n')[0].slice(0, 60) || tr('shp.defaultName');
        this.render(); const i = $('[data-sk-shape-name]', this.host()); if (i) { i.focus(); i.select(); } return;
      }
      if (action === 'cancel-shape') { u.pop = null; this.render(); return; }
      if (action === 'confirm-shape') { this.saveShape(); return; }
      if (action === 'import-shapes') { $('[data-sk-shapes-file]', this.host()).click(); return; }
      if (action === 'export-shapes') { this.exportShapes(); }
    },
    onChange(e) {
      const t = e.target, u = this.ui;
      if (t.matches('[data-sk-separate]')) {
        // on: three palettes, each starting from the shared one; off: the fill palette is kept
        this.update(k => { if (t.checked) { for (const r of Object.keys(ROLES)) k.colors[r] = [...k.colors.shared]; k.colors.mode = 'separate'; } else { k.colors.shared = [...k.colors.fill]; k.colors.mode = 'shared'; } });
        u.sel = null; u.tab = 'fill'; return;
      }
      if (t.matches('[data-sk-color-name]')) { const hex = u.sel?.hex, v = t.value.trim(); if (hex) this.update(k => { if (v) k.names[hex] = v.slice(0, 40); else delete k.names[hex]; }); return; }
      if (t.matches('[data-sk-color-hex]')) {
        const v = t.value.trim().toLowerCase().replace(/^([0-9a-f]{6})$/, '#$1'), { role, hex } = u.sel || {};
        if (!hex || v === hex) return;
        if (!HEX.test(v)) { this.flash(tr('sk.badHex')); t.value = hex.toUpperCase(); return; }
        if (this.kit.colors[role].includes(v)) { this.flash(tr('sk.alreadyIn', { name: v })); t.value = hex.toUpperCase(); return; }
        u.sel = { role, hex: v };
        this.update(k => { k.colors[role] = k.colors[role].map(x => x === hex ? v : x); if (k.names[hex]) { k.names[v] = k.names[hex]; delete k.names[hex]; } }); return;
      }
      if (t.matches('[data-sk-system-color]')) { u.nc = hexHsv(t.value); u.ncExact = t.value.toLowerCase(); this.paintPicker(); return; }
      if (t.matches('[data-sk-nc-hex]')) { const v = t.value.trim().toLowerCase().replace(/^([0-9a-f]{6})$/, '#$1'); if (HEX.test(v)) { u.nc = hexHsv(v); u.ncExact = v; this.paintPicker(); } else t.value = this.ncHex().toUpperCase(); return; }
      if (t.matches('[data-sk-name]')) { this.commitName(t.value); return; }
      if (t.matches('[data-sk-file]') && t.files[0]) { this.loadFile(t.files[0]); t.value = ''; return; }
      if (t.matches('[data-sk-shapes-file]') && t.files[0]) { this.importShapes(t.files[0]); t.value = ''; }
    },
    commitName(v) { const u = this.ui; if (!u.renaming) return; u.renaming = false; v = String(v || '').trim(); if (v && v !== this.kit.name) this.update(k => { k.name = v; }); else this.render(); },
    onInput(e) {
      const t = e.target, u = this.ui;
      if (t.matches('[data-sk-shape-name]')) {
        u.shapeName = t.value;
        const pop = $('.sk-save-pop', this.host()), tmp = document.createElement('div'); tmp.innerHTML = this.saveShapePop();
        $('[data-sk-shape-note]', pop).replaceWith($('[data-sk-shape-note]', tmp)); $('.sk-pop-foot', pop).replaceWith($('.sk-pop-foot', tmp)); return;
      }
      if (t.matches('[data-sk-hue]')) { u.nc.h = +t.value; u.ncExact = null; this.paintPicker(); return; }
      if (t.matches('[data-sk-font-search]')) { u.fontQ = t.value; u.fontI = 0; const pop = $('.sk-font-pop', this.host()); if (pop) { pop.outerHTML = this.fontPop(); const i = $('[data-sk-font-search]', this.host()); i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
    },
    onKey(e) {
      const t = e.target, u = this.ui;
      if (t.matches('[data-sk-name]')) { if (e.key === 'Enter') { e.preventDefault(); this.commitName(t.value); } else if (e.key === 'Escape') { e.preventDefault(); u.renaming = false; this.render(); } return; }
      if (t.matches('[data-sk-font-search]')) {
        const hits = this._fontHits || [];
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); u.fontI = Math.max(0, Math.min(hits.length - 1, Math.min(u.fontI, hits.length - 1) + (e.key === 'ArrowDown' ? 1 : -1))); const pop = $('.sk-font-pop', this.host()); pop.outerHTML = this.fontPop(); $('[data-sk-font-search]', this.host()).focus(); return; }
        if (e.key === 'Enter') { e.preventDefault(); const f = hits[Math.min(u.fontI, hits.length - 1)]; if (f) this.addFont(f); return; }
        if (e.key === 'Escape') { e.preventDefault(); u.pop = null; this.render(); }
        return;
      }
      if (t.matches('[data-sk-shape-name]')) { if (e.key === 'Enter') { e.preventDefault(); this.saveShape(); } else if (e.key === 'Escape') { e.preventDefault(); u.pop = null; this.render(); } return; }
      if (t.matches('[data-sk-color-name],[data-sk-color-hex],[data-sk-nc-hex]') && e.key === 'Enter') { e.preventDefault(); t.blur(); if (t.matches('[data-sk-nc-hex]') && u.pop === 'color') this.addColor(this.ncHex()); return; }
      if (e.key === 'Escape' && (u.menu || u.pop)) { e.preventDefault(); u.menu = false; u.pop = null; this.render(); return; }
      if ((e.key === 'Enter' || e.key === ' ') && t.matches('[data-sk-toggle],.sk-card')) { e.preventDefault(); t.click(); }
    },
    // dragging the knob of the saturation and value square
    onPointer(e) {
      const sv = e.target.closest('[data-sk-sv]'); if (!sv) return;
      e.preventDefault();
      const move = (ev) => { this.ui.ncExact = null; const r = sv.getBoundingClientRect(); this.ui.nc.s = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)); this.ui.nc.v = Math.max(0, Math.min(1, 1 - (ev.clientY - r.top) / r.height)); this.paintPicker(); };
      move(e);
      const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    },
    // reordering colours, fonts and shapes by dragging them (the inspector shows them in that order)
    onDragStart(e) {
      const it = e.target.closest?.('[data-sk-item]'); if (!it) return;
      const list = it.closest('[data-sk-list]').dataset.skList;
      this._drag = { list, item: it.dataset.skItem };
      e.dataTransfer.setData('application/x-segmento-sk', JSON.stringify(this._drag)); e.dataTransfer.effectAllowed = 'move';
      // a shape can also go onto the drawing (docs/ANALISI_PANNELLO_STILI.md §6, S1)
      if (list === 'shapes') { e.dataTransfer.setData('application/x-omniclone-sagoma', it.dataset.skItem); e.dataTransfer.effectAllowed = 'copyMove'; }
    },
    // a double click on a shape puts one in the middle of the visible drawing
    onDblClick(e) {
      const it = e.target.closest?.('[data-sk-shape]'); if (!it || e.target.closest('button')) return;
      const r = $('#scroller').getBoundingClientRect();
      window.ShapeLib?.insert(it.dataset.skShape, A().toPage({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
    },
    onDragOver(e) {
      const it = e.target.closest?.('[data-sk-item]'), d = this._drag;
      if (!it || !d || it.closest('[data-sk-list]').dataset.skList !== d.list) return;
      e.preventDefault(); e.dataTransfer.dropEffect = 'move';
      const r = it.getBoundingClientRect(), after = d.list === 'fonts' ? e.clientY > r.top + r.height / 2 : e.clientX > r.left + r.width / 2;
      $$('.drop-before,.drop-after', this.host()).forEach(x => x.classList.remove('drop-before', 'drop-after'));
      it.classList.add(after ? 'drop-after' : 'drop-before');
    },
    onDrop(e) {
      const it = e.target.closest?.('[data-sk-item]'), d = this._drag; this._drag = null;
      if (!it || !d) return;
      e.preventDefault();
      const after = it.classList.contains('drop-after'), to = it.dataset.skItem; it.classList.remove('drop-before', 'drop-after');
      if (to === d.item) return;
      const move = (arr) => { const a = arr.filter(x => x !== d.item); a.splice(a.indexOf(to) + (after ? 1 : 0), 0, d.item); return a; };
      const role = this.roleNow();
      this.update(k => { if (d.list === 'colors') k.colors[role] = move(k.colors[role]); else k[d.list] = move(k[d.list]); });
    },
    fileName() { return `${this.kit.name.replace(/[\\/:*?"<>|]+/g, '-') || 'Stile'}.ocstyle`; },
    async saveFile() {
      const name = this.fileName();
      if (!this.isDefault()) this.remember(this.kit);
      await this.saveAs(name, this.serialize(), 'ocstyle', tr('sk.fileType'), tr('sk.saved', { name }));
    },
    async saveAs(name, data, ext, filterName, done) {
      if (window.native?.exportFile) { if (await native.exportFile({ name, data, filterName, ext })) this.flash(done); return; }
      window.App.download(name, data, 'application/json');
      this.flash(done);
    },
    async loadFile(file) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        // an .oc document is a ZIP archive: its style is in document.json
        const data = bytes[0] === 0x50 && bytes[1] === 0x4b ? (await window.OgClone.read(bytes)).doc : JSON.parse(new TextDecoder().decode(bytes));
        // an Segmento document lends its style; a document without one gives the default style
        if (Array.isArray(data?.canvases)) {
          if (!data.styleKit) { this.flash(tr('sk.docDefault', { name: file.name })); return; }
          data.styleKit.format = FORMAT;
          data.styleKit.customShapes = (data.shapes || []).filter(d => data.styleKit.shapes?.includes('sagoma:' + d?.id)); // its custom shapes
        }
        const raw = Array.isArray(data?.canvases) ? data.styleKit : data;
        sanitize(raw, true);
        if (!this.isDefault()) this.remember(this.kit);
        const kit = this.adopt(raw); this.remember(kit); this.flash(tr('sk.loaded', { name: kit.name }));
      } catch (err) {
        this.flash(err instanceof SyntaxError ? tr('sk.notStyleOrDoc', { name: file.name }) : err.ogclone ? `«${file.name}» ${err.message}` : err.message);
      }
    },
  };
  Kit.sanitize = sanitize; Kit.defaults = defaults;
})();
