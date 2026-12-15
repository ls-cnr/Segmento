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

/* Segmento — Markdown text (docs/ANALISI_TESTO_V2.md §2.4–2.6, §3).
 * The subset a diagram needs: headings (# ## ###), bullet lists (- or *), numbered lists (1.), paragraphs; inside a
 * line **bold**, *italic* (or _italic_), ++underline++, ~~strikethrough~~, `code`, formulas $…$ and $$…$$ (a line that is only $$…$$
 * is a formula on its own), \ to keep a mark as a letter. Every new line is a new line (as in simple text); an empty
 * line separates paragraphs. One font, size and colour for the whole block: headings are larger and bold, code uses a
 * monospaced face.
 * The text is laid out here, line by line, and drawn as SVG text plus the formulas' paths, so the screen and every
 * export (SVG, PDF, EPS, PNG) show the same thing. */
(function () {
  const CODE_FAMILY = 'Menlo';
  const HEADING = { 1: 1.6, 2: 1.3, 3: 1.15 };

  /* ---------- parsing ---------- */
  // Inline runs of a line: { t: 'text', s, b, i, u, code } | { t: 'math', src, display }
  function inline(line) {
    const out = [];
    let b = false, i = false, u = false, x = false, buf = '';
    const flush = () => { if (buf) { out.push({ t: 'text', s: buf, b, i, u, x, code: false }); buf = ''; } };
    for (let k = 0; k < line.length;) {
      const c = line[k], c2 = line.slice(k, k + 2);
      if (c === '\\' && k + 1 < line.length && /[\\`*_+$#~\-]/.test(line[k + 1])) { buf += line[k + 1]; k += 2; continue; }
      if (c === '`') {
        const e = line.indexOf('`', k + 1);
        if (e > k) { flush(); out.push({ t: 'text', s: line.slice(k + 1, e), b, i, u, x, code: true }); k = e + 1; continue; }
      }
      if (c2 === '$$') {
        const e = line.indexOf('$$', k + 2);
        if (e > k + 2) { flush(); out.push({ t: 'math', src: line.slice(k + 2, e), display: true }); k = e + 2; continue; }
      }
      if (c === '$' && line[k + 1] && line[k + 1] !== ' ') {
        let e = k + 1;
        while ((e = line.indexOf('$', e)) > 0 && (line[e - 1] === ' ' || line[e - 1] === '\\' || /\d/.test(line[e + 1] || ''))) e++;
        if (e > k + 1) { flush(); out.push({ t: 'math', src: line.slice(k + 1, e), display: false }); k = e + 1; continue; }
      }
      if (c2 === '**' || c2 === '__') { flush(); b = !b; k += 2; continue; }
      if (c2 === '++') { flush(); u = !u; k += 2; continue; }
      if (c2 === '~~') { flush(); x = !x; k += 2; continue; }
      if (c === '*' || (c === '_' && !/\w/.test(line[k - 1] || '') )) {
        // a lone * or _ toggles italics when it touches a word (not "a * b")
        const opens = !i && line[k + 1] && line[k + 1] !== ' ', closes = i && line[k - 1] && line[k - 1] !== ' ';
        if (opens || closes) { flush(); i = !i; k += 1; continue; }
      }
      buf += c; k++;
    }
    flush();
    return out;
  }
  // Blocks: { kind: 'p'|'h'|'li'|'ol'|'math'|'gap', level, num, indent, runs, src }
  function parse(src) {
    const blocks = [];
    String(src || '').split('\n').forEach((raw) => {
      const line = raw.replace(/\s+$/, '');
      if (!line.trim()) { blocks.push({ kind: 'gap' }); return; }
      const ind = Math.min(3, Math.floor((raw.match(/^ */)[0].length) / 2));
      let m;
      if ((m = /^\s*\$\$(.+)\$\$\s*$/.exec(line))) blocks.push({ kind: 'math', src: m[1] });
      else if ((m = /^(#{1,3})\s+(.*)$/.exec(line))) blocks.push({ kind: 'h', level: m[1].length, runs: inline(m[2]) });
      else if ((m = /^\s*[-*+]\s+(.*)$/.exec(line))) blocks.push({ kind: 'li', indent: ind, runs: inline(m[1]) });
      else if ((m = /^\s*(\d{1,4})[.)]\s+(.*)$/.exec(line))) blocks.push({ kind: 'ol', indent: ind, num: m[1], runs: inline(m[2]) });
      else blocks.push({ kind: 'p', runs: inline(line.trim()) });
    });
    return blocks;
  }

  /* ---------- layout ----------
   * layout(text, font, opts) → { w, h, lines } with lines [{ y, h, base, w, x0, items }] and items
   * [{ x, w, run, font }] (text) or [{ x, w, F, size, asc }] (formula); x relative to the line start, y from the top.
   * opts.maxW: the width to wrap in (Infinity: no wrapping); opts.lineHeight: the text's line height factor. */
  const R = () => window.Render;
  const fontOf = (base, run, size) => ({
    ...base, size, bold: !!(run && run.b) || !!(run && run.heading), italic: !!(run && run.i), underline: !!(run && run.u), strike: !!(run && run.x),
    family: run && run.code ? CODE_FAMILY : base.family, tracking: 0,
  });
  const measure = (s, f) => R().measureText(s, f).width;
  function formulaOf(src, display) { return window.MathTeX ? MathTeX.formula(src, display) : null; }

  function layout(text, font, opts = {}) {
    const maxW = opts.maxW > 0 ? opts.maxW : Infinity, lhK = Math.max(.5, opts.lineHeight || font.lineHeight || 1.2);
    const S = +font.size || 12;
    const lines = [];
    let y = 0, gap = false, counter = 0, maxLine = 0;
    const blocks = parse(text);
    for (const bl of blocks) {
      if (bl.kind === 'gap') { gap = true; counter = 0; continue; }
      if (gap && lines.length) y += S * lhK * .5;
      gap = false;
      if (bl.kind !== 'ol') counter = 0;
      const size = bl.kind === 'h' ? S * HEADING[bl.level] : S;
      const lh = size * lhK;
      if (bl.kind === 'math') {
        const F = formulaOf(bl.src, true);
        if (F && !F.err) {
          const w = F.w * size, h = Math.max(lh, F.h * size + size * .3);
          lines.push({ y, h, base: (h - F.h * size) / 2 + F.asc * size, w, x0: 0, items: [{ x: 0, w, F, size, asc: F.asc * size }], kind: 'math' });
          y += h; maxLine = Math.max(maxLine, w); continue;
        }
        bl.runs = [{ t: 'text', s: '$$' + bl.src + '$$', err: !!F }];
        bl.kind = 'p';
      }
      // the marker of a list item hangs in the indent
      const indent = (bl.kind === 'li' || bl.kind === 'ol') ? (bl.indent * 1.2 + 1.2) * size : 0;
      const marker = bl.kind === 'li' ? '•' : bl.kind === 'ol' ? `${bl.num}.` : null;
      if (bl.kind === 'ol') counter++;
      // words: text pieces split at spaces (a space stays with the word before it), formulas whole
      const words = [];
      for (const run of bl.runs) {
        const r = bl.kind === 'h' ? { ...run, heading: true } : run;
        if (run.t === 'math') {
          const F = formulaOf(run.src, run.display);
          if (F && !F.err) { words.push({ F, size, w: F.w * size, asc: F.asc * size, desc: (F.h - F.asc) * size, space: false }); continue; }
          const src = (run.display ? '$$' : '$') + run.src + (run.display ? '$$' : '$');
          words.push({ run: { t: 'text', s: src, err: !!F, code: false }, font: fontOf(font, {}, size), s: src, w: measure(src, fontOf(font, {}, size)) });
          continue;
        }
        const f = fontOf(font, r, size);
        for (const piece of run.s.split(/(?<= )/)) if (piece) words.push({ run: r, font: f, s: piece, w: measure(piece, f) });
      }
      const room = maxW - indent;
      let cur = [], curW = 0;
      const push = (first) => {
        // trailing spaces do not count for alignment
        let w = 0; const items = [];
        cur.forEach((wd) => { items.push({ ...wd, x: w }); w += wd.w; });
        const last = items[items.length - 1];
        const visW = last && last.s && / $/.test(last.s) ? w - measure(' ', last.font) : w;
        const asc = Math.max(size * .8, ...items.map(it => it.F ? it.asc : 0)), desc = Math.max(size * .25, ...items.map(it => it.F ? it.desc : 0));
        const h = Math.max(lh, asc + desc + size * .15);
        const base = (h - (asc + desc)) / 2 + asc;
        lines.push({ y, h, base, w: visW + indent, x0: indent, items, marker: first ? marker : null, markerFont: fontOf(font, {}, size), kind: bl.kind });
        y += h; maxLine = Math.max(maxLine, visW + indent);
        cur = []; curW = 0;
      };
      let first = true;
      for (const wd of words) {
        const ww = wd.s && / $/.test(wd.s) ? wd.w - measure(' ', wd.font) : wd.w;
        if (cur.length && curW + ww > room) { push(first); first = false; }
        if (!cur.length && wd.s === ' ') continue;
        cur.push(wd); curW += wd.w;
      }
      push(first);
    }
    return { w: maxLine, h: y, lines };
  }

  /* ---------- drawing ---------- */
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const ERROR = '#c62828';
  // The laid-out text as SVG, the block's top-left at (x, y) inside a box of width boxW, aligned by align.
  function svg(L, x, y, boxW, align, color) {
    let out = '';
    for (const ln of L.lines) {
      const free = Math.max(0, boxW - ln.w);
      const lx = x + (align === 'center' ? free / 2 : align === 'right' ? free : 0);
      const by = y + ln.y + ln.base;
      if (ln.marker) {
        const mf = ln.markerFont;
        out += `<text x="${+(lx + ln.x0 - mf.size * .45).toFixed(2)}" y="${+by.toFixed(2)}" text-anchor="end" ${attrs(mf)} fill="${color}">${esc(ln.marker)}</text>`;
      }
      for (const it of ln.items) {
        const ix = lx + ln.x0 + it.x;
        if (it.F) { out += MathTeX.svgAt(it.F, ix, by - it.asc, it.size, color); continue; }
        if (!it.s.trim()) continue;
        const f = it.font, col = it.run.err ? ERROR : color;
        if (it.run.code) out += `<rect x="${+(ix - 1).toFixed(2)}" y="${+(by - f.size * .82).toFixed(2)}" width="${+(it.w + 2).toFixed(2)}" height="${+(f.size * 1.08).toFixed(2)}" rx="2" fill="${color}" fill-opacity=".08"/>`;
        out += `<text x="${+ix.toFixed(2)}" y="${+by.toFixed(2)}" ${attrs(f)}${f.underline || f.strike ? ` text-decoration="${[f.underline && 'underline', f.strike && 'line-through'].filter(Boolean).join(' ')}"` : ''} fill="${col}" xml:space="preserve">${esc(it.s.replace(/ $/, ''))}</text>`;
      }
    }
    return `<g class="md-text">${out}</g>`;
  }
  const attrs = (f) => `font-family="${esc(f.family)}, Helvetica, Arial, sans-serif" font-size="${+(+f.size).toFixed(2)}" font-weight="${f.bold ? 700 : 400}" font-style="${f.italic ? 'italic' : 'normal'}"`;

  // Does a Markdown source hold a formula (so drawing it needs MathJax)?
  const hasMath = (src) => /\$[^\s$]/.test(String(src || ''));

  window.Markdown = { parse, inline, layout, svg, hasMath, CODE_FAMILY };
})();
