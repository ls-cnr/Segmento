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
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (n) => `<span class="ms" aria-hidden="true">${n}</span>`;
  const FORMAT = 'segmento-style';
  const LEGACY_FORMAT = 'omniclone-style';
  const ROLES = { fill: 'Riempimento', stroke: 'Tratto', text: 'Testo' };
  const SWATCH_PATH = { fill: 'fill.color', stroke: 'stroke.color', text: 'font.color' };
  const HEX = /^#[0-9a-f]{6}$/i;

  const parts = () => window.UI.parts;
  const baseFonts = () => parts().FONTS;
  function defaults() {
    const colors = [...parts().SWATCHES];
    return { format: FORMAT, version: 1, name: 'Predefinito',
      colors: { mode: 'shared', shared: [...colors], fill: [...colors], stroke: [...colors], text: [...colors] },
      fonts: [...baseFonts()], shapes: [...M.SHAPE_NAMES] };
  }
  // Accepts anything (a file, a document) and returns a valid kit; throws only on a foreign file.
  function sanitize(raw, strict) {
    if (strict && (!raw || ![FORMAT, LEGACY_FORMAT].includes(raw.format))) throw new Error('Il file non è uno stile di Segmento');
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
        for (const f of fonts) if (!this.kit.fonts.includes(f)) sel.insertAdjacentHTML('beforeend', `<option value="${esc(f)}" data-extra title="Non incluso nello stile">${esc(f)} · fuori stile</option>`);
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
      const k = this.kit, c = k.colors, sets = c.mode === 'shared' ? [['shared', 'Fill, tratto e testo']] : Object.entries(ROLES);
      const swatchSet = ([role, label]) => `<div class="sk-set" data-sk-role="${role}"><div class="sk-set-head">${label}<small>${c[role].length} colori</small></div><div class="sk-swatches">${
        c[role].map(col => `<span class="sk-color"><i style="background:${col}" title="${col}"></i><button type="button" data-sk-remove-color="${col}" aria-label="Togli ${col}" title="Togli ${col}">×</button></span>`).join('')
      }<label class="sk-add" title="Aggiungi un colore">${icon('add')}<input type="color" data-sk-add-color="${role}" aria-label="Aggiungi colore a ${label}"></label></div></div>`;
      const allFonts = [...new Set([...baseFonts(), ...k.fonts])];
      el.innerHTML = `<div class="sk">
        <p class="hint sk-scope">Lo stile è salvato con questo documento${this.isDefault() ? ' (ora usa lo stile predefinito)' : ''}. Le modifiche si annullano con ⌘Z.</p>
        <label class="sk-name"><span>Nome dello stile</span><input class="field" type="text" data-sk-name value="${esc(k.name)}" aria-label="Nome dello stile"></label>
        <section data-sk-section="colors"><h3>${icon('palette')}Colori</h3>
          <div class="seg sk-mode" role="group" aria-label="Insiemi di colori"><button type="button" data-sk-mode="shared" class="${c.mode === 'shared' ? 'on' : ''}" aria-pressed="${c.mode === 'shared'}">Un solo set</button><button type="button" data-sk-mode="separate" class="${c.mode === 'separate' ? 'on' : ''}" aria-pressed="${c.mode === 'separate'}">Tre set</button></div>
          <p class="hint">${c.mode === 'shared' ? 'Gli stessi colori per riempimenti, tratti e testi.' : 'Un insieme per i riempimenti, uno per i tratti e uno per i testi.'}</p>
          ${sets.map(swatchSet).join('')}
        </section>
        <section data-sk-section="fonts"><h3>${icon('text_fields')}Font <small>${k.fonts.length} nel selettore</small></h3>
          <div class="sk-fonts">${allFonts.map(f => `<label class="check sk-font"><input type="checkbox" data-sk-font="${esc(f)}"${k.fonts.includes(f) ? ' checked' : ''}><span style="font-family:'${esc(f)}'">${esc(f)}</span></label>`).join('')}</div>
          <div class="sk-row"><input class="field" type="text" data-sk-font-input placeholder="Altro font installato…" aria-label="Nome di un altro font"><button type="button" class="push" data-sk-action="add-font">Aggiungi</button></div>
        </section>
        <section data-sk-section="shapes"><h3>${icon('shapes')}Sagome preferite <small>${k.shapes.length} nell’inspector</small></h3>
          <div class="sk-shapes">${M.SHAPE_NAMES.map(n => `<button type="button" data-sk-shape="${n}" title="${n}" aria-label="${n}" aria-pressed="${k.shapes.includes(n)}" class="${k.shapes.includes(n) ? 'on' : ''}"><svg viewBox="-2 -2 24 20" width="26" height="22"><path d="${M.SHAPES[n](20, 16, 0)}" fill="none" stroke="currentColor" stroke-width="1.2"/></svg></button>`).join('')}</div>
          <button type="button" class="push" disabled title="Disponibile in una prossima versione">${icon('upload')} Importa sagome…</button>
        </section>
        <footer class="sk-file">
          <button type="button" class="push" data-sk-action="save">${icon('download')} Salva su file…</button>
          <button type="button" class="push" data-sk-action="load">${icon('folder_open')} Carica da file…</button>
          <button type="button" class="push" data-sk-action="reset">Ripristina predefinito</button>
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
        if (this.kit.colors[role].length < 2) { this.flash('Serve almeno un colore'); return; }
        this.update(k => { k.colors[role] = k.colors[role].filter(x => x !== col); }); return;
      }
      const shape = t.closest('[data-sk-shape]');
      if (shape) {
        const n = shape.dataset.skShape, on = this.kit.shapes.includes(n);
        if (on && this.kit.shapes.length < 2) { this.flash('Serve almeno una sagoma'); return; }
        this.update(k => { k.shapes = on ? k.shapes.filter(x => x !== n) : M.SHAPE_NAMES.filter(x => x === n || k.shapes.includes(x)); }); return;
      }
      const action = t.closest('[data-sk-action]')?.dataset.skAction;
      if (action === 'add-font') this.addFont($('[data-sk-font-input]', this.host()).value);
      if (action === 'save') this.saveFile();
      if (action === 'load') $('[data-sk-file]', this.host()).click();
      if (action === 'reset') { this.reset(); this.flash('Ripristinato lo stile predefinito'); }
    },
    onChange(e) {
      const t = e.target;
      if (t.matches('[data-sk-name]')) { const v = t.value.trim(); this.update(k => { k.name = v || 'Senza nome'; }); return; }
      if (t.matches('[data-sk-add-color]')) {
        const role = t.dataset.skAddColor, col = t.value.toLowerCase();
        if (this.kit.colors[role].includes(col)) { this.flash(`${col} è già nello stile`); return; }
        this.update(k => { k.colors[role].push(col); }); return;
      }
      if (t.matches('[data-sk-font]')) {
        const f = t.dataset.skFont;
        if (!t.checked && this.kit.fonts.length < 2) { t.checked = true; this.flash('Serve almeno un font'); return; }
        this.update(k => { const all = [...new Set([...baseFonts(), ...k.fonts])]; k.fonts = all.filter(x => x === f ? t.checked : k.fonts.includes(x)); }); return;
      }
      if (t.matches('[data-sk-file]') && t.files[0]) { this.loadFile(t.files[0]); t.value = ''; }
    },
    addFont(name) {
      const f = String(name || '').trim(); if (!f) return;
      if (this.kit.fonts.includes(f)) { this.flash(`${f} è già nello stile`); return; }
      this.update(k => { k.fonts.push(f); });
    },
    fileName() { return `${this.kit.name.replace(/[\\/:*?"<>|]+/g, '-') || 'Stile'}.ocstyle`; },
    async saveFile() {
      const name = this.fileName(), data = this.serialize();
      if (window.native?.exportFile) { if (await native.exportFile({ name, data, filterName: 'Stile Segmento', ext: 'ocstyle' })) this.flash(`Stile salvato in ${name}`); return; }
      window.App.download(name, data, 'application/json');
      this.flash(`Stile salvato in ${name}`);
    },
    async loadFile(file) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        // an .oc document is a ZIP archive: its style is in document.json
        const data = bytes[0] === 0x50 && bytes[1] === 0x4b ? (await window.OgClone.read(bytes)).doc : JSON.parse(new TextDecoder().decode(bytes));
        // an Segmento document lends its style; a document without one gives the default style
        if (Array.isArray(data?.canvases)) {
          if (!data.styleKit) { this.flash(`«${file.name}» usa lo stile predefinito: nessuno stile da caricare`); return; }
          data.styleKit.format = FORMAT;
        }
        const kit = sanitize(Array.isArray(data?.canvases) ? data.styleKit : data, true);
        this.set(kit); this.flash(`Stile «${kit.name}» caricato`);
      } catch (err) {
        this.flash(err instanceof SyntaxError ? `«${file.name}» non è uno stile né un documento Segmento` : err.ogclone ? `«${file.name}» ${err.message}` : err.message);
      }
    },
  };
  Kit.sanitize = sanitize; Kit.defaults = defaults;
})();
