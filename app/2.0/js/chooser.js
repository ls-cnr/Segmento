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

/* Segmento — what the Model and Computed tools insert.
 * A click on the rail button opens a list next to it, with a picture of each choice (a metamodel's starting diagram,
 * a script's drawing) and «Empty» last, without a picture. The command bar repeats the choice, and for the
 * metamodels has «Import…», «Remove from the library» and «Open the stencils». The choice and the checkbox are
 * remembered. The click on the canvas then inserts what was chosen. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const tr = (k, p) => I18n.t(k, p);
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KEY = { meta: 'segmento.metamodel.choice', stencils: 'segmento.metamodel.openStencils', script: 'segmento.computed.choice' };
  const read = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode: this session only */ } };
  const EMPTY = '__empty';
  // The Computed shapes the user saved in the library («Save in library»): their look and script, shown in the
  // Computed tool's list after the presets (stored per user, for every document and session).
  const LIB = 'segmento.computed.library';
  const ComputedLib = {
    list() { try { const v = JSON.parse(localStorage.getItem(LIB)); return Array.isArray(v) ? v.filter(e => e && typeof e.id === 'string' && e.spec && e.spec.computed) : []; } catch (e) { return []; } },
    write(list) { try { localStorage.setItem(LIB, JSON.stringify(list)); } catch (e) { /* private mode */ } window.ModernUI?.refresh?.(); },
    find(id) { return this.list().find(e => e.id === id) || null; },
    // What a Computed shape keeps: its size, look, text and script with its properties and data (not its place).
    specOf(o) {
      const keep = ['shape', 'w', 'h', 'fill', 'stroke', 'shadow', 'font', 'text', 'textMode', 'computed'], spec = {};
      for (const k of keep) if (o[k] !== undefined) spec[k] = JSON.parse(JSON.stringify(o[k]));
      for (const k of Object.keys(spec.computed)) if (k.startsWith('_')) delete spec.computed[k];
      return spec;
    },
    // A new entry, or the one of the same name replaced: { ok, id, message }.
    save(o, name) {
      name = String(name || '').trim(); if (!name || !o || !o.computed) return { ok: false };
      const list = this.list(), same = list.find(e => e.name === name);
      const entry = { id: same ? same.id : 'user:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, spec: this.specOf(o) };
      this.write(same ? list.map(e => e === same ? entry : e) : [...list, entry]);
      return { ok: true, id: entry.id, message: tr('clib.saved', { name }) };
    },
    remove(id) { this.write(this.list().filter(e => e.id !== id)); },
  };
  window.ComputedLib = ComputedLib;
  // The badge of what a script draws (a metamodel's Script, a Computed shape): in the top-left corner of its picture.
  const SCRIPT_ICON = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 2.5h7l2 2v9h-9z"/><path d="M6 7 4.8 8.5 6 10M10 7l1.2 1.5L10 10M8.6 6.5l-1.2 4.5"/></svg>';
  // An empty metamodel: one generic kind of node and one relation, to start a profile of one's own.
  const emptyProfile = () => [
    'id: metamodel', 'name: { en: Metamodel, it: Metamodello }', 'extends: graph', 'nodes:',
    '  Node:', '    label: { en: Node, it: Nodo }', '    text: "{name}"', '    attributes:', '      name: { type: text, label: { en: Name, it: Nome } }',
    'edges:', '  link: { from: [Node], to: [Node], label: { en: Link, it: Collegamento } }', '',
    'sample:', '  nodes:', '    - { id: a, type: Node, at: [0, 0], attrs: { name: { en: Node A, it: Nodo A } } }',
    '    - { id: b, type: Node, at: [220, 0], attrs: { name: { en: Node B, it: Nodo B } } }', '  edges:', '    - { type: link, from: a, to: b }', ''].join('\n');

  const Chooser = {
    // Which chooser the tool shows now: 'meta', 'script' or null.
    mode() {
      const A = window.App; if (!A || A.selection.length) return null;
      return Tools.current?.chooser?.() || null;
    },
    // The models of the Model tool: the UML diagrams and the Gantt (laid out by the application), the metamodels of the library
    // (Scripts, marked with the script badge), and the empty metamodel.
    metamodels() {
      const lib = window.ProfileLib ? ProfileLib.list().filter(e => e.id) : [];
      const uml = Kinds.diagrams().filter(d => d.list === 'model').map(({ name: k }) => ({ id: 'uml:' + k, kind: k, name: window.App ? App.diagramLabel(k) : k }));
      if (!Kinds.diagram('script')) return uml; // without the profiles, only the models the application lays out
      return [...uml, ...lib.map(e => ({ id: e.id, name: e.name || e.id, source: e.source, script: true })), { id: EMPTY, name: tr('chooser.emptyMeta'), source: emptyProfile(), script: true }];
    },
    scripts() {
      const P = (window.Computed && Computed.PRESETS) || {};
      const presets = Object.entries(P).filter(([, p]) => !p.hidden).map(([id]) => ({ id, name: I18n.has('computed.preset.' + id) ? tr('computed.preset.' + id) : id }));
      // 'custom' is the starter script (a star, the example of every kind of property): its own script, ready to draw
      const user = ComputedLib.list().map(e => ({ id: e.id, name: e.name, user: true }));
      return [...presets, ...user, { id: 'custom', name: tr('chooser.star') }, { id: 'template', name: tr('chooser.emptyScript') }].map(s => ({ ...s, script: true }));
    },
    // What a choice of the Computed tool inserts: a preset, a shape of the library, the star or the empty script.
    specFor(id) {
      const e = String(id).startsWith('user:') ? ComputedLib.find(id) : null;
      if (e) { const s = JSON.parse(JSON.stringify(e.spec)); s.shape = 'Computed'; if (window.Computed) s.computed.api = Computed.API ?? s.computed.api; return s; }
      return window.Computed ? Computed.create(id) : null;
    },
    metaChoice() { const all = this.metamodels(), v = read(KEY.meta, ''); return all.find(m => m.id === v) || all.find(m => !m.kind) || all[0]; }, // at first: the first metamodel, as before the UML models came here
    scriptChoice() { const all = this.scripts(), v = read(KEY.script, 'template'); return all.find(s => s.id === v) || all[all.length - 1]; },
    isEmpty(mode, id) { return id === (mode === 'meta' ? EMPTY : 'template'); },
    openStencils() { return read(KEY.stencils, '1') === '1'; },
    // The row of the command bar: a menu, and for the metamodels the stencils checkbox.
    html(mode) {
      if (mode === 'meta') {
        const cur = this.metaChoice();
        return `<label class="cb-choose">${esc(tr('chooser.metamodel'))} <select class="popup" data-choose="meta">${this.metamodels().map(m => `<option value="${esc(m.id)}"${m.id === cur.id ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>` +
          `<button type="button" class="push" data-choose-act="import" title="${esc(tr('plib.importTitle'))}">${esc(tr('plib.import'))}</button>` +
          `<button type="button" class="push" data-choose-act="remove"${this.userChoice() ? '' : ' disabled'}>${esc(tr('plib.remove'))}</button>` +
          `<label class="cb-choose"><input type="checkbox" data-choose="stencils"${this.openStencils() ? ' checked' : ''}> ${esc(tr('chooser.openStencils'))}</label>`;
      }
      const cur = this.scriptChoice();
      return `<label class="cb-choose">${esc(tr('chooser.script'))} <select class="popup" data-choose="script">${this.scripts().map(s => `<option value="${esc(s.id)}"${s.id === cur.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>` +
        `<button type="button" class="push" data-choose-act="remove-script"${cur.user ? '' : ' disabled'}>${esc(tr('plib.remove'))}</button>`;
    },
    // The chosen metamodel when it is one of the user's (it can be removed from the library).
    userChoice() { const m = this.metaChoice(), e = m && m.id !== EMPTY && !m.kind && window.ProfileLib ? ProfileLib.find(m.id) : null; return e && !e.builtin ? e : null; },
    // «Import…» and «Remove from the library»: the library of the metamodels lives here, not in the stencils.
    async act(what) {
      if (what === 'import') { await SegmentoStencil.importProfile(); }
      else if (what === 'remove') { const e = this.userChoice(); if (e && confirm(tr('plib.removeConfirm', { name: e.name || e.id }))) ProfileLib.remove(e.id); }
      else if (what === 'remove-script') { const c = this.scriptChoice(); if (c.user && confirm(tr('clib.removeConfirm', { name: c.name }))) ComputedLib.remove(c.id); }
      if (window.CommandBar) { const ch = document.getElementById('command-choose'); if (ch) ch._key = ''; CommandBar.render(); }
    },
    hint(mode) { return tr(mode === 'meta' ? 'chooser.hintMeta' : 'chooser.hintScript'); },
    change(el) {
      const k = el.dataset.choose;
      if (k === 'meta') { write(KEY.meta, el.value); const rm = el.closest('.cb-chooser')?.querySelector('[data-choose-act="remove"]'); if (rm) rm.disabled = !this.userChoice(); }
      else if (k === 'script') { write(KEY.script, el.value); const rm = el.closest('.cb-chooser')?.querySelector('[data-choose-act="remove-script"]'); if (rm) rm.disabled = !this.scriptChoice().user; }
      else if (k === 'stencils') write(KEY.stencils, el.checked ? '1' : '0');
    },
    // The click of the Metamodel tool: the chosen metamodel's starting layout, then the stencils if asked.
    placeMetamodel(p) {
      const m = this.metaChoice();
      if (m.kind) return window.App.createDiagram(m.kind, p);   // a UML diagram: no metamodel, no stencils
      const gid = window.App.createDiagram('script', { ...p, source: m.source });
      if (this.openStencils() && window.ModernUI) ModernUI.panel('stencil');
      if (gid && m.id === EMPTY && window.ProfileUI) ProfileUI.open(gid);
      return gid;
    },
    // The Computed tool: what it inserts.
    computedSpec() { const c = this.scriptChoice(); return this.specFor(c.id) || (window.Computed ? Computed.create('template') : null); },
    // Whether the inserted script opens in the editor: only the empty one, which has nothing to draw yet.
    opensEditor() { return this.scriptChoice().id === 'template'; },

    /* ---------- the list next to the rail button, with pictures ---------- */
    _pictures: new Map(),
    // The picture of a choice (an SVG string, '' when there is none), made once per language and text.
    picture(mode, item) {
      if (this.isEmpty(mode, item.id)) return Promise.resolve('');
      const lib = mode === 'script' && item.user ? ComputedLib.find(item.id) : null; // a saved shape: its picture follows what was saved
      const key = mode + '|' + item.id + '|' + I18n.lang + '|' + (mode === 'meta' && item.source ? (window.Computed ? Computed.hashText(item.source) : item.source.length) : lib && window.Computed ? Computed.hashText(JSON.stringify(lib.spec)) : '');
      if (!this._pictures.has(key)) this._pictures.set(key, (this._queue = (this._queue || Promise.resolve()).then(() => this.draw(mode, item)).catch(() => '')));
      return this._pictures.get(key);
    },
    // One at a time: a metamodel borrows the document for a moment, a script the Lua engine.
    async draw(mode, item) {
      if (mode === 'meta') return item.kind ? window.App.diagramPreview(null, 'pv' + this._pictures.size + '-', item.kind) : window.App.diagramPreview(item.source, 'pv' + this._pictures.size + '-');
      const spec = window.Computed && this.specFor(item.id); if (!spec) return '';
      const t = Object.assign(window.App.makeShape(0, 0, spec.w, spec.h), window.Model.clone(spec), { id: 'preview-' + item.id });
      const r = await Computed.execute(t); if (r.error) return '';
      const pad = 4;
      return `<svg viewBox="${-pad} ${-pad} ${t.w + pad * 2} ${t.h + pad * 2}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><g class="computed-body">${Computed.body(t, r.result)}</g></svg>`;
    },
    // Opens (or closes) the list of the Model ('meta') or Computed ('script') tool next to its button.
    flyout(mode, btn) {
      const old = document.getElementById('chooser-flyout');
      if (old) { const same = old.dataset.mode === mode; old.remove(); if (same) return; }
      const items = mode === 'meta' ? this.metamodels() : this.scripts(), cur = (mode === 'meta' ? this.metaChoice() : this.scriptChoice()).id;
      const f = document.createElement('div'); f.id = 'chooser-flyout'; f.className = 'chooser-flyout'; f.dataset.mode = mode;
      f.setAttribute('role', 'menu'); f.setAttribute('aria-label', tr(mode === 'meta' ? 'chooser.metamodel' : 'chooser.script'));
      f.innerHTML = items.map(it => `<button type="button" role="menuitemradio" aria-checked="${it.id === cur}" data-choose-item="${esc(it.id)}" class="${it.id === cur ? 'on' : ''}">` +
        `<span class="cf-frame"><span class="cf-picture${this.isEmpty(mode, it.id) ? ' cf-empty' : ' cf-wait'}" data-picture></span>${it.script ? `<span class="cf-script" title="${esc(tr('chooser.scriptBadge'))}" aria-label="${esc(tr('chooser.scriptBadge'))}">${SCRIPT_ICON}</span>` : ''}</span><span class="cf-name">${esc(it.name)}</span></button>`).join('');
      const r = btn.getBoundingClientRect();
      f.style.left = (r.right + 6) + 'px'; f.style.top = '8px';
      document.body.append(f);
      f.style.top = Math.max(8, Math.min(r.top, innerHeight - f.offsetHeight - 8)) + 'px';
      f.onclick = (e) => {
        const b = e.target.closest('[data-choose-item]'); if (!b) return;
        write(mode === 'meta' ? KEY.meta : KEY.script, b.dataset.chooseItem);
        f.remove();
        const ch = document.getElementById('command-choose'); if (ch) ch._key = '';
        window.CommandBar?.render();
      };
      f.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); f.remove(); btn.focus(); } });
      const away = (e) => { if (!f.isConnected) { document.removeEventListener('pointerdown', away, true); return; } if (!f.contains(e.target) && !btn.contains(e.target)) { f.remove(); document.removeEventListener('pointerdown', away, true); } };
      document.addEventListener('pointerdown', away, true);
      items.forEach((it) => {
        const slot = f.querySelector(`[data-choose-item="${CSS.escape(it.id)}"] [data-picture]`);
        this.picture(mode, it).then((svg) => { slot.classList.remove('cf-wait'); if (svg) slot.innerHTML = svg; else slot.classList.add('cf-none'); });
      });
      return f;
    },
  };
  window.Chooser = Chooser;
})();
