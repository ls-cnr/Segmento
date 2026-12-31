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

/* Segmento — the sheet of «Import from…» of the styles panel, made like the one of Import: a tab for each source
 * (Design Tokens, Adobe ASE, Coolors; Typespiration only in the app, which can read its pages), its options on the left,
 * a preview of the colours and fonts on the right. js/style-import.js reads, StyleKit.applyImport (js/stylekit.js) applies. */
(function () {
  'use strict';
  const tr = (k, p) => I18n.t(k, p), $ = (s, r) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const TABS = [
    { id: 'tokens', label: 'Design Tokens', tag: 'JSON', color: '#1c7ed6', ext: '.json,.css,.txt', rows: 7, placeholder: '{ "brand": { "$type": "color", "$value": "#0a7cff" } }' },
    { id: 'ase', label: 'Adobe ASE', tag: 'ASE', color: '#c2410c', ext: '.ase' },
    { id: 'coolors', label: 'Coolors', tag: 'HEX', color: '#6741d9', rows: 3, only: 'colors', site: 'https://coolors.co', placeholder: 'https://coolors.co/cdb4db-ffc8dd-ffafcc' },
    { id: 'typespiration', label: 'Typespiration', tag: 'Aa', color: '#2b8a3e', rows: 2, placeholder: 'https://typespiration.com/design/…', app: true },
  ];
  const tabs = () => TABS.filter(t => !t.app || !!window.native?.fetchStylePage);
  let last = 'tokens';

  function open() {
    if ($('.style-import-back', document)) return;
    window.App?.commitTextEdit?.();
    const st = { tab: tabs().some(t => t.id === last) ? last : 'tokens', what: 'all', into: 'new', name: null, src: Object.fromEntries(TABS.map(t => [t.id, { file: '', text: '', r: null, err: '' }])) };
    let gen = 0, timer = 0;
    const back = document.createElement('div');
    back.className = 'modal-back style-import-back';
    back.innerHTML = `<div class="export-sheet import-sheet style-import-sheet" role="dialog" aria-modal="true" aria-label="${esc(tr('sk.importTitle'))}" tabindex="-1">
      <div class="ex-formats" role="tablist">${tabs().map(t => `<button class="ex-fmt" role="tab" data-si-tab="${t.id}">${Exporter.fileIcon(t)}<span>${esc(t.label)}</span></button>`).join('')}</div>
      <div class="ex-main"><div class="ex-left"></div><div class="ex-right"><div class="ex-name"></div><div class="ex-meta"></div><div class="si-preview"></div><ul class="ex-warnings im-warnings"></ul></div></div>
      <div class="ex-foot"><span class="ex-error" role="status"></span><button class="push" data-si-cancel>${esc(tr('common.cancel'))}</button><button class="push primary" data-si-go disabled>${esc(tr('sk.imp.go'))}</button></div>
      <input type="file" data-si-file hidden></div>`;
    document.body.append(back);
    const left = $('.ex-left', back), file = $('[data-si-file]', back), cur = () => st.src[st.tab], tab = () => TABS.find(t => t.id === st.tab);

    // What will be imported: the choice, unless what was read has only the other part.
    const what = () => { const r = cur().r; return tab().only || (!r || (st.what === 'colors' && !r.colors.length) || (st.what === 'fonts' && !r.fonts.length) ? 'all' : st.what); };
    const usable = () => { const r = cur().r; return !!r && (!tab().only || !!r[tab().only].length); };
    function renderLeft() {
      const t = tab(), s = cur();
      back.querySelectorAll('[data-si-tab]').forEach(b => { const on = b.dataset.siTab === st.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
      const row = (label, body, cls = '') => `<div class="ex-row ${cls}"><span class="ex-label">${esc(tr(label))}</span>${body}</div>`;
      // a source with a site of its own: what it is and its link, on top
      left.innerHTML = (t.site ? `<p class="si-about">${esc(tr('sk.imp.about.' + t.id)).replace('{site}', `<a href="${t.site}" target="_blank" rel="noopener noreferrer" data-si-site>${esc(t.site)}</a>`)}</p>` : '')
        + (t.ext ? row('imp.label.file', `<div class="ex-col"><div class="im-filerow"><button class="push" data-si-choose>${esc(tr('imp.chooseButton'))}</button><span class="im-filename">${esc(s.file || tr('imp.noFile'))}</span></div>${t.rows ? '' : `<span class="hint">${esc(tr('sk.imp.hint.' + t.id))}</span>`}</div>`) : '')
        + (t.rows ? row(t.ext ? 'imp.label.text' : 'sk.imp.link', `<div class="ex-col"><textarea class="im-text" data-si-text rows="${t.rows}" spellcheck="false" aria-label="${esc(tr(t.ext ? 'imp.label.text' : 'sk.imp.link'))}" placeholder="${esc(t.placeholder)}">${esc(s.text)}</textarea><span class="hint">${esc(tr('sk.imp.hint.' + t.id))}</span></div>`) : '')
        + (t.only ? '' : row('sk.imp.what', `<select class="popup" data-si-what aria-label="${esc(tr('sk.imp.what'))}">${['all', 'colors', 'fonts'].map(v => `<option value="${v}">${esc(tr('sk.imp.what.' + v))}</option>`).join('')}</select>`, 'gap'))
        + row('sk.imp.into', `<select class="popup" data-si-into aria-label="${esc(tr('sk.imp.into'))}"><option value="new">${esc(tr('sk.imp.into.new'))}</option><option value="replace">${esc(tr('sk.imp.into.replace', { name: StyleKit.kit.name }))}</option></select>`, t.only ? 'gap' : '')
        + row('sk.imp.styleName', `<input class="field" data-si-name maxlength="56" spellcheck="false" aria-label="${esc(tr('sk.imp.styleName'))}">`);
      result();
    }
    // The right side and the state of the controls that depend on what was read.
    function result() {
      const { r, err } = cur(), w = what(), n = $('[data-si-name]', left), sel = $('[data-si-what]', left);
      const into = $('[data-si-into]', left), swap = st.into === 'replace'; into.value = st.into;
      n.closest('.ex-row').hidden = swap; // the style in use keeps its name
      if (sel) { sel.value = w; [...sel.options].forEach(o => { o.disabled = !!r && ((o.value === 'colors' && !r.colors.length) || (o.value === 'fonts' && !r.fonts.length)); }); }
      n.disabled = !r; if (document.activeElement !== n) n.value = r ? st.name ?? r.name : '';
      const colors = r && w !== 'fonts' ? r.colors : [], fonts = r && w !== 'colors' ? r.fonts : [];
      const missing = fonts.filter(f => !StyleKit.hasFont(f));
      $('.ex-name', back).textContent = !r ? '' : swap ? StyleKit.kit.name : n.value || r.name;
      $('.ex-meta', back).textContent = r ? StyleKit.importCount(colors, fonts) : '';
      $('.si-preview', back).innerHTML = !r ? `<div class="im-empty">${esc(tr('sk.imp.empty.' + st.tab))}</div>`
        : (colors.length ? `<div class="si-colors">${colors.map(c => `<div class="si-color" title="${esc([c.name, c.hex.toUpperCase()].filter(Boolean).join(' · '))}"><i style="background:${c.hex}"></i><span>${esc(c.name || c.hex.toUpperCase())}</span></div>`).join('')}</div>` : '')
        + (fonts.length ? `<div class="si-fonts">${fonts.map(f => `<div class="si-font${missing.includes(f) ? ' missing' : ''}"><b style="font-family:${esc(Fields.cssFontName(f))}">${esc(f)}</b>${missing.includes(f) ? `<span>${esc(tr('sk.imp.notInstalled'))}</span>` : ''}</div>`).join('')}</div>` : '');
      $('.im-warnings', back).innerHTML = r && r.other ? `<li>${esc(tr('sk.imp.other'))}</li>` : '';
      const bad = err || (r && !usable() ? tr('sk.imp.noColors') : ''), e = $('.ex-error', back); e.textContent = bad; e.classList.toggle('err', !!bad);
      $('[data-si-go]', back).disabled = !usable();
    }
    async function read(reading) {
      const my = ++gen, s = cur(); s.r = null; s.err = ''; st.name = null;
      if (reading) try { const r = await reading; if (my !== gen) return; s.r = r; } catch (e) { if (my !== gen) return; s.err = e.message; }
      result();
    }
    function close() { clearTimeout(timer); gen++; back.remove(); removeEventListener('keydown', onKey, true); }
    function go() { const r = cur().r; if (!usable()) return; const opts = { what: what(), name: st.name, replace: st.into === 'replace' }; last = st.tab; close(); StyleKit.applyImport(r, opts); }
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'Enter' && !e.target.closest?.('textarea, select, button, a')) { e.preventDefault(); go(); }
      e.stopPropagation();
    };
    addEventListener('keydown', onKey, true);
    back.addEventListener('pointerdown', (e) => { if (e.target === back) close(); });
    back.addEventListener('click', (e) => {
      const b = e.target.closest('[data-si-tab]');
      if (b) { clearTimeout(timer); gen++; st.tab = b.dataset.siTab; st.name = null; renderLeft(); if (cur().text && !cur().r) read(StyleImport.fromText(cur().text)); return; }
      if (e.target.closest('[data-si-site]') && window.native?.openExternal) { e.preventDefault(); window.native.openExternal(tab().site); return; }
      if (e.target.closest('[data-si-choose]')) { file.accept = tab().ext; file.value = ''; file.click(); }
      else if (e.target.closest('[data-si-cancel]')) close();
      else if (e.target.closest('[data-si-go]')) go();
    });
    back.addEventListener('input', (e) => {
      if (e.target.matches('[data-si-name]')) { st.name = e.target.value.trim() || null; $('.ex-name', back).textContent = st.name || cur().r?.name || ''; return; }
      if (!e.target.matches('[data-si-text]')) return;
      const s = cur(); s.text = e.target.value; s.file = ''; const f = $('.im-filename', left); if (f) f.textContent = tr('imp.noFile');
      clearTimeout(timer); read(null);
      if (s.text.trim()) timer = setTimeout(() => read(StyleImport.fromText(s.text)), 350);
    });
    back.addEventListener('change', (e) => {
      if (e.target.matches('[data-si-what]')) { st.what = e.target.value; result(); return; }
      if (e.target.matches('[data-si-into]')) { st.into = e.target.value; result(); return; }
      const f = e.target === file && file.files[0]; if (!f) return;
      // the file decides the tab, as in Import: an .ase is Adobe's, anything else is read as Design Tokens
      st.tab = /\.ase$/i.test(f.name) ? 'ase' : 'tokens'; Object.assign(cur(), { file: f.name, text: '' });
      renderLeft(); read(StyleImport.fromFile(f));
    });
    renderLeft(); ($('[data-si-text]', left) || $('.style-import-sheet', back)).focus();
  }
  window.StyleImportUI = { open };
})();
