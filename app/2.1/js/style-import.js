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

/* Segmento — styles from other tools: Design Tokens (.json, W3C and Tokens Studio), Adobe Swatch Exchange (.ase),
 * Coolors (the address holds the colours), Typespiration (the page, read by the app), or any text with colour codes.
 * Every reader returns { name, colors: [{ hex, name }], fonts: [], other } or throws an Error with a text for the
 * user; js/stylekit.js («Import from…») turns that into a style. */
(function () {
  'use strict';
  const tr = (k, p) => I18n.t(k, p);
  const hex2 = (v) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0');
  const rgb = (r, g, b) => '#' + hex2(r) + hex2(g) + hex2(b);

  // Any CSS colour → #rrggbb (its transparency is dropped); null when it is not a colour or is fully transparent.
  let ctx = null;
  function cssHex(v) {
    const s = String(v).trim(), m = /^#([0-9a-f]{3,8})$/i.exec(s);
    if (m) {
      const h = m[1].toLowerCase();
      if (h.length === 6 || h.length === 8) return '#' + h.slice(0, 6);
      return h.length === 3 || h.length === 4 ? '#' + [...h.slice(0, 3)].map(c => c + c).join('') : null;
    }
    if (!s || s.length > 120 || /var\(|url\(|^(inherit|initial|unset|revert|currentcolor|transparent)$/i.test(s) || !CSS.supports('color', s)) return null;
    ctx = ctx || Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = s; ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return d[3] ? rgb(d[0] / 255, d[1] / 255, d[2] / 255) : null;
  }
  // A list of colours without repetitions (the first name wins) and a list of font names.
  function collector() {
    const colors = new Map(), fonts = [];
    return {
      color(hex, name = '') { if (hex && !colors.has(hex)) colors.set(hex, String(name).trim().slice(0, 40)); else if (hex && name && !colors.get(hex)) colors.set(hex, String(name).trim().slice(0, 40)); },
      font(v) {
        const f = String(Array.isArray(v) ? v[0] : v).split(',')[0].trim().replace(/^["']|["']$/g, '').trim();
        if (f && f.length < 80 && !/^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-[a-z-]+|inherit|initial|-apple-system|var\(.*)$/i.test(f) && !fonts.some(x => x.toLowerCase() === f.toLowerCase())) fonts.push(f);
      },
      result: (name, other = false) => ({ name, colors: [...colors].map(([hex, n]) => ({ hex, name: n })), fonts, other }),
    };
  }

  /* ---------- Design Tokens ---------- */
  // W3C ($value, $type, inherited from the group) and Tokens Studio (value, type); «{a.b}» refers to another token.
  function designTokens(data, name) {
    const tokens = new Map(), out = collector();
    const walk = (node, path, type) => {
      if (!node || typeof node !== 'object' || Array.isArray(node) || path.length > 30) return;
      const own = typeof node.$type === 'string' ? node.$type : type;
      if ('$value' in node) { tokens.set(path.join('.'), { value: node.$value, type: own || '', path }); return; }
      if ('value' in node && typeof node.type === 'string') { tokens.set(path.join('.'), { value: node.value, type: node.type, path }); return; }
      for (const [k, v] of Object.entries(node)) if (k[0] !== '$') walk(v, [...path, k], own);
    };
    walk(data, [], '');
    if (!tokens.size) return null;
    // Tokens Studio puts each set under its own name, which the references leave out
    const short = new Map(); for (const [k, t] of tokens) { const s = t.path.slice(1).join('.'); if (s && !short.has(s)) short.set(s, t); }
    const lookup = (ref) => tokens.get(ref) || short.get(ref);
    const resolve = (t, depth = 0) => {
      const m = t && typeof t.value === 'string' && /^\{([^{}]+)\}$/.exec(t.value.trim());
      if (!m || depth > 20) return t;
      const to = resolve(lookup(m[1].trim().replace(/\.\$?value$/, '')), depth + 1);
      return to ? { ...to, type: t.type || to.type } : t;
    };
    const deref = (v) => { const m = typeof v === 'string' && /^\{([^{}]+)\}$/.exec(v.trim()); return m ? resolve(lookup(m[1].trim()))?.value : v; };
    const colorOf = (v) => {
      if (typeof v === 'string') return cssHex(v);
      if (!v || typeof v !== 'object') return null;
      if (typeof v.hex === 'string') return cssHex(v.hex);
      const c = Array.isArray(v.components) ? v.components.map(x => (typeof x === 'number' ? x : 0)) : null;
      if (!c || c.length < 3) return null;
      const s = v.colorSpace || 'srgb';
      return cssHex(s === 'hsl' ? `hsl(${c[0]} ${c[1]}% ${c[2]}%)` : s === 'hwb' ? `hwb(${c[0]} ${c[1]}% ${c[2]}%)`
        : ['lab', 'lch', 'oklab', 'oklch'].includes(s) ? `${s}(${c.join(' ')})` : `color(${s} ${c.join(' ')})`);
    };
    let other = false;
    for (const raw of tokens.values()) {
      const t = resolve(raw), type = String(t.type).toLowerCase();
      if (type === 'color') out.color(colorOf(t.value), raw.path.slice(-2).join(' ').replace(/[-_]+/g, ' '));
      else if (/^fontfamil(y|ies)$/.test(type)) out.font(t.value);
      else if (type === 'typography' && t.value && typeof t.value === 'object') { const f = deref(t.value.fontFamily); if (f) out.font(f); }
      else other = true;
    }
    return out.result(name, other);
  }

  /* ---------- Adobe Swatch Exchange ---------- */
  function labHex(L, a, b) { // D50, as Adobe writes it
    const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200, f = (t) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
    const X = 0.9642 * f(fx), Y = f(fy), Z = 0.8249 * f(fz);
    const g = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
    return rgb(g(3.1339 * X - 1.6169 * Y - 0.4906 * Z), g(-0.9788 * X + 1.9161 * Y + 0.0335 * Z), g(0.0719 * X - 0.2290 * Y + 1.4052 * Z));
  }
  function ase(bytes, name) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out = collector();
    const text = (at, n) => { let s = ''; for (let i = 0; i < n; i++) { const c = v.getUint16(at + i * 2); if (c) s += String.fromCharCode(c); } return s; };
    let title = '';
    try {
      let at = 12;
      for (let left = v.getUint32(8); left > 0 && at + 6 <= v.byteLength; left--) {
        const type = v.getUint16(at), len = v.getUint32(at + 2); let p = at + 6; at = p + len;
        if (type === 0xC001 && !title) title = text(p + 2, v.getUint16(p));
        if (type !== 0x0001) continue;
        const n = v.getUint16(p), label = text(p + 2, n); p += 2 + n * 2;
        const model = String.fromCharCode(...bytes.subarray(p, p + 4)).trim().toUpperCase(); p += 4;
        const f = (i) => v.getFloat32(p + i * 4);
        out.color(model === 'RGB' ? rgb(f(0), f(1), f(2))
          : model === 'CMYK' ? rgb((1 - f(0)) * (1 - f(3)), (1 - f(1)) * (1 - f(3)), (1 - f(2)) * (1 - f(3)))
          : model === 'LAB' ? labHex(f(0) * 100, f(1), f(2)) : model === 'GRAY' ? rgb(f(0), f(0), f(0)) : null, label);
      }
    } catch (e) { throw new Error(tr('sk.imp.badAse', { name })); }
    return out.result(title.trim() || name);
  }

  /* ---------- addresses and text ---------- */
  function coolors(text) {
    const m = /^(?:https?:\/\/)?(?:www\.)?coolors\.co\/(?:palette\/)?([0-9a-f]{6}(?:-[0-9a-f]{6})*)(?:[/?#].*)?$/i.exec(text.trim());
    if (!m) return null;
    const out = collector(); m[1].split('-').forEach(h => out.color('#' + h.toLowerCase()));
    return out.result('Coolors');
  }
  const typespirationURL = (text) => /^(?:https?:\/\/)?(?:www\.)?typespiration\.com\/design\/([a-z0-9-]+)\/?(?:[?#].*)?$/i.exec(text.trim());
  // The page of a Typespiration design: its own box of fonts and colours (the page shows other designs further down).
  function typespiration(html) {
    const d = new DOMParser().parseFromString(html, 'text/html'), out = collector();
    d.querySelector('.type-info-fonts')?.querySelectorAll('a').forEach(a => out.font((a.querySelector('span') || a).textContent));
    d.querySelector('.type-info-colors')?.querySelectorAll('em').forEach(e => out.color(cssHex(e.textContent)));
    return out.result((d.title || '').replace(/\s*[-–|]\s*typespiration.*$/i, '').trim() || 'Typespiration');
  }
  // Any text: colour codes, CSS font-family, Google Fonts addresses and names marked «(Google Fonts)».
  function plain(text, name) {
    const out = collector();
    for (const m of text.matchAll(/(?:--([\w-]+)\s*:\s*)?(#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-z])|(?:rgb|hsl)a?\([^()]{5,60}\))/gi)) out.color(cssHex(m[2]), (m[1] || '').replace(/[-_]+/g, ' '));
    if (/^[\s,;]*[0-9a-f]{6}(?:[\s,;-]+[0-9a-f]{6})*[\s,;]*$/i.test(text)) for (const m of text.matchAll(/[0-9a-f]{6}/gi)) out.color('#' + m[0].toLowerCase());
    for (const m of text.matchAll(/font-family\s*:\s*([^;}\n]+)/gi)) out.font(m[1]);
    for (const m of text.matchAll(/fonts\.googleapis\.com\/css2?\?([^\s"')]+)/gi)) for (const f of m[1].matchAll(/family=([^&:]+)/g)) for (const one of f[1].split('|')) { try { out.font(decodeURIComponent(one.replace(/\+/g, ' '))); } catch (e) { /* not a name */ } }
    for (const m of text.matchAll(/(?:^|\n|\))[ \t]*(?:Fonts\s+)?([^\n()]{2,60}?)[ \t]*\(Google Fonts\)/g)) out.font(m[1]);
    return out.result(name);
  }

  const empty = (r) => !r.colors.length && !r.fonts.length;
  const StyleImport = {
    async fromFile(file) {
      const bytes = new Uint8Array(await file.arrayBuffer()), name = file.name.replace(/\.[^.]+$/, '');
      let r;
      if (String.fromCharCode(...bytes.subarray(0, 4)) === 'ASEF') r = ase(bytes, name);
      else {
        const text = new TextDecoder().decode(bytes).replace(/^\uFEFF/, '');
        let data = null; try { data = JSON.parse(text); } catch (e) { /* a text */ }
        r = (data && typeof data === 'object' && designTokens(data, name)) || plain(text, name);
      }
      if (empty(r)) throw new Error(tr('sk.imp.nothing', { name: file.name }));
      return r;
    },
    async fromText(text) {
      const t = String(text || '').trim(), c = coolors(t);
      if (c) return c;
      const ts = typespirationURL(t);
      if (ts) {
        // the site does not let other pages read it: only the app can (src-tauri/src/style_page.rs)
        if (!window.native?.fetchStylePage) throw new Error(tr('sk.imp.pastePage'));
        let html; try { html = await window.native.fetchStylePage(`https://typespiration.com/design/${ts[1]}/`); } catch (e) { throw new Error(tr('sk.imp.noPage')); }
        const r = typespiration(html); if (empty(r)) throw new Error(tr('sk.imp.noPage'));
        return r;
      }
      if (/^(?:https?:\/\/)?(?:www\.)?coolors\.co\b/i.test(t)) throw new Error(tr('sk.imp.coolorsList'));
      if (/^https?:\/\/\S+$/i.test(t)) throw new Error(tr('sk.imp.badSite'));
      let data = null; try { data = JSON.parse(t); } catch (e) { /* a text */ }
      const r = (data && typeof data === 'object' && designTokens(data, tr('sk.imp.name'))) || plain(t, tr('sk.imp.name'));
      if (empty(r)) throw new Error(tr('sk.imp.nothingText'));
      return r;
    },
    designTokens, ase, coolors, typespiration, plain, cssHex,
  };
  window.StyleImport = StyleImport;
})();
