/* Custom shapes (docs/ANALISI_PANNELLO_STILI.md §3): a definition of our own, normalised to the 0..1 box, kept in
   doc.shapes and listed in the style as "sagoma:<id>"; shared as .ocshapes files; made from a shape of the drawing or
   imported from SVG. A shape that uses one has o.sagoma = id and keeps its outline (Custom, Compound or a built-in
   shape), so it draws without the definition and in Segmento 1.0.
   A group gives a definition with several parts, each with its own style and text (phase 5): inserted as a copy it is
   an ordinary group; as a reference, a closed group (canvas group with sagoma = id) whose parts cannot be edited. */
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
  const users = (id) => (A()?.doc?.canvases || []).flatMap(c => c.layers.flatMap(l => l.objects)).filter(o => o.sagoma === id);
  // Groups that refer to a definition with several parts: [{ c, g }].
  const groupUsers = (id) => (A()?.doc?.canvases || []).flatMap(c => (c.groups || []).filter(g => g.sagoma === id).map(g => ({ c, g })));
  const usedBy = (id) => users(id).length + groupUsers(id).length;
  // The closed group (a reference to a shape with several parts) that contains o, if any.
  function refGroup(o, c = A()?.canvas()) {
    if (!o || !c || !c.groups) return null;
    for (const gid of M.groupChain(c, o)) { const g = M.groupById(c, gid); if (g && g.sagoma) return g; }
    return null;
  }

  // Gives an object the definition's outline and links it to the definition.
  function apply(o, def) {
    const g = geometryOf(def);
    delete o.points; delete o.closed; delete o.polygons; delete o.combined;
    o.shape = g.shape;
    if (g.shape === 'Custom') { o.points = clone(g.points); o.closed = g.closed; }
    if (g.shape === 'Compound') o.polygons = clone(g.polygons);
    o.sagoma = def.id;
    if (def.keepAspect) { o.keepAspect = true; const c = { x: o.x + o.w / 2, y: o.y + o.h / 2 }; o.h = Math.max(4, o.w / def.aspect); o.y = c.y - o.h / 2; }
  }
  // The shapes of a definition with several parts, laid out in a box (not yet in the document).
  function partObjects(def, box) {
    return def.parts.map(p => {
      const [px, py, pw, ph] = p.box;
      const o = A().makeShape(box.x + px * box.w, box.y + py * box.h, Math.max(1, pw * box.w), Math.max(1, ph * box.h), 'shape');
      Object.assign(o, clone(p.style || {}));
      const g = p.geometry;
      o.shape = g.shape;
      if (g.shape === 'Custom') { o.points = clone(g.points); o.closed = g.closed; }
      if (g.shape === 'Compound') o.polygons = clone(g.polygons);
      if (p.role === 'detail') o.fill = { ...(o.fill || {}), type: 'none' };
      o.text = p.text || '';
      return o;
    });
  }
  // Puts the parts in the active layer as one group (a reference when m is 'ref'). Returns the group.
  function placeGroup(def, box, m) {
    const app = A(), c = app.canvas();
    if (app.focusGroup) app.focusGroup = null; // a new group goes on the drawing, not inside what was being edited
    const os = partObjects(def, box), gid = M.uid();
    (c.groups = c.groups || []).push(Object.assign({ id: gid, parent: null, name: def.name }, m === 'ref' ? { sagoma: def.id } : {}));
    for (const o of os) { o.group = gid; app.addObject(o); }
    return { gid, ids: os.map(o => o.id) };
  }
  // A group that refers to a definition with several parts gets its new parts, in its own box and at its place.
  function rebuildGroup(c, g, def) {
    const members = M.groupObjects(c, g.id);
    if (!members.length) return;
    const bb = M.bbox(members, (id) => A().find(id)), layer = c.layers.find(l => l.objects.includes(members[0]));
    const at = layer.objects.indexOf(members[0]);
    const gone = new Set(members.map(o => o.id));
    for (const l of c.layers) l.objects = l.objects.filter(o => !gone.has(o.id));
    // lines that were attached to a part keep their place but are no longer attached
    for (const l of c.layers) for (const o of l.objects) if (o.type === 'line') { if (gone.has(o.from)) delete o.from; if (gone.has(o.to)) delete o.to; }
    const os = partObjects(def, bb); for (const o of os) o.group = g.id;
    layer.objects.splice(Math.min(at, layer.objects.length), 0, ...os);
    g.name = def.name;
  }

  /* ---------- copy or reference (docs/ANALISI_PANNELLO_STILI.md §6, S1–S3) ----------
     Reference: the shape keeps the link (o.sagoma), follows a replaced definition and its outline cannot be edited.
     Copy: the shape gets the outline and no link, and is a shape like any other. The last choice is remembered. */
  const MODE_KEY = 'segmento.sagoma.mode';
  function mode() { try { return localStorage.getItem(MODE_KEY) === 'copy' ? 'copy' : 'ref'; } catch (e) { return 'ref'; } }
  function setMode(m) { try { localStorage.setItem(MODE_KEY, m); } catch (e) { /* this session only */ } }
  function place(o, def, m) { apply(o, def); if (m === 'copy') delete o.sagoma; }
  // The inspector's Shape picker: the selected shapes take the custom shape (one undo step), then the pop-up.
  function applySelection(id) {
    const def = find(id); if (!simple(def)) return;
    const ts = A().targets().filter(o => o.type !== 'line' && !o.isText && !A().isLocked(o) && !o.id.startsWith('style-'));
    if (!ts.length) return;
    const m = mode();
    A().checkpoint();
    for (const o of ts) A().keepMagnets(o, () => place(o, def, m));
    A().changed();
    choose(ts.map(o => o.id), def, m);
  }
  // A shape of the style dropped on the drawing (or double-clicked in the panel): a new shape there.
  function insert(n, p) {
    const app = A(); if (!app.writableLayer()) return null;
    const def = String(n).startsWith('sagoma:') ? find(String(n).slice(7)) : null;
    if (String(n).startsWith('sagoma:') && !def) return null;
    if (!def && !M.SHAPE_NAMES.includes(n)) return null;
    const a = def ? def.aspect : 1, w = a >= 1 ? 100 : 100 * a, h = a >= 1 ? 100 / a : 100;
    const m = mode();
    if (multi(def)) {
      app.checkpoint();
      const r = placeGroup(def, { x: p.x - w / 2, y: p.y - h / 2, w, h }, m);
      app.selection = r.ids; app.changed();
      choose(r.ids, def, m, r.gid);
      return r;
    }
    app.checkpoint();
    const o = app.makeShape(p.x - w / 2, p.y - h / 2, w, h, 'shape');
    if (def) place(o, def, m); else o.shape = n;
    app.addObject(o); app.selection = [o.id]; app.changed();
    if (def) choose([o.id], def, m);
    return o;
  }
  // Turns referenced shapes into copies (one undo step): a shape loses its link, a closed group becomes an ordinary group.
  function unlink(ids) {
    const all = ids.map(id => A().find(id)).filter(o => o && !A().isLocked(o));
    const os = all.filter(o => o.sagoma), gs = [...new Set(all.map(o => refGroup(o)).filter(Boolean))];
    if (!os.length && !gs.length) return;
    A().checkpoint(); for (const o of os) delete o.sagoma; for (const g of gs) delete g.sagoma; A().changed();
  }

  // The pop-up at the top of the drawing: Copy | Reference, the last choice on. Choosing the other one changes the
  // shapes just placed, inside the same undo step; a click anywhere else closes it.
  let pending = null;
  function bar() {
    let el = document.getElementById('sagoma-choice');
    if (!el) {
      el = document.createElement('div'); el.id = 'sagoma-choice'; el.hidden = true; el.setAttribute('role', 'toolbar');
      (document.querySelector('.editor') || document.body).appendChild(el);
      el.addEventListener('click', (e) => { const b = e.target.closest('[data-sg-mode]'); if (b) switchTo(b.dataset.sgMode); });
      document.addEventListener('pointerdown', (e) => { if (pending && !e.target.closest('#sagoma-choice')) close(); }, true);
      document.addEventListener('keydown', (e) => { if (pending && e.key === 'Escape') close(); }, true);
    }
    return el;
  }
  const escH = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function choose(ids, def, m, gid = null) {
    pending = { ids, def, mode: m, gid };
    const el = bar();
    el.innerHTML = `<span class="sg-name">${icon(def, 18)}${escH(def.name)}</span><div class="seg">${['copy', 'ref'].map(k => `<button type="button" data-sg-mode="${k}" class="${k === m ? 'on' : ''}" aria-pressed="${k === m}" title="${escH(tr('shp.mode.' + k + 'Hint'))}">${escH(tr('shp.mode.' + k))}</button>`).join('')}</div>`;
    el.hidden = false;
    // below the command bar (phase U1 put it at the top): the choice must not cover the selection's commands
    const place = () => {
      const cb = document.getElementById('command-bar'), host = el.offsetParent; if (el.hidden) return;
      const r = cb && !cb.hidden && cb.offsetHeight ? cb.getBoundingClientRect() : null;
      el.style.top = r && host ? `${Math.round(r.bottom - host.getBoundingClientRect().top + 8)}px` : '';
    };
    place(); requestAnimationFrame(place);
  }
  function switchTo(m) {
    if (!pending || m === pending.mode) return;
    if (pending.gid) { // several parts: the group becomes (or stops being) a reference
      const g = M.groupById(A().canvas(), pending.gid);
      if (g) { if (m === 'ref') g.sagoma = pending.def.id; else delete g.sagoma; }
      pending.mode = m; setMode(m); A().changed(); choose(pending.ids, pending.def, m, pending.gid);
      return;
    }
    const os = pending.ids.map(id => A().find(id)).filter(Boolean);
    for (const o of os) A().keepMagnets(o, () => { const b = { x: o.x, y: o.y, w: o.w, h: o.h }; place(o, pending.def, m); Object.assign(o, b); });
    pending.mode = m; setMode(m);
    A().changed();
    choose(pending.ids, pending.def, m, null);
  }
  function close() { pending = null; const el = document.getElementById('sagoma-choice'); if (el) el.hidden = true; }

  /* ---------- making a definition ---------- */
  // From a shape of the drawing (its outline, unrotated; flips are applied to Custom and Compound outlines).
  function fromObject(o, name) {
    if (!o || !Kinds.can(o, 'asSagomaPart')) return null; // not a line, not a Computed shape
    let g;
    const fx = (x) => o.flipH ? 1 - x : x, fy = (y) => o.flipV ? 1 - y : y;
    if (o.shape === 'Custom') g = { shape: 'Custom', points: (o.points || []).map(p => [fx(p[0]), fy(p[1]), p[2] ? 1 : 0]), closed: o.closed !== false };
    else if (o.shape === 'Compound') g = { shape: 'Compound', polygons: (o.polygons || []).map(poly => poly.map(ring => ring.map(p => [fx(p[0]), fy(p[1])]))) };
    else g = { shape: M.SHAPE_NAMES.includes(o.shape) ? o.shape : 'Rectangle' };
    return clean({ id: slug(name), name, keepAspect: !!o.keepAspect, aspect: o.w / Math.max(1, o.h), parts: [{ id: 'p1', box: [0, 0, 1, 1], geometry: g, role: 'body' }] });
  }

  // From a group of the drawing: each shape or text becomes a part with its style and text; lines, Computed shapes and
  // images are left out (listed in lost). Returns { def, lost }.
  function fromGroup(objs, name) {
    const lost = new Set(), keep = [];
    for (const o of objs) {
      if (Kinds.is(o, 'line')) { lost.add('lines'); continue; }
      if (Kinds.is(o, 'computed')) { lost.add('computed'); continue; }
      if (o.image) lost.add('image');
      keep.push(o);
    }
    if (!keep.length) return null;
    const bb = M.bbox(keep, (id) => A().find(id)), W = Math.max(1, bb.w), H = Math.max(1, bb.h);
    const parts = keep.map((o, i) => {
      let g;
      if (o.shape === 'Custom') g = { shape: 'Custom', points: o.points || [], closed: o.closed !== false };
      else if (o.shape === 'Compound') g = { shape: 'Compound', polygons: o.polygons || [] };
      else g = { shape: M.SHAPE_NAMES.includes(o.shape) ? o.shape : 'Rectangle' };
      const style = {};
      for (const k of [...STYLE_OBJ, ...Object.keys(STYLE_STR), ...STYLE_NUM, ...STYLE_BOOL]) if (o[k] !== undefined) style[k] = clone(o[k]);
      return { id: 'p' + (i + 1), box: [(o.x - bb.x) / W, (o.y - bb.y) / H, o.w / W, o.h / H], geometry: g, role: 'body', style, text: o.text || '' };
    });
    const def = clean({ id: slug(name), name, keepAspect: true, aspect: W / H, parts });
    if (def && def.parts.length === 1) { // one part left: a simple shape
      return { def: fromObject(keep[0], name), lost: [...lost] };
    }
    return def ? { def, lost: [...lost] } : null;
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
      for (const el of host.querySelectorAll('path,rect,circle,ellipse,polygon,polyline,line')) {
        if (el.closest('defs,clipPath,mask,symbol,marker,pattern')) continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none') continue;
        const fill = cs.fill, stroke = cs.stroke;
        if (fill && fill !== 'none') fills.add(fill);
        let len = 0; try { len = el.getTotalLength(); } catch (e) { len = 0; }
        if (!(len > 0)) continue;
        const m = el.getScreenCTM(); if (!m || !back) continue;
        const ctm = back.multiply(m);
        const n = Math.max(24, Math.min(600, Math.round(len / 1.5))), step = len / n;
        let ring = [], prev = null;
        for (let i = 0; i <= n; i++) {
          const p = el.getPointAtLength(Math.min(len, i * step)).matrixTransform(ctm);
          // a jump means a new subpath (an M in the path): start another outline
          if (prev && Math.hypot(p.x - prev.x, p.y - prev.y) > Math.max(step * 3 * Math.max(Math.abs(ctm.a), Math.abs(ctm.d), 1e-6), 0.5)) { if (ring.length > 1) rings.push({ pts: ring, filled: fill !== 'none' }); ring = []; }
          ring.push([p.x, p.y]); prev = p;
        }
        if (ring.length > 1) rings.push({ pts: ring, filled: fill !== 'none' || stroke === 'none' });
      }
      if (!rings.length) throw new Error(tr('shp.err.svgEmpty'));
      if (fills.size > 1) lost.add('colors');
      let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
      for (const r of rings) for (const [x, y] of r.pts) { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); }
      const w = Math.max(x2 - x1, 1e-6), h = Math.max(y2 - y1, 1e-6), tol = Math.hypot(w, h) * 0.002;
      const norm = (pts) => simplify(pts, tol).map(([x, y]) => [(x - x1) / w, (y - y1) / h]);
      const name = String(fileName || 'SVG').replace(/\.[^.]+$/, '').slice(0, 60) || 'SVG';
      let g;
      if (rings.length === 1 && !rings[0].filled) g = { shape: 'Custom', points: norm(rings[0].pts).map(p => [p[0], p[1], 0]), closed: false };
      else if (rings.length === 1) g = { shape: 'Custom', points: norm(closeRing(rings[0].pts)).map(p => [p[0], p[1], 0]), closed: true };
      else { g = { shape: 'Compound', polygons: [rings.map(r => norm(closeRing(r.pts)))] }; if (rings.some(r => !r.filled)) lost.add('open'); }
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
  const serialize = (list) => JSON.stringify({ format: FORMAT, version: VERSION, shapes: list }, null, 1);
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

  // Custom shapes in the registry of kinds (js/kinds.js): a shape linked to a definition keeps its outline; the parts
  // of a reference to a definition with several parts change neither outline, look nor text; that group is closed.
  window.Kinds?.trait('sagoma', { match: o => o.type !== 'line' && !!o.sagoma, caps: { pointEdit: false } })
    .trait('sagomaPart', { match: o => !!refGroup(o), caps: { textEdit: false, pointEdit: false, modify: false } })
    .group('sagomaRef', { order: 90, match: g => !!g.sagoma, caps: { enter: false } });
  if (window.Commands) {
    const linked = (sel) => sel.some(o => o.sagoma || refGroup(o));
    Commands.define('sagoma.unlink', { label: 'shp.unlink', group: 'structure', applies: linked, enabled: (sel) => sel.some(o => !A().isLocked(o)), run: (sel) => unlink(sel.map(o => o.id)) });
    Commands.decorate('sagoma.unlink', { order: 50, important: true });
    Kinds.bar('sagoma', { shown: ['sagoma.unlink', 'arrange.ungroup', 'arrange.bringToFront', 'arrange.sendToBack'] });
  }
  window.ShapeLib = { FORMAT, VERSION, clean, cleanGeometry, cleanStyle, simple, multi, find, defs, users, groupUsers, usedBy, refGroup, rebuildGroup, fromGroup, apply, applySelection, insert, unlink, mode, setMode, closeChoice: close, fromObject, fromSVG, readFile, merge, serialize, icon, slug, uniqueId };
})();
