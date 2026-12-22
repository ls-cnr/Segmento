/* Custom shapes (docs/ANALISI_PANNELLO_STILI.md §3): a definition of our own, normalised to the 0..1 box, kept in
   doc.shapes and listed in the style as "sagoma:<id>"; made from a shape of the drawing («Save as shape», command bar)
   or imported from an .ocshapes file or an SVG. A shape that takes one gets its outline and is a shape like any other:
   there is no link back. Definitions with several parts (made before 2.0) stay in the document but are not offered. */
(function () {
  'use strict';
  const M = window.Model;
  const tr = (k, p) => window.I18n ? I18n.t(k, p) : k;
  const A = () => window.App;
  const FORMAT = 'segmento-shapes', VERSION = 1;
  const ID = /^[a-z0-9][a-z0-9_-]{0,47}$/i;
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  const in01 = (v) => num(v) && v >= -0.5 && v <= 1.5; // a little room for curves that overshoot the box
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const r4 = (v) => Math.round(v * 10000) / 10000;

  function slug(name) {
    const s = String(name || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    return s || 'sagoma';
  }
  function uniqueId(base, taken) { let id = slug(base), n = 2; while (taken.has(id)) id = `${slug(base)}-${n++}`; return id; }

  /* ---------- the definition ---------- */
  // A valid geometry or null: a built-in shape, a Custom outline or a Compound (several outlines).
  function cleanGeometry(g) {
    if (!g || typeof g !== 'object') return null;
    if (M.SHAPE_NAMES.includes(g.shape)) return { shape: g.shape };
    if (g.shape === 'Custom') {
      const pts = Array.isArray(g.points) ? g.points.filter(p => Array.isArray(p) && in01(p[0]) && in01(p[1])).map(p => [r4(p[0]), r4(p[1]), p[2] ? 1 : 0]) : [];
      if (pts.length < 2 || pts.length > 5000) return null;
      return { shape: 'Custom', points: pts, closed: g.closed !== false };
    }
    if (g.shape === 'Compound') {
      const polys = (Array.isArray(g.polygons) ? g.polygons : []).map(poly => (Array.isArray(poly) ? poly : [])
        .map(ring => (Array.isArray(ring) ? ring : []).filter(p => Array.isArray(p) && in01(p[0]) && in01(p[1])).map(p => [r4(p[0]), r4(p[1])]))
        .filter(ring => ring.length > 2)).filter(poly => poly.length);
      const n = polys.flat(2).length;
      if (!polys.length || n > 20000) return null;
      return { shape: 'Compound', polygons: polys };
    }
    return null;
  }
  // A valid definition or null. Unknown keys are dropped; magnets and textBox are optional.
  function clean(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const name = String(raw.name || raw.id || '').trim().slice(0, 60);
    const id = ID.test(String(raw.id || '')) ? String(raw.id) : slug(name);
    if (!name) return null;
    const list = (Array.isArray(raw.parts) ? raw.parts : []).slice(0, 200);
    const parts = list.map(p => {
      const g = cleanGeometry(p && p.geometry); if (!g) return null;
      const box = Array.isArray(p.box) && p.box.length === 4 && p.box.every(num) && p.box[2] > 0 && p.box[3] > 0 ? p.box.map(r4) : [0, 0, 1, 1];
      return { id: String(p.id || 'p').slice(0, 40), box, geometry: g, role: p.role === 'detail' ? 'detail' : 'body', style: cleanStyle(p.style), text: typeof p.text === 'string' ? p.text.slice(0, 10000) : null };
    }).filter(Boolean);
    if (!parts.length) return null;
    if (parts.length === 1) { parts[0].style = null; parts[0].text = null; } // a simple shape takes its style from the inspector
    const def = { id, name, keepAspect: !!raw.keepAspect, aspect: num(raw.aspect) && raw.aspect > 0.01 && raw.aspect < 100 ? r4(raw.aspect) : 1, parts };
    const mags = Array.isArray(raw.magnets) ? raw.magnets.filter(m => Array.isArray(m) && in01(m[0]) && in01(m[1])).map(m => [r4(m[0]), r4(m[1])]).slice(0, 64) : [];
    if (mags.length) def.magnets = mags;
    if (Array.isArray(raw.textBox) && raw.textBox.length === 4 && raw.textBox.every(in01)) def.textBox = raw.textBox.map(r4);
    return def;
  }
  // The style of a part: only the keys of a shape's style, with plain values (no functions, no nesting beyond one level).
  const STYLE_OBJ = ['fill', 'stroke', 'shadow', 'innerShadow', 'font'];
  const STYLE_STR = { textAlign: ['left', 'center', 'right', 'justify'], vAlign: ['top', 'middle', 'bottom'], textFit: ['overflow', 'clip', 'grow', 'shrink'] };
  const STYLE_NUM = ['radius', 'rotation'], STYLE_BOOL = ['wrap', 'flipH', 'flipV', 'isText'];
  function cleanStyle(s) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
    const out = {};
    for (const k of STYLE_OBJ) {
      const v = s[k]; if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      const o = {};
      for (const [kk, vv] of Object.entries(v).slice(0, 30)) {
        if (!/^[a-zA-Z0-9]{1,30}$/.test(kk)) continue;
        if (typeof vv === 'string') o[kk] = vv.slice(0, 200); else if (num(vv) || typeof vv === 'boolean') o[kk] = vv;
      }
      out[k] = o;
    }
    for (const [k, ok] of Object.entries(STYLE_STR)) if (ok.includes(s[k])) out[k] = s[k];
    for (const k of STYLE_NUM) if (num(s[k])) out[k] = k === 'rotation' ? ((s[k] % 360) + 360) % 360 : Math.max(0, Math.min(1000, s[k]));
    for (const k of STYLE_BOOL) if (typeof s[k] === 'boolean') out[k] = s[k];
    return out;
  }
  const simple = (def) => def && def.parts.length === 1;
  const multi = (def) => def && def.parts.length > 1;
  const geometryOf = (def) => def.parts[0].geometry;

  /* ---------- in the document ---------- */
  const defs = () => (A()?.doc?.shapes || []);
  const find = (id) => defs().find(d => d.id === id) || null;
  // Gives an object the definition's outline (and its own magnets). The object keeps no link to the definition: linked
  // shapes («references») were dropped in 2.0, to be thought again for 3.0.
  function apply(o, def) {
    const g = geometryOf(def);
    delete o.points; delete o.closed; delete o.polygons; delete o.combined;
    o.shape = g.shape;
    if (g.shape === 'Custom') { o.points = clone(g.points); o.closed = g.closed; }
    if (g.shape === 'Compound') o.polygons = clone(g.polygons);
    delete o.outlineMagnets; if (def.magnets?.length) o.outlineMagnets = clone(def.magnets);
    if (def.keepAspect) { o.keepAspect = true; const c = { x: o.x + o.w / 2, y: o.y + o.h / 2 }; o.h = Math.max(4, o.w / def.aspect); o.y = c.y - o.h / 2; }
  }
  // The inspector's Shape picker: the selected shapes take the custom shape (one undo step).
  function applySelection(id) {
    const def = find(id); if (!simple(def)) return;
    const ts = A().targets().filter(o => o.type !== 'line' && !o.isText && !A().isLocked(o) && !o.id.startsWith('style-'));
    if (!ts.length) return;
    A().checkpoint();
    for (const o of ts) A().keepMagnets(o, () => apply(o, def));
    A().changed();
  }

  /* ---------- making a definition ---------- */
  // From a shape of the drawing (its outline, unrotated; flips are applied to Custom and Compound outlines).
  function fromObject(o, name) {
    if (!o || !Kinds.can(o, 'asSagoma')) return null; // not a line, not a Computed shape
    let g;
    const fx = (x) => o.flipH ? 1 - x : x, fy = (y) => o.flipV ? 1 - y : y;
    if (o.shape === 'Custom') g = { shape: 'Custom', points: (o.points || []).map(p => [fx(p[0]), fy(p[1]), p[2] ? 1 : 0]), closed: o.closed !== false };
    else if (o.shape === 'Compound') g = { shape: 'Compound', polygons: (o.polygons || []).map(poly => poly.map(ring => ring.map(p => [fx(p[0]), fy(p[1])]))) };
    else g = { shape: M.SHAPE_NAMES.includes(o.shape) ? o.shape : 'Rectangle' };
    return clean({ id: slug(name), name, keepAspect: !!o.keepAspect, aspect: o.w / Math.max(1, o.h), parts: [{ id: 'p1', box: [0, 0, 1, 1], geometry: g, role: 'body' }] });
  }

  // From an SVG file: every outline is sampled into points (curves become many small segments), simplified, and
  // fitted to the box. Text, images, gradients and colours are lost (they are listed in the result).
  function fromSVG(text, fileName) {
    const parsed = new DOMParser().parseFromString(String(text), 'image/svg+xml');
    const root = parsed.documentElement;
    if (!root || root.nodeName.toLowerCase() !== 'svg' || parsed.querySelector('parsererror')) throw new Error(tr('shp.err.svg'));
    const lost = new Set();
    if (parsed.querySelector('text,tspan,textPath')) lost.add('text');
    if (parsed.querySelector('image')) lost.add('image');
    if (parsed.querySelector('linearGradient,radialGradient,pattern,filter,mask')) lost.add('effects');
    // nothing of the file may run: no scripts, no foreign content, no event handlers, no links
    parsed.querySelectorAll('script,foreignObject,image,a,style,use[href^="http"],iframe').forEach(n => n.remove());
    parsed.querySelectorAll('*').forEach(n => { for (const at of [...n.attributes]) if (/^on/i.test(at.name) || (/href$/i.test(at.name) && !String(at.value).startsWith('#'))) n.removeAttribute(at.name); });
    const NS = 'http://www.w3.org/2000/svg';
    const host = document.createElementNS(NS, 'svg');
    host.setAttribute('width', '1000'); host.setAttribute('height', '1000');
    host.style.cssText = 'position:fixed;left:-20000px;top:0;visibility:hidden;pointer-events:none';
    host.appendChild(document.importNode(root, true));
    document.body.appendChild(host);
    try {
      const rings = [], fills = new Set();
      const back = host.getScreenCTM()?.inverse();
      // the page of the file, in the same coordinates: a plain rectangle that covers it, drawn first, is the background
      // that exporters add (ours too), not an outline
      const page = (() => {
        const svg = host.firstElementChild, vb = svg.viewBox?.baseVal, probe = document.createElementNS(NS, 'rect');
        svg.appendChild(probe); const m = probe.getScreenCTM(); probe.remove();
        const b = vb && vb.width ? vb : { x: 0, y: 0, width: parseFloat(svg.getAttribute('width')), height: parseFloat(svg.getAttribute('height')) };
        if (!m || !back || !(b.width > 0 && b.height > 0)) return null;
        const k = back.multiply(m), at = (x, y) => new DOMPoint(x, y).matrixTransform(k), a = at(b.x, b.y), z = at(b.x + b.width, b.y + b.height);
        return { x1: a.x, y1: a.y, x2: z.x, y2: z.y, tol: Math.hypot(z.x - a.x, z.y - a.y) * 0.005 };
      })();
      const covers = (pts) => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
        return Math.min(...xs) <= page.x1 + page.tol && Math.min(...ys) <= page.y1 + page.tol && Math.max(...xs) >= page.x2 - page.tol && Math.max(...ys) >= page.y2 - page.tol; };
      for (const el of host.querySelectorAll('path,rect,circle,ellipse,polygon,polyline,line')) {
        if (el.closest('defs,clipPath,mask,symbol,marker,pattern')) continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none') continue;
        const fill = cs.fill, stroke = cs.stroke;
        let len = 0; try { len = el.getTotalLength(); } catch (e) { len = 0; }
        if (!(len > 0)) continue;
        const m = el.getScreenCTM(); if (!m || !back) continue;
        const ctm = back.multiply(m);
        const n = Math.max(24, Math.min(600, Math.round(len / 1.5))), step = len / n;
        const outline = /^(rect|circle|ellipse|polygon)$/i.test(el.nodeName), found = [];
        let ring = [], prev = null;
        for (let i = 0; i <= n; i++) {
          const p = el.getPointAtLength(Math.min(len, i * step)).matrixTransform(ctm);
          // a jump means a new subpath (an M in the path): start another outline
          if (prev && Math.hypot(p.x - prev.x, p.y - prev.y) > Math.max(step * 3 * Math.max(Math.abs(ctm.a), Math.abs(ctm.d), 1e-6), 0.5)) { if (ring.length > 1) found.push(ring); ring = []; }
          ring.push([p.x, p.y]); prev = p;
        }
        if (ring.length > 1) found.push(ring);
        const back0 = page && !rings.length && /^rect$/i.test(el.nodeName) && stroke === 'none' && found.length === 1 && covers(found[0]);
        if (!back0 && fill && fill !== 'none') fills.add(fill);
        for (const pts of found) {
          const a = pts[0], b = pts[pts.length - 1];
          rings.push({ pts, closed: outline || fill !== 'none' || stroke === 'none' || Math.hypot(a[0] - b[0], a[1] - b[1]) < step * 0.05, page: back0 });
        }
      }
      if (rings.length > 1 && rings[0].page) rings.shift();
      if (!rings.length) throw new Error(tr('shp.err.svgEmpty'));
      if (fills.size > 1) lost.add('colors');
      let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
      for (const r of rings) for (const [x, y] of r.pts) { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); }
      const w = Math.max(x2 - x1, 1e-6), h = Math.max(y2 - y1, 1e-6), tol = Math.hypot(w, h) * 0.002;
      const norm = (pts) => simplify(pts, tol).map(([x, y]) => [(x - x1) / w, (y - y1) / h]);
      const name = String(fileName || 'SVG').replace(/\.[^.]+$/, '').slice(0, 60) || 'SVG';
      let g;
      if (rings.length === 1 && !rings[0].closed) g = { shape: 'Custom', points: norm(rings[0].pts).map(p => [p[0], p[1], 0]), closed: false };
      else if (rings.length === 1) g = { shape: 'Custom', points: norm(closeRing(rings[0].pts)).map(p => [p[0], p[1], 0]), closed: true };
      else { g = { shape: 'Compound', polygons: [rings.map(r => norm(closeRing(r.pts)))] }; if (rings.some(r => !r.closed)) lost.add('open'); }
      const def = clean({ id: slug(name), name, keepAspect: true, aspect: w / h, parts: [{ id: 'p1', geometry: g }] });
      if (!def) throw new Error(tr('shp.err.svgEmpty'));
      return { def, lost: [...lost] };
    } finally { host.remove(); }
  }
  const closeRing = (pts) => { const a = pts[0], b = pts[pts.length - 1]; return Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6 ? pts.slice(0, -1) : pts; };
  // Ramer–Douglas–Peucker
  function simplify(pts, tol) {
    if (pts.length < 3) return pts;
    const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
    const stack = [[0, pts.length - 1]];
    while (stack.length) {
      const [a, b] = stack.pop(); let far = -1, dmax = tol;
      const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-9;
      for (let i = a + 1; i < b; i++) { const d = Math.abs(dy * (pts[i][0] - ax) - dx * (pts[i][1] - ay)) / L; if (d > dmax) { dmax = d; far = i; } }
      if (far >= 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
    }
    return pts.filter((_, i) => keep[i]);
  }

  /* ---------- files ---------- */
  // Custom shapes from a file: .ocshapes, .ocstyle (version 2), a Segmento document (.oc) or an SVG.
  // Returns { defs, lost } or throws with a message for the user.
  async function readFile(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) { // a ZIP: a Segmento document
      const d = (await window.OgClone.read(bytes)).doc;
      return { defs: (d.shapes || []).map(clean).filter(Boolean), lost: [] };
    }
    const text = new TextDecoder().decode(bytes).replace(/^﻿/, '');
    if (/^\s*</.test(text)) { const r = fromSVG(text, file.name); return { defs: [r.def], lost: r.lost }; }
    let data; try { data = JSON.parse(text); } catch (e) { throw new Error(tr('shp.err.notShapes', { name: file.name })); }
    const raw = data?.format === FORMAT ? data.shapes : data?.format === 'segmento-style' ? data.customShapes : null;
    if (!Array.isArray(raw)) throw new Error(tr('shp.err.notShapes', { name: file.name }));
    const ok = raw.map(clean).filter(Boolean);
    return { defs: ok, lost: [], skipped: raw.length - ok.length };
  }
  // Adds definitions to a document, renaming an id already used by a different definition. Returns the ids.
  function merge(doc, list) {
    doc.shapes = doc.shapes || [];
    const taken = new Set(doc.shapes.map(d => d.id)), ids = [];
    for (const def of list) {
      const same = doc.shapes.find(d => d.id === def.id);
      if (same && JSON.stringify(same) === JSON.stringify(def)) { ids.push(def.id); continue; }
      const d = clone(def); if (same) d.id = uniqueId(def.name, taken);
      taken.add(d.id); doc.shapes.push(d); ids.push(d.id);
    }
    return ids;
  }

  // A small drawing of a definition (the panel, the inspector).
  function icon(def, size = 22) {
    if (!def) return '';
    const W = 20, H = 16, a = def.aspect || 1, bw = a >= W / H ? W : H * a, bh = a >= W / H ? W / a : H, ox = (W - bw) / 2, oy = (H - bh) / 2;
    const paths = def.parts.map(p => {
      const g = p.geometry; if (!M.SHAPES[g.shape]) return '';
      const [px, py, pw, ph] = simple(def) ? [0, 0, 1, 1] : p.box, w = simple(def) ? W : pw * bw, h = simple(def) ? H : ph * bh;
      const x = simple(def) ? 0 : ox + px * bw, y = simple(def) ? 0 : oy + py * bh, rot = p.style?.rotation ? ` rotate(${p.style.rotation} ${w / 2} ${h / 2})` : '';
      return `<path transform="translate(${r4(x)} ${r4(y)})${rot}" d="${M.SHAPES[g.shape](Math.max(0.5, w), Math.max(0.5, h), 0, g)}"/>`;
    }).join('');
    return `<svg viewBox="-2 -2 24 20" width="${size}" height="${Math.round(size * 20 / 24)}"><g fill="none" stroke="currentColor" stroke-width="${simple(def) ? 1.3 : 1}" fill-rule="evenodd">${paths}</g></svg>`;
  }

  /* ---------- «Save as shape» (command bar) ----------
     One shape of the drawing becomes a shape of the style and of the Shape picker. The name is asked in the command bar. */
  const target = (sel) => (sel.length === 1 && Kinds.can(sel[0], 'asSagoma') ? sel[0] : null);
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sameName = (name) => defs().find(d => simple(d) && d.name.toLowerCase() === name.trim().toLowerCase()) || null;
  let saving = null; // the id of the shape being saved
  const SaveShape = {
    panel() {
      let el = document.getElementById('save-shape-bar');
      if (el) return el;
      el = document.createElement('div'); el.id = 'save-shape-bar'; el.className = 'grid-copy select-bar save-shape-bar'; el.hidden = true; el.setAttribute('role', 'dialog');
      window.CommandBar.slot().append(el);
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
      el.addEventListener('input', () => this.update());
      el.addEventListener('click', (e) => { if (e.target.closest('[data-ss-save]')) this.save(); else if (e.target.closest('[data-ss-cancel]')) this.close(); });
      el.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== 'Escape') return;
        e.preventDefault(); e.stopPropagation(); if (e.key === 'Enter' && !e.target.closest('[data-ss-cancel]')) this.save(); else this.close();
      });
      // another selection: the panel closes
      A().on(() => { if (saving && (A().selection.length !== 1 || A().selection[0] !== saving)) this.close(); });
      return el;
    },
    open(o) {
      window.PasteStyle?.close(); window.SelectMore?.close();
      saving = o.id;
      const el = this.panel(), name = String(o.name || o.text || '').trim().split('\n')[0].slice(0, 60) || tr('shp.defaultName');
      el.setAttribute('aria-label', tr('shp.saveSel'));
      el.innerHTML = `<b>${esc(tr('cb.short.shape.saveAs'))}</b><label>${esc(tr('shp.name'))} <input type="text" data-ss-name maxlength="60" value="${esc(name)}"></label>
        <span class="hint" data-ss-note></span>
        <span class="cb-foot"><button type="button" class="push" data-ss-cancel>${esc(tr('common.cancel'))}</button><button type="button" class="push primary" data-ss-save></button></span>`;
      el.hidden = false; this.update(); window.CommandBar.render();
      const i = el.querySelector('[data-ss-name]'); i.focus(); i.select();
    },
    update() {
      const el = this.panel(), v = el.querySelector('[data-ss-name]').value, same = sameName(v), b = el.querySelector('[data-ss-save]');
      el.querySelector('[data-ss-note]').textContent = same ? tr('shp.replaceNote', { name: same.name }) : tr('shp.saveNote');
      b.textContent = tr(same ? 'shp.replace' : 'shp.save'); b.disabled = !v.trim();
    },
    save() {
      const o = saving && A().find(saving), name = this.panel().querySelector('[data-ss-name]').value.trim(); if (!o || !name) return;
      const def = fromObject(o, name), same = sameName(name); if (!def) return;
      window.StyleKit.withDoc((k, doc) => {
        doc.shapes = doc.shapes || [];
        if (same) { def.id = same.id; def.name = same.name; doc.shapes[doc.shapes.findIndex(d => d.id === same.id)] = def; }
        else { def.id = uniqueId(name, new Set(doc.shapes.map(d => d.id))); doc.shapes.push(def); }
        if (!k.shapes.includes('sagoma:' + def.id)) k.shapes.push('sagoma:' + def.id);
      });
      this.close();
      window.UI?.flash?.(tr(same ? 'shp.replaced' : 'shp.saved', { name: def.name }));
    },
    close() { saving = null; const el = document.getElementById('save-shape-bar'); if (el) el.hidden = true; window.CommandBar?.render(); },
  };
  window.SaveShape = SaveShape;
  window.Commands?.define('shape.saveAs', { label: 'shp.saveSel', group: 'structure', icon: 'saveShape', applies: (sel) => !!target(sel), enabled: (sel) => !!target(sel), run: (sel) => { const o = target(sel); if (o) SaveShape.open(o); } });

  window.ShapeLib = { FORMAT, VERSION, clean, cleanGeometry, cleanStyle, simple, multi, find, defs, apply, applySelection, fromObject, fromSVG, readFile, merge, icon, slug, uniqueId };
})();
