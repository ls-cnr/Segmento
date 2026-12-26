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

/* Document model, defaults, geometry helpers and undo history. */
(function () {
  let nextId = 1;
  const uid = (p = 'o') => `${p}${Date.now().toString(36)}${(nextId++).toString(36)}`;
  const clone = (o) => JSON.parse(JSON.stringify(o));

  // One Letter page worth of canvas, measured in points.
  const PAGE_W = 576, PAGE_H = 733;
  // The size of one page of an area (or of the Document's master): upright, or lying when orientation is 'landscape'.
  const pageSize = (c) => (c && c.orientation === 'landscape' ? { w: PAGE_H, h: PAGE_W } : { w: PAGE_W, h: PAGE_H });

  // the name of a unit in the interface language
  const unitName = (k) => (window.I18n && I18n.has('unit.' + k) ? I18n.t('unit.' + k) : k);
  const UNITS = {
    pt: { get label() { return unitName('pt'); }, abbr: 'pt', f: 1 },
    px: { get label() { return unitName('px'); }, abbr: 'px', f: 1 },
    pc: { get label() { return unitName('pc'); }, abbr: 'p', f: 12 },
    in: { get label() { return unitName('in'); }, abbr: 'in', f: 72 },
    cm: { get label() { return unitName('cm'); }, abbr: 'cm', f: 28.3465 },
    mm: { get label() { return unitName('mm'); }, abbr: 'mm', f: 2.83465 },
  };
  // The unit lengths are shown in for an area (or the Document's master values): its unit and its scale, the
  // points (px at 100%) that make one unit. Without a scale it is the unit's real size (1 cm = 28.35 pt).
  function measure(c) {
    const key = c && UNITS[c.units] ? c.units : 'pt', u = UNITS[key];
    return { ...u, key, f: c && c.scale > 0 ? c.scale : u.f };
  }
  // A new unit keeps the drawing's scale: 5 px = 1 cm becomes 0.5 px = 1 mm.
  function setUnits(c, units) {
    const ratio = measure(c).f / measure({ units: c.units }).f;
    c.units = units;
    if (Math.abs(ratio - 1) < 1e-9) delete c.scale; else c.scale = ratio * UNITS[units].f;
  }

  /* ---------- shadows ----------
   * shadow (outer: behind or in front of the object) and innerShadow (inside the shape, multiplied over it):
   * { type, color, opacity (0–1), blur (the radius, pt), distance (pt), angle (where the light comes from, in degrees
   * clockwise from the right, like every angle of the app: 270 = from above, so the shadow falls below), spread (0–1:
   * the part of the radius that stays solid before fading) }. The light is the page's: it does not turn with the object.
   * The inspector shows where the shadow falls instead, the opposite side (its dial: 0 up, 180 down): see shadowFields in js/inspector-schema.js. */
  const SHADOW = { type: 'none', color: '#000000', opacity: 0.45, blur: 4, distance: 2, angle: 270, spread: 0 };
  const INNER_SHADOW = { type: 'none', color: '#000000', opacity: 0.5, blur: 6, distance: 3, angle: 270, spread: 0 };
  // The shadow's offset in the object's own frame (turned back by its rotation). Old shadows with dx/dy still read.
  function shadowOffset(s, rotation) {
    let dx, dy;
    if (s && (s.distance != null || s.angle != null)) { const d = +s.distance || 0, a = (+s.angle || 0) * Math.PI / 180; dx = -Math.cos(a) * d; dy = -Math.sin(a) * d; }
    else { dx = +(s && s.dx) || 0; dy = +(s && s.dy) || 0; }
    if (rotation) { const r = -rotation * Math.PI / 180, c = Math.cos(r), n = Math.sin(r); [dx, dy] = [dx * c - dy * n, dx * n + dy * c]; }
    return { dx: Math.round(dx * 1000) / 1000 || 0, dy: Math.round(dy * 1000) / 1000 || 0 };
  }
  // Old shadows (dx, dy) become distance and angle, anywhere in a document or a style.
  function upgradeShadows(node) {
    if (!node || typeof node !== 'object') return node;
    if (Array.isArray(node)) { node.forEach(upgradeShadows); return node; }
    const s = node.shadow;
    if (s && typeof s === 'object' && s.distance == null && ('dx' in s || 'dy' in s)) {
      const dx = +s.dx || 0, dy = +s.dy || 0;
      s.distance = Math.round(Math.hypot(dx, dy) * 100) / 100;
      s.angle = s.distance ? Math.round((Math.atan2(-dy, -dx) * 180 / Math.PI + 360) % 360) : 270;
      if (s.spread == null) s.spread = 0;
      delete s.dx; delete s.dy;
    }
    for (const k in node) if (k !== 'textShadow' && node[k] && typeof node[k] === 'object') upgradeShadows(node[k]);
    return node;
  }

  // The opacity of a shape's fill, 0–1: fill.opacity, absent in files written before it existed (opaque).
  const fillOpacity = (o) => { const a = o && o.fill ? +o.fill.opacity : NaN; return Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 1; };
  const defaultShapeStyle = () => ({
    fill: { type: 'none', color: '#ffffff', color2: '#b8c8dc', angle: 90 },
    stroke: { type: 'single', color: '#000000', width: 1, pattern: 'solid' },
    shadow: { ...SHADOW },
    innerShadow: { ...INNER_SHADOW },
    font: { family: 'Helvetica', size: 12, color: '#000000', bold: false, italic: false, underline: false },
    textAlign: 'center', vAlign: 'middle', wrap: true, textFit: 'overflow',
    radius: 0,
  });

  const defaultLineStyle = () => ({
    stroke: { type: 'single', color: '#000000', width: 1, pattern: 'solid' },
    shadow: { ...SHADOW },
    lineType: 'straight', head: 'none', tail: 'none', headScale: 1, tailScale: 1, linkEndSizes: false, radius: 1, hops: 'none',
  });

  const defaultTextStyle = () => Object.assign(defaultShapeStyle(), {
    fill: { type: 'none', color: '#ffffff', color2: '#b8c8dc', angle: 90 },
    stroke: { type: 'none', color: '#000000', width: 1, pattern: 'solid' },
    textAlign: 'left', textFit: 'resize',
  });

  // User defaults ("Set Current as Default Settings"), applied to every new canvas and document.
  let DEFAULTS = null;
  const tr = (k, p) => window.I18n ? I18n.t(k, p) : k;
  function setDefaults(d) { DEFAULTS = d || null; }

  function newCanvas(name) {
    const c = {
      id: uid('c'), name,
      mode: 'flexible', pagesX: 1, pagesY: 1, width: PAGE_W, height: PAGE_H,
      showPageBreaks: true,
      fill: { type: 'solid', color: '#ffffff' },
      units: 'pt',
      grid: { major: 72, minor: 8, snap: false, show: false, showMajor: true, front: false, print: false },
      guides: [],
      notes: '',
      layers: [newLayer(tr('layer.defaultName', { n: 1 }))],
    };
    if (DEFAULTS && DEFAULTS.canvas) Object.assign(c, clone(DEFAULTS.canvas));
    return c;
  }
  /* ---------- Document → Area inheritance ----------
     The Document holds master values (doc.master) for these Inspector sections. Each area records,
     per section, whether it inherits them (canvas.inherit[section] === true) or keeps its own values.
     Inherited values are copied into the area, so rendering and export read the area as before. */
  const INHERITED = {
    csize: ['mode', 'orientation', 'minPagesX', 'minPagesY', 'showPageBreaks'],
    units: ['units', 'scale'],
    grid: ['grid'],
    cfill: ['fill'],
  };
  const SECTIONS = Object.keys(INHERITED);
  function sectionOf(path) {
    const k = String(path).split('.')[0];
    if (k === 'pagesX' || k === 'pagesY') return 'csize';
    return SECTIONS.find(s => INHERITED[s].includes(k)) || null;
  }
  function masterFrom(c) {
    const fixed = c.mode === 'fixed';
    const px = Math.max(1, fixed ? c.pagesX : (c.minPagesX || 1)), py = Math.max(1, fixed ? c.pagesY : (c.minPagesY || 1));
    return { mode: c.mode, ...(c.orientation === 'landscape' ? { orientation: 'landscape' } : {}), minPagesX: px, minPagesY: py, pagesX: px, pagesY: py, showPageBreaks: c.showPageBreaks !== false, units: c.units, scale: c.scale, grid: clone(c.grid), fill: clone(c.fill) };
  }
  const sectionValue = (c, s) => JSON.stringify(s === 'csize'
    ? [c.mode, c.orientation === 'landscape', c.showPageBreaks !== false, Math.max(1, c.mode === 'fixed' ? c.pagesX : (c.minPagesX || 1)), Math.max(1, c.mode === 'fixed' ? c.pagesY : (c.minPagesY || 1))]
    : INHERITED[s].map(k => c[k]));
  function setOrientation(c, v) { if (v === 'landscape') c.orientation = v; else delete c.orientation; } // upright is not written
  function sizePages(c) { const pg = pageSize(c); c.width = c.pagesX * pg.w; c.height = c.pagesY * pg.h; }
  function applySection(c, master, s) {
    if (s === 'csize') {
      c.mode = master.mode; c.showPageBreaks = master.showPageBreaks; setOrientation(c, master.orientation);
      c.minPagesX = master.minPagesX; c.minPagesY = master.minPagesY;
      if (c.mode === 'fixed') { c.pagesX = master.minPagesX; c.pagesY = master.minPagesY; sizePages(c); }
      return;
    }
    for (const k of INHERITED[s]) { if (master[k] === undefined) delete c[k]; else c[k] = clone(master[k]); }
  }
  // Older documents have no master: it is taken from the first area, and each area inherits the
  // sections whose values already match it.
  function ensureInheritance(doc) {
    if (!doc || !doc.canvases || !doc.canvases.length) return doc;
    if (!doc.master) doc.master = masterFrom(doc.canvases[0]);
    for (const c of doc.canvases) {
      if (!c.inherit) c.inherit = {};
      for (const s of SECTIONS) if (typeof c.inherit[s] !== 'boolean') c.inherit[s] = sectionValue(c, s) === sectionValue(doc.master, s);
    }
    return doc;
  }
  function applyMaster(doc) {
    ensureInheritance(doc);
    for (const c of doc.canvases) for (const s of SECTIONS) if (c.inherit[s]) applySection(c, doc.master, s);
  }
  function inheritAll(doc, c) {
    ensureInheritance(doc);
    c.inherit = Object.fromEntries(SECTIONS.map(s => [s, true]));
    for (const s of SECTIONS) applySection(c, doc.master, s);
  }
  function resetSection(doc, c, s) {
    ensureInheritance(doc);
    c.inherit[s] = true; applySection(c, doc.master, s);
  }
  // The other way: the area's own values become the Document's, and so reach every area that inherits them.
  function pushSection(doc, c, s) {
    ensureInheritance(doc);
    const m = doc.master;
    if (s === 'csize') {
      const fixed = c.mode === 'fixed';
      m.mode = c.mode; m.showPageBreaks = c.showPageBreaks !== false; setOrientation(m, c.orientation);
      m.minPagesX = m.pagesX = Math.max(1, fixed ? c.pagesX : (c.minPagesX || 1));
      m.minPagesY = m.pagesY = Math.max(1, fixed ? c.pagesY : (c.minPagesY || 1));
    } else for (const k of INHERITED[s]) { if (c[k] === undefined) delete m[k]; else m[k] = clone(c[k]); }
    c.inherit[s] = true;
    applyMaster(doc);
  }

  /* ---------- groups ----------
   * Objects stay flat in their layers; o.group names the group that directly contains the object.
   * canvas.groups lists the groups: { id, parent, name }, parent being the enclosing group (or null).
   * A "unit" is what a click selects: an object, or the outermost group around it below the focus group. */
  const groupList = (c) => c.groups || [];
  const groupById = (c, id) => groupList(c).find(g => g.id === id) || null;
  const canvasObjects = (c) => c.layers.flatMap(l => l.objects);
  // Groups around o, innermost first.
  function groupChain(c, o) {
    const out = []; let g = o && o.group;
    while (g && !out.includes(g)) { out.push(g); g = groupById(c, g)?.parent || null; }
    return out;
  }
  // Ancestors of a group, itself first.
  function groupAncestry(c, gid) {
    const out = []; let g = gid;
    while (g && !out.includes(g)) { out.push(g); g = groupById(c, g)?.parent || null; }
    return out;
  }
  // The unit of o seen from inside `focus` (null = the canvas): a group id, o.id itself, or null if o is outside focus.
  function unitOf(c, o, focus = null) {
    const chain = groupChain(c, o);
    if (focus) { const i = chain.indexOf(focus); if (i < 0) return null; return i === 0 ? o.id : chain[i - 1]; }
    return chain.length ? chain[chain.length - 1] : o.id;
  }
  const isGroupId = (c, id) => !!groupById(c, id);
  function groupObjects(c, gid) { return canvasObjects(c).filter(o => groupChain(c, o).includes(gid)); }
  // Objects that make up a unit (group or object).
  function unitObjects(c, unit) { return isGroupId(c, unit) ? groupObjects(c, unit) : canvasObjects(c).filter(o => o.id === unit); }
  // Direct children of a group (or of the canvas when gid is null): sub-group ids and object ids.
  function groupChildren(c, gid) {
    return [...groupList(c).filter(g => (g.parent || null) === gid).map(g => g.id),
      ...canvasObjects(c).filter(o => (o.group || null) === gid).map(o => o.id)];
  }
  // Drops empty groups and dissolves groups left with a single child into their parent. Returns true if it changed.
  function cleanupGroups(c) {
    if (!c.groups) return false;
    let changed = false;
    for (let again = true; again;) {
      again = false;
      const objs = canvasObjects(c);
      for (const o of objs) if (o.group && !groupById(c, o.group)) { delete o.group; again = changed = true; }
      for (const g of c.groups) if (g.parent && !groupById(c, g.parent)) { g.parent = null; again = changed = true; }
      for (const g of [...c.groups]) {
        const kids = groupChildren(c, g.id);
        if (kids.length > 1 || (g.layout && kids.length)) continue; // a complex object keeps its group while it has members
        for (const o of objs) if (o.group === g.id) { if (g.parent) o.group = g.parent; else delete o.group; }
        for (const h of c.groups) if (h.parent === g.id) h.parent = g.parent || null;
        c.groups = c.groups.filter(x => x !== g); again = changed = true;
      }
    }
    if (!c.groups.length) delete c.groups;
    return changed;
  }

  function newLayer(name) {
    return { id: uid('l'), name, visible: true, printable: true, locked: false, objects: [] };
  }
  function newDocument() {
    const d = {
      title: tr('doc.untitled'),
      margins: { usePrinter: true, top: 18, right: 18, bottom: 18, left: 18 },
      info: { subject: '', copyright: '', version: '', description: '', authors: '' },
      canvases: [newCanvas(tr('canvas.defaultName', { n: 1 }))],
    };
    if (DEFAULTS && DEFAULTS.document) Object.assign(d, clone(DEFAULTS.document));
    d.master = masterFrom(d.canvases[0]);
    d.canvases[0].inherit = Object.fromEntries(SECTIONS.map(s => [s, true]));
    return d;
  }

  /* ---------- shape geometry ---------- */
  // Each generator returns an SVG path for a w×h box at origin.
  // Polygons: the corner radius rounds every corner (through the Custom outline, which clamps it to half of each side).
  const P = (pts, w, h, r) => r > 0 ? customPath(pts.map(([x, y]) => [x, y, 0]), w, h, true, r)
    : 'M' + pts.map(([x, y]) => `${(x * w).toFixed(2)} ${(y * h).toFixed(2)}`).join(' L') + ' Z';
  const SHAPES = {
    // a Computed shape (js/computed.js): its box is the outline lines attach to and the area that selects it
    Computed: (w, h) => `M0 0 H${w} V${h} H0 Z`,
    Rectangle: (w, h, r) => {
      r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
      if (!r) return `M0 0 H${w} V${h} H0 Z`;
      return `M${r} 0 H${w - r} A${r} ${r} 0 0 1 ${w} ${r} V${h - r} A${r} ${r} 0 0 1 ${w - r} ${h} H${r} A${r} ${r} 0 0 1 0 ${h - r} V${r} A${r} ${r} 0 0 1 ${r} 0 Z`;
    },
    Circle: (w, h) => `M0 ${h / 2} A${w / 2} ${h / 2} 0 1 1 ${w} ${h / 2} A${w / 2} ${h / 2} 0 1 1 0 ${h / 2} Z`,
    Diamond: (w, h, r) => P([[.5, 0], [1, .5], [.5, 1], [0, .5]], w, h, r),
    Triangle: (w, h, r) => P([[.5, 0], [1, 1], [0, 1]], w, h, r),
    RightTriangle: (w, h, r) => P([[0, 0], [1, 1], [0, 1]], w, h, r),
    Pentagon: (w, h, r) => P([[.5, 0], [1, .38], [.81, 1], [.19, 1], [0, .38]], w, h, r),
    Hexagon: (w, h, r) => P([[.25, 0], [.75, 0], [1, .5], [.75, 1], [.25, 1], [0, .5]], w, h, r),
    Octagon: (w, h, r) => P([[.29, 0], [.71, 0], [1, .29], [1, .71], [.71, 1], [.29, 1], [0, .71], [0, .29]], w, h, r),
    Parallelogram: (w, h, r) => P([[.2, 0], [1, 0], [.8, 1], [0, 1]], w, h, r),
    Trapezoid: (w, h, r) => P([[.2, 0], [.8, 0], [1, 1], [0, 1]], w, h, r),
    Cross: (w, h, r) => P([[.33, 0], [.67, 0], [.67, .33], [1, .33], [1, .67], [.67, .67], [.67, 1], [.33, 1], [.33, .67], [0, .67], [0, .33], [.33, .33]], w, h, r),
    Star: (w, h, r) => {
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? .19 : .5;
        pts.push([.5 + Math.cos(a) * rr, .52 + Math.sin(a) * rr * 1.05]);
      }
      return P(pts, w, h, r);
    },
    Arrow: (w, h, r) => P([[0, .3], [.62, .3], [.62, 0], [1, .5], [.62, 1], [.62, .7], [0, .7]], w, h, r),
    DoubleArrow: (w, h, r) => P([[0, .5], [.25, 0], [.25, .3], [.75, .3], [.75, 0], [1, .5], [.75, 1], [.75, .7], [.25, .7], [.25, 1]], w, h, r),
    Cylinder: (w, h) => {
      const e = Math.min(h * .12, 14);
      return `M0 ${e} A${w / 2} ${e} 0 0 1 ${w} ${e} V${h - e} A${w / 2} ${e} 0 0 1 0 ${h - e} Z M0 ${e} A${w / 2} ${e} 0 0 0 ${w} ${e}`;
    },
    Document: (w, h) => `M0 0 H${w} V${h * .86} C${w * .75} ${h * .7} ${w * .25} ${h * 1.04} 0 ${h * .9} Z`,
    Cloud: (w, h) => `M${w * .25} ${h * .85} C${w * -.05} ${h * .85} ${w * -.02} ${h * .45} ${w * .2} ${h * .45} C${w * .18} ${h * .1} ${w * .55} ${h * .02} ${w * .62} ${h * .28} C${w * .78} ${h * .12} ${w * 1.02} ${h * .3} ${w * .9} ${h * .5} C${w * 1.08} ${h * .6} ${w * 1.02} ${h * .88} ${w * .78} ${h * .85} Z`,
    Note: (w, h) => { const c = Math.min(w, h) * .18; return `M0 0 H${w - c} L${w} ${c} V${h} H0 Z M${w - c} 0 V${c} H${w}`; },
    Callout: (w, h, r) => P([[0, 0], [1, 0], [1, .72], [.42, .72], [.22, 1], [.26, .72], [0, .72]], w, h, r),
    Terminator: (w, h) => SHAPES.Rectangle(w, h, h / 2),
    // Result of a shape operation: o.polygons = [[outer ring, hole rings...], ...], points normalised to the box.
    Compound: (w, h, r, o) => ((o && o.polygons) || []).flatMap(poly => poly).filter(ring => ring.length > 2)
      .map(ring => 'M' + ring.map(p => `${(p[0] * w).toFixed(2)} ${(p[1] * h).toFixed(2)}`).join(' L') + ' Z').join(' '),
    Custom: (w, h, r, o) => customPath((o && o.points) || [], w, h, !(o && o.closed === false), r),
  };
  /* Custom outline: points [x, y, smooth] normalised to the box. Sharp points are corners (rounded by r when both
   * sides are straight), smooth points get Catmull-Rom tangents so the curve passes through them. */
  function customPath(pts, w, h, closed, r = 0) {
    const n = pts.length;
    if (n < 2) return '';
    const A = pts.map(p => ({ x: p[0] * w, y: p[1] * h, s: !!p[2] }));
    const f = (v) => +v.toFixed(2), at = (i) => A[(i + n) % n];
    const has = (i) => closed || (i >= 0 && i < n);
    const tan = A.map((p, i) => {
      if (!p.s) return { x: 0, y: 0 };
      const a = has(i - 1) ? at(i - 1) : p, b = has(i + 1) ? at(i + 1) : p;
      return { x: (b.x - a.x) / 6, y: (b.y - a.y) / 6 };
    });
    const straight = (i, j) => !A[i].s && !A[j].s;
    const round = A.map((p, i) => {
      if (!(r > 0) || p.s || !has(i - 1) || !has(i + 1) || n < 3) return null;
      const a = at(i - 1), b = at(i + 1);
      if (a.s || b.s) return null;
      const l1 = Math.hypot(a.x - p.x, a.y - p.y), l2 = Math.hypot(b.x - p.x, b.y - p.y), rr = Math.min(r, l1 / 2, l2 / 2);
      if (!(rr > 0)) return null;
      return { s: { x: p.x + (a.x - p.x) / l1 * rr, y: p.y + (a.y - p.y) / l1 * rr }, e: { x: p.x + (b.x - p.x) / l2 * rr, y: p.y + (b.y - p.y) / l2 * rr } };
    });
    const st = round[0] ? round[0].e : A[0];
    let d = `M${f(st.x)} ${f(st.y)}`;
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % n, P = A[i], Q = A[j];
      if (straight(i, j)) {
        const t = round[j] ? round[j].s : Q;
        d += ` L${f(t.x)} ${f(t.y)}`;
        if (round[j]) d += ` Q${f(Q.x)} ${f(Q.y)} ${f(round[j].e.x)} ${f(round[j].e.y)}`;
      } else d += ` C${f(P.x + tan[i].x)} ${f(P.y + tan[i].y)} ${f(Q.x - tan[j].x)} ${f(Q.y - tan[j].y)} ${f(Q.x)} ${f(Q.y)}`;
    }
    return d + (closed ? ' Z' : '');
  }
  /* The editable points of a shape, normalised: { points: [[x, y, smooth]], closed, radius }.
   * Straight outlines give their corners; curves are sampled into smooth points (first outline only). */
  function shapeVertices(o) {
    if (o.shape === 'Custom') return { points: (o.points || []).map(p => [p[0], p[1], p[2] ? 1 : 0]), closed: o.closed !== false, radius: o.radius || 0 };
    const box = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]];
    if (!o.shape || o.shape === 'Rectangle') return { points: box, closed: true, radius: o.radius || 0 };
    if (o.shape === 'Terminator') return { points: box, closed: true, radius: o.h / 2 };
    const w = o.w || 1, h = o.h || 1;
    const d = (SHAPES[o.shape] || SHAPES.Rectangle)(w, h, 0, o);
    const tok = d.match(/[MLHVCAZ]|-?[\d.]+(?:e-?\d+)?/gi) || [];
    const out = []; let cur = { x: 0, y: 0 }, start = null, i = 0, cmd = '';
    const num = () => +tok[i++];
    const push = (x, y, smooth, inC) => out.push({ x: x / w, y: y / h, smooth, inC, outC: false });
    const sample = (seg, k) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      el.setAttribute('d', `M${cur.x} ${cur.y} ${seg}`);
      const L = el.getTotalLength();
      for (let j = 1; j < k; j++) { const q = el.getPointAtLength(L * j / k); push(q.x, q.y, true, true); }
    };
    while (i < tok.length) {
      if (/[a-z]/i.test(tok[i])) cmd = tok[i++].toUpperCase();
      if (cmd === 'M') { if (start) break; cur = { x: num(), y: num() }; start = { ...cur }; push(cur.x, cur.y, false, false); cmd = 'L'; continue; }
      if (cmd === 'Z') break;
      let nx = cur.x, ny = cur.y, curve = false;
      const from = out.length - 1;
      if (cmd === 'L') { nx = num(); ny = num(); }
      else if (cmd === 'H') nx = num();
      else if (cmd === 'V') ny = num();
      else if (cmd === 'C') { const a = [num(), num(), num(), num()]; nx = num(); ny = num(); sample(`C${a.join(' ')} ${nx} ${ny}`, 3); curve = true; }
      else if (cmd === 'A') { const a = [num(), num(), num(), num(), num()]; nx = num(); ny = num(); sample(`A${a.join(' ')} ${nx} ${ny}`, a[3] ? 4 : 2); curve = true; }
      else { i++; continue; }
      if (from >= 0) out[from].outC = curve;
      cur = { x: nx, y: ny };
      push(nx, ny, false, curve);
    }
    // a closed outline ends where it started: drop the duplicate end (the closing side is then that last segment)
    if (out.length > 1) { const a = out[0], z = out[out.length - 1]; if (Math.abs(a.x - z.x) < 1e-6 && Math.abs(a.y - z.y) < 1e-6) { out.pop(); a.inC = z.inC; } }
    // an anchor is smooth only where two curves meet; a straight side keeps it a corner
    return { points: out.map(p => [+p.x.toFixed(5), +p.y.toFixed(5), p.smooth || (p.inC && p.outC) ? 1 : 0]), closed: true, radius: CORNER_SHAPES.includes(o.shape) ? o.radius || 0 : 0 };
  }
  const SHAPE_NAMES = Object.keys(SHAPES).filter(n => !['Custom', 'Terminator', 'Compound', 'Computed'].includes(n));
  // The names shown to the user (the keys stay in the file).
  // (js/locales, keys shape.<name>, in the current language)
  const SHAPE_LABELS = new Proxy({}, { get: (t, n) => typeof n === 'string' && window.I18n?.has('shape.' + n) ? tr('shape.' + n) : undefined });
  const shapeLabel = (n) => SHAPE_LABELS[n] || n;
  // Stencils keep English ids (drag data, preferences); their names and the text they place come from js/locales.
  const localized = (prefix) => (s) => window.I18n?.has(prefix + s) ? tr(prefix + s) : s;
  const stencilName = localized('stencil.item.'), stencilSection = localized('stencil.sec.'), stencilText = localized('stencil.text.');
  // A name as shown: the default names of areas and layers of older documents ("Canvas 2", "Layer 1") in the current language.
  const displayName = (name) => { const m = /^(Canvas|Layer) (\d+)$/.exec(name || ''); return m ? tr(m[1] === 'Canvas' ? 'canvas.defaultName' : 'layer.defaultName', { n: m[2] }) : name; };
  // Shapes whose corners the corner radius rounds (a Custom outline needs at least one corner point).
  const CORNER_SHAPES = ['Rectangle', 'Diamond', 'Triangle', 'RightTriangle', 'Pentagon', 'Hexagon', 'Octagon', 'Parallelogram', 'Trapezoid', 'Cross', 'Star', 'Arrow', 'DoubleArrow', 'Callout'];
  const hasCorners = (o) => !!o && o.type !== 'line' && (o.shape === 'Custom' ? (o.points || []).some(p => !p[2]) : CORNER_SHAPES.includes(o.shape || 'Rectangle'));

  /* ---------- object helpers ---------- */
  function center(o) { return { x: o.x + o.w / 2, y: o.y + o.h / 2 }; }

  // Sample the rendered outline once per geometry; intersect in the shape's local frame.
  const outlines = new Map();
  function outline(o) {
    const d = (SHAPES[o.shape] || SHAPES.Rectangle)(o.w, o.h, o.radius, o);
    if (!outlines.has(d)) {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      const length = path.getTotalLength(), count = Math.min(4096, Math.max(256, Math.ceil(length / 2)));
      const pts = Array.from({length: count + 1}, (_, i) => { const p = path.getPointAtLength(length * i / count); return {x:p.x,y:p.y}; });
      if (outlines.size > 256) outlines.clear();
      outlines.set(d, pts);
    }
    return outlines.get(d);
  }
  function boundaryPoint(o, tx, ty) {
    const c = center(o), a = (o.rotation || 0) * Math.PI / 180, co = Math.cos(a), si = Math.sin(a);
    const wx = tx - c.x, wy = ty - c.y;
    if (!wx && !wy) return c;
    const fx = o.flipH ? -1 : 1, fy = o.flipV ? -1 : 1;
    const dx = (co * wx + si * wy) * fx, dy = (-si * wx + co * wy) * fy;
    const ox = o.w / 2, oy = o.h / 2;
    let t = -Infinity;
    if (o.shape === 'Circle') t = 1 / Math.sqrt(dx * dx / (ox * ox) + dy * dy / (oy * oy));
    else {
      const pts = outline(o);
      for (let i = 1; i < pts.length; i++) {
        const p = pts[i-1], q = pts[i], ex = q.x-p.x, ey = q.y-p.y, den = dx*ey-dy*ex;
        if (Math.abs(den) < 1e-10) continue;
        const rx=p.x-ox, ry=p.y-oy, hit=(rx*ey-ry*ex)/den, u=(rx*dy-ry*dx)/den;
        if (hit>=0 && u>=-1e-6 && u<=1+1e-6) t=Math.max(t,hit);
      }
    }
    if (!Number.isFinite(t)) t = Math.min(ox / Math.abs(dx || 1e-9), oy / Math.abs(dy || 1e-9));
    const x=dx*t*fx,y=dy*t*fy;
    return {x:c.x+co*x-si*y,y:c.y+si*x+co*y};
  }

  function bbox(objs, findObj) {
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    objs.forEach(o => {
      if (o.type === 'line') {
        routePoints(o, findObj).forEach(p => { x1 = Math.min(x1, p.x); y1 = Math.min(y1, p.y); x2 = Math.max(x2, p.x); y2 = Math.max(y2, p.y); });
      } else {
        const c = center(o), a=(o.rotation||0)*Math.PI/180, co=Math.cos(a), si=Math.sin(a);
        for (const [dx,dy] of [[-o.w/2,-o.h/2],[o.w/2,-o.h/2],[o.w/2,o.h/2],[-o.w/2,o.h/2]]) {
          const x=c.x+co*dx-si*dy,y=c.y+si*dx+co*dy;
          x1=Math.min(x1,x);y1=Math.min(y1,y);x2=Math.max(x2,x);y2=Math.max(y2,y);
        }
      }
    });
    if (x1 === Infinity) return null;
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  }

  /* ---------- magnets ----------
   * Where a line can attach. Shapes: o.magnets picks the set (0 none, 4 sides, corners, 8/12/16 around, the outline's
   * vertices, vertices and sides); lines: every point of the line. The centre is always a magnet ('c'): on a shape it is
   * the floating attachment (aimed at the centre, clipped to the outline), on a line it is the midpoint.
   * line.fromMagnet / line.toMagnet hold the magnet index (null = centre). */
  const MAGNET_SETS = ['0', '4', 'corners', '8', '12', '16', 'vertices', 'vertices-sides'];
  function shapeLocalToPage(o, x, y) {
    if (o.flipH) x = o.w - x; if (o.flipV) y = o.h - y;
    const a = (o.rotation || 0) * Math.PI / 180, dx = x - o.w / 2, dy = y - o.h / 2;
    return { x: o.x + o.w / 2 + dx * Math.cos(a) - dy * Math.sin(a), y: o.y + o.h / 2 + dx * Math.sin(a) + dy * Math.cos(a) };
  }
  // Point on an outline halfway between point i and the next (pixels, follows smooth points).
  function outlineMidpoint(pts, i, closed = true) {
    const n = pts.length, j = (i + 1) % n, has = (k) => closed || (k >= 0 && k < n), at = (k) => pts[(k + n) % n];
    const tan = (k) => { const p = at(k); if (!p.s) return { x: 0, y: 0 }; const a = has(k - 1) ? at(k - 1) : p, b = has(k + 1) ? at(k + 1) : p; return { x: (b.x - a.x) / 6, y: (b.y - a.y) / 6 }; };
    const P = pts[i], Q = pts[j], ti = tan(i), tj = tan(j);
    return { x: (P.x + Q.x) / 2 + 3 * (ti.x - tj.x) / 8, y: (P.y + Q.y) / 2 + 3 * (ti.y - tj.y) / 8, s: P.s && Q.s };
  }
  function routeMidpoint(route) {
    let total = 0;
    for (let i = 1; i < route.length; i++) total += Math.hypot(route[i].x - route[i - 1].x, route[i].y - route[i - 1].y);
    let rest = total / 2;
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1], b = route[i], l = Math.hypot(b.x - a.x, b.y - a.y);
      if (rest <= l && l) return { x: a.x + (b.x - a.x) * rest / l, y: a.y + (b.y - a.y) * rest / l };
      rest -= l;
    }
    return { ...route[route.length - 1] };
  }
  const magnetSet = (o) => o.magnets === undefined || o.magnets === null ? '4' : String(o.magnets);
  // Magnet positions on the page, by index (the centre is not in the list: see magnetCenter).
  function magnetPoints(o, findObj) {
    if (!o) return [];
    if (o.type === 'line') return lineGeometry(o, findObj).P.map(p => ({ x: p.x, y: p.y }));
    if (o.allowConnections === false) return [];
    if (window.Kinds?.is(o, 'computed') && window.Computed) { const own = Computed.magnets(o); if (own) return own; } // the script's magnets
    if (o.outlineMagnets?.length && (o.magnets === undefined || o.magnets === null)) // the magnets that came with a custom shape
      return o.outlineMagnets.map(([x, y]) => shapeLocalToPage(o, (o.flipH ? 1 - x : x) * o.w, (o.flipV ? 1 - y : y) * o.h));
    const set = magnetSet(o), c = center(o), a = (o.rotation || 0) * Math.PI / 180, co = Math.cos(a), si = Math.sin(a);
    const around = (angles) => angles.map(deg => {
      const t = deg * Math.PI / 180, dx = Math.cos(t) * o.w, dy = Math.sin(t) * o.h;
      return boundaryPoint(o, c.x + co * dx - si * dy, c.y + si * dx + co * dy);
    });
    if (set === 'corners') return around([-135, -45, 45, 135]);
    if (set === 'vertices' || set === 'vertices-sides') {
      const v = shapeVertices(o), pts = v.points.map(p => ({ x: p[0] * o.w, y: p[1] * o.h, s: !!p[2] }));
      const out = [];
      pts.forEach((p, i) => {
        out.push(shapeLocalToPage(o, p.x, p.y));
        if (set === 'vertices-sides' && (v.closed || i < pts.length - 1)) { const m = outlineMidpoint(pts, i, v.closed); out.push(shapeLocalToPage(o, m.x, m.y)); }
      });
      return out;
    }
    // dense magnets, about every 10 pt: 'lr' left and right (activations of a sequence diagram), 'tb' top and bottom, 'dense' all four sides
    if (set === 'lr' || set === 'tb' || set === 'dense') {
      const out = [], dense = (len) => Math.max(1, Math.round(len / 10) - 1);
      if (set !== 'tb') { const k = dense(o.h); for (let i = 1; i <= k; i++) { const t = i / (k + 1); out.push(shapeLocalToPage(o, 0, t * o.h), shapeLocalToPage(o, o.w, t * o.h)); } }
      if (set !== 'lr') { const k = dense(o.w); for (let i = 1; i <= k; i++) { const t = i / (k + 1); out.push(shapeLocalToPage(o, t * o.w, 0), shapeLocalToPage(o, t * o.w, o.h)); } }
      return out;
    }
    const n = +set;
    if (!(n > 0)) return [];
    return around(Array.from({ length: n }, (_, k) => -90 + k * 360 / n));
  }
  // Nearest point to p on an object's outline (shapes) or route (lines), on the page.
  // The outline of a shape, or the route of a line, as a page polyline.
  function pagePolyline(o, findObj) {
    return o.type === 'line' ? routePoints(o, findObj) : outline(o).map(q => shapeLocalToPage(o, q.x, q.y));
  }
  function nearestOnOutline(o, p, findObj) {
    const pts = pagePolyline(o, findObj);
    let best = null, bd = Infinity;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l));
      const q = { x: a.x + t * dx, y: a.y + t * dy }, d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d < bd) { bd = d; best = q; }
    }
    return best ? { p: best, d: bd } : null;
  }
  /* ---------- shape operations: union, intersection, subtract ----------
   * Shapes become page polygons (exact corners for straight outlines, a dense sampling for curves), the operation runs
   * in polygon-clipping (js/vendor) and the result is a Compound shape. */
  const PC = () => window.polygonClipping;
  const canOperate = (o) => !!o && o.type !== 'line' && !o.isText;
  function shapePolygons(o) {
    const toPage = (x, y) => { const q = shapeLocalToPage(o, x, y); return [q.x, q.y]; };
    if (o.shape === 'Compound') return (o.polygons || []).map(poly => poly.map(ring => ring.map(p => toPage(p[0] * o.w, p[1] * o.h))));
    const v = shapeVertices(o);
    let ring;
    if (v.points.length > 2 && v.points.every(p => !p[2]) && !(v.radius > 0)) ring = v.points.map(p => toPage(p[0] * o.w, p[1] * o.h));
    else {
      // curves and rounded corners: the sampled outline, without points that add nothing
      const pts = outline(o), out = [];
      for (const q of pts) {
        const last = out[out.length - 1];
        if (last && Math.hypot(q.x - last.x, q.y - last.y) < 0.75) continue;
        out.push(q);
      }
      ring = out.map(q => toPage(q.x, q.y));
    }
    return ring.length > 2 ? [[ring]] : [];
  }
  // Two shapes touch when their union is fewer pieces than they are apart (overlap or a shared side).
  function polysTouch(a, b) { if (!a.length || !b.length) return false; return PC().union(a, b).length < a.length + b.length; }
  // objs ordered back to front. Returns { ok, reason, result } for an operation, result being a page MultiPolygon.
  function shapeOperation(objs, op) {
    if (!PC()) return { ok: false, reason: 'Libreria delle operazioni non disponibile' };
    if (objs.length < 2 || !objs.every(canOperate)) return { ok: false, reason: 'Seleziona almeno due forme' };
    const polys = objs.map(shapePolygons);
    if (polys.some(p => !p.length)) return { ok: false, reason: 'Una delle forme non ha un contorno' };
    // every shape must touch at least one of the others
    const touches = polys.map((p, i) => polys.some((q, j) => i !== j && polysTouch(p, q)));
    if (!touches.every(Boolean)) return { ok: false, reason: 'Le forme non si toccano' };
    let result;
    try {
      result = op === 'union' ? PC().union(...polys) : op === 'intersection' ? PC().intersection(...polys) : PC().difference(polys[0], ...polys.slice(1));
    } catch (err) { return { ok: false, reason: 'Operazione non riuscita su queste forme' }; }
    if (!result.length) return { ok: false, reason: op === 'intersection' ? 'Le forme non hanno un\'area in comune' : 'Il risultato è vuoto' };
    return { ok: true, result };
  }
  // Page MultiPolygon → box and polygons normalised to it (rings without the closing duplicate).
  function normalisePolygons(mp) {
    // drop repeated points and slivers left by sampled curves (rings under 1 square point)
    const ringArea = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a / 2); };
    const clean = (r) => r.filter((p, i) => i === 0 || Math.hypot(p[0] - r[i - 1][0], p[1] - r[i - 1][1]) > 1e-6);
    const ok = (r) => r.length > 3 && ringArea(r) >= 1;
    // points that lie on the straight line between their neighbours (sampled curves, within a third of a point) are
    // dropped, so the point editor shows only the points that shape the outline
    const simplify = (r) => {
      if (r.length < 5) return r;
      const keep = new Uint8Array(r.length), dist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return l ? Math.abs(dx * (a[1] - p[1]) - dy * (a[0] - p[0])) / l : Math.hypot(p[0] - a[0], p[1] - a[1]); };
      let far = 0, fd = -1; r.forEach((p, i) => { const d = Math.hypot(p[0] - r[0][0], p[1] - r[0][1]); if (d > fd) { fd = d; far = i; } });
      const dp = (i, j) => { let k = -1, kd = .3; for (let m = i + 1; m < j; m++) { const d = dist(r[m % r.length], r[i % r.length], r[j % r.length]); if (d > kd) { kd = d; k = m; } } if (k >= 0) { keep[k % r.length] = 1; dp(i, k); dp(k, j); } };
      keep[0] = keep[far] = 1; dp(0, far); dp(far, r.length);
      const out = r.filter((p, i) => keep[i]);
      return out.length >= 3 ? out : r;
    };
    mp = mp.map(poly => poly.map(r => simplify(clean(r)))).filter(poly => poly.length && ok(poly[0])).map(([outer, ...holes]) => [outer, ...holes.filter(ok)]);
    if (!mp.length) mp = [[[[0, 0], [1, 0], [1, 1], [0, 1]]]];
    const all = mp.flat(2);
    const x1 = Math.min(...all.map(p => p[0])), y1 = Math.min(...all.map(p => p[1]));
    const w = Math.max(1, Math.max(...all.map(p => p[0])) - x1), h = Math.max(1, Math.max(...all.map(p => p[1])) - y1);
    const polygons = mp.map(poly => poly.map(ring => {
      const r = ring.map(p => [+((p[0] - x1) / w).toFixed(5), +((p[1] - y1) / h).toFixed(5)]);
      const a = r[0], z = r[r.length - 1];
      if (r.length > 1 && a[0] === z[0] && a[1] === z[1]) r.pop();
      return r;
    }));
    return { x: x1, y: y1, w, h, polygons };
  }

  function magnetCenter(o, findObj) { return o.type === 'line' ? routeMidpoint(lineGeometry(o, findObj).route) : center(o); }

  // Resolve the visible endpoints of a line. An end on a shape's centre floats (aims at the centre, clipped to the
  // outline later); an end on a magnet, or on a line, is fixed at that point; so is an end on a port of a shape
  // (line.fromPort / line.toPort = {fx, fy}, fractions of the shape's box: set by the orthogonal layout).
  function endpoints(line, findObj) {
    const pts = line.points.map(p => ({ x: p.x, y: p.y }));
    const end = (id, mag, port) => {
      const t = id && findObj(id);
      if (!t) return { obj: null };
      if (port && t.type !== 'line') return { obj: null, p: { x: t.x + port.fx * t.w, y: t.y + port.fy * t.h } };
      const fixed = t.type === 'line' ? (mag == null || mag === 'c' ? magnetCenter(t, findObj) : magnetPoints(t, findObj)[mag] || magnetCenter(t, findObj))
        : mag == null || mag === 'c' ? null : magnetPoints(t, findObj)[mag] || null;
      return fixed ? { obj: null, p: fixed } : { obj: t, p: center(t) };
    };
    const f = end(line.from, line.fromMagnet, line.fromPort), t = end(line.to, line.toMagnet, line.toPort);
    if (line.from && f.p) pts[0] = { x: f.p.x, y: f.p.y };
    if (line.to && t.p) pts[pts.length - 1] = { x: t.p.x, y: t.p.y };
    // the shapes the ends sit on (also through a magnet or a port): a curved line leaves and reaches them square to the outline
    const shapeOf = (id) => { const o = id && findObj(id); return o && o.type !== 'line' ? o : null; };
    return { pts, from: f.obj, to: t.obj, fromShape: line.from ? shapeOf(line.from) : null, toShape: line.to ? shapeOf(line.to) : null };
  }

  // Outward unit normal of a shape's outline at the outline point nearest to p (page coordinates).
  function outlineNormal(o, p) {
    const pts = outline(o), n = pts.length; if (n < 3) return null;
    if (pts.area === undefined) { let a = 0; for (let i = 1; i < n; i++) a += pts[i - 1].x * pts[i].y - pts[i].x * pts[i - 1].y; pts.area = a; }
    // the point in the shape's own frame (undo rotation, then flips)
    const ang = (o.rotation || 0) * Math.PI / 180, co = Math.cos(ang), si = Math.sin(ang), c = center(o);
    const wx = p.x - c.x, wy = p.y - c.y;
    let lx = o.w / 2 + co * wx + si * wy, ly = o.h / 2 - si * wx + co * wy;
    if (o.flipH) lx = o.w - lx; if (o.flipV) ly = o.h - ly;
    let best = 0, bd = Infinity;
    for (let i = 0; i < n; i++) { const d = (pts[i].x - lx) ** 2 + (pts[i].y - ly) ** 2; if (d < bd) { bd = d; best = i; } }
    // tangent over a short stretch around it (the outline is closed: its last sample repeats the first)
    const k = Math.max(1, Math.round(n / 256)), closed = Math.hypot(pts[0].x - pts[n - 1].x, pts[0].y - pts[n - 1].y) < 0.01;
    const at = (i) => closed ? pts[((i % (n - 1)) + (n - 1)) % (n - 1)] : pts[Math.max(0, Math.min(n - 1, i))];
    const a = at(best - k), b = at(best + k);
    let tx = b.x - a.x, ty = b.y - a.y; const tl = Math.hypot(tx, ty); if (!tl) return null;
    tx /= tl; ty /= tl;
    let nx = ty, ny = -tx;
    if (!closed || !pts.area) { if (nx * (lx - o.w / 2) + ny * (ly - o.h / 2) < 0) { nx = -nx; ny = -ny; } }
    else if (pts.area < 0) { nx = -nx; ny = -ny; }
    if (o.flipH) nx = -nx; if (o.flipV) ny = -ny;
    return { x: co * nx - si * ny, y: si * nx + co * ny };
  }

  /* ---------- line geometry ----------
     line.points: [{x, y, corner?, h?:{ix,iy,ox,oy}}]. The first/last points are ignored for
     position when the end is attached to a shape. `h` holds Bézier handle offsets (in/out). */
  const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
  const mul = (a, k) => ({ x: a.x * k, y: a.y * k });
  const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const hasLen = (x, y) => Math.abs(x) > 1e-6 || Math.abs(y) > 1e-6;

  // Smooth handle offsets for point i (used by Curved lines and as Bézier defaults).
  function autoHandles(P, i) {
    const n = P.length, p = P[i];
    if (n === 2) {
      const d = sub(P[1], P[0]);
      const h = Math.abs(d.x) >= Math.abs(d.y) ? { x: d.x / 2, y: 0 } : { x: 0, y: d.y / 2 };
      return i === 0 ? { ix: 0, iy: 0, ox: h.x, oy: h.y } : { ix: -h.x, iy: -h.y, ox: 0, oy: 0 };
    }
    const prev = P[i - 1], next = P[i + 1];
    if (!prev) { const d = mul(sub(next, p), 1 / 3); return { ix: 0, iy: 0, ox: d.x, oy: d.y }; }
    if (!next) { const d = mul(sub(prev, p), 1 / 3); return { ix: d.x, iy: d.y, ox: 0, oy: 0 }; }
    if (p.corner) { const a = mul(sub(prev, p), 1 / 3), b = mul(sub(next, p), 1 / 3); return { ix: a.x, iy: a.y, ox: b.x, oy: b.y }; }
    const t = mul(sub(next, prev), 1 / 6);
    return { ix: -t.x, iy: -t.y, ox: t.x, oy: t.y };
  }

  const axisOf = (p, q) => (Math.abs(p.y - q.y) < 0.5 ? 'h' : 'v');
  function dedupe(r) { return r.filter((p, i) => i === 0 || Math.hypot(p.x - r[i - 1].x, p.y - r[i - 1].y) > 0.01); }

  // The direction ('h' or 'v') in which a line leaves the side its end p is fixed on, if q is on that side of the shape.
  function sideAxis(o, p, q) {
    const nv = o && outlineNormal(o, p); if (!nv) return null;
    const ax = Math.abs(nv.x) > .9 ? 'h' : Math.abs(nv.y) > .9 ? 'v' : null;
    return ax && (ax === 'h' ? nv.x * (q.x - p.x) : nv.y * (q.y - p.y)) > 1 ? ax : null;
  }
  // sideA, sideB: the shapes whose magnet or port holds an end; the line leaves and reaches them square to that side.
  function orthoRoute(P, from, to, sideA, sideB) {
    const n = P.length, a0 = P[0], a1 = P[1];
    let route;
    if (n === 2) {
      const ax = sideAxis(sideA, a0, a1), bx = sideAxis(sideB, a1, a0);
      const horiz = ax || bx ? (ax || bx) === 'h' : Math.abs(a1.x - a0.x) >= Math.abs(a1.y - a0.y);
      if (ax && bx && ax !== bx) route = [a0, ax === 'h' ? { x: a1.x, y: a0.y } : { x: a0.x, y: a1.y }, a1];
      else if (horiz) { const mx = (a0.x + a1.x) / 2; route = [a0, { x: mx, y: a0.y }, { x: mx, y: a1.y }, a1]; }
      else { const my = (a0.y + a1.y) / 2; route = [a0, { x: a0.x, y: my }, { x: a1.x, y: my }, a1]; }
    } else {
      // every control point is a place the route passes through; legs are L-shaped
      const horiz = Math.abs(a1.x - a0.x) >= Math.abs(a1.y - a0.y);
      route = [{ x: a0.x, y: a0.y }];
      for (let k = 0; k < n - 1; k++) {
        const a = P[k], b = P[k + 1];
        route.push(horiz ? { x: b.x, y: a.y } : { x: a.x, y: b.y }, { x: b.x, y: b.y });
      }
    }
    route = dedupe(route.map(p => ({ x: p.x, y: p.y })));
    if (route.length < 2) return route;
    if (from) route[0] = edgeToward(from, route[1], axisOf(route[0], route[1]));
    if (to) { const L = route.length; route[L - 1] = edgeToward(to, route[L - 2], axisOf(route[L - 1], route[L - 2])); }
    return route;
  }
  function edgeToward(o, p, axis) {
    const c = center(o);
    if (axis === 'h') return { x: p.x >= c.x ? o.x + o.w : o.x, y: c.y };
    return { x: c.x, y: p.y >= c.y ? o.y + o.h : o.y };
  }

  /* An orthogonal line whose stretches were moved by hand: line.ortho is the direction of the first stretch ('h' or 'v')
     and the line has one point on each stretch, the two ends included. The stretches alternate; each takes its fixed
     coordinate (y of a horizontal one, x of a vertical one) from its point, so moving or scaling the points is enough. */
  const orthoOn = (line) => line.lineType === 'orthogonal' && (line.ortho === 'h' || line.ortho === 'v');
  const horizAt = (dir, k) => (dir === 'h') === (k % 2 === 0);
  // The stretches with their two extremes, before the ends are cut on the outline of their shapes.
  function orthoLegs(P, dir) {
    const n = P.length, r = [{ x: P[0].x, y: P[0].y }];
    for (let i = 0; i < n - 1; i++) r.push(horizAt(dir, i) ? { x: P[i + 1].x, y: P[i].y } : { x: P[i].x, y: P[i + 1].y });
    r.push({ x: P[n - 1].x, y: P[n - 1].y });
    return r.slice(1).map((b, k) => ({ k, a: r[k], b }));
  }
  // Where an axis-parallel stretch a → b leaves the outline of a shape: the crossing farthest from a, or null.
  function outlineExit(o, a, b) {
    const hz = Math.abs(a.y - b.y) <= Math.abs(a.x - b.x), v = hz ? a.y : a.x, s = hz ? a.x : a.y, e = hz ? b.x : b.y;
    let pts = outline(o); if (!pts || pts.length < 3) pts = [{ x: 0, y: 0 }, { x: o.w, y: 0 }, { x: o.w, y: o.h }, { x: 0, y: o.h }];
    const ang = (o.rotation || 0) * Math.PI / 180, co = Math.cos(ang), si = Math.sin(ang), c = center(o);
    const page = pts.map(p => {
      const x = (o.flipH ? o.w - p.x : p.x) - o.w / 2, y = (o.flipV ? o.h - p.y : p.y) - o.h / 2;
      return { x: c.x + co * x - si * y, y: c.y + si * x + co * y };
    });
    let best = null;
    for (let i = 0; i < page.length; i++) {
      const p = page[i], q = page[(i + 1) % page.length], pv = hz ? p.y : p.x, qv = hz ? q.y : q.x;
      if ((pv < v) === (qv < v)) continue;
      const t = (v - pv) / (qv - pv), at = hz ? p.x + (q.x - p.x) * t : p.y + (q.y - p.y) * t;
      if (at < Math.min(s, e) - .01 || at > Math.max(s, e) + .01) continue;
      if (best === null || Math.abs(at - s) > Math.abs(best - s)) best = at;
    }
    return best === null ? null : hz ? { x: best, y: v } : { x: v, y: best };
  }
  // The stretches as drawn: an attached end starts where the line comes out of its shape.
  function orthoShown(P, dir, from, to) {
    let legs = orthoLegs(P, dir);
    if (from) for (const [i, l] of legs.entries()) { const q = outlineExit(from, l.a, l.b); if (q) { legs = [{ ...l, a: q }, ...legs.slice(i + 1)]; break; } }
    if (to) for (let i = legs.length - 1; i >= 0; i--) { const q = outlineExit(to, legs[i].b, legs[i].a); if (q) { legs = [...legs.slice(0, i), { ...legs[i], b: q }]; break; } }
    return legs;
  }
  // A route without zero-length stretches and without points in the middle of a straight one.
  function orthoClean(r) {
    const out = [];
    for (const p of dedupe(r)) {
      const a = out[out.length - 2], b = out[out.length - 1];
      if (a && ((Math.abs(a.x - b.x) < .01 && Math.abs(b.x - p.x) < .01) || (Math.abs(a.y - b.y) < .01 && Math.abs(b.y - p.y) < .01))) out.pop();
      out.push({ x: p.x, y: p.y });
    }
    return out;
  }
  // The stretches of an orthogonal line: { k, a, b, held }, k = the index setOrthoStretch takes. The stretch that reaches
  // a shape (or a line) is held: its place is decided by the magnet or the side it is attached to, not by a handle.
  function orthoStretches(line, findObj) {
    if (line.type !== 'line' || line.lineType !== 'orthogonal') return [];
    let legs;
    if (orthoOn(line) && !loopSide(line, findObj)) {
      const e = endpoints(line, findObj);
      legs = orthoShown(line.points.map((p, i) => e.pts[i]), line.ortho, e.from, e.to);
    } else {
      const r = orthoClean(routePoints(line, findObj));
      legs = r.slice(1).map((b, k) => ({ k, a: r[k], b }));
    }
    const last = legs.length - 1;
    return legs.map((l, i) => ({ ...l, held: (i === 0 && !!line.from) || (i === last && !!line.to) }))
      .filter(l => Math.hypot(l.a.x - l.b.x, l.a.y - l.b.y) > .5);
  }
  // The line as a list of stretches: the direction of the first, the coordinate of each, and its two ends
  // (kind: 'free', 'shape', 'fixed' = a magnet, a port, a line).
  function orthoParts(line, findObj) {
    const explicit = orthoOn(line) && !loopSide(line, findObj), e = endpoints(line, findObj), last = line.points.length - 1;
    const end = (id, obj, p) => ({ kind: !id ? 'free' : obj ? 'shape' : 'fixed', x: p.x, y: p.y });
    const a = end(line.from, e.from, e.pts[0]), b = end(line.to, e.to, e.pts[last]);
    if (explicit) return { dir: line.ortho, c: e.pts.map((p, i) => horizAt(line.ortho, i) ? p.y : p.x), a, b };
    const r = orthoClean(routePoints(line, findObj));
    let dir = r.length > 1 ? axisOf(r[0], r[1]) : 'h', shift = 0; // shift: stretches added before the first one drawn
    const c = r.slice(1).map((q, k) => horizAt(dir, k) ? r[k].y : r[k].x);
    if (!c.length) c.push(a.y);
    // an end that does not leave from the middle of its shape: one more stretch, inside the shape
    if (b.kind === 'shape') { const hz = horizAt(dir, c.length - 1); if (Math.abs(c[c.length - 1] - (hz ? b.y : b.x)) > .5) c.push(hz ? b.x : b.y); }
    if (a.kind === 'shape') { const hz = dir === 'h'; if (Math.abs(c[0] - (hz ? a.y : a.x)) > .5) { c.unshift(hz ? a.x : a.y); dir = hz ? 'v' : 'h'; shift = 1; } }
    return { dir, c, a, b, shift };
  }
  function writeOrtho(line, { dir, c, a, b }, tidy) {
    c = c.slice(); a = { ...a }; b = { ...b };
    if (tidy) for (let again = true; again && c.length > 1;) {
      again = false;
      const n = c.length, other = (p, k) => horizAt(dir, k) ? p.x : p.y; // the coordinate of an end along stretch k
      if (Math.abs(c[1] - other(a, 0)) < .5) { c.shift(); dir = dir === 'h' ? 'v' : 'h'; again = true; }
      else if (Math.abs(c[n - 2] - other(b, n - 1)) < .5) { c.pop(); again = true; }
      else for (let i = 1; i < n - 1; i++) if (Math.abs(c[i - 1] - c[i + 1]) < .5) { c.splice(i + 1 === n - 1 ? i - 1 : i, 2); again = true; break; }
    }
    const n = c.length;
    line.points = [{ x: a.x, y: a.y }];
    if (n === 1) { line.points.push({ x: b.x, y: b.y }); delete line.ortho; return; }
    for (let i = 1; i < n - 1; i++) { const m = (c[i - 1] + c[i + 1]) / 2; line.points.push(horizAt(dir, i) ? { x: m, y: c[i] } : { x: c[i], y: m }); }
    line.points.push({ x: b.x, y: b.y });
    line.ortho = dir;
    if (line.loop || (line.from && line.from === line.to)) line.loop = 'free';
  }
  // Stretch k moved across, to the coordinate v. A free end goes with its stretch (the ones that reach a shape do not move).
  function setOrthoStretch(line, parts, k, v, tidy) {
    const c = parts.c.slice(), a = { ...parts.a }, b = { ...parts.b }, across = horizAt(parts.dir, k) ? 'y' : 'x';
    if ((k === 0 && a.kind !== 'free') || (k === c.length - 1 && b.kind !== 'free')) return;
    c[k] = v;
    if (k === 0) a[across] = v;
    if (k === c.length - 1) b[across] = v;
    writeOrtho(line, { dir: parts.dir, c, a, b }, tidy);
  }
  // A stretch split in two at p, so that each half can be moved.
  function splitOrtho(line, p, findObj) {
    let best = { d: Infinity };
    for (const l of orthoStretches(line, findObj)) { const t = distToSeg(p, l.a, l.b); if (t.d < best.d) best = { d: t.d, k: l.k, q: t.q }; }
    if (best.k === undefined) return false;
    const parts = orthoParts(line, findObj), k = best.k + (parts.shift || 0), hz = horizAt(parts.dir, k);
    parts.c.splice(k + 1, 0, hz ? best.q.x : best.q.y, parts.c[k]);
    writeOrtho(line, parts);
    return true;
  }
  // The line becomes one with its own stretches, as it is drawn now.
  function ownOrtho(line, findObj) { if (!orthoOn(line)) writeOrtho(line, orthoParts(line, findObj)); }
  // Before another type of line: its corners become its points.
  function leaveOrtho(line, findObj) {
    if (line.type !== 'line' || !line.ortho) return;
    if (orthoOn(line)) {
      const r = lineGeometry(line, findObj).route, P = line.points;
      line.points = [{ x: P[0].x, y: P[0].y }, ...r.slice(1, -1).map(q => ({ x: q.x, y: q.y })), { x: P[P.length - 1].x, y: P[P.length - 1].y }];
    }
    delete line.ortho;
  }

  function cubicAt(s, t) {
    const u = 1 - t;
    return {
      x: u * u * u * s.p0.x + 3 * u * u * t * s.c1.x + 3 * u * t * t * s.c2.x + t * t * t * s.p3.x,
      y: u * u * u * s.p0.y + 3 * u * u * t * s.c1.y + 3 * u * t * t * s.c2.y + t * t * t * s.p3.y,
    };
  }

  // Resolved geometry: control points P, handles H, cubic segments (curves) and a polyline route.
  // Lines may attach to lines: a cycle (A on B, B on A) is cut by resolving the inner line from its stored points.
  const resolving = new Set();
  function lineGeometry(line, findObj) {
    if (resolving.has(line.id)) return lineGeometryOf(Object.assign({}, line, { from: null, to: null }), findObj);
    resolving.add(line.id);
    try { return lineGeometryOf(line, findObj); } finally { resolving.delete(line.id); }
  }
  // A self-loop: a line from a shape to the same shape. Its side (line.loop: right, left, top, bottom) gives a route
  // computed outside the shape; 'free' keeps the points of the user. A new loop (no points between its ends) is on the right.
  const LOOP_SIDES = ['right', 'left', 'top', 'bottom'];
  function loopSide(line, findObj) {
    if (!line || line.type !== 'line' || !line.from || line.from !== line.to) return null;
    const o = findObj(line.from); if (!o || o.type === 'line') return null;
    const side = line.loop || (line.points.length === 2 ? 'right' : 'free');
    return LOOP_SIDES.includes(side) ? side : null;
  }
  function loopGeometry(line, o, side) {
    const b = { x: o.x, y: o.y, w: o.w, h: o.h };
    const vertical = side === 'right' || side === 'left', len = vertical ? b.h : b.w;
    const out = Math.max(20, Math.min(60, len * 0.5)), sgn = side === 'right' || side === 'bottom' ? 1 : -1;
    const at = t => vertical ? { x: side === 'right' ? b.x + b.w : b.x, y: b.y + t * b.h } : { x: b.x + t * b.w, y: side === 'bottom' ? b.y + b.h : b.y };
    const push = (p, d) => vertical ? { x: p.x + sgn * d, y: p.y } : { x: p.x, y: p.y + sgn * d };
    const p0 = at(0.3), p1 = at(0.7), type = line.lineType;
    const P = [{ ...p0, corner: false }, { ...p1, corner: false }];
    if (type === 'curved' || type === 'bezier') {
      const sg = { p0, c1: push(p0, out * 1.6), c2: push(p1, out * 1.6), p3: p1 };
      const route = [p0]; for (let k = 1; k <= 24; k++) route.push(cubicAt(sg, k / 24));
      const d = (a, c) => ({ x: c.x - a.x, y: c.y - a.y }), o0 = d(p0, sg.c1), o1 = d(p1, sg.c2);
      return { type, P, H: [{ ix: 0, iy: 0, ox: o0.x, oy: o0.y }, { ix: o1.x, iy: o1.y, ox: 0, oy: 0 }], segs: [sg], route, loop: side };
    }
    return { type, P, route: [p0, push(p0, out), push(p1, out), p1], segs: null, H: null, loop: side };
  }
  function lineGeometryOf(line, findObj) {
    const side = loopSide(line, findObj);
    if (side) return loopGeometry(line, findObj(line.from), side);
    const { pts, from, to, fromShape, toShape } = endpoints(line, findObj);
    const P = line.points.map((p, i) => ({ x: pts[i].x, y: pts[i].y, corner: !!p.corner, h: p.h }));
    const n = P.length, type = line.lineType;
    if (n < 2) return { type, P, route: P, segs: null, H: null };
    if (orthoOn(line)) {
      const legs = orthoShown(P, line.ortho, from, to);
      return { type, P, route: orthoClean([legs[0].a, ...legs.map(l => l.b)]), segs: null, H: null };
    }
    if (type === 'orthogonal') return { type, P, route: orthoRoute(P, from, to, from ? null : fromShape, to ? null : toShape), segs: null, H: null };
    if (type === 'curved' || type === 'bezier') {
      const bz = type === 'bezier';
      const handleAbs = (i, side) => {
        const h = bz && P[i].h;
        if (!h) return null;
        return side === 'out' ? (hasLen(h.ox, h.oy) ? { x: P[i].x + h.ox, y: P[i].y + h.oy } : null)
          : (hasLen(h.ix, h.iy) ? { x: P[i].x + h.ix, y: P[i].y + h.iy } : null);
      };
      if (from) { const t = handleAbs(0, 'out') || P[1]; Object.assign(P[0], boundaryPoint(from, t.x, t.y)); }
      if (to) { const t = handleAbs(n - 1, 'in') || P[n - 2]; Object.assign(P[n - 1], boundaryPoint(to, t.x, t.y)); }
      const H = P.map((p, i) => (bz && p.h ? p.h : autoHandles(P, i)));
      // an automatic end handle on a shape points along the outline's normal: the line leaves and arrives square to it
      const square = (o, i, j, side) => {
        if (!o || (bz && P[i].h)) return;
        const nv = outlineNormal(o, P[i]); if (!nv) return;
        const len = Math.hypot(P[j].x - P[i].x, P[j].y - P[i].y) / (n === 2 ? 2 : 3);
        H[i] = side === 'out' ? { ...H[i], ox: nv.x * len, oy: nv.y * len } : { ...H[i], ix: nv.x * len, iy: nv.y * len };
      };
      square(fromShape, 0, 1, 'out');
      square(toShape, n - 1, n - 2, 'in');
      const segs = [];
      for (let i = 0; i < n - 1; i++) {
        segs.push({ p0: { x: P[i].x, y: P[i].y }, c1: { x: P[i].x + H[i].ox, y: P[i].y + H[i].oy }, c2: { x: P[i + 1].x + H[i + 1].ix, y: P[i + 1].y + H[i + 1].iy }, p3: { x: P[i + 1].x, y: P[i + 1].y } });
      }
      const route = [segs[0].p0];
      segs.forEach(sg => { for (let k = 1; k <= 16; k++) route.push(cubicAt(sg, k / 16)); });
      return { type, P, H, segs, route };
    }
    // straight
    if (from) Object.assign(P[0], boundaryPoint(from, P[1].x, P[1].y));
    if (to) Object.assign(P[n - 1], boundaryPoint(to, P[n - 2].x, P[n - 2].y));
    return { type, P, route: P.map(p => ({ x: p.x, y: p.y })), segs: null, H: null };
  }
  function routePoints(line, findObj) { return lineGeometry(line, findObj).route; }

  function distToSeg(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l));
    return { d: Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy), q: { x: a.x + t * dx, y: a.y + t * dy } };
  }

  // Give every point explicit Bézier handles matching the current (curved) shape.
  function ensureHandles(line, findObj) {
    const g = lineGeometry(Object.assign({}, line, { lineType: 'curved' }), findObj);
    line.points.forEach((p, i) => { if (!p.h) p.h = Object.assign({}, g.H[i]); });
  }

  // Add a control point on the line nearest to p; returns its index.
  function insertPoint(line, p, findObj) {
    const g = lineGeometry(line, findObj);
    const n = line.points.length;
    if (g.segs) {
      let best = { d: Infinity };
      g.segs.forEach((sg, i) => {
        for (let k = 0; k <= 40; k++) {
          const t = k / 40, q = cubicAt(sg, t), d = Math.hypot(q.x - p.x, q.y - p.y);
          if (d < best.d) best = { d, i, t, q };
        }
      });
      const { i } = best;
      const t = Math.min(.98, Math.max(.02, best.t));
      if (line.lineType === 'bezier') {
        ensureHandles(line, findObj);
        const sg = lineGeometry(line, findObj).segs[i];
        // de Casteljau split keeps the curve's shape
        const a = lerp(sg.p0, sg.c1, t), b = lerp(sg.c1, sg.c2, t), c = lerp(sg.c2, sg.p3, t);
        const d = lerp(a, b, t), e = lerp(b, c, t), m = lerp(d, e, t);
        const P0 = line.points[i], P3 = line.points[i + 1];
        P0.h.ox = a.x - sg.p0.x; P0.h.oy = a.y - sg.p0.y;
        P3.h.ix = c.x - sg.p3.x; P3.h.iy = c.y - sg.p3.y;
        line.points.splice(i + 1, 0, { x: m.x, y: m.y, h: { ix: d.x - m.x, iy: d.y - m.y, ox: e.x - m.x, oy: e.y - m.y } });
      } else line.points.splice(i + 1, 0, { x: best.q.x, y: best.q.y });
      return i + 1;
    }
    let best = { d: Infinity, leg: 0, q: p };
    if (line.lineType === 'orthogonal' && n > 2) {
      const P = g.P, horiz = Math.abs(P[1].x - P[0].x) >= Math.abs(P[1].y - P[0].y);
      for (let k = 0; k < n - 1; k++) {
        const a = P[k], b = P[k + 1], e = horiz ? { x: b.x, y: a.y } : { x: a.x, y: b.y };
        [distToSeg(p, a, e), distToSeg(p, e, b)].forEach(t => { if (t.d < best.d) best = { d: t.d, leg: k, q: t.q }; });
      }
    } else {
      const r = line.lineType === 'orthogonal' ? g.route : g.P;
      for (let j = 0; j < r.length - 1; j++) {
        const t = distToSeg(p, r[j], r[j + 1]);
        if (t.d < best.d) best = { d: t.d, leg: line.lineType === 'orthogonal' ? 0 : j, q: t.q };
      }
    }
    const leg = Math.max(0, Math.min(n - 2, best.leg));
    line.points.splice(leg + 1, 0, { x: best.q.x, y: best.q.y });
    return leg + 1;
  }
  function removePoint(line, i) {
    if (i <= 0 || i >= line.points.length - 1) return false;
    line.points.splice(i, 1);
    return true;
  }
  // Toggle a point between a smooth curve and a sharp corner.
  function setPointCorner(line, i, corner, findObj) {
    const pt = line.points[i];
    pt.corner = corner;
    if (line.lineType === 'bezier') {
      ensureHandles(line, findObj);
      if (corner) Object.assign(pt.h, { ix: 0, iy: 0, ox: 0, oy: 0 });
      else {
        const P = lineGeometry(line, findObj).P.map(q => ({ x: q.x, y: q.y }));
        Object.assign(pt.h, autoHandles(P, i));
      }
    }
  }

  /* ---------- UML class diagrams ----------
   * A class node is a shape with o.uml = { kind, name, stereotype, attrs, ops, showAttrs }: attrs and ops hold one
   * member per line ("- nome : String", "+ paga(importo : Double) : Boolean"); "{static}" underlines a member,
   * "{abstract}" sets it in italics. A relation is a line with o.umlRel; its look (head, dashes) follows from the kind
   * and the symbol always sits at the target end: A → B reads "A is part of / specialises / realises / depends on B". */
  const UML_KINDS = Object.defineProperties({}, Object.fromEntries(['class', 'abstract', 'interface', 'enum'].map(k => [k, { enumerable: true, get: () => tr('uml.kinds.' + k) }])));
  const UML_STEREOTYPES = { class: '', abstract: '«abstract»', interface: '«interface»', enum: '«enumeration»' };
  const UML_RELS = {
    association: { head: 'none', pattern: 'solid', scale: 1, ends: true },
    aggregation: { head: 'openDiamond', pattern: 'solid', scale: 1.5, ends: true },
    composition: { head: 'filledDiamond', pattern: 'solid', scale: 1.5, ends: true },
    generalization: { head: 'hollowArrow', pattern: 'solid', scale: 1.8 },
    realization: { head: 'hollowArrow', pattern: 'dash', scale: 1.8 },
    dependency: { head: 'openArrow', pattern: 'dash', scale: 1.5 },
  };
  /* Messages of a sequence diagram (a line between activations, line.seqMsg): the kind gives the look. Sync, async,
   * reply and destroy are chosen; create (to the head of an object) and self (between two activations of the same
   * lifeline) follow from where the line goes. */
  const SEQ_MSGS = {
    sync: { head: 'filledArrow', pattern: 'solid' },
    async: { head: 'openArrow', pattern: 'solid' },
    reply: { head: 'openArrow', pattern: 'dash' },
    destroy: { head: 'filledArrow', pattern: 'solid', stereo: '«destroy»' },
    create: { head: 'openArrow', pattern: 'dash', stereo: '«create»', auto: true },
    self: { head: 'openArrow', pattern: 'solid', auto: true },
  };
  // label and hint in the current language (js/locales: uml.rels.<kind>, uml.relHints.<kind>)
  for (const [k, r] of Object.entries(UML_RELS)) Object.defineProperties(r, { label: { get: () => tr('uml.rels.' + k) }, hint: { get: () => tr('uml.relHints.' + k) } });
  // Optional ends of an association (also aggregation, composition): line.umlEnds = { from: { mult, role }, to: { mult, role } },
  // written next to the class at that end. Common multiplicities, offered as suggestions:
  const UML_MULTS = ['1', '0..1', '*', '0..*', '1..*'];
  // Why a relation cannot join two nodes (null when it can). a and b are the uml data of source and target.
  function umlRelProblem(rel, a, b, self) {
    if (!a || !b || !UML_RELS[rel]) return null;
    const family = (k) => k === 'interface' ? 'interface' : k === 'enum' ? 'enum' : 'class';
    if (rel === 'generalization') {
      if (self) return tr('uml.problem.selfSpecialize');
      if (a.kind === 'enum' || b.kind === 'enum') return tr('uml.problem.enumSpecialize');
      if (family(a.kind) !== family(b.kind)) return tr('uml.problem.familySpecialize');
    }
    if (rel === 'realization') {
      if (self) return tr('uml.problem.selfRealize');
      if (b.kind !== 'interface') return tr('uml.problem.realizeInterface');
      if (a.kind === 'interface') return tr('uml.problem.interfaceRealize');
    }
    if ((rel === 'aggregation' || rel === 'composition') && family(b.kind) !== 'class') return tr('uml.problem.wholeClass');
    return null;
  }
  // The relation a new line between two nodes starts as.
  const umlDefaultRel = (a, b) => b && b.kind === 'interface' ? (a && a.kind === 'interface' ? 'generalization' : 'realization') : 'association';

  /* ---------- history ---------- */
  const History = {
    undo: [], redo: [],
    push(snapshot) { this.undo.push(snapshot); if (this.undo.length > 200) this.undo.shift(); this.redo.length = 0; },
  };

  window.Model = {
    loopSide, LOOP_SIDES,
    uid, clone, PAGE_W, PAGE_H, pageSize, sizePages, setOrientation, UNITS, measure, setUnits, SHAPES, SHAPE_NAMES, SHAPE_LABELS, shapeLabel, displayName, stencilName, stencilSection, stencilText,
    defaultShapeStyle, defaultLineStyle, defaultTextStyle, fillOpacity,
    newDocument, newCanvas, newLayer, setDefaults,
    center, boundaryPoint, outlineNormal, bbox, endpoints, routePoints, lineGeometry, cubicAt, autoHandles,
    ensureHandles, insertPoint, removePoint, setPointCorner, orthoStretches, orthoParts, setOrthoStretch, splitOrtho, ownOrtho, leaveOrtho, History,
    INHERITED, SECTIONS, sectionOf, ensureInheritance, applyMaster, inheritAll, resetSection, pushSection,
    // A free text object grows with its content only with "Adatta"; with "Fuori"/"Ritaglia" it keeps its box.
    autoText: (o) => !!o.isText && (o.textFit || 'resize') === 'resize',
    CORNER_SHAPES, hasCorners, customPath, shapeVertices, MAGNET_SETS, magnetPoints, magnetCenter, nearestOnOutline, pagePolyline, outlineSamples: outline, shapePolygons, shapeOperation, normalisePolygons, canOperate, outlineMidpoint, routeMidpoint, shapeLocalToPage,
    SHADOW, INNER_SHADOW, shadowOffset, upgradeShadows,
    UML_KINDS, UML_STEREOTYPES, UML_RELS, UML_MULTS, umlRelProblem, umlDefaultRel, SEQ_MSGS,
    groupById, groupChain, groupAncestry, unitOf, isGroupId, groupObjects, unitObjects, groupChildren, cleanupGroups,
  };
})();
