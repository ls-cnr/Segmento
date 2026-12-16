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

/* .graffle files (.graffle), from .graffle 4 (2007) to .graffle 7 (2026).
 *
 * The same plist describes the drawing in every version; what changes is the container and the encoding:
 *   - a plain XML plist (.graffle 4–6),
 *   - a gzip-compressed XML plist (.graffle 5–7),
 *   - a package folder with data.plist (XML, maybe gzipped) and imageN.* files (the desktop app sends it as a ZIP),
 *   - a ZIP with data.plist (XML or binary plist), preview and imageN.* files (.graffle 7.18 and later).
 * Graffle.sniff(bytes) says whether bytes look like an .graffle file; Graffle.read(bytes) gives
 * { doc, warnings } (warnings: what could only be approximated) or throws an Error with `graffle: true` whose
 * message completes the sentence "“name” …". Graffle.write(doc) gives the bytes of an .graffle 7 file. */
(function () {
  const M = window.Model;
  const tr = (k, p) => I18n.t(k, p);
  const fail = (msg) => { const e = new Error(msg); e.graffle = true; return e; };
  const utf8 = new TextDecoder();

  /* ---------- container ---------- */
  const startsWith = (b, s) => b.length >= s.length && [...s].every((c, i) => b[i] === c.charCodeAt(0));
  async function pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
  const gunzip = (b) => pipe(b, new DecompressionStream('gzip'));
  const gzip = (b) => pipe(b, new CompressionStream('gzip'));
  const isGzip = (b) => b.length > 2 && b[0] === 0x1f && b[1] === 0x8b;

  // The archive's data.plist (the shortest path: a package zipped with its folder has it one level down).
  const plistEntry = (zip) => [...zip.keys()].filter(n => /(^|\/)data\.plist$/.test(n) && !n.startsWith('__MACOSX/')).sort((a, b) => a.length - b.length)[0];
  function sniff(bytes) {
    if (!bytes || bytes.length < 8) return false;
    if (isGzip(bytes) || startsWith(bytes, 'bplist')) return true;
    if (startsWith(bytes, 'PK\x03\x04')) {
      try { return !!plistEntry(window.OgClone.zipRead(bytes)); } catch (e) { return false; }
    }
    const head = utf8.decode(bytes.subarray(0, 600));
    return /^\s*(<\?xml[^>]*>\s*)?(<!DOCTYPE[^>]*>\s*)?<plist/.test(head);
  }
  // { root, file(name) → bytes|null }
  async function unpack(bytes) {
    let raw = bytes, zip = null;
    if (startsWith(bytes, 'PK\x03\x04')) {
      zip = window.OgClone.zipRead(bytes);
      const name = plistEntry(zip);
      if (!name) throw fail(tr('og.err.noPlist'));
      raw = await window.OgClone.entryBytes(zip.get(name));
      if (!raw) throw fail(tr('og.err.plistUnreadable'));
    }
    if (isGzip(raw)) { try { raw = await gunzip(raw); } catch (e) { throw fail(tr('og.err.gzip')); } }
    let root;
    try { root = startsWith(raw, 'bplist') ? parseBinary(raw) : parseXML(utf8.decode(raw)); } catch (e) { throw fail(tr('og.err.damaged', { detail: e.message })); }
    if (!root || typeof root !== 'object' || Array.isArray(root)) throw fail(tr('og.err.notGraffle'));
    if (!root.Sheets && !root.GraphicsList) throw fail(tr('og.err.noDrawings'));
    const byBase = new Map();
    if (zip) for (const [n, e] of zip) if (!n.startsWith('__MACOSX/')) byBase.set(n.split('/').pop(), e);
    return { root, file: async (n) => (byBase.has(n) ? window.OgClone.entryBytes(byBase.get(n)) : null), names: [...byBase.keys()] };
  }

  /* ---------- property lists ---------- */
  function b64bytes(s) { const t = atob(s.replace(/\s+/g, '')); const b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; }
  function parseXML(text) {
    const dom = new DOMParser().parseFromString(text, 'application/xml');
    if (dom.getElementsByTagName('parsererror').length) throw new Error('il plist XML non è valido.');
    const plist = dom.documentElement;
    if (!plist || plist.nodeName !== 'plist') throw new Error('manca il plist.');
    const first = [...plist.children][0];
    const val = (el) => {
      switch (el.nodeName) {
        case 'dict': { const o = {}; const kids = [...el.children]; for (let i = 0; i + 1 < kids.length; i += 2) if (kids[i].nodeName === 'key') o[kids[i].textContent] = val(kids[i + 1]); return o; }
        case 'array': return [...el.children].map(val);
        case 'string': return el.textContent;
        case 'integer': return parseInt(el.textContent, 10);
        case 'real': return parseFloat(el.textContent);
        case 'true': return true;
        case 'false': return false;
        case 'date': return el.textContent;
        case 'data': try { return b64bytes(el.textContent); } catch (e) { return new Uint8Array(0); }
        default: return null;
      }
    };
    return first ? val(first) : null;
  }
  // bplist00 (Apple's binary property list)
  function parseBinary(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), n = b.length;
    if (n < 40) throw new Error('il plist binario è troncato.');
    const t = n - 32, offSize = b[t + 6], refSize = b[t + 7];
    const uint = (p, size) => { let x = 0; for (let i = 0; i < size; i++) x = x * 256 + b[p + i]; return x; };
    const count = uint(t + 8, 8), top = uint(t + 16, 8), table = uint(t + 24, 8);
    if (!offSize || !refSize || table + count * offSize > t || top >= count) throw new Error('il plist binario non è valido.');
    const offsets = new Array(count);
    for (let i = 0; i < count; i++) offsets[i] = uint(table + i * offSize, offSize);
    const cache = new Map(), active = new Set();
    const length = (p, low) => {
      if (low !== 0xf) return [low, p + 1];
      const m = b[p + 1], size = 1 << (m & 0xf);
      return [uint(p + 2, size), p + 2 + size];
    };
    const obj = (ref) => {
      if (cache.has(ref)) return cache.get(ref);
      if (active.has(ref) || ref >= count) throw new Error('il plist binario ha riferimenti non validi.');
      active.add(ref);
      const p = offsets[ref], m = b[p], hi = m >> 4, low = m & 0xf;
      let out;
      if (p >= t) throw new Error('il plist binario ha un oggetto fuori posto.');
      switch (hi) {
        case 0x0: out = low === 8 ? false : low === 9 ? true : null; break;
        case 0x1: { const size = 1 << low; out = size === 8 ? Number(v.getBigInt64(p + 1)) : size === 16 ? Number(v.getBigInt64(p + 9)) : uint(p + 1, size); break; }
        case 0x2: out = low === 2 ? v.getFloat32(p + 1) : v.getFloat64(p + 1); break;
        case 0x3: out = new Date(Date.UTC(2001, 0, 1) + v.getFloat64(p + 1) * 1000).toISOString(); break;
        case 0x4: { const [len, s] = length(p, low); out = b.slice(s, s + len); break; }
        case 0x5: { const [len, s] = length(p, low); let x = ''; for (let i = 0; i < len; i++) x += String.fromCharCode(b[s + i]); out = x; break; }
        case 0x6: { const [len, s] = length(p, low); let x = ''; for (let i = 0; i < len; i++) x += String.fromCharCode(v.getUint16(s + i * 2)); out = x; break; }
        case 0x8: out = { UID: uint(p + 1, low + 1) }; break;
        case 0xa: case 0xc: { const [len, s] = length(p, low); out = []; for (let i = 0; i < len; i++) out.push(obj(uint(s + i * refSize, refSize))); break; }
        case 0xd: { const [len, s] = length(p, low); out = {}; for (let i = 0; i < len; i++) { const k = obj(uint(s + i * refSize, refSize)); out[String(k)] = obj(uint(s + (len + i) * refSize, refSize)); } break; }
        default: out = null;
      }
      active.delete(ref); cache.set(ref, out);
      return out;
    };
    return obj(top);
  }

  /* ---------- values ---------- */
  const num = (x, d = 0) => { const n = typeof x === 'number' ? x : parseFloat(x); return Number.isFinite(n) ? n : d; };
  const yes = (x, d = false) => x === undefined || x === null ? d : x === true || x === 1 || /^(yes|true|1)$/i.test(String(x));
  const nums = (s) => (String(s || '').match(/-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi) || []).map(Number);
  const point = (s) => { const [x = 0, y = 0] = nums(s); return { x, y }; };
  const rect = (s) => { const [x = 0, y = 0, w = 0, h = 0] = nums(s); return { x, y, w: Math.abs(w), h: Math.abs(h) }; };
  const hex2 = (x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0');
  // { r, g, b, a } or { w, a } (0–1, numbers or strings) → { color: "#rrggbb", alpha }; anything else → the default
  function color(c, def = '#000000', defAlpha = 1) {
    if (!c || typeof c !== 'object') return { color: def, alpha: defAlpha };
    const a = c.a !== undefined ? num(c.a, 1) : 1;
    if (c.w !== undefined) { const w = num(c.w, 0); return { color: '#' + hex2(w) + hex2(w) + hex2(w), alpha: a }; }
    if (c.r !== undefined || c.g !== undefined || c.b !== undefined) return { color: '#' + hex2(num(c.r)) + hex2(num(c.g)) + hex2(num(c.b)), alpha: a };
    return { color: def, alpha: defAlpha };
  }
  const rgba = (hex, a) => { if (a >= 0.999) return hex; const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${Math.round(a * 1000) / 1000})`; };
  const cssColor = (c, def, defAlpha) => { const k = color(c, def, defAlpha); return rgba(k.color, k.alpha); };

  // PostScript font name → { family, bold, italic }: "HelveticaNeue-BoldItalic" → Helvetica Neue, bold, italic
  function fontFace(ps) {
    const name = String(ps || 'Helvetica');
    const [base, style = ''] = name.split('-');
    let family = base.replace(/(PSMT|MT|PS)$/, '');
    if (!/\s/.test(family)) family = family.replace(/([a-z])([A-Z])/g, '$1 $2');
    const bold = /bold|black|heavy|semibold|demi/i.test(style) || /bold|black/i.test(base);
    const italic = /italic|oblique/i.test(style);
    return { family: family || 'Helvetica', bold, italic };
  }

  /* ---------- RTF (the text of shapes and notes) ---------- */
  const CODEPAGES = { 1250: 'windows-1250', 1251: 'windows-1251', 1252: 'windows-1252', 1253: 'windows-1253', 1254: 'windows-1254', 10000: 'macintosh', 437: 'ibm866', 850: 'windows-1252' };
  const SKIP = new Set(['fonttbl', 'colortbl', 'expandedcolortbl', 'stylesheet', 'info', 'pict', 'NeXTGraphic', 'listtable', 'listoverridetable', 'header', 'footer', 'object', 'themedata', 'xmlnstbl']);
  // → { paragraphs: [{ align, runs: [{ text, font, size, bold, italic, underline, color }] }], plain }
  function rtf(src) {
    src = String(src || '');
    if (!src.startsWith('{\\rtf')) return { paragraphs: [{ align: null, runs: [{ text: src }] }], plain: src };
    const fonts = {}, colors = [];
    let cp = 'windows-1252', i = 0, bytes = [];
    let st = { f: null, fs: null, b: false, i: false, ul: false, cf: 0, uc: 1, dest: null };
    const stack = [];
    const paras = [{ align: null, runs: [] }];
    let fontText = '', fontNum = null, colorParts = null;
    const flushBytes = () => {
      if (!bytes.length) return;
      let s; try { s = new TextDecoder(cp).decode(new Uint8Array(bytes)); } catch (e) { s = String.fromCharCode(...bytes); }
      bytes = []; emit(s, true);
    };
    const emit = (s, decoded) => {
      if (!decoded) flushBytes();
      if (st.dest === 'fonttbl') { fontText += s; return; }
      if (st.dest) return;
      const p = paras[paras.length - 1], last = p.runs[p.runs.length - 1];
      const style = { font: st.f, size: st.fs, bold: st.b, italic: st.i, underline: st.ul, color: st.cf };
      if (last && last.font === style.font && last.size === style.size && last.bold === style.bold && last.italic === style.italic && last.underline === style.underline && last.color === style.color) last.text += s;
      else p.runs.push({ text: s, ...style });
    };
    const newPara = () => { flushBytes(); if (!st.dest) paras.push({ align: paras[paras.length - 1].align, runs: [] }); };
    let skipChars = 0;
    while (i < src.length) {
      const c = src[i];
      if (c === '{') { flushBytes(); stack.push({ ...st }); i++; continue; }
      if (c === '}') {
        flushBytes();
        if (st.dest === 'fonttbl' && fontNum !== null) { fonts[fontNum] = fontText.replace(/;\s*$/, '').trim(); }
        const was = st.dest; st = stack.pop() || st;
        if (was === 'fonttbl' && st.dest === 'fonttbl') { fontText = ''; fontNum = null; }
        i++; continue;
      }
      if (c === '\\') {
        const nx = src[i + 1];
        if (nx === undefined) break;
        if (nx === '\\' || nx === '{' || nx === '}') { if (skipChars > 0) skipChars--; else emit(nx); i += 2; continue; }
        if (nx === '\n' || nx === '\r') { newPara(); i += 2; continue; }   // Cocoa writes a line break as a backslash at the end of the line
        if (nx === '~') { emit(' '); i += 2; continue; }
        if (nx === '-' || nx === '_') { if (nx === '_') emit('-'); i += 2; continue; }
        if (nx === '*') { st.dest = st.dest || '*'; i += 2; continue; }
        if (nx === "'") {
          const h = parseInt(src.substr(i + 2, 2), 16); i += 4;
          if (skipChars > 0) { skipChars--; continue; }
          if (Number.isFinite(h)) bytes.push(h);
          continue;
        }
        const m = /^([a-zA-Z]+)(-?\d+)? ?/.exec(src.slice(i + 1, i + 40));
        if (!m) { i += 2; continue; }
        i += 1 + m[0].length;
        const word = m[1], arg = m[2] !== undefined ? parseInt(m[2], 10) : null;
        if (word !== 'u' && word !== "'") flushBytes();
        if (SKIP.has(word)) { st.dest = word; if (word === 'colortbl') colorParts = { r: 0, g: 0, b: 0 }; if (word === 'fonttbl') { fontText = ''; fontNum = null; } continue; }
        if (st.dest === 'fonttbl') { if (word === 'f') { fontNum = arg; fontText = ''; } continue; }
        if (st.dest === 'colortbl') {
          if (word === 'red') colorParts.r = arg; else if (word === 'green') colorParts.g = arg; else if (word === 'blue') colorParts.b = arg;
          continue;
        }
        if (st.dest) continue;
        switch (word) {
          case 'ansicpg': if (CODEPAGES[arg]) cp = CODEPAGES[arg]; break;
          case 'mac': cp = 'macintosh'; break;
          case 'par': case 'line': newPara(); break;
          case 'tab': emit('\t'); break;
          case 'pard': paras[paras.length - 1].align = null; break;
          case 'ql': paras[paras.length - 1].align = 'left'; break;
          case 'qc': paras[paras.length - 1].align = 'center'; break;
          case 'qr': paras[paras.length - 1].align = 'right'; break;
          case 'qj': paras[paras.length - 1].align = 'justify'; break;
          case 'plain': st.b = st.i = st.ul = false; st.fs = null; break;
          case 'f': st.f = arg; break;
          case 'fs': st.fs = arg !== null ? arg / 2 : null; break;
          case 'b': st.b = arg !== 0; break;
          case 'i': st.i = arg !== 0; break;
          case 'ul': st.ul = arg !== 0; break;
          case 'ulnone': st.ul = false; break;
          case 'cf': st.cf = arg || 0; break;
          case 'uc': st.uc = arg ?? 1; break;
          case 'u': { let code = arg; if (code < 0) code += 65536; emit(String.fromCharCode(code)); skipChars = st.uc; break; }
          case 'emdash': emit('—'); break; case 'endash': emit('–'); break;
          case 'lquote': emit('‘'); break; case 'rquote': emit('’'); break;
          case 'ldblquote': emit('“'); break; case 'rdblquote': emit('”'); break;
          case 'bullet': emit('•'); break;
          default: break;
        }
        continue;
      }
      if (c === '\n' || c === '\r') { i++; continue; }
      if (st.dest === 'colortbl') { if (c === ';') { colors.push(colorParts); colorParts = { r: 0, g: 0, b: 0 }; } i++; continue; }
      if (skipChars > 0) { skipChars--; i++; continue; }
      emit(c); i++;
    }
    flushBytes();
    // drop attachment characters (images inside the text) and the trailing empty paragraph
    for (const p of paras) for (const r of p.runs) r.text = r.text.replace(/￼/g, '');
    const rgb = (k) => { const c = colors[k]; return c ? '#' + [c.r, c.g, c.b].map(x => Math.max(0, Math.min(255, x | 0)).toString(16).padStart(2, '0')).join('') : null; };
    for (const p of paras) for (const r of p.runs) { r.font = r.font !== null && r.font !== undefined ? fonts[r.font] || null : null; r.color = r.color ? rgb(r.color) : null; }
    const plain = paras.map(p => p.runs.map(r => r.text).join('')).join('\n').replace(/\n+$/, '');
    return { paragraphs: paras, plain };
  }

  /* ---------- .graffle → document ---------- */
  const ARROWS = {
    '0': 'none', '': 'none', FilledArrow: 'filledArrow', StickArrow: 'openArrow', Arrow: 'hollowArrow', SharpArrow: 'sharpArrow', SharpBackArrow: 'sharpArrow',
    UMLInheritance: 'hollowArrow', FilledDiamond: 'filledDiamond', Diamond: 'openDiamond', FilledBall: 'filledCircle', Ball: 'openCircle',
    EmptyCenterBall: 'openCircle', Bar: 'bar', CrowFoot: 'crowFoot', DoubleArrow: 'filledArrow', NegativeControls: 'openArrow', UML2Socket: 'openArrow',
    FilledDoubleArrow: 'filledArrow', StickBackArrow: 'openArrow', FilledSquare: 'filledDiamond', Square: 'openDiamond',
  };
  const PATTERNS = { 0: 'solid', 1: 'fine', 2: 'dash', 3: 'dashdot', 4: 'longdash', 5: 'dash', 6: 'dashdot', 7: 'dot', 8: 'fine', 11: 'dash', 24: 'longdash' };
  // .graffle keeps an orthogonal line as its ends plus one point on each middle segment (alternately
  // giving the y of a horizontal leg and the x of a vertical one). We keep the corners of that route;
  // with only the ends the route is left to our router.
  function orthoCorners(P, vertical) {
    const n = P.length;
    if (n <= 2) return [P[0], P[n - 1]];
    const out = [{ x: P[0].x, y: P[0].y }];
    let cur = out[0], vert = vertical ?? Math.abs(P[1].x - cur.x) < Math.abs(P[1].y - cur.y);
    for (let k = 1; k < n - 1; k++) {
      const m = P[k], c = vert ? { x: cur.x, y: m.y } : { x: m.x, y: cur.y };
      out.push(c); cur = c; vert = !vert;
    }
    const e = P[n - 1];
    if (vert ? Math.abs(cur.x - e.x) < 2 : Math.abs(cur.y - e.y) < 2) { if (vert) cur.x = e.x; else cur.y = e.y; }
    else out.push(vert ? { x: cur.x, y: e.y } : { x: e.x, y: cur.y });
    out.push({ x: e.x, y: e.y });
    return out.filter((p, i) => i === 0 || Math.hypot(p.x - out[i - 1].x, p.y - out[i - 1].y) > 0.5);
  }
  // .graffle shapes → this app's shapes (or a polygon in the shape's box, for the ones drawn differently)
  const POLY = {
    HorizontalTriangle: [[0, 0], [1, 0.5], [0, 1]],
    VerticalTriangle: [[0, 0], [1, 0], [0.5, 1]], // .graffle draws it pointing down (VFlip turns it up)
    RightTriangle: [[0, 0], [1, 1], [0, 1]],
    House: [[0.5, 0], [1, 0.4], [1, 1], [0, 1], [0, 0.4]],
    Bolt: [[0.55, 0], [0.2, 0.55], [0.45, 0.55], [0.3, 1], [0.8, 0.4], [0.55, 0.4], [0.75, 0]],
    SemiCircle: Array.from({ length: 17 }, (_, k) => { const a = Math.PI * k / 16; return [0.5 - 0.5 * Math.cos(a), 1 - Math.sin(a)]; }).concat([[1, 1]]),
    Cube: [[0, 0.2], [0.2, 0], [1, 0], [1, 0.8], [0.8, 1], [0, 1]],
    AdjustableWedge: [[0, 0], [1, 0.5], [0, 1], [0.25, 0.5]],
  };
  const SHAPES = {
    Rectangle: 'Rectangle', Square: 'Rectangle', RoundRect: 'Rectangle', FlattenedRectangle: 'Rectangle', iOSAppIcon: 'Rectangle', Circle: 'Circle', Oval: 'Circle',
    Diamond: 'Diamond', Hexagon: 'Hexagon', Octagon: 'Octagon', Pentagon: 'Pentagon', Cylinder: 'Cylinder', Cloud: 'Cloud', DocumentShape: 'Document',
    NoteShape: 'Note', AdjustableArrow: 'Arrow', HorizontalArrow: 'Arrow', DoubleArrow: 'DoubleArrow', AdjustableDoubleArrow: 'DoubleArrow', AdjustableStar: 'Star', Star: 'Star',
    Cross: 'Cross', Parallelogram: 'Parallelogram', Trapezoid: 'Trapezoid', Speech: 'Callout', SpeechBubble: 'Callout', Triangle: 'Triangle',
  };
  const PAD = 5; // .graffle's text inset when the file gives none

  // Points of a Bézier outline (ShapeData.UnitPoints: anchor, control out, control in of the next anchor, …,
  // centred on the box in [-0.5, 0.5]) → polygon points [fx, fy, 0] in fractions of the box, curves sampled
  function bezierPoints(unit) {
    const P = (unit || []).map(point);
    if (P.length < 3) return null;
    const closed = P.length % 3 === 0, out = [];
    const segs = closed ? P.length / 3 : (P.length - 1) / 3;
    for (let s = 0; s < segs; s++) {
      const a = P[3 * s], c1 = P[3 * s + 1], c2 = P[3 * s + 2], b = P[(3 * s + 3) % P.length];
      out.push([a.x + 0.5, a.y + 0.5, 0]);
      const straight = Math.hypot(c1.x - a.x, c1.y - a.y) < 1e-4 && Math.hypot(c2.x - b.x, c2.y - b.y) < 1e-4;
      if (!straight) for (let k = 1; k < 8; k++) {
        const t = k / 8, u = 1 - t;
        out.push([u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x + 0.5, u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y + 0.5, 0]);
      }
    }
    if (!closed) { const z = P[P.length - 1]; out.push([z.x + 0.5, z.y + 0.5, 0]); }
    return { points: out.map(p => p.map(v => Math.round(v * 10000) / 10000)), closed };
  }

  class Importer {
    constructor(root, file) {
      this.root = root; this.file = file;
      this.notes = new Map(); // warning → count
      this.images = new Map(); // image id → data URL (or null)
    }
    warn(key, n = 1) { this.notes.set(key, (this.notes.get(key) || 0) + n); }
    // The sheets to import, with the master sheets kept apart for the ones that use them
    sheets() {
      const r = this.root;
      if (Array.isArray(r.Sheets)) return r.Sheets.filter(s => s && typeof s === 'object');
      return [r];
    }
    async imageData(id) {
      if (this.images.has(id)) return this.images.get(id);
      let bytes = null, ext = '';
      const embedded = (this.root.Images || []).find(im => im && num(im.ID, -1) === id);
      if (embedded && embedded.RawData) { bytes = embedded.RawData; ext = String(embedded.Extension || '').toLowerCase(); }
      else {
        const listed = (this.root.ImageList || []).map(String);
        const name = listed.find(n => new RegExp(`^image${id}\\.`, 'i').test(n));
        const tries = name ? [name] : ['png', 'jpg', 'jpeg', 'tiff', 'tif', 'pdf', 'gif', 'bmp'].map(e => `image${id}.${e}`);
        for (const n of tries) { const b = await this.file(n); if (b) { bytes = b; ext = n.split('.').pop().toLowerCase(); break; } }
      }
      const im = bytes ? await toImage(bytes, ext, (w) => this.warn(w)) : { url: null, w: 0, h: 0 };
      if (bytes && !im.url && !(im.w * im.h > MAX_PIXELS)) this.warn(tr('og.w.imageFormat', { ext: ext.toUpperCase() || '?' }));
      if (!bytes) this.warn(tr('og.w.imagesMissing'));
      this.images.set(id, im);
      return im;
    }
    text(g, o) {
      const fi = g.FontInfo || {};
      const face = fontFace(fi.Font);
      const font = { family: face.family, size: num(fi.Size, 12), color: color(fi.Color, '#000000').color, bold: face.bold, italic: face.italic, underline: false };
      const t = g.Text || {};
      let align = t.Align !== undefined ? ['left', 'center', 'right', 'justify'][num(t.Align, 1)] || 'center' : 'center';
      if (typeof t.Text === 'string' && t.Text) {
        const r = rtf(t.Text);
        o.text = r.plain;
        const runs = r.paragraphs.flatMap(p => p.runs).filter(x => x.text.trim());
        const first = runs[0];
        if (first) {
          if (first.font) { const f = fontFace(first.font); font.family = f.family; font.bold = f.bold || first.bold; font.italic = f.italic || first.italic; }
          else { font.bold = font.bold || first.bold; font.italic = font.italic || first.italic; }
          if (first.size) font.size = first.size;
          if (first.color) font.color = first.color;
          font.underline = !!first.underline;
          const key = (x) => [x.font, x.size, x.bold, x.italic, x.underline, x.color].join('|');
          if (runs.some(x => key(x) !== key(first))) this.warn(tr('og.w.richText'));
        }
        const pa = r.paragraphs.find(p => p.runs.some(x => x.text.trim()));
        if (pa && pa.align) align = pa.align;
        if (t.RTFD) this.warn(tr('og.w.textImages'));
      }
      o.font = font;
      o.textAlign = align;
      const placement = num(g.TextPlacement, 1);
      o.vAlign = placement === 0 ? 'top' : placement === 2 ? 'bottom' : 'middle';
      o.textPaddingX = t.Pad !== undefined ? num(t.Pad, PAD) : PAD;
      o.textPaddingY = t.VerticalPad !== undefined ? num(t.VerticalPad, PAD) : PAD;
      o.wrap = !(g.Wrap !== undefined && !yes(g.Wrap));
      o.textFit = g.Flow === 'Clip' ? 'crop' : 'overflow';
    }
    // TextRelativeArea: the text's box in fractions of the shape's. Inside the shape it becomes the text's margins;
    // reaching outside (a caption under an icon) the text is laid out apart (see graphic())
    textArea(g, o) {
      if (!g.TextRelativeArea || !o.text) return;
      const a = rect(g.TextRelativeArea);
      if (!(a.w > 0 && a.h > 0) || (a.x === 0 && a.y === 0 && a.w === 1 && a.h === 1)) return;
      const inside = a.x >= -0.01 && a.y >= -0.01 && a.x + a.w <= 1.01 && a.y + a.h <= 1.01;
      if (inside) {
        o.textPaddingX = Math.round((o.textPaddingX + o.w * (a.x + (1 - a.x - a.w)) / 2) * 100) / 100;
        o.textPaddingY = Math.round((o.textPaddingY + o.h * (a.y + (1 - a.y - a.h)) / 2) * 100) / 100;
      } else o._textBox = { x: o.x + a.x * o.w, y: o.y + a.y * o.h, w: a.w * o.w, h: a.h * o.h };
    }
    shadow(st, base) {
      const sh = st.shadow;
      // .graffle draws a shadow unless the style turns it off
      if (sh && sh.Draws !== undefined && !yes(sh.Draws)) return { ...M.SHADOW, type: 'none' };
      const v = sh && sh.ShadowVector ? point(sh.ShadowVector) : { x: 0, y: 2 };
      const c = color(sh && sh.Color, '#000000', sh && sh.Color ? 1 : 0.33);
      const angle = (Math.round(Math.atan2(v.y, v.x) * 180 / Math.PI) + 180 + 360) % 360;
      return { ...M.SHADOW, type: 'drop', color: c.color, opacity: Math.round(c.alpha * 100) / 100, blur: sh && sh.Fuzziness !== undefined ? Math.max(0, num(sh.Fuzziness, 3)) : 3, distance: Math.round(Math.hypot(v.x, v.y) * 100) / 100, angle: Math.hypot(v.x, v.y) ? angle : 270, spread: 0, ...base };
    }
    stroke(st, line) {
      const s = st.stroke || {};
      const draws = s.Draws === undefined ? true : yes(s.Draws);
      const k = color(s.Color, '#000000');
      const join = ['miter', 'round', 'bevel'][num(s.Join, 0)] || 'miter', cap = ['butt', 'round', 'square'][num(s.Cap, line ? 0 : 0)] || 'butt';
      return { type: draws ? 'single' : 'none', color: rgba(k.color, k.alpha), width: Math.max(0, num(s.Width, 1)), pattern: PATTERNS[num(s.Pattern, 0)] || 'dash', join, cap };
    }
    fill(st) {
      const f = st.fill || {};
      if (f.Draws !== undefined && !yes(f.Draws)) return { type: 'none', color: '#ffffff', color2: '#b8c8dc', angle: 90 };
      // the alpha of the fill colour is the fill's opacity (fill.opacity); the colours stay plain
      const k = color(f.Color, '#ffffff'), c = k.color, c2 = color(f.GradientColor, '#000000').color;
      const op = k.alpha < 0.999 ? { opacity: Math.round(Math.max(0, k.alpha) * 1000) / 1000 } : {};
      const type = num(f.FillType, 1);
      if (type === 2) return { type: 'linear', color: c, color2: c2, angle: num(f.GradientAngle, 90), ...op };
      if (type === 3) return { type: 'radial', color: c, color2: c2, angle: num(f.GradientAngle, 90), ...op };
      if (type > 3) this.warn(tr('og.w.specialFills'));
      return { type: 'solid', color: c, color2: '#b8c8dc', angle: 90, ...op };
    }
    extras(g, o) {
      if (g.Notes) { const n = rtf(g.Notes).plain; if (n) o.notes = n; }
      if (g.UserInfo && typeof g.UserInfo === 'object') o.data = Object.entries(g.UserInfo).map(([k, v]) => ({ k, v: typeof v === 'object' ? JSON.stringify(v) : String(v) }));
      if (yes(g.IsLocked)) o.locked = true;
    }
    async shape(g, ctx) {
      const b = rect(g.Bounds), st = g.Style || {};
      const o = { id: M.uid(), type: 'shape', x: b.x, y: b.y, w: Math.max(1, b.w), h: Math.max(1, b.h), rotation: num(g.Rotation, 0) % 360, text: '' };
      if (yes(g.HFlip)) o.flipH = true;
      if (yes(g.VFlip)) o.flipV = true;
      let name = g.Shape || 'Rectangle';
      const radius = num((st.stroke || {}).CornerRadius, 0);
      if (name === 'Bezier' || (g.ShapeData && g.ShapeData.UnitPoints)) {
        const bz = bezierPoints(g.ShapeData && g.ShapeData.UnitPoints);
        if (bz) { o.shape = 'Custom'; o.points = bz.points; o.closed = bz.closed; }
        else { o.shape = 'Rectangle'; this.warn(tr('og.w.freehand')); }
      } else if (POLY[name]) { o.shape = 'Custom'; o.points = POLY[name].map(([x, y]) => [x, y, 0]); o.closed = true; }
      else if (SHAPES[name]) o.shape = SHAPES[name];
      else { o.shape = 'Rectangle'; this.warn(tr('og.w.stencilShapes')); }
      if (name === 'RoundRect') o.radius = radius || 9;
      else if (name === 'FlattenedRectangle') o.radius = Math.min(o.w, o.h) / 2;
      else if (name === 'iOSAppIcon') o.radius = Math.min(o.w, o.h) * 0.22;
      else if (radius && o.shape === 'Rectangle') o.radius = radius;
      o.fill = this.fill(st);
      o.stroke = this.stroke(st, false);
      o.shadow = this.shadow(st, st.shadow && yes(st.shadow.Beneath) ? {} : {});
      o.innerShadow = { ...M.INNER_SHADOW };
      this.text(g, o);
      this.textArea(g, o);
      if (g.Magnets) o.magnets = (g.Magnets.length === 4 ? '4' : g.Magnets.length === 8 ? '8' : g.Magnets.length === 12 ? '12' : g.Magnets.length === 16 ? '16' : '4');
      if (g.ImageID !== undefined) {
        const im = await this.imageData(num(g.ImageID, -1));
        o.image = { src: im.url || placeholderImage(), nw: im.w || o.w, nh: im.h || o.h, placement: 'stretch', opacity: 1, scale: 1 };
        if (!yes(g.StretchImage, false) && g.Scale !== undefined && im.url) { o.image.placement = 'natural'; o.image.scale = num(g.Scale, 1); }
      }
      this.extras(g, o);
      return o;
    }
    line(g) {
      const st = g.Style || {}, s = st.stroke || {};
      const pts = (g.Points || []).map(point);
      if (pts.length < 2) { this.warn(tr('og.w.linesNoPoints')); return null; }
      const o = { id: M.uid(), type: 'line', points: pts.map(p => ({ x: p.x, y: p.y })), text: '' };
      o.lineType = yes(s.Bezier) ? 'bezier' : num(s.LineType, 0) === 2 ? 'orthogonal' : num(s.LineType, 0) === 1 ? 'curved' : 'straight';
      if (o.lineType === 'bezier' && Array.isArray(g.ControlPoints)) {
        const cp = g.ControlPoints.map(point);
        o.points.forEach((p, i) => {
          const out = i < o.points.length - 1 ? cp[2 * i] : null, inn = i > 0 ? cp[2 * i - 1] : null;
          p.h = { ix: inn ? inn.x : 0, iy: inn ? inn.y : 0, ox: out ? out.x : 0, oy: out ? out.y : 0 };
        });
      }
      if (o.lineType === 'orthogonal') { if (o.points.length > 2) o._ogPts = o.points; o.points = orthoCorners(o.points); }
      o.stroke = this.stroke(st, true);
      o.head = ARROWS[s.HeadArrow ?? '0'] ?? 'filledArrow';
      o.tail = ARROWS[s.TailArrow ?? '0'] ?? 'filledArrow';
      if (!(String(s.HeadArrow ?? '0') in ARROWS) || !(String(s.TailArrow ?? '0') in ARROWS)) this.warn(tr('og.w.heads'));
      o.headScale = num(s.HeadScale, 1); o.tailScale = num(s.TailScale, 1);
      o.radius = num(s.CornerRadius, 0);
      o.hops = 'none';
      o.shadow = this.shadow(st, {});
      o.from = null; o.to = null; o.fromMagnet = null; o.toMagnet = null;
      o._tail = g.Tail && g.Tail.ID !== undefined ? num(g.Tail.ID, -1) : null;
      o._head = g.Head && g.Head.ID !== undefined ? num(g.Head.ID, -1) : null;
      o.font = { family: 'Helvetica', size: 12, color: '#000000', bold: false, italic: false, underline: false };
      this.extras(g, o);
      return o;
    }
    // A graphic and what it contains → objects (bottom first) and groups
    async graphic(g, sink, parentGroup) {
      if (!g || typeof g !== 'object') return;
      const cls = String(g.Class || '');
      if (cls === 'Group' || cls === 'TableGroup' || Array.isArray(g.Graphics)) {
        if (cls === 'TableGroup') this.warn(tr('og.w.tables'));
        const grp = { id: M.uid('g'), parent: parentGroup ? parentGroup.id : null, name: g.Name ? String(g.Name) : cls === 'TableGroup' ? 'Tabella' : 'Gruppo' };
        sink.groups.push(grp);
        const kids = (g.Graphics || []).slice().reverse();
        for (const k of kids) await this.graphic(k, sink, grp);
        return;
      }
      let o = null;
      if (cls === 'LineGraphic') o = this.line(g);
      else if (cls === 'ShapedGraphic' || g.Bounds) o = await this.shape(g, sink);
      else { this.warn(tr('og.w.unknownObjects', { cls: cls || '?' })); return; }
      if (!o) return;
      if (parentGroup) o.group = parentGroup.id;
      if (o._textBox) {
        // the text outside the shape: a text of its own, in a group with the shape
        const b = o._textBox; delete o._textBox;
        const t = { ...M.clone(o), id: M.uid(), x: b.x, y: b.y, w: Math.max(1, b.w), h: Math.max(1, b.h), shape: 'Rectangle', rotation: 0,
          fill: { type: 'none', color: '#ffffff', color2: '#b8c8dc', angle: 90 }, stroke: { ...o.stroke, type: 'none' }, shadow: { ...o.shadow, type: 'none' } };
        for (const k of ['points', 'closed', 'image', 'radius', 'notes', 'data', 'flipH', 'flipV', 'magnets', 'locked']) delete t[k];
        o.text = '';
        const grp = { id: M.uid('g'), parent: parentGroup ? parentGroup.id : null, name: tr('og.shapeWithText') };
        sink.groups.push(grp);
        o.group = t.group = grp.id;
        o._ogid = num(g.ID, -1);
        sink.objects.push(o, t);
        this.warn(tr('og.w.outsideText'));
        return;
      }
      o._ogid = num(g.ID, -1);
      if (g.Line && g.Line.ID !== undefined) o._label = { line: num(g.Line.ID, -1), pos: num(g.Line.Position, 0.5), offset: g.Line.Offset !== undefined ? point(g.Line.Offset) : null };
      sink.objects.push(o);
    }
    async canvas(sheet, index, masters) {
      const c = M.newCanvas(String(sheet.SheetTitle || tr('canvas.defaultName', { n: index + 1 })));
      const layersOG = Array.isArray(sheet.Layers) && sheet.Layers.length ? sheet.Layers : [{ Name: tr('layer.defaultName', { n: 1 }) }];
      c.layers = layersOG.map((l, k) => ({ id: M.uid('l'), name: String(l.Name || tr('layer.defaultName', { n: k + 1 })), visible: yes(l.View, true), printable: yes(l.Print, true), locked: yes(l.Lock, false), objects: [] }));
      c.groups = [];
      const perLayer = c.layers.map(() => ({ objects: [], groups: c.groups }));
      const list = Array.isArray(sheet.GraphicsList) ? sheet.GraphicsList : [];
      // the list is front to back: import back to front
      for (const g of list.slice().reverse()) {
        const li = Math.max(0, Math.min(c.layers.length - 1, num(g && g.Layer, 0)));
        await this.graphic(g, perLayer[li], null);
      }
      // a master sheet's drawing goes under everything, in a locked layer
      const master = sheet.MasterSheet !== undefined ? masters.find(m => num(m.UniqueID, -1) === num(sheet.MasterSheet, -2)) : null;
      if (master && Array.isArray(master.GraphicsList) && master.GraphicsList.length) {
        const sink = { objects: [], groups: c.groups };
        for (const g of master.GraphicsList.slice().reverse()) await this.graphic(g, sink, null);
        c.layers.push({ id: M.uid('l'), name: tr('og.masterLayer', { name: master.SheetTitle || 'master' }), visible: true, printable: true, locked: true, objects: [] });
        perLayer.push(sink);
      }
      c.layers.forEach((l, k) => { l.objects = perLayer[k].objects; });
      this.connect(c);
      this.frame(c, sheet);
      this.canvasStyle(c, sheet);
      for (const l of c.layers) for (const o of l.objects) { delete o._ogid; delete o._head; delete o._tail; delete o._label; }
      return c;
    }
    // Line ends and labels: .graffle ids → this document's ids (within the sheet)
    connect(c) {
      const byOG = new Map(), all = c.layers.flatMap(l => l.objects);
      for (const o of all) if (o._ogid >= 0) byOG.set(o._ogid, o);
      // a group can be a line's end: the line then ends on the group's box; here it ends on its first shape
      for (const o of all) if (o.type === 'line') {
        const end = (id) => { const t = byOG.get(id); return t && t !== o ? t.id : null; };
        if (o._tail !== null) o.from = end(o._tail);
        if (o._head !== null) o.to = end(o._head);
        // an end on another line: .graffle keeps the point where it touches; here it goes on that line's
        // nearest point (its magnets are its points), or on its middle; elsewhere along the line it stays free
        for (const [key, ogid, idx] of [['from', o._tail, 0], ['to', o._head, o.points.length - 1]]) {
          const t = o[key] && byOG.get(ogid);
          if (!t || t.type !== 'line') continue;
          const p = o.points[idx], d = (q) => Math.hypot(q.x - p.x, q.y - p.y);
          let best = -1;
          t.points.forEach((q, i) => { if (d(q) < 2 && (best < 0 || d(q) < d(t.points[best]))) best = i; });
          if (best >= 0) o[key + 'Magnet'] = best;
          else if (d(alongLine(t.points, 0.5)) >= 2) o[key] = null;
        }
        // .graffle draws a line from the shapes' centres and hides what falls inside them: a middle point
        // inside the shape at either end is never seen there, while here it would bend the line back into it
        if ((o.lineType === 'curved' || o.lineType === 'straight') && o.points.length > 2) {
          const box = (id) => { const t = byOG.get(id); return t && t.type !== 'line' && !t.rotation ? t : null; };
          const inside = (t, p) => t && p.x > t.x && p.x < t.x + t.w && p.y > t.y && p.y < t.y + t.h;
          const a = o.from && box(o._tail), b = o.to && box(o._head);
          while (o.points.length > 2 && inside(a, o.points[1])) o.points.splice(1, 1);
          while (o.points.length > 2 && inside(b, o.points[o.points.length - 2])) o.points.splice(o.points.length - 2, 1);
        }
        // an orthogonal route with its own corners keeps the ends where .graffle put them on the shapes
        // which way the route leaves its first point: from the side of the shape it starts on, when there is one
        if (o._ogPts) {
          const t = byOG.get(o._tail), p = o._ogPts[0];
          if (t && t.type !== 'line' && !t.rotation) {
            const onTB = Math.min(Math.abs(p.y - t.y), Math.abs(p.y - t.y - t.h)) < 1, onLR = Math.min(Math.abs(p.x - t.x), Math.abs(p.x - t.x - t.w)) < 1;
            if (onTB !== onLR) o.points = orthoCorners(o._ogPts, onTB);
          }
          delete o._ogPts;
        }
        if (o.lineType === 'orthogonal' && o.points.length > 2) {
          const port = (id, p) => { const t = byOG.get(id); return t && t.type !== 'line' && !t.rotation && t.w > 0 && t.h > 0 ? { fx: (p.x - t.x) / t.w, fy: (p.y - t.y) / t.h } : null; };
          if (o.from) { const q = port(o._tail, o.points[0]); if (q) o.fromPort = q; }
          if (o.to) { const q = port(o._head, o.points[o.points.length - 1]); if (q) o.toPort = q; }
        }
      }
      const labelled = new Set();
      for (const lab of all.filter(o => o._label)) {
        const line = byOG.get(lab._label.line);
        if (!line || line.type !== 'line' || labelled.has(line.id) || !lab.text) continue;
        // the label becomes the line's text when it is a plain text: no outline, and no fill or .graffle's
        // default white one (a line's text here is drawn on a patch of the background too)
        const plainFill = lab.fill.type === 'none' || (lab.fill.type === 'solid' && /^#f{3}(f{3})?$/i.test(lab.fill.color));
        if (!plainFill || lab.stroke.type !== 'none' || lab.image) continue;
        labelled.add(line.id);
        line.text = lab.text; line.font = lab.font; line.labelPosition = Math.max(0, Math.min(1, lab._label.pos));
        const a = alongLine(line.points, line.labelPosition), cx = lab.x + lab.w / 2, cy = lab.y + lab.h / 2;
        const dx = cx - a.x, dy = cy - a.y;
        // off the line: pinned at that distance, but only along a nearly horizontal stretch (a pinned label
        // turns with the line, an .graffle label usually stays upright)
        const flat = Math.abs(Math.sin(a.a)) < 0.17;
        if (Math.hypot(dx, dy) > Math.max(4, lab.h / 3) && flat) { line.labelMode = 'pinned'; line.labelOffset = { t: dx * Math.cos(a.a) + dy * Math.sin(a.a), n: dx * Math.sin(a.a) - dy * Math.cos(a.a) }; }
        else line.labelMode = 'simple';
        lab._drop = true;
      }
      for (const l of c.layers) l.objects = l.objects.filter(o => !o._drop);
      const extra = all.filter(o => o._label && !o._drop).length;
      if (extra) this.warn(tr('og.w.lineLabels'), extra);
    }
    // The area: .graffle's canvas rectangle, grown to hold the drawing, moved to start at 0, 0
    frame(c, sheet) {
      let r = null;
      if (sheet.CanvasSize) { const s = point(sheet.CanvasSize), o = sheet.CanvasDimensionsOrigin ? point(sheet.CanvasDimensionsOrigin) : { x: 0, y: 0 }; r = { x: o.x, y: o.y, w: s.x, h: s.y }; }
      else if (sheet.BackgroundGraphic && sheet.BackgroundGraphic.Bounds) r = rect(sheet.BackgroundGraphic.Bounds);
      else {
        const pi = this.root.PrintInfo || {}, paper = pi.NSPaperSize ? point(pi.NSPaperSize[1] || pi.NSPaperSize) : { x: 612, y: 792 };
        const m = (k, d) => num(pi[k] && (pi[k][1] ?? pi[k]), d);
        r = { x: 0, y: 0, w: (paper.x - m('NSLeftMargin', 18) - m('NSRightMargin', 18)) * num(sheet.HPages, 1), h: (paper.y - m('NSTopMargin', 18) - m('NSBottomMargin', 18)) * num(sheet.VPages, 1) };
      }
      if (!(r.w > 0 && r.h > 0)) r = { x: 0, y: 0, w: 576, h: 733 };
      const box = contentBox(c);
      if (box) {
        const pad = 18;
        const x0 = Math.min(r.x, box.x - pad), y0 = Math.min(r.y, box.y - pad), x1 = Math.max(r.x + r.w, box.x + box.w + pad), y1 = Math.max(r.y + r.h, box.y + box.h + pad);
        r = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      }
      const dx = -r.x, dy = -r.y;
      if (dx || dy) for (const l of c.layers) for (const o of l.objects) {
        if (o.type === 'line') o.points.forEach(p => { p.x += dx; p.y += dy; });
        else { o.x += dx; o.y += dy; }
      }
      c.mode = 'flexible'; c.width = Math.ceil(r.w); c.height = Math.ceil(r.h);
    }
    canvasStyle(c, sheet) {
      const bg = sheet.BackgroundGraphic, f = bg && bg.Style && bg.Style.fill;
      if (f && f.Draws !== undefined && !yes(f.Draws)) c.fill = { type: 'none', color: '#ffffff' };
      else if (f && f.Color) c.fill = { type: 'solid', color: cssColor(f.Color, '#ffffff') };
      else if (sheet.CanvasColor || this.root.CanvasColor) c.fill = { type: 'solid', color: cssColor(sheet.CanvasColor || this.root.CanvasColor, '#ffffff') };
      const gi = sheet.GridInfo || this.root.GridInfo || {};
      const minor = num(gi.GridSpacing, 0);
      // .graffle: GridSpacing is the step, MajorGridSpacing the steps per major line; here grid.minor is that count
      const steps = Math.max(1, Math.round(num(gi.MajorGridSpacing, 10)));
      if (minor > 0) c.grid = { ...c.grid, major: Math.round(minor * steps * 1000) / 1000, minor: steps, show: yes(gi.ShowsGrid, false), snap: yes(gi.SnapsToGrid, false), showMajor: yes(gi.DrawMajorGrid, true) };
      if (Array.isArray(sheet.VerticalGuides)) c.guides = (c.guides || []).concat(sheet.VerticalGuides.map(x => ({ axis: 'v', pos: num(x) })));
      if (Array.isArray(sheet.HorizontalGuides)) c.guides = (c.guides || []).concat(sheet.HorizontalGuides.map(y => ({ axis: 'h', pos: num(y) })));
      if (sheet.Notes) { const n = rtf(sheet.Notes).plain; if (n) c.notes = n; }
    }
    async run(title) {
      const doc = M.newDocument();
      doc.title = title || 'Untitled';
      const masters = Array.isArray(this.root.MasterSheets) ? this.root.MasterSheets : [];
      const sheets = this.sheets();
      doc.canvases = [];
      for (let k = 0; k < sheets.length; k++) doc.canvases.push(await this.canvas(sheets[k], k, masters));
      if (!doc.canvases.length) throw fail(tr('og.err.empty'));
      return doc;
    }
  }

  // The point at fraction t of a polyline's length, with the direction there
  function alongLine(pts, t) {
    const seg = []; let L = 0;
    for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); seg.push(d); L += d; }
    let want = L * t;
    for (let i = 1; i < pts.length; i++) {
      const d = seg[i - 1];
      if (want <= d || i === pts.length - 1) { const u = d ? Math.min(1, want / d) : 0, a = pts[i - 1], b = pts[i]; return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, a: Math.atan2(b.y - a.y, b.x - a.x) }; }
      want -= d;
    }
    return { x: pts[0].x, y: pts[0].y, a: 0 };
  }
  function contentBox(c) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const l of c.layers) for (const o of l.objects) {
      if (o.type === 'line') for (const p of o.points) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
      else { x0 = Math.min(x0, o.x); y0 = Math.min(y0, o.y); x1 = Math.max(x1, o.x + o.w); y1 = Math.max(y1, o.y + o.h); }
    }
    return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  /* ---------- images ---------- */
  const MIMES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp', tif: 'image/tiff', tiff: 'image/tiff', pdf: 'application/pdf' };
  const bytesURL = (bytes, mime) => new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => res(null); fr.readAsDataURL(new Blob([bytes], { type: mime })); });
  const MAX_SIDE = 4096, MAX_BYTES = 12 * 1024 * 1024, MAX_PIXELS = 80e6;
  // Width and height from the file's header (PNG, GIF, JPEG), without decoding the picture
  function headerSize(b, ext) {
    try {
      const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
      if (ext === 'png' && b[1] === 0x50) return { w: v.getUint32(16), h: v.getUint32(20), alpha: b[25] === 4 || b[25] === 6 || b[25] === 3 };
      if (ext === 'gif') return { w: v.getUint16(6, true), h: v.getUint16(8, true), alpha: true };
      if (ext === 'jpg' || ext === 'jpeg') {
        for (let p = 2; p + 9 < b.length;) {
          if (b[p] !== 0xff) { p++; continue; }
          const m = b[p + 1];
          if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: v.getUint16(p + 7), h: v.getUint16(p + 5), alpha: false };
          p += 2 + v.getUint16(p + 2);
        }
      }
    } catch (e) { /* unknown header */ }
    return null;
  }
  // { url, w, h } for an image file. Pictures the browser shows directly stay as they are, unless they are very
  // large (then they are scaled down); the others (BMP, TIFF, PDF…) become PNG when the browser can decode them
  // (Safari reads TIFF and PDF). url is null when the picture cannot be shown.
  async function toImage(bytes, ext, warn) {
    const mime = MIMES[ext] || 'application/octet-stream';
    const head = headerSize(bytes, ext);
    const direct = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext);
    if (head && head.w * head.h > MAX_PIXELS) { warn(tr('og.w.imagesTooLarge')); return { url: null, w: head.w, h: head.h }; }
    if (direct && bytes.length <= MAX_BYTES && (!head || Math.max(head.w, head.h) <= MAX_SIDE)) {
      return { url: await bytesURL(bytes, mime), w: head ? head.w : 0, h: head ? head.h : 0 };
    }
    let bmp = null;
    try {
      const blob = new Blob([bytes], { type: mime });
      if (head) {
        const k = Math.min(1, MAX_SIDE / Math.max(head.w, head.h));
        bmp = await createImageBitmap(blob, { resizeWidth: Math.max(1, Math.round(head.w * k)), resizeHeight: Math.max(1, Math.round(head.h * k)), resizeQuality: 'high' });
      } else {
        const url = URL.createObjectURL(blob), img = new Image(); img.src = url;
        try { await img.decode(); } finally { URL.revokeObjectURL(url); }
        bmp = img;
      }
      const w0 = bmp.naturalWidth || bmp.width, h0 = bmp.naturalHeight || bmp.height;
      if (!w0 || !h0) return { url: null, w: 0, h: 0 };
      const k = Math.min(1, MAX_SIDE / Math.max(w0, h0));
      const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w0 * k)); cv.height = Math.max(1, Math.round(h0 * k));
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      if (direct) warn(tr('og.w.imagesReduced', { n: MAX_SIDE }));
      const url = head && !head.alpha ? cv.toDataURL('image/jpeg', 0.92) : cv.toDataURL('image/png');
      cv.width = cv.height = 0;
      return { url, w: head ? head.w : w0, h: head ? head.h : h0 };
    } catch (e) { return { url: null, w: head ? head.w : 0, h: head ? head.h : 0 }; } finally { if (bmp && bmp.close) bmp.close(); }
  }
  const placeholderImage = () => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120" viewBox="0 0 200 120" preserveAspectRatio="none"><rect width="200" height="120" fill="#e4e4e8"/><path d="M0 0L200 120M200 0L0 120" stroke="#c4c4ca"/><text x="100" y="64" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="13" fill="#6e6e73">immagine non importata</text></svg>');

  async function read(bytes, title) {
    const { root, file } = await unpack(bytes);
    const imp = new Importer(root, file);
    const doc = await imp.run(title);
    // through the native format and back: the document gets the defaults and the repairs every file gets
    const res = await window.OgClone.read(await window.OgClone.write(doc));
    const version = num(root.GraphDocumentVersion, 0), app = Array.isArray(root.ApplicationVersion) ? root.ApplicationVersion.join(' ') : '';
    const warnings = [...imp.notes].map(([k, n]) => n > 1 ? `${k} (${n})` : k);
    return { doc: res.doc, warnings, imported: { format: '.graffle', version, app } };
  }

  /* ---------- writing: an .graffle 7 document ----------
   * A ZIP with data.plist (XML plist, GraphDocumentVersion 16), the pictures as imageN.* and a preview.jpeg,
   * as .graffle 7.18 and later save it. Every area becomes a sheet, layers stay layers, groups (and the
   * complex objects) become groups, a line's text becomes a label attached to the line, any outline that is not
   * a rectangle, an ellipse or a diamond goes as a Bézier shape with the same points. */
  const r4 = (n) => { const v = Math.round((+n || 0) * 10000) / 10000; return Object.is(v, -0) ? 0 : v; };
  const pt = (x, y) => `{${r4(x)}, ${r4(y)}}`;
  const bounds = (x, y, w, h) => `{${pt(x, y)}, ${pt(w, h)}}`;
  const xmlEsc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function b64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
  function plistXML(root) {
    const out = [];
    const w = (v, ind) => {
      if (v instanceof Uint8Array) out.push(`${ind}<data>${b64(v)}</data>`);
      else if (Array.isArray(v)) {
        if (!v.length) { out.push(`${ind}<array/>`); return; }
        out.push(`${ind}<array>`); v.forEach(x => w(x, ind + '\t')); out.push(`${ind}</array>`);
      } else if (v && typeof v === 'object') {
        const ks = Object.keys(v).filter(k => v[k] !== undefined && v[k] !== null).sort();
        if (!ks.length) { out.push(`${ind}<dict/>`); return; }
        out.push(`${ind}<dict>`);
        for (const k of ks) { out.push(`${ind}\t<key>${xmlEsc(k)}</key>`); w(v[k], ind + '\t'); }
        out.push(`${ind}</dict>`);
      } else if (typeof v === 'boolean') out.push(`${ind}<${v}/>`);
      else if (typeof v === 'number') out.push(Number.isInteger(v) ? `${ind}<integer>${v}</integer>` : `${ind}<real>${r4(v)}</real>`);
      else out.push(`${ind}<string>${xmlEsc(v)}</string>`);
    };
    w(root, '');
    return '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n' + out.join('\n') + '\n</plist>\n';
  }

  // CSS colour (#rgb, #rrggbb, rgb(), rgba(), none/transparent) → { r, g, b, a } in 0–1
  function parseCss(c) {
    const s = String(c || '').trim().toLowerCase();
    if (!s || s === 'none' || s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
    let m = s.match(/^#([0-9a-f]{3,8})$/);
    if (m) {
      let h = m[1];
      if (h.length <= 4) h = [...h].map(x => x + x).join('');
      const n = (i) => parseInt(h.slice(i, i + 2), 16) / 255;
      return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) : 1 };
    }
    m = s.match(/^rgba?\(([^)]+)\)$/);
    if (m) {
      const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
      return { r: (p[0] || 0) / 255, g: (p[1] || 0) / 255, b: (p[2] || 0) / 255, a: p[3] === undefined || isNaN(p[3]) ? 1 : p[3] };
    }
    return { r: 0, g: 0, b: 0, a: 1 };
  }
  function ogColor(c, alpha = 1) {
    const k = parseCss(c), a = k.a * alpha;
    const o = { r: r4(k.r), g: r4(k.g), b: r4(k.b), space: 'srgb' };
    if (a < 0.999) o.a = r4(a);
    return o;
  }

  // font → PostScript name, the inverse of fontFace(): Helvetica bold → Helvetica-Bold, Times → Times-Roman
  const OBLIQUE = /^(helvetica|courier)/i;
  function psName(f) {
    const fam = String((f && f.family) || 'Helvetica').split(',')[0].trim().replace(/["']/g, '');
    const base = fam.replace(/\s+/g, '') || 'Helvetica';
    const b = !!(f && f.bold), i = !!(f && f.italic), slant = OBLIQUE.test(base) ? 'Oblique' : 'Italic';
    if (b && i) return `${base}-Bold${slant}`;
    if (b) return `${base}-Bold`;
    if (i) return `${base}-${slant}`;
    return /^times$/i.test(base) ? 'Times-Roman' : base;
  }
  function rtfText(s) {
    let o = '';
    for (const ch of String(s)) {
      const c = ch.codePointAt(0);
      if (ch === '\\' || ch === '{' || ch === '}') o += '\\' + ch;
      else if (ch === '\n') o += '\\\n';
      else if (ch === '\t') o += '\\tab ';
      else if (ch === '\r') continue;
      else if (c < 128) o += ch;
      else for (const u of ch.split('')) { const n = u.charCodeAt(0); o += `\\u${n > 32767 ? n - 65536 : n} `; }
    }
    return o;
  }
  // The RTF .graffle keeps in Text.Text: one font, one colour, one alignment
  function rtfDoc(text, font, align) {
    const f = font || {}, k = parseCss(f.color || '#000000'), c255 = (x) => Math.round(x * 255);
    const q = { left: '\\ql', right: '\\qr', justify: '\\qj' }[align] || '\\qc';
    const fx = (f.bold ? '\\b' : '') + (f.italic ? '\\i' : '') + (f.underline ? '\\ul' : '');
    return `{\\rtf1\\ansi\\ansicpg1252\\cocoartf2580\n\\cocoatextscaling0\\cocoaplatform0{\\fonttbl\\f0\\fnil\\fcharset0 ${psName(f)};}\n` +
      `{\\colortbl;\\red255\\green255\\blue255;\\red${c255(k.r)}\\green${c255(k.g)}\\blue${c255(k.b)};}\n` +
      `\\pard\\tx560\\tx1120\\tx1680\\tx2240\\tx2800\\tx3360\\tx3920\\tx4480\\tx5040\\tx5600\\tx6160\\tx6720\\pardirnatural${q}\\partightenfactor0\n\n` +
      `\\f0${fx}\\fs${Math.max(2, Math.round((+f.size || 12) * 2))} \\cf2 \\uc0 ${rtfText(text)}}`;
  }

  // A Rich (Markdown) text → RTF with its styles (docs/ANALISI_TESTO_V2.md §2.8): headings larger and bold, list
  // items with their bullet or number and indent, bold, italic, underline, strikethrough, code in Menlo. One font
  // and one colour for the block, as in Segmento. (A text with formulas is written as a picture: see textImage.)
  function rtfMarkdown(src, font, align) {
    const f = font || {}, k = parseCss(f.color || '#000000'), c255 = (x) => Math.round(x * 255), S = +f.size || 12;
    const q = { left: '\\ql', right: '\\qr', justify: '\\qj' }[align] || '\\qc';
    const H = { 1: 1.6, 2: 1.3, 3: 1.15 };
    const paras = Markdown.parse(String(src || '')).map(b => {
      if (b.kind === 'gap') return { runs: [], size: S };
      const size = b.kind === 'h' ? S * (H[b.level] || 1) : S, bold = b.kind === 'h';
      let lead = '', indent = 0;
      if (b.kind === 'li' || b.kind === 'ol') {
        indent = (b.indent || 0) + 1;
        if (b.kind === 'ol') lead = b.num + '.\t';   // the number as written, as Segmento draws it
        else lead = '\u2022\t';
      }
      const runs = (b.runs || []).map(r => r.t === 'math' ? { s: r.display ? `$$${r.src}$$` : `$${r.src}$`, b: bold } : { ...r, b: r.b || bold });
      if (lead) runs.unshift({ s: lead, b: bold });
      return { runs, size, indent };
    });
    const body = paras.map(P => {
      const li = P.indent ? Math.round(P.indent * 360) : 0, fi = P.indent ? -240 : 0;
      const head = `\\pard\\tx${li}\\pardirnatural${P.indent ? '\\ql' : q}\\li${li}\\fi${fi}\\partightenfactor0\n`;
      const runs = '\\uc0' + P.runs.map(r => `\\f${r.code ? 1 : 0}\\fs${Math.max(2, Math.round(P.size * 2))}${r.b ? '\\b' : '\\b0'}${r.i ? '\\i' : '\\i0'}${r.u ? '\\ul' : '\\ulnone'}${r.x ? '\\strike\\strikec0' : '\\strike0'} \\cf2 ${rtfText(r.s || '')}`).join('');
      return head + (P.runs.length ? runs : `\\f0\\fs${Math.max(2, Math.round(P.size * 2))} `);
    }).join('\\\n');
    return `{\\rtf1\\ansi\\ansicpg1252\\cocoartf2580\n\\cocoatextscaling0\\cocoaplatform0{\\fonttbl\\f0\\fnil\\fcharset0 ${psName({ ...f, bold: false, italic: false })};\\f1\\fnil\\fcharset0 Menlo-Regular;}\n` +
      `{\\colortbl;\\red255\\green255\\blue255;\\red${c255(k.r)}\\green${c255(k.g)}\\blue${c255(k.b)};}\n` + body + '}';
  }

  const ARROWS_OUT = { none: '0', filledArrow: 'FilledArrow', openArrow: 'StickArrow', sharpArrow: 'SharpArrow', hollowArrow: 'Arrow', filledDiamond: 'FilledDiamond', openDiamond: 'Diamond', filledCircle: 'FilledBall', openCircle: 'Ball', bar: 'Bar', crowFoot: 'CrowFoot', one: 'Bar', zeroOrOne: 'Bar', oneOrMany: 'CrowFoot', zeroOrMany: 'CrowFoot' }; // the ER heads have no OmniGraffle twin: the nearest one
  const PATTERNS_OUT = { solid: 0, fine: 1, dot: 1, dash: 2, dashdot: 3, longdash: 4 };
  const NATIVE_OUT = { Rectangle: 'Rectangle', Terminator: 'Rectangle', Circle: 'Circle', Diamond: 'Diamond', Note: 'NoteShape', Cylinder: 'Cylinder' };

  // An outline (SVG path for a w×h box) → .graffle's ShapeData.UnitPoints: for each segment its start,
  // its two control points; centred on the box in [-0.5, 0.5]. The subpath with most segments is kept.
  function unitPoints(d, w, h) {
    const ops = window.Exporter && Exporter.parsePath ? Exporter.parsePath(d) : [];
    const subs = []; let cur = null, x = 0, y = 0;
    for (const op of ops) {
      if (op.op === 'M') { cur = { start: [op.p[0], op.p[1]], segs: [], closed: false }; subs.push(cur); [x, y] = op.p; }
      else if (!cur) continue;
      else if (op.op === 'L') { cur.segs.push([x, y, x, y, op.p[0], op.p[1], op.p[0], op.p[1]]); [x, y] = op.p; }
      else if (op.op === 'C') { cur.segs.push([x, y, op.p[0], op.p[1], op.p[2], op.p[3], op.p[4], op.p[5]]); x = op.p[4]; y = op.p[5]; }
      else if (op.op === 'Z') { cur.closed = true; [x, y] = cur.start; }
    }
    const best = subs.filter(s => s.segs.length).sort((a, b) => b.segs.length - a.segs.length)[0];
    if (!best) return null;
    const segs = best.segs.slice();
    if (best.closed) {
      const last = segs[segs.length - 1], [sx, sy] = best.start;
      if (Math.hypot(last[6] - sx, last[7] - sy) > 1e-6) segs.push([last[6], last[7], last[6], last[7], sx, sy, sx, sy]);
    }
    const u = (px, py) => pt(w ? px / w - 0.5 : 0, h ? py / h - 0.5 : 0);
    const out = [];
    for (const s of segs) out.push(u(s[0], s[1]), u(s[2], s[3]), u(s[4], s[5]));
    if (!best.closed) { const z = segs[segs.length - 1]; out.push(u(z[6], z[7])); }
    return { points: out, closed: best.closed, more: subs.filter(s => s.segs.length).length > 1 };
  }

  // A data URL → { bytes, ext } in a format .graffle reads (others are drawn into a PNG)
  async function imageFile(src) {
    if (typeof src !== 'string' || !src.startsWith('data:')) return null;
    const m = src.match(/^data:([^;,]+)?((?:;[^;,]*)*),(.*)$/s);
    if (!m) return null;
    const mime = (m[1] || '').toLowerCase(), base64 = /;base64/i.test(m[2]);
    let bytes;
    try { bytes = base64 ? b64bytes(m[3]) : new TextEncoder().encode(decodeURIComponent(m[3])); } catch (e) { return null; }
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/tiff': 'tiff', 'application/pdf': 'pdf' }[mime];
    if (ext) return { bytes, ext };
    try {
      const url = URL.createObjectURL(new Blob([bytes], { type: mime || 'image/svg+xml' })), img = new Image();
      img.src = url;
      try { await img.decode(); } finally { URL.revokeObjectURL(url); }
      const W = img.naturalWidth || 300, H = img.naturalHeight || 150, k = Math.min(4, 2048 / Math.max(W, H));
      const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(W * k)); cv.height = Math.max(1, Math.round(H * k));
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
      return blob ? { bytes: new Uint8Array(await blob.arrayBuffer()), ext: 'png' } : null;
    } catch (e) { return null; }
  }

  class Writer {
    constructor(doc) { this.doc = doc; this.notes = new Map(); this.images = []; this.imageBySrc = new Map(); }
    warn(key, n = 1) { this.notes.set(key, (this.notes.get(key) || 0) + n); }
    async imageID(src) {
      if (this.imageBySrc.has(src)) return this.imageBySrc.get(src);
      const f = await imageFile(src);
      let id = null;
      if (f) { id = this.images.length + 1; this.images.push({ id, name: `image${id}.${f.ext}`, bytes: f.bytes }); }
      else this.warn(tr('og.w.imagesUnwritable'));
      this.imageBySrc.set(src, id);
      return id;
    }
    stroke(o, line) {
      const s = o.stroke || {}, out = {};
      if (!s || s.type === 'none' || !(+s.width > 0)) return { Draws: 'NO' };
      out.Color = ogColor(s.color);
      out.Width = r4(+s.width || 1);
      if (PATTERNS_OUT[s.pattern]) out.Pattern = PATTERNS_OUT[s.pattern];
      if (s.join === 'round') out.Join = 1; else if (s.join === 'bevel') out.Join = 2;
      if (s.cap === 'round') out.Cap = 1; else if (s.cap === 'square') out.Cap = 2;
      if (s.type === 'double') this.warn(tr('og.w.doubleStroke'));
      if (!line && o.shape === 'Terminator') out.CornerRadius = r4(o.h / 2);
      else if (!line && o.shape === 'Rectangle' && +o.radius > 0) out.CornerRadius = r4(o.radius);
      return out;
    }
    fill(o) {
      const f = o.fill;
      if (!f || f.type === 'none') return { Draws: 'NO' };
      const a = M.fillOpacity(o);
      const out = { Color: ogColor(f.color, a) };
      if (f.type === 'linear' || f.type === 'radial') { out.FillType = f.type === 'linear' ? 2 : 3; out.GradientColor = ogColor(f.color2 || '#000000', a); out.GradientAngle = r4(+f.angle || 0); }
      else if (f.type !== 'solid') this.warn(tr('og.w.specialFillsOut'));
      return out;
    }
    shadow(o) {
      const s = o.shadow;
      if (!s || s.type === 'none') return { Draws: 'NO' };
      const v = M.shadowOffset(s, 0);
      const out = { Color: ogColor(s.color || '#000000', s.opacity ?? 1), Fuzziness: r4(+s.blur || 0), ShadowVector: pt(v.dx, v.dy) };
      if (s.type === 'front') out.Beneath = 'NO';
      return out;
    }
    // The text of a shape or label. «Fit Text to Shape»: written at the size it is drawn at. A Rich text: RTF with its
    // styles. A Math text, or a Rich one with formulas: a picture (textImage), so here only its font.
    text(g, o, asPicture = false) {
      const S = (window.Render && Render.fitSize && o.type !== 'line' && Render.fitSize(o)) || (o.font && +o.font.size) || 12, font = { ...(o.font || {}), size: S };
      g.FontInfo = { Color: ogColor((o.font && o.font.color) || '#000000'), Font: psName(o.font), Size: r4(S) };
      const mode = window.Render && Render.textModeOf ? Render.textModeOf(o) : 'simple';
      if (o.text && !asPicture) g.Text = { Text: mode === 'markdown' && window.Markdown ? rtfMarkdown(o.text, font, o.textAlign) : rtfDoc(o.text, font, o.textAlign) };
      else g.Text = {};
      if (o.textPaddingX !== undefined) g.Text.Pad = r4(o.textPaddingX);
      if (o.textPaddingY !== undefined) g.Text.VerticalPad = r4(o.textPaddingY);
      if (o.vAlign === 'top') g.TextPlacement = 0; else if (o.vAlign === 'bottom') g.TextPlacement = 2;
      if (o.wrap === false) g.Wrap = 'NO';
      if (o.textFit === 'crop') g.Flow = 'Clip';
      else if (o.textFit === 'resize') { g.Flow = 'Resize'; g.FitText = 'YES'; }
    }
    // A text OmniGraffle cannot write as text (a formula, or a Rich text with formulas): drawn as Segmento draws it,
    // in a w×h picture, transparent. null when it is text (or there is nothing to draw).
    needsPicture(o) {
      const mode = window.Render && Render.textModeOf ? Render.textModeOf(o) : 'simple';
      return !!o.text && (mode === 'latex' || (mode === 'markdown' && window.Markdown && Markdown.hasMath(o.text)));
    }
    async textImage(o) {
      if (!this.needsPicture(o) || !window.MathTeX) return null;
      await MathTeX.load();
      const F = Render.textModeOf(o) === 'latex' ? MathTeX.formula(o.text, true) : null;
      if (F && F.err) return null;                     // a formula with an error: its source, as text
      const body = Render.textSVG({ ...o, textFit: o.textFit === 'crop' ? 'overflow' : o.textFit, shadow: null, textShadow: null }, 'gx-');
      if (!body) return null;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(o.w)}" height="${Math.ceil(o.h)}" viewBox="0 0 ${o.w} ${o.h}">${body}</svg>`;
      const id = await this.imageID('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
      if (id) this.warn(tr('og.w.formulasAsImages'));
      return id;
    }
    extras(g, o) {
      if (o.notes) g.Notes = rtfDoc(o.notes, { family: 'Helvetica', size: 12 }, 'left');
      if (Array.isArray(o.data) && o.data.length) { g.UserInfo = {}; for (const d of o.data) if (d && d.k) g.UserInfo[String(d.k)] = String(d.v ?? ''); }
      if (o.locked) g.IsLocked = 'YES';
    }
    async shape(o, id) {
      const g = { Class: 'ShapedGraphic', ID: id, Bounds: bounds(o.x, o.y, o.w, o.h) };
      if (NATIVE_OUT[o.shape]) g.Shape = NATIVE_OUT[o.shape];
      else {
        const d = (M.SHAPES[o.shape] || M.SHAPES.Rectangle)(o.w, o.h, o.radius, o);
        const up = unitPoints(d, o.w, o.h);
        if (up) { g.Shape = 'Bezier'; g.ShapeData = { UnitPoints: up.points }; if (!up.closed) g.Style = { fill: { Draws: 'NO' } }; if (up.more) this.warn(tr('og.w.compound')); }
        else g.Shape = 'Rectangle';
      }
      if (o.rotation) g.Rotation = r4(((+o.rotation % 360) + 360) % 360);
      if (o.flipH) g.HFlip = 'YES';
      if (o.flipV) g.VFlip = 'YES';
      const open = g.Style && g.Style.fill;
      g.Style = { fill: open || this.fill(o), stroke: this.stroke(o, false), shadow: this.shadow(o) };
      const hasImage = !!(o.image && o.image.src && !String(o.image.src).startsWith('asset:'));
      const pic = !hasImage && this.needsPicture(o) ? await this.textImage(o) : null;
      this.text(g, o, !!pic);
      if (pic) { g.ImageID = pic; g.StretchImage = true; }
      if (hasImage) {
        const iid = await this.imageID(o.image.src);
        if (iid) {
          g.ImageID = iid;
          if (o.image.placement === 'natural' || o.image.placement === 'tile') { g.Scale = r4(+o.image.scale || 1); g.StretchImage = false; if (o.image.placement === 'tile') g.Tile = 'YES'; }
          else g.StretchImage = true;
        }
      }
      this.extras(g, o);
      return g;
    }
    line(o, id, ids, find) {
      const geo = M.lineGeometry(o, find);
      const g = { Class: 'LineGraphic', ID: id };
      const s = this.stroke(o, true);
      if (o.lineType === 'orthogonal') {
        // the ends and one point on each segment after the first (see orthoCorners)
        const r = geo.route;
        const P = [r[0]];
        for (let k = 1; k < r.length - 1; k++) P.push({ x: (r[k].x + r[k + 1].x) / 2, y: (r[k].y + r[k + 1].y) / 2 });
        P.push(r[r.length - 1]);
        g.Points = (r.length > 2 ? P : [r[0], r[r.length - 1]]).map(p => pt(p.x, p.y));
        s.LineType = 2;
      } else {
        g.Points = geo.P.map(p => pt(p.x, p.y));
        if (o.lineType === 'curved') s.LineType = 1;
        if (o.lineType === 'bezier' && geo.H) {
          s.LineType = 1; s.Bezier = 'YES';
          const cp = [];
          for (let i = 0; i < geo.P.length - 1; i++) cp.push(pt(geo.H[i].ox, geo.H[i].oy), pt(geo.H[i + 1].ix, geo.H[i + 1].iy));
          g.ControlPoints = cp;
        }
      }
      if (+o.radius > 0 && o.lineType === 'orthogonal') s.CornerRadius = r4(o.radius);
      if (o.head && o.head !== 'none') s.HeadArrow = ARROWS_OUT[o.head] || 'FilledArrow';
      if (o.tail && o.tail !== 'none') s.TailArrow = ARROWS_OUT[o.tail] || 'FilledArrow';
      if (+o.headScale && +o.headScale !== 1) s.HeadScale = r4(o.headScale);
      if (+o.tailScale && +o.tailScale !== 1) s.TailScale = r4(o.tailScale);
      s.Legacy = false;
      g.Style = { stroke: s, shadow: this.shadow(o) };
      if (o.from && ids.has(o.from)) g.Tail = { ID: ids.get(o.from) };
      if (o.to && ids.has(o.to)) g.Head = { ID: ids.get(o.to) };
      this.extras(g, o);
      return g;
    }
    // A line's text → a label shape attached to the line
    label(o, lineID, id, find, pic = null) {
      let box;
      try { box = window.Render && Render.lineLabelBox ? Render.lineLabelBox(o, find) : null; } catch (e) { box = null; }
      if (!box) { const r = M.routePoints(o, find), a = alongLine(r, o.labelPosition ?? 0.5); box = { x: a.x - 30, y: a.y - 10, w: 60, h: 20 }; }
      if (o.labelMode === 'path' || o.labelMode === 'leader') this.warn(tr('og.w.lineTexts'));
      const g = { Class: 'ShapedGraphic', ID: id, Bounds: bounds(box.x, box.y, box.w, box.h), Line: { ID: lineID, Position: r4(Math.max(0, Math.min(1, o.labelPosition ?? 0.5))), RotationType: 0 }, Shape: 'Rectangle', Style: { shadow: { Draws: 'NO' }, stroke: { Draws: 'NO' } } };
      this.text(g, { text: o.text, font: o.font, textAlign: 'center', textMode: o.textMode }, !!pic);
      if (pic) { g.ImageID = pic; g.StretchImage = true; g.Style.fill = { Draws: 'NO' }; }
      else { g.FitText = 'YES'; g.Flow = 'Resize'; }
      g.Wrap = 'NO';
      return g;
    }
    // OmniGraffle has no Computed shapes: each one is written as its drawing (Convert to Drawing, js/computed.js),
    // a group named like it, in a copy of the canvas; the document itself is not touched. Lines connected to it keep
    // their route but are not attached. A shape whose script never produced a drawing stays a plain rectangle.
    async expandComputed(c) {
      if (!window.Computed || !c.layers.some(l => l.objects.some(o => o.shape === 'Computed'))) return c;
      await Computed.refresh({ canvases: [c] });
      const groups = [...(c.groups || [])];
      let n = 0, empty = 0;
      const layers = c.layers.map(l => ({ ...l, objects: l.objects.flatMap(o => {
        if (o.shape !== 'Computed') return [o];
        const { parts, group } = Computed.asDrawing(o);
        if (!parts.length) { empty++; return [o]; }
        n++;
        if (group) groups.push(group);
        return parts;
      }) }));
      if (n) this.warn(tr('og.w.computed'), n);
      if (empty) this.warn(tr('og.w.computedEmpty'), empty);
      return { ...c, layers, groups };
    }
    // A Gantt draws its grid, header and column of the names by itself: in the .graffle they become shapes of its group,
    // behind its bars (App.ganttAsShapes)
    expandGantt(c) {
      if (!window.App || !App.ganttAsShapes) return c;
      const hosts = (c.groups || []).filter(g => g && g.layout && g.layout.type === 'gantt');
      if (!hosts.length) return c;
      const layers = c.layers.map(l => ({ ...l, objects: [...l.objects] }));
      for (const g of hosts) {
        const layer = layers.find(l => l.objects.some(o => o.group === g.id)); if (!layer) continue;
        const drawn = App.ganttAsShapes({ ...g, objects: layer.objects.filter(o => o.group === g.id) });
        drawn.forEach(o => { o.group = g.id; });
        const front = drawn.filter(o => o.layoutFront); front.forEach(o => { delete o.layoutFront; });
        layer.objects.splice(layer.objects.findIndex(o => o.group === g.id), 0, ...drawn.filter(o => !front.includes(o)));
        layer.objects.splice(layer.objects.map(o => o.group).lastIndexOf(g.id) + 1, 0, ...front); // the names in the bars, over them
      }
      return { ...c, layers };
    }
    async sheet(c, index) {
      const original = c.layers.flatMap(l => l.objects);
      c = await this.expandComputed(c);
      c = this.expandGantt(c);
      // custom shapes (docs/FORMATO_OGCLONE.md §19): references are written as the shapes and groups they are made of
      { const n = c.layers.reduce((k, l) => k + l.objects.filter(o => o.sagoma).length, 0) + (c.groups || []).filter(g => g.sagoma).length;
        if (n) this.warn(tr('og.w.sagoma'), n); }
      const all = c.layers.flatMap(l => l.objects);
      // the Computed shapes stay findable, so that the lines connected to them keep their route
      const byId = new Map([...original, ...all].map(o => [o.id, o])), find = (id) => byId.get(id);
      const ids = new Map(); let next = 1;
      for (const o of all) ids.set(o.id, next++);
      const groups = new Map((c.groups || []).map(g => [g.id, g]));
      const chain = (gid) => { const out = []; const seen = new Set(); while (gid && groups.has(gid) && !seen.has(gid)) { seen.add(gid); out.unshift(gid); gid = groups.get(gid).parent; } return out; };
      const list = [];
      for (let li = 0; li < c.layers.length; li++) {
        const layer = c.layers[li];
        // back to front, nested into groups; reversed at the end (.graffle lists front to back)
        const top = [], nodes = new Map();
        for (const o of layer.objects) {
          if (o.layoutHidden) continue;
          let gs = [];
          if (o.type === 'line') {
            const lg = this.line(o, ids.get(o.id), ids, find);
            gs.push(lg);
            if (o.text && String(o.text).trim()) {
              // a formula (or Rich text with formulas): its picture, the size of the label's box
              let pic = null;
              if (this.needsPicture(o)) { try { const b = Render.lineLabelBox(o, find); if (b) pic = await this.textImage({ ...o, font: o.font || M.clone(M.defaultShapeStyle().font), type: 'shape', x: 0, y: 0, w: b.w, h: b.h, textAlign: 'center', vAlign: 'middle', textPaddingX: 5, textPaddingY: 2, textFit: 'overflow', wrap: false }); } catch (e) { pic = null; } }
              gs.push(this.label(o, lg.ID, next++, find, pic));
            }
          } else gs.push(await this.shape(o, ids.get(o.id)));
          for (const g of gs) g.Layer = li;
          let into = top;
          for (const gid of chain(o.group)) {
            if (!nodes.has(gid)) { const node = { Class: 'Group', ID: next++, Graphics: [], Layer: li }; const gr = groups.get(gid); if (gr && gr.name) node.Name = String(gr.name); nodes.set(gid, node); into.push(node); }
            into = nodes.get(gid).Graphics;
          }
          into.push(...gs);
        }
        const flip = (arr) => { arr.reverse(); for (const g of arr) if (g.Graphics) flip(g.Graphics); return arr; };
        // a group of a single object is no group in .graffle
        const unwrap = (arr) => arr.map(g => { if (g.Graphics) { g.Graphics = unwrap(g.Graphics); if (g.Graphics.length === 1) return g.Graphics[0]; } return g; });
        list.push(...flip(unwrap(top)));
      }
      // whole pages (576 × 733 pt, as a letter page with .graffle's margins)
      const HP = Math.max(1, +c.pagesX || 1, Math.ceil((+c.width || 576) / 576 - 0.01)), VP = Math.max(1, +c.pagesY || 1, Math.ceil((+c.height || 733) / 733 - 0.01));
      const W = Math.max(+c.width || 0, HP * 576), H = Math.max(+c.height || 0, VP * 733);
      if (c.background && c.background.src) this.warn(tr('og.w.bgImages'));
      // a canvas of pages (.graffle's sizing modes 0 and 1), as in the files it writes: the background covers
      // the pages from 0, 0 and there is no CanvasSize. Mode 2 (the endless canvas) places the background on its own
      // origin: written from here it was not used, and .graffle showed the canvas grey.
      const bg = { Bounds: bounds(0, 0, W, H), Class: 'GraffleShapes.CanvasBackgroundGraphic', ID: 0, Style: { shadow: { Draws: 'NO' }, stroke: { Draws: 'NO' }, fill: c.fill && c.fill.type !== 'none' ? { Color: ogColor(c.fill.color || '#ffffff') } : { Draws: 'NO' } } };
      const grid = c.grid || {};
      const sh = {
        ActiveLayerIndex: 0, AutoAdjust: false, BackgroundGraphic: bg, BaseZoom: 0,
        CanvasOrigin: '{0, 0}', CanvasDimensionsOrigin: '{0, 0}', CanvasSizingMode: c.mode === 'fixed' ? 0 : 1,
        ColumnAlign: 1, ColumnSpacing: 36, DisplayScale: '1.0 pt = 1.0 px', GraphicsList: list,
        GridInfo: { GridSpacing: r4((+grid.major || 72) / Math.max(1, +grid.minor || 1)), MajorGridSpacing: Math.max(1, Math.round(+grid.minor || 1)), ShowsGrid: grid.show ? 'YES' : 'NO', SnapsToGrid: grid.snap ? 'YES' : 'NO', DrawMajorGrid: grid.showMajor === false ? 'NO' : 'YES' },
        HPages: HP, VPages: VP, KeepToScale: false,
        Layers: c.layers.map(l => ({ Artboards: false, Lock: !!l.locked, Name: String(l.name || 'Livello'), Print: l.printable !== false, View: l.visible !== false })),
        LayoutInfo: { Animate: 'NO', circoMinDist: 18, circoSeparation: 0, layoutEngine: 'dot', neatoLineLength: 0.2, neatoSeparation: 0, twopiSeparation: 0 },
        Orientation: 2, PrintOnePage: false, RowAlign: 1, RowSpacing: 36, SheetTitle: String(M.displayName(c.name) || tr('canvas.defaultName', { n: index + 1 })), UniqueID: index + 1, VisibleVoidKey: 1,
      };
      const gv = (c.guides || []).filter(g => g.axis === 'v').map(g => r4(g.pos)), gh = (c.guides || []).filter(g => g.axis === 'h').map(g => r4(g.pos));
      if (gv.length) sh.VerticalGuides = gv;
      if (gh.length) sh.HorizontalGuides = gh;
      if (c.notes) sh.Notes = rtfDoc(c.notes, { family: 'Helvetica', size: 12 }, 'left');
      return sh;
    }
    async run() {
      const d = this.doc, now = new Date().toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' +0000');
      const sheets = [];
      for (let k = 0; k < d.canvases.length; k++) sheets.push(await this.sheet(d.canvases[k], k));
      const m = d.margins || {};
      const root = {
        CreationDate: now, ModificationDate: now, Creator: (d.info && d.info.authors) || '', Modifier: (d.info && d.info.authors) || '',
        FileType: 'zipped', GraphDocumentVersion: 16, GuidesLocked: 'NO', GuidesVisible: 'YES',
        ImageCounter: this.images.length + 1, LinksVisible: 'NO', MagnetsVisible: 'NO', MasterSheets: [], MovementHandleVisible: 'NO',
        NotesVisible: 'NO', OriginVisible: 'NO', PageBreaks: 'NO', ReadOnly: 'NO', SmartAlignmentGuidesActive: 'YES', SmartDistanceGuidesActive: 'YES', UseEntirePage: false,
        PrintInfo: {
          NSBottomMargin: ['float', String(r4(m.bottom ?? 18))], NSLeftMargin: ['float', String(r4(m.left ?? 18))], NSRightMargin: ['float', String(r4(m.right ?? 18))], NSTopMargin: ['float', String(r4(m.top ?? 18))],
          NSPaperSize: ['size', '{612, 792}'],
        },
        Sheets: sheets,
        WindowInfo: { CurrentSheet: 0, ShowInfo: true, ShowRuler: true, Sidebar: true, SidebarWidth: 200 },
      };
      if (this.images.length) { root.ImageList = this.images.map(i => i.name); root.ImageLinkBack = this.images.map(() => ({})); }
      return root;
    }
  }

  // A JPEG of the first area for Finder and Quick Look (preview.jpeg)
  async function previewJPEG(c) {
    try {
      const png = window.Exporter && Exporter.previewPNG ? await Exporter.previewPNG(c) : null;
      if (!png) return null;
      const bmp = await createImageBitmap(new Blob([png], { type: 'image/png' }));
      const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
      const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(bmp, 0, 0); bmp.close && bmp.close();
      const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.85));
      return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
    } catch (e) { return null; }
  }

  // doc → { data (bytes of the .graffle), warnings, preview (JPEG bytes or null) }
  async function write(doc) {
    const w = new Writer(doc);
    const root = await w.run();
    const enc = new TextEncoder();
    const preview = await previewJPEG(doc.canvases[0]);
    const entries = [{ name: 'data.plist', data: enc.encode(plistXML(root)) }];
    for (const im of w.images) entries.push({ name: im.name, data: im.bytes, store: true });
    if (preview) entries.push({ name: 'preview.jpeg', data: preview, store: true });
    const data = await window.OgClone.zipWrite(entries);
    const warnings = [...w.notes].map(([k, n]) => n > 1 ? `${k} (${n})` : k);
    return { data, warnings, preview };
  }

  window.Graffle = { sniff, read, write, unpack, parseXML, parseBinary, plistXML, rtf, rtfDoc, fontFace, psName, gunzip, gzip };
})();
