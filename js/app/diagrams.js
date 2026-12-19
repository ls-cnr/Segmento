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

/* Segmento — complex objects: kinds, hosts, creation and conversion, the layout bar, swimlanes, new parents.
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
        if (this.isClassDiagram(l)) this.umlEnforce(l);
        if (this.isSequenceDiagram(l)) this.seqEnforce(l);
        if (this.isScript(l)) this.scriptEnforce(l);
        const sig = Layout.signature(l);
        if (this._layoutSigs[l.id] === sig) continue;
        Layout.apply(l);
        if (this.isScript(l)) this.scriptReadBack(l);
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
    DIAGRAM_KINDS: Object.defineProperties({}, Object.fromEntries(['hierarchical', 'radial', 'orthogonal', 'class', 'activity', 'sequence', 'gantt', 'script'].map(k => [k, { enumerable: true, get: () => tr('diagram.kind.' + k) }]))),
    diagramLabel(k) { return I18n.has('diagram.kind.' + k) ? tr('diagram.kind.' + k) : k; },
    diagramKind(L) { return L ? L.kind === 'script' ? 'script' : (L.type === 'swimlane' ? (L.kind === 'sequence' ? 'sequence' : 'activity') : L.type === 'orthogonal' && L.kind === 'class' ? 'class' : L.type) : null; },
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
      // a Script starts from the profile of a service architecture: the library that reads it first
      if (kind === 'script' && !window.YAML) { Profile.load().then(() => this.createDiagram(kind, p), (e) => this.toast ? this.toast(e.message) : alert(e.message)); return null; }
      this.checkpoint();
      const c = this.canvas(), gid = M.uid();
      let type = kind === 'activity' || kind === 'sequence' ? 'swimlane' : kind === 'class' ? 'orthogonal' : kind;
      let L;
      if (kind === 'script') {
        const source = typeof p.source === 'string' ? p.source : Profile.template(), res = Profile.parse(source);
        L = { ...this.scriptLayout(null, res, source), origin: { x: Math.round(p.x), y: Math.round(p.y) } };
        type = L.type;
      } else L = { ...Layout.defaultsFor(type), type, origin: { x: Math.round(p.x), y: Math.round(p.y) } };
      if (type === 'swimlane' && kind !== 'script') L.kind = kind;
      if (kind === 'class') L.kind = kind;
      (c.groups = c.groups || []).push({ id: gid, parent: null, name: this.DIAGRAM_KINDS[kind], layout: L });
      const put = (o) => { o.group = gid; layer.objects.push(o); return o; };
      const node = (x, y, text) => { const o = this.makeShape(p.x + x, p.y + y, 100, 50); o.text = text; return put(o); };
      const link = (a, b) => put(this.makeLine(M.center(a), M.center(b), a.id, b.id));
      const SP = kind === 'script' ? Profile.parse(L.profile.source).profile : null;
      if (SP && SP.sample && SP.sample.nodes.length) { // the profile's own starting diagram
        const h = this.host(gid), made = {};
        // a value may be given per language ({ en: …, it: … })
        const loc = (a) => Object.fromEntries(Object.entries(a || {}).map(([k, v]) => [k, v && typeof v === 'object' && !Array.isArray(v) && ('en' in v || 'it' in v) ? (v[I18n.lang] ?? v.en ?? v.it) : v]));
        // lanes: made from the nodes when the profile says which attribute picks the lane (lane_by), three otherwise
        if (type === 'swimlane' && !(SP.layout && SP.layout.lane_by)) for (let i = 0; i < 3; i++) { const hd = this.laneHeader(tr('diagram.lane', { n: i + 1 })); Object.assign(hd, { layoutOrder: i, x: p.x + i * 200, y: p.y, w: 200, h: 40 }); put(hd); }
        for (const n of SP.sample.nodes) {
          const o = put(this.makeShape(p.x + n.at[0], p.y + n.at[1], 120, 60));
          o.pattrs = { ...Profile.defaults(SP.nodes[n.type]), ...loc(n.attrs) };
          this.scriptTypeShape(h, SP, o, n.type);
          o.pattrs = { ...o.pattrs, ...loc(n.attrs) };
          if (n.size) { o.w = n.size[0]; o.h = n.size[1]; }
          const T = SP.nodes[n.type]; if (T && T.text) { o.text = Profile.render(T.text, o.pattrs); o._ptext = o.text; }
          made[n.id] = o;
        }
        for (const e of SP.sample.edges) for (const t of e.to) {
          const a = made[e.from], b = made[t]; if (!a || !b) continue;
          const E = SP.edges[e.type], l = link(a, b); l.ptype = e.type; l.pattrs = { ...Profile.defaults(E), ...loc(e.attrs) };
          if (E.label) l.text = Profile.render(E.label, l.pattrs);
        }
      } else if (SP) { // a node of the first type that starts a tree relation, and two of the types it leads to
        const h = this.host(gid), tree = Object.values(SP.edges).find(e => e.role === 'tree' && e.from.length && e.to.length) || Object.values(SP.edges).find(e => e.from.length && e.to.length);
        const typed = (type, x, y) => { const o = put(this.makeShape(p.x + x, p.y + y, 120, 60)); this.scriptTypeShape(h, SP, o, type); return o; };
        if (type === 'swimlane') for (let i = 0; i < 3; i++) { const hd = this.laneHeader(tr('diagram.lane', { n: i + 1 })); Object.assign(hd, { layoutOrder: i, x: p.x + i * 200, y: p.y, w: 200, h: 40 }); put(hd); }
        if (tree) {
          const r = typed(tree.from[0], 0, 0), kids = [tree.to[0], tree.to[1] || tree.to[0]];
          kids.forEach((t, i) => { const k = typed(t, i * 160, 140), l = link(r, k); l.ptype = tree.name; l.pattrs = Profile.defaults(tree); if (tree.label) l.text = Profile.render(tree.label, l.pattrs); });
        } else if (SP.concrete.length) typed(SP.concrete[0], 0, 0);
      } else if (type === 'swimlane') {
        for (let i = 0; i < 3; i++) { const h = this.laneHeader(tr('diagram.lane', { n: i + 1 })); Object.assign(h, { layoutOrder: i, x: p.x + i * 200, y: p.y, w: 200, h: 40 }); put(h); }
      } else if (kind === 'gantt') { // a summary with two tasks and a milestone (docs/ANALISI_GANTT.md)
        const el = (k, text, g) => { const o = put(this.ganttElement(k, 0, 0)); o.text = text; Object.assign(o.gantt, g); return o; };
        const s = el('summary', tr('diagram.gantt.project'), { order: 0 });
        const a = el('task', tr('diagram.gantt.analysis'), { parent: s.id, order: 0, start: 0, duration: 3, progress: 100 });
        const d = el('task', tr('diagram.gantt.development'), { parent: s.id, order: 1, start: 3, duration: 5, progress: 40 });
        const m = el('milestone', tr('diagram.gantt.release'), { parent: s.id, order: 2, start: 8 });
        for (const [p, q] of [[a, d], [d, m]]) put(this.makeLine(M.center(p), M.center(q), p.id, q.id)).ganttDep = 'FS';
        L.totalUnits = 10; // the «Project length» field shows the length of the grid, not 0
      } else if (kind === 'class') { // two classes, one attribute and one operation each, and an association between them
        const x = Math.round(p.x / 10) * 10, y = Math.round(p.y / 10) * 10;
        const a = put(this.umlClass(x, y, { name: tr('diagram.uml.classA'), attrs: '-id : Integer', ops: '+ operation() : void' }));
        const b = put(this.umlClass(x + 260, y, { name: tr('diagram.uml.classB'), attrs: '-id : Integer', ops: '+ operation() : void' }));
        link(a, b).umlRel = 'association';
      } else if (type === 'orthogonal') {
        const a = node(0, 0, tr('diagram.sample.a')), b = node(220, 0, tr('diagram.sample.b')); link(a, b);
      } else {
        const r = node(0, 0, tr(type === 'radial' ? 'diagram.sample.center' : 'diagram.sample.root'));
        (type === 'radial' ? ['one', 'two', 'three', 'four'].map(k => tr('diagram.sample.' + k)) : [1, 2].map(n => tr('diagram.sample.child', { n }))).forEach((t, i) => link(r, node(i * 120, 120, t)));
      }
      this.selection = this.host(gid).objects.map(o => o.id);
      this.changed();
      this.selection = this.host(gid).objects.map(o => o.id); // with the parts the layout made (lanes from the nodes)
      this.changed();
      return gid;
    },
    // fn() run in a scratch document (made, laid out and drawn by the app as usual) without touching the real one: its
    // history, edited state and view come back as they were. For the Mermaid import (js/mermaid.js).
    inScratch(fn) {
      const keep = { doc: this.doc, ci: this.ci, selection: this.selection, activeLayerId: this.activeLayerId, focusGroup: this.focusGroup, sigs: this._layoutSigs,
        undo: M.History.undo.length, redo: M.History.redo.slice(), own: ['render', 'setDirty', 'listeners'].map(k => [k, Object.prototype.hasOwnProperty.call(this, k), this[k]]) };
      try {
        this.doc = M.newDocument(); this.ci = 0; this.selection = []; this.focusGroup = null; this._layoutSigs = {};
        this.activeLayerId = this.doc.canvases[0].layers[0].id;
        this.render = () => {}; this.setDirty = () => {}; this.listeners = [];
        return fn(this.canvas());
      } finally {
        Object.assign(this, { doc: keep.doc, ci: keep.ci, selection: keep.selection, activeLayerId: keep.activeLayerId, focusGroup: keep.focusGroup, _layoutSigs: keep.sigs });
        for (const [k, own, v] of keep.own) { if (own) this[k] = v; else delete this[k]; }
        M.History.undo.length = keep.undo; M.History.redo.splice(0, M.History.redo.length, ...keep.redo);
      }
    },
    // The picture of a metamodel's starting diagram (its sample), for the Model tool's list: the diagram is made and
    // laid out in a scratch document, drawn to SVG, and the real document comes back untouched (history, edited state).
    async diagramPreview(source, pfx = 'pv-', kind = 'script') {
      if (!window.YAML) await Profile.load();
      const keep = { doc: this.doc, ci: this.ci, selection: this.selection, activeLayerId: this.activeLayerId, focusGroup: this.focusGroup, sigs: this._layoutSigs,
        undo: M.History.undo.length, redo: M.History.redo.slice(), own: ['render', 'setDirty', 'listeners'].map(k => [k, Object.prototype.hasOwnProperty.call(this, k), this[k]]) };
      let out = '';
      try {
        this.doc = M.newDocument(); this.ci = 0; this.selection = []; this.focusGroup = null; this._layoutSigs = {};
        this.activeLayerId = this.doc.canvases[0].layers[0].id;
        this.render = () => {}; this.setDirty = () => {}; this.listeners = [];
        if (!this.createDiagram(kind, { x: 40, y: 40, source })) return '';
        const c = this.canvas(), body = R.canvasSVG(c, { noBackground: true, pfx, zoom: 1 });
        // the size of what was drawn (lanes and texts included), measured in the page
        const NS = 'http://www.w3.org/2000/svg', probe = document.createElementNS(NS, 'svg');
        probe.setAttribute('style', 'position:absolute;left:-10000px;top:0;width:10px;height:10px;visibility:hidden');
        probe.innerHTML = `<g>${body}</g>`; document.body.append(probe);
        let b; try { b = probe.firstChild.getBBox(); } finally { probe.remove(); }
        const pad = 6;
        out = `<svg viewBox="${b.x - pad} ${b.y - pad} ${b.width + pad * 2} ${b.height + pad * 2}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${body}</svg>`;
      } finally {
        Object.assign(this, { doc: keep.doc, ci: keep.ci, selection: keep.selection, activeLayerId: keep.activeLayerId, focusGroup: keep.focusGroup, _layoutSigs: keep.sigs });
        for (const [k, own, v] of keep.own) { if (own) this[k] = v; else delete this[k]; }
        M.History.undo.length = keep.undo; M.History.redo.splice(0, M.History.redo.length, ...keep.redo);
      }
      return out;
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
    isGantt(h) { return !!(h && h.layout && h.layout.type === 'gantt'); },
    // A new element of a Gantt: its kind, its look (a task light, a summary dark, a milestone a black diamond)
    ganttElement(kind, x, y) {
      const o = this.makeShape(x, y, 72, 14);
      o.gantt = { kind, start: 0, duration: kind === 'milestone' ? 0 : 1, progress: 0, order: 0 };
      o.text = ''; o.radius = kind === 'milestone' ? 0 : 3;
      const look = { task: ['#d6e6ff', '#3a5a8c'], summary: ['#3a5a8c', '#24406b'], milestone: ['#1d1d1f', '#1d1d1f'] }[kind];
      o.fill = { ...o.fill, type: 'solid', color: look[0] }; o.stroke = { ...o.stroke, color: look[1], width: 1 };
      if (kind === 'milestone') o.shape = 'Diamond';
      o.font = { ...o.font, bold: false }; // in the column of the names a summary is bold anyway
      return o;
    },
    isSequenceDiagram(h) { return !!(h && h.layout && h.layout.type === 'swimlane' && h.layout.kind === 'sequence'); },
    // The sequence diagram a message belongs to.
    // The end of a message dragged in a sequence diagram (js/interact/edit.js): dropped on the lifeline of another
    // object, or (for a destruction) on one of its activations, it destroys that object there. true when handled.
    seqDropEnd(o, p) {
      const A0 = this.find(o.from), sd = A0 && this.sequenceDiagramOf(A0); if (!sd || !A0.layoutPos || A0.layoutLane) return false;
      const t = o.to && this.find(o.to), vert = sd.layout.orient !== 'horizontal', g = Layout.lanes(sd); if (!g) return false;
      let lane = g.lanes.find(ln => ln.id !== A0.layoutLaneId && (vert ? Math.abs(p.x - ln.line.x1) <= 10 && p.y >= ln.line.y1 && p.y <= ln.line.y2 + 30 : Math.abs(p.y - ln.line.y1) <= 10 && p.x >= ln.line.x1 && p.x <= ln.line.x2 + 30));
      // on an activation: an ordinary message attaches to it; a destruction destroys its object
      if (t && !t.layoutLane) { if (o.seqMsg !== 'destroy' || !t.layoutLaneId || t.layoutLaneId === A0.layoutLaneId) return false; lane = g.lanes.find(ln => ln.id === t.layoutLaneId); }
      if (!lane) return false;
      o.to = lane.id; o.seqMsg = 'destroy'; delete o.toMagnet;
      o.layoutMsgAt = Math.max(0, Math.min(vert ? A0.h : A0.w, vert ? p.y - A0.y : p.x - A0.x));
      o.points = [o.points[0], o.points[o.points.length - 1]];
      return true;
    },
    sequenceDiagramOf(o) { const g = this.diagramOf(o), h = g && this.host(g.id); return this.isSequenceDiagram(h) ? h : null; },
    // The kind a message of a sequence diagram must have: create to the head of an object, self between two
    // activations of the same lifeline, otherwise the one chosen (sync when none). null: not a message.
    seqKindOf(l) {
      const a = this.find(l.from), b = this.find(l.to);
      if (l.type !== 'line' || !a || !b || a === b || Layout.isHeader(a)) return null;
      if (Layout.isHeader(b)) return b.layoutLane === 'lane' && a.layoutLaneId !== b.id ? (l.seqMsg === 'destroy' ? 'destroy' : 'create') : null; // to the head: creation; to the lifeline: destruction
      if (a.layoutLaneId === b.layoutLaneId) return 'self';
      if (['sync', 'async', 'reply', 'destroy'].includes(l.seqMsg)) return l.seqMsg;
      if (l.seqMsg) return 'sync';
      return l.head === 'openArrow' ? (l.stroke && l.stroke.pattern === 'dash' ? 'reply' : 'async') : 'sync'; // drawn before the kinds
    },
    // Every message shows its kind: head, dashes, and «create» / «destroy» above its label.
    seqEnforce(h) {
      for (const l of h.objects) {
        const k = l.type === 'line' ? this.seqKindOf(l) : null;
        if (!k) { if (l.seqMsg) delete l.seqMsg; continue; }
        const r = M.SEQ_MSGS[k];
        l.seqMsg = k; l.head = r.head; l.tail = 'none';
        if (!l.stroke || l.stroke.pattern !== r.pattern) l.stroke = { ...l.stroke, pattern: r.pattern };
        const bare = String(l.text || '').replace(/^«(create|destroy)»\s*/, '');
        const text = r.stereo ? (bare ? r.stereo + '\n' + bare : r.stereo) : bare;
        if ((l.text || '') !== text) l.text = text;
      }
    },
    ganttOf(o) { const h = o && this.autoLayer(o); return this.isGantt(h) ? h : null; },
    // Closes or opens a summary of a Gantt (its triangle, the command bar's Close/Open)
    ganttToggle(id) {
      const o = this.find(id); if (!o || !o.gantt || Gantt.kindOf(o) !== 'summary') return;
      const h = this.ganttOf(o); if (!h || h.locked) return;
      this.checkpoint(); o.gantt.collapsed = !o.gantt.collapsed; if (!o.gantt.collapsed) delete o.gantt.collapsed;
      this.changed();
    },
    // + Task, + Summary, + Milestone: a new element after the selected one (Gantt.placeNew), selected
    ganttAdd(kind) {
      const h = this.workingLayoutLayer(); if (!this.isGantt(h) || h.locked) return;
      const sel = this.selectedObjects().filter(o => o.gantt && o.type !== 'line');
      this.checkpoint();
      const at = Gantt.placeNew(h, sel.length === 1 ? sel[0] : null), o = this.ganttElement(kind, 0, 0);
      o.text = tr('gantt.new.' + kind);
      Object.assign(o.gantt, { order: at.order, start: at.start }); if (at.parent) o.gantt.parent = at.parent;
      if (kind === 'task') o.gantt.duration = 2;
      const ref = this.find(h.objects.find(x => x.gantt)?.id); if (ref) o.font = M.clone(ref.font);
      this.addObject(o, h); this.selection = [o.id]; this.changed();
    },
    // Start, duration or progress of an element of a Gantt, from the inspector (a summary's are derived)
    setGanttField(o, k, v) {
      if (!o || !o.gantt || this.isLocked(o) || !this.ganttOf(o) || Gantt.kindOf(o) === 'summary' || !['start', 'duration', 'progress'].includes(k)) return;
      let n = Math.round(+v); if (!Number.isFinite(n)) return;
      n = k === 'progress' ? Math.max(0, Math.min(100, n)) : k === 'duration' ? Math.max(Gantt.kindOf(o) === 'task' ? 1 : 0, n) : Math.max(0, n);
      if (n === +o.gantt[k]) { this.changed(); return; }
      this.checkpoint(); o.gantt[k] = n; this.changed();
    },
    // «Export as Excel»: the working Gantt (or the one of the selection) as an .xlsx table, downloaded
    async ganttExcel() {
      const h = this.workingLayoutLayer && this.workingLayoutLayer();
      if (!this.isGantt(h) || !window.GanttXlsx) return null;
      const data = await GanttXlsx.build(h), base = String(h.name || this.doc.title || 'Gantt').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Gantt';
      this.download(base + '.xlsx', data, GanttXlsx.MIME);
      return data;
    },
    // «Mermaid»: the working complex object (or the one of the selection) as Mermaid text, downloaded as .mmd
    mermaidExport() {
      const h = this.workingLayoutLayer && this.workingLayoutLayer();
      const text = h && window.MermaidIO && MermaidIO.write && MermaidIO.write(h); if (!text) return null;
      const base = String(h.name || this.doc.title || 'Diagram').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Diagram';
      this.download(base + '.mmd', text, 'text/plain;charset=utf-8');
      return text;
    },
    // A press on a name in the column of a Gantt: selects its element; a second press soon after edits the name (the
    // first redraws the name, so the browser sends no dblclick). The press must not take the focus from the editor.
    ganttNameClick(id, e) {
      const o = this.find(id), h = o && this.ganttOf(o); if (!o || !h) return;
      const last = this._ganttNameClick, now = performance.now(); this._ganttNameClick = { id: o.id, t: now };
      if (last && last.id === o.id && now - last.t < 450) { e.preventDefault(); this._ganttNameClick = null; this.beginTextEdit(o); return; }
      if (this.focusGroup !== h.id) this.enterFocus(h.id);
      this.selection = [o.id]; this.changed();
    },
    // The name of an element of a Gantt (the inspector's Name field); one line
    setGanttName(o, v) {
      if (!o || !o.gantt || this.isLocked(o) || !this.ganttOf(o)) return;
      const t = String(v || '').replace(/\s*\n\s*/g, ' ').trim(); if (t === (o.text || '')) return;
      this.checkpoint(); o.text = t; this.changed();
    },
    // The resources assigned to an element of a Gantt: a list of names, without repeats
    setGanttResources(o, list) {
      if (!o || !o.gantt || o.gantt.kind !== 'task' || this.isLocked(o) || !this.ganttOf(o)) return;
      const r = [...new Set((list || []).map(x => String(x).trim()).filter(Boolean))];
      if (JSON.stringify(r) === JSON.stringify(o.gantt.resources || [])) return;
      this.checkpoint(); if (r.length) o.gantt.resources = r; else delete o.gantt.resources; this.changed();
    },
    setGanttDep(line, k) {
      if (!line || this.isLocked(line) || !Gantt.DEPS.includes(k) || line.ganttDep === k || !this.ganttOf(line)) return;
      this.checkpoint(); line.ganttDep = k; this.changed();
    },
    setSeqMsg(line, k) {
      if (!line || this.isLocked(line) || !['sync', 'async', 'reply', 'destroy'].includes(k)) return;
      const now = this.seqKindOf(line); if (!now || M.SEQ_MSGS[now].auto || now === k) return;
      const to = this.find(line.to); if (to && Layout.isHeader(to)) return; // a destruction on the lifeline stays one (redraw it to an activation for another kind)
      this.checkpoint(); line.seqMsg = k;
      // a destruction ends on the lifeline of the object (where the X is), not on its activation
      if (k === 'destroy' && to && to.layoutLaneId) { const hd = this.find(to.layoutLaneId); if (hd) { line.to = hd.id; delete line.toMagnet; } }
      this.changed();
    },
    // The lanes of a swimlane layout as ordinary shapes, drawn as the layout draws them.
    // What a Gantt draws by itself (frame, header, grid, ticks, column of the names) as shapes and lines of a drawing:
    // for «Convert to Drawing» and for the .graffle export (the same picture as js/render.js ganttGrid)
    ganttAsShapes(h) {
      if (!this.isGantt(h) || !window.Gantt) return [];
      const P = Gantt.picture(h), g = P.g, out = [];
      const rect = (x, y, w, hh, fill, stroke) => { const s = this.makeShape(x, y, w, hh); s.text = ''; s.fill = fill && fill !== 'none' ? { ...s.fill, type: 'solid', color: fill } : { ...s.fill, type: 'none' }; s.stroke = stroke && stroke !== 'none' ? { ...s.stroke, color: stroke, width: 1 } : { ...s.stroke, type: 'none' }; out.push(s); return s; };
      const seg = (x1, y1, x2, y2, color, width) => { const l = this.makeLine({ x: x1, y: y1 }, { x: x2, y: y2 }); l.stroke = { ...l.stroke, color, width, pattern: 'solid' }; l.head = 'none'; l.tail = 'none'; l.lineType = 'straight'; out.push(l); };
      const text = (x, y, w, hh, str, font, align = 'left') => { const s = rect(x, y, w, hh, null, 'none'); s.text = str; s.font = { ...s.font, bold: false, italic: false, ...font }; s.textAlign = align; s.vAlign = 'middle'; s.wrap = false; s.margin = 0; return s; };
      for (const r of P.rects) rect(r.x, r.y, r.w, r.h, r.fill, r.stroke);
      for (const q of P.lines) seg(q.x1, q.y1, q.x2, q.y2, q.color, q.width);
      for (const t of P.texts) text(t.x, t.y, t.w, t.h, t.text, t.font, t.align);
      // the names in the bars, over the bars (the caller moves these in front)
      if (g.barLabels) for (const r of g.rows) {
        const o = r.o, f = o.font || {}, size = Math.min(+f.size || 12, g.R * .6), name = String(o.text || '').split('\n')[0]; if (!name) continue;
        const font = { family: f.family || 'Helvetica', size, bold: r.kind === 'summary' || !!f.bold, italic: !!f.italic };
        const pad = r.summary && o.w >= 14 ? 16 : 4, w = R.measureText ? R.measureText(name, font).width : name.length * size * .55, inside = r.kind !== 'milestone' && w + pad + 4 <= o.w;
        text(inside ? o.x + pad : o.x + o.w + 5, r.y, Math.max(w + 6, 20), g.R, name, { ...font, color: inside && r.kind === 'summary' ? '#ffffff' : (f.color || '#1d1d1f') }).layoutFront = true;
      }
      return out;
    },

    lanesAsShapes(h) {
      if (this.isGantt(h)) return this.ganttAsShapes(h);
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
      if (L.type === 'orthogonal') this.shiftFreeGraph(h, dx, dy);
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
      if (Layout.config(h).type === 'orthogonal') {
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
      if (L.type === 'orthogonal') return o.type === 'line' && Layout.graph(l).edges.includes(o); // free graph: the shapes are the user's, the lines the layout's
      if (L.type === 'gantt') return o.type === 'line' && !!o.ganttDep; // the elements are moved and stretched by hand, the Gantt puts them on the grid; the dependencies are its
      if (L.type === 'swimlane') { // the nodes move by hand inside their lanes; the headers are placed by the layout
        if (o.type === 'line') return (L.kind === 'sequence' || L.routing === 'orthogonal') && Layout.graph(l).edges.includes(o);
        return Layout.isHeader(o);
      }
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
      this.checkpoint(); t.obj[t.key] = v; this.changed();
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
      if (Layout.config(layer).type === 'orthogonal' && op === 'add-node') {
        const G = Math.max(1, +Layout.config(layer).grid || 10), src = this.selectedObjects().find(o => Layout.graph(layer).ids.has(o.id)), nodes = Layout.graph(layer).nodes;
        const o = this.isClassDiagram(layer) ? this.umlClass(0, 0) // a class diagram: a new class
          : this.makeShape(0, 0, src ? src.w : 120, src ? src.h : 60, 'shape', src ? { shape: src.shape, fill: M.clone(src.fill), stroke: M.clone(src.stroke), font: M.clone(src.font), radius: src.radius } : {});
        if (o.uml && src) { o.font = M.clone(src.font); o.stroke = M.clone(src.stroke); o.fill = M.clone(src.fill); this.fitUml(o); }
        const b = nodes.length ? M.bbox(nodes, this.find) : null;
        o.x = src ? src.x + src.w + 6 * G : b ? b.x + b.w + 6 * G : 80; o.y = src ? src.y : b ? b.y : 80;
        const hit = () => nodes.some(n => o.x < n.x + n.w + 2 * G && o.x + o.w + 2 * G > n.x && o.y < n.y + n.h + 2 * G && o.y + o.h + 2 * G > n.y);
        while (hit()) o.y += o.h + 4 * G;
        this.checkpoint(); this.addObject(o, layer);
        if (src) this.addObject(this.makeLine(M.center(src), M.center(o), src.id, o.id), layer);
        this.scriptTypeNew(layer, o, src);
        this.selection = [o.id]; this.changed(); return;
      }
      if (Layout.config(layer).type === 'swimlane') { this.checkpoint(); const from = this.layoutNode(), made = this.swimOp(layer, op); if (made) { this.scriptTypeNew(layer, made, from); this.selection = [made.id]; } this.changed(); return; }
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
      if (created) { this.scriptTypeNew(layer, created, n); this.selection = [created.id]; } // selected, not in text editing: the structure can grow at once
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
      if (asSibling && target && this.autoLayer(o) && !Layout.parents(this.autoLayer(o), target.id).length && ['hierarchical', 'radial'].includes(Layout.config(this.autoLayer(o)).type)) return tr('layout.noSecondRoot');
      const layer = target && this.autoLayer(o), h = layer && this.scriptOf(o); if (!h || !o.ptype) return '';
      const P = this.scriptP(h), parent = asSibling ? Layout.parents(layer, target.id)[0] || null : target;
      if (!P || !parent || !parent.ptype || parent === o) return '';
      const tree = Profile.edgesFor(P, parent.ptype, o.ptype).filter(k => !['cross-link', 'ignore'].includes(P.edges[k].role));
      if (!tree.length) return tr('rule.noTreeRelation', { from: Profile.typeLabel(P.nodes[parent.ptype] || { name: parent.ptype }), to: Profile.typeLabel(P.nodes[o.ptype] || { name: o.ptype }) });
      const g = Layout.graph(layer); if (g.inc[o.id].includes(parent.id)) return '';
      return this.scriptBlocks(parent.id, o.id);
    },
    // A free shape (in no group) dragged over a node of a tree-shaped complex object: that object and node, or null.
    freeDropTarget(o, p) {
      if (!o || !Kinds.can(o, 'adopt')) return null; // a free shape: not a line, a text, a Computed shape, locked or in a group
      for (const h of [...this.diagramHosts()].reverse()) {
        if (h.locked || !h.layer || h.layer.locked || h.layer.hidden || !['hierarchical', 'radial'].includes(Layout.config(h).type)) continue;
        const n = Layout.graph(h).nodes.find(x => x !== o && !x.layoutHidden && p.x >= x.x && p.x <= x.x + x.w && p.y >= x.y && p.y <= x.y + x.h);
        if (n) return { host: h, node: n };
      }
      return null;
    },
    // A shape drawn inside a tree (hierarchical, radial) that already has its root: the last child of the nearest node,
    // never a second root. The first shape of an empty tree is its root.
    joinNearest(o, h) {
      if (!o || o.type === 'line' || o.isText || !window.Layout || !['hierarchical', 'radial'].includes(Layout.config(h)?.type)) return;
      const nodes = Layout.graph(h).nodes.filter(n => n.id !== o.id && !n.layoutHidden); if (!nodes.length) return;
      const c = M.center(o), dist = (n) => Math.hypot(Math.max(n.x - c.x, 0, c.x - n.x - n.w), Math.max(n.y - c.y, 0, c.y - n.y - n.h));
      const node = nodes.reduce((a, b) => dist(b) < dist(a) ? b : a), kids = Layout.children(h, node.id);
      this.addObject(this.makeLine(M.center(node), c, node.id, o.id), h);
      o.layoutOrder = Math.max(-1, ...kids.map(k => k.layoutOrder ?? 0)) + 1;
      delete node.layoutCollapsed;
      this.scriptTypeNew(h, o, node);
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
      this.scriptTypeNew(h, o, node);
      this.selection = [o.id];
      return true;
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
          const h = this.scriptOf(o), P = h && this.scriptP(h);
          if (P && line.ptype && parent.ptype && o.ptype && !Profile.edgesFor(P, parent.ptype, o.ptype).includes(line.ptype)) {
            const k = Profile.edgesFor(P, parent.ptype, o.ptype).find(x => !['cross-link', 'ignore'].includes(P.edges[x].role));
            if (k) { line.ptype = k; line.pattrs = Object.fromEntries(Object.entries(line.pattrs || {}).filter(([a]) => P.edges[k].attributes[a])); }
          }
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
    'add-node': { applies: () => { const L = wcfg(); return !!L && (L.type === 'orthogonal' || L.type === 'swimlane'); },
      label: () => { const L = wcfg(); return L && L.type === 'swimlane' ? (L.kind === 'sequence' ? 'lb.op.add-activation' : 'lb.op.add-activity') : L && L.kind === 'class' ? 'lb.op.add-node2' : 'lb.op.add-node'; },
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
  const ganttSummary = () => { const s = App.selectedObjects(), o = s.length === 1 && s[0].gantt && s[0].type !== 'line' ? s[0] : null; return o && Gantt.kindOf(o) === 'summary' ? o : null; };
  for (const k of ['task', 'summary', 'milestone']) Commands.define('layout.gantt-' + k, { label: 'gantt.add.' + k, group: 'structure', icon: 'gantt' + k[0].toUpperCase() + k.slice(1), applies: isType('gantt'), enabled: writable, run: () => App.ganttAdd(k) });
  Commands.define('layout.mermaid', { label: 'mermaid.export', icon: 'mermaidExport', group: 'structure', applies: () => !!(window.MermaidIO && MermaidIO.exportKind && MermaidIO.exportKind(wl())), run: () => App.mermaidExport() });
  Commands.define('layout.gantt-excel', { label: 'gantt.excel', icon: 'excelExport', group: 'structure', applies: isType('gantt'), run: () => App.ganttExcel() });
  Commands.define('layout.gantt-collapse', { label: () => (ganttSummary()?.gantt.collapsed ? 'gantt.expand' : 'gantt.collapse'), icon: 'collapse', group: 'structure', applies: isType('gantt'),
    enabled: () => { const sum = ganttSummary(); return writable() && !!sum && wl().objects.some(x => x.gantt && x.gantt.parent === sum.id); },
    run: () => { const o = App.selectedObjects()[0]; if (o) App.ganttToggle(o.id); } });
  Kinds.trait('gantttask', { match: o => !!o.gantt && o.type !== 'line' && Gantt.kindOf(o) === 'task', caps: { resizeAcross: false } })
    .trait('ganttfixed', { match: o => !!o.gantt && o.type !== 'line' && Gantt.kindOf(o) !== 'task', caps: { resize: false } });
  Commands.define('layout.set', { label: 'layout.set', group: 'structure', run: (sel, k, v) => App.setLayoutParam(App.workingLayoutLayer(), k, v) });
  Commands.define('diagram.convert', { label: 'diagram.convert', group: 'structure', applies: () => !!App.selectedDiagram(), enabled: () => !App.selectedDiagram()?.locked, run: () => App.convertDiagram(App.selectedDiagram()) });
  Commands.decorate('diagram.editParts', { icon: 'pencil', order: 10, important: true }).decorate('diagram.exitParts', { order: 11, important: true }).decorate('diagram.convert', { order: 80, important: true });

  // The inspector's sections and layouts of complex objects (js/inspector.js, js/kinds.js); in js/inspector-sections.js until
  // phase C6 of the refactoring.
  {
    const { tr, tx, ta, esc, $, $$ } = Inspector.helpers;
    const A = () => window.App, M = () => window.Model, objName = (o) => window.UI.parts.objName(o);
    Inspector
      // ---- a complex object: a Script shows its profile (js/profile-ui.js); Edit parts and Convert are in the command bar
      .section('diagram', {
        fields: [
          { type: 'slot', bare: true, params: { className: 'script-profile', attrs: { 'data-script-profile': '', hidden: '' }, fields: [
            { type: 'slot', bare: true, params: { className: 'sp-head', fields: [
              { type: 'slot', bare: true, params: { tag: 'span', className: 'sp-label', text: 'script.profile' } },
              { type: 'slot', bare: true, params: { tag: 'strong', attrs: { 'data-sp': 'name' } } },
              { type: 'readout', bare: true, property: 'id', params: { binding: 'sp', className: 'sp-id' } },
            ] } },
            { type: 'slot', bare: true, params: { className: 'sp-state', attrs: { 'data-sp': 'state' } } },
            { type: 'slot', bare: true, params: { tag: 'ul', className: 'sp-errors', attrs: { 'data-sp': 'errors' } } },
            { label: 'script.theme', type: 'select/text', property: 'theme', className: 'sp-theme',
              attrs: { 'data-sp': 'theme-row', hidden: '' }, params: { binding: 'sp' } },
            // the problems of the diagram against its profile: a heading and the list, written by ProfileUI.profilePane
            { type: 'slot', bare: true, params: { className: 'sp-problems-head', attrs: { 'data-sp': 'problems-head' } } },
            { type: 'slot', bare: true, params: { tag: 'ul', className: 'sp-problems', attrs: { 'data-sp': 'problems' } } },
            { type: 'slot', bare: true, params: { className: 'sp-update', attrs: { 'data-sp': 'update', hidden: '' }, fields: [
              { type: 'readout', bare: true, property: 'update-text', params: { binding: 'sp' } },
            ] } },
            { type: 'slot', bare: true, params: { className: 'computed-actions', fields: [
              { type: 'buttons/one', bare: true, property: 'script-restyle', params: {
                binding: 'modern-action', title: 'script.restyleTitle', text: 'script.restyle', attrs: { hidden: '' },
              } },
            ] } },
          ] } },
        ],
        update(dp) { const h = A().selectedDiagram(); if (!h) return; window.ProfileUI?.profilePane(dp, h); },
      });
    Kinds
      // the operations of its layout are the first panel of the bar (js/commandbar.js), Convert to drawing among them
      .bar('diagram', { shown: ['script.editProfile', '@order'], more: ['script.restyle', 'script.updateProfile', 'script.saveToLibrary', 'script.exportProfile', '@style'] })
      .layout('diagram', {
        // the box of the profile only for a Script: the other complex objects have nothing to show there
        sections: () => [...(A().isScript(A().selectedDiagram()) ? [['diagram', 'open']] : []), ['geometry', 'open'], ['stroke', 'closed'], ['fill', 'closed'], ['text', 'closed'], ['shadow', 'closed']],
        heading: ctx => { const h = ctx.diagram, kind = A().diagramKind(h.layout); return { title: tr('ins.diagramTitle', { kind: A().diagramLabel(kind) }), subtitle: tr('ins.diagramSubtitle', { name: h.diagram.name, n: ctx.sel.length }), glyph: 'schema' }; },
      });
  }
})();
