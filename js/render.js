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

/* SVG rendering of canvases, objects, selection overlay and rulers. */
(function () {
  const M = window.Model;
  const tr = (k, p) => I18n.t(k, p);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const DASH = { solid: '', dash: '6 4', dot: '1 3', dashdot: '8 3 1 3', longdash: '12 5', fine: '2 2' };

  function hexA(hex, a) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  function strokeAttrs(st, scale = 1) {
    if (!st || st.type === 'none') return 'stroke="none"';
    const d = DASH[st.pattern] ? DASH[st.pattern].split(' ').map(v => v * Math.max(1, st.width) * scale).join(' ') : '';
    return `stroke="${st.color}" stroke-width="${st.width}" stroke-linejoin="miter" stroke-linecap="butt"${d ? ` stroke-dasharray="${d}"` : ''}`;
  }

  function fillDefs(o, pfx) {
    const f = o.fill; if (!f) return '';
    const id = `${pfx}f-${o.id}`;
    if (f.type === 'linear') {
      const a = (f.angle || 0) * Math.PI / 180;
      const x = Math.cos(a) / 2, y = Math.sin(a) / 2;
      return `<linearGradient id="${id}" x1="${.5 - x}" y1="${.5 - y}" x2="${.5 + x}" y2="${.5 + y}"><stop offset="0" stop-color="${f.color}"/><stop offset="1" stop-color="${f.color2}"/></linearGradient>`;
    }
    if (f.type === 'radial') return `<radialGradient id="${id}"><stop offset="0" stop-color="${f.color}"/><stop offset="1" stop-color="${f.color2}"/></radialGradient>`;
    if (f.type === 'doubleLinear') {
      const a = (f.angle || 0) * Math.PI / 180, x = Math.cos(a) / 2, y = Math.sin(a) / 2;
      return `<linearGradient id="${id}" x1="${.5 - x}" y1="${.5 - y}" x2="${.5 + x}" y2="${.5 + y}"><stop offset="0" stop-color="${f.color}"/><stop offset=".5" stop-color="${f.color2}"/><stop offset="1" stop-color="${f.color}"/></linearGradient>`;
    }
    if (f.type === 'plastic') return `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".45" stop-color="${f.color}"/><stop offset="1" stop-color="${f.color}" stop-opacity=".85"/></linearGradient>`;
    if (f.type === 'stipple') return `<pattern id="${id}" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="${f.color2}"/><circle cx="1" cy="1" r=".7" fill="${f.color}"/><circle cx="3" cy="3" r=".7" fill="${f.color}"/></pattern>`;
    return '';
  }
  function fillAttr(o, pfx) {
    const f = o.fill;
    if (!f || f.type === 'none') return 'none';
    if (f.type === 'solid' || f.type === 'marker') return f.color;
    return `url(#${pfx}f-${o.id})`;
  }
  // The fill's opacity (fill.opacity, 0–1; absent: 1) as an attribute: ' fill-opacity="…"', or nothing when opaque.
  // It applies to every kind of fill (a gradient as a whole) and not to the stroke, the image or the text.
  function fillOpacityAttr(o) {
    const a = M.fillOpacity(o);
    return a < 1 ? ` fill-opacity="${a}"` : '';
  }
  /* Shadows. The radius is split by the intensity (spread): that share stays solid (the silhouette grows by it), the
   * rest fades (a Gaussian blur). Shapes get a filter region in their own frame, wide enough for the whole shadow. */
  function shadowParts(s, rotation) {
    const b = Math.max(0, +s.blur || 0), sp = Math.max(0, Math.min(1, +s.spread || 0)), core = b * sp;
    return { ...M.shadowOffset(s, rotation), core: Math.round(core * 100) / 100, std: Math.round((b - core) / 2 * 100) / 100, b };
  }
  const shadowRegion = (o, pad) => o.type === 'line' ? 'x="-50%" y="-50%" width="200%" height="200%"'
    : `filterUnits="userSpaceOnUse" x="${-pad}" y="${-pad}" width="${o.w + pad * 2}" height="${o.h + pad * 2}"`;
  function shadowDefs(o, pfx) {
    let out = '';
    if (o.shadow && o.shadow.type && o.shadow.type !== 'none') {
      const s = { ...M.SHADOW, ...o.shadow }, p = shadowParts(s, o.type === 'line' ? 0 : o.rotation);
      const pad = Math.ceil(Math.abs(p.dx) + Math.abs(p.dy) + p.b * 1.5 + p.core + 4);
      out += `<filter id="${pfx}s-${o.id}" ${shadowRegion(o, pad)} color-interpolation-filters="sRGB">` +
        (p.core ? `<feMorphology in="SourceAlpha" operator="dilate" radius="${p.core}" result="core"/>` : '') +
        `<feGaussianBlur in="${p.core ? 'core' : 'SourceAlpha'}" stdDeviation="${p.std}"/><feOffset dx="${p.dx}" dy="${p.dy}" result="offset"/>` +
        `<feFlood flood-color="${s.color}" flood-opacity="${s.opacity}"/><feComposite in2="offset" operator="in"/>` +
        // a shape's shadow lies only outside it: under a see-through fill it would show as a second, darker shadow
        (o.type !== 'line' ? '<feComposite in2="SourceAlpha" operator="out"/>' : '') + '</filter>';
    }
    const noFill = o => (!o.fill || o.fill.type === 'none') && !o.image;
    if (o.type !== 'line' && innerShadowOn(o)) {
      // inner shadow: the outside of the shape, moved by the offset, grown by the solid part and blurred, kept inside
      // the shape and multiplied over it
      const s = { ...M.INNER_SHADOW, ...o.innerShadow }, p = shadowParts(s, o.rotation);
      const pad = Math.ceil(Math.abs(p.dx) + Math.abs(p.dy) + p.b * 2 + p.core + 4);
      out += `<filter id="${pfx}is-${o.id}" ${shadowRegion(o, pad)} color-interpolation-filters="sRGB">` +
        `<feComponentTransfer in="SourceAlpha" result="outside"><feFuncA type="table" tableValues="1 0"/></feComponentTransfer>` +
        `<feOffset dx="${p.dx}" dy="${p.dy}" result="moved"/>` +
        (p.core ? `<feMorphology in="moved" operator="dilate" radius="${p.core}" result="grown"/>` : '') +
        `<feGaussianBlur in="${p.core ? 'grown' : 'moved'}" stdDeviation="${p.std}" result="soft"/>` +
        `<feFlood flood-color="${s.color}" flood-opacity="${s.opacity}"/><feComposite in2="soft" operator="in"/>` +
        // with no fill there is nothing to multiply over: the shadow alone, drawn inside the outline over what is behind
        `<feComposite in2="SourceAlpha" operator="in" result="inner"/>${noFill(o) ? '' : '<feBlend in="inner" in2="SourceGraphic" mode="multiply"/>'}</filter>`;
    }
    return out;
  }
  const innerShadowOn = (o) => !!(o.innerShadow && o.innerShadow.type === 'inner');

  /* Text as plain SVG (<text>/<tspan>), wrapped by measuring with a 2D canvas.
     Used for export: foreignObject text taints canvases and is unsupported by PDF/SVG viewers. */
  let measureCtx = null;
  function fontCSS(f, size) { return `${f.italic ? 'italic ' : ''}${f.bold ? '700 ' : '400 '}${size || f.size}px "${f.family}", Helvetica, Arial, sans-serif`; }
  function measureText(str, f) {
    if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
    measureCtx.font = fontCSS(f);
    if ('fontKerning' in measureCtx) measureCtx.fontKerning = f.kerning === false ? 'none' : 'normal';
    return measureCtx.measureText(str);
  }
  /* ---------- typography of shape text: inset, tracking, kerning pairs, envelope ----------
   * o.textPaddingX / o.textPaddingY: horizontal and vertical inner margins in points (default 4; an older single
   * o.textPadding still applies to both). font.tracking: extra space after every letter, in thousandths
   * of an em. font.kerning === false turns off the font's own kerning. o.kernPairs: { "AV": -80, ... } extra space
   * between that pair of letters, in thousandths of an em. o.textEnvelope: the text is stretched to fill the outline. */
  const padValue = (v, d) => v !== '' && v != null && Number.isFinite(+v) ? Math.max(0, +v) : d;
  const textPad = (o) => { const both = padValue(o.textPadding, 4); return { x: padValue(o.textPaddingX, both), y: padValue(o.textPaddingY, both) }; };
  const trackingEm = (f) => (+(f && f.tracking) || 0) / 1000;
  const kernOf = (o, a, b) => (o.kernPairs && +o.kernPairs[a + b]) || 0;
  const hasKern = (o) => !!o.kernPairs && Object.values(o.kernPairs).some(v => +v);
  const spaced = (o) => !!trackingEm(o.font) || hasKern(o);
  // HTML of a text with its kerning pairs: the first letter of a pair carries the extra space.
  function kernedHTML(o, text) {
    if (!hasKern(o)) return esc(text);
    const t = trackingEm(o.font), cs = [...String(text)];
    return cs.map((c, i) => { const k = i < cs.length - 1 ? kernOf(o, c, cs[i + 1]) : 0; return k ? `<span class="kern" style="letter-spacing:${(t + k / 1000).toFixed(4)}em">${esc(c)}</span>` : esc(c); }).join('');
  }
  // Left edge of every letter of a run (tracking and kerning pairs included) and the run's width.
  function runLayout(o, s) {
    const f = o.font, t = trackingEm(f) * f.size, cs = [...String(s)], xs = []; let prefix = '', kern = 0;
    cs.forEach((c, i) => { xs.push(measureText(prefix, f).width + i * t + kern); prefix += c; if (i < cs.length - 1) kern += kernOf(o, c, cs[i + 1]) / 1000 * f.size; });
    return { cs, xs, width: measureText(prefix, f).width + cs.length * t + kern };
  }
  const runWidth = (o, s) => spaced(o) ? runLayout(o, s).width : measureText(s, o.font).width;
  // One line as tspans. Spaced text gets a tspan per letter at an explicit position, so the screen, SVG and PDF agree.
  function lineTspans(o, s, x, y, anchor) {
    if (!spaced(o)) return `<tspan x="${x.toFixed(2)}" y="${y.toFixed(2)}">${esc(s) || ' '}</tspan>`;
    const L = runLayout(o, s), left = anchor === 'middle' ? x - L.width / 2 : anchor === 'end' ? x - L.width : x;
    return L.cs.length ? L.cs.map((c, i) => `<tspan x="${(left + L.xs[i]).toFixed(2)}" y="${y.toFixed(2)}">${esc(c)}</tspan>`).join('') : `<tspan x="${x.toFixed(2)}" y="${y.toFixed(2)}"> </tspan>`;
  }
  const textFontAttrs = (f, anchor) => `font-family="${esc(f.family)}, Helvetica, Arial, sans-serif" font-size="${f.size}" font-weight="${f.bold ? 700 : 400}" font-style="${f.italic ? 'italic' : 'normal'}"${f.underline ? ' text-decoration="underline"' : ''}${f.kerning === false ? ' font-kerning="none"' : ''} fill="${f.color}" text-anchor="${anchor}" xml:space="preserve"`;
  // Left and right of the outline at local height y (flips included), or null above and below the shape.
  function outlineSpan(o, y) {
    const yy = o.flipV ? o.h - y : y, xs = [];
    const rings = o.shape === 'Compound' ? (o.polygons || []).flat().map(r => r.map(p => ({ x: p[0] * o.w, y: p[1] * o.h })).concat([{ x: r[0][0] * o.w, y: r[0][1] * o.h }])) : [M.outlineSamples(o)];
    for (const pts of rings) for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if ((a.y - yy) * (b.y - yy) > 0 || a.y === b.y) continue;
      xs.push(a.x + (b.x - a.x) * (yy - a.y) / (b.y - a.y));
    }
    if (xs.length < 2) return null;
    let l = Math.min(...xs), r = Math.max(...xs);
    if (o.flipH) [l, r] = [o.w - r, o.w - l];
    return { l, r };
  }
  // Shadow of the text itself (not of the shape): o.textShadow = { type: 'none' | 'drop', color, opacity, blur, dx, dy }.
  const TEXT_SHADOW = { type: 'drop', color: '#000000', opacity: .5, blur: 3, dx: 1, dy: 2 };
  const textShadowOf = (o) => o.textShadow && o.textShadow.type && o.textShadow.type !== 'none' ? { ...TEXT_SHADOW, ...o.textShadow } : null;
  // SVG filter (feDropShadow, which the PDF export also understands) and the attribute that uses it
  function textShadowFilter(o, pfx = '') {
    const s = textShadowOf(o); if (!s) return { defs: '', attr: '' };
    const id = `${pfx}ts-${o.id}`;
    return { defs: `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="${+s.dx || 0}" dy="${+s.dy || 0}" stdDeviation="${Math.max(0, +s.blur || 0) / 2}" flood-color="${esc(s.color)}" flood-opacity="${+s.opacity}"/></filter>`, attr: ` filter="url(#${id})"` };
  }
  // Envelope: every line is stretched to the width of the widest, the block is stretched to the height of the shape,
  // and each thin horizontal strip of it to the width of the outline at that height: the text fills the shape.
  function envelopeSVG(o, pfx = '') {
    const f = o.font, pad = textPad(o), lh = f.size * Math.max(.5, f.lineHeight || 1.2);
    const lines = String(o.text).split('\n'), widths = lines.map(s => runWidth(o, s)), W = Math.max(1, ...widths);
    // the block spans the real ink: from the top of the first line's letters to the bottom of the last line's
    // (descenders included), so the text touches the top and the bottom of the shape
    const ink = (s) => { const m = measureText(s.trim() || 'x', f); return { a: m.actualBoundingBoxAscent ?? f.size * .72, d: m.actualBoundingBoxDescent ?? 0 }; };
    const asc = ink(lines[0]).a, H = Math.max(1, (lines.length - 1) * lh + asc + ink(lines[lines.length - 1]).d);
    const top = pad.y, bot = o.h - pad.y; if (bot - top < 1) return '';
    const block = lines.map((s, i) => s.trim() ? `<g transform="translate(0 ${(asc + i * lh).toFixed(2)}) scale(${(W / Math.max(1, widths[i])).toFixed(4)} 1)"><text ${textFontAttrs(f, 'start')}>${lineTspans(o, s, 0, 0, 'start')}</text></g>` : '').join('');
    // strips about a point high; each one also covers the next strip, which is painted over it: no seams between them
    const n = Math.max(24, Math.min(200, Math.round((bot - top) / 1.2))), sh = (bot - top) / n, sy = (bot - top) / H;
    let defs = '', body = '';
    for (let j = 0; j < n; j++) {
      const y0 = top + j * sh, sp = outlineSpan(o, y0 + sh / 2); if (!sp) continue;
      const l = sp.l + pad.x, r = sp.r - pad.x; if (r - l < .5) continue;
      const id = `${pfx}env-${o.id}-${j}`;
      defs += `<clipPath id="${id}"><rect x="${(l - 1).toFixed(2)}" y="${y0.toFixed(2)}" width="${(r - l + 2).toFixed(2)}" height="${(j === n - 1 ? sh : sh * 2).toFixed(2)}"/></clipPath>`;
      body += `<g clip-path="url(#${id})"><g transform="matrix(${((r - l) / W).toFixed(5)} 0 0 ${sy.toFixed(5)} ${l.toFixed(2)} ${top.toFixed(2)})">${block}</g></g>`;
    }
    const ts = textShadowFilter(o, pfx);
    return `<g class="text-envelope" pointer-events="none"${ts.attr}><defs>${defs}${ts.defs}</defs>${body}</g>`;
  }
  function wrapLines(text, f, maxW, wrap, width = (s) => measureText(s, f).width) {
    const out = [];
    String(text).split('\n').forEach(par => {
      if (!wrap || maxW <= 0) { out.push(par); return; }
      const words = par.split(/(\s+)/);
      let line = '';
      words.forEach(w => {
        const test = line + w;
        if (line && width(test.trimEnd()) > maxW && w.trim()) { out.push(line.trimEnd()); line = w.trimStart(); }
        else line = test;
        // a single word longer than the box: break it by characters
        while (width(line) > maxW && line.length > 1) {
          let k = line.length - 1;
          while (k > 1 && width(line.slice(0, k)) > maxW) k--;
          out.push(line.slice(0, k)); line = line.slice(k);
        }
      });
      out.push(line.trimEnd());
    });
    return out;
  }
  /* ---------- text modes (docs/ANALISI_TESTO_V2.md) ----------
   * A text is simple, Markdown or LaTeX (App.textModeOf). A LaTeX text is one formula, drawn by MathJax as paths
   * (js/math.js) and placed like a block of text: aligned in the shape's box inside its margins, in the text's size
   * and colour. Until MathJax is loaded the source shows as simple text; a formula with an error shows its source
   * in red. The distortion envelope belongs to simple text only. */
  const modeOf = (o) => (window.App && App.textModeOf) ? App.textModeOf(o) : 'simple';
  const LATEX_ERROR = '#c62828';
  function latexFormula(o) { return window.MathTeX ? MathTeX.formula(o.text, true) : null; }
  // A copy of a LaTeX text to draw as simple text: its source (in red when the formula has an error).
  function latexAsSource(o, F) { return { ...o, textMode: 'simple', textEnvelope: false, kernPairs: null, font: { ...o.font, ...(F && F.err ? { color: LATEX_ERROR } : {}) } }; }
  function latexSVG(o, pfx, F) {
    const f = o.font, S = +f.size || 12, pad = textPad(o), W = F.w * S, H = F.h * S;
    const x = o.textAlign === 'left' ? pad.x : o.textAlign === 'right' ? o.w - pad.x - W : (o.w - W) / 2;
    const y = o.vAlign === 'top' ? pad.y : o.vAlign === 'bottom' ? o.h - pad.y - H : (o.h - H) / 2;
    const clip = `${pfx}tc-${o.id}`;
    const clipping = o.textFit === 'crop' ? `<defs><clipPath id="${clip}"><path d="${(M.SHAPES[o.shape] || M.SHAPES.Rectangle)(o.w,o.h,o.radius,o)}"/></clipPath></defs>` : '';
    const ts = textShadowFilter(o, pfx);
    return clipping + (ts.defs ? `<defs>${ts.defs}</defs>` : '') + `<g${clipping ? ` clip-path="url(#${clip})"` : ''} pointer-events="none"><g class="text-body math-text"${ts.attr}>${MathTeX.svgAt(F, x, y, S, f.color)}</g></g>`;
  }
  // The size a LaTeX text needs (the formula plus the margins), or null while it cannot be drawn.
  function latexSize(o) {
    if (modeOf(o) !== 'latex' || !o.text) return null;
    const F = latexFormula(o); if (!F || F.err) return null;
    const S = +o.font.size || 12, pad = textPad(o);
    return { w: F.w * S + pad.x * 2, h: F.h * S + pad.y * 2 };
  }
  // A Markdown text (js/markdown.js): laid out in the shape's box like simple text (margins, alignment, wrapping,
  // vertical position), drawn as SVG text and formula paths.
  function markdownLayout(o, wrapOverride) {
    const pad = textPad(o), wrap = wrapOverride ?? (o.wrap !== false && !M.autoText(o));
    return Markdown.layout(o.text, o.font, { maxW: wrap ? Math.max(1, o.w - pad.x * 2) : Infinity, lineHeight: o.font.lineHeight || 1.2 });
  }
  function markdownSVG(o, pfx) {
    const pad = textPad(o), L = markdownLayout(o);
    const y = o.vAlign === 'top' ? pad.y : o.vAlign === 'bottom' ? o.h - pad.y - L.h : (o.h - L.h) / 2;
    const clip = `${pfx}tc-${o.id}`;
    const clipping = o.textFit === 'crop' ? `<defs><clipPath id="${clip}"><path d="${(M.SHAPES[o.shape] || M.SHAPES.Rectangle)(o.w,o.h,o.radius,o)}"/></clipPath></defs>` : '';
    const ts = textShadowFilter(o, pfx);
    return clipping + (ts.defs ? `<defs>${ts.defs}</defs>` : '') + `<g${clipping ? ` clip-path="url(#${clip})"` : ''} pointer-events="none"><g class="text-body"${ts.attr}>${Markdown.svg(L, pad.x, y, o.w - pad.x * 2, o.textAlign, o.font.color)}</g></g>`;
  }
  // The size a Markdown text needs: without wrapping (width and height), or at the shape's width (height only).
  function markdownSize(o, heightOnly) {
    if (modeOf(o) !== 'markdown' || !o.text || !window.Markdown) return null;
    const pad = textPad(o), L = markdownLayout(o, !!heightOnly);
    return { w: L.w + pad.x * 2, h: L.h + pad.y * 2 };
  }
  /* ---------- «Fit to shape» (textFit "size", docs/ANALISI_TESTO_V2.md §2.7) ----------
   * The text takes the largest standard size with which it fits inside the shape's margins: wrapped at the shape's
   * width (without breaking a word) when it wraps, on its own lines when it does not. The size is chosen when the
   * text is drawn, so it follows the shape as it is resized; the text's own size stays in the file. A text that
   * does not fit even at the smallest size takes the smallest. */
  const STANDARD_SIZES = [6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 42, 48, 60, 72, 96, 120, 144];
  const fitCache = new Map();
  function fitsAt(o, S, W, H) {
    const f = { ...o.font, size: S }, oo = { ...o, font: f }, mode = modeOf(o), wrap = o.wrap !== false;
    if (mode === 'latex') { const F = latexFormula(o); return !!F && !F.err && F.w * S <= W + .5 && F.h * S <= H + .5; }
    if (mode === 'markdown' && window.Markdown) {
      const L = Markdown.layout(o.text, f, { maxW: wrap ? W : Infinity, lineHeight: f.lineHeight || 1.2 });
      return L.w <= W + .5 && L.h <= H + .5;
    }
    const lh = S * Math.max(.5, f.lineHeight || 1.2);
    if (wrap && String(o.text).split(/\s+/).some(w => w && runWidth(oo, w) > W + .5)) return false; // no word broken
    const lines = wrapLines(o.text, f, W, wrap, (s) => runWidth(oo, s));
    return lines.length * lh <= H + .5 && lines.every(l => runWidth(oo, l) <= W + .5);
  }
  function fitSize(o) {
    if (o.textFit !== 'size' || o.type === 'line' || !o.text || o.uml || (o.textEnvelope && modeOf(o) === 'simple')) return null;
    const pad = textPad(o), W = Math.max(1, o.w - pad.x * 2), H = Math.max(1, o.h - pad.y * 2), f = o.font || {};
    const key = [modeOf(o), o.text, Math.round(W * 10), Math.round(H * 10), f.family, f.bold, f.italic, f.lineHeight, f.tracking, f.kerning, o.wrap, JSON.stringify(o.kernPairs || null), window.MathTeX && MathTeX.ready].join('\u0001');
    if (fitCache.has(key)) return fitCache.get(key);
    let best = STANDARD_SIZES[0];
    for (const S of STANDARD_SIZES) { if (fitsAt(o, S, W, H)) best = S; else if (S > best) break; }
    if (fitCache.size > 500) fitCache.delete(fitCache.keys().next().value);
    fitCache.set(key, best);
    return best;
  }
  // The text as drawn: with «Fit to shape», at the size it fits at.
  function fitted(o) { const S = fitSize(o); return S && S !== o.font.size ? { ...o, font: { ...o.font, size: S } } : o; }
  function textSVG(o, pfx = '') {
    if (!o.text) return '';
    o = fitted(o);
    const mode = modeOf(o);
    if (mode === 'markdown' && window.Markdown) return markdownSVG(o, pfx);
    if (mode === 'latex') { const F = latexFormula(o); return F && !F.err ? latexSVG(o, pfx, F) : textSVG(latexAsSource(o, F), pfx); }
    if (o.textEnvelope && mode === 'simple') return envelopeSVG(o, pfx);
    const f = o.font, pad = textPad(o), lh = f.size * Math.max(.5,f.lineHeight||1.2);
    const wrap = o.wrap !== false && !M.autoText(o);
    const lines = wrapLines(o.text, f, o.w - pad.x * 2, wrap, (s) => runWidth(o, s));
    const m = measureText('Hg', f);
    const asc = m.fontBoundingBoxAscent || f.size * .77, desc = m.fontBoundingBoxDescent || f.size * .23;
    const base = (lh - (asc + desc)) / 2 + asc; // baseline inside a CSS line box of height lh
    const total = lines.length * lh;
    const top = o.vAlign === 'top' ? pad.y : o.vAlign === 'bottom' ? o.h - pad.y - total : (o.h - total) / 2;
    const anchor = o.textAlign === 'center' ? 'middle' : o.textAlign === 'right' ? 'end' : 'start';
    const x = anchor === 'middle' ? o.w / 2 : anchor === 'end' ? o.w - pad.x : pad.x;
    const tspans = lines.map((ln, i) => lineTspans(o, ln, x, top + i * lh + base, anchor)).join('');
    const clip = `${pfx}tc-${o.id}`;
    const clipping = o.textFit === 'crop' ? `<defs><clipPath id="${clip}"><path d="${(M.SHAPES[o.shape] || M.SHAPES.Rectangle)(o.w,o.h,o.radius,o)}"/></clipPath></defs>` : '';
    const ts = textShadowFilter(o, pfx);
    return clipping + (ts.defs ? `<defs>${ts.defs}</defs>` : '') + `<g${clipping ? ` clip-path="url(#${clip})"` : ''}><g class="text-body"${ts.attr}><text ${textFontAttrs(f, spaced(o) ? 'start' : anchor)}>${tspans}</text></g></g>`;
  }

  /* ---------- UML classes ----------
   * Compartments stacked without gaps, all as wide as the node: the header (stereotype, small and plain; the name in
   * bold, bold italic for an abstract class), the attributes (or the values of an enumeration) and the operations,
   * left aligned. "{static}" underlines a member, "{abstract}" sets it in italics; the operations of an interface are
   * italic. Interfaces have no attributes compartment (unless shown) and a dashed outline; an enumeration shows its
   * operations only when it has some. Padding: 8 across, 6 down. Sizes are on the 10 pt grid of the class diagram. */
  const UML_PAD = { x: 8, y: 6 }, UML_GRID = 10, UML_MIN_W = 120, UML_EMPTY = 14;
  function umlMember(line, italic) {
    let t = String(line).replace(/\s+$/, ''), underline = false, it = !!italic;
    if (/\{static\}/i.test(t)) { underline = true; t = t.replace(/\s*\{static\}\s*/ig, ' '); }
    if (/\{abstract\}/i.test(t)) { it = true; t = t.replace(/\s*\{abstract\}\s*/ig, ' '); }
    return { t: t.trim(), italic: it, underline };
  }
  // Which compartments a node shows: 'name', 'attrs', 'ops'.
  function umlFields(o) {
    const u = o.uml || {}, k = u.kind || 'class';
    if (k === 'interface') return u.showAttrs ? ['name', 'attrs', 'ops'] : ['name', 'ops'];
    if (k === 'enum') return String(u.ops || '').trim() ? ['name', 'attrs', 'ops'] : ['name', 'attrs'];
    return ['name', 'attrs', 'ops'];
  }
  // Lines and boxes of every compartment, and the size the node needs.
  function umlLayout(o) {
    const u = o.uml || {}, k = u.kind || 'class', f = o.font || { family: 'Helvetica', size: 12, color: '#000' };
    const fs = +f.size || 12, lh = Math.round(fs * 1.3 * 100) / 100, small = Math.max(7, fs - 2);
    const lines = (s) => String(s || '').split('\n').filter(x => x.trim());
    const stereo = (u.stereotype ?? M.UML_STEREOTYPES[k] ?? '').trim();
    const sections = umlFields(o).map(field => {
      let rows;
      if (field === 'name') {
        rows = [];
        if (stereo) rows.push({ t: stereo, size: small, align: 'center' });
        rows.push({ t: u.name || 'Classe', size: fs, bold: true, italic: k === 'abstract', align: 'center' });
      } else rows = lines(u[field]).map(l => ({ ...umlMember(l, field === 'ops' && k === 'interface'), size: fs, align: 'left' }));
      return { field, rows };
    });
    let wNeed = UML_MIN_W;
    sections.forEach(s => s.rows.forEach(r => { r.w = measureText(r.t, { ...f, size: r.size, bold: !!r.bold, italic: !!r.italic }).width; wNeed = Math.max(wNeed, r.w + UML_PAD.x * 2); }));
    const W = Math.ceil(wNeed / UML_GRID) * UML_GRID;
    let y = 0;
    sections.forEach(s => {
      const hh = s.rows.reduce((a, r) => a + (r.size === fs ? lh : small * 1.3), 0);
      s.y = y; s.h = s.rows.length ? hh + UML_PAD.y * 2 : UML_EMPTY; y += s.h;
    });
    const H = Math.ceil(y / UML_GRID) * UML_GRID;
    if (sections.length) sections[sections.length - 1].h += H - y; // the last compartment takes the rest of the grid step
    return { w: W, h: H, sections, fs, lh, small };
  }
  // The compartments as drawn at the node's current size (its height spread over them as the layout made it).
  function umlSections(o) {
    const L = umlLayout(o), last = L.sections[L.sections.length - 1];
    if (last) last.h += Math.max(0, o.h - L.h);
    return L;
  }
  // The compartment under a point of the page ('name', 'attrs' or 'ops').
  function umlFieldAt(o, p) {
    const L = umlSections(o), y = p.y - o.y;
    const s = L.sections.find(s => y >= s.y && y < s.y + s.h) || L.sections[y < 0 ? 0 : L.sections.length - 1];
    return s ? s.field : 'name';
  }
  function umlSectionBox(o, field) {
    const L = umlSections(o), s = L.sections.find(s => s.field === field) || L.sections[0];
    return { x: o.x, y: o.y + s.y, w: o.w, h: s.h };
  }
  function umlSVG(o, hideField) {
    const L = umlSections(o), f = o.font || {}, color = f.color || '#000', st = o.stroke || {};
    const line = st.type === 'none' ? '' : `stroke="${st.color}" stroke-width="${st.width}"`;
    let out = '';
    L.sections.forEach((s, i) => {
      if (i && line) out += `<line class="uml-sep" x1="0" y1="${s.y}" x2="${o.w}" y2="${s.y}" ${line}/>`;
      if (s.field === hideField) return;
      let y = s.y + UML_PAD.y;
      s.rows.forEach(r => {
        const h = r.size === L.fs ? L.lh : r.size * 1.3;
        const x = r.align === 'center' ? o.w / 2 : UML_PAD.x;
        out += `<text class="uml-${s.field}" x="${x}" y="${(y + h / 2).toFixed(2)}" dominant-baseline="central" text-anchor="${r.align === 'center' ? 'middle' : 'start'}" font-family="${esc(f.family || 'Helvetica')}, Helvetica, Arial, sans-serif" font-size="${r.size}" font-weight="${r.bold ? 700 : 400}" font-style="${r.italic ? 'italic' : 'normal'}"${r.underline ? ' text-decoration="underline"' : ''} fill="${color}">${esc(r.t)}</text>`;
        y += h;
      });
    });
    return `<g class="uml-class" pointer-events="none">${out}</g>`;
  }

  function textHTML(o, hidden) {
    if (!o.text) return '';
    o = fitted(o);
    const mode = modeOf(o);
    if (mode === 'latex') { if (hidden) return ''; const F = latexFormula(o); return F && !F.err ? latexSVG(o, '', F) : textHTML(latexAsSource(o, F)); }
    if (mode === 'markdown' && window.Markdown) return hidden ? '' : markdownSVG(o, '');
    if (o.textEnvelope && mode === 'simple') return hidden ? '' : envelopeSVG(o);
    const f = o.font;
    const jc = { top: 'flex-start', middle: 'center', bottom: 'flex-end' }[o.vAlign] || 'center';
    const style = [
      `font-family:${f.family}, Helvetica, Arial, sans-serif`, `font-size:${f.size}px`, `color:${f.color}`,
      `line-height:${Math.max(.5,f.lineHeight||1.2)}`, `font-weight:${f.bold ? 700 : 400}`, `font-style:${f.italic ? 'italic' : 'normal'}`,
      f.underline ? 'text-decoration:underline' : '', `text-align:${o.textAlign}`, `justify-content:${jc}`,
      // without wrapping, a line wider than the shape overflows on both sides when centred (on the left when right-aligned)
      o.wrap === false ? `align-items:${{ left: 'flex-start', right: 'flex-end' }[o.textAlign] || 'center'}` : '',
      `padding:${textPad(o).y}px ${textPad(o).x}px`, trackingEm(f) ? `letter-spacing:${trackingEm(f)}em` : '', f.kerning === false ? 'font-kerning:none' : '',
      `white-space:${o.wrap === false ? 'pre' : 'pre-wrap'}`, hidden ? 'visibility:hidden' : '',
      textShadowOf(o) ? (s => `text-shadow:${+s.dx || 0}px ${+s.dy || 0}px ${Math.max(0, +s.blur || 0)}px ${hexA(s.color, +s.opacity)}`)(textShadowOf(o)) : '',
      o.textFit === 'crop' ? 'overflow:hidden' : 'overflow:visible',
    ].filter(Boolean).join(';');
    const fo = `<foreignObject x="0" y="0" width="${o.w}" height="${o.h}" style="overflow:visible" pointer-events="none"><div xmlns="http://www.w3.org/1999/xhtml" class="og-text" style="${style}"><span>${kernedHTML(o, o.text)}</span></div></foreignObject>`;
    // «Clip to shape»: cut at the shape's outline (not only its box), as the exports do
    if (o.textFit !== 'crop') return fo;
    const clip = `tc-${o.id}`;
    return `<defs><clipPath id="${clip}"><path d="${(M.SHAPES[o.shape] || M.SHAPES.Rectangle)(o.w, o.h, o.radius, o)}"/></clipPath></defs><g clip-path="url(#${clip})">${fo}</g>`;
  }

  // An image whose file is missing from the archive keeps its "asset:" reference and shows a grey placeholder.
  const missingImage = (w, h) => `<g class="missing-image"><rect width="${w}" height="${h}" fill="#d9d9de"/><path d="M0 0L${w} ${h}M${w} 0L0 ${h}" stroke="#bdbdc4" stroke-width="1"/>` +
    `<text x="${w / 2}" y="${h / 2}" text-anchor="middle" dominant-baseline="central" font-family="Helvetica, Arial, sans-serif" font-size="${Math.max(7, Math.min(12, w / 9))}" fill="#6e6e73">${esc(tr('render.missingImage'))}</text></g>`;
  const isMissing = (src) => typeof src === 'string' && src.startsWith('asset:');
  function imageSVG(o, pfx, ctx) {
    const im = o.image; if (!im || !im.src) return '';
    const href = ctx.imageURL ? ctx.imageURL(im.src) : im.src; // on screen a short address (js/images.js), in a file the image itself
    const clip = `${pfx}c-${o.id}`;
    const d = M.SHAPES[o.shape] ? M.SHAPES[o.shape](o.w, o.h, o.radius, o) : '';
    let body;
    if (isMissing(im.src)) body = missingImage(o.w, o.h);
    else if (im.placement === 'tile') {
      body = `<defs><pattern id="${pfx}ip-${o.id}" x="${+im.ox || 0}" y="${+im.oy || 0}" width="${im.nw * im.scale}" height="${im.nh * im.scale}" patternUnits="userSpaceOnUse"><image href="${href}" width="${im.nw * im.scale}" height="${im.nh * im.scale}"/></pattern></defs><rect width="${o.w}" height="${o.h}" fill="url(#${pfx}ip-${o.id})"/>`;
    } else if (im.placement === 'natural') {
      const w = im.nw * im.scale, h = im.nh * im.scale;
      body = `<image href="${href}" x="${(o.w - w) / 2 + (+im.ox || 0)}" y="${(o.h - h) / 2 + (+im.oy || 0)}" width="${w}" height="${h}"/>`; // moved inside the shape (js/app/imagepan.js)
    } else {
      body = `<image href="${href}" width="${o.w}" height="${o.h}" preserveAspectRatio="none"/>`;
    }
    return `<clipPath id="${clip}"><path d="${d}"/></clipPath><g clip-path="url(#${clip})" opacity="${im.opacity ?? 1}">${body}</g>`;
  }

  function shapeSVG(o, ctx) {
    if (o._pmark && !ctx.clean) o = { ...o, stroke: { ...o.stroke, type: 'single', color: o._pmark === 'error' ? '#e5484d' : '#f59e0b', width: Math.max(2, o.stroke?.width || 1) } }; // a part of a Script in fault (js/app.js scriptEnforce)
    if (Kinds.is(o, 'computed') && o.computed && window.Computed) return Computed.svg(o, ctx); // drawn by its script (js/computed.js)
    if (o.uml && o.uml.kind === 'interface' && o.stroke && o.stroke.pattern !== 'dash') o = { ...o, stroke: { ...o.stroke, pattern: 'dash' } }; // an interface: dashed outline
    const pfx = ctx.pfx || '';
    const d = (M.SHAPES[o.shape] || M.SHAPES.Rectangle)(o.w, o.h, o.radius, o);
    let xf = `translate(${o.x} ${o.y})`;
    if (o.rotation) xf += ` rotate(${o.rotation} ${o.w / 2} ${o.h / 2})`;
    let flip = '';
    if (o.flipH || o.flipV) flip = `transform="translate(${o.flipH ? o.w : 0} ${o.flipV ? o.h : 0}) scale(${o.flipH ? -1 : 1} ${o.flipV ? -1 : 1})"`;
    const sh = o.shadow && o.shadow.type !== 'none' ? `filter="url(#${pfx}s-${o.id})"` : '';
    let strokes = '';
    const st = o.stroke;
    if (st && st.type === 'double') {
      strokes = `<path d="${d}" fill="none" stroke="${st.color}" stroke-width="${st.width * 3}"/><path d="${d}" fill="none" stroke="${o.fill && o.fill.type !== 'none' ? o.fill.color : '#fff'}" stroke-width="${st.width}"/>`;
    }
    // the shadow is cast by the whole closed shape, also when its fill is none or see-through: the outline alone
    // would give a blurred frame whose corners, where two sides meet, come out darker
    const solid = (o.shape !== 'Custom' || o.closed !== false) && ((o.fill && o.fill.type !== 'none') || (st && st.type !== 'none' && +st.width > 0) || o.image);
    // a see-through fill casts a lighter shadow (as much as it covers)
    const silhouette = `<g ${flip}><path d="${d}" fill="${solid ? '#000' : fillAttr(o,pfx)}"${fillOpacityAttr(o)} ${st && st.type === 'double' ? 'stroke="none"' : strokeAttrs(st)}/>${imageSVG(o, pfx, ctx)}${strokes}</g>`;
    const shadow = sh ? `<g ${sh} pointer-events="none">${silhouette}</g>` : '';
    const mainStroke = st && st.type === 'double' ? 'stroke="none"' : strokeAttrs(st);
    const innerOnly = (!o.fill || o.fill.type === 'none') && !o.image; // no fill: the inner shadow is drawn on its own
    return `<g class="obj" data-id="${o.id}" transform="${xf}">` +
      `<defs>${fillDefs(o, pfx)}${shadowDefs(o, pfx)}</defs>` +
      (o.shadow?.type !== 'front' ? shadow : '') +
      (innerShadowOn(o) && innerOnly ? `<g class="inner-shadow" filter="url(#${pfx}is-${o.id})" pointer-events="none"><g ${flip}><path d="${d}" fill="#fff" stroke="none"/></g></g>` : '') +
      `<g${innerShadowOn(o) && !innerOnly ? ` class="inner-shadow" filter="url(#${pfx}is-${o.id})"` : ''}><g ${flip}><path class="hit" d="${d}" fill="${fillAttr(o, pfx)}"${fillOpacityAttr(o)} ${mainStroke}/>` +
      `${imageSVG(o, pfx, ctx)}${strokes}</g></g>` + (o.shadow?.type === 'front' ? shadow : '') +
      (o.fill && o.fill.type === 'none' && !ctx.clean ? `<path d="${d}" fill="transparent" stroke="none" class="hitfill"/>` : '') +
      ganttProgress(o, d, pfx) +
      (o.gantt ? '' : o.uml ? umlSVG(o, ctx.editingId === o.id ? ctx.editingField : null) : ctx.svgText ? textSVG(o, pfx) : textHTML(o, ctx.editingId === o.id)) + `</g>`;
  }
  // Gantt (js/gantt.js): the done part of a task, a darker band from its start, inside the bar's outline
  function ganttProgress(o, d, pfx) {
    const p = o.gantt && (o.gantt.kind || 'task') === 'task' ? Math.max(0, Math.min(100, +o.gantt.progress || 0)) : 0; if (!p) return '';
    const id = `${pfx}gp-${o.id}`;
    return `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs><rect class="gantt-progress" x="0" y="0" width="${o.w * p / 100}" height="${o.h}" fill="#000" fill-opacity=".25" clip-path="url(#${id})" pointer-events="none"/>`;
  }

  /* ---------- lines ---------- */
  // SVG path for a resolved line geometry (see Model.lineGeometry).
  function pathFromGeometry(g, radius) {
    const near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < 0.01;
    if (g.segs && g.segs.length) {
      const S = g.segs, f = S[0], l = S[S.length - 1];
      const d = `M${f.p0.x} ${f.p0.y}` + S.map(sg => ` C${sg.c1.x} ${sg.c1.y} ${sg.c2.x} ${sg.c2.y} ${sg.p3.x} ${sg.p3.y}`).join('');
      return { d, startDir: near(f.c1, f.p0) ? (near(f.c2, f.p0) ? f.p3 : f.c2) : f.c1, endDir: near(l.c2, l.p3) ? (near(l.c1, l.p3) ? l.p0 : l.c1) : l.c2 };
    }
    const r = g.route;
    if (r.length < 2) return { d: '', startDir: r[0], endDir: r[0] };
    if (g.type === 'orthogonal' && radius > 0 && r.length > 2) {
      let d = `M${r[0].x} ${r[0].y}`;
      for (let i = 1; i < r.length - 1; i++) {
        const p = r[i], a = r[i - 1], b = r[i + 1];
        const l1 = Math.hypot(p.x - a.x, p.y - a.y), l2 = Math.hypot(b.x - p.x, b.y - p.y);
        const rr = Math.min(radius, l1 / 2, l2 / 2);
        const s = { x: p.x + (a.x - p.x) / (l1 || 1) * rr, y: p.y + (a.y - p.y) / (l1 || 1) * rr };
        const e = { x: p.x + (b.x - p.x) / (l2 || 1) * rr, y: p.y + (b.y - p.y) / (l2 || 1) * rr };
        d += ` L${s.x} ${s.y} Q${p.x} ${p.y} ${e.x} ${e.y}`;
      }
      const z = r[r.length - 1];
      return { d: d + ` L${z.x} ${z.y}`, startDir: r[1], endDir: r[r.length - 2] };
    }
    return { d: 'M' + r.map(p => `${p.x} ${p.y}`).join(' L'), startDir: r[1], endDir: r[r.length - 2] };
  }
  // Copy of a geometry with its two ends pulled back (so arrowheads cover the stroke end).
  function trimGeometry(g, startDir, startLen, endDir, endLen) {
    const c = { type: g.type, route: g.route.map(p => ({ ...p })), segs: g.segs && g.segs.map(sg => ({ p0: { ...sg.p0 }, c1: sg.c1, c2: sg.c2, p3: { ...sg.p3 } })) };
    if (c.segs) {
      if (startLen) c.segs[0].p0 = shorten(c.segs[0].p0, startDir, startLen);
      if (endLen) { const l = c.segs[c.segs.length - 1]; l.p3 = shorten(l.p3, endDir, endLen); }
    } else {
      if (startLen) c.route[0] = shorten(c.route[0], startDir, startLen);
      if (endLen) c.route[c.route.length - 1] = shorten(c.route[c.route.length - 1], endDir, endLen);
    }
    return c;
  }

  function arrowHead(kind, tip, from, w, color, scale) {
    if (!kind || kind === 'none') return '';
    const a = Math.atan2(tip.y - from.y, tip.x - from.x);
    const L = (5 + w * 2.5) * (scale || 1), W = L * 0.55;
    const pt = (dx, dy) => {
      const c = Math.cos(a), s = Math.sin(a);
      return `${(tip.x + dx * c - dy * s).toFixed(2)} ${(tip.y + dx * s + dy * c).toFixed(2)}`;
    };
    const sw = `stroke="${color}" stroke-width="${w}" stroke-linejoin="miter"`;
    switch (kind) {
      case 'filledArrow': return `<path d="M${pt(0, 0)} L${pt(-L, -W)} L${pt(-L, W)} Z" fill="${color}" ${sw}/>`;
      case 'sharpArrow': return `<path d="M${pt(0, 0)} L${pt(-L * 1.1, -W)} L${pt(-L * .75, 0)} L${pt(-L * 1.1, W)} Z" fill="${color}" ${sw}/>`;
      case 'openArrow': return `<path d="M${pt(-L, -W)} L${pt(0, 0)} L${pt(-L, W)}" fill="none" ${sw}/>`;
      case 'hollowArrow': return `<path d="M${pt(0, 0)} L${pt(-L, -W)} L${pt(-L, W)} Z" fill="#fff" ${sw}/>`;
      case 'filledDiamond': return `<path d="M${pt(0, 0)} L${pt(-L * .7, -W * .8)} L${pt(-L * 1.4, 0)} L${pt(-L * .7, W * .8)} Z" fill="${color}" ${sw}/>`;
      case 'openDiamond': return `<path d="M${pt(0, 0)} L${pt(-L * .7, -W * .8)} L${pt(-L * 1.4, 0)} L${pt(-L * .7, W * .8)} Z" fill="#fff" ${sw}/>`;
      case 'filledCircle': { const r = W * .75; return `<circle cx="${pt(-r, 0).split(' ')[0]}" cy="${pt(-r, 0).split(' ')[1]}" r="${r}" fill="${color}" ${sw}/>`; }
      case 'openCircle': { const r = W * .75; return `<circle cx="${pt(-r, 0).split(' ')[0]}" cy="${pt(-r, 0).split(' ')[1]}" r="${r}" fill="#fff" ${sw}/>`; }
      case 'bar': return `<path d="M${pt(-1, -W)} L${pt(-1, W)}" ${sw}/>`;
      case 'crowFoot': return `<path d="M${pt(-L, 0)} L${pt(0, -W)} M${pt(-L, 0)} L${pt(0, 0)} M${pt(-L, 0)} L${pt(0, W)}" fill="none" ${sw}/>`;
      // the crow's foot notation of ER diagrams: how many on this end
      case 'one': return `<path d="M${pt(-L * .45, -W)} L${pt(-L * .45, W)} M${pt(-L * .85, -W)} L${pt(-L * .85, W)}" fill="none" ${sw}/>`;
      case 'zeroOrOne': { const r = W * .5, c = pt(-L * .9 - r, 0).split(' '); return `<path d="M${pt(-L * .45, -W)} L${pt(-L * .45, W)}" fill="none" ${sw}/><circle cx="${c[0]}" cy="${c[1]}" r="${r}" fill="#fff" ${sw}/>`; }
      case 'oneOrMany': return `<path d="M${pt(-L, 0)} L${pt(0, -W)} M${pt(-L, 0)} L${pt(0, 0)} M${pt(-L, 0)} L${pt(0, W)} M${pt(-L * 1.3, -W)} L${pt(-L * 1.3, W)}" fill="none" ${sw}/>`;
      case 'zeroOrMany': { const r = W * .5, c = pt(-L - r * 1.4, 0).split(' '); return `<path d="M${pt(-L, 0)} L${pt(0, -W)} M${pt(-L, 0)} L${pt(0, 0)} M${pt(-L, 0)} L${pt(0, W)}" fill="none" ${sw}/><circle cx="${c[0]}" cy="${c[1]}" r="${r}" fill="#fff" ${sw}/>`; }
    }
    return '';
  }
  const SHORTEN = { filledArrow: 1, sharpArrow: .8, hollowArrow: 1, filledDiamond: 1.4, openDiamond: 1.4, filledCircle: .82, openCircle: .82 };
  function shorten(p, toward, len) {
    const dx = toward.x - p.x, dy = toward.y - p.y, l = Math.hypot(dx, dy) || 1;
    const k = Math.min(len, l * .45) / l;
    return { x: p.x + dx * k, y: p.y + dy * k };
  }

  // Hops belong to the visual route, never to the connection model. Only earlier
  // painted (behind) lines participate, so changing z-order changes the bridge.
  const tracedPaths=new Map();
  function traceRoute(d){
    if(tracedPaths.has(d))return tracedPaths.get(d);
    const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',d);
    const length=path.getTotalLength(),points=[];
    const at=s=>{const p=path.getPointAtLength(s);return{x:p.x,y:p.y,s};};
    const append=(a,b,depth=0)=>{
      const mid=at((a.s+b.s)/2),dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy;
      const t=den?Math.max(0,Math.min(1,((mid.x-a.x)*dx+(mid.y-a.y)*dy)/den)):0;
      if(depth<7&&Math.hypot(mid.x-a.x-t*dx,mid.y-a.y-t*dy)>.03){append(a,mid,depth+1);append(mid,b,depth+1);}else points.push(b);
    };
    points.push(at(0));const n=Math.min(2048,Math.max(1,Math.ceil(length/6)));
    for(let i=1;i<=n;i++)append(points[points.length-1],at(length*i/n));
    const value={path,length,points};if(tracedPaths.size>160)tracedPaths.clear();tracedPaths.set(d,value);return value;
  }
  function hoppedPath(d,o,ctx){
    if(!['arc','gap'].includes(o.hops)||!ctx.underLines?.length)return d;
    const target=traceRoute(d),radius=Math.max(5,(o.stroke?.width||1)*2.5),hits=[];
    for(const other of ctx.underLines){
      const geo=M.lineGeometry(other,ctx.find);if(geo.route.length<2)continue;
      const behind=traceRoute(pathFromGeometry(geo,other.radius).d);
      for(let i=1;i<target.points.length;i++)for(let j=1;j<behind.points.length;j++){
        const a=target.points[i-1],b=target.points[i],c=behind.points[j-1],e=behind.points[j];
        if(Math.max(a.x,b.x)<Math.min(c.x,e.x)||Math.max(c.x,e.x)<Math.min(a.x,b.x)||Math.max(a.y,b.y)<Math.min(c.y,e.y)||Math.max(c.y,e.y)<Math.min(a.y,b.y))continue;
        const dx=b.x-a.x,dy=b.y-a.y,ex=e.x-c.x,ey=e.y-c.y,den=dx*ey-dy*ex;
        if(Math.abs(den)<1e-8)continue;
        const rx=c.x-a.x,ry=c.y-a.y,t=(rx*ey-ry*ex)/den,u=(rx*dy-ry*dx)/den;
        if(t<0||t>1||u<0||u>1)continue;
        const s=a.s+(b.s-a.s)*t,back=c.s+(e.s-c.s)*u;
        if(s>radius*1.5&&s<target.length-radius*1.5&&back>radius&&back<behind.length-radius)hits.push(s);
      }
    }
    hits.sort((a,b)=>a-b);const centres=hits.filter((s,i)=>!i||s-hits[i-1]>radius*2.2);if(!centres.length)return d;
    const fmt=p=>`${p.x.toFixed(3)} ${p.y.toFixed(3)}`,at=s=>target.path.getPointAtLength(s);
    let out='M'+fmt(at(0)),cursor=0;
    const until=end=>{for(const p of target.points)if(p.s>cursor&&p.s<end)out+=' L'+fmt(p);out+=' L'+fmt(at(end));};
    for(const centre of centres){
      const start=centre-radius,end=centre+radius;until(start);const a=at(start),b=at(end),dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy)||1;
      if(o.hops==='gap')out+=' M'+fmt(b);
      else {const sign=dx>0||Math.abs(dx)<1e-8&&dy<0?-1:1;out+=` Q${((a.x+b.x)/2-dy/length*radius*2*sign).toFixed(3)} ${((a.y+b.y)/2+dx/length*radius*2*sign).toFixed(3)} ${fmt(b)}`;}
      cursor=end;
    }
    until(target.length);return out;
  }

  function lineSVG(o, ctx) {
    if (o.umlInvalid && !ctx.clean) o = { ...o, stroke: { ...o.stroke, color: '#e5484d' } }; // a UML relation the two classes do not allow
    if (o._pmark && !ctx.clean) o = { ...o, stroke: { ...o.stroke, type: 'single', color: o._pmark === 'error' ? '#e5484d' : '#f59e0b', width: Math.max(2, o.stroke?.width || 1) } }; // a part of a Script in fault
    const pfx = ctx.pfx || '';
    const g = M.lineGeometry(o, ctx.find);
    const r = g.route;
    if (r.length < 2) return '';
    const st = o.stroke, w = st.type === 'none' ? 0 : st.width;
    const L = (5 + w * 2.5);
    const first = pathFromGeometry(g, o.radius);
    const tipEnd = r[r.length - 1], tipStart = r[0];
    // shorten ends under solid heads so the stroke does not poke through
    const geo = pathFromGeometry(trimGeometry(g,
      first.startDir, SHORTEN[o.tail] ? L * SHORTEN[o.tail] * (o.tailScale || 1) : 0,
      first.endDir, SHORTEN[o.head] ? L * SHORTEN[o.head] * (o.headScale || 1) : 0), o.radius);
    geo.d=hoppedPath(geo.d,o,ctx);
    const sh = o.shadow && o.shadow.type !== 'none' ? `filter="url(#${pfx}s-${o.id})"` : '';
    const hitW = 10 / (ctx.zoom || 1);
    const label = o.text ? lineLabelSVG(o, ctx) : '';
    const lineBody = (st.type === 'double' ? `<path d="${geo.d}" fill="none" stroke="${st.color}" stroke-width="${w*3}"/>` : `<path d="${geo.d}" fill="none" ${strokeAttrs(st)}/>`)+arrowHead(o.head,tipEnd,first.endDir,w||1,st.color,o.headScale)+arrowHead(o.tail,tipStart,first.startDir,w||1,st.color,o.tailScale);
    const lineShadow = sh ? `<g ${sh} pointer-events="none">${lineBody}</g>` : '';
    const ends = o.umlEnds && M.UML_RELS[o.umlRel]?.ends ? umlEndsSVG(o, r, L) : '';
    return `<g class="obj line" data-id="${o.id}">${ends}<defs>${shadowDefs(o, pfx)}</defs>${o.shadow?.type !== 'front' ? lineShadow : ''}<g>` +
      (st.type === 'double' ? `<path d="${geo.d}" fill="none" stroke="${st.color}" stroke-width="${w * 3}"/><path d="${geo.d}" fill="none" stroke="#fff" stroke-width="${w}"/>` : `<path d="${geo.d}" fill="none" ${strokeAttrs(st)}/>`) +
      arrowHead(o.head, tipEnd, first.endDir, w || 1, st.color, o.headScale) +
      arrowHead(o.tail, tipStart, first.startDir, w || 1, st.color, o.tailScale) +
      `</g>${o.shadow?.type === 'front' ? lineShadow : ''}${ctx.clean ? '' : `<path class="hit" d="${first.d}" fill="none" stroke="transparent" stroke-width="${Math.max(hitW, w + 4)}"/>`}${label}</g>`;
  }
  /* UML association ends: next to each class, the multiplicity on one side of the line and the role name on the
   * other, clear of the symbol. They follow the first (or last) segment of the route, so they turn with it. */
  function umlEndsSVG(o, r, L) {
    const f = o.font || {}, fs = Math.max(7, (+f.size || 12) - 1), color = f.color || '#000';
    const fam = `${esc(f.family || 'Helvetica')}, Helvetica, Arial, sans-serif`;
    let out = '';
    for (const end of ['from', 'to']) {
      const e = o.umlEnds[end]; if (!e || (!e.mult && !e.role)) continue;
      const P = end === 'from' ? r[0] : r[r.length - 1], Q = end === 'from' ? r[1] : r[r.length - 2];
      const len = Math.hypot(Q.x - P.x, Q.y - P.y) || 1, u = { x: (Q.x - P.x) / len, y: (Q.y - P.y) / len }, n = { x: -u.y, y: u.x };
      const head = end === 'to' ? o.head : o.tail, scale = (end === 'to' ? o.headScale : o.tailScale) || 1;
      const along = 5, off = 4 + (head && head !== 'none' ? L * scale * .5 : 0);
      const A = { x: P.x + u.x * along, y: P.y + u.y * along };
      for (const [part, side] of [['mult', -1], ['role', 1]]) {
        const t = e[part]; if (!t) continue;
        const x = A.x + n.x * off * side, y = A.y + n.y * off * side, nx = n.x * side, ny = n.y * side;
        let anchor, base;
        if (Math.abs(u.x) >= Math.abs(u.y)) { anchor = u.x >= 0 ? 'start' : 'end'; base = ny > 0 ? 'hanging' : 'auto'; } // along a horizontal segment: above or below
        else { anchor = nx > 0 ? 'start' : 'end'; base = u.y >= 0 ? 'hanging' : 'auto'; } // along a vertical one: left or right
        out += `<text class="uml-end" data-end="${end}" data-part="${part}" x="${x.toFixed(2)}" y="${y.toFixed(2)}" text-anchor="${anchor}" dominant-baseline="${base}" font-family="${fam}" font-size="${fs}" font-weight="400" fill="${color}">${esc(t)}</text>`;
      }
    }
    return out ? `<g class="uml-ends" pointer-events="none">${out}</g>` : '';
  }
  function midpoint(r, fraction = .5) {
    let total = 0; const segs = [];
    for (let i = 0; i < r.length - 1; i++) { const l = Math.hypot(r[i + 1].x - r[i].x, r[i + 1].y - r[i].y); segs.push(l); total += l; }
    let t = total * Math.max(0, Math.min(1, fraction));
    for (let i = 0; i < segs.length; i++) {
      if (t <= segs[i]) { const k = t / (segs[i] || 1); return { x: r[i].x + (r[i + 1].x - r[i].x) * k, y: r[i].y + (r[i + 1].y - r[i].y) * k }; }
      t -= segs[i];
    }
    return r[0];
  }

  /* ---------- line labels ----------
   * labelMode: 'simple' (default: centred on the line, horizontal), 'pinned' (held at an anchor on the line with a fixed
   * offset in the line's own frame, turning with it), 'leader' (free on the sheet, joined to the anchor by a leader),
   * 'path' (type on a path; labelPath: rainbow, skew, ribbon, stair; an old 'gravity' reads as rainbow; labelSide: above, on, below).
   * The anchor is the point at labelPosition (fraction of the visible length). */
  const LABEL_MODES = ['simple', 'pinned', 'leader', 'path'], LABEL_PATH_STYLES = ['rainbow', 'skew', 'ribbon', 'stair'];
  // along the path only for simple text (docs/ANALISI_TESTO_V2.md §3.5): a Markdown or LaTeX label that says "path"
  // (from a file) is drawn as a simple label
  const labelMode = (o) => { const m = LABEL_MODES.includes(o.labelMode) ? o.labelMode : 'simple'; return m === 'path' && modeOf(o) !== 'simple' ? 'simple' : m; };
  // The visible route (curves and Béziers included) as a dense polyline with arc length.
  function labelTrack(o, find) {
    const g = M.lineGeometry(o, find); if (g.route.length < 2) return null;
    return traceRoute(pathFromGeometry(g, o.radius).d);
  }
  // Point and direction (radians) at arc length s; beyond the ends the end segments are extended.
  function trackAt(t, s) {
    const P = t.points, n = P.length;
    if (n < 2) return { x: P[0]?.x || 0, y: P[0]?.y || 0, a: 0 };
    let i = 1;
    if (s >= P[n - 1].s) i = n - 1;
    else if (s > 0) { let lo = 1, hi = n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (P[m].s < s) lo = m + 1; else hi = m; } i = lo; }
    let a = P[i - 1], b = P[i];
    while (i < n - 1 && b.s - a.s < 1e-9) { i++; a = P[i - 1]; b = P[i]; }
    const len = b.s - a.s || 1, k = (s - a.s) / len;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, a: Math.atan2(b.y - a.y, b.x - a.x) };
  }
  function labelAnchor(o, find) {
    const t = labelTrack(o, find); if (!t) return { x: 0, y: 0, a: 0 };
    return trackAt(t, t.length * Math.max(0, Math.min(1, o.labelPosition ?? .5)));
  }
  // Text angle that never reads upside down.
  const readable = (a) => { let d = a * 180 / Math.PI; while (d > 90) d -= 180; while (d <= -90) d += 180; return d; };
  function lineLabelBox(o, find) {
    const font = o.font || M.defaultShapeStyle().font, mode = labelMode(o);
    const lines = mode === 'path' ? [String(o.text || '').replace(/\s*\n\s*/g, ' ')] : String(o.text || '').split('\n');
    // a LaTeX label (not along the path): the formula's box, with the same margins as a line of text
    const F = mode !== 'path' && modeOf(o) === 'latex' && o.text ? latexFormula(o) : null, math = F && !F.err ? F : null;
    // a Markdown label: its laid-out lines, centred
    const md = mode !== 'path' && !math && modeOf(o) === 'markdown' && o.text && window.Markdown ? Markdown.layout(o.text, font, { lineHeight: font.lineHeight || 1.4 }) : null;
    const w = math ? Math.max(20, math.w * font.size + 10) : md ? Math.max(20, md.w + 10) : Math.max(20, ...lines.map(s => measureText(s, font).width + 10));
    const lineHeight = font.size * Math.max(.5, font.lineHeight || 1.4), h = math ? math.h * font.size + 8 : md ? md.h + 4 : lineHeight * lines.length + 4;
    let c, rot = 0;
    if (mode === 'simple') c = midpoint(M.routePoints(o, find), o.labelPosition ?? .5) || { x: 0, y: 0 };
    else {
      const A = labelAnchor(o, find);
      if (mode === 'pinned') {
        const off = o.labelOffset || { t: 0, n: h / 2 + 6 }, ux = Math.cos(A.a), uy = Math.sin(A.a);
        c = { x: A.x + ux * off.t + uy * off.n, y: A.y + uy * off.t - ux * off.n };
        rot = readable(A.a);
      } else if (mode === 'leader') c = o.labelAt || { x: A.x + 40 + w / 2, y: A.y - 40 };
      else c = A;
    }
    return { x: c.x - w / 2, y: c.y - h / 2, w, h, cx: c.x, cy: c.y, rot, font: F && F.err ? { ...font, color: LATEX_ERROR } : font, lines, lineHeight, mode, math, md };
  }
  const fontAttrs = (f) => `font-family="${f.family}, Helvetica, sans-serif" font-size="${f.size}" font-weight="${f.bold ? 700 : 400}" font-style="${f.italic ? 'italic' : 'normal'}" fill="${f.color}"`;
  function lineLabelSVG(o, ctx) {
    const box = lineLabelBox(o, ctx.find), f = box.font, editing = ctx.editingId === o.id, bg = ctx.canvasFill || '#fff';
    if (box.mode === 'path') return editing ? '' : pathLabelSVG(o, ctx, box);
    const tspans = box.lines.map((s, i) => `<tspan x="${box.w / 2}" y="${(2 + box.lineHeight / 2 + f.size * .35 + i * box.lineHeight).toFixed(2)}">${esc(s) || ' '}</tspan>`).join('');
    const tf = box.rot ? `translate(${box.cx} ${box.cy}) rotate(${box.rot.toFixed(2)}) translate(${-box.w / 2} ${-box.h / 2})` : `translate(${box.x} ${box.y})`;
    let leader = '';
    if (box.mode === 'leader') {
      // leader: from the side of the label facing the anchor, a short shoulder, then straight to the anchor
      const A = labelAnchor(o, ctx.find), left = A.x < box.cx, sx = left ? box.x : box.x + box.w, kx = sx + (left ? -8 : 8);
      const col = o.stroke?.color || '#000', lw = Math.max(.75, Math.min(1.5, o.stroke?.width || 1));
      leader = `<g class="label-leader" pointer-events="none"><path d="M${sx} ${box.cy} L${kx} ${box.cy} L${A.x} ${A.y}" fill="none" stroke="${col}" stroke-width="${lw}"/><circle cx="${A.x}" cy="${A.y}" r="${1.5 + lw}" fill="${col}"/></g>`;
    }
    return leader + `<g class="line-label" data-label-mode="${box.mode}" transform="${tf}"><rect width="${box.w}" height="${box.h}" fill="${bg}"/>` +
      (editing ? '' : box.md ? Markdown.svg(box.md, 5, 2, box.w - 10, 'center', f.color) : box.math ? MathTeX.svgAt(box.math, (box.w - box.math.w * f.size) / 2, (box.h - box.math.h * f.size) / 2, f.size, f.color) : `<text x="${box.w / 2}" y="${(2 + box.lineHeight / 2 + f.size * .35).toFixed(2)}" text-anchor="middle" font-family="${f.family}, Helvetica, sans-serif" font-size="${f.size}" font-weight="${f.bold ? 700 : 400}" font-style="${f.italic ? 'italic' : 'normal'}"${f.underline ? ' text-decoration="underline"' : ''} fill="${f.color}" xml:space="preserve">${tspans}</text>`) + '</g>';
  }
  // Type on a path: one glyph per character, laid along the visible route, centred on the anchor, reading left to right.
  function pathLabelSVG(o, ctx, box) {
    const t = labelTrack(o, ctx.find); if (!t) return '';
    const f = box.font, style = LABEL_PATH_STYLES.includes(o.labelPath) ? o.labelPath : 'rainbow', side = ['above', 'on', 'below'].includes(o.labelSide) ? o.labelSide : 'above';
    const chars = [...box.lines[0]], widths = chars.map(ch => measureText(ch, f).width), W = widths.reduce((a, b) => a + b, 0), L = t.length;
    const first = t.points[0], last = t.points[t.points.length - 1], rev = last.x < first.x - 1e-6 || (Math.abs(last.x - first.x) < 1e-6 && last.y < first.y);
    const at = (s) => { const q = trackAt(t, rev ? L - s : s); return rev ? { x: q.x, y: q.y, a: Math.atan2(-Math.sin(q.a), -Math.cos(q.a)) } : q; };
    const pos = Math.max(0, Math.min(1, o.labelPosition ?? .5)), s0 = (rev ? L * (1 - pos) : L * pos) - W / 2;
    const gap = (o.stroke?.type === 'none' ? 0 : (o.stroke?.width || 1)) / 2 + 3;
    const k = side === 'above' ? gap : side === 'on' ? -f.size * .35 : -(gap + f.size * .75);
    // upright glyphs (skew, stair) advance by their width across the page, not along the curve, so they never overlap
    // on steep stretches: walk the route until the horizontal advance equals the glyph width
    let starts = null;
    if (style === 'skew' || style === 'stair') {
      const walk = (from) => { const out = []; let s = from; for (const w of widths) { out.push(s); const x0 = at(s).x; let step = Math.max(.5, w / 8), n = 0; while (at(s).x - x0 < w && n++ < 400 && s - out[out.length - 1] < w * 2.5) s += step; } out.push(s); return out; };
      const first = walk(0), span = first[first.length - 1] - first[0], c = rev ? L * (1 - pos) : L * pos;
      starts = walk(c - span / 2);
    }
    let cum = 0, out = '';
    const n2 = (v) => +v.toFixed(2);
    chars.forEach((ch, i) => {
      const w = widths[i], sMid = starts ? (starts[i] + starts[i + 1]) / 2 : s0 + cum + w / 2, P = at(sMid), ux = Math.cos(P.a), uy = Math.sin(P.a), up = { x: uy, y: -ux };
      let attrs;
      if (style === 'rainbow') { const B = { x: P.x + up.x * k, y: P.y + up.y * k }; attrs = `x="${n2(B.x)}" y="${n2(B.y)}" text-anchor="middle" transform="rotate(${n2(P.a * 180 / Math.PI)} ${n2(B.x)} ${n2(B.y)})"`; }
      else if (style === 'skew') { // vertical edges stay vertical, the baseline follows the path
        const S0 = at(starts[i]), a = Math.max(-1.2, Math.min(1.2, P.a)), B = { x: S0.x + w / 2, y: P.y - k / Math.max(.35, Math.cos(a)) };
        attrs = `x="0" y="0" text-anchor="middle" transform="translate(${n2(B.x)} ${n2(B.y)}) skewY(${n2(a * 180 / Math.PI)})"`;
      } else if (style === 'ribbon') { // horizontal edges stay horizontal, vertical edges stand perpendicular to the path
        const c = Math.cos(P.a), cs = Math.sign(c || 1) * Math.max(.25, Math.abs(c)), B = { x: P.x + up.x * k, y: P.y + up.y * k };
        attrs = `x="0" y="0" text-anchor="middle" transform="matrix(${n2(cs)} 0 ${n2(-Math.sin(P.a))} ${n2(cs)} ${n2(B.x)} ${n2(B.y)})"`;
      } else { // stair: upright glyphs whose baseline starts on the path
        // each step sits clear of the line: above it, on the higher end of its slot; below it, on the lower end
        const S = at(starts[i]), E = at(starts[i + 1]), y = side === 'above' ? Math.min(S.y, E.y) : side === 'below' ? Math.max(S.y, E.y) : (S.y + E.y) / 2;
        attrs = `x="${n2(S.x)}" y="${n2(y - k)}" text-anchor="start"`;
      }
      out += `<text class="label-char" ${attrs}>${esc(ch)}</text>`;
      cum += w;
    });
    const halo = `stroke="${ctx.canvasFill || '#fff'}" stroke-width="3" stroke-linejoin="round" paint-order="stroke"`;
    return `<g class="line-label path-label" data-label-mode="path" data-label-style="${style}" ${fontAttrs(f)} ${halo} xml:space="preserve">${out}</g>`;
  }

  function objectSVG(o, ctx) { return o.type === 'line' ? lineSVG(o, ctx) : shapeSVG(o, ctx); }

  function gridSVG(c, zoom) {
    const g = c.grid, minor = g.major / Math.max(1, g.minor);
    const sw = 1 / zoom;
    // lines closer than 4 px on screen would only paint the area blue (.graffle files with a 1 pt grid): left out
    const showMinor = minor * zoom >= 4, showMajor = g.showMajor && g.major * zoom >= 4;
    if (!showMinor && !showMajor) return '';
    return `<defs><pattern id="gridMinor" width="${minor}" height="${minor}" patternUnits="userSpaceOnUse">${showMinor ? `<path d="M${minor} 0 V${minor} H0" fill="none" stroke="#d8e4f2" stroke-width="${sw}"/>` : ''}</pattern>` +
      `<pattern id="gridMajor" width="${g.major}" height="${g.major}" patternUnits="userSpaceOnUse"><rect width="${g.major}" height="${g.major}" fill="url(#gridMinor)"/>${showMajor ? `<path d="M${g.major} 0 V${g.major} H0" fill="none" stroke="#a9c1de" stroke-width="${sw}"/>` : ''}</pattern></defs>` +
      `<rect class="grid" width="${c.width}" height="${c.height}" fill="url(#gridMajor)" pointer-events="none"/>`;
  }

  function pageBreaksSVG(c, zoom) {
    if (!c.showPageBreaks || c.mode !== 'fixed') return '';
    let s = '';
    for (let i = 1; i < c.pagesX; i++) s += `<line x1="${i * M.pageSize(c).w}" y1="0" x2="${i * M.pageSize(c).w}" y2="${c.height}"/>`;
    for (let j = 1; j < c.pagesY; j++) s += `<line x1="0" y1="${j * M.pageSize(c).h}" x2="${c.width}" y2="${j * M.pageSize(c).h}"/>`;
    return s ? `<g class="pagebreaks" stroke="#9aa7b8" stroke-width="${1 / zoom}" stroke-dasharray="${4 / zoom} ${4 / zoom}" pointer-events="none">${s}</g>` : '';
  }

  // Full canvas content (used for thumbnails and SVG export).
  const joined = (parts) => parts.map(p => p.parts ? p.open + joined(p.parts) + '</g>' : p.svg).join('');
  const canvasSVG = (c, ctx) => joined(canvasParts(c, ctx));
  // The same as a list of pieces, for the main view (js/scene.js): { key, svg }, or { key, open, parts } for a layer.
  function canvasParts(c, ctx) {
    const byId = new Map(); for (const l of c.layers) for (const o of l.objects) if (!byId.has(o.id)) byId.set(o.id, o);
    const find = (id) => byId.get(id) || null;
    ctx = Object.assign({ find, canvasFill: c.fill.color }, ctx);
    const parts = [], add = (key, svg) => { if (svg) parts.push({ key, svg }); };
    let body = '';
    const fill = c.fill.type === 'none' ? 'none' : c.fill.color;
    if (!ctx.noBackground) body += `<rect class="canvas-bg" width="${c.width}" height="${c.height}" fill="${fill}"/>`;
    if (c.background && isMissing(c.background.src)) body += `<g pointer-events="none">${missingImage(c.width, c.height)}</g>`;
    else if (c.background && c.background.src) {
      // a fixed area of several pages may repeat the image on every page (background.repeat 'page'); otherwise one image over the area
      const b = c.background, href = ctx.imageURL ? ctx.imageURL(b.src) : b.src, img = (x, y, w, h) => `<image href="${href}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="${b.mode === 'stretch' ? 'none' : 'xMidYMid meet'}" opacity="${b.opacity ?? 1}" pointer-events="none"/>`;
      if (b.repeat === 'page' && c.mode === 'fixed' && (c.pagesX > 1 || c.pagesY > 1)) {
        const pg = M.pageSize(c);
        for (let j = 0; j < c.pagesY; j++) for (let i = 0; i < c.pagesX; i++) body += img(i * pg.w, j * pg.h, pg.w, pg.h);
      } else body += img(0, 0, c.width, c.height);
    }
    add('background', body);
    if (ctx.showGrid && (ctx.printGrid || ctx.forPrint || c.grid.show) && !c.grid.front) add('grid', gridSVG(c, ctx.zoom || 1));
    if (ctx.showPageBreaks) add('breaks', pageBreaksSVG(c, ctx.zoom || 1));
    const underLines=[];
    // layers are listed top→bottom in the sidebar; draw bottom first.
    for (let i = c.layers.length - 1; i >= 0; i--) {
      const l = c.layers[i];
      if (!l.visible) continue;
      if (ctx.forPrint && !l.printable) continue;
      const objs = (ctx.onlyIds ? l.objects.filter(o => ctx.onlyIds.has(o.id)) : l.objects).filter(o => !o.layoutHidden);
      const hosts = window.App && App.diagramHosts && (ctx.preview || c === App.canvas()) ? App.diagramHosts(c).filter(h => h.layer === l && window.Layout && Layout.config(h)) : []; // complex objects in this layer
      const inside = [], put = (key, svg) => { if (svg) inside.push({ key, svg }); };
      hosts.forEach(h => put('lanes:' + h.id, layoutLanes(h, ctx) + ganttGrid(h)));
      for (const o of objs) {
        put('o:' + o.id, objectSVG(o, { ...ctx, underLines }));
        if (o.type === 'line' && o.stroke?.type !== 'none' && o.stroke?.width > 0) underLines.push(o);
      }
      hosts.forEach(h => put('junctions:' + h.id, layoutJunctions(h)));
      hosts.forEach(h => put('marks:' + h.id, layoutCrosses(h) + ganttBarLabels(h, ctx)));
      if (!ctx.clean) hosts.forEach(h => put('badges:' + h.id, layoutBadges(h)));
      parts.push({ key: 'layer:' + l.id, open: `<g class="layer" data-layer="${l.id}">`, parts: inside });
    }
    if (ctx.showGrid && (ctx.printGrid || ctx.forPrint || c.grid.show) && c.grid.front) add('grid-front', gridSVG(c, ctx.zoom || 1));
    return parts;
  }

  // Collapsed nodes of an automatic layout: a badge with the number of hidden nodes; a click expands the node.
  // Junction dots of an orthogonal layout (part of the drawing: exported too), where lines of the same source part.
  function layoutJunctions(l) {
    if (!l.layout || !l.layout.junctions || !window.Layout || !Layout.config(l) || !['orthogonal', 'hierarchical'].includes(Layout.config(l).type)) return '';
    const line = l.objects.find(o => o.type === 'line' && o.fromPort && !o.layoutHidden), col = line?.stroke?.color || '#000', w = Math.max(1, line?.stroke?.width || 1);
    return `<g class="layout-junctions" pointer-events="none">${l.layout.junctions.map(p => `<circle cx="${p.x}" cy="${p.y}" r="${2 + w * 1.5}" fill="${col}"/>`).join('')}</g>`;
  }
  // Lanes of a swimlane layout (part of the drawing): bodies tinted like their headers, or dashed lifelines (sequence),
  // pools around their lanes, and the headers repeated at the start of every page when asked.
  // Gantt (js/gantt.js): the header with the units or the dates, the column of the names (indented, a triangle on the
  // summaries), the lines of the rows and of the units, behind the bars.
  function ganttGrid(l) {
    if (!l.layout || l.layout.type !== 'gantt' || !window.Gantt) return '';
    const P = Gantt.picture(l), g = P.g;
    let s = '';
    // the frame is the Gantt's background: a click on it is a click on the whole object (js/app.js, objAt)
    for (const r of P.rects) s += `<rect${r.cls ? ` class="${r.cls}"` : ''}${r.cls === 'gantt-frame' ? ` data-gantt-host="${l.id}" pointer-events="all"` : ''} x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${r.fill}" stroke="${r.stroke}"/>`;
    for (const q of P.lines) s += `<line${q.cls ? ` class="${q.cls}"` : ''} x1="${q.x1}" y1="${q.y1}" x2="${q.x2}" y2="${q.y2}" stroke="${q.color}"${q.width !== 1 ? ` stroke-width="${q.width}"` : ''}/>`;
    // each column clips its texts
    for (const c of g.columns) s += `<clipPath id="gantt-${c.key}-${l.id}"><rect x="${c.x}" y="${g.y0}" width="${Math.max(0, c.w - 3)}" height="${g.y1 - g.y0}"/></clipPath>`;
    for (const t of P.texts) {
      const f = t.font, cy = t.y + t.h / 2, x = t.align === 'center' ? t.x + t.w / 2 : t.align === 'right' ? t.x + t.w : t.x;
      s += `<text${t.cls ? ` class="${t.cls}"` : ''}${t.id ? ` data-gantt-${t.cls === 'gantt-name' ? 'name' : t.cls === 'gantt-res' ? 'res' : 'cell'}="${t.id}"` : ''}${t.col ? ` clip-path="url(#gantt-${t.col}-${l.id})"` : ''} x="${x}" y="${cy + f.size * .35}"${t.align === 'center' ? ' text-anchor="middle"' : t.align === 'right' ? ' text-anchor="end"' : ''} font-family="${esc(f.family || 'Helvetica')}" font-size="${f.size}"${f.bold ? ' font-weight="bold"' : ''}${f.italic ? ' font-style="italic"' : ''} fill="${esc(f.color || '#1d1d1f')}">${esc(t.text)}</text>`;
    }
    let hits = '';
    // the cells of the names, to click (select) and click again (edit): outside the clip, which WebKit does not hit-test through
    const nc = g.columns.find(c => c.key === 'name');
    if (nc) for (const r of g.rows) { const x = nc.x + 8 + r.depth * 14 - 2; hits += `<rect class="gantt-name-hit" data-gantt-name="${r.o.id}" x="${x}" y="${r.y}" width="${Math.max(10, nc.x + nc.w - x - 4)}" height="${g.R}" fill="transparent" pointer-events="all" style="cursor:text"/>`; }
    return `<g class="gantt-grid" pointer-events="none">${s}${hits}</g>`;
  }
  // The triangle of a summary, inside its bar: closes or opens it (js/app.js, the pointer)
  function ganttTwisty(r, x, cy, color) {
    return `<rect class="gantt-twisty-hit" data-gantt-twisty="${r.o.id}" x="${x - 3}" y="${cy - 7}" width="14" height="14" fill="transparent" pointer-events="all" style="cursor:pointer"><title>${esc(tr(r.collapsed ? 'gantt.expand' : 'gantt.collapse'))}</title></rect>` +
      `<path class="gantt-twisty" pointer-events="none" data-gantt-twisty="${r.o.id}" d="${r.collapsed ? `M${x + 1} ${cy - 4}L${x + 7} ${cy}L${x + 1} ${cy + 4}Z` : `M${x} ${cy - 3}L${x + 8} ${cy - 3}L${x + 4} ${cy + 3}Z`}" fill="${color}"/>`;
  }
  // Over the bars: the triangle of each summary (in its bar) and, with «Names in the bars», the names: inside the bar
  // when they fit (white on a summary), else just after it; a milestone's after the diamond.
  function ganttBarLabels(l, ctx) {
    if (!l.layout || l.layout.type !== 'gantt' || !window.Gantt) return '';
    const g = Gantt.grid(l); let s = '';
    for (const r of g.rows) {
      const o = r.o, f = o.font || {}, size = Math.min(+f.size || 12, g.R * .6), cy = o.y + o.h / 2;
      const tw = r.summary && o.w >= 14;
      if (tw) s += ganttTwisty(r, o.x + 4, cy, '#ffffff');
      if (!g.barLabels || (ctx && ctx.editingId === o.id)) continue;
      const name = String(o.text || '').split('\n')[0]; if (!name) continue;
      const font = { family: f.family || 'Helvetica', size, bold: r.kind === 'summary' || !!f.bold, italic: !!f.italic };
      const pad = tw ? 16 : 4, w = measureText(name, font).width, inside = r.kind !== 'milestone' && w + pad + 4 <= o.w;
      const x = inside ? o.x + pad : o.x + o.w + 5, fill = inside && r.kind === 'summary' ? '#ffffff' : (f.color || '#1d1d1f');
      s += `<text class="gantt-bar-label" data-gantt-name="${o.id}" x="${x}" y="${cy + size * .35}" font-family="${esc(font.family)}" font-size="${size}"${font.bold ? ' font-weight="bold"' : ''}${font.italic ? ' font-style="italic"' : ''} fill="${esc(fill)}">${esc(name)}</text>`;
    }
    return s ? `<g class="gantt-bar-labels" pointer-events="none">${s}</g>` : '';
  }
  // Sequence diagrams: the X that ends the lifeline of a destroyed object, over the activations
  function layoutCrosses(l) {
    if (!l.layout || l.layout.type !== 'swimlane' || l.layout.kind !== 'sequence' || !window.Layout) return '';
    const g = Layout.lanes(l); if (!g) return '';
    const col = (h) => h.stroke && h.stroke.type !== 'none' ? h.stroke.color : '#9aa3b2', sw = (h) => Math.max(1, (h.stroke && h.stroke.width) || 1);
    const s = g.lanes.filter(ln => ln.cross).map(ln => { const x = ln.cross, h = ln.header;
      return `<path class="lane-destroy" data-lane="${h.id}" d="M${x.x - 7} ${x.y - 7}L${x.x + 7} ${x.y + 7}M${x.x + 7} ${x.y - 7}L${x.x - 7} ${x.y + 7}" stroke="${col(h)}" stroke-width="${sw(h) * 1.5}" fill="none"/>`; }).join('');
    return s ? `<g class="layout-crosses" pointer-events="none">${s}</g>` : '';
  }
  function layoutLanes(l, ctx) {
    if (!l.layout || l.layout.type !== 'swimlane' || !window.Layout) return '';
    const g = Layout.lanes(l); if (!g) return '';
    const col = (h) => h.stroke && h.stroke.type !== 'none' ? h.stroke.color : '#9aa3b2', sw = (h) => Math.max(1, (h.stroke && h.stroke.width) || 1);
    const tint = (h) => h.fill && h.fill.type !== 'none' && h.fill.color ? h.fill.color : 'none';
    let s = '';
    g.lanes.forEach(ln => {
      const h = ln.header, b = ln.body, q = ln.line;
      if (g.kind === 'sequence') {
        s += `<line class="lane-lifeline" data-lane="${h.id}" x1="${q.x1}" y1="${q.y1}" x2="${q.x2}" y2="${q.y2}" stroke="${col(h)}" stroke-width="${sw(h)}" stroke-dasharray="6 4"/>`;
      }
      else s += `<rect class="lane-body" data-lane="${h.id}" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${tint(h)}" fill-opacity=".18" stroke="${col(h)}" stroke-width="${sw(h)}"/>`;
    });
    g.pools.forEach(p => { const b = p.box; s += `<rect class="lane-pool" data-lane="${p.header.id}" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="none" stroke="${col(p.header)}" stroke-width="${sw(p.header) * 1.5}"/>`; });
    s += timeRuler(l, g);
    return `<g class="layout-lanes" pointer-events="none">${s}</g>`;
  }
  // The time ruler of a Gantt (a domain profile with place and timescale, js/app/script.js scriptReadBack): a band above the
  // lanes with a tick and a date at every unit (spaced so the dates do not touch).
  function timeRuler(l, g) {
    const T = l.layout.time; if (!T || !T.header || g.vert || !(T.per > 0)) return '';
    const b = g.bounds, H = 22, y0 = b.y - H, x1 = g.end, unit = T.unit === 'week' ? 7 : T.unit === 'month' ? 30 : 1;
    const day = (d) => new Date(d * 864e5), lab = (d) => { const t = day(d); return T.unit === 'month' ? t.toISOString().slice(0, 7) : `${String(t.getUTCDate()).padStart(2, '0')}/${String(t.getUTCMonth() + 1).padStart(2, '0')}`; };
    let step = unit; while (step * T.per < 44) step += unit;
    let out = `<rect class="time-ruler" x="${g.bodyStart}" y="${y0}" width="${Math.max(0, x1 - g.bodyStart)}" height="${H}" fill="#f4f6fa" stroke="#9aa3b2"/>`;
    // weeks start on Monday, months on the 1st
    let d = T.t0; if (T.unit === 'week') d -= (day(d).getUTCDay() + 6) % 7; if (T.unit === 'month') d -= day(d).getUTCDate() - 1;
    for (let k = 0; k < 400; k++, d += step) {
      const x = T.x0 + (d - T.t0) * T.per; if (x > x1) break; if (x < g.bodyStart - .5) continue;
      out += `<line x1="${x}" y1="${y0 + H - 6}" x2="${x}" y2="${y0 + H}" stroke="#9aa3b2"/><text x="${x + 3}" y="${y0 + 14}" font-family="Helvetica" font-size="10" fill="#4a5568">${esc(lab(d))}</text>`;
    }
    return `<g class="time-ruler-band">${out}</g>`;
  }
  function layoutBadges(l) {
    if (!l.layout || !window.Layout || !Layout.config(l)) return '';
    return l.objects.filter(o => o.layoutCollapsed && !o.layoutHidden && o.type !== 'line' && (l.diagram || !(window.App && App.diagramOf && App.diagramOf(o)))).map(o => {
      const n = Layout.hiddenBelow(l, o.id), r = Layout.BADGE_R, p = Layout.badgeCenter(l, o);
      return `<g class="layout-badge" data-layout-expand="${o.id}" style="cursor:pointer"><title>${esc(tr('render.hiddenNodes', { n }))}</title><circle cx="${p.x}" cy="${p.y}" r="${r}" fill="#7a4dd8" stroke="#fff" stroke-width="1.5"/><text x="${p.x}" y="${p.y + 3.5}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="10" font-weight="700" fill="#fff">+${n}</text></g>`;
    }).join('');
  }

  /* ---------- selection overlay ---------- */
  function overlaySVG(app) {
    const z = app.zoom, hs = 7 / z, sw = 1 / z, multi = app.selectedObjects().length > 1;
    const c = app.canvas();
    let s = '';
    if (app.hoverTarget) {
      const o = app.find(app.hoverTarget);
      if (o) s += (o.type === 'line' ? '' : `<rect x="${o.x - 2 / z}" y="${o.y - 2 / z}" width="${o.w + 4 / z}" height="${o.h + 4 / z}" fill="none" stroke="#2f7cf6" stroke-width="${2 / z}" rx="${2 / z}"/>`) +
        magnetsSVG(o, z, app);
    }
    if (app.showMagnets) app.allObjects().filter(o => o.type !== 'line' && o.id !== app.hoverTarget).forEach(o => { s += magnetsSVG(o, z, app); });
    // anchor of a pinned label or of a leader: a diamond on the line, dragged along it (drawn after, so above the points)
    const anchors = () => multi ? '' : app.selectedObjects().filter(o => o.type === 'line' && o.text && ['pinned', 'leader'].includes(o.labelMode) && !app.isLocked(o)).map(o => {
      const A = labelAnchor(o, app.find), d = 5.5 / z;
      return `<path class="handle label-anchor" data-handle="label-anchor" data-id="${o.id}" d="M${A.x} ${A.y - d} L${A.x + d} ${A.y} L${A.x} ${A.y + d} L${A.x - d} ${A.y} Z" fill="#ff8a00" stroke="#fff" stroke-width="${1.2 / z}"><title>${esc(tr('render.labelAnchor'))}</title></path>`;
    }).join('');
    // the handle in the middle of a stretch of an orthogonal line: it moves the stretch across
    const stretchHandle = (o, k, a, b) => {
      const hz = Math.abs(a.y - b.y) < .01, m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, T = 6 / z;
      const L2 = Math.max(T, Math.min(14 / z, Math.hypot(a.x - b.x, a.y - b.y)));
      return `<rect class="handle" data-handle="lseg" data-index="${k}" data-id="${o.id}" x="${m.x - (hz ? L2 : T) / 2}" y="${m.y - (hz ? T : L2) / 2}" width="${hz ? L2 : T}" height="${hz ? T : L2}" rx="${T / 2}" fill="#fff" stroke="#7a4dd8" stroke-width="${1.5 * sw}" style="cursor:${hz ? 'ns-resize' : 'ew-resize'}"><title>${esc(tr('render.dragSegment'))}</title></rect>`;
    };
    // a complex object selected as a whole: only the frame of its layout (drawn below), no handles of its parts
    const diagSel = app.selectedDiagram && app.selectedDiagram();
    (diagSel ? [] : app.selectedObjects()).forEach(o => {
      if (o.type === 'line') {
        const g = M.lineGeometry(o, app.find);
        if (app.isLocked(o)) {
          const b=M.bbox([o],app.find);s+=`<rect x="${b.x-4/z}" y="${b.y-4/z}" width="${b.w+8/z}" height="${b.h+8/z}" fill="none" stroke="#888" stroke-width="${sw}" stroke-dasharray="${3/z} ${3/z}" pointer-events="none"/>`;
          return;
        }
        // End and control handles indicate selection without painting over the stroke.
        if(multi)return;
        const r = g.route;
        if (app.laidOut && app.laidOut(o)) { // automatic layout: selected but not editable, the ends stay attached
          const ll = app.autoLayer(o), free = ll && ['orthogonal', 'swimlane'].includes(Layout.config(ll).type) && !ll.locked;
          // a free orthogonal graph: the ends can be dragged onto another shape; otherwise they stay attached
          [r[0], r[r.length - 1]].forEach((q, i) => { if (!i && !Kinds.can(o, 'detachFrom')) return; s += free ? `<circle class="handle" data-handle="pt" data-index="${i ? o.points.length - 1 : 0}" data-id="${o.id}" cx="${q.x}" cy="${q.y}" r="${4.5 / z}" fill="#36c25b" stroke="#2f7cf6" stroke-width="${sw}" style="cursor:move"><title>${esc(tr('render.dragEnd'))}</title></circle>` : `<circle cx="${q.x}" cy="${q.y}" r="${4.5 / z}" fill="#36c25b" stroke="#2f7cf6" stroke-width="${sw}" pointer-events="none"/>`; });
          // orthogonal layout: the middle segments can be moved across (the end stubs stay with their ports)
          if (ll && Layout.config(ll).type === 'orthogonal' && !ll.locked) for (let k = 1; k < r.length - 2; k++) s += stretchHandle(o, k, r[k], r[k + 1]);
          return;
        }
        // an orthogonal line on its own: every stretch can be moved across, except the ones that reach a shape (the magnet decides there)
        const ortho = o.lineType === 'orthogonal';
        if (ortho) for (const l of M.orthoStretches(o, app.find)) if (!l.held) s += stretchHandle(o, l.k, l.a, l.b);
        const pts = o.points.map((p, i) => i === 0 ? r[0] : i === o.points.length - 1 ? r[r.length - 1] : g.P[i]);
        const selPt = app.selPoint && app.selPoint.id === o.id ? app.selPoint.index : -1;
        // Bézier handles: a thin line from the point to a round knob
        if (o.lineType === 'bezier' && g.H) {
          pts.forEach((p, i) => {
            const h = g.H[i];
            [['in', h.ix, h.iy, i > 0], ['out', h.ox, h.oy, i < pts.length - 1]].forEach(([side, dx, dy, ok]) => {
              if (!ok || (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6)) return;
              const q = { x: p.x + dx, y: p.y + dy };
              s += `<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}" stroke="#ff8a00" stroke-width="${sw}" pointer-events="none"/>` +
                `<circle class="handle" data-handle="bz" data-side="${side}" data-index="${i}" data-id="${o.id}" cx="${q.x}" cy="${q.y}" r="${hs / 2}" fill="#fff" stroke="#ff8a00" stroke-width="${sw}"/>`;
            });
          });
        }
        pts.forEach((p, i) => {
          if (i === 0 && !Kinds.can(o, 'detachFrom')) return; // a multipart branch: its end at the centre stays there
          const end = i === 0 || i === pts.length - 1;
          if (ortho && !end) return; // its stretches have the handles
          const attached = (i === 0 && o.from) || (i === pts.length - 1 && o.to);
          const sel = i === selPt, k = sel ? 1.5 : 1;
          const fill = sel ? '#ff8a00' : attached ? '#36c25b' : end ? '#fff' : '#2f7cf6';
          const corner = !end && o.points[i].corner;
          s += !end
            ? `<rect class="handle" data-handle="pt" data-index="${i}" data-id="${o.id}" x="${p.x - hs * k / 2}" y="${p.y - hs * k / 2}" width="${hs * k}" height="${hs * k}" fill="${fill}" stroke="${sel ? '#fff' : '#2f7cf6'}" stroke-width="${sw}" ${corner ? `transform="rotate(45 ${p.x} ${p.y})"` : ''}/>`
            : `<circle class="handle" data-handle="pt" data-index="${i}" data-id="${o.id}" cx="${p.x}" cy="${p.y}" r="${(end?4.5:3.5)*k/z}" fill="${fill}" stroke="${sel ? '#fff' : '#2f7cf6'}" stroke-width="${sw}"/>`;
        });
        return;
      }
      if (app.pointEdit && app.pointTarget && app.pointTarget() === o) return; // the point editor draws its own handles
      const xf = o.rotation ? `transform="rotate(${o.rotation} ${o.x + o.w / 2} ${o.y + o.h / 2})"` : '';
      const margin=(multi?3:4)/z;
      s += `<g ${xf}><rect x="${o.x-margin}" y="${o.y-margin}" width="${o.w+margin*2}" height="${o.h+margin*2}" fill="none" stroke="#2f7cf6" stroke-width="${sw}" pointer-events="none"/>`;
      const locked = app.layerOf(o.id)?.locked || o.locked;
      // a time bar (Gantt) resizes only along the time: the handles of its two ends
      const along = Kinds.can(o, 'resizeAcross') ? null : (window.Layout && app.autoLayer(o) && Layout.config(app.autoLayer(o)).orient === 'vertical' ? ['n', 's'] : ['e', 'w']);
      if(!multi && Kinds.can(o, 'resize')) [['nw', 0, 0], ['n', .5, 0], ['ne', 1, 0], ['e', 1, .5], ['se', 1, 1], ['s', .5, 1], ['sw', 0, 1], ['w', 0, .5]].filter(([h]) => !along || along.includes(h)).forEach(([h, fx, fy]) => {
        const x = o.x-margin + (o.w+margin*2) * fx - hs / 2, y = o.y-margin + (o.h+margin*2) * fy - hs / 2;
        s += locked
          ? `<rect x="${x}" y="${y}" width="${hs}" height="${hs}" fill="#bbb" stroke="#888" stroke-width="${sw}" pointer-events="none"/>`
          : `<rect class="handle" data-handle="${h}" data-id="${o.id}" x="${x}" y="${y}" width="${hs}" height="${hs}" fill="#fff" stroke="#2f7cf6" stroke-width="${sw}"/>`;
      });
      s += '</g>';
    });
    if(multi&&!diagSel){
      const b=M.bbox(app.selectedObjects(),app.find),m=4/z;
      s+=`<rect class="multi-selection-outline" x="${b.x-m}" y="${b.y-m}" width="${b.w+m*2}" height="${b.h+m*2}" fill="none" stroke="#397bd4" stroke-width="${sw}" stroke-dasharray="${4/z} ${3/z}" pointer-events="none"/>`;
      if(app.selectedObjects().some(o=>!app.isLocked(o)))for(const [h,fx,fy]of [['nw',0,0],['n',.5,0],['ne',1,0],['e',1,.5],['se',1,1],['s',.5,1],['sw',0,1],['w',0,.5]])s+=`<rect class="handle" data-multi-handle="true" data-handle="${h}" x="${b.x-m+(b.w+m*2)*fx-hs/2}" y="${b.y-m+(b.h+m*2)*fy-hs/2}" width="${hs}" height="${hs}" fill="#fff" stroke="#397bd4" stroke-width="${sw}"/>`;
    }
    s += anchors();
    if (app.marquee) {
      const m = app.marquee;
      s += `<rect x="${Math.min(m.x1, m.x2)}" y="${Math.min(m.y1, m.y2)}" width="${Math.abs(m.x2 - m.x1)}" height="${Math.abs(m.y2 - m.y1)}" fill="rgba(47,124,246,.06)" stroke="#2f7cf6" stroke-width="${sw}" stroke-dasharray="${4/z} ${3/z}"/>`;
    }
    if (app.smartGuides) app.smartGuides.forEach(g => {
      s += `<line x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}" stroke="#E5484D" stroke-width="${sw}"/>`;
    });
    // frame of the automatic layout being worked on: drag it by the top-left handle, resize it by the bottom-right one
    const ll = !app.editingId && app.workingLayoutLayer && app.workingLayoutLayer(), lb = ll && Layout.bounds(ll);
    if (lb) {
      const m = 16 / z, x = lb.x - m, y = lb.y - m, w = lb.w + 2 * m, h = lb.h + 2 * m, k = 12 / z;
      // while drawing inside the object, the frame stands out: what is drawn inside becomes part of it
      const drawing = app.focusGroup && app.focusGroup === ll.id && app.tool && app.tool !== Tools.HOME;
      s += `<g class="layout-frame${drawing ? ' drawing' : ''}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${drawing ? 'rgba(122,77,216,.05)' : 'none'}" stroke="#7a4dd8" stroke-opacity="${drawing ? 1 : .55}" stroke-width="${drawing ? 2 * sw : sw}" stroke-dasharray="${5 / z} ${4 / z}" pointer-events="none"/>` +
        (drawing ? `<text class="layout-frame-hint" x="${x + 4 / z}" y="${y - 6 / z}" font-size="${11 / z}" font-family="-apple-system, Helvetica, sans-serif" fill="#7a4dd8" pointer-events="none">${esc(tr('render.drawInside', { name: ll.diagram?.name || '' }))}</text>` : '') +
        (ll.locked ? '' : `<rect class="layout-edge" data-handle="layout-move" data-layer="${ll.id}" x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="transparent" stroke-width="${8 / z}" pointer-events="stroke" style="cursor:move"><title>${esc(tr('render.dragDiagramBorder'))}</title></rect>` +
        `<g class="handle" data-handle="layout-move" data-layer="${ll.id}" style="cursor:move"><title>${esc(tr('render.moveDiagram'))}</title><rect data-handle="layout-move" data-layer="${ll.id}" x="${x - k / 2}" y="${y - k / 2}" width="${k}" height="${k}" rx="${2 / z}" fill="#7a4dd8"/><path d="M${x - k / 4} ${y} H${x + k / 4} M${x} ${y - k / 4} V${y + k / 4}" stroke="#fff" stroke-width="${1.2 / z}" pointer-events="none"/></g>` +
        `<rect class="handle" data-handle="layout-resize" data-layer="${ll.id}" x="${x + w - k / 2}" y="${y + h - k / 2}" width="${k}" height="${k}" rx="${2 / z}" fill="#fff" stroke="#7a4dd8" stroke-width="${1.5 / z}" style="cursor:nwse-resize"><title>${esc(tr('render.resizeDiagram'))}</title></rect>`) + `</g>`;
    }
    if (app.ghost) s += app.ghost;
    if(window.ModernUI?.ready)s+=ModernUI.overlay();
    return s;
  }
  // Magnets of an object: dots, plus a ring for the centre (always a magnet); the one under the pointer is highlighted.
  function magnetsSVG(o, z, app) {
    if (o.type !== 'line' && o.allowConnections === false) return '';
    const find = app ? app.find : (id) => null, hot = app && app.hoverMagnet && app.hoverMagnet.id === o.id ? app.hoverMagnet.magnet : undefined;
    const dot = (p, key, on) => `<circle class="magnet${on ? ' hot' : ''}" data-magnet="${key}" data-magnet-of="${o.id}" cx="${p.x}" cy="${p.y}" r="${(on ? 4.5 : 2.8) / z}" fill="${on ? '#ff8a00' : '#2f7cf6'}" stroke="#fff" stroke-width="${1 / z}" pointer-events="none"/>`;
    const c = M.magnetCenter(o, find), conly = hot === null;
    let s = `<circle class="magnet magnet-center${conly ? ' hot' : ''}" data-magnet="c" data-magnet-of="${o.id}" cx="${c.x}" cy="${c.y}" r="${(conly ? 5 : 3.6) / z}" fill="${conly ? '#ff8a00' : '#fff'}" stroke="${conly ? '#fff' : '#2f7cf6'}" stroke-width="${1.2 / z}" pointer-events="none"/>`;
    M.magnetPoints(o, find).forEach((p, i) => { s += dot(p, i, hot === i); });
    return s;
  }

  /* ---------- rulers ---------- */
  function drawRuler(cv, horizontal, originPx, zoom, units, highlight, length) {
    const dpr = window.devicePixelRatio || 1;
    const W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cs = getComputedStyle(document.documentElement);
    g.fillStyle = cs.getPropertyValue('--ruler-bg').trim() || '#f6f6f6';
    g.fillRect(0, 0, W, H);
    const tick = cs.getPropertyValue('--ruler-tick').trim() || '#8a8a8a';
    const txt = cs.getPropertyValue('--ruler-text').trim() || '#6a6a6a';
    const u = typeof units === 'object' ? units : (M.UNITS[units] || M.UNITS.pt); // a measure (unit and scale) or a unit name
    const unitPx = u.f * zoom; // screen px per unit
    const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000];
    let major = steps.find(s => s * unitPx >= 48) || 5000;
    const minorDiv = major % 5 === 0 ? (major >= 10 ? 10 : 5) : 4;
    const minor = major / minorDiv;
    // canvas extent shading
    const lenPx = Math.max(W, H);
    g.fillStyle = cs.getPropertyValue('--ruler-canvas').trim() || '#fff';
    if (horizontal) g.fillRect(originPx, 0, length * zoom, H); else g.fillRect(0, originPx, W, length * zoom);
    if (highlight) {
      g.fillStyle = 'rgba(47,124,246,.18)';
      if (horizontal) g.fillRect(originPx + highlight[0] * zoom, 0, (highlight[1] - highlight[0]) * zoom, H);
      else g.fillRect(0, originPx + highlight[0] * zoom, W, (highlight[1] - highlight[0]) * zoom);
    }
    g.strokeStyle = tick; g.fillStyle = txt; g.lineWidth = 1;
    g.font = '9px -apple-system, "SF Pro Text", "Helvetica Neue", sans-serif';
    const startU = Math.floor(-originPx / unitPx / minor) * minor;
    const endU = (lenPx - originPx) / unitPx;
    g.beginPath();
    for (let v = startU; v <= endU; v += minor) {
      const p = Math.round(originPx + v * unitPx) + .5;
      const isMajor = Math.abs(v / major - Math.round(v / major)) < 1e-6;
      const half = !isMajor && Math.abs((v * 2) / major - Math.round((v * 2) / major)) < 1e-6;
      const len = isMajor ? (horizontal ? H : W) : half ? 7 : 4;
      if (horizontal) { g.moveTo(p, H); g.lineTo(p, H - len); }
      else { g.moveTo(W, p); g.lineTo(W - len, p); }
      if (isMajor) {
        const label = String(Math.round(v * 100) / 100);
        if (horizontal) g.fillText(label, p + 3, 9);
        else { g.save(); g.translate(9, p + 3); g.rotate(-Math.PI / 2); g.textAlign = 'right'; g.fillText(label, 0, 0); g.restore(); }
      }
    }
    g.stroke();
    g.strokeStyle = cs.getPropertyValue('--sep').trim() || '#ccc';
    g.beginPath();
    if (horizontal) { g.moveTo(0, H - .5); g.lineTo(W, H - .5); } else { g.moveTo(W - .5, 0); g.lineTo(W - .5, H); }
    g.stroke();
  }

  window.Render = { TEXT_SHADOW, textSVG, fitSize, STANDARD_SIZES, latexSize, markdownSize, textModeOf: modeOf, umlLayout, umlSections, umlFieldAt, umlSectionBox, umlFields, canvasParts, canvasSVG, objectSVG, overlaySVG, drawRuler, shapeSVG, lineSVG, lineLabelBox, labelAnchor, labelTrack, trackAt, textShadowOf, kernedHTML, textPad, runWidth, outlineSpan, esc, hexA, strokeAttrs, pathFromGeometry, arrowHead, measureText, fontCSS };
})();
