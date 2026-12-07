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

/* Segmento — import from other formats (Comandi ▸ File ▸ Importa…).
 *
 * One panel, a tab per format, like the Export window: SVG, DXF/DWG, DOT (Graphviz) and Mermaid (flowcharts).
 * Every format becomes a "fragment" (layers of objects and groups, in points, top-left at 0, 0), which goes through
 * the native format and back (OgClone.write/read: defaults and repairs, as for an .graffle file), is previewed,
 * and is then placed in the current area, a new area or a new document, on the current layer, a new layer or the
 * file's own layers. What could only be approximated is listed in the panel and in the report after the import.
 *
 * Libraries (js/vendor, loaded only when a format needs them):
 *   - SVG: none, the browser parses the file and computes transforms and styles (in a sandboxed iframe);
 *   - DXF: dxf 5.3.1 (MIT), window.dxf;
 *   - DWG: libredwg-web 0.9.10 (GPL-3.0, WebAssembly), which turns the DWG into DXF text, then read as DXF;
 *   - DOT: dotparser 1.1.1 (MIT), window.dotParser; the layout is the app's (complex object, Layout);
 *   - Mermaid: a parser of the flowchart syntax only (graph/flowchart), here; the layout is the app's. */
(function () {
  'use strict';
  const M = window.Model;
  const fail = (msg) => { const e = new Error(msg); e.importer = true; return e; };
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const round = (v, d = 2) => { const k = 10 ** d; const r = Math.round((+v || 0) * k) / k; return Object.is(r, -0) ? 0 : r; };

  /* ---------- libraries, loaded on demand ---------- */
  const base = () => new URL('js/vendor/', document.baseURI).href;
  const loading = {};
  function script(file, global) {
    if (window[global]) return Promise.resolve(window[global]);
    return loading[file] || (loading[file] = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = base() + file;
      s.onload = () => window[global] ? res(window[global]) : rej(fail(`la libreria ${file} non si è caricata.`));
      s.onerror = () => { delete loading[file]; rej(fail(`la libreria ${file} non si trova.`)); };
      document.head.append(s);
    }));
  }
  let dwgModule = null;
  async function libredwg() {
    if (!dwgModule) dwgModule = import(base() + 'libredwg/libredwg-web.js').then(m => m.default({ print: () => {}, printErr: () => {} }));
    try { return await dwgModule; } catch (e) { dwgModule = null; throw fail('la libreria DWG (LibreDWG) non si è caricata: ' + e.message); }
  }
  // DWG bytes → DXF text, with LibreDWG.
  async function dwgToDxf(bytes) {
    const mod = await libredwg();
    const inName = 'import.dwg', outName = 'import.dxf';
    try {
      mod.FS.writeFile(inName, bytes);
      const err = mod.dwg_write_dxf(inName, outName);
      if (!mod.FS.analyzePath(outName, false).exists) throw fail(`non si è potuto convertire (errore ${err} di LibreDWG).`);
      return decode(mod.FS.readFile(outName));
    } finally {
      for (const n of [inName, outName]) try { if (mod.FS.analyzePath(n, false).exists) mod.FS.unlink(n); } catch (e) { /* nothing to remove */ }
    }
  }
  // Text of a file: UTF-8, or Windows-1252 for the older DXF files.
  function decode(bytes) {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, ''); }
    catch (e) { return new TextDecoder('windows-1252').decode(bytes); }
  }

  /* ---------- notes: what could only be approximated, with the number of cases ---------- */
  class Notes {
    constructor() { this.m = new Map(); }
    warn(k) { this.m.set(k, (this.m.get(k) || 0) + 1); }
    list() { return [...this.m].map(([k, n]) => n > 1 ? `${k} (${n})` : k); }
  }

  /* ---------- colours, text, objects ---------- */
  let cctx = null, mctx = null;
  // A CSS colour (any syntax) → { hex, a }, or null for none.
  function parseColor(css, alpha = 1) {
    if (!css || /^(none|transparent)$/i.test(String(css).trim())) return null;
    cctx = cctx || document.createElement('canvas').getContext('2d');
    cctx.fillStyle = '#000000'; cctx.fillStyle = String(css);
    const v = cctx.fillStyle; let hex = v, a = 1;
    const m = /^rgba?\(([^)]+)\)$/.exec(v);
    if (m) { const p = m[1].split(/[ ,/]+/).filter(Boolean).map(parseFloat); hex = '#' + p.slice(0, 3).map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join(''); a = p.length > 3 ? p[3] : 1; }
    return { hex, a: Math.max(0, Math.min(1, a * alpha)) };
  }
  const colorString = (c) => !c ? '#000000' : c.a >= 0.999 ? c.hex : `rgba(${parseInt(c.hex.slice(1, 3), 16)},${parseInt(c.hex.slice(3, 5), 16)},${parseInt(c.hex.slice(5, 7), 16)},${round(c.a, 3)})`;
  const cssColor = (css, alpha = 1) => { const c = parseColor(css, alpha); return c ? colorString(c) : null; };
  // Width and height of a text (lines separated by \n) in a font.
  function measure(text, f) {
    mctx = mctx || document.createElement('canvas').getContext('2d');
    mctx.font = `${f.italic ? 'italic ' : ''}${f.bold ? 'bold ' : ''}${f.size}px "${f.family}", Helvetica, Arial, sans-serif`;
    const lines = String(text).split('\n');
    return { w: Math.max(1, ...lines.map(l => mctx.measureText(l).width)), h: lines.length * f.size * 1.2 };
  }
  const font = (extra) => Object.assign({ family: 'Helvetica', size: 12, color: '#000000', bold: false, italic: false, underline: false }, extra);
  const fillNone = () => ({ type: 'none', color: '#ffffff', color2: '#b8c8dc', angle: 90 });
  const solid = (color) => ({ type: 'solid', color, color2: '#b8c8dc', angle: 90 });
  const stroke = (color = '#000000', width = 1, pattern = 'solid', extra = {}) => Object.assign({ type: 'single', color, width: round(width, 3), pattern, join: 'miter', cap: 'butt' }, extra);
  const noStroke = () => ({ type: 'none', color: '#000000', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' });
  function shapeObj(x, y, w, h, extra = {}) {
    return Object.assign(M.defaultShapeStyle(), { id: M.uid(), type: 'shape', shape: 'Rectangle', x: round(x, 3), y: round(y, 3), w: round(Math.max(w, 0.5), 3), h: round(Math.max(h, 0.5), 3), rotation: 0, text: '' }, extra);
  }
  function lineObj(points, extra = {}) {
    return Object.assign(M.defaultLineStyle(), { id: M.uid(), type: 'line', points, from: null, to: null, fromMagnet: null, toMagnet: null, text: '', font: font() }, extra);
  }
  function textObj(x, y, text, f, extra = {}) {
    const m = measure(text, f);
    return Object.assign(M.defaultTextStyle(), { id: M.uid(), type: 'shape', shape: 'Rectangle', isText: true, x: round(x, 3), y: round(y, 3), w: round(m.w + 4, 3), h: round(m.h + 2, 3), rotation: 0, text, font: f, wrap: false, textFit: 'resize', textPadding: 1 }, extra);
  }
  // A closed outline (page points) → a Custom shape in its box.
  function ringShape(ring, extra = {}) {
    const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
    const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(Math.max(...xs) - x, 0.5), h = Math.max(Math.max(...ys) - y, 0.5);
    let pts = ring;
    if (pts.length > 2) { const a = pts[0], z = pts[pts.length - 1]; if (Math.hypot(a[0] - z[0], a[1] - z[1]) < 1e-6) pts = pts.slice(0, -1); }
    pts = simplify(pts, true);
    return shapeObj(x, y, w, h, Object.assign({ shape: 'Custom', closed: true, points: pts.map(p => [round((p[0] - x) / w, 5), round((p[1] - y) / h, 5), 0]) }, extra));
  }
  // Several outlines → one Compound shape (even-odd: the inner rings are holes), through polygon-clipping.
  function ringsShape(rings, extra = {}) {
    rings = rings.filter(r => r.length > 2);
    if (rings.length === 1 || !window.polygonClipping) return rings.length ? ringShape(rings[0], extra) : null;
    let mp = null;
    try { mp = window.polygonClipping.xor(...rings.map(r => [[...r, r[0]]])); } catch (e) { mp = null; }
    if (!mp || !mp.length) return ringShape(rings[0], extra);
    const n = M.normalisePolygons(mp);
    return shapeObj(n.x, n.y, n.w, n.h, Object.assign({ shape: 'Compound', polygons: n.polygons }, extra));
  }
  // Points that lie on the straight line between their neighbours (within 0.15 pt) are dropped.
  function simplify(pts, closed) {
    if (pts.length < 4) return pts;
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const a = out[out.length - 1], p = pts[i], b = pts[i + 1];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
      const d = l ? Math.abs(dx * (a[1] - p[1]) - dy * (a[0] - p[0])) / l : Math.hypot(p[0] - a[0], p[1] - a[1]);
      if (d > 0.15) out.push(p);
    }
    out.push(pts[pts.length - 1]);
    return out.length >= (closed ? 3 : 2) ? out : pts;
  }

  /* ---------- 2D affine matrices [a, b, c, d, e, f] ---------- */
  const I = [1, 0, 0, 1, 0, 0];
  const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const translate = (x, y) => [1, 0, 0, 1, x, y];
  const scaleM = (x, y = x) => [x, 0, 0, y, 0, 0];
  const rotateM = (rad) => [Math.cos(rad), Math.sin(rad), -Math.sin(rad), Math.cos(rad), 0, 0];
  const det = (m) => m[0] * m[3] - m[1] * m[2];
  const meanScale = (m) => Math.sqrt(Math.abs(det(m)));
  // Rotation and uniform/non-uniform scale only (no skew, no mirror): { sx, sy, rad } or null.
  function similar(m) {
    const sx = Math.hypot(m[0], m[1]), sy = Math.hypot(m[2], m[3]);
    if (!(sx > 0 && sy > 0) || det(m) <= 0 || Math.abs(m[0] * m[2] + m[1] * m[3]) > 1e-6 * sx * sy) return null;
    return { sx, sy, rad: Math.atan2(m[1], m[0]) };
  }

  /* ---------- the fragment: { layers: [{ name, visible, objects }], groups, notes, units? } ---------- */
  function newFragment(name) { return { layers: [{ name, visible: true, objects: [] }], groups: [], notes: new Notes() }; }
  // Group housekeeping: groups with fewer than two members dissolve into their parent; with `flatten`, nested groups
  // dissolve into their outermost group, and a group wrapping the whole drawing goes too.
  function tidyGroups(frag, flatten) {
    const all = () => frag.layers.flatMap(l => l.objects);
    const byId = () => new Map(frag.groups.map(g => [g.id, g]));
    const dissolve = (g) => { for (const o of all()) if (o.group === g.id) { if (g.parent) o.group = g.parent; else delete o.group; } for (const h of frag.groups) if (h.parent === g.id) h.parent = g.parent || null; frag.groups = frag.groups.filter(h => h !== g); };
    const members = (g) => all().filter(o => o.group === g.id).length + frag.groups.filter(h => h.parent === g.id).length;
    if (flatten) {
      for (;;) { // a group alone at the top (the whole drawing) is no group
        const tops = frag.groups.filter(g => !g.parent), loose = all().filter(o => !o.group).length;
        if (tops.length === 1 && !loose && !tops[0].layout) dissolve(tops[0]); else break;
      }
      const ids = byId(), top = (gid) => { let g = ids.get(gid); while (g && g.parent && ids.has(g.parent)) g = ids.get(g.parent); return g ? g.id : null; };
      for (const o of all()) if (o.group) o.group = top(o.group);
      frag.groups = frag.groups.filter(g => !g.parent);
    }
    for (let changed = true; changed;) {
      changed = false;
      for (const g of frag.groups) if (!g.layout && members(g) < 2) { dissolve(g); changed = true; break; }
    }
  }
  // Through the native format and back: defaults and repairs. Gives { layers, groups, box, count }.
  async function prepare(frag) {
    const doc = M.newDocument(), c = doc.canvases[0];
    c.layers = frag.layers.map(l => ({ id: M.uid('l'), name: l.name, visible: l.visible !== false, printable: true, locked: false, objects: l.objects }));
    c.groups = frag.groups;
    const res = await window.OgClone.read(await window.OgClone.write(doc));
    const rc = res.doc.canvases[0], objs = rc.layers.flatMap(l => l.objects);
    const find = (id) => objs.find(o => o.id === id) || null;
    return { layers: rc.layers, groups: rc.groups || [], box: M.bbox(objs, find), count: objs.length, notes: frag.notes.list(), units: frag.units || null };
  }
  // Every object (and the complex objects' origins) moved by dx, dy.
  function moveAll(prep, dx, dy) {
    for (const l of prep.layers) for (const o of l.objects) {
      if (o.type === 'line') o.points.forEach(p => { p.x += dx; p.y += dy; });
      else { o.x += dx; o.y += dy; }
      if (o.layoutAt) o.layoutAt = { ...o.layoutAt, x: o.layoutAt.x + dx, y: o.layoutAt.y + dy };
    }
    for (const g of prep.groups) if (g.layout) {
      if (g.layout.origin) g.layout.origin = { x: g.layout.origin.x + dx, y: g.layout.origin.y + dy };
      if (g.layout.center) g.layout.center = { x: g.layout.center.x + dx, y: g.layout.center.y + dy };
    }
  }

  /* =====================================================================================================
   * SVG
   * The file is placed in a hidden, sandboxed iframe (no scripts, no external resources), where the browser computes
   * each element's transform and style. Rectangles, circles and ellipses stay native shapes when their transform is
   * a rotation and a scale; paths become Custom shapes (one closed outline), Compound shapes (several, even-odd) or
   * lines (open: Bézier lines keep their curves). Texts become free texts; images (data: URLs) shapes with a picture.
   * ===================================================================================================== */
  const SVGNS = 'http://www.w3.org/2000/svg';
  const SKIP = new Set(['defs', 'title', 'desc', 'metadata', 'style', 'symbol', 'clipPath', 'mask', 'marker', 'pattern', 'linearGradient', 'radialGradient', 'filter', 'script', 'font', 'font-face', 'view', 'cursor', 'animate', 'animateTransform', 'animateMotion', 'set']);
  const GEOMETRY = new Set(['rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'path']);
  const isLocalRef = (v) => /^\s*#/.test(v || '');
  const isDataImage = (v) => /^\s*data:image\//i.test(v || '');
  const hrefOf = (el) => el.getAttribute('href') || el.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || '';
  // Nothing in the file may run or fetch: scripts, event handlers, external references and CSS imports go.
  function sanitize(root, notes) {
    for (const el of root.querySelectorAll('script, foreignObject, iframe, object, embed, audio, video, canvas, animate, set, animateTransform, animateMotion, handler, listener')) {
      if (el.localName === 'foreignObject') notes.warn('Contenuti HTML incorporati (foreignObject): non importati.');
      el.remove();
    }
    const urls = (s) => s.replace(/@import[^;]*;?/gi, '').replace(/url\(\s*(['"]?)(?!#)[^)]*\)/gi, 'none');
    for (const el of [root, ...root.querySelectorAll('*')]) {
      for (const at of [...el.attributes]) {
        const n = at.name.toLowerCase();
        if (n.startsWith('on')) el.removeAttribute(at.name);
        else if (n === 'href' || n === 'xlink:href') {
          if (isLocalRef(at.value) || (el.localName === 'image' && isDataImage(at.value))) continue;
          if (el.localName === 'image') notes.warn('Immagini collegate a file esterni: non importate.');
          el.removeAttribute(at.name);
        } else if (/url\(/i.test(at.value)) el.setAttribute(at.name, urls(at.value));
      }
      if (el.localName === 'style') el.textContent = urls(el.textContent);
    }
  }
  // <use> → a group with a copy of what it refers to (symbols too), so every element is a real one.
  function expandUses(doc, root, notes) {
    let budget = 20000;
    for (let round = 0; round < 12; round++) {
      const uses = [...root.querySelectorAll('use')];
      if (!uses.length) return;
      for (const u of uses) {
        const id = hrefOf(u).replace(/^\s*#/, ''), target = id && doc.getElementById(id);
        if (!target || target.contains(u) || --budget < 0) { u.remove(); continue; }
        const g = doc.createElementNS(SVGNS, 'g');
        for (const at of [...u.attributes]) if (!/^(x|y|width|height|href|xlink:href)$/i.test(at.name)) g.setAttribute(at.name, at.value);
        const x = parseFloat(u.getAttribute('x')) || 0, y = parseFloat(u.getAttribute('y')) || 0;
        g.setAttribute('transform', `${u.getAttribute('transform') || ''} translate(${x} ${y})`);
        if (target.localName === 'symbol') { for (const k of target.childNodes) g.append(k.cloneNode(true)); if (target.getAttribute('viewBox')) notes.warn('Simboli con viewBox: inseriti senza adattarli al riquadro del riferimento.'); }
        else { const k = target.cloneNode(true); k.removeAttribute('id'); g.append(k); }
        u.replaceWith(g);
      }
    }
  }
  // Size of the SVG in CSS px (width/height with their units, else the viewBox).
  function svgSize(el) {
    const vb = (el.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(parseFloat);
    const hasVB = vb.length === 4 && vb.every(Number.isFinite) && vb[2] > 0 && vb[3] > 0;
    const len = (v) => {
      const m = /^\s*([-+]?[\d.]+(?:e[-+]?\d+)?)\s*(px|pt|pc|mm|cm|in|em|ex|%)?\s*$/i.exec(v || ''); if (!m) return null;
      const n = parseFloat(m[1]), u = (m[2] || 'px').toLowerCase();
      return u === '%' ? null : n * ({ px: 1, pt: 4 / 3, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96, em: 16, ex: 8 }[u]);
    };
    let w = len(el.getAttribute('width')), h = len(el.getAttribute('height'));
    if (!w && !h) { w = hasVB ? vb[2] : 300; h = hasVB ? vb[3] : 150; }
    else if (!w) w = hasVB ? h * vb[2] / vb[3] : h;
    else if (!h) h = hasVB ? w * vb[3] / vb[2] : w;
    return { w, h, physical: /\d\s*(mm|cm|in|pt|pc)\s*$/i.test(el.getAttribute('width') || '') };
  }
  async function sandbox() {
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-same-origin'); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
    f.style.cssText = 'position:fixed;left:-30000px;top:0;width:2000px;height:2000px;border:0;visibility:hidden;pointer-events:none;';
    f.srcdoc = '<!DOCTYPE html><html><head><style>html,body{margin:0;padding:0}</style></head><body></body></html>';
    const loaded = new Promise(r => { f.onload = r; });
    document.body.append(f); await loaded;
    return f;
  }
  const dashPattern = (dash, width) => {
    const v = String(dash || '').split(/[\s,]+/).map(parseFloat).filter(n => n > 0);
    if (!v.length) return 'solid';
    if (v.length >= 4) return 'dashdot';
    return v[0] <= Math.max(1.5, width * 1.5) ? 'dot' : v[0] >= 12 ? 'longdash' : 'dash';
  };
  async function fromSVG(text, opt, title, page) {
    const frag = newFragment(title), notes = frag.notes;
    const parsed = new DOMParser().parseFromString(text, 'image/svg+xml');
    const src = parsed.documentElement;
    if (parsed.getElementsByTagName('parsererror').length || !src || src.localName !== 'svg') throw fail('non è un file SVG leggibile.');
    sanitize(src, notes); expandUses(parsed, src, notes);
    const size = svgSize(src);
    const k = opt.scale === 'fit' ? Math.min((page.w - 72) / size.w, (page.h - 72) / size.h) : opt.scale === 'real' ? 0.75 : 1;
    const frame = await sandbox();
    try {
      const fdoc = frame.contentDocument, win = frame.contentWindow;
      const root = fdoc.importNode(src, true);
      root.setAttribute('width', size.w); root.setAttribute('height', size.h);
      root.style.display = 'block';
      fdoc.body.append(root);
      const rr = root.getBoundingClientRect();
      const base = mul(scaleM(k), translate(-rr.left, -rr.top));
      const ctm = (el) => { const s = el.getScreenCTM(); return s ? mul(base, [s.a, s.b, s.c, s.d, s.e, s.f]) : base; };
      const byId = (id) => fdoc.getElementById(id);
      let count = 0, layerIdx = 0;
      const sink = () => frag.layers[layerIdx].objects;
      const put = (o, group) => { if (!o) return; if (group) o.group = group; sink().push(o); count++; };
      const limit = 20000;

      const paint = (cs, opacity, m) => {
        const out = {};
        const f = cs.fill, fo = (parseFloat(cs.fillOpacity) || (cs.fillOpacity === '0' ? 0 : 1)) * opacity;
        const ref = /url\(\s*["']?#([^"')]+)["']?\s*\)/.exec(f);
        if (ref) {
          const g = byId(ref[1]);
          const stops = [];
          for (let e = g, guard = 0; e && guard < 8 && !stops.length; guard++) {
            for (const s of e.querySelectorAll ? e.querySelectorAll('stop') : []) { const scs = win.getComputedStyle(s); stops.push(parseColor(scs.stopColor, (parseFloat(scs.stopOpacity) || (scs.stopOpacity === '0' ? 0 : 1)) * fo)); }
            const h = e.getAttribute && hrefOf(e); e = h ? byId(h.replace(/^#/, '')) : null;
          }
          if (g && (g.localName === 'linearGradient' || g.localName === 'radialGradient') && stops.length) {
            const a = stops[0], z = stops[stops.length - 1];
            let angle = 0;
            if (g.localName === 'linearGradient') {
              const n = (k2, d) => { const v = g.getAttribute(k2); return v == null ? d : /%$/.test(v) ? parseFloat(v) / 100 : parseFloat(v); };
              const v = apply([m[0], m[1], m[2], m[3], 0, 0], n('x2', 1) - n('x1', 0), n('y2', 0) - n('y1', 0));
              angle = Math.round(Math.atan2(v[1], v[0]) * 180 / Math.PI + 360) % 360;
            }
            out.fill = { type: g.localName === 'linearGradient' ? 'linear' : 'radial', color: colorString(a), color2: colorString(z), angle };
            if (stops.length > 2) notes.warn('Sfumature con più di due colori: restano il primo e l\'ultimo.');
          } else {
            out.fill = solid('#c0c0c0');
            notes.warn('Riempimenti a motivo (pattern) o non trovati: diventati grigi.');
          }
        } else {
          const c = parseColor(f, fo);
          out.fill = c && c.a > 0 ? solid(colorString(c)) : fillNone();
        }
        const sc = parseColor(cs.stroke, (parseFloat(cs.strokeOpacity) || (cs.strokeOpacity === '0' ? 0 : 1)) * opacity);
        const sw = (parseFloat(cs.strokeWidth) || 0) * meanScale(m);
        if (sc && sc.a > 0 && sw > 0) {
          if (/url\(/.test(cs.stroke)) notes.warn('Contorni sfumati: diventati di un colore.');
          out.stroke = stroke(colorString(sc), sw, dashPattern(cs.strokeDasharray, sw), { join: ['round', 'bevel'].includes(cs.strokeLinejoin) ? cs.strokeLinejoin : 'miter', cap: ['round', 'square'].includes(cs.strokeLinecap) ? cs.strokeLinecap : 'butt' });
        } else out.stroke = noStroke();
        return out;
      };
      // Segments (Exporter.parsePath: absolute M, L, C, Z) of a geometry element, in its own coordinates.
      const pathOf = (el) => {
        const t = el.localName, n = (a) => { try { return el[a].baseVal.value; } catch (e) { return parseFloat(el.getAttribute(a)) || 0; } };
        if (t === 'path') return el.getAttribute('d') || '';
        if (t === 'line') return `M${n('x1')} ${n('y1')} L${n('x2')} ${n('y2')}`;
        if (t === 'polyline' || t === 'polygon') { const p = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(parseFloat); let d = ''; for (let i = 0; i + 1 < p.length; i += 2) d += (i ? 'L' : 'M') + p[i] + ' ' + p[i + 1] + ' '; return d + (t === 'polygon' && d ? 'Z' : ''); }
        if (t === 'rect') {
          const x = n('x'), y = n('y'), w = n('width'), h = n('height'); let rx = n('rx'), ry = n('ry');
          if (!el.hasAttribute('rx')) rx = ry; if (!el.hasAttribute('ry')) ry = rx; rx = Math.min(rx, w / 2); ry = Math.min(ry, h / 2);
          return rx > 0 ? `M${x + rx} ${y} H${x + w - rx} A${rx} ${ry} 0 0 1 ${x + w} ${y + ry} V${y + h - ry} A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h} H${x + rx} A${rx} ${ry} 0 0 1 ${x} ${y + h - ry} V${y + ry} A${rx} ${ry} 0 0 1 ${x + rx} ${y} Z` : `M${x} ${y} H${x + w} V${y + h} H${x} Z`;
        }
        const cx = n('cx'), cy = n('cy'), rx = t === 'circle' ? n('r') : n('rx'), ry = t === 'circle' ? n('r') : n('ry');
        return `M${cx - rx} ${cy} A${rx} ${ry} 0 1 1 ${cx + rx} ${cy} A${rx} ${ry} 0 1 1 ${cx - rx} ${cy} Z`;
      };
      const geometry = (el, cs, m, opacity, group) => {
        const t = el.localName, st = paint(cs, opacity, m), sim = similar(m);
        const n = (a) => { try { return el[a].baseVal.value; } catch (e) { return 0; } };
        // native shapes
        if ((t === 'rect' || t === 'circle' || t === 'ellipse') && sim) {
          let cx, cy, w, h, extra = {};
          if (t === 'rect') { w = n('width'); h = n('height'); cx = n('x') + w / 2; cy = n('y') + h / 2; const rx = el.hasAttribute('rx') ? n('rx') : n('ry'); if (rx > 0) extra.radius = round(Math.min(rx * sim.sx, w * sim.sx / 2, h * sim.sy / 2), 2); }
          else { const rx = t === 'circle' ? n('r') : n('rx'), ry = t === 'circle' ? n('r') : n('ry'); w = 2 * rx; h = 2 * ry; cx = n('cx'); cy = n('cy'); extra.shape = 'Circle'; }
          if (!(w > 0 && h > 0)) return;
          const c = apply(m, cx, cy), W = w * sim.sx, H = h * sim.sy;
          put(shapeObj(c[0] - W / 2, c[1] - H / 2, W, H, Object.assign({ fill: st.fill, stroke: st.stroke, rotation: round(sim.rad * 180 / Math.PI, 3) }, extra)), group);
          return;
        }
        const segs = window.Exporter.parsePath(pathOf(el));
        const subs = []; let cur = null;
        for (const s of segs) {
          if (s.op === 'M') { cur = { start: apply(m, s.p[0], s.p[1]), segs: [], closed: false }; subs.push(cur); continue; }
          if (!cur) continue;
          if (s.op === 'Z') { cur.closed = true; const at = cur.segs.length ? cur.segs[cur.segs.length - 1].end : cur.start; cur = { start: at, segs: [], closed: false }; subs.push(cur); continue; }
          if (s.op === 'L') cur.segs.push({ end: apply(m, s.p[0], s.p[1]) });
          else if (s.op === 'C') cur.segs.push({ c1: apply(m, s.p[0], s.p[1]), c2: apply(m, s.p[2], s.p[3]), end: apply(m, s.p[4], s.p[5]) });
        }
        const paths = subs.filter(s => s.segs.length);
        if (!paths.length) return;
        const filled = st.fill.type !== 'none';
        const ringOf = (s) => {
          const r = [s.start]; let p = s.start;
          for (const g of s.segs) {
            if (g.c1) { const L = Math.hypot(g.c1[0] - p[0], g.c1[1] - p[1]) + Math.hypot(g.c2[0] - g.c1[0], g.c2[1] - g.c1[1]) + Math.hypot(g.end[0] - g.c2[0], g.end[1] - g.c2[1]); const k2 = Math.max(4, Math.min(32, Math.ceil(L / 3))); for (let i = 1; i <= k2; i++) { const q = M.cubicAt({ p0: { x: p[0], y: p[1] }, c1: { x: g.c1[0], y: g.c1[1] }, c2: { x: g.c2[0], y: g.c2[1] }, p3: { x: g.end[0], y: g.end[1] } }, i / k2); r.push([q.x, q.y]); } }
            else r.push(g.end);
            p = g.end;
          }
          return r;
        };
        const lineOf = (s) => {
          const pts = [{ x: s.start[0], y: s.start[1] }], curved = s.segs.some(g => g.c1);
          s.segs.forEach(g => pts.push({ x: g.end[0], y: g.end[1] }));
          const o = lineObj(pts.map(p => ({ x: round(p.x, 3), y: round(p.y, 3) })), { stroke: st.stroke.type === 'none' ? stroke('#000000', 1) : st.stroke, lineType: curved ? 'bezier' : 'straight' });
          if (curved) {
            o.points.forEach((p, i) => { p.h = { ix: 0, iy: 0, ox: 0, oy: 0 }; });
            s.segs.forEach((g, i) => {
              if (!g.c1) return; const a = o.points[i], b = o.points[i + 1];
              a.h.ox = round(g.c1[0] - a.x, 3); a.h.oy = round(g.c1[1] - a.y, 3); b.h.ix = round(g.c2[0] - b.x, 3); b.h.iy = round(g.c2[1] - b.y, 3);
            });
          }
          if (cs.markerEnd && cs.markerEnd !== 'none') { o.head = 'filledArrow'; notes.warn('Marcatori (marker) alle estremità: diventati punte di freccia piene.'); }
          if (cs.markerStart && cs.markerStart !== 'none') { o.tail = 'filledArrow'; notes.warn('Marcatori (marker) alle estremità: diventati punte di freccia piene.'); }
          if (st.stroke.type === 'none') o.stroke.type = 'none';
          return o;
        };
        const fillable = paths.map(s => s.closed || filled);
        if (paths.length === 1) { put(fillable[0] ? ringShape(ringOf(paths[0]), { fill: st.fill, stroke: st.stroke }) : lineOf(paths[0]), group); return; }
        if (fillable.every(Boolean)) {
          if (cs.fillRule !== 'evenodd') notes.warn('Tracciati composti con regola di riempimento nonzero: i fori seguono la regola pari-dispari.');
          put(ringsShape(paths.map(ringOf), { fill: st.fill, stroke: st.stroke }), group); return;
        }
        const gid = M.uid('g'); frag.groups.push({ id: gid, parent: group || null, name: el.id || 'Tracciato' });
        paths.forEach((s, i) => put(fillable[i] ? ringShape(ringOf(s), { fill: st.fill, stroke: st.stroke }) : lineOf(s), gid));
      };
      const textEl = (el, cs, m, opacity, group) => {
        // lines: a tspan with its own y or dy (or x) starts a new line
        const lines = [''];
        const read = (node) => { for (const k of node.childNodes) { if (k.nodeType === 3) lines[lines.length - 1] += k.nodeValue; else if (k.localName === 'tspan') { if ((k.hasAttribute('y') || k.hasAttribute('dy') || k.hasAttribute('x')) && lines[lines.length - 1].trim()) lines.push(''); read(k); } } };
        read(el);
        const str = lines.map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
        if (!str.trim()) return;
        let bb; try { bb = el.getBBox(); } catch (e) { bb = null; }
        if (!bb) return;
        const sim = similar(m) || { sx: meanScale(m), sy: meanScale(m), rad: 0 };
        if (!similar(m)) notes.warn('Testi deformati (inclinati o specchiati): importati diritti.');
        const size = Math.max(1, (parseFloat(cs.fontSize) || 16) * sim.sy);
        const fam = (cs.fontFamily || 'Helvetica').split(',')[0].replace(/["']/g, '').trim() || 'Helvetica';
        const fc = parseColor(cs.fill, (parseFloat(cs.fillOpacity) || 1) * opacity);
        const f = font({ family: fam, size: round(size, 2), color: fc ? colorString(fc) : '#000000', bold: /bold|[6-9]00/.test(cs.fontWeight), italic: /italic|oblique/.test(cs.fontStyle), underline: /underline/.test(cs.textDecorationLine || cs.textDecoration || '') });
        const anchor = cs.textAnchor === 'middle' ? 'center' : cs.textAnchor === 'end' ? 'right' : 'left';
        const meas = measure(str, f), W = Math.max(bb.width * sim.sx, meas.w) + 4, H = Math.max(bb.height * sim.sy, meas.h) + 2;
        const c = apply(m, bb.x + bb.width / 2, bb.y + bb.height / 2);
        const o = textObj(c[0] - W / 2, c[1] - H / 2, str, f, { textAlign: anchor, rotation: round(sim.rad * 180 / Math.PI, 3) });
        o.w = round(W, 3); o.h = round(H, 3);
        if (el.querySelector('textPath')) notes.warn('Testi lungo un tracciato: importati diritti.');
        put(o, group);
      };
      const imageEl = async (el, cs, m, opacity, group) => {
        const href = hrefOf(el);
        if (!isDataImage(href)) return;
        let bb; try { bb = el.getBBox(); } catch (e) { return; }
        const sim = similar(m) || { sx: meanScale(m), sy: meanScale(m), rad: 0 };
        const c = apply(m, bb.x + bb.width / 2, bb.y + bb.height / 2), W = bb.width * sim.sx, H = bb.height * sim.sy;
        let nw = bb.width, nh = bb.height;
        try { const im = new Image(); im.src = href; await im.decode(); nw = im.naturalWidth || nw; nh = im.naturalHeight || nh; } catch (e) { notes.warn('Immagini che il browser non legge: importate come riquadri vuoti.'); }
        const par = el.getAttribute('preserveAspectRatio') || '';
        if (!/none/.test(par) && Math.abs(nw / nh - W / H) > 0.02) notes.warn('Immagini con proporzioni conservate (preserveAspectRatio): stirate sul loro riquadro.');
        put(shapeObj(c[0] - W / 2, c[1] - H / 2, W, H, { fill: fillNone(), stroke: noStroke(), rotation: round(sim.rad * 180 / Math.PI, 3), image: { src: href, nw, nh, placement: 'stretch', opacity: round(opacity, 3), scale: 1 } }), group);
      };
      const walk = async (el, group, opacity, depth) => {
        for (const child of [...el.children]) {
          if (count >= limit) { notes.warn(`Disegno molto grande: importati solo i primi ${limit} oggetti.`); return; }
          const t = child.localName;
          if (SKIP.has(t) || child.namespaceURI !== SVGNS) continue;
          const cs = win.getComputedStyle(child);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;
          const op = opacity * (parseFloat(cs.opacity) >= 0 ? parseFloat(cs.opacity) : 1);
          if ((cs.clipPath && cs.clipPath !== 'none') || child.hasAttribute('clip-path')) notes.warn('Ritagli (clip-path): ignorati, il contenuto resta intero.');
          if ((cs.mask && cs.mask !== 'none') || child.hasAttribute('mask')) notes.warn('Maschere: ignorate.');
          if ((cs.filter && cs.filter !== 'none') || child.hasAttribute('filter')) notes.warn('Filtri (ombre, sfocature…): ignorati.');
          if (t === 'g' || t === 'svg' || t === 'a' || t === 'switch') {
            const isLayer = depth === 0 && t === 'g' && child.getAttributeNS('http://www.inkscape.org/namespaces/inkscape', 'groupmode') === 'layer';
            if (isLayer && opt.layer !== 'file') { await walk(child, group, op, depth + 1); continue; } // a layer of Inkscape is no group
            if (isLayer) {
              const name = child.getAttributeNS('http://www.inkscape.org/namespaces/inkscape', 'label') || child.id || `Livello ${frag.layers.length}`;
              if (frag.layers[0].objects.length || frag.layers.length > 1) frag.layers.push({ name, visible: true, objects: [] }); else frag.layers[0].name = name;
              layerIdx = frag.layers.length - 1;
              await walk(child, null, op, depth + 1);
              continue;
            }
            const gid = M.uid('g');
            frag.groups.push({ id: gid, parent: group || null, name: child.getAttributeNS('http://www.inkscape.org/namespaces/inkscape', 'label') || child.id || (t === 'a' ? 'Collegamento' : 'Gruppo') });
            await walk(child, gid, op, depth + 1);
            continue;
          }
          const m = ctm(child);
          if (GEOMETRY.has(t)) geometry(child, cs, m, op, group);
          else if (t === 'text') textEl(child, cs, m, op, group);
          else if (t === 'image') await imageEl(child, cs, m, op, group);
          else notes.warn(`Elementi <${t}>: non importati.`);
        }
      };
      await walk(root, null, 1, 0);
      frag.layers = frag.layers.filter((l, i) => l.objects.length || i === 0);
    } finally { frame.remove(); }
    tidyGroups(frag, opt.flatten !== false);
    frag.size = { w: size.w * k, h: size.h * k };
    return frag;
  }

  /* =====================================================================================================
   * DXF (and DWG, turned into DXF by LibreDWG)
   * The dxf library parses the file; what lies between the entities and the drawing is here: the view (Model Space or
   * a layout of Paper Space, found through the BLOCK_RECORD table), blocks as groups (INSERT, with their transform),
   * dimensions (their anonymous block), hatches (their boundary), texts, colours (ACI), line types and layers.
   * Curves (arcs, ellipses, splines, bulges) are turned into points by the library (toPolylines).
   * ===================================================================================================== */
  const UNIT_PT = { mm: 72 / 25.4, cm: 72 / 2.54, m: 7200 / 2.54, in: 72, ft: 864 };
  const UNIT_LABEL = { mm: 'millimetri', cm: 'centimetri', m: 'metri', in: 'pollici', ft: 'piedi' };
  const INSUNITS = { 1: 'in', 2: 'ft', 4: 'mm', 5: 'cm', 6: 'm' };
  // What the dxf library leaves out: the block record of each layout and the view height of the viewports.
  function scanDXF(text) {
    const lines = text.split(/\r?\n/), rec = {}, vp = {};
    let cur = null;
    for (let i = 0; i + 1 < lines.length; i += 2) {
      const code = parseInt(lines[i], 10), val = lines[i + 1].trim();
      if (code === 0) { cur = val === 'BLOCK_RECORD' ? { t: 'rec' } : val === 'VIEWPORT' ? { t: 'vp' } : null; continue; }
      if (!cur) continue;
      if (code === 5) cur.h = val;
      if (cur.t === 'rec' && code === 2 && cur.h) rec[cur.h] = val;
      if (cur.t === 'vp' && code === 45 && cur.h) vp[cur.h] = parseFloat(val);
    }
    return { rec, vp };
  }
  // The file once parsed: { parsed, raw, views, unit }.
  async function readDXF(text) {
    if (/^AutoCAD Binary DXF/.test(text)) throw fail('è un DXF binario: salvalo come DXF di testo (ASCII) e riprova.');
    if (!/\bSECTION\b/.test(text.slice(0, 20000)) || !/\bEOF\b/.test(text.slice(-200))) throw fail('non è un file DXF leggibile.');
    const lib = await script('dxf.js', 'dxf');
    let parsed;
    try { parsed = lib.parseString(text); } catch (e) { throw fail('non è un file DXF leggibile: ' + e.message); }
    const raw = scanDXF(text);
    const views = [{ id: 'model', name: 'Model Space' }];
    const lay = ((parsed.objects && parsed.objects.layouts) || []).filter(l => l.name && !/^model$/i.test(l.name)).sort((a, b) => (a.tabOrder || 0) - (b.tabOrder || 0));
    for (const l of lay) views.push({ id: 'layout:' + l.name, name: l.name, block: raw.rec[l.tableRecord] || null });
    if (views.length === 1 && parsed.entities.some(e => e.paperSpace)) views.push({ id: 'layout:Paper Space', name: 'Paper Space', block: '*Paper_Space' });
    const hdr = parsed.header || {};
    const unit = INSUNITS[hdr.insUnits] || (hdr.measurement === 0 ? 'in' : 'mm');
    return { parsed, raw, views, unit };
  }
  const LTYPE = (name) => {
    const n = String(name || '').toUpperCase();
    if (!n || /^(CONTINUOUS|BYLAYER|BYBLOCK)$/.test(n)) return 'solid';
    if (/CENTER|DASHDOT|PHANTOM|BORDER|DIVIDE|CHAIN|ACAD_ISO0[4-9]|ACAD_ISO1[0-5]/.test(n)) return 'dashdot';
    if (/DOT/.test(n)) return 'dot';
    if (/HIDDEN|DASH|ACAD_ISO0[23]/.test(n)) return 'dash';
    return 'dash';
  };
  function fromDXF(dx, opt, title, page) {
    const frag = newFragment(title), notes = frag.notes, P = dx.parsed, lib = window.dxf;
    const layersT = P.tables && P.tables.layers || {};
    const blocks = new Map((P.blocks || []).map(b => [b.name, b]));
    const view = dx.views.find(v => v.id === opt.view) || dx.views[0];
    const aci = (n) => { const c = lib.colors[Math.abs(n)]; if (!c || Math.abs(n) === 7) return '#000000'; return '#' + c.map(x => x.toString(16).padStart(2, '0')).join(''); };
    const layerOf = (name) => layersT[name] || null;
    const off = (name) => { const L = layerOf(name); return !!L && ((L.colorNumber < 0) || (L.flags & 1)); };
    const prims = [];
    // entities of a block drawn on layer 0 take the layer (and so the colour and line type) of the INSERT
    const styleOf = (e, inh) => {
      const lname = (String(e.layer || '0') === '0' && inh) ? inh.layer : (e.layer || '0');
      const L = layerOf(lname);
      let n = e.colorNumber;
      if (n === undefined || n === 256) n = L ? L.colorNumber : 7;
      if (n === 0) n = inh ? inh.colorN : 7;
      let lt = e.lineTypeName;
      if (!lt || /^bylayer$/i.test(lt)) lt = L ? L.lineTypeName : '';
      if (/^byblock$/i.test(lt || '')) lt = inh ? inh.lt : '';
      let lw = L && parseInt(L.lineWeightEnum, 10);
      const width = lw > 0 ? Math.max(0.25, lw / 100 * UNIT_PT.mm) : 0.75;
      return { colorN: n, color: aci(n || 7), pattern: LTYPE(lt), lt, width, layer: lname };
    };
    const polyOf = (e) => { try { const r = lib.toPolylines({ entities: [JSON.parse(JSON.stringify(e))], blocks: [], tables: { layers: {} } }); return r.polylines[0] ? r.polylines[0].vertices : []; } catch (err) { return []; } };
    const add = (p) => { prims.push(p); };
    const arcPts = (cx, cy, r, a0, a1, ccw) => { // angles in radians
      if (!ccw) { [a0, a1] = [-a0, -a1]; }
      let sweep = ccw ? a1 - a0 : a0 - a1; while (sweep <= 0) sweep += Math.PI * 2;
      const n = Math.max(8, Math.ceil(sweep / (Math.PI / 24))), out = [];
      for (let i = 0; i <= n; i++) { const a = ccw ? a0 + sweep * i / n : a0 - sweep * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
      return out;
    };
    const mtext = (s) => String(s || '')
      .replace(/\\P/g, '\n').replace(/\\~/g, ' ').replace(/\\S([^;^#/]*)[\^#/]([^;]*);/g, '$1/$2')
      .replace(/\\[ACcFfHhLlOoKkQTWp][^;\\{}]*;?/g, '').replace(/\\[LlOoKk]/g, '').replace(/[{}]/g, '').replace(/\\\\/g, '\\');
    const special = (s) => String(s || '').replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').replace(/%%[uUoOkK]/g, '').replace(/%%%/g, '%');
    let depth = 0;
    const counts = { dims: 0, hatch: 0, texts: 0 };
    // One entity, with the transform of the blocks it is in; `group` the group of the INSERT it belongs to.
    const entity = (e, m, inh, group) => {
      if (!e || !e.type) return;
      if (off(e.layer) && opt.layer !== 'file') { notes.warn('Entità su livelli spenti o congelati: non importate.'); return; }
      const st = styleOf(e, inh), base = { st, group };
      const T = e.type;
      if (T === 'INSERT') {
        const b = blocks.get(e.block); if (!b) { notes.warn('Blocchi mancanti nel file: riferimenti ignorati.'); return; }
        if (depth > 16) { notes.warn('Blocchi annidati troppo in profondità: ignorati.'); return; }
        const cols = Math.max(1, e.columnCount || 1), rows = Math.max(1, e.rowCount || 1);
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const ins = mul(translate((e.x || 0) + c * (e.columnSpacing || 0), (e.y || 0) + r * (e.rowSpacing || 0)), mul(rotateM((e.rotation || 0) * Math.PI / 180), mul(scaleM(e.scaleX || 1, e.scaleY || 1), translate(-(b.x || 0), -(b.y || 0)))));
          let gid = group;
          if (opt.blocks !== false) { gid = M.uid('g'); frag.groups.push({ id: gid, parent: group || null, name: /^\*/.test(b.name) ? 'Blocco' : b.name }); }
          depth++; for (const k of b.entities || []) entity(k, mul(m, ins), st, gid); depth--;
        }
        return;
      }
      if (T === 'ATTDEF') return; // the definitions of a block's attributes: their values come with ATTRIB
      if (T === 'DIMENSION') {
        if (opt.dims === false) { counts.dims++; return; }
        const b = blocks.get(e.block);
        if (!b) { notes.warn('Quote senza il loro disegno (blocco *D): non importate.'); return; }
        const gid = M.uid('g'); frag.groups.push({ id: gid, parent: group || null, name: 'Quota' });
        depth++; for (const k of b.entities || []) entity(k, m, st, gid); depth--;
        return;
      }
      if (T === 'TEXT' || T === 'MTEXT' || T === 'ATTRIB') {
        if (opt.texts === false) { counts.texts++; return; }
        let str, x, y, h, rot, ha = 'left', va = 'baseline';
        if (T === 'MTEXT') {
          str = special(mtext(e.string)); x = e.x; y = e.y; h = e.nominalTextHeight || 2.5;
          rot = e.xAxisX !== undefined && (e.xAxisX || e.xAxisY) ? Math.atan2(e.xAxisY || 0, e.xAxisX) : (e.rotation || 0) * Math.PI / 180;
          const ap = e.attachmentPoint || 1;
          ha = ['left', 'center', 'right'][(ap - 1) % 3]; va = ['top', 'middle', 'bottom'][Math.floor((ap - 1) / 3)];
        } else {
          const t = T === 'ATTRIB' ? Object.assign({}, e, e.text || {}) : e;
          if (T === 'ATTRIB' && (e.attributeFlags & 1)) return; // invisible attribute
          str = special(t.string); h = t.textHeight || 2.5; rot = (t.rotation || 0) * Math.PI / 180;
          const hA = t.hAlign || 0, vA = t.vAlign || 0, aligned = (hA || vA) && (t.x2 || t.y2);
          x = aligned ? t.x2 : t.x; y = aligned ? t.y2 : t.y;
          ha = hA === 1 || hA === 4 ? 'center' : hA === 2 ? 'right' : 'left';
          va = vA === 3 ? 'top' : vA === 2 ? 'middle' : vA === 1 ? 'bottom' : hA === 4 ? 'middle' : 'baseline';
        }
        if (!String(str).trim()) return;
        const p = apply(m, x || 0, y || 0), d = apply([m[0], m[1], m[2], m[3], 0, 0], Math.cos(rot), Math.sin(rot));
        add({ ...base, t: 'text', x: p[0], y: p[1], h: h * meanScale(m), rot: Math.atan2(d[1], d[0]), str, ha, va });
        return;
      }
      if (T === 'HATCH') {
        if (opt.hatch === false) { counts.hatch++; return; }
        const rings = [];
        for (const loop of (e.boundary && e.boundary.loops) || []) {
          const pts = [];
          for (const g of loop.entities || []) {
            if (g.type === 'POLYLINE') pts.push(...polyOf({ type: 'LWPOLYLINE', vertices: (g.points || []).map(q => ({ x: q.x, y: q.y, bulge: q.bulge || 0 })), closed: true }));
            else if (g.type === 'LINE') pts.push([g.start.x, g.start.y], [g.end.x, g.end.y]);
            else if (g.type === 'ARC') pts.push(...arcPts(g.center.x, g.center.y, g.radius, g.startAngle * Math.PI / 180, g.endAngle * Math.PI / 180, g.counterClockWise));
            else if (g.type === 'ELLIPSE' && g.major) {
              const rx = Math.hypot(g.major.x, g.major.y), ry = rx * (g.minor || 1), r0 = Math.atan2(g.major.y, g.major.x);
              arcPts(0, 0, 1, g.startAngle * Math.PI / 180, g.endAngle * Math.PI / 180, g.counterClockWise).forEach(([u, v]) => pts.push([g.center.x + rx * u * Math.cos(r0) - ry * v * Math.sin(r0), g.center.y + rx * u * Math.sin(r0) + ry * v * Math.cos(r0)]));
            } else if (g.type === 'SPLINE') { notes.warn('Contorni di tratteggio a spline: approssimati con i punti di controllo.'); ((g.controlPoints && g.controlPoints.points) || []).forEach(q => pts.push([q.x, q.y])); }
          }
          if (pts.length > 2) rings.push(pts.map(q => apply(m, q[0], q[1])));
        }
        if (!rings.length) { notes.warn('Tratteggi senza contorno leggibile: non importati.'); return; }
        const pattern = e.fillType !== 'SOLID';
        if (pattern) notes.warn('Tratteggi a motivo: resi come riempimento semitrasparente del loro colore.');
        add({ ...base, t: 'rings', rings, alpha: pattern ? 0.25 : 1 });
        return;
      }
      if (T === 'SOLID' || T === '3DFACE') {
        const c = (e.corners || e.vertices || []).map(q => [q.x, q.y]);
        if (c.length < 3) return;
        const ring = T === 'SOLID' && c.length === 4 ? [c[0], c[1], c[3], c[2]] : c;
        add({ ...base, t: 'rings', rings: [ring.map(q => apply(m, q[0], q[1]))], alpha: T === 'SOLID' ? 1 : 0, outline: T === '3DFACE' });
        return;
      }
      if (T === 'VIEWPORT') {
        if (!view || view.id === 'model' || e.id === 1 || !(e.width > 0 && e.height > 0)) return;
        const cx = e.center.x, cy = e.center.y, w = e.width, h = e.height;
        const frame = [[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2]];
        add({ ...base, st: { ...st, color: '#8e8e93', pattern: 'solid', width: 0.5 }, t: 'poly', pts: frame.map(q => apply(m, q[0], q[1])), closed: true });
        const vh = dx.raw.vp[e.handle];
        if (vh > 0 && e.centerDCS) {
          const s = h / vh, vm = mul(m, mul(translate(cx, cy), mul(scaleM(s), translate(-e.centerDCS.x, -e.centerDCS.y))));
          const gid = M.uid('g'); frag.groups.push({ id: gid, parent: group || null, name: 'Finestra su Model Space' });
          notes.warn('Finestre di Paper Space: il contenuto di Model Space è inserito in scala, senza ritagliarlo sul bordo della finestra.');
          const x0 = e.centerDCS.x - w / 2 / s, x1 = e.centerDCS.x + w / 2 / s, y0 = e.centerDCS.y - h / 2 / s, y1 = e.centerDCS.y + h / 2 / s;
          const before = prims.length;
          depth++; for (const k of P.entities.filter(q => !q.paperSpace)) entity(k, vm, null, gid); depth--;
          // what lies wholly outside the window is dropped
          const inv = (q) => [(q[0] - cx) / s + e.centerDCS.x, (q[1] - cy) / s + e.centerDCS.y];
          const kept = prims.splice(before).filter(p => { const pts = p.t === 'poly' ? p.pts : p.t === 'rings' ? p.rings.flat() : p.t === 'ellipse' ? [[p.cx, p.cy]] : [[p.x, p.y]]; return pts.some(q => { const r = inv(apply(m.length ? invert(m) : I, q[0], q[1])); return r[0] >= x0 && r[0] <= x1 && r[1] >= y0 && r[1] <= y1; }); });
          prims.push(...kept);
        } else notes.warn('Finestre di Paper Space: disegnato solo il riquadro, il contenuto di Model Space non è descritto.');
        return;
      }
      if (T === 'POINT') { notes.warn('Punti (POINT): non importati.'); return; }
      if (T === 'CIRCLE' || (T === 'ELLIPSE' && Math.abs(Math.abs((e.endAngle || 0) - (e.startAngle || 0)) - Math.PI * 2) < 1e-6)) {
        const sim = similar(m);
        if (sim) {
          const c = apply(m, e.x, e.y);
          const rx = T === 'CIRCLE' ? e.r : Math.hypot(e.majorX, e.majorY), ry = T === 'CIRCLE' ? e.r : rx * e.axisRatio;
          const rot = T === 'CIRCLE' ? 0 : Math.atan2(e.majorY, e.majorX);
          add({ ...base, t: 'ellipse', cx: c[0], cy: c[1], rx: rx * sim.sx, ry: ry * sim.sy, rot: rot + sim.rad });
          return;
        }
      }
      if (['LINE', 'LWPOLYLINE', 'POLYLINE', 'ARC', 'CIRCLE', 'ELLIPSE', 'SPLINE'].includes(T)) {
        if (T === 'POLYLINE' && (e.polygonMesh || e.polyfaceMesh)) notes.warn('Maglie 3D (polygon/polyface mesh): ridotte al primo contorno.');
        const v = polyOf(e);
        if (v.length < 2) return;
        const closed = (T === 'LWPOLYLINE' || T === 'POLYLINE') ? !!e.closed : T === 'CIRCLE' || (T === 'ELLIPSE' && Math.abs(Math.abs((e.endAngle || 0) - (e.startAngle || 0)) - Math.PI * 2) < 1e-6);
        let pts = v.map(q => apply(m, q[0], q[1]));
        if (closed && pts.length > 2) { const a = pts[0], z = pts[pts.length - 1]; if (Math.hypot(a[0] - z[0], a[1] - z[1]) < 1e-9) pts = pts.slice(0, -1); }
        add({ ...base, t: 'poly', pts, closed });
        return;
      }
      notes.warn(`Entità ${T}: non importate.`);
    };
    const invert = (m) => { const d = det(m); return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; };
    let list;
    if (view.id === 'model') list = P.entities.filter(e => !e.paperSpace);
    else if (!view.block || /^\*paper_space$/i.test(view.block)) list = P.entities.filter(e => e.paperSpace && (!e.layout || e.layout === view.name));
    else list = (blocks.get(view.block) || {}).entities || [];
    // ATTRIB values follow their INSERT: they go in its group
    let lastInsertGroup = null;
    for (const e of list) {
      if (e.type === 'ATTRIB') { entity(e, I, null, lastInsertGroup); continue; }
      const before = frag.groups.length;
      entity(e, I, null, null);
      lastInsertGroup = e.type === 'INSERT' && frag.groups.length > before ? frag.groups[before].id : null;
    }
    if (counts.dims) notes.warn(`Quote escluse dalle opzioni (${counts.dims}).`);
    if (counts.hatch) notes.warn(`Tratteggi esclusi dalle opzioni (${counts.hatch}).`);
    if (counts.texts) notes.warn(`Testi e note esclusi dalle opzioni (${counts.texts}).`);
    if (!prims.length) throw fail(`la vista «${view.name}» non contiene niente da importare.`);
    // extent in drawing units, then drawing → points: y goes down, the top-left corner at 0, 0
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const ext = (x, y) => { if (!Number.isFinite(x) || !Number.isFinite(y)) return; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
    for (const p of prims) {
      if (p.t === 'poly') p.pts.forEach(q => ext(q[0], q[1]));
      else if (p.t === 'rings') p.rings.flat().forEach(q => ext(q[0], q[1]));
      else if (p.t === 'ellipse') { const r = Math.max(p.rx, p.ry); ext(p.cx - r, p.cy - r); ext(p.cx + r, p.cy + r); }
      else ext(p.x, p.y);
    }
    const bw = Math.max(x1 - x0, 1e-9), bh = Math.max(y1 - y0, 1e-9);
    const unit = UNIT_PT[opt.unit] ? opt.unit : dx.unit;
    const k = opt.fit ? Math.min((page.w - 72) / bw, (page.h - 72) / bh) : UNIT_PT[unit];
    const F = (q) => [(q[0] - x0) * k, (y1 - q[1]) * k];
    // layers: the file's (in the order of its table), or one
    const order = Object.keys(layersT);
    const used = [...new Set(prims.map(p => p.st.layer))].sort((a, b) => (order.indexOf(a) + 1 || 1e9) - (order.indexOf(b) + 1 || 1e9));
    if (opt.layer === 'file') frag.layers = used.map(n => ({ name: n, visible: !off(n), objects: [] }));
    const sinkOf = (name) => opt.layer === 'file' ? frag.layers[used.indexOf(name)].objects : frag.layers[0].objects;
    const strokeOf = (st) => stroke(st.color, st.width, st.pattern, { join: 'round', cap: 'round' });
    for (const p of prims) {
      let o = null;
      if (p.t === 'poly') {
        const pts = p.pts.map(F);
        if (p.closed && pts.length > 2) o = ringShape(pts, { fill: fillNone(), stroke: strokeOf(p.st) });
        else o = lineObj(simplify(pts, false).map(q => ({ x: round(q[0], 3), y: round(q[1], 3) })), { stroke: strokeOf(p.st) });
      } else if (p.t === 'ellipse') {
        const c = F([p.cx, p.cy]), W = 2 * p.rx * k, H = 2 * p.ry * k;
        o = shapeObj(c[0] - W / 2, c[1] - H / 2, W, H, { shape: 'Circle', fill: fillNone(), stroke: strokeOf(p.st), rotation: round(-p.rot * 180 / Math.PI, 3) });
      } else if (p.t === 'rings') {
        const fill = p.alpha > 0 ? solid(colorString({ hex: p.st.color, a: p.alpha })) : fillNone();
        o = ringsShape(p.rings.map(r => r.map(F)), { fill, stroke: p.outline ? strokeOf(p.st) : noStroke() });
      } else if (p.t === 'text') {
        const size = Math.max(1, p.h * k / 0.72), f = font({ family: 'Helvetica', size: round(size, 2), color: p.st.color });
        const meas = measure(p.str, f), W = meas.w + 4, H = meas.h + 2;
        const dxl = p.ha === 'center' ? -W / 2 : p.ha === 'right' ? -W : 0;
        const dyl = p.va === 'top' ? 0 : p.va === 'middle' ? -H / 2 : p.va === 'bottom' ? -H : -size * 0.95;
        const phi = -p.rot, a = F([p.x, p.y]);
        const ox = dxl + W / 2, oy = dyl + H / 2;
        const cx = a[0] + ox * Math.cos(phi) - oy * Math.sin(phi), cy = a[1] + ox * Math.sin(phi) + oy * Math.cos(phi);
        o = textObj(cx - W / 2, cy - H / 2, p.str, f, { textAlign: p.ha, rotation: round(phi * 180 / Math.PI, 3) });
        o.w = round(W, 3); o.h = round(H, 3);
      }
      if (!o) continue;
      if (p.group) o.group = p.group;
      sinkOf(p.st.layer).push(o);
    }
    tidyGroups(frag, false);
    // rulers: real units when the drawing keeps its size; the drawing's scale when it was fitted to the sheet
    const appUnit = { mm: ['mm', 1], cm: ['cm', 1], m: ['mm', 0.001], in: ['in', 1], ft: ['in', 1 / 12] }[unit];
    frag.units = { key: appUnit[0], scale: opt.fit ? k * appUnit[1] : null, label: UNIT_LABEL[unit], k };
    frag.size = { w: bw * k, h: bh * k };
    return frag;
  }

  /* =====================================================================================================
   * Graphs: DOT and Mermaid → { directed, direction, nodes: Map, edges: [], clusters }
   * Nodes become shapes, edges lines joined to them; a complex object (Gerarchico or Radiale) lays them out, or the
   * layout is applied once and taken away (independent shapes).
   * ===================================================================================================== */
  const DOT_SHAPES = { box: 'Rectangle', rect: 'Rectangle', rectangle: 'Rectangle', square: 'Rectangle', record: 'Rectangle', Mrecord: 'Rectangle', ellipse: 'Circle', oval: 'Circle', circle: 'Circle', doublecircle: 'Circle', point: 'Circle', diamond: 'Diamond', Mdiamond: 'Diamond', triangle: 'Triangle', invtriangle: 'Triangle', pentagon: 'Pentagon', hexagon: 'Hexagon', octagon: 'Octagon', doubleoctagon: 'Octagon', tripleoctagon: 'Octagon', parallelogram: 'Parallelogram', trapezium: 'Trapezoid', invtrapezium: 'Trapezoid', cylinder: 'Cylinder', note: 'Note', star: 'Star', cds: 'Arrow', rarrow: 'Arrow', larrow: 'Arrow', folder: 'Rectangle', tab: 'Rectangle', component: 'Rectangle', box3d: 'Rectangle', plaintext: 'text', plain: 'text', none: 'text', underline: 'text', egg: 'Circle', house: 'Pentagon', invhouse: 'Pentagon', Msquare: 'Rectangle', Mcircle: 'Circle' };
  const DOT_ARROWS = { normal: 'filledArrow', inv: 'filledArrow', vee: 'openArrow', open: 'openArrow', empty: 'hollowArrow', onormal: 'hollowArrow', diamond: 'filledDiamond', odiamond: 'openDiamond', ediamond: 'openDiamond', dot: 'filledCircle', odot: 'openCircle', tee: 'bar', box: 'bar', crow: 'crowFoot', none: 'none' };
  async function parseDOT(text) {
    const lib = await script('dotparser.min.js', 'dotParser');
    let ast;
    try { ast = lib.parse(text); } catch (e) { throw fail('non è un grafo DOT leggibile' + (e.location ? ` (riga ${e.location.start.line})` : '') + ': ' + e.message); }
    if (!ast || !ast.length) throw fail('il file non contiene grafi DOT.');
    const g = { directed: ast[0].type === 'digraph', direction: 'TB', nodes: new Map(), edges: [], clusters: 0, extra: ast.length - 1, title: ast[0].id || '' };
    const attrs = (list) => Object.fromEntries((list || []).filter(a => a && a.type === 'attr').map(a => [a.id, String(a.eq)]));
    const node = (id, scope, own) => {
      let n = g.nodes.get(id);
      if (!n) { n = { id, ...scope.node }; g.nodes.set(id, n); }
      Object.assign(n, own || {});
      return n;
    };
    const nodesOf = (item, scope) => item.type === 'node_id' ? [node(String(item.id), scope).id] : item.type === 'subgraph' ? walk(item.children || [], { node: { ...scope.node }, edge: { ...scope.edge } }, item.id) : [];
    function walk(stmts, scope, sub) {
      const here = new Set();
      if (sub && /^cluster/.test(sub)) g.clusters++;
      for (const s of stmts) {
        if (s.type === 'attr_stmt') {
          const a = attrs(s.attr_list);
          if (s.target === 'node') Object.assign(scope.node, a); else if (s.target === 'edge') Object.assign(scope.edge, a);
          else if (!sub && a.rankdir) g.direction = ({ LR: 'LR', RL: 'RL', BT: 'BT', TB: 'TB' })[a.rankdir.toUpperCase()] || 'TB';
          else if (!sub && a.label) g.title = a.label;
        } else if (s.type === 'node_stmt') { here.add(node(String(s.node_id.id), scope, attrs(s.attr_list)).id); }
        else if (s.type === 'edge_stmt') {
          const a = { ...scope.edge, ...attrs(s.attr_list) };
          const ends = (s.edge_list || []).map(it => nodesOf(it, scope));
          ends.flat().forEach(id => here.add(id));
          for (let i = 0; i + 1 < ends.length; i++) for (const f of ends[i]) for (const t of ends[i + 1]) g.edges.push({ from: f, to: t, a });
        } else if (s.type === 'subgraph') nodesOf(s, scope).forEach(id => here.add(id));
      }
      return [...here];
    }
    walk(ast[0].children || [], { node: {}, edge: {} }, null);
    // DOT attributes → the common description
    const label = (v, id) => v === undefined ? id : String(v).replace(/\\[nlr]/g, '\n').replace(/\\N/g, id).replace(/\\G/g, g.title || '').replace(/\n$/, '');
    for (const n of g.nodes.values()) {
      const shape = DOT_SHAPES[n.shape] || (n.shape ? 'Rectangle' : 'Circle');
      const style = String(n.style || '');
      Object.assign(n, {
        label: label(n.label, n.id), shapeName: shape,
        fill: /filled/.test(style) ? cssColor(dotColor(n.fillcolor || n.color || 'lightgrey')) : null,
        stroke: n.color ? cssColor(dotColor(n.color)) : null, dashed: /dashed/.test(style), dotted: /dotted/.test(style), invisible: /invis/.test(style),
        rounded: /rounded/.test(style), round: /^(circle|doublecircle|point|Mcircle)$/.test(n.shape || ''), fontColor: n.fontcolor ? cssColor(dotColor(n.fontcolor)) : null, fontSize: parseFloat(n.fontsize) || null,
        minW: n.width ? parseFloat(n.width) * 72 : null, minH: n.height ? parseFloat(n.height) * 72 : null,
      });
      if (n.shape === 'record' || n.shape === 'Mrecord') n.label = n.label.replace(/[{}]/g, '').split('|').map(s => s.replace(/<[^>]*>/g, '').trim()).join('\n');
    }
    for (const e of g.edges) {
      const a = e.a, style = String(a.style || ''), dir = a.dir || (g.directed ? 'forward' : 'none');
      Object.assign(e, {
        label: a.label !== undefined ? label(a.label, '') : '',
        color: a.color ? cssColor(dotColor(String(a.color).split(':')[0])) : null,
        pattern: /dashed/.test(style) ? 'dash' : /dotted/.test(style) ? 'dot' : 'solid', width: /bold/.test(style) ? 2 : parseFloat(a.penwidth) || 1,
        head: dir === 'forward' || dir === 'both' ? (DOT_ARROWS[a.arrowhead] || 'filledArrow') : 'none',
        tail: dir === 'back' || dir === 'both' ? (DOT_ARROWS[a.arrowtail] || 'filledArrow') : 'none',
        invisible: /invis/.test(style),
      });
      if (dir === 'back') { e.tail = DOT_ARROWS[a.arrowtail] || DOT_ARROWS[a.arrowhead] || 'filledArrow'; }
    }
    return g;
  }
  // Graphviz colour names are X11 names, mostly the CSS ones; "#rrggbbaa" and "H,S,V" are Graphviz's own.
  function dotColor(c) {
    c = String(c).trim();
    if (/^#[0-9a-f]{8}$/i.test(c)) return `rgba(${parseInt(c.slice(1, 3), 16)},${parseInt(c.slice(3, 5), 16)},${parseInt(c.slice(5, 7), 16)},${parseInt(c.slice(7, 9), 16) / 255})`;
    const hsv = /^([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)$/.exec(c);
    if (hsv) { const [h, s, v] = hsv.slice(1).map(Number), f = (n) => { const k = (n + h * 6) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))); }; return `rgb(${f(5)},${f(3)},${f(1)})`; }
    return c.replace(/^(\D+)\d$/, '$1');
  }

  /* ---------- Mermaid: flowcharts only (graph / flowchart) ---------- */
  const MM_SHAPES = [ // opening, closing, shape, extra — the longest openings first
    ['(((', ')))', 'Circle', { round: true }], ['([', '])', 'Terminator', {}], ['[[', ']]', 'Rectangle', { sub: true }], ['[(', ')]', 'Cylinder', {}],
    ['((', '))', 'Circle', { round: true }], ['{{', '}}', 'Hexagon', {}], ['[/', '/]', 'Parallelogram', {}], ['[\\', '\\]', 'Parallelogram', { flipH: true }],
    ['[/', '\\]', 'Trapezoid', {}], ['[\\', '/]', 'Trapezoid', { flipV: true }], ['(', ')', 'Rectangle', { radius: 10 }], ['[', ']', 'Rectangle', {}],
    ['{', '}', 'Diamond', {}], ['>', ']', 'Callout', { flag: true }],
  ];
  const MM_NEW_SHAPES = { rect: 'Rectangle', rectangle: 'Rectangle', proc: 'Rectangle', process: 'Rectangle', rounded: 'Rectangle', event: 'Rectangle', stadium: 'Terminator', pill: 'Terminator', terminal: 'Terminator', circle: 'Circle', circ: 'Circle', 'sm-circ': 'Circle', 'dbl-circ': 'Circle', diam: 'Diamond', diamond: 'Diamond', decision: 'Diamond', question: 'Diamond', hex: 'Hexagon', hexagon: 'Hexagon', prepare: 'Hexagon', cyl: 'Cylinder', cylinder: 'Cylinder', database: 'Cylinder', db: 'Cylinder', doc: 'Document', document: 'Document', lean: 'Parallelogram', 'lean-r': 'Parallelogram', 'lean-l': 'Parallelogram', trap: 'Trapezoid', 'trap-b': 'Trapezoid', 'trap-t': 'Trapezoid', tri: 'Triangle', triangle: 'Triangle', 'notch-rect': 'Note', card: 'Note', cloud: 'Cloud', flag: 'Callout' };
  const mmText = (s) => String(s).trim().replace(/^"([\s\S]*)"$/, '$1').replace(/^`([\s\S]*)`$/, '$1').replace(/<br\s*\/?>/gi, '\n').replace(/#quot;/g, '"').replace(/#(\d+);/g, (m, n) => String.fromCharCode(+n))
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\*\*(.+?)\*\*/g, '$1').replace(/<\/?[a-z][^>]*>/gi, '').trim();
  function mmStyle(s) {
    const o = {};
    for (const part of String(s).split(',')) {
      const m = /^\s*([\w-]+)\s*:\s*(.+?)\s*$/.exec(part); if (!m) continue;
      const k = m[1].toLowerCase(), v = m[2];
      if (k === 'fill') o.fill = cssColor(v); else if (k === 'stroke') o.stroke = cssColor(v); else if (k === 'color') o.fontColor = cssColor(v);
      else if (k === 'stroke-width') o.width = parseFloat(v) || 1; else if (k === 'stroke-dasharray') o.dashed = true; else if (k === 'font-weight') o.bold = /bold|[6-9]00/.test(v);
    }
    return o;
  }
  function parseMermaid(text) {
    let src = String(text).replace(/\r\n?/g, '\n');
    let title = '';
    const front = /^\s*---\n([\s\S]*?)\n---\s*\n/.exec(src);
    if (front) { const t = /^\s*title:\s*(.+)$/m.exec(front[1]); if (t) title = t[1].trim(); src = src.slice(front[0].length); }
    src = src.replace(/%%\{[\s\S]*?\}%%/g, '').split('\n').filter(l => !/^\s*%%/.test(l)).join('\n');
    // statements: lines, and ';' outside quotes and brackets
    const stmts = []; let cur = '', depth = 0, quote = false;
    for (const ch of src) {
      if (ch === '"') quote = !quote;
      if (!quote) { if ('[({'.includes(ch)) depth++; else if (')]}'.includes(ch)) depth = Math.max(0, depth - 1); }
      if ((ch === '\n' || (ch === ';' && !quote && !depth))) { if (cur.trim()) stmts.push(cur.trim()); cur = ''; if (ch === '\n') { depth = 0; quote = false; } continue; }
      cur += ch;
    }
    if (cur.trim()) stmts.push(cur.trim());
    if (!stmts.length) throw fail('il testo è vuoto.');
    const head = /^(flowchart|graph)(?:\s+(TB|TD|BT|RL|LR))?\s*(.*)$/i.exec(stmts[0]);
    if (!head) {
      const kind = (stmts[0].split(/\s/)[0] || '').replace(/[^\w-]/g, '');
      throw fail(`è un diagramma Mermaid di tipo «${kind || '?'}»: si importano solo i diagrammi di flusso (graph / flowchart).`);
    }
    const dir = (head[2] || 'TB').toUpperCase();
    const g = { directed: true, direction: dir === 'TD' ? 'TB' : dir, nodes: new Map(), edges: [], clusters: 0, title, notes: [] };
    if (head[3]) stmts.splice(1, 0, head[3]);
    const classes = new Map(), pending = [];
    const node = (id) => { let n = g.nodes.get(id); if (!n) { n = { id, label: id, shapeName: 'Rectangle', extra: {} }; g.nodes.set(id, n); } return n; };
    const ID = /^[^\s\-=.~<>&|"[\](){}:;,]+(?:-(?![-.>])[^\s\-=.~<>&|"[\](){}:;,]*)*/; // "-" only inside an id, not before an arrow
    // A node reference at s[i]: id, optional shape and label, optional :::class. Returns { id, end }.
    const readNode = (s, i) => {
      const m = ID.exec(s.slice(i)); if (!m) return null;
      const id = m[0]; let j = i + id.length;
      const n = node(id);
      if (s.startsWith('@{', j)) { // new syntax: A@{ shape: rect, label: "…" }
        const close = s.indexOf('}', j); const body = s.slice(j + 2, close < 0 ? s.length : close);
        const sh = /shape\s*:\s*"?([\w-]+)"?/.exec(body), lb = /label\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(body) || /label\s*:\s*([^,]+)/.exec(body);
        if (sh) n.shapeName = MM_NEW_SHAPES[sh[1]] || (g.notes.push('Forme Mermaid senza equivalente: diventate rettangoli.'), 'Rectangle');
        if (sh && sh[1] === 'rounded') n.extra = { radius: 10 }; if (sh && /circ/.test(sh[1])) n.round = true;
        if (lb) n.label = mmText(lb[1]);
        j = close < 0 ? s.length : close + 1;
      } else {
        for (const [open, closeTok, shape, extra] of MM_SHAPES) {
          if (!s.startsWith(open, j)) continue;
          let k = j + open.length, q = false, end = -1;
          for (; k < s.length; k++) { if (s[k] === '"') q = !q; if (!q && s.startsWith(closeTok, k)) { end = k; break; } }
          if (end < 0) continue;
          n.label = mmText(s.slice(j + open.length, end)); n.shapeName = shape; n.extra = { ...extra }; n.round = !!extra.round;
          delete n.extra.round; delete n.extra.sub; delete n.extra.flag;
          if (extra.sub) n.note = 'subroutine'; if (extra.flag) g.notes.push('Forme asimmetriche (>…]): diventate fumetti.');
          j = end + closeTok.length; break;
        }
      }
      const cls = /^:::([\w-]+)/.exec(s.slice(j)); if (cls) { pending.push([id, cls[1]]); j += cls[0].length; }
      return { id, end: j };
    };
    const ARROW = /^\s*(<|o|x)?(-{2,}|={2,}|-\.+-|~{3,})(>|o(?=[\s|])|x(?=[\s|]))?/;
    const TEXTARROW = /^\s*(<|o|x)?(--|==|-\.)\s+([^|]+?)\s+(-{2,}|={2,}|\.-+)(>|o|x)?(?=\s|$|[^\s])/;
    const readEdge = (s, i) => {
      let m = TEXTARROW.exec(s.slice(i)), label = '', tail, body, headTok;
      if (m && !/-->|==>|-\.->/.test(m[3])) { tail = m[1]; body = m[2]; label = mmText(m[3]); headTok = m[5]; i += m[0].length; }
      else {
        m = ARROW.exec(s.slice(i)); if (!m) return null;
        tail = m[1]; body = m[2]; headTok = m[3]; i += m[0].length;
        const lab = /^\s*\|([^|]*)\|/.exec(s.slice(i)); if (lab) { label = mmText(lab[1]); i += lab[0].length; }
      }
      const end = (t) => t === '>' || t === '<' ? 'filledArrow' : t === 'o' ? 'openCircle' : t === 'x' ? 'bar' : 'none';
      if (headTok === 'x' || tail === 'x') g.notes.push('Frecce a croce (--x): diventate barre.');
      return { end: i, edge: { label, head: end(headTok), tail: end(tail), pattern: body[0] === '-' && body.includes('.') ? 'dot' : 'solid', width: body[0] === '=' ? 2.5 : 1, invisible: body[0] === '~' } };
    };
    const skip = (s, i) => { while (i < s.length && /\s/.test(s[i])) i++; return i; };
    let depthSub = 0;
    for (const st of stmts.slice(1)) {
      let m;
      if ((m = /^subgraph\b\s*(.*)$/i.exec(st))) { depthSub++; g.clusters++; continue; }
      if (/^end$/i.test(st)) { depthSub = Math.max(0, depthSub - 1); continue; }
      if (/^direction\s+\w+$/i.test(st)) { g.notes.push('Direzioni proprie dei sottografi: ignorate.'); continue; }
      if ((m = /^classDef\s+([\w,-]+)\s+(.+)$/i.exec(st))) { const s = mmStyle(m[2]); m[1].split(',').forEach(c => classes.set(c.trim(), s)); continue; }
      if ((m = /^class\s+(.+?)\s+([\w-]+)$/i.exec(st))) { m[1].split(',').forEach(id => pending.push([id.trim(), m[2]])); continue; }
      if ((m = /^style\s+(\S+)\s+(.+)$/i.exec(st))) { Object.assign(node(m[1]), { style: { ...(node(m[1]).style || {}), ...mmStyle(m[2]) } }); continue; }
      if (/^(linkStyle|click|accTitle|accDescr|title)\b/i.test(st)) { g.notes.push('Istruzioni linkStyle, click e accessibilità: ignorate.'); continue; }
      // a chain: A & B --> C -- text --> D
      let i = 0, groupPrev = null;
      const readGroup = () => {
        const ids = [];
        for (;;) {
          i = skip(st, i); const r = readNode(st, i); if (!r) break;
          ids.push(r.id); i = skip(st, r.end);
          if (st[i] === '&') { i++; continue; } break;
        }
        return ids;
      };
      groupPrev = readGroup();
      if (!groupPrev.length) { g.notes.push('Righe Mermaid non riconosciute: ignorate.'); continue; }
      for (;;) {
        const e = readEdge(st, i); if (!e) break;
        i = e.end; const next = readGroup(); if (!next.length) break;
        for (const f of groupPrev) for (const t of next) g.edges.push({ from: f, to: t, ...e.edge });
        groupPrev = next;
      }
      if (skip(st, i) < st.length) g.notes.push('Righe Mermaid lette solo in parte.');
    }
    for (const [id, cls] of pending) { const s = classes.get(cls) || (cls === 'default' ? null : null); if (s && g.nodes.has(id)) node(id).style = { ...s, ...(node(id).style || {}) }; }
    if (classes.has('default')) for (const n of g.nodes.values()) n.style = { ...classes.get('default'), ...(n.style || {}) };
    for (const n of g.nodes.values()) {
      const s = n.style || {};
      Object.assign(n, { fill: s.fill || '#ECECFF', stroke: s.stroke || '#9370DB', fontColor: s.fontColor || null, strokeWidth: s.width || 1, dashed: !!s.dashed, bold: !!s.bold });
    }
    if (!g.nodes.size) throw fail('il diagramma non ha nodi.');
    return g;
  }

  // A graph → a fragment, laid out by the app.
  function fromGraph(g, opt, title, notesIn) {
    const frag = newFragment(title), notes = frag.notes;
    (notesIn || []).forEach(n => notes.warn(n));
    if (g.clusters) notes.warn('Sottografi (cluster / subgraph): i nodi sono importati, i riquadri dei sottografi no.');
    if (g.extra > 0) notes.warn('Il file contiene più grafi: importato solo il primo.');
    const objs = frag.layers[0].objects, ids = new Map();
    for (const n of g.nodes.values()) {
      const f = font({ size: n.fontSize || 12, color: n.fontColor || '#000000', bold: !!n.bold });
      const m = measure(n.label, f);
      const textOnly = n.shapeName === 'text';
      let w = Math.max(textOnly ? 20 : 60, m.w + (n.shapeName === 'Diamond' || n.shapeName === 'Hexagon' ? 48 : n.shapeName === 'Circle' ? 34 : 24));
      let h = Math.max(textOnly ? 18 : 36, m.h + (n.shapeName === 'Diamond' ? 30 : 16));
      if (n.round) w = h = Math.max(w, h);
      if (n.minW) w = Math.max(w, n.minW); if (n.minH) h = Math.max(h, n.minH);
      const o = shapeObj(0, 0, w, h, {
        shape: textOnly ? 'Rectangle' : n.shapeName, text: n.label, font: f,
        fill: n.fill && !textOnly ? solid(n.fill) : fillNone(),
        stroke: textOnly ? noStroke() : stroke(n.stroke || '#000000', n.strokeWidth || 1, n.dashed ? 'dash' : n.dotted ? 'dot' : 'solid'),
      }, n.extra || {});
      if (n.rounded && o.shape === 'Rectangle') o.radius = 8;
      if (n.invisible) { o.stroke = noStroke(); o.fill = fillNone(); o.text = ''; }
      ids.set(n.id, o.id); objs.push(o);
    }
    const shown = (opt.edges === 'lines' && opt.result === 'shapes') ? 'lines' : 'connectors';
    for (const e of g.edges) {
      const a = ids.get(e.from), b = ids.get(e.to); if (!a || !b) continue;
      const o = lineObj([{ x: 0, y: 0 }, { x: 10, y: 10 }], { from: a, to: b, head: e.head, tail: e.tail, text: e.label || '', stroke: stroke(e.color || '#333333', e.width || 1, e.pattern || 'solid'), font: font({ size: 11 }) });
      if (e.invisible) o.stroke.type = 'none';
      objs.push(o);
    }
    if (g.edges.some(e => e.from === e.to)) notes.warn('Archi da un nodo a sé stesso: disegnati come anelli, fuori dal layout.');
    // the layout, as a complex object would apply it
    const type = opt.engine === 'radial' ? 'radial' : 'hierarchical';
    const gid = M.uid('g');
    const L = { ...window.Layout.defaultsFor(type), type, origin: { x: 0, y: 0 } };
    if (type === 'hierarchical') L.direction = opt.direction && opt.direction !== 'file' ? opt.direction : g.direction;
    const group = { id: gid, parent: null, name: g.title || title, layout: L };
    objs.forEach(o => { o.group = gid; });
    const host = { id: gid, diagram: group, objects: objs, get layout() { return group.layout; }, set layout(v) { group.layout = v; }, name: group.name };
    try { window.Layout.apply(host); } catch (e) { throw fail('il layout automatico non è riuscito: ' + e.message); }
    if (opt.result === 'shapes') {
      window.Layout.clear(host);
      objs.forEach(o => { delete o.group; });
      if (shown === 'lines') {
        const find = (id) => objs.find(o => o.id === id) || null;
        for (const o of objs) if (o.type === 'line') {
          const r = M.routePoints(o, find);
          o.points = simplify(r.map(p => [p.x, p.y]), false).map(p => ({ x: round(p[0], 3), y: round(p[1], 3) }));
          o.from = o.to = null; o.lineType = 'straight'; delete o.fromPort; delete o.toPort;
        }
      }
    } else frag.groups.push(group);
    return frag;
  }

  /* =====================================================================================================
   * Placing a prepared fragment in the document
   * ===================================================================================================== */
  // The sheet a "fit" scale aims at: one page of the target area.
  function targetPage(dest) {
    const c = dest === 'current' && window.App ? App.canvas() : null;
    if (c && c.mode === 'fixed') return { w: c.width, h: c.height };
    return { w: M.PAGE_W, h: M.PAGE_H };
  }
  function insert(prep, st) {
    const A = window.App;
    A.commitTextEdit && A.commitTextEdit();
    if (st.dest === 'document') {
      const busy = !A.isPristine || !A.isPristine() || A.allObjects().length || A.doc.canvases.length > 1;
      if (window.Documents && Documents.ready) { if (busy) Documents.newTab(); }
      else A.blankDocument();
      A.doc.title = st.title;
    } else A.checkpoint();
    if (st.dest === 'area') {
      const c = M.newCanvas(st.title); M.inheritAll(A.doc, c);
      A.doc.canvases.push(c); A.ci = A.doc.canvases.length - 1; A.selection = []; A.activeLayerId = c.layers[0].id;
    }
    const c = A.canvas(), fresh = st.dest !== 'current';
    if (fresh && prep.units) { c.units = prep.units.key; if (prep.units.scale) c.scale = prep.units.scale; else delete c.scale; if (c.inherit) c.inherit.units = false; }
    // where: the top-left corner of the window (current area) or of the sheet (new area or document)
    let at = { x: 36, y: 36 };
    if (!fresh) {
      const sc = $('#scroller'), paper = $('#paper');
      if (sc && paper) { const sr = sc.getBoundingClientRect(), pr = paper.getBoundingClientRect(), z = A.zoom || 1; at = { x: Math.max(0, (sr.left - pr.left) / z) + 36, y: Math.max(0, (sr.top - pr.top) / z) + 36 }; }
    }
    const box = prep.box || { x: 0, y: 0 };
    moveAll(prep, Math.round(at.x - box.x), Math.round(at.y - box.y));
    // layers
    const active = A.writableLayer ? A.writableLayer() : A.activeLayer();
    const idx = Math.max(0, c.layers.indexOf(A.activeLayer()));
    let target = [];
    if (st.layer === 'current' && active && !fresh) { prep.layers.forEach(l => active.objects.push(...l.objects)); target = [active]; }
    else if (st.layer === 'file' && prep.layers.length > 1) {
      const made = prep.layers.map(l => ({ ...M.newLayer(l.name), visible: l.visible !== false, objects: l.objects }));
      if (fresh && c.layers.length === 1 && !c.layers[0].objects.length) c.layers = made.slice().reverse(); // the new sheet's empty layer gives way
      else c.layers.splice(idx, 0, ...made.slice().reverse());
      target = made;
    } else {
      const name = st.layer === 'file' && prep.layers[0] ? prep.layers[0].name : st.title;
      const all = prep.layers.flatMap(l => l.objects);
      if (fresh && c.layers.length === 1 && !c.layers[0].objects.length) { c.layers[0].objects.push(...all); c.layers[0].name = name; target = [c.layers[0]]; }
      else { const l = { ...M.newLayer(name), objects: all }; c.layers.splice(idx, 0, l); target = [l]; }
    }
    c.groups = (c.groups || []).concat(prep.groups);
    const visible = target.filter(l => l.visible !== false);
    A.activeLayerId = (visible[0] || target[0]).id;
    A.selection = visible.flatMap(l => l.objects).filter(o => prep.layers.some(pl => pl.objects.includes(o))).map(o => o.id);
    A.dirty = true;
    A.changed(fresh ? { canvasSwitch: true } : undefined);
    if (fresh && A.syncWindow) A.syncWindow();
    return { canvas: c, layers: target };
  }
  function report(st, prep, where) {
    const back = document.createElement('div'); back.className = 'modal-back modern-modal open-report import-report';
    const w = prep.notes || [];
    const area = where.canvas.name.replace(/^Canvas /, 'Area ');
    const dest = st.dest === 'document' ? 'in un documento nuovo' : st.dest === 'area' ? `nella nuova area «${area}»` : `nell'area «${area}»`;
    const lay = where.layers.length > 1 ? `${where.layers.length} livelli` : `livello «${where.layers[0].name}»`;
    back.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="Importazione completata"><div class="modal-title">“${esc(st.title)}” è stato importato da ${esc(st.formatName)}</div>` +
      `<div class="modal-body"><p>${prep.count === 1 ? '1 oggetto' : prep.count + ' oggetti'} ${esc(dest)}, ${esc(lay)}.</p>` +
      (w.length ? `<p>Alcune cose sono state approssimate:</p><ul>${w.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p>Tutto il contenuto è stato importato.</p>') +
      `<p>Annulla (⌘Z) toglie l'importazione${st.dest === 'document' ? ' (o chiudi il documento)' : ''}. Il file originale non cambia.</p></div>` +
      `<div class="modal-btns"><button class="push primary">OK</button></div></div>`;
    document.body.append(back);
    const close = () => back.remove();
    back.querySelector('button').onclick = close;
    back.onclick = (e) => { if (e.target === back) close(); };
    back.querySelector('button').focus();
    return back;
  }

  /* =====================================================================================================
   * The panel
   * ===================================================================================================== */
  const FORMATS = [
    { id: 'svg', label: 'SVG', name: 'SVG', ext: ['svg', 'svgz'], text: false },
    { id: 'dxf', label: 'DXF / DWG', name: 'DXF', ext: ['dxf', 'dwg'], text: false },
    { id: 'dot', label: 'DOT', name: 'DOT (Graphviz)', ext: ['dot', 'gv'], text: true },
    { id: 'mermaid', label: 'Mermaid', name: 'Mermaid', ext: ['mmd', 'mermaid', 'md'], text: true },
  ];
  const fmtOf = (id) => FORMATS.find(f => f.id === id) || FORMATS[0];
  const isDWG = (b) => b && b.length > 6 && String.fromCharCode(...b.subarray(0, 4)) === 'AC10';
  function detect(name, bytes) {
    const ext = (String(name).split('.').pop() || '').toLowerCase();
    const f = FORMATS.find(x => x.ext.includes(ext) && ext !== 'md');
    if (f) return f.id;
    if (isDWG(bytes)) return 'dxf';
    const head = decode(bytes.subarray(0, 2000));
    if (/<svg[\s>]/i.test(head)) return 'svg';
    if (/^\s*0\s*\r?\n\s*SECTION/.test(head)) return 'dxf';
    if (/^\s*(strict\s+)?(di)?graph\b[^{]*\{/i.test(head)) return 'dot';
    if (/^\s*(---[\s\S]*?---\s*)?(flowchart|graph)\b/i.test(head)) return 'mermaid';
    return null;
  }
  const FILE_ICON = '<svg width="30" height="36" viewBox="0 0 30 36" aria-hidden="true"><path d="M3 1h16l8 8v25a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1z" fill="#fff" stroke="currentColor" stroke-opacity=".45"/><path d="M19 1v8h8" fill="none" stroke="currentColor" stroke-opacity=".45"/></svg>';
  const SAMPLES = {
    dot: 'digraph G {\n  rankdir=TB;\n  node [shape=box];\n  Inizio -> Analisi -> Progetto;\n  Progetto -> Sviluppo -> Test;\n  Test -> Rilascio;\n  Test -> Sviluppo [label="errori"];\n}\n',
    mermaid: 'flowchart TD\n  A[Inizio] --> B{Va bene?}\n  B -->|Sì| C[Continua]\n  B -->|No| D[Correggi]\n  D --> B\n',
  };

  function open(initial = {}) {
    if ($('.import-back')) return $('.import-back');
    window.App && App.commitTextEdit && App.commitTextEdit();
    const st = {
      fmt: initial.format && fmtOf(initial.format).id === initial.format ? initial.format : 'svg',
      dest: 'current', layer: 'new', name: '', bytes: null, text: '', dxf: null, dxfFor: null,
      svg: { scale: 'px', flatten: true },
      dxfOpt: { view: 'model', unit: '', fit: true, dims: true, hatch: true, texts: true, blocks: true },
      graph: { engine: 'hierarchical', direction: 'file', result: 'complex', edges: 'connectors' },
      texts: { dot: '', mermaid: '' }, names: { dot: '', mermaid: '' },
    };
    let prep = null, gen = 0, timer = 0, previewURL = null, building = null;
    const back = document.createElement('div');
    back.className = 'modal-back import-back';
    back.innerHTML = `<div class="export-sheet import-sheet" role="dialog" aria-modal="true" aria-label="Importa" tabindex="-1">
      <div class="ex-formats">${FORMATS.map(f => `<button class="ex-fmt im-fmt" data-fmt="${f.id}" title="Importa ${esc(f.name)}">${FILE_ICON}<span>${esc(f.label)}</span></button>`).join('')}</div>
      <div class="ex-main">
        <div class="ex-left im-left"></div>
        <div class="ex-right">
          <div class="ex-name im-name"></div>
          <div class="ex-meta im-meta"></div>
          <div class="ex-preview"><div class="ex-preview-inner im-preview"></div></div>
          <ul class="ex-warnings im-warnings"></ul>
        </div>
      </div>
      <div class="ex-foot"><span class="ex-error im-error"></span><button class="push im-cancel">Annulla</button><button class="push primary im-go" disabled>Importa</button></div>
      <input type="file" class="im-file" hidden>
    </div>`;
    document.body.append(back);
    const sheet = $('.import-sheet', back), left = $('.im-left', back), fileInput = $('.im-file', back);
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'Enter' && !e.target.closest('textarea') && !e.target.closest('select')) { e.preventDefault(); e.stopPropagation(); go(); }
      else e.stopPropagation();
    };
    addEventListener('keydown', onKey, true);
    function close() { clearTimeout(timer); gen++; if (previewURL) URL.revokeObjectURL(previewURL); back.remove(); removeEventListener('keydown', onKey, true); }
    back.addEventListener('pointerdown', (e) => { if (e.target === back) close(); });

    const sel = (opt, value, options, attrs = '') => `<select class="popup" data-opt="${opt}" ${attrs}>${options.map(([v, l, dis]) => `<option value="${esc(v)}" ${v === value ? 'selected' : ''} ${dis ? 'disabled' : ''}>${esc(l)}</option>`).join('')}</select>`;
    const chk = (opt, value, label) => `<label class="check"><input type="checkbox" data-opt="${opt}" ${value ? 'checked' : ''}><span>${esc(label)}</span></label>`;
    function renderLeft() {
      const f = fmtOf(st.fmt);
      $$('.im-fmt', back).forEach(b => b.classList.toggle('on', b.dataset.fmt === st.fmt));
      const fileName = f.text ? st.names[st.fmt] : (st.fmt === detectSafe() ? st.name : '');
      let h = `<div class="ex-row"><span class="ex-label">File:</span><div class="ex-col"><div class="im-filerow"><button class="push im-choose">Scegli file…</button><span class="im-filename">${esc(fileName || 'Nessun file')}</span></div>` +
        `<span class="hint">${st.fmt === 'svg' ? 'Un disegno SVG (Inkscape, Illustrator, browser…).' : st.fmt === 'dxf' ? 'Un disegno CAD: DXF di testo, oppure DWG (convertito con LibreDWG).' : st.fmt === 'dot' ? 'Un grafo Graphviz (.dot, .gv), oppure incolla il testo qui sotto.' : 'Un diagramma di flusso Mermaid (graph / flowchart), oppure incolla il testo qui sotto.'}</span></div></div>`;
      if (f.text) h += `<div class="ex-row"><span class="ex-label">Testo:</span><div class="ex-col"><textarea class="im-text" spellcheck="false" rows="7" placeholder="${esc(SAMPLES[st.fmt])}">${esc(st.texts[st.fmt])}</textarea></div></div>`;
      h += `<div class="ex-row gap"><span class="ex-label">Destinazione:</span>${sel('dest', st.dest, [['current', 'Area corrente'], ['area', 'Nuova area'], ['document', 'Nuovo documento']])}</div>`;
      const fileLayers = st.fmt === 'dxf' || st.fmt === 'svg';
      if (!fileLayers && st.layer === 'file') st.layer = 'new';
      h += `<div class="ex-row"><span class="ex-label">Livello:</span>${sel('layer', st.layer, [['current', 'Livello corrente'], ['new', 'Nuovo livello'], ...(fileLayers ? [['file', st.fmt === 'dxf' ? 'Livelli del file (layer DXF)' : 'Livelli del file (Inkscape)']] : [])])}</div>`;
      if (st.fmt === 'svg') {
        h += `<div class="ex-row gap"><span class="ex-label">Scala:</span>${sel('svg.scale', st.svg.scale, [['px', '1 px = 1 pt (come sullo schermo)'], ['real', 'Dimensioni reali (96 px = 1 pollice)'], ['fit', 'Adatta al foglio']])}</div>`;
        h += `<div class="ex-row sub">${chk('svg.flatten', st.svg.flatten, 'Separa gruppi nidificati')}</div>`;
        h += `<div class="ex-row sub"><span class="hint">I gruppi vuoti o con un solo oggetto si sciolgono sempre; con l'opzione resta un solo livello di gruppi.</span></div>`;
      } else if (st.fmt === 'dxf') {
        const views = st.dxf ? st.dxf.views : [{ id: 'model', name: 'Model Space' }];
        h += `<div class="ex-row gap"><span class="ex-label">Vista:</span>${sel('dxf.view', st.dxfOpt.view, views.map(v => [v.id, v.id === 'model' ? 'Model Space' : `Paper Space: ${v.name}`]))}</div>`;
        const unit = st.dxfOpt.unit || (st.dxf && st.dxf.unit) || 'mm';
        h += `<div class="ex-row"><span class="ex-label">1 unità =</span>${sel('dxf.unit', unit, [['mm', 'mm'], ['cm', 'cm'], ['m', 'm'], ['in', 'pollici'], ['ft', 'piedi']])}${st.dxf ? `<span class="hint">nel file: ${esc(st.dxf.unit)}</span>` : ''}</div>`;
        h += `<div class="ex-row sub">${chk('dxf.fit', st.dxfOpt.fit, 'Scala automaticamente per adattare al foglio')}</div>`;
        h += `<div class="ex-row gap"><span class="ex-label">Importa:</span><div class="ex-col">${chk('dxf.dims', st.dxfOpt.dims, 'Quote (come gruppi «Quota»)')}${chk('dxf.texts', st.dxfOpt.texts, 'Testi e note')}${chk('dxf.hatch', st.dxfOpt.hatch, 'Tratteggi e campiture')}${chk('dxf.blocks', st.dxfOpt.blocks, 'Blocchi come gruppi')}</div></div>`;
        h += `<div class="ex-row sub"><span class="hint">Assi e linee nascoste mantengono il tipo di linea (tratto-punto, tratteggio).</span></div>`;
      } else {
        h += `<div class="ex-row gap"><span class="ex-label">Risultato:</span>${sel('graph.result', st.graph.result, [['complex', 'Oggetto complesso con layout'], ['shapes', 'Forme indipendenti']])}</div>`;
        h += `<div class="ex-row"><span class="ex-label">Layout:</span>${sel('graph.engine', st.graph.engine, [['hierarchical', 'Gerarchico'], ['radial', 'Radiale']])}</div>`;
        if (st.graph.engine === 'hierarchical') h += `<div class="ex-row"><span class="ex-label">Direzione:</span>${sel('graph.direction', st.graph.direction, [['file', 'Come nel file'], ['TB', 'Dall\'alto in basso'], ['BT', 'Dal basso in alto'], ['LR', 'Da sinistra a destra'], ['RL', 'Da destra a sinistra']])}</div>`;
        const complex = st.graph.result === 'complex';
        h += `<div class="ex-row"><span class="ex-label">Frecce:</span>${sel('graph.edges', complex ? 'connectors' : st.graph.edges, [['connectors', 'Connettori agganciati alle forme'], ['lines', 'Linee semplici', complex]], complex ? 'disabled' : '')}</div>`;
        if (complex) h += `<div class="ex-row sub"><span class="hint">In un oggetto complesso le frecce sono connettori: il layout le ridisegna.</span></div>`;
      }
      left.innerHTML = h;
    }
    function detectSafe() { return st.bytes ? detect(st.name, st.bytes) : null; }
    const setOpt = (path, v) => { const [a, b] = path.split('.'); if (b) st[a === 'dxf' ? 'dxfOpt' : a][b] = v; else st[a] = v; };
    left.addEventListener('change', (e) => {
      const t = e.target, k = t.dataset.opt; if (!k) return;
      setOpt(k, t.type === 'checkbox' ? t.checked : t.value);
      if (['graph.result', 'graph.engine', 'dest'].includes(k)) renderLeft();
      schedule(0);
    });
    left.addEventListener('input', (e) => {
      if (!e.target.classList.contains('im-text')) return;
      st.texts[st.fmt] = e.target.value; schedule(400);
    });
    left.addEventListener('click', (e) => { if (e.target.closest('.im-choose')) { const f = fmtOf(st.fmt); fileInput.accept = f.ext.map(x => '.' + x).join(','); fileInput.value = ''; fileInput.click(); } });
    fileInput.addEventListener('change', async () => { const f = fileInput.files[0]; if (f) await setFile(f.name, new Uint8Array(await f.arrayBuffer())); });
    $('.ex-formats', back).addEventListener('click', (e) => { const b = e.target.closest('.im-fmt'); if (!b) return; st.fmt = b.dataset.fmt; if (st.fmt === 'dxf' && st.layer === 'new' && !st.layerTouched) st.layer = 'file'; renderLeft(); schedule(0); });
    left.addEventListener('change', (e) => { if (e.target.dataset.opt === 'layer') st.layerTouched = true; });
    $('.im-cancel', back).onclick = close;
    $('.im-go', back).onclick = () => go();
    // A file: its format decides the tab (a .dwg goes to DXF); texts go in the text box.
    async function setFile(name, bytes) {
      const f = detect(name, bytes) || st.fmt;
      st.fmt = f;
      if (fmtOf(f).text) { st.texts[f] = decode(bytes); st.names[f] = name; }
      else { st.name = name; st.bytes = bytes; st.dxf = null; st.dxfFor = null; st.dxfOpt.view = 'model'; st.dxfOpt.unit = ''; }
      if (f === 'dxf' && !st.layerTouched) st.layer = 'file';
      renderLeft(); schedule(0);
    }
    function schedule(delay = 250) {
      clearTimeout(timer); prep = null; $('.im-go', back).disabled = true;
      timer = setTimeout(build, delay);
    }
    const titleOf = () => { const f = fmtOf(st.fmt); const n = f.text ? st.names[st.fmt] : st.name; return (n ? n.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '') : '') || (f.text ? f.label : 'Importato'); };
    async function build() {
      const my = ++gen, f = fmtOf(st.fmt);
      const err = $('.im-error', back), meta = $('.im-meta', back), box = $('.im-preview', back), warn = $('.im-warnings', back);
      err.textContent = ''; err.classList.remove('err'); warn.innerHTML = '';
      $('.im-name', back).textContent = '';
      const has = f.text ? !!st.texts[st.fmt].trim() : !!(st.bytes && detect(st.name, st.bytes) === st.fmt);
      if (!has) { meta.textContent = ''; box.innerHTML = `<div class="im-empty">${f.text ? 'Scegli un file o incolla il testo.' : 'Scegli un file.'}</div>`; return; }
      meta.textContent = 'Lettura…';
      const page = targetPage(st.dest), title = titleOf();
      const run = (async () => {
        let frag;
        if (st.fmt === 'svg') frag = await fromSVG(decode(st.bytes), { ...st.svg, layer: st.layer }, title, page);
        else if (st.fmt === 'dxf') {
          if (st.dxfFor !== st.bytes) {
            let text;
            if (isDWG(st.bytes)) { meta.textContent = 'Conversione del DWG…'; text = await dwgToDxf(st.bytes); st.fromDWG = true; } else { text = decode(st.bytes); st.fromDWG = false; }
            st.dxf = await readDXF(text); st.dxfFor = st.bytes;
            if (my === gen) renderLeft();
          }
          frag = fromDXF(st.dxf, { ...st.dxfOpt, unit: st.dxfOpt.unit || st.dxf.unit, layer: st.layer }, title, page);
          if (st.fromDWG) frag.notes.warn('File DWG: convertito in DXF con LibreDWG prima della lettura.');
        } else {
          const g = st.fmt === 'dot' ? await parseDOT(st.texts.dot) : parseMermaid(st.texts.mermaid);
          frag = fromGraph(g, st.graph, title, g.notes);
        }
        return prepare(frag);
      })();
      building = run;
      let p;
      try { p = await run; } catch (e) {
        if (my !== gen) return;
        meta.textContent = ''; box.innerHTML = '';
        err.classList.add('err'); err.textContent = `“${title}” ${e.importer ? e.message : 'non si può importare: ' + e.message}`;
        return;
      } finally { if (building === run) building = null; }
      if (my !== gen) return;
      prep = p;
      $('.im-name', back).textContent = title;
      const b = p.box || { w: 0, h: 0 };
      meta.textContent = `${p.count === 1 ? '1 oggetto' : p.count + ' oggetti'} · ${Math.round(b.w)} × ${Math.round(b.h)} pt` + (p.layers.length > 1 ? ` · ${p.layers.length} livelli` : '') + (p.units && p.units.scale ? ` · scala 1 ${p.units.label.replace(/i$/, 'o')} = ${round(p.units.k, 3)} pt` : '');
      warn.innerHTML = p.notes.map(x => `<li>${esc(x)}</li>`).join('');
      $('.im-go', back).disabled = !p.count;
      try { await preview(p, my); } catch (e) { if (my === gen) box.innerHTML = '<div class="im-empty">Anteprima non disponibile.</div>'; }
    }
    async function preview(p, my) {
      const c = M.newCanvas('Anteprima');
      const copy = M.clone({ layers: p.layers, groups: p.groups, box: p.box });
      const pad = 12, b = copy.box || { x: 0, y: 0, w: 100, h: 100 };
      moveAll(copy, pad - b.x, pad - b.y);
      c.layers = copy.layers.filter(l => l.visible !== false); c.groups = copy.groups;
      // a drawing much larger than the preview: its lines are drawn at least one preview pixel wide
      const kp = 512 / Math.max(b.w + 2 * pad, b.h + 2 * pad, 1);
      if (kp < 1) for (const l of c.layers) for (const o of l.objects) if (o.stroke && o.stroke.type !== 'none') o.stroke.width = Math.max(o.stroke.width || 1, 1.2 / kp);
      c.width = Math.max(20, Math.ceil(b.w + 2 * pad)); c.height = Math.max(20, Math.ceil(b.h + 2 * pad));
      c.grid = { ...c.grid, show: false };
      const png = await window.Exporter.previewPNG(c);
      if (my !== gen) return;
      if (previewURL) URL.revokeObjectURL(previewURL);
      previewURL = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
      $('.im-preview', back).innerHTML = `<img alt="Anteprima" src="${previewURL}">`;
    }
    async function go() {
      if (!prep && (timer || building)) { clearTimeout(timer); timer = 0; if (!building) await build(); else await building.catch(() => {}); for (let i = 0; i < 100 && !prep && building; i++) await new Promise(r => setTimeout(r, 30)); }
      if (!prep || !prep.count) return;
      const f = fmtOf(st.fmt), info = { dest: st.dest, layer: st.layer, title: titleOf(), formatName: st.fmt === 'dxf' && st.fromDWG ? 'DWG' : f.name };
      const p = prep; prep = null;
      close();
      const where = insert(p, info);
      report(info, p, where);
      window.UI && UI.flash && UI.flash(`Importato “${info.title}”.`);
    }
    renderLeft(); schedule(0);
    sheet.focus();
    if (initial.file) setFile(initial.file.name, initial.file.bytes);
    return back;
  }

  window.Importer = { open, FORMATS, detect, parseMermaid, parseDOT, fromSVG, readDXF, fromDXF, fromGraph, prepare, dwgToDxf };
})();
