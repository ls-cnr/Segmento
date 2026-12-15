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

/* Segmento — formulas (docs/ANALISI_TESTO_V2.md §2.3): LaTeX source turned into SVG paths by MathJax 3.
 * MathJax (js/vendor/mathjax/tex-svg-full.js, 2 MB) is loaded only when the first formula has to be drawn; until then
 * a formula shows its source. A formula is converted once per source and kept: the result is in ems, drawn at any
 * size and colour. The output is plain paths (fontCache "none"), so the screen, SVG, PDF, EPS and PNG show the same
 * shapes and need no font. */
(function () {
  const VENDOR = 'js/vendor/mathjax/tex-svg-full.js';
  const cache = new Map(), MAX = 400;
  const listeners = new Set();
  let loading = null, ready = false, failed = false;

  // Load MathJax once; resolves when tex2svg can be called. Listeners are told (to redraw) when it is ready.
  function load() {
    if (ready) return Promise.resolve(true);
    if (loading) return loading;
    loading = new Promise((res) => {
      if (window.MathJax && window.MathJax.tex2svg) { ready = true; return res(true); }
      window.MathJax = {
        startup: { typeset: false },
        svg: { fontCache: 'none' },
        options: { enableMenu: false, enableAssistiveMml: false },
      };
      const s = document.createElement('script');
      s.src = new URL(VENDOR, document.baseURI).href; s.async = true;
      s.onload = () => {
        const p = window.MathJax && window.MathJax.startup && window.MathJax.startup.promise;
        (p || Promise.resolve()).then(() => { ready = !!(window.MathJax && window.MathJax.tex2svg); failed = !ready; res(ready); if (ready) listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } }); });
      };
      s.onerror = () => { failed = true; res(false); };
      document.head.append(s);
    });
    return loading;
  }

  // The formula of a source, in ems: { body, minx, miny, w, h, asc, err } (body: the SVG markup with the colour as
  // the placeholder __C__), or null while MathJax is not loaded yet (the load starts).
  function formula(src, display = true) {
    src = String(src || '');
    const key = (display ? 'D' : 'I') + src;
    if (cache.has(key)) return cache.get(key);
    if (!ready) { if (!failed) load(); return null; }
    let out;
    try {
      const node = window.MathJax.tex2svg(src, { display });
      const svg = node.querySelector('svg');
      const errEl = svg && svg.querySelector('[data-mjx-error]');
      const vb = ((svg && svg.getAttribute('viewBox')) || '0 0 0 0').split(/[\s,]+/).map(Number);
      const body = (svg ? svg.innerHTML : '')
        .replace(/currentColor/g, '__C__')
        .replace(/<(path|rect|text|line|polygon|ellipse|circle)(?![^>]*\sfill=)/g, '<$1 fill="__C__"')
        .replace(/\sdata-c="[^"]*"/g, '');
      out = {
        body, minx: vb[0], miny: vb[1], vw: vb[2], vh: vb[3],
        w: vb[2] / 1000, h: vb[3] / 1000, asc: -vb[1] / 1000,
        err: errEl ? (errEl.getAttribute('data-mjx-error') || 'LaTeX') : (src.trim() ? null : ''),
      };
    } catch (e) {
      out = { body: '', minx: 0, miny: 0, vw: 0, vh: 0, w: 0, h: 0, asc: 0, err: String(e && e.message || e) };
    }
    if (cache.size >= MAX) cache.delete(cache.keys().next().value);
    cache.set(key, out);
    return out;
  }

  // The formula drawn with its top-left corner at (x, y), at a font size (px = pt) and a colour.
  function svgAt(f, x, y, size, color) {
    const k = size / 1000, col = String(color || '#000').replace(/[<>"&]/g, '');
    return `<g class="math" transform="translate(${+x.toFixed(3)} ${+y.toFixed(3)}) scale(${+k.toFixed(6)})"><g transform="translate(${-f.minx} ${-f.miny})" fill="${col}" stroke="${col}" stroke-width="0">${f.body.replace(/__C__/g, col)}</g></g>`;
  }

  // Does a document hold a text that is a formula (so exports wait for MathJax)?
  function needed(doc) {
    const has = (o) => o && o.text && (o.textMode === 'latex' || (o.textMode === 'markdown' && /\$[^\s$]/.test(o.text))) && !(window.App && App.textModeFixed && App.textModeFixed(o));
    const walk = (list) => (list || []).some(o => has(o) || (o && Array.isArray(o.objects) && walk(o.objects)));
    return (doc && doc.canvases || []).some(c => (c.layers || []).some(l => walk(l.objects)));
  }
  // Ready for an export: load MathJax when the document needs it.
  async function prepare(doc) { if (needed(doc)) await load(); return ready; }

  window.MathTeX = {
    load, formula, svgAt, needed, prepare,
    get ready() { return ready; }, get failed() { return failed; },
    onReady(f) { listeners.add(f); return () => listeners.delete(f); },
  };
})();
