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

  const parts = () => window.UI.parts;
  const baseFonts = () => parts().FONTS;
  function defaults() {
    const colors = [...parts().SWATCHES];
    return { format: FORMAT, version: 1, name: tr('sk.defaultName'),
      colors: { mode: 'shared', shared: [...colors], fill: [...colors], stroke: [...colors], text: [...colors] },
      fonts: [...baseFonts()], shapes: [...M.SHAPE_NAMES] };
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
      fonts: list(k.fonts, f => typeof f === 'string' && f.trim().length > 0 && f.length < 80, d.fonts).map(f => f.trim()),
      shapes: list(k.shapes, s => M.SHAPE_NAMES.includes(s), d.shapes) };
  }
  const A = () => window.App;

  const Kit = window.StyleKit = {
    _key: undefined, _kit: null,
    // The active document's style (sanitised once per change).
    get kit() {
      const raw = A()?.doc?.styleKit, key = raw ? JSON.stringify(raw) : '';
      if (key !== this._key) { this._key = key; this._kit = raw ? sanitize(raw) : defaults(); }
      return this._kit;
    },
    init() {
      this.applyInspector(); this._shown = this._key;
      // undo/redo, opening a file and switching tabs all go through App.changed()
      A().on(() => { const k = this.kit; void k; if (this._key !== this._shown) { this._shown = this._key; this.applyInspector(); this.render(); } });
    },
    colorsFor(role) { const c = this.kit.colors; return c.mode === 'shared' ? c.shared : c[role]; },
    isDefault() { return !A()?.doc?.styleKit; },
    set(kit) { A().checkpoint(); A().doc.styleKit = sanitize(kit); A().changed(); },
    update(fn) { const k = JSON.parse(JSON.stringify(this.kit)); fn(k); this.set(k); },
    reset() { if (this.isDefault()) return; A().checkpoint(); delete A().doc.styleKit; A().changed(); },
    serialize() { return JSON.stringify(this.kit, null, 2); },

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
        each(`.swatches[data-swatch="${path}"]`, s => { s.innerHTML = this.colorsFor(role).map(c => `<i style="background:${c}" data-c="${c}" title="${c}"></i>`).join(''); });
      each('select[data-k="font.family"]', sel => { sel.innerHTML = this.kit.fonts.map(f => `<option value="${esc(f)}" style="font-family:'${esc(f)}'">${esc(f)}</option>`).join(''); });
      this.syncSelection();
    },
    // Values the selection already uses stay available even if the style leaves them out.
    syncSelection() {
      if (!this.kit) return;
      const A = window.App, ts = A?.targets ? A.targets() : [];
      const used = (get) => [...new Set(ts.map(get).filter(Boolean))];
      const fonts = used(o => o.font?.family), shapes = used(o => o.type !== 'line' && o.shape);
      $$('select[data-k="font.family"]').forEach(sel => {
        $$('option[data-extra]', sel).forEach(o => o.remove());
        for (const f of fonts) if (!this.kit.fonts.includes(f)) sel.insertAdjacentHTML('beforeend', `<option value="${esc(f)}" data-extra title="${esc(tr('sk.notInStyle'))}">${esc(tr('sk.outOfStyle', { font: f }))}</option>`);
      });
      $$('.shape-picker [data-shape]').forEach(b => { b.hidden = !this.kit.shapes.includes(b.dataset.shape) && !shapes.includes(b.dataset.shape); });
    },

    /* ---------- panel ---------- */
    host() {
      let el = $('#style-panel');
      if (!el) {
        el = document.createElement('div'); el.id = 'style-panel'; el.hidden = true;
        ($('#modern-panel-content') || $('#sidebar')).after(el);
        el.addEventListener('click', (e) => this.onClick(e));
        el.addEventListener('change', (e) => this.onChange(e));
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('[data-sk-font-input]')) { e.preventDefault(); this.addFont(e.target.value); } });
      }
      return el;
    },
    render() {
      const el = $('#style-panel'); if (!el || el.hidden) return;
      const k = this.kit, c = k.colors, sets = c.mode === 'shared' ? [['shared', tr('sk.sharedSet')]] : Object.entries(ROLES);
      const swatchSet = ([role, label]) => `<div class="sk-set" data-sk-role="${role}"><div class="sk-set-head">${esc(label)}<small>${esc(tr('sk.nColors', { n: c[role].length }))}</small></div><div class="sk-swatches">${
        c[role].map(col => `<span class="sk-color"><i style="background:${col}" title="${col}"></i><button type="button" data-sk-remove-color="${col}" aria-label="${esc(tr('sk.removeColor', { col }))}" title="${esc(tr('sk.removeColor', { col }))}">×</button></span>`).join('')
      }<label class="sk-add" title="${esc(tr('sk.addColor'))}">${icon('add')}<input type="color" data-sk-add-color="${role}" aria-label="${esc(tr('sk.addColorTo', { label }))}"></label></div></div>`;
      const allFonts = [...new Set([...baseFonts(), ...k.fonts])];
      el.innerHTML = `<div class="sk">
        <p class="hint sk-scope">${esc(tr(this.isDefault() ? 'sk.scopeDefault' : 'sk.scope'))}</p>
        <label class="sk-name"><span>${esc(tr('sk.name'))}</span><input class="field" type="text" data-sk-name value="${esc(k.name)}" aria-label="${esc(tr('sk.name'))}"></label>
        <section data-sk-section="colors"><h3>${icon('palette')}${esc(tr('sk.colors'))}</h3>
          <div class="seg sk-mode" role="group" aria-label="${esc(tr('sk.colorSets'))}"><button type="button" data-sk-mode="shared" class="${c.mode === 'shared' ? 'on' : ''}" aria-pressed="${c.mode === 'shared'}">${esc(tr('sk.oneSet'))}</button><button type="button" data-sk-mode="separate" class="${c.mode === 'separate' ? 'on' : ''}" aria-pressed="${c.mode === 'separate'}">${esc(tr('sk.threeSets'))}</button></div>
          <p class="hint">${esc(tr(c.mode === 'shared' ? 'sk.sharedHint' : 'sk.separateHint'))}</p>
          ${sets.map(swatchSet).join('')}
        </section>
        <section data-sk-section="fonts"><h3>${icon('text_fields')}${esc(tr('sk.fonts'))} <small>${esc(tr('sk.nInPicker', { n: k.fonts.length }))}</small></h3>
          <div class="sk-fonts">${allFonts.map(f => `<label class="check sk-font"><input type="checkbox" data-sk-font="${esc(f)}"${k.fonts.includes(f) ? ' checked' : ''}><span style="font-family:'${esc(f)}'">${esc(f)}</span></label>`).join('')}</div>
          <div class="sk-row"><input class="field" type="text" data-sk-font-input placeholder="${esc(tr('sk.otherFont'))}" aria-label="${esc(tr('sk.otherFontName'))}"><button type="button" class="push" data-sk-action="add-font">${esc(tr('common.add'))}</button></div>
        </section>
        <section data-sk-section="shapes"><h3>${icon('shapes')}${esc(tr('sk.shapes'))} <small>${esc(tr('sk.nInInspector', { n: k.shapes.length }))}</small></h3>
          <div class="sk-shapes">${M.SHAPE_NAMES.map(n => `<button type="button" data-sk-shape="${n}" title="${esc(M.shapeLabel(n))}" aria-label="${esc(M.shapeLabel(n))}" aria-pressed="${k.shapes.includes(n)}" class="${k.shapes.includes(n) ? 'on' : ''}"><svg viewBox="-2 -2 24 20" width="26" height="22"><path d="${M.SHAPES[n](20, 16, 0)}" fill="none" stroke="currentColor" stroke-width="1.2"/></svg></button>`).join('')}</div>
          <button type="button" class="push" disabled title="${esc(tr('sk.nextVersion'))}">${icon('upload')} ${esc(tr('sk.importShapes'))}</button>
        </section>
        <footer class="sk-file">
          <button type="button" class="push" data-sk-action="save">${icon('download')} ${esc(tr('sk.saveFile'))}</button>
          <button type="button" class="push" data-sk-action="load">${icon('folder_open')} ${esc(tr('sk.loadFile'))}</button>
          <button type="button" class="push" data-sk-action="reset">${esc(tr('sk.reset'))}</button>
          <input type="file" data-sk-file hidden>
        </footer></div>`;
    },
    flash(msg) { window.UI?.flash?.(msg); },
    onClick(e) {
      const t = e.target;
      const mode = t.closest('[data-sk-mode]');
      if (mode) { this.update(k => { if (mode.dataset.skMode === 'separate' && k.colors.mode === 'shared') for (const r of Object.keys(ROLES)) k.colors[r] = [...k.colors.shared]; k.colors.mode = mode.dataset.skMode; }); return; }
      const rm = t.closest('[data-sk-remove-color]');
      if (rm) {
        const role = rm.closest('[data-sk-role]').dataset.skRole, col = rm.dataset.skRemoveColor;
        if (this.kit.colors[role].length < 2) { this.flash(tr('sk.needColor')); return; }
        this.update(k => { k.colors[role] = k.colors[role].filter(x => x !== col); }); return;
      }
      const shape = t.closest('[data-sk-shape]');
      if (shape) {
        const n = shape.dataset.skShape, on = this.kit.shapes.includes(n);
        if (on && this.kit.shapes.length < 2) { this.flash(tr('sk.needShape')); return; }
        this.update(k => { k.shapes = on ? k.shapes.filter(x => x !== n) : M.SHAPE_NAMES.filter(x => x === n || k.shapes.includes(x)); }); return;
      }
      const action = t.closest('[data-sk-action]')?.dataset.skAction;
      if (action === 'add-font') this.addFont($('[data-sk-font-input]', this.host()).value);
      if (action === 'save') this.saveFile();
      if (action === 'load') $('[data-sk-file]', this.host()).click();
      if (action === 'reset') { this.reset(); this.flash(tr('sk.resetDone')); }
    },
    onChange(e) {
      const t = e.target;
      if (t.matches('[data-sk-name]')) { const v = t.value.trim(); this.update(k => { k.name = v || tr('sk.noName'); }); return; }
      if (t.matches('[data-sk-add-color]')) {
        const role = t.dataset.skAddColor, col = t.value.toLowerCase();
        if (this.kit.colors[role].includes(col)) { this.flash(tr('sk.alreadyIn', { name: col })); return; }
        this.update(k => { k.colors[role].push(col); }); return;
      }
      if (t.matches('[data-sk-font]')) {
        const f = t.dataset.skFont;
        if (!t.checked && this.kit.fonts.length < 2) { t.checked = true; this.flash(tr('sk.needFont')); return; }
        this.update(k => { const all = [...new Set([...baseFonts(), ...k.fonts])]; k.fonts = all.filter(x => x === f ? t.checked : k.fonts.includes(x)); }); return;
      }
      if (t.matches('[data-sk-file]') && t.files[0]) { this.loadFile(t.files[0]); t.value = ''; }
    },
    addFont(name) {
      const f = String(name || '').trim(); if (!f) return;
      if (this.kit.fonts.includes(f)) { this.flash(tr('sk.alreadyIn', { name: f })); return; }
      this.update(k => { k.fonts.push(f); });
    },
    fileName() { return `${this.kit.name.replace(/[\\/:*?"<>|]+/g, '-') || 'Stile'}.ocstyle`; },
    async saveFile() {
      const name = this.fileName(), data = this.serialize();
      if (window.native?.exportFile) { if (await native.exportFile({ name, data, filterName: tr('sk.fileType'), ext: 'ocstyle' })) this.flash(tr('sk.saved', { name })); return; }
      window.App.download(name, data, 'application/json');
      this.flash(tr('sk.saved', { name }));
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
        }
        const kit = sanitize(Array.isArray(data?.canvases) ? data.styleKit : data, true);
        this.set(kit); this.flash(tr('sk.loaded', { name: kit.name }));
      } catch (err) {
        this.flash(err instanceof SyntaxError ? tr('sk.notStyleOrDoc', { name: file.name }) : err.ogclone ? `«${file.name}» ${err.message}` : err.message);
      }
    },
  };
  Kit.sanitize = sanitize; Kit.defaults = defaults;
})();
