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

/* Segmento — what the Metamodel and Computed tools insert, chosen in the command bar.
 * Object ▸ Metamodel: the bar shows the metamodels (the profiles of the library, and an empty one) and «Open the
 * stencils»; the hint says to click where the layout goes. Computed: the bar shows the scripts (the presets, an empty
 * script, a personal one). The choice and the checkbox are remembered. The click then inserts what was chosen. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const tr = (k, p) => I18n.t(k, p);
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KEY = { meta: 'segmento.metamodel.choice', stencils: 'segmento.metamodel.openStencils', script: 'segmento.computed.choice' };
  const read = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode: this session only */ } };
  const EMPTY = '__empty';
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
      if (A.tool === 'object' && A.objectKind === 'script') return 'meta';
      if (A.tool === 'computed') return 'script';
      return null;
    },
    metamodels() {
      const lib = window.ProfileLib ? ProfileLib.list().filter(e => e.id) : [];
      return [...lib.map(e => ({ id: e.id, name: e.name || e.id, source: e.source })), { id: EMPTY, name: tr('chooser.emptyMeta'), source: emptyProfile() }];
    },
    scripts() {
      const P = (window.Computed && Computed.PRESETS) || {};
      const presets = Object.entries(P).filter(([, p]) => !p.hidden).map(([id]) => ({ id, name: I18n.has('computed.preset.' + id) ? tr('computed.preset.' + id) : id }));
      return [{ id: 'template', name: tr('chooser.emptyScript') }, ...presets, { id: 'custom', name: tr('computed.userScript') }];
    },
    metaChoice() { const all = this.metamodels(), v = read(KEY.meta, ''); return all.find(m => m.id === v) || all[0]; },
    scriptChoice() { const all = this.scripts(), v = read(KEY.script, 'template'); return all.find(s => s.id === v) || all[0]; },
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
      return `<label class="cb-choose">${esc(tr('chooser.script'))} <select class="popup" data-choose="script">${this.scripts().map(s => `<option value="${esc(s.id)}"${s.id === cur.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>`;
    },
    // The chosen metamodel when it is one of the user's (it can be removed from the library).
    userChoice() { const m = this.metaChoice(), e = m && m.id !== EMPTY && window.ProfileLib ? ProfileLib.find(m.id) : null; return e && !e.builtin ? e : null; },
    // «Import…» and «Remove from the library»: the library of the metamodels lives here, not in the stencils.
    async act(what) {
      if (what === 'import') { await SegmentoStencil.importProfile(); }
      else if (what === 'remove') { const e = this.userChoice(); if (e && confirm(tr('plib.removeConfirm', { name: e.name || e.id }))) ProfileLib.remove(e.id); }
      if (window.CommandBar) { const ch = document.getElementById('command-choose'); if (ch) ch._key = ''; CommandBar.render(); }
    },
    hint(mode) { return tr(mode === 'meta' ? 'chooser.hintMeta' : 'chooser.hintScript'); },
    change(el) {
      const k = el.dataset.choose;
      if (k === 'meta') { write(KEY.meta, el.value); const rm = el.closest('.cb-chooser')?.querySelector('[data-choose-act="remove"]'); if (rm) rm.disabled = !this.userChoice(); }
      else if (k === 'script') write(KEY.script, el.value);
      else if (k === 'stencils') write(KEY.stencils, el.checked ? '1' : '0');
    },
    // The click of the Metamodel tool: the chosen metamodel's starting layout, then the stencils if asked.
    placeMetamodel(p) {
      const m = this.metaChoice();
      const gid = window.App.createDiagram('script', { ...p, source: m.source });
      if (this.openStencils() && window.ModernUI) ModernUI.panel('stencil');
      if (gid && m.id === EMPTY && window.ProfileUI) ProfileUI.open(gid);
      return gid;
    },
    // The Computed tool: what it inserts.
    computedSpec() { const c = this.scriptChoice(); return window.Computed ? Computed.create(c.id) || Computed.create('template') : null; },
  };
  window.Chooser = Chooser;
})();
