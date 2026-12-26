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

/* Segmento — complex objects: hosts, creation and conversion, the layout bar, swimlanes, new parents. Their kinds
 * are registered (Kinds.diagram): what only one of them does is in its module, asked with App.hook.
 * Part of the App object (js/app.js): these methods were in js/app.js until the refactoring split it by domain
 * (docs/ANALISI_REFACTORING.md §10, phase C6). Loaded right after js/app.js. */
(function () {
  const App = window.App, M = window.Model, R = window.Render;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const tr = (k, p) => I18n.t(k, p);
  Object.assign(App, {
    /* ----- automatic layout of a layer (see js/layout.js) ----- */
    _layoutSigs: {},
    // Lays out again every layer of this canvas whose layout depends on something that changed.
    runLayerLayouts() {
      if (!window.Layout) return;
      Layout.inDiagram = (o) => !!this.diagramOf(o);
      for (const l of this.diagramHosts()) { // only complex objects have an automatic layout
        if (!Layout.config(l)) { delete this._layoutSigs[l.id]; continue; }
        this.hook(l, 'enforce', l); // the rules of its kind (UML, messages, a profile)
        const sig = Layout.signature(l);
        if (this._layoutSigs[l.id] === sig) continue;
        Layout.apply(l);
        this.hook(l, 'settle', l);
        this._layoutSigs[l.id] = Layout.signature(l);
      }
      if (this.selection.some(id => this.find(id)?.layoutHidden)) this.selection = this.selection.filter(id => !this.find(id)?.layoutHidden);
    },
    autoLayer(o) {
      const g = this.diagramOf(o); if (!g) return null; // only complex objects have an automatic layout
      const h = this.host(g.id); return h && window.Layout && Layout.config(h) ? h : null;
    },
    /* ----- complex objects -----
     * A group with a layout of its own ({ id, parent, name, layout }) is a diagram placed among the other objects of a
     * layer. The layout engine sees it through a host: an object shaped like a layer whose objects are the group's
     * members (host.diagram is the group, host.layer the layer it lives in). */
    diagramLabel(k) { return I18n.has('diagram.kind.' + k) ? tr('diagram.kind.' + k) : k; },
    diagramKind(L) { return L ? Kinds.diagramOf(L)?.name || L.type : null; },
    // Asks the module of a complex object (Kinds.diagram, js/kinds.js): undefined when it has nothing to say.
    hook(h, name, ...args) { const D = h && Kinds.diagramOf(h.layout); return D && D[name] ? D[name].apply(this, args) : undefined; },
    // … and every module, when the object is not known yet: the first answer.
    anyHook(name, ...args) { for (const D of Kinds.diagrams()) { const r = D[name] && D[name].apply(this, args); if (r) return r; } return null; },
    // A part whose text comes from the rules of its complex object (a node or relation of a Script).
    typedPart(o) { return !!this.anyHook('typed', o); },
    typeNew(h, o, src) { this.hook(h, 'typeNew', h, o, src); },
    hostOf(o) { const g = o && this.diagramOf(o); return g ? this.host(g.id) : null; },
    diagramOf(o, c = this.canvas()) { const g = o && o.group ? M.groupById(c, o.group) : null; return g && g.layout ? g : null; },
    host(gid, c = this.canvas()) {
      const g = M.groupById(c, gid); if (!g || !g.layout) return null;
      const cache = this._hosts || (this._hosts = new Map());
      let h = cache.get(gid);
      if (!h || h.diagram !== g || h.canvas !== c) {
        const app = this;
        const layerOf = () => c.layers.find(l => l.objects.some(o => o.group === gid)) || (app._newDiagram && app._newDiagram.gid === gid ? app._newDiagram.layer : null);
        h = { id: gid, diagram: g, canvas: c,
          get layer() { return layerOf(); },
          get objects() { const l = layerOf(); return l ? l.objects.filter(o => o.group === gid) : []; },
          get layout() { return g.layout || undefined; },
          set layout(v) { if (v) g.layout = v; else delete g.layout; },
          get name() { return g.name; },
          get locked() { const l = layerOf(); return !l || !!l.locked; },
          get visible() { const l = layerOf(); return !!l && l.visible !== false; },
          get printable() { const l = layerOf(); return !l || l.printable !== false; } };
        cache.set(gid, h);
      }
      return h;
    },
    diagramHosts(c = this.canvas()) { return (c.groups || []).filter(g => g.layout).map(g => this.host(g.id, c)).filter(h => h && h.layer); },
    hostById(id) { return this.canvas().layers.find(l => l.id === id) || this.host(id); },
    // The complex object being edited from inside (double click), if any.
    focusDiagram() {
      const c = this.canvas();
      for (const gid of this.focusGroup ? M.groupAncestry(c, this.focusGroup) : []) { const g = M.groupById(c, gid); if (g && g.layout) return this.host(gid); }
      return null;
    },
    // The complex object selected as a whole.
    selectedDiagram() { const gid = this.selection.length ? this.selectedGroup() : null, g = gid && M.groupById(this.canvas(), gid); return g && g.layout ? this.host(gid) : null; },
    // A complex object made of objects already drawn (all the ungrouped objects of the drawing layer when ids is null),
    // laid out with the given style. Used to build test scenes; it can back a "make an object of the selection" command.
    diagramFrom(ids, type) {
      const layer = this.writableLayer(); if (!layer || !window.Layout) return null;
      // without ids, an object already in the layer changes style (or, with 'none', becomes a plain drawing)
      const existing = !ids && this.diagramHosts().find(h => h.layer === layer);
      if (existing) { if (!type || type === 'none') { this.convertDiagram(existing); return null; } this.setLayerLayout(existing, type); return existing; }
      if (!type || type === 'none') return null;
      const objs = (ids ? ids.map(id => this.find(id)).filter(o => o && this.layerOf(o.id) === layer) : layer.objects).filter(o => !o.group);
      this.checkpoint();
      const c = this.canvas(), gid = M.uid();
      (c.groups = c.groups || []).push({ id: gid, parent: null, name: this.DIAGRAM_KINDS[type] || this.DIAGRAM_KINDS.activity, layout: { ...Layout.defaultsFor(type), type } });
      objs.forEach(o => { o.group = gid; });
      this._newDiagram = { gid, layer }; // an object without members yet still lives in this layer
      try { const h = this.host(gid); if (type === 'swimlane' && !h.objects.some(o => Layout.isHeader(o))) this.makeLanes(h); } finally { this._newDiagram = null; }
      this.changed();
      return this.host(gid);
    },
    // A new complex object at p, with a few shapes to start from; it is selected.
    createDiagram(kind, p) {
      const layer = this.writableLayer(); if (!layer || !this.DIAGRAM_KINDS[kind] || !window.Layout) return null;
      const D = Kinds.diagram(kind);
      // a kind that needs a library first (a Script, the one that reads its profile)
      if (D.ready && !D.ready()) { D.load().then(() => this.createDiagram(kind, p), (e) => this.toast ? this.toast(e.message) : alert(e.message)); return null; }
      this.checkpoint();
      const c = this.canvas(), gid = M.uid();
      const origin = { x: Math.round(p.x), y: Math.round(p.y) };
      const L = D.layout ? { ...D.layout.call(this, p), origin } : { ...Layout.defaultsFor(D.type), type: D.type, origin };
      if (D.sub) L.kind = kind;
      (c.groups = c.groups || []).push({ id: gid, parent: null, name: this.DIAGRAM_KINDS[kind], layout: L });
      const put = (o) => { o.group = gid; layer.objects.push(o); return o; };
      const node = (x, y, text) => { const o = this.makeShape(p.x + x, p.y + y, 100, 50); o.text = text; return put(o); };
      const link = (a, b) => put(this.makeLine(M.center(a), M.center(b), a.id, b.id));
      D.create.call(this, { p, L, gid, put, node, link });
      this.selection = this.host(gid).objects.map(o => o.id);
      this.changed();
      this.selection = this.host(gid).objects.map(o => o.id); // with the parts the layout made (lanes from the nodes)
      this.changed();
      return gid;
    },
    // The three lanes an Activity or a Sequence starts with.
    startLanes(p, put) {
      for (let i = 0; i < 3; i++) { const h = this.laneHeader(tr('diagram.lane', { n: i + 1 })); Object.assign(h, { layoutOrder: i, x: p.x + i * 200, y: p.y, w: 200, h: 40 }); put(h); }
    },
    // fn() run in a scratch document (made, laid out and drawn by the app as usual) without touching the real one: its
    // history, edited state and view come back as they were. For the Mermaid import (js/mermaid.js) and the pictures of
    // the Model tool. The whole undo list is kept, not its length: a full one drops its oldest step at every new one.
    inScratch(fn) {
      const keep = { doc: this.doc, ci: this.ci, selection: this.selection, activeLayerId: this.activeLayerId, focusGroup: this.focusGroup, sigs: this._layoutSigs,
        undo: M.History.undo.slice(), redo: M.History.redo.slice(), own: ['render', 'setDirty', 'listeners'].map(k => [k, Object.prototype.hasOwnProperty.call(this, k), this[k]]) };
      try {
        this.doc = M.newDocument(); this.ci = 0; this.selection = []; this.focusGroup = null; this._layoutSigs = {};
        this.activeLayerId = this.doc.canvases[0].layers[0].id;
        this.render = () => {}; this.setDirty = () => {}; this.listeners = [];
        return fn(this.canvas());
      } finally {
        Object.assign(this, { doc: keep.doc, ci: keep.ci, selection: keep.selection, activeLayerId: keep.activeLayerId, focusGroup: keep.focusGroup, _layoutSigs: keep.sigs });
        for (const [k, own, v] of keep.own) { if (own) this[k] = v; else delete this[k]; }
        for (const k of ['undo', 'redo']) M.History[k].splice(0, M.History[k].length, ...keep[k]);
      }
    },
    // The picture of a metamodel's starting diagram (its sample), for the Model tool's list: the diagram is made and
    // laid out in a scratch document, drawn to SVG, and the real document comes back untouched (history, edited state).
    async diagramPreview(source, pfx = 'pv-', kind = 'script') {
      { const D = Kinds.diagram(kind); if (!D) return ''; if (D.ready && !D.ready()) await D.load(); }
      return this.inScratch(() => {
        if (!this.createDiagram(kind, { x: 40, y: 40, source })) return '';
        const c = this.canvas(), body = R.canvasSVG(c, { noBackground: true, pfx, zoom: 1 });
        // the size of what was drawn (lanes and texts included), measured in the page
        const NS = 'http://www.w3.org/2000/svg', probe = document.createElementNS(NS, 'svg');
        probe.setAttribute('style', 'position:absolute;left:-10000px;top:0;width:10px;height:10px;visibility:hidden');
        probe.innerHTML = `<g>${body}</g>`; document.body.append(probe);
        let b; try { b = probe.firstChild.getBBox(); } finally { probe.remove(); }
        const pad = 6;
        return `<svg viewBox="${b.x - pad} ${b.y - pad} ${b.width + pad * 2} ${b.height + pad * 2}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${body}</svg>`;
      });
    },
    // A complex object becomes an ordinary drawing (a plain group): every part can be edited, nothing is automatic any more.
    // What the layout draws by itself (lane bodies, lifelines, pools) becomes shapes of the drawing, behind the rest.
    convertDiagram(h) {
      if (!h || h.locked) return false;
      this.checkpoint();
      const drawn = this.lanesAsShapes(h), layer = h.layer, first = layer.objects.findIndex(o => o.group === h.id);
      drawn.forEach(o => { o.group = h.id; });
      const front = drawn.filter(o => o.layoutFront); front.forEach(o => { delete o.layoutFront; });
      layer.objects.splice(first, 0, ...drawn.filter(o => !front.includes(o)));
      const last = layer.objects.map(o => o.group).lastIndexOf(h.id); layer.objects.splice(last + 1, 0, ...front);
      Layout.clear(h); h.layout = null; delete this._layoutSigs[h.id];
      this.selection = h.objects.map(o => o.id);
      this.changed(); return true;
    },
    // The lanes of a swimlane layout as ordinary shapes, drawn as the layout draws them.
    lanesAsShapes(h) {
      const S = Layout.of(h); if (S?.asShapes) return S.asShapes(h);
      const g = window.Layout && Layout.lanes(h); if (!g) return [];
      const col = (o) => o.stroke && o.stroke.type !== 'none' ? o.stroke.color : '#9aa3b2', sw = (o) => Math.max(1, (o.stroke && o.stroke.width) || 1);
      const tint = (o) => { // the header's colour at 18%, over white
        const c = o.fill && o.fill.type !== 'none' && o.fill.color; if (!c) return null;
        const x = c.replace('#', ''), n = parseInt(x.length === 3 ? x.split('').map(d => d + d).join('') : x, 16);
        return '#' + [16, 8, 0].map(k => Math.round(255 - (255 - ((n >> k) & 255)) * .18).toString(16).padStart(2, '0')).join('');
      };
      const box = (b, o, fill, width) => { const s = this.makeShape(b.x, b.y, b.w, b.h); s.text = ''; s.fill = fill ? { ...s.fill, type: 'solid', color: fill } : { ...s.fill, type: 'none' }; s.stroke = { ...s.stroke, color: col(o), width }; s.layoutLaneOf = o.id; return s; };
      const out = [];
      g.lanes.forEach(ln => {
        const o = ln.header;
        if (g.kind === 'sequence') {
          const q = ln.line, l = this.makeLine({ x: q.x1, y: q.y1 }, { x: q.x2, y: q.y2 });
          l.stroke = { ...l.stroke, color: col(o), width: sw(o), pattern: 'dash' }; l.head = 'none'; l.tail = 'none'; l.layoutLaneOf = o.id;
          out.push(l);
          if (ln.cross) [[-1, -1, 1, 1], [1, -1, -1, 1]].forEach(([a, b, c, d]) => { // the X of a destroyed object
            const x = ln.cross, k = this.makeLine({ x: x.x + a * 7, y: x.y + b * 7 }, { x: x.x + c * 7, y: x.y + d * 7 });
            k.stroke = { ...k.stroke, color: col(o), width: sw(o) * 1.5, pattern: 'solid' }; k.head = 'none'; k.tail = 'none'; k.layoutLaneOf = o.id;
            out.push(k);
          });
        } else out.push(box(ln.body, o, tint(o), sw(o)));
      });
      g.pools.forEach(p => out.push(box(p.box, p.header, null, sw(p.header) * 1.5)));
      return out;
    },
    // The whole complex object moves: its origin (or, for a free graph, its shapes).
    shiftDiagram(h, dx, dy) {
      const L = h.layout;
      if (Layout.of(h)?.free) this.shiftFreeGraph(h, dx, dy);
      else if (L.origin) L.origin = { x: L.origin.x + dx, y: L.origin.y + dy };
      if (L.center) L.center = { x: L.center.x + dx, y: L.center.y + dy };
    },
    // A free graph (orthogonal layout) moves whole: its shapes, and its lines with their bends and labels (the ends
    // follow the shapes; a bend or a free label would stay behind).
    // Complex objects selected whole, among other objects (not while editing their parts): they move as one, their layout follows.
    selectedHosts() {
      if (this.focusGroup) return [];
      const sel = new Set(this.selection), hosts = new Map();
      for (const o of this.selectedObjects()) { const h = this.autoLayer(o); if (h && !hosts.has(h.id) && !h.locked) hosts.set(h.id, h); }
      return [...hosts.values()].filter(h => h.objects.filter(o => o.type !== 'line').every(o => sel.has(o.id)));
    },
    // Move a complex object by (dx, dy) from where a drag found it (start: its origin then): the layout keeps its shape.
    shiftHost(h, start, dx, dy, applied) {
      const L = h.layout;
      if (Layout.of(h).free) {
        const ddx = dx - applied.x, ddy = dy - applied.y;
        this.shiftFreeGraph(h, ddx, ddy);
        if (L.center) L.center = { x: L.center.x + ddx, y: L.center.y + ddy };
      } else L.origin = { x: Math.round(start.x + dx), y: Math.round(start.y + dy) };
    },
    shiftFreeGraph(h, dx, dy) {
      if (!dx && !dy) return;
      h.objects.forEach(o => {
        if (o.type !== 'line') { o.x += dx; o.y += dy; return; }
        (o.points || []).forEach(q => { q.x += dx; q.y += dy; if (q.c1) { q.c1.x += dx; q.c1.y += dy; } if (q.c2) { q.c2.x += dx; q.c2.y += dy; } });
        if (o.labelAt) o.labelAt = { x: o.labelAt.x + dx, y: o.labelAt.y + dy };
      });
    },
    // State of a drag of the frame of an automatic layout (layer or complex object): move, or resize.
    layoutDragState(kind, layer, p) {
      return { kind, layer, p0: p, origin: { ...layer.layout.origin }, box: Layout.bounds(layer), moved: false,
        seps: { rankSep: layer.layout.rankSep, nodeSep: layer.layout.nodeSep, radius: layer.layout.radius, laneSize: layer.layout.laneSize, length: layer.layout.length },
        sizes: Layout.graph(layer).nodes.filter(n => !Layout.isHeader(n)).map(n => [n, n.w, n.h, n.x, n.y]), laneSizes: Layout.laneList(layer).flat.map(f => [f.lane, f.lane.layoutLaneSize]) };
    },
    // Objects whose position belongs to the automatic layout: they cannot be moved by hand.
    laidOut(o) {
      const l = this.autoLayer(o); if (!l) return false;
      const L = Layout.config(l);
      const S = Layout.of(l); if (S.owns) return S.owns(o, l, L);
      return o.type === 'line' ? Layout.graph(l).edges.includes(o) : Layout.graph(l).ids.has(o.id);
    },
    // The layer the layout bar works on: the one of the selection, or the drawing layer when nothing is selected.
    workingLayoutLayer() {
      const sel = this.selectedObjects();
      if (sel.length) { const ls = [...new Set(sel.map(o => { const g = this.diagramOf(o); return g ? this.host(g.id) : null; }))]; return ls.length === 1 && ls[0] && window.Layout && Layout.config(ls[0]) ? ls[0] : null; }
      const fd = this.focusDiagram(); return fd && window.Layout && Layout.config(fd) ? fd : null; // inside a complex object
    },
    // Another layout for a complex object, or none (it becomes a plain group). Layers have no layout.
    setLayerLayout(layer, type) {
      if (!layer || !layer.diagram) return;
      this.checkpoint();
      if (!type || type === 'none') { Layout.clear(layer); layer.layout = null; }
      else { // each style starts from its own defaults; the place of the diagram is kept
        const prev = layer.layout || {};
        layer.layout = { ...Layout.defaultsFor(type), ...(prev.type === type ? prev : prev.origin && type !== 'swimlane' ? { origin: prev.origin } : {}), type };
        if (type === 'swimlane' && !layer.objects.some(o => Layout.isHeader(o))) this.makeLanes(layer);
      }
      this.changed();
    },
    // Where a parameter of the bar lives: with Fissa lane size, the width of the selected lane is its own.
    layoutParamTarget(layer, k) {
      const L = layer.layout;
      if (k === 'laneSize' && L.type === 'swimlane' && (L.sizing || 'fixed') === 'fixed') {
        const lane = this.laneOfSelection(layer);
        if (lane && lane.layoutLane === 'lane') return { obj: lane, key: 'layoutLaneSize', value: lane.layoutLaneSize || L.laneSize };
      }
      return { obj: L, key: k, value: L[k] };
    },
    setLayoutParam(layer, k, v) {
      if (!layer || !layer.layout) return;
      if (['rankSep', 'nodeSep', 'radius', 'gap', 'grid', 'minDist', 'bendPenalty', 'laneSize', 'headerSize', 'length', 'unitWidth', 'rowHeight', 'nameWidth', 'resourceWidth'].includes(k)) v = Math.max(0, +v || 0);
      if (['barLabels', 'resources', 'majorOn', 'nameCol', 'dates', 'percent'].includes(k)) v = v === true || v === 'true';
      if (k === 'totalUnits') v = Math.max(0, Math.min(2000, Math.round(+v || 0)));
      if (k === 'startDate') v = /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : '';
      if (['span', 'rotation'].includes(k)) v = +v || 0;
      const t = this.layoutParamTarget(layer, k);
      this.edit(() => { t.obj[t.key] = v; });
    },
    // Swimlanes: the first lanes of a layer, over the shapes already there (each joins the lane above it)
    laneHeader(text, src) {
      const o = this.makeShape(0, 0, 200, 40);
      if (src) Object.assign(o, { shape: src.shape, fill: M.clone(src.fill), stroke: M.clone(src.stroke), font: M.clone(src.font), radius: src.radius });
      else { o.fill = { ...o.fill, type: 'solid', color: '#e8edf6' }; o.font = { ...o.font, bold: true }; }
      o.text = text; o.layoutLane = 'lane';
      return o;
    },
    makeLanes(layer) {
      const nodes = Layout.graph(layer).nodes, b = nodes.length ? M.bbox(nodes, this.find) : null;
      const vert = layer.layout.orient !== 'horizontal', H = layer.layout.headerSize || 40, pad = layer.layout.pad ?? 20;
      const n = b ? Math.min(4, Math.max(2, Math.round((vert ? b.w : b.h) / 200))) : 3, band = b ? (vert ? b.w : b.h) / n : 200;
      for (let i = 0; i < n; i++) {
        const h = this.laneHeader(tr('diagram.lane', { n: i + 1 })); h.layoutOrder = i; h.w = band; h.h = H;
        const a0 = (b ? (vert ? b.x : b.y) : 80) + i * band, f0 = b ? (vert ? b.y : b.x) - H - pad : 80;
        if (vert) { h.x = a0; h.y = f0; } else { h.x = f0 + H / 2 - band / 2; h.y = a0 + band / 2 - H / 2; h.rotation = -90; h.layoutRotated = true; }
        this.addObject(h, layer);
      }
    },
    // The lane of the selection: a selected header, or the lane of a selected node.
    laneOfSelection(layer) {
      for (const o of this.selectedObjects()) {
        if (o.layoutLane === 'lane') return o;
        if (o.layoutLane === 'pool') return Layout.laneList(layer).flat.find(f => f.pool === o)?.lane || o;
        const h = o.layoutLaneId && this.find(o.layoutLaneId); if (h && Layout.isHeader(h)) return h;
      }
      return null;
    },
    poolOfSelection(layer) {
      const list = Layout.laneList(layer);
      for (const o of this.selectedObjects()) {
        if (o.layoutLane === 'pool' && list.groups.some(g => g.pool === o)) return o;
        const lane = o.layoutLane === 'lane' ? o : o.layoutLaneId && this.find(o.layoutLaneId), g = lane && list.groups.find(x => x.lanes.includes(lane));
        if (g) return g.pool;
      }
      return null;
    },
    swimOp(layer, op) {
      const L = Layout.config(layer), list = Layout.laneList(layer), cur = this.laneOfSelection(layer), vert = L.orient !== 'horizontal';
      const reorder = (arr) => arr.forEach((x, i) => { x.layoutOrder = i; });
      const after = () => { const g = Layout.lanes(layer); return g ? { a: vert ? g.bounds.x + g.bounds.w : g.bounds.y + g.bounds.h, f: g.bodyStart - L.headerSize } : { a: 80, f: 80 }; };
      switch (op) {
        case 'lane-add': { // after the selected lane (in its pool), or at the end
          const src = cur && cur.layoutLane === 'lane' ? cur : list.flat.at(-1)?.lane, h = this.laneHeader(tr('diagram.lane', { n: list.flat.length + 1 }), src);
          const p = after(); h.w = L.laneSize; h.h = L.headerSize; if (vert) { h.x = p.a; h.y = p.f; } else { h.x = p.f + L.headerSize / 2 - h.w / 2; h.y = p.a + h.w / 2 - h.h / 2; }
          let sibs = Layout.laneList(layer).top;
          if (cur && cur.layoutLane === 'lane') { sibs = Layout.laneSiblings(layer, cur); if (list.groups.some(g => g.lanes.includes(cur))) h.layoutPool = cur.layoutPool; }
          this.addObject(h, layer);
          const i = cur ? sibs.indexOf(cur.layoutLane === 'lane' ? cur : cur) : -1;
          sibs = sibs.filter(x => x !== h); sibs.splice(i >= 0 ? i + 1 : sibs.length, 0, h); reorder(sibs);
          return h;
        }
        case 'pool-add': { // the selected lanes (or all the lanes outside pools) go into a new pool
          const free = list.top.filter(x => x.layoutLane === 'lane');
          let ls = this.selectedObjects().map(o => o.layoutLane === 'lane' ? o : o.layoutLaneId && this.find(o.layoutLaneId)).filter(x => x && free.includes(x));
          if (!ls.length) ls = free; if (!ls.length) return null;
          ls = [...new Set(ls)].sort((a, b) => list.top.indexOf(a) - list.top.indexOf(b));
          const pool = this.laneHeader('Pool', ls[0]); pool.layoutLane = 'pool';
          pool.x = ls[0].x; pool.y = ls[0].y; pool.w = ls[0].w; pool.h = ls[0].h; if (ls[0].layoutRotated) { pool.rotation = -90; pool.layoutRotated = true; }
          this.addObject(pool, layer);
          const top = list.top.filter(x => !ls.includes(x)); top.splice(list.top.indexOf(ls[0]) - list.top.slice(0, list.top.indexOf(ls[0])).filter(x => ls.includes(x)).length, 0, pool); reorder(top);
          ls.forEach(x => { x.layoutPool = pool.id; }); reorder(ls);
          return pool;
        }
        case 'lane-detach': { // sequence: the header keeps a margin from its neighbours (or touches them again)
          if (!cur || cur.layoutLane !== 'lane') return null;
          if (cur.layoutLaneInset) delete cur.layoutLaneInset; else cur.layoutLaneInset = true;
          return cur;
        }
        case 'pool-remove': { // the pool's lanes take its place
          const pool = this.poolOfSelection(layer); if (!pool) return null;
          const g = list.groups.find(x => x.pool === pool), top = list.top.slice(), i = top.indexOf(pool);
          top.splice(i, 1, ...g.lanes); g.lanes.forEach(x => { delete x.layoutPool; }); reorder(top);
          { const rl = layer.diagram ? layer.layer : layer; rl.objects.splice(rl.objects.indexOf(pool), 1); }
          return g.lanes[0];
        }
        case 'add-node': { // a new activity (or activation, on a lifeline) at the end of the lane, joined from the selected node
          const lane = cur && cur.layoutLane === 'lane' ? cur : list.flat.find(f => f.lane === cur)?.lane || list.flat[0]?.lane; if (!lane) return null;
          const seq = L.kind === 'sequence', from = this.selectedObjects().find(o => o.type !== 'line' && !Layout.isHeader(o) && Layout.graph(layer).ids.has(o.id));
          const o = seq ? this.makeShape(0, 0, vert ? 16 : 60, vert ? 60 : 16) : this.makeShape(0, 0, vert ? 120 : 110, vert ? 50 : 50);
          if (from && !seq) Object.assign(o, { shape: from.shape, fill: M.clone(from.fill), stroke: M.clone(from.stroke), font: M.clone(from.font), radius: from.radius, w: from.w, h: from.h });
          else { o.fill = { ...o.fill, type: 'solid', color: '#ffffff' }; if (!seq) o.radius = 12; }
          if (seq) o.magnets = vert ? 'lr' : 'tb'; // activations: dense magnets on the sides the messages arrive at
          const mates = Layout.graph(layer).nodes.filter(n => n.layoutLaneId === lane.id && n.layoutPos), along = (n) => vert ? n.h : n.w;
          const v = from && from.layoutLaneId === lane.id && from.layoutPos ? from.layoutPos.v + along(from) + 30 : mates.length ? Math.max(...mates.map(n => n.layoutPos.v + along(n))) + 30 : L.pad;
          const W = Layout.lanes(layer)?.lanes.find(l => l.id === lane.id), Wd = W ? (vert ? W.body.w : W.body.h) : L.laneSize;
          o.layoutLaneId = lane.id; o.layoutPos = { u: Math.round((Wd - (vert ? o.w : o.h)) / 2), v }; o.layoutAt = { x: o.x, y: o.y };
          this.addObject(o, layer);
          if (from && !seq) this.addObject(this.makeLine(M.center(from), M.center(o), from.id, o.id), layer);
          return o;
        }
      }
      return null;
    },
    // Operations of the hierarchical layout
    layoutNode() { const l = this.workingLayoutLayer(), sel = this.selectedObjects(); return l && sel.length === 1 && Layout.graph(l).ids.has(sel[0].id) ? sel[0] : null; },
    layoutOp(op) {
      const layer = this.workingLayoutLayer(); if (!layer || layer.locked) return;
      if (Layout.of(layer).free && op === 'add-node') {
        const G = Layout.step(layer), src = this.selectedObjects().find(o => Layout.graph(layer).ids.has(o.id)), nodes = Layout.graph(layer).nodes;
        const o = this.hook(layer, 'newNode', src) // a node of its kind (a class)
          || this.makeShape(0, 0, src ? src.w : 120, src ? src.h : 60, 'shape', src ? { shape: src.shape, fill: M.clone(src.fill), stroke: M.clone(src.stroke), font: M.clone(src.font), radius: src.radius } : {});
        const b = nodes.length ? M.bbox(nodes, this.find) : null;
        o.x = src ? src.x + src.w + 6 * G : b ? b.x + b.w + 6 * G : 80; o.y = src ? src.y : b ? b.y : 80;
        const hit = () => nodes.some(n => o.x < n.x + n.w + 2 * G && o.x + o.w + 2 * G > n.x && o.y < n.y + n.h + 2 * G && o.y + o.h + 2 * G > n.y);
        while (hit()) o.y += o.h + 4 * G;
        this.checkpoint(); this.addObject(o, layer);
        if (src) this.addObject(this.makeLine(M.center(src), M.center(o), src.id, o.id), layer);
        this.typeNew(layer, o, src);
        this.selection = [o.id]; this.changed(); return;
      }
      if (Layout.of(layer).lanes) { this.edit(() => { const from = this.layoutNode(), made = this.swimOp(layer, op); if (made) { this.typeNew(layer, made, from); this.selection = [made.id]; } }); return; }
      const n = this.layoutNode(), sel = this.selectedObjects();
      const like = (src) => this.makeShape(0, 0, src ? src.w : 120, src ? src.h : 60, 'shape', src ? { shape: src.shape, fill: M.clone(src.fill), stroke: M.clone(src.stroke), font: M.clone(src.font), radius: src.radius } : {});
      const at = (src) => src ? { x: src.x, y: src.y } : (() => { const b = M.bbox(Layout.graph(layer).nodes, this.find); return b ? { x: b.x + b.w + 40, y: b.y } : { x: 80, y: 80 }; })();
      const add = (src, parent, order) => {
        const o = like(src), p = at(src || parent); o.x = p.x; o.y = p.y; o.layoutOrder = order;
        this.addObject(o, layer);
        if (parent) this.addObject(this.makeLine(M.center(parent), M.center(o), parent.id, o.id), layer);
        return o;
      };
      const reorder = (list) => list.forEach((x, i) => { x.layoutOrder = i; });
      this.checkpoint();
      let created = null;
      switch (op) {
        case 'add-node': {
          const roots = Layout.graph(layer).nodes.filter(x => !Layout.parents(layer, x.id).length);
          if (roots.length) break; // a tree has a single root (Hierarchical, Radial): new nodes are children or siblings
          created = add(n, null, Math.max(-1, ...roots.map(x => x.layoutOrder ?? 0)) + 1);
          break;
        }
        case 'add-child': {
          if (!n) break;
          delete n.layoutCollapsed;
          const kids = Layout.children(layer, n.id);
          created = add(kids[kids.length - 1] || n, n, Math.max(-1, ...kids.map(x => x.layoutOrder ?? 0)) + 1);
          break;
        }
        case 'add-sibling': {
          if (!n || !Layout.parents(layer, n.id).length) break; // the root has no siblings: there is one root
          const parent = Layout.parents(layer, n.id)[0] || null, sibs = Layout.siblings(layer, n.id);
          created = add(n, parent, 0);
          sibs.splice(sibs.indexOf(n) + 1, 0, created); reorder(sibs);
          break;
        }
        case 'collapse': {
          if (!n || !Layout.children(layer, n.id).length) break;
          if (n.layoutCollapsed) delete n.layoutCollapsed; else n.layoutCollapsed = true;
          break;
        }
        case 'focus': { // radial: the selected node goes to the centre
          if (!n) break;
          layer.layout.root = n.id;
          break;
        }
        case 'root-auto': { delete layer.layout.root; break; }
        case 'branch-axis': { // radial: turn the whole diagram so that the selected node's branch lies on the main axis
          const a = n && Layout.angleOf(layer, n); if (a == null) break;
          const target = (Layout.config(layer).span >= 360 ? 0 : 180);
          let rot = (+layer.layout.rotation || 0) + target - a; rot = ((rot + 180) % 360 + 360) % 360 - 180;
          layer.layout.rotation = Math.round(rot);
          break;
        }
        case 'compact': { Layout.compact(layer); break; } // orthogonal: the smallest distances that keep bends and margins
        case 'reset': {
          Layout.graph(layer).nodes.forEach(x => { delete x.layoutCollapsed; });
          break;
        }
      }
      if (created) { this.typeNew(layer, created, n); this.selection = [created.id]; } // selected, not in text editing: the structure can grow at once
      this.changed();
    },
    // Drag and drop in a hierarchical layout: the node becomes a child of the target (its line from the parent moves).
    layoutDescendants(layer, id) { const g = Layout.graph(layer), seen = new Set(), down = (i) => g.out[i].forEach(t => { if (!seen.has(t)) { seen.add(t); down(t); } }); down(id); return seen; },
    layoutDropTarget(o, p) {
      const layer = this.autoLayer(o); if (!layer) return null;
      const below = this.layoutDescendants(layer, o.id);
      return Layout.graph(layer).nodes.find(n => n !== o && !n.layoutHidden && !below.has(n.id) && p.x >= n.x && p.x <= n.x + n.w && p.y >= n.y && p.y <= n.y + n.h) || null;
    },
    // In a Script, why the node may not go under that parent: no relation of the profile from the parent's type to its
    // own that builds the tree, or a rule the new relation would break ('' if it may).
    layoutDropBlock(o, target, asSibling = false) {
      // a tree has a single root: nothing goes beside it
      if (asSibling && target && this.autoLayer(o) && !Layout.parents(this.autoLayer(o), target.id).length && Layout.of(this.autoLayer(o)).tree) return tr('layout.noSecondRoot');
      const layer = target && this.autoLayer(o); return (layer && this.hook(this.hostOf(o), 'dropBlock', o, target, asSibling)) || '';
    },
    // A free shape (in no group) dragged over a node of a tree-shaped complex object: that object and node, or null.
    freeDropTarget(o, p) {
      if (!o || !Kinds.can(o, 'adopt')) return null; // a free shape: not a line, a text, a Computed shape, locked or in a group
      for (const h of [...this.diagramHosts()].reverse()) {
        if (h.locked || !h.layer || h.layer.locked || h.layer.hidden || !Layout.of(h)?.tree) continue;
        const n = Layout.graph(h).nodes.find(x => x !== o && !x.layoutHidden && p.x >= x.x && p.x <= x.x + x.w && p.y >= x.y && p.y <= x.y + x.h);
        if (n) return { host: h, node: n };
      }
      return null;
    },
    // A shape drawn inside a tree (hierarchical, radial) that already has its root: the last child of the nearest node,
    // never a second root. The first shape of an empty tree is its root.
    joinNearest(o, h) {
      if (!o || o.type === 'line' || o.isText || !window.Layout || !Layout.of(h)?.tree) return;
      const nodes = Layout.graph(h).nodes.filter(n => n.id !== o.id && !n.layoutHidden); if (!nodes.length) return;
      const c = M.center(o), dist = (n) => Math.hypot(Math.max(n.x - c.x, 0, c.x - n.x - n.w), Math.max(n.y - c.y, 0, c.y - n.y - n.h));
      const node = nodes.reduce((a, b) => dist(b) < dist(a) ? b : a), kids = Layout.children(h, node.id);
      this.addObject(this.makeLine(M.center(node), c, node.id, o.id), h);
      o.layoutOrder = Math.max(-1, ...kids.map(k => k.layoutOrder ?? 0)) + 1;
      delete node.layoutCollapsed;
      this.typeNew(h, o, node);
    },
    // The free shape joins the complex object as the last child of the node (inside the undo step already open).
    adoptChild(o, h, node) {
      const from = this.canvas().layers.find(l => l.objects.includes(o)); if (!from) return false;
      const kids = Layout.children(h, node.id);
      from.objects.splice(from.objects.indexOf(o), 1);
      this.addObject(o, h);
      this.addObject(this.makeLine(M.center(node), M.center(o), node.id, o.id), h);
      o.layoutOrder = Math.max(-1, ...kids.map(k => k.layoutOrder ?? 0)) + 1;
      delete node.layoutCollapsed;
      this.typeNew(h, o, node);
      this.selection = [o.id];
      return true;
    },
    // Why a line may not join two objects, by the rules of their complex object ('' if it may), and the tip that says it.
    linkBlock(fromId, toId) { return this.anyHook('blocks', fromId, toId) || ''; },
    // The reason a rule refuses what is being drawn, beside the cursor (e: the pointer event; null hides it).
    ruleTip(e, msg) {
      let tip = document.getElementById('rule-tip');
      if (!e || !msg) { if (tip) tip.hidden = true; return; }
      if (!tip) { tip = document.createElement('div'); tip.id = 'rule-tip'; tip.className = 'rule-tip'; tip.setAttribute('role', 'status'); document.body.append(tip); }
      tip.textContent = msg; tip.hidden = false;
      tip.style.left = (e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 18) + 'px';
    },
    // asSibling (⌥ held while dragging): the node joins the target's parent, right after the target; with a root target it becomes a root
    layoutReparent(o, target, asSibling = false) {
      const layer = this.autoLayer(o); if (!layer || !target || layer.locked) return false;
      if (this.layoutDropBlock(o, target, asSibling)) return false;
      const g = Layout.graph(layer), below = this.layoutDescendants(layer, o.id);
      const parent = asSibling ? Layout.parents(layer, target.id)[0] || null : target;
      if (parent && (parent === o || below.has(parent.id))) return false;
      const line = g.edges.find(e => e.to === o.id), only = g.inc[o.id].length <= 1;
      if (!asSibling && g.inc[o.id].includes(target.id) && only) return false; // already its only parent
      this.checkpoint();
      if (parent && !(g.inc[o.id].includes(parent.id) && only)) {
        if (line) {
          line.from = parent.id; line.points = [M.center(parent), M.center(o)]; delete line.fromMagnet;
          this.hook(this.hostOf(o), 'relink', line, parent, o);
        }
        else this.addObject(this.makeLine(M.center(parent), M.center(o), parent.id, o.id), layer);
      } else if (!parent && line) { const rl = layer.diagram ? layer.layer : layer; rl.objects.splice(rl.objects.indexOf(line), 1); }
      if (asSibling) {
        const sibs = Layout.siblings(layer, target.id).filter(x => x !== o);
        sibs.splice(sibs.indexOf(target) + 1, 0, o); sibs.forEach((x, i) => { x.layoutOrder = i; });
      } else {
        const kids = Layout.children(layer, target.id).filter(x => x !== o);
        o.layoutOrder = Math.max(-1, ...kids.map(k => k.layoutOrder ?? 0)) + 1;
        delete target.layoutCollapsed;
      }
      this.changed();
      return true;
    },
    toggleCollapsed(id) { const o = this.find(id); if (!o || !this.autoLayer(o)) return; this.select([id]); this.layoutOp('collapse'); },
  });

  // Commands of complex objects and of the layout bar (js/commands.js).
  Commands.define('diagram.editParts', { label: 'diagram.editParts', group: 'structure', applies: () => !!App.selectedDiagram(), run: () => App.enterFocus(App.selectedDiagram().id) });
  // in the menus and the Commands panel; not in the command bar, where the hints say «Esc» (docs/ANALISI_BARRA_COMANDI.md §3)
  Commands.define('diagram.exitParts', { label: 'group.exit', group: 'structure', applies: () => !!App.focusGroup, run: () => App.exitFocus() });
  // The operations of the complex object being worked on: a panel of the command bar named after its kind (js/commandbar.js).
  // Each says when it applies (the kind of layout), when it can act (the selection) and its name now (Collapse/Expand…).
  const wl = () => App.workingLayoutLayer && App.workingLayoutLayer(), wcfg = () => { const l = wl(); return l && Layout.config(l); };
  const writable = () => { const l = wl(); return !!l && !l.locked; };
  const node = () => App.layoutNode(), kidsOf = (n) => (n ? Layout.children(wl(), n.id).length : 0);
  const isType = (...ts) => () => { const L = wcfg(); return !!L && ts.includes(L.type); };
  const LOPS = {
    'add-node': { applies: () => { const L = wcfg(); return !!L && !Layout.of(wl()).tree && !!Layout.of(wl()).ops?.includes('layout.add-node'); },
      label: () => { const L = wcfg(); return L && L.type === 'swimlane' ? (L.kind === 'sequence' ? 'lb.op.add-activation' : 'lb.op.add-activity') : Kinds.diagramOf(L)?.addLabel || 'lb.op.add-node'; },
      icon: 'plus' },
    'add-child': { applies: isType('hierarchical', 'radial'), enabled: () => !!node(), icon: 'addChild' },
    'add-sibling': { applies: isType('hierarchical', 'radial'), enabled: () => { const n = node(); return !!n && Layout.parents(wl(), n.id).length > 0; }, icon: 'addSibling' },
    'collapse': { applies: isType('hierarchical', 'radial'), enabled: () => kidsOf(node()) > 0, label: () => (node()?.layoutCollapsed ? 'lb.op.expand' : 'lb.op.collapse'), icon: 'collapse' },
    'branch-axis': { applies: isType('radial'), enabled: () => { const n = node(); return !!n && n !== Layout.rootOf(wl()); }, icon: 'branchAxis' },
    'compact': { applies: isType('orthogonal'), icon: 'compact' },
    'reset': { applies: () => !!wcfg() },
    'lane-add': { applies: isType('swimlane'), icon: 'lane' },
    'pool-add': { applies: isType('swimlane'), enabled: () => Layout.laneList(wl()).top.some(x => x.layoutLane === 'lane'), icon: 'lanes' },
    'pool-remove': { applies: isType('swimlane'), enabled: () => !!App.poolOfSelection(wl()), icon: 'poolOff' },
    'lane-detach': { applies: () => { const L = wcfg(); return !!L && L.type === 'swimlane' && L.kind === 'sequence'; },
      enabled: () => { const ln = App.laneOfSelection(wl()); return !!ln && ln.layoutLane === 'lane'; },
      label: () => { const ln = wl() && App.laneOfSelection(wl()); return ln && ln.layoutLaneInset ? 'lb.op.lane-reattach' : 'lb.op.lane-detach'; }, icon: 'laneDetach' },
  };
  for (const [op, d] of Object.entries(LOPS))
    Commands.define('layout.' + op, { label: d.label || 'lb.op.' + op, group: 'structure', applies: d.applies, icon: d.icon,
      enabled: () => writable() && (!d.enabled || d.enabled()), run: () => App.layoutOp(op) });
  Commands.define('layout.set', { label: 'layout.set', group: 'structure', run: (sel, k, v) => App.setLayoutParam(App.workingLayoutLayer(), k, v) });
  Commands.define('diagram.convert', { label: 'diagram.convert', group: 'structure', applies: () => !!App.selectedDiagram(), enabled: () => !App.selectedDiagram()?.locked, run: () => App.convertDiagram(App.selectedDiagram()) });
  Commands.decorate('diagram.editParts', { icon: 'pencil', order: 10, important: true }).decorate('diagram.exitParts', { order: 11, important: true }).decorate('diagram.convert', { order: 80, important: true });

  // The inspector's sections and layouts of complex objects (js/inspector.js, js/kinds.js); in js/inspector-sections.js until
  // phase C6 of the refactoring.
  {
    const { tr, tx, ta, esc, $, $$ } = Inspector.helpers;
    const A = () => window.App, M = () => window.Model, objName = (o) => window.UI.parts.objName(o);
    Kinds
      // the operations of its layout are the first panel of the bar (js/commandbar.js), Convert to drawing among them
      .bar('diagram', { shown: ['@order'], more: ['@style'] })
      .layout('diagram', {
        // a kind may add its own first (a Script the box of its profile)
        sections: () => [...(A().hook(A().selectedDiagram(), 'sections') || []), ['geometry', 'open'], ['stroke', 'closed'], ['fill', 'closed'], ['text', 'closed'], ['shadow', 'closed']],
        heading: ctx => { const h = ctx.diagram, kind = A().diagramKind(h.layout); return { title: tr('ins.diagramTitle', { kind: A().diagramLabel(kind) }), subtitle: tr('ins.diagramSubtitle', { name: h.diagram.name, n: ctx.sel.length }), glyph: 'schema' }; },
      });
  }

  // The names of the kinds, in the current language: one for each kind declared so far.
  Object.defineProperty(App, 'DIAGRAM_KINDS', { configurable: true, get: () => Object.fromEntries(Kinds.diagrams().map(d => [d.name, App.diagramLabel(d.name)])) });

  // The complex objects of the engine; the others are modules (UML, Gantt, profiles).
  const tree = (centre, kids) => ({ node, link }) => { const r = node(0, 0, tr(centre)); kids().forEach((t, i) => link(r, node(i * 120, 120, t))); };
  Kinds
    .diagram('hierarchical', { order: 10, type: 'hierarchical', list: 'object', create: tree('diagram.sample.root', () => [1, 2].map(n => tr('diagram.sample.child', { n }))) })
    .diagram('radial', { order: 20, type: 'radial', list: 'object', create: tree('diagram.sample.center', () => ['one', 'two', 'three', 'four'].map(k => tr('diagram.sample.' + k))) })
    .diagram('orthogonal', { order: 30, type: 'orthogonal', list: 'object', create({ node, link }) { link(node(0, 0, tr('diagram.sample.a')), node(220, 0, tr('diagram.sample.b'))); } })
    .diagram('activity', { order: 50, type: 'swimlane', sub: true, list: 'model', panel: 'activity', create({ p, put }) { this.startLanes(p, put); } });
})();
