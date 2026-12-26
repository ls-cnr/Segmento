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

/* Segmento — «Paste style» with a choice of what to paste.
 * Paste style applies the copied style to the selection at once (one ⌘Z step), then a bar like the grid-copy one
 * lets you choose which parts: fill, stroke, shadows, text, shape, line ends, size. Ticking or unticking a part
 * redoes the paste from the objects as they were, without new ⌘Z steps. The choice is remembered for next time. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const tr = (k, p) => I18n.t(k, p);
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // The parts of a style, and the keys of the object each part covers ('size' is the copied object's width and height).
  const PARTS = [
    ['fill', ['fill']],
    ['stroke', ['stroke']],
    ['shadow', ['shadow', 'innerShadow', 'textShadow']],
    ['text', ['font', 'textAlign', 'vAlign', 'wrap', 'textFit']],
    ['shape', ['shape', 'radius']],
    ['ends', ['lineType', 'head', 'tail', 'headScale', 'tailScale', 'linkEndSizes', 'hops']],
    ['size', []],
  ];
  const STORE = 'segmento.pasteStyle.parts';
  const remembered = () => { try { const v = JSON.parse(localStorage.getItem(STORE) || 'null'); if (v && typeof v === 'object') return v; } catch (e) { /* keep defaults */ } return null; };
  // by default everything but the size, as Paste style always did
  const chosen = () => ({ ...Object.fromEntries(PARTS.map(([p]) => [p, p !== 'size'])), ...(remembered() || {}) });
  let S = null; // { ids, before: {id: snapshot}, on: {part: bool} }

  const keysOf = (on) => PARTS.filter(([p]) => on[p]).flatMap(([, k]) => k);
  function snapshot(o) { return Model.clone({ ...Object.fromEntries(PARTS.flatMap(([, k]) => k).map(k => [k, o[k]])), w: o.w, h: o.h, x: o.x, y: o.y }); }
  function restore(o, s) { for (const [k, v] of Object.entries(s)) { if (v === undefined) delete o[k]; else o[k] = Model.clone(v); } }
  function apply() {
    const A = window.App, style = A.copiedStyle, size = A.copiedSize;
    for (const id of S.ids) {
      const o = A.find(id); if (!o) continue;
      restore(o, S.before[id]);
      A.applyStyle(o, style, keysOf(S.on));
      if (S.on.size && size && o.type !== 'line' && !A.isLocked(o)) { const c = { x: o.x + o.w / 2, y: o.y + o.h / 2 }; o.w = size.w; o.h = size.h; o.x = c.x - o.w / 2; o.y = c.y - o.h / 2; }
    }
    A.changed();
  }
  function bar() {
    let el = $('#paste-style-bar');
    if (el) return el;
    el = document.createElement('div'); el.id = 'paste-style-bar'; el.className = 'grid-copy select-bar paste-style-bar'; el.setAttribute('role', 'dialog'); el.hidden = true;
    window.CommandBar.slot().append(el);
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('change', (e) => {
      const p = e.target.dataset.part; if (!p || !S) return;
      S.on[p] = e.target.checked;
      try { localStorage.setItem(STORE, JSON.stringify(S.on)); } catch (err) { /* private mode */ }
      apply();
    });
    el.addEventListener('click', (e) => { if (e.target.closest('[data-ps-done]')) close(); });
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); close(); } });
    return el;
  }
  function render() {
    const el = bar(), A = window.App, objs = S.ids.map(id => A.find(id)).filter(Boolean);
    const usable = (p, keys) => p === 'size' ? !!A.copiedSize && objs.some(o => o.type !== 'line') : keys.some(k => A.copiedStyle[k] !== undefined);
    el.setAttribute('aria-label', tr('ps.title'));
    el.innerHTML = `<b>${esc(tr('ps.title'))}</b><span class="sel-crit">${PARTS.map(([p, keys]) => { const u = usable(p, keys);
      return `<label${u ? '' : ' class="off"'}><input type="checkbox" data-part="${p}" ${S.on[p] && u ? 'checked' : ''} ${u ? '' : 'disabled'}>${esc(tr('ps.part.' + p))}</label>`; }).join('')}</span>
      <span class="cb-foot"><button type="button" class="push primary" data-ps-done>${esc(tr('common.done'))}</button></span>`;
    el.hidden = false;
    window.CommandBar.render();
  }
  function close() {
    if (!S) return;
    S = null; const el = $('#paste-style-bar'); if (el) el.hidden = true;
    document.removeEventListener('pointerdown', outside, true);
    window.App?.listeners?.forEach(fn => fn({ selection: true }));
  }
  function outside(e) { if (!e.target.closest || !e.target.closest('#paste-style-bar')) close(); }

  const PasteStyle = {
    // Pastes the copied style on the selection and opens the choice.
    run() {
      const A = window.App; if (!A.copiedStyle || A.gridCopy) return;
      close(); window.SelectMore?.close(); window.SaveShape?.close();
      const objs = A.selectedObjects().filter(o => !A.isLocked(o)); if (!objs.length) return;
      A.checkpoint();
      S = { ids: objs.map(o => o.id), before: Object.fromEntries(objs.map(o => [o.id, snapshot(o)])), on: chosen() };
      apply(); render();
      setTimeout(() => document.addEventListener('pointerdown', outside, true));
    },
    close,
    get open() { return !!S; },
    PARTS: PARTS.map(([p, k]) => ({ part: p, keys: k })),
  };
  window.PasteStyle = PasteStyle;
})();
