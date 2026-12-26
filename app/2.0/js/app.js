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

/* Application state, commands and canvas interaction (tools). */
(function () {
  const M = window.Model, R = window.Render;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const DEFAULTS_KEY = 'omniclone.defaults.v1';
  const tr = (k, p) => I18n.t(k, p);

  const TOOLS = window.TOOLS_LIST = [
    { id: 'select', name: 'Selection', key: 'v', num: '1', icon: 'select' },
    { id: 'shape', name: 'Shape', key: 's', num: '2', icon: 'shape' },
    { id: 'line', name: 'Line', key: 'c', num: '3', icon: 'line' },
    { id: 'text', name: 'Text', key: 't', num: '4', icon: 'text' },
    { id: 'pen', name: 'Polyline', key: 'e', num: '5', icon: 'polyline' },
    { id: 'point', name: 'Point Editor', key: 'f', num: '6', icon: 'pointEditor', extra: true },
    { id: 'divider', name: 'Divider', key: null, num: '7', icon: 'divider', extra: true },
    { id: 'diagram', name: 'Diagram', key: 'd', num: '8', icon: 'diagram', extra: true },
    { id: 'computed', name: 'Computed', key: null, icon: 'computed', extra: true }, // a Computed shape with an empty script
    { id: 'brush', name: 'Style Brush', key: 'w', num: '9', icon: 'brush', extra: true },
    { id: 'stamp', name: 'Rubber Stamp', key: 'r', num: '0', icon: 'stamp', extra: true },
    { id: 'magnet', name: 'Magnet', key: 'm', icon: 'magnet', extra: true },
    { id: 'zoom', name: 'Zoom', key: 'z', icon: 'zoom', extra: true },
    { id: 'hand', name: 'Hand', key: null, icon: 'hand', extra: true, hint: 'Space' },
    { id: 'browse', name: 'Action Browse', key: 'b', icon: 'browse', extra: true },
  ];
  // names in the current language (js/locales: tool.<id>)
  TOOLS.forEach(t => Object.defineProperty(t, 'name', { get: () => tr('tool.' + t.id), enumerable: true }));

  const App = window.App = {
    TOOLS,
    doc: null, ci: 0, activeLayerId: null,
    selection: [], tool: 'select', sticky: false, zoom: 1,
    showRulers: true, showGrid: true, showPageBreaks: true, showSidebar: true, showInspector: true,
    smartGuidesOn: true, showMagnets: false,
    clipboard: null, editingId: null, hoverTarget: null, marquee: null, smartGuides: null, ghost: '',
    brushStyle: null, stampObj: null, pen: null, selPoint: null, pointEdit: false, selVertex: null, guideMode: false, selGuide: null, activeGuides: null, hoverMagnet: null, gridCopy: null,
    styles: {
      shape: Object.assign({ id: 'style-shape', type: 'shape', shape: 'Rectangle', w: 100, h: 70 }, M.defaultShapeStyle()),
      line: Object.assign({ id: 'style-line', type: 'line', points: [] }, M.defaultLineStyle()),
      text: Object.assign({ id: 'style-text', type: 'shape', shape: 'Rectangle', w: 60, h: 20, isText: true }, M.defaultTextStyle()),
    },
    listeners: [],
    focusGroup: null,      // group being edited ("focus"): its members can be selected one by one
    clipboardGroups: [],

    /* ----- accessors ----- */
    canvas() { return this.doc.canvases[this.ci]; },
    activeLayer() {
      const c = this.canvas();
      return c.layers.find(l => l.id === this.activeLayerId) || c.layers[0];
    },
    allObjects(c = this.canvas()) { return c.layers.flatMap(l => l.objects); },
    find(id) { for (const l of App.canvas().layers) { const o = l.objects.find(x => x.id === id); if (o) return o; } return null; },
    layerOf(id) { return this.canvas().layers.find(l => l.objects.some(o => o.id === id)); },
    selectedObjects() { return this.selection.map(id => this.find(id)).filter(Boolean); },
    isLocked(o) { const l = this.layerOf(o.id); return (l && l.locked) || o.locked; },
    styleKind() { return this.tool === 'line' || this.tool === 'multipart' ? 'line' : this.tool === 'text' ? 'text' : 'shape'; },
    // Objects the inspector edits: the selection, or the current tool's style when nothing is selected.
    targets() {
      const sel = this.selectedObjects();
      return sel.length ? sel : [this.styles[this.styleKind()]];
    },
    on(fn) { this.listeners.push(fn); },

    /* ----- history ----- */
    // a step of undo; name: what it undoes («Spessore»), shown as «Annulla Spessore» (kept in front of the snapshot)
    checkpoint(name) { M.History.push((name ? '#' + name + '\n' : '') + JSON.stringify({ doc: this.doc, ci: this.ci })); },
    stepName(which = 'undo') { const s = M.History[which].at(-1); return s?.[0] === '#' ? s.slice(1, s.indexOf('\n')) : ''; },
    undo() {
      if (!M.History.undo.length) return;
      const name = this.stepName('undo');
      M.History.redo.push((name ? '#' + name + '\n' : '') + JSON.stringify({ doc: this.doc, ci: this.ci }));
      const s = JSON.parse(M.History.undo.pop().replace(/^#.*\n/, ''));
      this.doc = s.doc; this.ci = Math.min(s.ci, this.doc.canvases.length - 1);
      this.selection = this.selection.filter(id => this.find(id));
      this.changed();
    },
    redo() {
      if (!M.History.redo.length) return;
      const name = this.stepName('redo');
      M.History.undo.push((name ? '#' + name + '\n' : '') + JSON.stringify({ doc: this.doc, ci: this.ci }));
      const s = JSON.parse(M.History.redo.pop().replace(/^#.*\n/, ''));
      this.doc = s.doc; this.ci = Math.min(s.ci, this.doc.canvases.length - 1);
      this.selection = this.selection.filter(id => this.find(id));
      this.changed();
    },

    /* ----- change propagation ----- */
    changed(opts = {}) {
      M.ensureInheritance(this.doc);
      this.doc.canvases.forEach(c => M.cleanupGroups(c));
      if (this.focusGroup && !M.groupById(this.canvas(), this.focusGroup)) this.focusGroup = null;
      this.runLayerLayouts();
      const shift = this.fitCanvas();
      this.render();
      if (shift && (shift.dx || shift.dy)) { // keep the view still when the canvas grew up/left
        const sc = $('#scroller');
        sc.scrollLeft += shift.dx * this.zoom; sc.scrollTop += shift.dy * this.zoom;
      }
      if (!opts.clean && !opts.canvasSwitch) this.setDirty(true);
      if (!opts.quiet) this.listeners.forEach(fn => fn(opts));
    },

    /* ----- document state (file, edited) ----- */
    filePath: null, fileHandle: null, dirty: false,
    setDirty(v) {
      if (this.dirty === v) return;
      this.dirty = v;
      this.syncWindow();
    },
    isPristine() { return !this.filePath && !this.fileHandle && !this.dirty; },
    syncWindow() {
      document.title = `${this.doc.title}${this.dirty ? tr('doc.editedSuffix') : ''}`;
      if (window.native) native.setState({ edited: this.dirty, filePath: this.filePath, title: this.doc.title, pristine: this.isPristine() });
    },

    /* ----- default settings ----- */
    loadDefaults() {
      let d = null;
      try { d = JSON.parse(localStorage.getItem(DEFAULTS_KEY)); } catch (e) { d = null; }
      this.defaults = d && typeof d === 'object' ? M.upgradeShadows(d) : null;
      M.setDefaults(this.defaults);
    },
    applyDefaults() {
      this.styles = M.clone(FACTORY_STYLES);
      const d = this.defaults;
      if (d && d.styles) ['shape', 'line', 'text'].forEach(k => { if (d.styles[k]) Object.assign(this.styles[k], M.clone(d.styles[k])); });
      const v = (d && d.view) || {};
      this.zoom = v.zoom || 1;
      this.showRulers = v.showRulers !== false;
      this.showPageBreaks = v.showPageBreaks !== false;
      this.smartGuidesOn = v.smartGuidesOn !== false;
    },
    // Remember the current tool styles, canvas and document settings for every new document.
    saveCurrentAsDefaults() {
      const c = this.canvas();
      const pick = (o, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, M.clone(o[k])]));
      const styles = {};
      ['shape', 'line', 'text'].forEach(k => { const st = M.clone(this.styles[k]); delete st.id; delete st.points; delete st.text; styles[k] = st; });
      const d = {
        styles,
        canvas: pick(c, ['mode', 'orientation', 'pagesX', 'pagesY', 'minPagesX', 'minPagesY', 'showPageBreaks', 'fill', 'background', 'units', 'scale', 'grid']),
        document: pick(this.doc, ['margins']),
        view: { zoom: this.zoom, showRulers: this.showRulers, showPageBreaks: this.showPageBreaks, smartGuidesOn: this.smartGuidesOn },
        saved: new Date().toISOString(),
      };
      try { localStorage.setItem(DEFAULTS_KEY, JSON.stringify(d)); } catch (e) { /* storage unavailable */ }
      this.defaults = d; M.setDefaults(d);
    },
    restoreFactoryDefaults() {
      try { localStorage.removeItem(DEFAULTS_KEY); } catch (e) { /* ignore */ }
      this.defaults = null; M.setDefaults(null);
    },

    // Fixed canvases are a grid of pages. Flexible canvases are one continuous sheet that grows
    // (in page-sized steps, right/down and up/left) to contain everything on it.
    fitCanvas() {
      let shift = null;
      // while a drag lays the diagram out at every move, the sheet keeps its size: it would shift under the pointer
      if (this._freezeCanvas) return shift;
      this.doc.canvases.forEach(c => {
        if (c.mode === 'fixed') { M.sizePages(c); return; }
        const pg = M.pageSize(c), find = (id) => { for (const l of c.layers) { const o = l.objects.find(x => x.id === id); if (o) return o; } return null; };
        const objs = this.allObjects(c);
        // the lanes of a swimlane layout and the grid of a Gantt are drawn past their objects
        const withLanes = (box) => { if (!window.Layout) return box; for (const l of this.diagramHosts(c)) { const g = l.layout?.type === 'swimlane' ? Layout.lanes(l) : l.layout?.type === 'gantt' && window.Gantt ? { bounds: Gantt.bounds(l) } : null; if (!g) continue; const q = g.bounds; box = box ? (() => { const x = Math.min(box.x, q.x), y = Math.min(box.y, q.y); return { x, y, w: Math.max(box.x + box.w, q.x + q.w) - x, h: Math.max(box.y + box.h, q.y + q.h) - y }; })() : q; } return box; };
        let bb = withLanes(M.bbox(objs, find));
        if (bb && c === this.canvas() && (bb.x < 0 || bb.y < 0) && !this._dragging) {
          const dx = bb.x < 0 ? Math.ceil(-bb.x / pg.w) * pg.w : 0;
          const dy = bb.y < 0 ? Math.ceil(-bb.y / pg.h) * pg.h : 0;
          this.moveObjects(objs, dx, dy);
          c.guides.forEach(g => { g.pos += g.axis === 'h' ? dy : dx; });
          // automatic layouts move with their objects (origin, centre, the boxes they last laid out)
          [...c.layers, ...(c.groups || [])].forEach(l => { // complex objects move with their objects (origin, centre, the boxes they last laid out)
            if (l.layout?.origin) l.layout.origin = { x: l.layout.origin.x + dx, y: l.layout.origin.y + dy };
            if (l.layout?.center) l.layout.center = { x: l.layout.center.x + dx, y: l.layout.center.y + dy };
            (l.objects || []).forEach(o => { if (o.layoutAt) o.layoutAt = { ...o.layoutAt, x: o.layoutAt.x + dx, y: o.layoutAt.y + dy }; });
          });
          shift = { dx, dy };
          bb = withLanes(M.bbox(objs, find));
        }
        const px = bb ? Math.ceil((bb.x + bb.w + 1) / pg.w) : 1;
        const py = bb ? Math.ceil((bb.y + bb.h + 1) / pg.h) : 1;
        c.pagesX = Math.max(isFinite(px) ? px : 1, c.minPagesX || 1, 1);
        c.pagesY = Math.max(isFinite(py) ? py : 1, c.minPagesY || 1, 1);
        M.sizePages(c);
      });
      return shift;
    },

    /* ----- rendering ----- */
    render() {
      const c = this.canvas();
      const svg = $('#paper');
      const z = this.zoom;
      svg.setAttribute('width', c.width * z);
      svg.setAttribute('height', c.height * z);
      svg.setAttribute('viewBox', `0 0 ${c.width} ${c.height}`);
      this._translationPreview = null;
      $('#content').innerHTML = R.canvasSVG(c, { zoom: z, showGrid: this.showGrid, showPageBreaks: this.showPageBreaks, editingId: this.editingId, editingField: this.editField });
      this.markFocus();
      this.markGridCopy();
      this.renderOverlay();
    },
    // A free translation changes positions and connected routes, not shape geometry.
    // Keep existing shape/filter nodes so WebKit can reuse its shadow surfaces.
    renderTranslation(objects) {
      if (!objects.length) { this.render(); return; }
      const c = this.canvas(), content = $('#content');
      if (this.diagramHosts(c).length || c.layers.some(l => l.layout)) { this.render(); return; }
      const ids = new Set(objects.map(o => o.id));
      const wholeLayer = c.layers.find(l => l.visible && l.objects.length === objects.length && l.objects.every(o => o.type !== 'line' && !o.layoutHidden && ids.has(o.id)));
      if (wholeLayer) {
        let preview = this._translationPreview;
        if (!preview || !preview.wrapper.isConnected || preview.layer !== wholeLayer || preview.ids !== [...ids].join(',')) {
          const layerNode = content.querySelector(`[data-layer="${wholeLayer.id}"]`);
          const children = layerNode && [...layerNode.children];
          const positions = children && children.map(el => {
            const m = /^translate\(([-+.0-9e]+) ([-+.0-9e]+)\)/.exec(el.getAttribute('transform') || '');
            return m ? { id: el.dataset.id, x: +m[1], y: +m[2] } : null;
          });
          if (positions?.length === objects.length && positions.every(Boolean)) {
            const wrapper = document.createElementNS('http://www.w3.org/2000/svg', 'g');
            wrapper.style.willChange = 'transform';
            layerNode.append(wrapper); wrapper.append(...children);
            preview = this._translationPreview = { wrapper, positions, layer: wholeLayer, ids: [...ids].join(',') };
          }
        }
        if (preview?.wrapper.isConnected) {
          const first = this.find(preview.positions[0].id), dx = first.x - preview.positions[0].x, dy = first.y - preview.positions[0].y;
          if (preview.positions.every(p => { const o = this.find(p.id); return Math.abs(o.x - p.x - dx) < .001 && Math.abs(o.y - p.y - dy) < .001; })) {
            // One composited translation also reuses the already rasterized shadows
            // when a complete grid/layer moves as a unit.
            preview.wrapper.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
            this.markFocus(); this.markGridCopy(); this.renderOverlay(); return;
          }
        }
      }
      const nodes = new Map([...content.querySelectorAll('.obj[data-id]')].map(el => [el.dataset.id, el]));
      if (objects.some(o => !nodes.has(o.id))) { this.render(); return; } // first frame of a duplicate
      for (const o of objects) if (o.type !== 'line') {
        let xf = `translate(${o.x} ${o.y})`;
        if (o.rotation) xf += ` rotate(${o.rotation} ${o.w / 2} ${o.h / 2})`;
        nodes.get(o.id).setAttribute('transform', xf);
      }
      const underLines = [], ctx = { zoom: this.zoom, canvasFill: c.fill.color, find: this.find,
        editingId: this.editingId, editingField: this.editField, underLines };
      for (const layer of [...c.layers].reverse()) if (layer.visible) for (const o of layer.objects) {
        if (o.type !== 'line' || o.layoutHidden) continue;
        const node = nodes.get(o.id); if (!node) { this.render(); return; }
        // Refresh all routes: jumps can change even on an unselected crossing line.
        node.outerHTML = R.objectSVG(o, ctx);
        if (o.stroke?.type !== 'none' && o.stroke?.width > 0) underLines.push(o);
      }
      this.markFocus(); this.markGridCopy(); this.renderOverlay();
    },
    renderOverlay() {
      $('#overlay').innerHTML = R.overlaySVG(this) + this.groupOverlay() + this.pointOverlay() + this.gridCopyOverlay() + this.guideOverlay() + (this.pivotOverlay?.() || '') + (this.imagePanOverlay?.() || '');
      this.drawRulers();
    },
    // Focus: everything outside the edited group fades.
    markFocus() {
      document.body.classList.toggle('group-focus', !!this.focusGroup);
      if (!this.focusGroup) return;
      const inside = new Set(M.groupObjects(this.canvas(), this.focusGroup).map(o => o.id));
      $$('#content .obj').forEach(g => g.classList.toggle('out-of-focus', !inside.has(g.dataset.id)));
    },
    // Dashed frames: the group being edited, and every selected group.
    groupOverlay() {
      const c = this.canvas(), z = this.zoom, frame = (gid, cls, pad) => {
        const b = M.bbox(M.groupObjects(c, gid), this.find); if (!b) return '';
        return `<rect class="${cls}" data-group-frame="${gid}" x="${b.x - pad / z}" y="${b.y - pad / z}" width="${b.w + 2 * pad / z}" height="${b.h + 2 * pad / z}" fill="none" stroke-width="${1 / z}" stroke-dasharray="${4 / z} ${3 / z}" pointer-events="none"/>`;
      };
      const own = (gid) => !M.groupById(c, gid)?.layout; // a complex object has the frame of its layout instead
      let s = this.focusGroup && own(this.focusGroup) ? frame(this.focusGroup, 'focus-frame', 10) : '';
      for (const u of this.selectedUnits()) if (M.isGroupId(c, u) && own(u)) s += frame(u, 'group-frame', 6);
      return s;
    },
    drawRulers() {
      if (!this.showRulers) return;
      const paper = $('#paper').getBoundingClientRect();
      const hr = $('#ruler-h'), vr = $('#ruler-v');
      const hb = hr.getBoundingClientRect(), vb = vr.getBoundingClientRect();
      const sel = M.bbox(this.selectedObjects(), this.find);
      const c = this.canvas();
      R.drawRuler(hr, true, paper.left - hb.left, this.zoom, M.measure(c), sel && [sel.x, sel.x + sel.w], c.width);
      R.drawRuler(vr, false, paper.top - vb.top, this.zoom, M.measure(c), sel && [sel.y, sel.y + sel.h], c.height);
    },

    /* ----- selection ----- */
    select(ids, add, opts = {}) {
      ids = [].concat(ids || []);
      if (!opts.raw) ids = this.expandUnits(ids);
      this.selection = add ? [...new Set([...this.selection, ...ids])] : ids;
      if (this.selPoint && !(this.selection.length === 1 && this.selection[0] === this.selPoint.id)) this.selPoint = null;
      if (this.selVertex && !(this.selection.length === 1 && this.selection[0] === this.selVertex.id)) this.selVertex = null;
      if (this.pointEdit && !this.pointTarget()) { this.pointEdit = false; document.body.classList.remove('point-edit'); }
      if (this.selection.length) {
        const l = this.layerOf(this.selection[this.selection.length - 1]);
        if (l) this.activeLayerId = l.id;
      }
      this.renderOverlay();
      this.listeners.forEach(fn => fn({ selection: true }));
    },
    // A click selects units: an object, or the group around it as seen from the focus group.
    expandUnits(ids) {
      const c = this.canvas();
      if (this.focusGroup && ids.some(id => { const o = this.find(id); return o && !M.groupChain(c, o).includes(this.focusGroup); })) this.exitFocus(false);
      const out = new Set();
      for (const id of ids) { const o = this.find(id); if (o) M.unitObjects(c, M.unitOf(c, o, this.focusGroup)).forEach(x => out.add(x.id)); else out.add(id); }
      return [...out];
    },
    selectedUnits() {
      const c = this.canvas(), units = [];
      for (const o of this.selectedObjects()) { const u = M.unitOf(c, o, this.focusGroup) ?? M.unitOf(c, o); if (!units.includes(u)) units.push(u); }
      return units;
    },
    // The single group selected, if the selection is exactly one group.
    selectedGroup() {
      const u = this.selectedUnits();
      return u.length === 1 && M.isGroupId(this.canvas(), u[0]) && M.groupObjects(this.canvas(), u[0]).length === this.selection.length ? u[0] : null;
    },
    enterFocus(gid, o) {
      { const g = M.groupById(this.canvas(), gid); if (g && !Kinds.canGroup(g, 'enter')) return; } // a reference to a custom shape is closed: its parts come from the shape
      this.focusGroup = gid;
      this.select(o ? o.id : [], false);
      this.render(); this.listeners.forEach(fn => fn({ selection: true }));
    },
    // Leaving the focus selects the group that was being edited.
    exitFocus(selectGroup = true) {
      const gid = this.focusGroup; if (!gid) return false;
      this.focusGroup = M.groupById(this.canvas(), gid)?.parent || null;
      if (selectGroup) this.select(M.groupObjects(this.canvas(), gid).map(o => o.id), false, { raw: true });
      this.render();
      return true;
    },
    groupSelection() {
      const c = this.canvas(), units = this.selectedUnits();
      if (units.length < 2) return null;
      if (this.selectedObjects().some(o => this.isLocked(o))) return null;
      this.checkpoint();
      const id = M.uid(), parent = this.focusGroup || null;
      (c.groups = c.groups || []).push({ id, parent, name: 'Gruppo' });
      for (const u of units) { const g = M.groupById(c, u); if (g) g.parent = id; else this.find(u).group = id; }
      // members become contiguous in the layer of the frontmost member, keeping their order
      const members = new Set(M.groupObjects(c, id).map(o => o.id));
      const order = [];
      for (let li = c.layers.length - 1; li >= 0; li--) c.layers[li].objects.forEach((o, i) => { if (members.has(o.id)) order.push({ o, li, i }); });
      const front = order[order.length - 1], layer = c.layers[front.li];
      const anchor = layer.objects[front.i];
      c.layers.forEach(l => { l.objects = l.objects.filter(o => !members.has(o.id) || o === anchor); });
      layer.objects.splice(layer.objects.indexOf(anchor), 1, ...order.map(x => x.o));
      this.selection = [...members];
      this.changed();
      return id;
    },
    ungroupSelection() {
      const c = this.canvas(), groups = this.selectedUnits().filter(u => M.isGroupId(c, u));
      if (!groups.length) return false;
      this.checkpoint();
      for (const gid of groups) {
        const g = M.groupById(c, gid);
        if (g.layout) { const h = this.host(gid); if (h) Layout.clear(h); delete g.layout; } // a complex object: its parts become ordinary
        c.layers.forEach(l => l.objects.forEach(o => { if (o.group === gid) { if (g.parent) o.group = g.parent; else delete o.group; } }));
        c.groups.forEach(h => { if (h.parent === gid) h.parent = g.parent || null; });
        c.groups = c.groups.filter(h => h !== g);
      }
      this.changed();
      this.select(this.selection, false, { raw: true });
      return true;
    },
    // Copies keep the groups that are copied whole; a group copied in part is left out.
    snapshotGroups(objs) {
      const c = this.canvas(), ids = new Set(objs.map(o => o.id));
      const complete = (gid) => M.groupObjects(c, gid).every(o => ids.has(o.id));
      const groups = [], seen = new Set();
      const out = objs.map(o => { const cl = M.clone(o); if (cl.group && !complete(cl.group)) delete cl.group; return cl; });
      for (const o of objs) for (const gid of M.groupChain(c, o)) {
        if (seen.has(gid) || !complete(gid)) continue;
        seen.add(gid); const r = M.clone(M.groupById(c, gid)); if (r.parent && !complete(r.parent)) r.parent = null; groups.push(r);
      }
      return { objs: out, groups };
    },
    selectAll() { this.select(this.canvas().layers.filter(l => l.visible && !l.locked).flatMap(l => l.objects.filter(o => !o.layoutHidden).map(o => o.id))); },

    setTool(id, sticky = false) {
      if (this.pen) this.finishPen(false);
      if (this.guideMode) this.toggleGuideMode(false);
      this.tool = id; this.sticky = sticky; this.mpPick = null;
      this.brushStyle = null; this.stampObj = null;
      this.showMagnets = id === 'magnet' || id === 'line';
      document.body.dataset.tool = id;
      this.renderOverlay();
      this.listeners.forEach(fn => fn({ tool: true }));
    },
    toolDone() { if (!this.sticky && this.tool !== 'select') this.setTool('select'); },

    /* ----- object creation ----- */
    writableLayer(layer = this.activeLayer()) {
      if (layer && layer.diagram) return !layer.locked && layer.visible ? layer : null; // a complex object
      return layer && !layer.locked && layer.visible ? layer
        : this.canvas().layers.find(l => !l.locked && l.visible) || null;
    },
    addObject(o, layer = this.activeLayer()) {
      layer = this.writableLayer(layer);
      if (!layer) return null;
      // into a complex object: given as the target, being edited from inside, or a line between two of its members
      let gid = layer.diagram ? layer.id : null, drawnIn = null;
      if (layer.diagram) layer = layer.layer;
      else if (!o.group) {
        const fd = this.focusDiagram();
        if (fd && fd.layer === layer) {
          // Match the visible frame, including its constant screen-space padding.
          const box = window.Layout && Layout.bounds(fd), margin = 16 / this.zoom;
          const p = o.type === 'line' ? { x: (o.points[0].x + o.points.at(-1).x) / 2, y: (o.points[0].y + o.points.at(-1).y) / 2 } : M.center(o);
          const inside = box && p.x >= box.x - margin && p.x <= box.x + box.w + margin && p.y >= box.y - margin && p.y <= box.y + box.h + margin;
          if (inside) { gid = fd.id; drawnIn = fd; } // drawn inside the object being edited: a tree takes it under its nearest node
          else { this.focusGroup = null; if (!this._quietOutside) this.toast(tr('diagram.outsideFrame', { name: fd.diagram?.name || tr('pane.group') })); }
        }
        if (o.type === 'line' && o.from && o.to) { const a = this.diagramOf(this.find(o.from)), b = this.diagramOf(this.find(o.to)); if (a && a === b) gid = a.id; }
      }
      if (gid) { o.group = gid; const i = layer.objects.map(x => x.group).lastIndexOf(gid); layer.objects.splice(i < 0 ? layer.objects.length : i + 1, 0, o); }
      else layer.objects.push(o);
      if (drawnIn) this.joinNearest?.(o, drawnIn);
      return o;
    },
    makeShape(x, y, w, h, kind = 'shape', extra = {}) {
      const st = M.clone(this.styles[kind]);
      delete st.id;
      return Object.assign(st, { id: M.uid(), type: 'shape', x, y, w, h, text: '', rotation: 0 }, extra);
    },
    // A text whose mode cannot change (docs/ANALISI_TESTO_V2.md §3): generated by a Script profile, a UML class, a
    // Computed shape; such a text is always simple.
    textModeFixed(o) { return !!o && (!!o.uml || o.shape === 'Computed' || !!(o.ptype && this.scriptOf && this.scriptOf(o))); },
    // The mode of a text: 'simple' (also when absent or fixed), 'markdown' or 'latex'.
    // (an object outside the document, as in the preview of an import, cannot be looked up: its own mode counts)
    textModeOf(o) {
      if (!o || (o.textMode !== 'markdown' && o.textMode !== 'latex')) return 'simple';
      try { return this.textModeFixed(o) ? 'simple' : o.textMode; } catch (e) { return o.uml || o.shape === 'Computed' || o.ptype ? 'simple' : o.textMode; }
    },
    makeLine(p1, p2, from, to) {
      const st = M.clone(this.styles.line);
      delete st.id;
      const line=Object.assign(st, { id: M.uid(), type: 'line', points: [p1, p2], from: from || null, to: to || null });
      this.ensureSelfLoop(line);return line;
    },

    /* ----- edit commands ----- */
    deleteSelection() {
      const sel = this.selectedObjects().filter(o => !this.isLocked(o));
      if (!sel.length) return;
      this.checkpoint();
      const ids = new Set(sel.map(o => o.id));
      // inside a complex object a connection has no meaning without its shape: it goes with it
      for (const o of this.allObjects()) if (o.type === 'line' && !ids.has(o.id) && !this.isLocked(o) && this.diagramOf(o) && ((o.from && ids.has(o.from)) || (o.to && ids.has(o.to)))) ids.add(o.id);
      for (const o of sel) if (this.isHub(o)) for (const l of this.hubBranches(o)) if (!this.isLocked(l)) ids.add(l.id); // a multipart connection goes whole
      this.detachConnections(ids);
      this.canvas().layers.forEach(l => { l.objects = l.objects.filter(o => !ids.has(o.id)); });
      this.selection = [];
      this.changed();
    },
    // Resolve endpoints while the removed shapes still exist, including across layers.
    // A Computed shape becomes its drawing: shapes, lines and texts in a group named like it (one object: no group).
    // The script, its properties and data are gone; lines connected to it keep their ends where they are.
    convertComputed(o) {
      if (!o || o.shape !== 'Computed' || this.isLocked(o) || !window.Computed) return false;
      const { parts, group } = Computed.asDrawing(o);
      if (!parts.length) return false;
      const c = this.canvas(), layer = c.layers.find(l => l.objects.includes(o));
      if (!layer) return false;
      this.checkpoint();
      if (group) (c.groups = c.groups || []).push(group);
      this.detachConnections(new Set([o.id]));
      layer.objects.splice(layer.objects.indexOf(o), 1, ...parts);
      this.selection = parts.map(p => p.id);
      this.changed();
      return true;
    },
    detachConnections(ids) {
      this.canvas().layers.forEach(l => {
        // detach lines connected to deleted shapes, freezing their current endpoints
        l.objects.forEach(o => {
          if (o.type !== 'line' || ids.has(o.id)) return;
          const r = M.routePoints(o, this.find);
          if (o.from && ids.has(o.from)) { Object.assign(o.points[0], r[0]); o.from = null; delete o.fromMagnet; }
          if (o.to && ids.has(o.to)) { Object.assign(o.points[o.points.length - 1], r[r.length - 1]); o.to = null; delete o.toMagnet; }
        });
      });
    },
    copy() {
      const sel = this.selectedObjects();
      if (sel.length) { const snap = this.snapshotGroups(sel); this.clipboard = snap.objs; this.clipboardGroups = snap.groups; }
    },
    cut() { this.copy(); this.deleteSelection(); },
    paste(offset = 10) {
      if (!this.clipboard || !this.writableLayer()) return;
      this.checkpoint();
      const copies = this.cloneObjects(this.clipboard, offset, this.clipboardGroups);
      copies.forEach(o => this.addObject(o));
      // parts pasted into a Script from another one: the types its profile does not have are cleared
      for (const h of new Set(copies.map(o => this.scriptOf(o)).filter(Boolean))) { const P = this.scriptP(h); if (P) this.scriptRetype(h, P, new Set(copies.map(o => o.id))); }
      const snap = this.snapshotGroups(copies);
      this.clipboard = snap.objs; this.clipboardGroups = snap.groups;
      this.selection = copies.map(o => o.id);
      this.changed();
    },
    duplicate() { this.copy(); this.paste(10); },
    // groups: records of the groups copied whole; the copies get new groups, placed inside the focus group if any.
    cloneObjects(objs, offset, groups = []) {
      const map = {}, gmap = {}, cv = this.canvas();
      const home = this.focusGroup && M.groupById(cv, this.focusGroup) ? this.focusGroup : null;
      groups.forEach(g => { gmap[g.id] = M.uid(); });
      // a complex object copied whole: its own layout, moved by the offset with its objects
      const moved = (L) => { L = M.clone(L); delete L.junctions; if (L.origin) L.origin = { x: L.origin.x + offset, y: L.origin.y + offset }; if (L.center) L.center = { x: L.center.x + offset, y: L.center.y + offset }; return L; };
      if (groups.length) cv.groups = [...(cv.groups || []), ...groups.map(g => ({ ...g, ...(g.layout ? { layout: moved(g.layout) } : {}), id: gmap[g.id], parent: g.parent && gmap[g.parent] ? gmap[g.parent] : home }))];
      const inDiagram = new Set(groups.filter(g => g.layout).map(g => g.id));
      const out = objs.map(o => {
        const c = M.clone(o); c.id = M.uid(); map[o.id] = c.id;
        if (c.layoutAt && inDiagram.has(c.group)) c.layoutAt = { ...c.layoutAt, x: c.layoutAt.x + offset, y: c.layoutAt.y + offset };
        if (c.group && gmap[c.group]) c.group = gmap[c.group]; else if (home) c.group = home; else delete c.group;
        return c;
      });
      out.forEach(o => { if (o.pparent) { if (map[o.pparent]) o.pparent = map[o.pparent]; else delete o.pparent; } }); // the container copied too, or none
      out.forEach(o => {
        if (o.type === 'line') {
          const ln = objs.find(x => map[x.id] === o.id);
          const r = M.routePoints(ln, (id) => this.find(id) || objs.find(x => x.id === id));
          o.points = o.points.map((p, i) => {
            const base = i === 0 ? (o.from && !map[o.from] ? r[0] : p) : i === o.points.length - 1 ? (o.to && !map[o.to] ? r[r.length - 1] : p) : p;
            return { ...p, x: base.x + offset, y: base.y + offset };
          });
          if (o.labelAt) o.labelAt = { x: o.labelAt.x + offset, y: o.labelAt.y + offset };
          o.from = o.from && map[o.from] ? map[o.from] : null;
          o.to = o.to && map[o.to] ? map[o.to] : null;
          if (!o.from) delete o.fromMagnet; if (!o.to) delete o.toMagnet;
        } else { o.x += offset; o.y += offset; }
      });
      return out;
    },
    arrange(where) {
      const sel = new Set(this.selectedObjects().filter(o => !this.isLocked(o)).map(o => o.id));
      if (!sel.size) return;
      this.checkpoint();
      this.canvas().layers.forEach(l => {
        const a = l.objects;
        if (where === 'front') l.objects = [...a.filter(o => !sel.has(o.id)), ...a.filter(o => sel.has(o.id))];
        else if (where === 'back') l.objects = [...a.filter(o => sel.has(o.id)), ...a.filter(o => !sel.has(o.id))];
        else if (where === 'forward') { for (let i = a.length - 2; i >= 0; i--) if (sel.has(a[i].id) && !sel.has(a[i + 1].id)) [a[i], a[i + 1]] = [a[i + 1], a[i]]; }
        else if (where === 'backward') { for (let i = 1; i < a.length; i++) if (sel.has(a[i].id) && !sel.has(a[i - 1].id)) [a[i], a[i - 1]] = [a[i - 1], a[i]]; }
      });
      this.changed();
    },
    nudge(dx, dy) {
      const dh = this.selectedDiagram(); // a complex object moves as one
      if (dh) { if (dh.locked || !Layout.config(dh)) return; this.checkpoint(); this.shiftDiagram(dh, dx, dy); this.changed(); return; }
      const sel = this.selectedObjects().filter(o => !this.isLocked(o) && !this.laidOut(o));
      if (!sel.length) return;
      // a free orthogonal graph: the arrows move the shapes by grid steps
      const ol = sel.map(o => this.autoLayer(o)).find(l => l && Layout.config(l).type === 'orthogonal');
      if (ol) { const G = Math.max(1, +Layout.config(ol).grid || 10), st = (v) => v ? Math.sign(v) * Math.max(G, Math.round(Math.abs(v) / G) * G) : 0; dx = st(dx); dy = st(dy); }
      // a Gantt: one unit across, one row down; a summary takes what it contains
      const gd = window.Gantt && Gantt.dragOf(sel, (o) => this.autoLayer(o));
      if (gd) { dx = Math.sign(dx) * gd.U; dy = Math.sign(dy) * gd.R; sel.push(...gd.more); }
      this.checkpoint();
      this.moveObjects(sel, dx, dy);
      this.changed();
    },
    moveObjects(objs, dx, dy) {
      if(!dx&&!dy)return;
      const ids = new Set(objs.map(o => o.id));
      objs.forEach(o => {
        if (o.type === 'line') {
          // Moving a connector reshapes its free portions; attachment is explicit state.
          if(o.from&&o.to&&!ids.has(o.from)&&!ids.has(o.to)&&o.points.length===2&&!o.ortho){
            const g=M.lineGeometry(o,this.find),route=g.route;
            const along=f=>{if(g.segs?.length===1)return M.cubicAt(g.segs[0],f);let total=0;for(let i=1;i<route.length;i++)total+=Math.hypot(route[i].x-route[i-1].x,route[i].y-route[i-1].y);let remaining=total*f;for(let i=1;i<route.length;i++){const a=route[i-1],b=route[i],len=Math.hypot(b.x-a.x,b.y-a.y);if(remaining<=len&&len)return{x:a.x+(b.x-a.x)*remaining/len,y:a.y+(b.y-a.y)*remaining/len};remaining-=len;}return route.at(-1);};
            const p1=along(1/3),p2=along(2/3);M.insertPoint(o,p1,this.find);M.insertPoint(o,p2,this.find);
          }
          o.points.forEach((p, i) => {
            const end = i === 0 ? o.from : i === o.points.length - 1 ? o.to : null;
            if (!end) { p.x += dx; p.y += dy; }
          });
          if (o.labelAt) o.labelAt = { x: o.labelAt.x + dx, y: o.labelAt.y + dy }; // a free label moves with its line
        } else { o.x += dx; o.y += dy; }
      });
      // lines whose both ends follow moved shapes keep their interior points in step
      this.allObjects().forEach(l => {
        if (l.type !== 'line' || ids.has(l.id)) return;
        if (l.from && l.to && ids.has(l.from) && ids.has(l.to)) { l.points.slice(1, -1).forEach(p => { p.x += dx; p.y += dy; }); if (l.labelAt) l.labelAt = { x: l.labelAt.x + dx, y: l.labelAt.y + dy }; }
      });
    },
    /* ----- canvases & layers ----- */
    addCanvas() {
      this.checkpoint();
      const c = M.newCanvas(tr('canvas.defaultName', { n: this.doc.canvases.length + 1 }));
      M.inheritAll(this.doc, c); // a new area takes every setting from the Document
      this.doc.canvases.push(c);
      this.ci = this.doc.canvases.length - 1;
      this.selection = []; this.activeLayerId = c.layers[0].id;
      this.changed();
    },
    duplicateCanvas() {
      this.checkpoint();
      const c = M.clone(this.canvas());
      c.id = M.uid('c'); c.name = c.name + ' 2';
      const map = {};
      c.layers.forEach(l => { l.id = M.uid('l'); l.objects.forEach(o => { const n = M.uid(); map[o.id] = n; o.id = n; }); });
      c.layers.forEach(l => l.objects.forEach(o => { if (o.from) o.from = map[o.from]; if (o.to) o.to = map[o.to]; }));
      this.doc.canvases.splice(this.ci + 1, 0, c);
      this.ci++;
      this.selection = [];
      this.changed();
    },
    deleteCanvas() {
      if (this.doc.canvases.length < 2) return;
      this.checkpoint();
      this.doc.canvases.splice(this.ci, 1);
      this.ci = Math.max(0, this.ci - 1);
      this.selection = [];
      this.changed();
    },
    switchCanvas(i) {
      if (i === this.ci || !this.doc.canvases[i]) return;
      this.commitTextEdit();
      this.recordView(); // each area remembers where it was left (saved in the file, not a modification)
      this.ci = i; this.selection = [];
      this.activeLayerId = this.canvas().layers[0].id;
      this.changed({ canvasSwitch: true });
      this.applyView();
    },
    addLayer() {
      this.checkpoint();
      const c = this.canvas();
      const l = M.newLayer(tr('layer.defaultName', { n: c.layers.length + 1 }));
      const idx = Math.max(0, c.layers.indexOf(this.activeLayer()));
      c.layers.splice(idx, 0, l);
      this.activeLayerId = l.id;
      this.changed();
    },
    duplicateLayer() {
      this.checkpoint();
      const c = this.canvas(), src = this.activeLayer();
      const l = M.clone(src); l.id = M.uid('l'); l.name = src.name + ' copy';
      const map = {};
      l.objects.forEach(o => { const n = M.uid(); map[o.id] = n; o.id = n; });
      l.objects.forEach(o => { if (o.from) o.from = map[o.from] || o.from; if (o.to) o.to = map[o.to] || o.to; });
      c.layers.splice(c.layers.indexOf(src), 0, l);
      this.activeLayerId = l.id;
      this.changed();
    },
    deleteLayer() {
      const c = this.canvas();
      if (c.layers.length < 2) return;
      this.checkpoint();
      const l = this.activeLayer();
      this.detachConnections(new Set(l.objects.map(o => o.id)));
      c.layers.splice(c.layers.indexOf(l), 1);
      this.activeLayerId = c.layers[0].id;
      this.selection = this.selection.filter(id => this.find(id));
      this.changed();
    },

    /* ----- zoom ----- */
    setZoom(z, anchor, { preview = false } = {}) {
      if (!Number.isFinite(z)) return;
      if (!preview) this.finishZoomGesture?.();
      z = Math.max(0.1, Math.min(8, z));
      const sc = $('#scroller');
      const rect = sc.getBoundingClientRect();
      const ax = anchor ? anchor.cx - rect.left : rect.width / 2, ay = anchor ? anchor.cy - rect.top : rect.height / 2;
      const p = anchor?.point || this.toPage({ clientX: rect.left + ax, clientY: rect.top + ay });
      this.zoom = z;
      if (preview) {
        // SVG scales the existing drawing; rebuilding its paths/text at every pinch
        // sample is expensive and also invalidates sidebar thumbnails and inspectors.
        const svg = $('#paper'), c = this.canvas();
        svg.setAttribute('width', c.width * z); svg.setAttribute('height', c.height * z);
      } else this.render();
      const paper = $('#paper').getBoundingClientRect();
      sc.scrollLeft += (paper.left + p.x * z) - (rect.left + ax);
      sc.scrollTop += (paper.top + p.y * z) - (rect.top + ay);
      this.drawRulers();
      if (preview) {
        const label = $('#zoom-pop'); if (label) label.textContent = `${Math.round(z * 100)}%`;
      } else this.listeners.forEach(fn => fn({ zoom: true }));
    },
    zoomFit() {
      const sc = $('#scroller'), c = this.canvas();
      const z = Math.min((sc.clientWidth - 80) / c.width, (sc.clientHeight - 80) / c.height);
      this.setZoom(Math.max(0.1, Math.floor(z * 100) / 100));
    },
    // The area's width fills the visible canvas, with a thin grey margin each side; the top of the area stays in view.
    zoomFitWidth(margin = 12) {
      const sc = $('#scroller'), c = this.canvas();
      // the vertical scrollbar may appear or go away with the new zoom: a second pass uses the final width
      for (let pass = 0; pass < 2; pass++) this.setZoom(Math.max(0.1, (sc.clientWidth - 2 * margin) / c.width));
      const paper = $('#paper').getBoundingClientRect(), r = sc.getBoundingClientRect();
      sc.scrollLeft += paper.left - (r.left + margin);
      if (paper.height > sc.clientHeight - 2 * margin) sc.scrollTop += paper.top - (r.top + 40); // room for the area caption
      this.drawRulers();
      this.listeners.forEach(fn => fn({ zoom: true }));
    },
    toPage(e) {
      const r = $('#paper').getBoundingClientRect();
      return { x: (e.clientX - r.left) / this.zoom, y: (e.clientY - r.top) / this.zoom };
    },

    /* ----- pen tool ----- */
    finishPen(close) {
      const pen = this.pen; this.pen = null; this.ghost = ''; this._penDoneAt = performance.now();
      if (!pen || pen.pts.length < 2 || !this.writableLayer()) { this.renderOverlay(); return; }
      // open: a line through the vertices (straight segments, the style of the lines); closed: a shape
      if (!close) {
        const pts = pen.pts.filter((p, i, a) => !i || Math.hypot(p.x - a[i - 1].x, p.y - a[i - 1].y) > 0.01);
        if (pts.length < 2) { this.renderOverlay(); return; }
        this.checkpoint();
        const l = this.makeLine(pts[0], pts[pts.length - 1]);
        l.points = pts.map(p => ({ x: p.x, y: p.y })); l.lineType = 'straight'; delete l.ortho;
        this.addObject(l);
        this.selection = [l.id];
        this.changed();
        this.toolDone();
        return;
      }
      const xs = pen.pts.map(p => p.x), ys = pen.pts.map(p => p.y);
      const x = Math.min(...xs), y = Math.min(...ys);
      const w = Math.max(1, Math.max(...xs) - x), h = Math.max(1, Math.max(...ys) - y);
      this.checkpoint();
      const o = this.makeShape(x, y, w, h, 'shape', { shape: 'Custom', closed: true, points: pen.pts.map(p => [(p.x - x) / w, (p.y - y) / h]) });
      this.addObject(o);
      this.selection = [o.id];
      this.changed();
      this.toolDone();
    },

    // Shift while moving shapes by hand: the lines with a vertex (not routed by a layout) that join a moved shape to one
    // that stays have their end segment made horizontal or vertical. The offset {x, y} nearest to the drag, or null.
    squareEnds(drag, dx, dy) {
      if (drag.squares === undefined) {
        const moved = new Set(drag.objs.map(o => o.id)), out = [];
        if (!drag.objs.some(o => this.autoLayer(o))) for (const l of this.canvas().layers.flatMap(x => x.objects)) {
          if (l.type !== 'line' || (l.lineType && l.lineType !== 'straight') || !l.points || l.points.length < 3 || moved.has(l.id)) continue;
          for (const [end, k, v] of [['from', 'fromMagnet', 1], ['to', 'toMagnet', l.points.length - 2]]) {
            const id = l[end], other = l[end === 'from' ? 'to' : 'from'], o = id && this.find(id);
            if (!o || !moved.has(id) || (other && moved.has(other))) continue;
            const pts = l[k] != null ? M.magnetPoints(o, this.find) : null, a = pts && pts[l[k]] ? pts[l[k]] : M.center(o);
            out.push({ ax: a.x - (drag.applied?.x || 0), ay: a.y - (drag.applied?.y || 0), vx: l.points[v].x, vy: l.points[v].y });
          }
        }
        drag.squares = out;
      }
      const S = drag.squares; if (!S.length) return null;
      const xs = S.map(q => q.vx - q.ax), ys = S.map(q => q.vy - q.ay); // the offsets that make a segment vertical, horizontal
      let best = null;
      const take = (x, y) => { const d = Math.hypot(x - dx, y - dy); if (!best || d < best.d - 1e-9) best = { x, y, d }; };
      for (const x of xs) take(x, dy);
      for (const y of ys) take(dx, y);
      for (const x of xs) for (const y of ys) take(x, y);
      // both axes only when that is nearly as close as one: one segment squared is the usual wish
      const one = [...xs.map(x => Math.hypot(x - dx, 0)), ...ys.map(y => Math.hypot(0, y - dy))].reduce((m, v) => Math.min(m, v), Infinity);
      if (best && best.x !== dx && best.y !== dy && best.d > one + 12 / this.zoom) { best = null; for (const x of xs) take(x, dy); for (const y of ys) take(dx, y); }
      return best && { x: best.x, y: best.y };
    },
    // A short notice at the bottom of the window (it goes by itself; a new one replaces it).
    toast(msg) {
      let t = document.querySelector('.app-toast');
      if (!t) { t = document.createElement('div'); t.className = 'app-toast'; t.setAttribute('role', 'status'); document.body.append(t); }
      t.textContent = String(msg || ''); t.classList.add('on'); clearTimeout(this._toastT);
      this._toastT = setTimeout(() => t.classList.remove('on'), 3500);
    },
    download(name, data, type) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([data], { type }));
      a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
  };
  const FACTORY_STYLES = M.clone(App.styles);

  /* =================== canvas interaction =================== */
  let drag = null, spaceDown = false, suppressSnap = false;

  function objAt(target) {
    // the background of a Gantt (header, columns, empty cells) stands for the whole object, unless it is being edited
    const gh = target.closest && target.closest('[data-gantt-host]');
    if (gh) { const h = App.host(gh.dataset.ganttHost); return h && App.focusGroup !== h.id ? h.objects.find(o => o.type !== 'line') || null : null; }
    const g = target.closest && target.closest('.obj');
    if (!g) return null;
    return App.find(g.dataset.id);
  }
  function shapeAtPoint(e, excludeIds = []) {
    const els = document.elementsFromPoint(e.clientX, e.clientY);
    for (const el of els) {
      const g = el.closest && el.closest('#content .obj');
      if (g && !g.classList.contains('line') && !excludeIds.includes(g.dataset.id)) {
        const o = App.find(g.dataset.id);
        if (o && o.allowConnections !== false) return o;
      }
    }
    return null;
  }
  function snap(v) {
    const g = App.canvas().grid;
    if (!g.snap || suppressSnap) return v;
    const s = g.major / Math.max(1, g.minor);
    return Math.round(v / s) * s;
  }

  // Grid, then guides: a guide within reach wins over the grid.
  function snapPt(p) { const g = !suppressSnap && App.guideSnapPoint(p); return g || { x: snap(p.x), y: snap(p.y) }; }

  // The helpers of js/app.js the handlers of the drags use (js/interact/*.js, phase C5).
  const kit = { snap, snapPt, smartSnap, sizeBadge, lineBadge, lineRoute, angleBadge, shapeAtPoint, resizeTo, isOverRuler };
  function onPointerDown(e) {
    if (App.gridCopy) App.cancelGridCopy();
    const I = Interact.intents(e); suppressSnap = I.free; // the modifier keys, read once (js/interact/interact.js)
    if (e.button === 2) return;
    const svg = $('#paper');
    if (App.editingId && e.target.closest('#text-editor')) return;
    if (App.editingId && e.target.dataset && e.target.dataset.ganttName === App.editingId) { e.preventDefault(); return; } // its own name, being edited
    const ae = document.activeElement;
    if (ae && ae !== document.body && ae.id !== 'text-editor' && ae.blur) ae.blur();
    App.commitTextEdit();
    const p = App.toPage(e);
    const tool = (spaceDown || e.button === 1) ? 'hand' : App.tool;
    svg.setPointerCapture(e.pointerId);
    const target = e.target;
    // the badge of a collapsed node (found by position: the selection overlay may cover it) expands the node
    const badge = tool === 'select' && window.Layout ? Layout.badgeAt(App.diagramHosts(), p, App.zoom) : null;
    if (badge) { App.toggleCollapsed(badge.id); return; }

    if (tool === 'hand') {
      const sc = $('#scroller');
      drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, sl: sc.scrollLeft, st: sc.scrollTop };
      document.body.classList.add('panning');
      return;
    }
    if (tool === 'zoom') {
      App.setZoom(I.alternate ? App.zoom / 1.5 : App.zoom * 1.5, { cx: e.clientX, cy: e.clientY });
      return;
    }
    if (App.guideMode) {
      // guide mode: only guides react; the drawing underneath is untouched
      const gh = target.dataset && target.dataset.guideHandle, gi = target.dataset && target.dataset.guide;
      if (gh === 'rotate') { App.checkpoint(); drag = { kind: 'guide-rotate', index: +gi, moved: false }; return; }
      if (gh === 'move' || target.classList.contains('guide-hit')) {
        App.selectGuide(+gi); App.checkpoint();
        drag = { kind: 'guide', index: +gi, p0: p, a0: App.guideAnchor(App.canvas().guides[+gi]), moved: false };
        return;
      }
      drag = { kind: 'guide-new', p0: snapPt(p), index: null, moved: false };
      return;
    }
    if (['shape', 'diagram', 'line', 'multipart', 'text', 'pen', 'stamp', 'computed'].includes(tool) && !App.writableLayer()) return;
    if (tool === 'multipart') { App.multipartPick(shapeAtPoint(e)); return; }
    if (tool === 'object') { // a complex object (diagram with an automatic layout) where the click is
      if (App.objectKind === 'script' && window.Chooser) Chooser.placeMetamodel(snapPt(p)); else App.createDiagram(App.objectKind || 'hierarchical', snapPt(p)); App.toolDone(); return;
    }
    if (tool === 'shape' || tool === 'computed' || (tool === 'diagram' && !objAt(target))) {
      const q0 = snapPt(p);
      drag = { kind: 'create', x0: q0.x, y0: q0.y, x1: q0.x, y1: q0.y, moved: false, diagram: tool === 'diagram', computed: tool === 'computed' };
      return;
    }
    if (tool === 'diagram') {
      const src = objAt(target);
      if (src && src.type !== 'line') { diagramChild(src); return; }
    }
    if (tool === 'line') {
      // a magnet near the pointer wins (shapes and lines); inside a shape without one, the line starts at its centre
      const m = App.magnetAt(p), src = m ? App.find(m.id) : shapeAtPoint(e);
      const start = m ? { x: m.p.x, y: m.p.y } : src ? M.center(src) : snapPt(p);
      drag = { kind: 'newline', from: src && src.id, fromMagnet: m ? m.magnet : null, start, end: p, moved: false };
      return;
    }
    if (tool === 'text') {
      // beginTextEdit re-renders the clicked SVG node; in WebKit the following mousedown then reaches a
      // detached node and its default action moves focus to <body>, closing the editor. Cancel it here.
      e.preventDefault();
      const o = objAt(target);
      if (o) { App.select(o.id); App.beginTextEdit(o); App.toolDone(); return; }
      App.checkpoint();
      const t = App.makeShape(p.x, p.y - 8, 40, 20, 'text', { isText: true });
      App.addObject(t);
      App.selection = [t.id];
      App.changed();
      App.beginTextEdit(t);
      App._freshTextId = t.id;
      App.toolDone();
      return;
    }
    if (tool === 'pen') {
      const q = { x: snap(p.x), y: snap(p.y) }, now = performance.now();
      if (!App.pen) App.pen = { pts: [q] };
      else {
        const f = App.pen.pts[0], l = App.pen.last;
        if (App.pen.pts.length > 2 && Math.hypot(f.x - q.x, f.y - q.y) < 6 / App.zoom) { App.finishPen(true); return; }
        // a double click leaves it open: the browser sends no dblclick here (the preview under the pointer is redrawn
        // between the two clicks), so the second click, close in time and place to the last one, finishes it
        if (l && now - l.t < 450 && Math.hypot(l.x - e.clientX, l.y - e.clientY) < 6) { App.finishPen(false); return; }
        App.pen.pts.push(q);
      }
      App.pen.last = { t: now, x: e.clientX, y: e.clientY };
      penGhost(q);
      return;
    }
    if (tool === 'brush') {
      const o = objAt(target);
      if (!o || (App.brushStyle && App.isLocked(o))) return;
      if (!App.brushStyle) { App.brushStyle = styleOf(o); App.listeners.forEach(fn => fn({ tool: true })); return; }
      App.checkpoint(); applyStyle(o, App.brushStyle); App.changed();
      return;
    }
    if (tool === 'stamp') {
      const o = objAt(target);
      if (o && !App.stampObj) { App.stampObj = M.clone(o); App.listeners.forEach(fn => fn({ tool: true })); return; }
      if (App.stampObj) {
        App.checkpoint();
        const [c] = App.cloneObjects([App.stampObj], 0);
        if (c.type === 'line') { const dx = p.x - c.points[0].x, dy = p.y - c.points[0].y; c.points.forEach(q => { q.x += dx; q.y += dy; }); }
        else { c.x = p.x - c.w / 2; c.y = p.y - c.h / 2; }
        App.addObject(c); App.selection = [c.id]; App.changed();
      }
      return;
    }
    if (tool === 'browse') {
      const o = objAt(target);
      if (o) runAction(o);
      return;
    }

    // ---- selection tool (also Point Editor / Divider / Magnet fallbacks) ----
    if (target.dataset.ganttTwisty) { App.ganttToggle(target.dataset.ganttTwisty); return; } // a summary of a Gantt: closes or opens
    if (target.dataset.ganttName) { App.ganttNameClick(target.dataset.ganttName, e); return; } // a name in the column of a Gantt
    if (target.dataset.multiHandle) {
      const objs=App.selectedObjects().filter(o=>!App.isLocked(o));if(!objs.length)return;
      App.checkpoint();drag={kind:'multi-resize',h:target.dataset.handle,p0:p,box:M.bbox(objs,App.find),objs,originals:M.clone(objs),moved:false};return;
    }
    if (target.dataset.handle === 'layout-move' || target.dataset.handle === 'layout-resize') {
      const layer = App.hostById(target.dataset.layer);
      if (!layer || layer.locked || !Layout.config(layer)) return;
      App.checkpoint();
      drag = App.layoutDragState(target.dataset.handle, layer, p);
      if (target.dataset.handle === 'layout-move' && App.focusGroup === layer.id) drag.home = layer.id; // a click on it: back to the whole object
      return;
    }
    if (target.dataset.handle === 'lseg') { // orthogonal layout: a middle segment of a line moves across, the others stay orthogonal
      const o = App.find(target.dataset.id), layer = o && App.autoLayer(o);
      if (o && !App.laidOut(o)) { if (!App.isLocked(o)) { App.checkpoint(); drag = App.stretchDrag(o, +target.dataset.index); } return; }
      if (!o || !layer || layer.locked) return;
      const k = +target.dataset.index, a = o.points[k], b = o.points[k + 1];
      App.checkpoint(); drag = { kind: 'layout-seg', o, k, horiz: Math.abs(a.y - b.y) < .01, grid: Math.max(1, +Layout.config(layer).grid || 1), moved: false };
      return;
    }
    if (target.dataset.handle === 'img-pan') { drag = App.imagePanDrag(App.find(target.dataset.id), p); return; } // an image moved inside its shape (js/app/imagepan.js)
    if (target.dataset.handle === 'label-anchor') {
      const o = App.find(target.dataset.id);
      if (!o || App.isLocked(o)) return;
      App.checkpoint(); drag = { kind: 'label-anchor', o, moved: false };
      return;
    }
    if (target.dataset.handle === 'vx' || target.dataset.handle === 'vmid') {
      const o = App.find(target.dataset.id), i = +target.dataset.index, k = +target.dataset.ring || 0;
      if (!o || App.isLocked(o)) return;
      if (target.dataset.handle === 'vx' && I.alternate) { App.toggleShapePointSmooth(o, i); return; } // ⌥-clic: angolo ↔ curva
      App.checkpoint();
      if (target.dataset.handle === 'vmid') {
        if (o.shape !== 'Compound') App.ensureCustom(o);
        const r = App.pointRings(o)[k], pts = r.pts, m = App.shapeMidpoint(pts, i, r.closed);
        pts.splice(i + 1, 0, m); App.setRingPoints(o, k, pts);
        App.selVertex = { id: o.id, index: i + 1, ring: k };
        drag = { kind: 'vertex', o, ring: k, index: i + 1, moved: false, inserted: true, converted: true };
        App.render();
      } else {
        App.selVertex = { id: o.id, index: i, ring: k };
        drag = { kind: 'vertex', o, ring: k, index: i, moved: false, converted: o.shape === 'Compound' };
        App.renderOverlay();
      }
      App.listeners.forEach(fn => fn({ selection: true }));
      return;
    }
    if (target.classList.contains('handle')) {
      const o = App.find(target.dataset.id);
      if (!o || App.isLocked(o)) return;
      // arrows of an automatic layout cannot be detached or reshaped; in a free orthogonal graph an end can be moved to another shape
      // the centre of a multipart does not resize; a branch's end at the centre stays there
      if (target.dataset.handle && target.dataset.handle.length <= 2 && o.type !== 'line' && !Kinds.can(o, 'resize') && target.dataset.handle !== 'pt' && target.dataset.handle !== 'bz') return;
      if (o.type === 'line' && target.dataset.handle === 'pt' && +target.dataset.index === 0 && !Kinds.can(o, 'detachFrom')) return;
      const reconnect = o.type === 'line' && target.dataset.handle === 'pt' && ['orthogonal', 'swimlane'].includes(Layout.config(App.autoLayer(o) || {})?.type) && [0, o.points.length - 1].includes(+target.dataset.index);
      if (o.type === 'line' && App.laidOut(o) && !reconnect) return;
      App.checkpoint();
      if (target.dataset.handle === 'pt') {
        const index = +target.dataset.index;
        App.selPoint = { id: o.id, index };
        if (I.alternate && o.lineType === 'bezier') {
          // Option-drag on a Bézier point pulls out a fresh pair of symmetric handles
          M.ensureHandles(o, App.find);
          drag = { kind: 'pull', o, index, moved: false, pulled: true };
        } else drag = { kind: 'point', o, index, moved: false, reattach: reconnect && Layout.config(App.autoLayer(o)).type === 'swimlane' ? { from: o.from, to: o.to, points: M.clone(o.points) } : null };
        App.renderOverlay();
        App.listeners.forEach(fn => fn({ selection: true }));
      } else if (target.dataset.handle === 'bz') {
        drag = { kind: 'bz', o, index: +target.dataset.index, side: target.dataset.side, moved: false };
        App.selPoint = { id: o.id, index: +target.dataset.index };
      } else if (I.free && target.dataset.handle.length === 2) {
        const c = M.center(o);
        drag = { kind: 'rotate', o, c, a0: Math.atan2(p.y - c.y, p.x - c.x), r0: o.rotation || 0, moved: false };
      } else {
        drag = { kind: 'resize', o, h: target.dataset.handle, orig: { x: o.x, y: o.y, w: o.w, h: o.h }, p0: p, moved: false };
      }
      return;
    }
    const o = objAt(target);
    if (o) {
      if(o.type==='line'&&target.closest('.line-label')&&!I.constrain&&!I.free){
        App.select(o.id);if(App.isLocked(o))return;
        const box=R.lineLabelBox(o,App.find);drag={kind:'label',o,mode:box.mode,p0:p,grab:{x:box.cx-p.x,y:box.cy-p.y},moved:false};return;
      }
      const cv = App.canvas();
      if (App.isHub(o) && I.alternate && !I.constrain && !App.isLocked(o)) { // ⌥ dragging the centre of a multipart connection: a new branch
        App.select(o.id);
        drag = { kind: 'newline', from: o.id, fromMagnet: null, start: M.center(o), end: p, moved: false, hub: o.id };
        return;
      }
      if (App.focusGroup && M.unitOf(cv, o, App.focusGroup) === null) App.exitFocus(false); // a click outside the group ends the focus
      const unit = M.unitOf(cv, o, App.focusGroup), unitIds = M.unitObjects(cv, unit).map(x => x.id);
      const groupWasSelected = M.isGroupId(cv, unit) && App.selection.length === unitIds.length && unitIds.every(id => App.selection.includes(id));
      const multiCopy = I.special && !I.free, wasIn = App.selection.length > 1 && App.selection.includes(o.id); // Shift+Option drag: multiple copy, never a selection toggle
      if (multiCopy) { if (!App.selection.includes(o.id)) App.select(o.id); }
      else if (I.constrain || I.free) {
        if (unitIds.every(id => App.selection.includes(id))) App.select(App.selection.filter(id => !unitIds.includes(id)), false, { raw: true });
        else App.select(unitIds, true, { raw: true });
      } else if (!App.selection.includes(o.id)) App.select(o.id);
      const sl = App.selection.length === 1 && App.selection[0] === o.id && !I.alternate && !App.isLocked(o) && App.autoLayer(o);
      if (sl && !sl.locked && Layout.config(sl).type === 'swimlane' && Layout.graph(sl).ids.has(o.id)) {
        App.checkpoint();
        drag = Layout.isHeader(o) ? { kind: 'layout-lane-order', o, layer: sl, p0: p, moved: false } : { kind: 'layout-lane', o, layer: sl, p0: p, start: { x: o.x, y: o.y }, lane0: o.layoutLaneId, moved: false };
        return;
      }
      // a complex object selected as a whole moves as one (its layout follows); a click without moving enters it
      const dh = !multiCopy && !I.constrain && !I.free && !I.alternate ? App.selectedDiagram() : null;
      if (dh && M.unitOf(cv, o, App.focusGroup) === dh.id) {
        if (dh.locked || !Layout.config(dh)) return;
        App.checkpoint();
        drag = App.layoutDragState('layout-move', dh, p); drag.focusOn = groupWasSelected ? { unit, o } : null;
        return;
      }
      if (App.selection.includes(o.id)) {
        // Locked objects stay put: with nothing movable there is no drag to start.
        // nodes and lines placed by an automatic layout do not move by hand
        // a complex object selected whole moves with the others through its layout (js/app/diagrams.js selectedHosts)
        const hosts = I.alternate || multiCopy ? [] : App.selectedHosts(), inHost = new Set(hosts.flatMap(h => h.objects.map(x => x.id)));
        const objs = App.selectedObjects().filter(x => !App.isLocked(x) && !App.laidOut(x) && !inHost.has(x.id));
        const focusOn = groupWasSelected && !I.constrain && !I.free ? { unit, o } : null;
        if (objs.length || hosts.length || focusOn) drag = { kind: 'move', p0: p, last: p, moved: false, dup: I.alternate, multi: multiCopy, objs, hosts, focusOn, pivot: wasIn && !I.constrain && !I.free && !I.alternate && !multiCopy ? o.id : null };
        else if (App.laidOut(o) && o.type !== 'line' && !App.isLocked(o) && App.selection.length === 1)
          drag = { kind: 'layout-reparent', o, p0: p, moved: false };
      }
      return;
    }
    // blank canvas → marquee; inside the frame of the complex object being edited, the parts stay editable (a marquee
    // selects them) and a plain click goes back to the whole object and its layout
    drag = { kind: 'marquee', add: I.constrain, base: I.constrain ? [...App.selection] : [] };
    App.marquee = { x1: p.x, y1: p.y, x2: p.x, y2: p.y };
    const fg = App.focusGroup && M.groupById(App.canvas(), App.focusGroup), fh = fg && fg.layout && App.host(fg.id), fb = fh && Layout.bounds(fh), fm = 16 / App.zoom;
    if (fb && p.x >= fb.x - fm && p.x <= fb.x + fb.w + fm && p.y >= fb.y - fm && p.y <= fb.y + fb.h + fm) { drag.home = fg.id; if (!I.constrain) App.select([]); }
    else if (!I.constrain) { if (App.focusGroup) { App.focusGroup = null; App.render(); } App.select([]); }
  }

  function onPointerMove(e) {
    const I = Interact.intents(e); suppressSnap = I.free;
    const p = App.toPage(e);
    updateCoords(p);
    if (App.pen && !drag) { penGhost(p); }
    if (!drag) {
      if (App.tool === 'line' || App.tool === 'magnet') {
        const m = App.magnetAt(p), t = m ? App.find(m.id) : shapeAtPoint(e);
        const id = t ? t.id : App.lineNear(p)?.id || null, hm = m ? { id: m.id, magnet: m.magnet } : null;
        if (id !== App.hoverTarget || JSON.stringify(hm) !== JSON.stringify(App.hoverMagnet)) { App.hoverTarget = id; App.hoverMagnet = hm; App.renderOverlay(); }
      }
      return;
    }
    if ((drag.o && App.isLocked(drag.o)) || (drag.objs && drag.objs.some(o => App.isLocked(o)))) {
      drag = null; App.ghost = ''; App.smartGuides = null; App.renderOverlay(); return;
    }
    App.activeGuides = null;
    Interact.move(drag, p, e, I, kit); // js/interact/*.js
  }

  function onPointerUp(e) {
    if (!drag) return;
    const d = drag; drag = null;
    const p = App.toPage(e);
    App.hoverTarget = null; App.hoverMagnet = null; App.smartGuides = null; App.ghost = ''; App.previewBox=null; App.ruleTip(null);
    document.body.classList.remove('panning');
    Interact.end(d, p, e, Interact.intents(e), kit); // js/interact/*.js
  }

  function isOverRuler(e, axis) {
    const r = (axis === 'h' ? $('#ruler-h') : $('#ruler-v')).getBoundingClientRect();
    return axis === 'h' ? e.clientY < r.bottom : e.clientX < r.right;
  }

  function sizeBadge(x, y, w, h) {
    const z = App.zoom, u = M.measure(App.canvas());
    const matches=window.ModernUI?.ready?ModernUI.sizeMatches({x,y,w,h}).length:0;
    const t = `${fmt(w / u.f)} × ${fmt(h / u.f)} ${u.abbr}${matches?` = ${matches} oggetti`:''}`;
    return `<g transform="translate(${x + 8 / z} ${y + 8 / z}) scale(${1 / z})"><rect rx="4" width="${t.length * 6.2 + 12}" height="18" fill="rgba(40,40,40,.82)"/><text x="6" y="12.5" font-size="10.5" font-family="-apple-system, Helvetica" fill="#fff">${t}</text></g>`;
  }
  const fmt = (v) => (Math.round(v * 100) / 100).toString();
  // The route of a line (ends on the shapes' outlines); a and b when it cannot be computed.
  function lineRoute(ln, a, b) { try { const r = M.routePoints(ln, App.find); if (r && r.length > 1) return r; } catch (e) { /* drawn line not routable yet */ } return a && b ? [a, b] : (ln.points || []); }
  // Badge of a line being drawn or dragged: its length in the area's unit and its angle (clockwise from the horizontal,
  // like every angle of the app), at the moving end.
  function lineBadge(P) {
    if (!P || P.length < 2) return '';
    let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y);
    const a = P[P.length - 2], e = P[P.length - 1], u = M.measure(App.canvas()), z = App.zoom;
    const deg = ((Math.atan2(e.y - a.y, e.x - a.x) * 180 / Math.PI) % 360 + 360) % 360;
    const t = `${fmt(L / u.f)} ${u.abbr} · ${fmt(deg)}°`;
    return `<g class="line-badge" transform="translate(${e.x + 12 / z} ${e.y + 12 / z}) scale(${1 / z})"><rect rx="4" width="${t.length * 6.2 + 12}" height="18" fill="rgba(40,40,40,.82)"/><text x="6" y="12.5" font-size="10.5" font-family="-apple-system, Helvetica" fill="#fff">${t}</text></g>`;
  }
  function angleBadge(p, deg) {
    const z = App.zoom, t = `${fmt(deg)}°`;
    return `<g transform="translate(${p.x + 12 / z} ${p.y + 12 / z}) scale(${1 / z})"><rect rx="4" width="${t.length * 6.2 + 12}" height="18" fill="rgba(40,40,40,.82)"/><text x="6" y="12.5" font-size="10.5" font-family="-apple-system, Helvetica" fill="#fff">${t}</text></g>`;
  }
  const rot = (pt, c, deg) => {
    const a = deg * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), dx = pt.x - c.x, dy = pt.y - c.y;
    return { x: c.x + dx * cs - dy * sn, y: c.y + dx * sn + dy * cs };
  };

  function resizeTo(d, p, I) {
    const o = d.o, s = d.orig, h = d.h;
    const theta = o.rotation || 0;
    const c0 = { x: s.x + s.w / 2, y: s.y + s.h / 2 };
    let x1 = s.x, y1 = s.y, x2 = s.x + s.w, y2 = s.y + s.h;
    const lp = theta ? rot(p, c0, -theta) : p;
    const start=theta?rot(d.p0,c0,-theta):d.p0;
    const rx=lp.x-(h.includes('w')?start.x-s.x:h.includes('e')?start.x-s.x-s.w:0), ry=lp.y-(h.includes('n')?start.y-s.y:h.includes('s')?start.y-s.y-s.h:0);
    let px=snap(rx), py=snap(ry);
    const gs = window.Gantt && Gantt.snapOf(o, App.autoLayer(o)); // a Gantt task: its ends on the units
    if (gs) { px = gs.x(rx); I = { ...I, alternate: false, constrain: false }; }
    if (!theta && !suppressSnap) { // guides attract the dragged corner, or the dragged edge
      const ex=h.includes('w')||h.includes('e'), ey=h.includes('n')||h.includes('s');
      if (ex && ey) { const g = App.guideSnapPoint({ x: rx, y: ry }); if (g) { px = g.x; py = g.y; } }
      else if (ex) { const v = App.guideSnapAxis(rx, 'v'); if (v != null) px = v; }
      else if (ey) { const v = App.guideSnapAxis(ry, 'h'); if (v != null) py = v; }
    }
    if (h.includes('w')) x1 = px; if (h.includes('e')) x2 = px;
    if (h.includes('n')) y1 = py; if (h.includes('s')) y2 = py;
    if (I.alternate) { // from centre
      const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
      if (h.includes('w')) x2 = 2 * cx - x1; if (h.includes('e')) x1 = 2 * cx - x2;
      if (h.includes('n')) y2 = 2 * cy - y1; if (h.includes('s')) y1 = 2 * cy - y2;
    }
    let w = x2 - x1, hh = y2 - y1;
    if (I.constrain || o.keepAspect) {
      const ar = s.w / s.h;
      if (h === 'n' || h === 's') w = hh * ar;
      else if (h === 'e' || h === 'w') hh = w / ar;
      else if (Math.abs(w) / ar > Math.abs(hh)) hh = Math.sign(hh || 1) * Math.abs(w) / ar; else w = Math.sign(w || 1) * Math.abs(hh) * ar;
      if (h.includes('w')) x1 = x2 - w; else x2 = x1 + w;
      if (h.includes('n')) y1 = y2 - hh; else y2 = y1 + hh;
      if (h === 'n' || h === 's') { x1 = s.x + s.w / 2 - w / 2; }
      if (h === 'e' || h === 'w') { y1 = s.y + s.h / 2 - hh / 2; }
    }
    if (gs && x2 - x1 < gs.U) { if (h.includes('w')) x1 = x2 - gs.U; else x2 = x1 + gs.U; w = x2 - x1; }
    let nx = Math.min(x1, x1 + w), ny = Math.min(y1, y1 + hh);
    o.w = Math.max(1, Math.abs(w)); o.h = Math.max(1, Math.abs(hh));
    if (theta) { // new centre was computed in the local frame; map it back to the canvas
      const wc = rot({ x: nx + o.w / 2, y: ny + o.h / 2 }, c0, theta);
      nx = wc.x - o.w / 2; ny = wc.y - o.h / 2;
    }
    o.x = nx; o.y = ny;
    App.previewBox={x:o.x,y:o.y,w:o.w,h:o.h};
    if(App.smartGuidesOn&&!suppressSnap)App.smartGuides=smartSnap(App.previewBox,new Set([o.id])).lines;
    App.ghost = sizeBadge(o.x + o.w, o.y + o.h, o.w, o.h);
    if (M.autoText(o)) o.textFit = 'overflow'; // a text resized by hand keeps its box: it stops fitting its content
  }

  // Smart alignment guides: snap the moving bbox to edges / centres of other shapes.
  // points: more places to line up with (the other points of an outline)
  function smartSnap(b, exclude, points = []) {
    const T = 5 / App.zoom;
    const others = [...App.allObjects().filter(o => o.type !== 'line' && !exclude.has(o.id)), ...points.map(p => ({ x: p.x, y: p.y, w: 0, h: 0 }))];
    const c = App.canvas();
    const xs = [{ v: c.width / 2, o: null }], ys = [{ v: c.height / 2, o: null }];
    others.forEach(o => { [o.x, o.x + o.w / 2, o.x + o.w].forEach(v => xs.push({ v, o })); [o.y, o.y + o.h / 2, o.y + o.h].forEach(v => ys.push({ v, o })); });
    let bestX = null, bestY = null;
    [[b.x, 0], [b.x + b.w / 2, b.w / 2], [b.x + b.w, b.w]].forEach(([v, off]) => xs.forEach(t => {
      const dd = Math.abs(t.v - v); if (dd < T && (!bestX || dd < bestX.d)) bestX = { d: dd, x: t.v - off, line: t.v, o: t.o };
    }));
    [[b.y, 0], [b.y + b.h / 2, b.h / 2], [b.y + b.h, b.h]].forEach(([v, off]) => ys.forEach(t => {
      const dd = Math.abs(t.v - v); if (dd < T && (!bestY || dd < bestY.d)) bestY = { d: dd, y: t.v - off, line: t.v, o: t.o };
    }));
    const lines = [];
    const x = bestX ? bestX.x : b.x, y = bestY ? bestY.y : b.y;
    if (bestX) {
      const o = bestX.o || { y: 0, h: c.height };
      lines.push({ x1: bestX.line, x2: bestX.line, y1: Math.min(o.y, y) - 8, y2: Math.max(o.y + o.h, y + b.h) + 8 });
    }
    if (bestY) {
      const o = bestY.o || { x: 0, w: c.width };
      lines.push({ y1: bestY.line, y2: bestY.line, x1: Math.min(o.x, x) - 8, x2: Math.max(o.x + o.w, x + b.w) + 8 });
    }
    return { x, y, lines };
  }

  function penGhost(p) {
    const pts = [...App.pen.pts, p];
    const z = App.zoom;
    App.ghost = `<path d="M${pts.map(q => `${q.x} ${q.y}`).join(' L')}" fill="none" stroke="#2f7cf6" stroke-width="${1 / z}"/>` +
      App.pen.pts.map((q, i) => `<rect x="${q.x - 3 / z}" y="${q.y - 3 / z}" width="${6 / z}" height="${6 / z}" fill="${i ? '#fff' : '#2f7cf6'}" stroke="#2f7cf6" stroke-width="${1 / z}"/>`).join('');
    App.renderOverlay();
  }

  function diagramChild(src) {
    const layer = App.writableLayer(App.layerOf(src.id));
    if (!layer) return;
    App.checkpoint();
    const dir = 'down', gap = 54; // the new shape goes below, like the children of a hierarchy
    const kids = App.allObjects().filter(l => l.type === 'line' && l.from === src.id).map(l => App.find(l.to)).filter(Boolean);
    const n = App.makeShape(0, 0, src.w, src.h, 'shape', { shape: src.shape, fill: M.clone(src.fill), stroke: M.clone(src.stroke), font: M.clone(src.font), radius: src.radius });
    if (dir === 'right' || dir === 'left') {
      n.x = src.x + (dir === 'right' ? src.w + gap : -src.w - gap);
      n.y = kids.length ? Math.max(...kids.map(k => k.y + k.h)) + 18 : src.y;
    } else {
      n.y = src.y + (dir === 'down' ? src.h + gap : -src.h - gap);
      n.x = kids.length ? Math.max(...kids.map(k => k.x + k.w)) + 18 : src.x;
    }
    App.addObject(n, layer);
    App.addObject(App.makeLine(M.center(src), M.center(n), src.id, n.id), layer);
    App.selection = [n.id];
    App.changed();
    App.beginTextEdit(n);
  }

  const STYLE_KEYS = ['fill', 'stroke', 'shadow', 'innerShadow', 'textShadow', 'font', 'textAlign', 'vAlign', 'wrap', 'textFit', 'radius', 'lineType', 'head', 'tail', 'headScale', 'tailScale', 'linkEndSizes', 'hops', 'shape'];
  function styleOf(o) { const s = {}; STYLE_KEYS.forEach(k => { if (o[k] !== undefined) s[k] = M.clone(o[k]); }); return s; }
  function applyStyle(o, s, keys) {
    if (App.isLocked(o)) return;
    (keys || Object.keys(s)).forEach(k => {
      if (s[k] === undefined) return;
      if (o.type === 'line' && ['fill', 'font', 'textAlign', 'vAlign', 'wrap', 'textFit', 'shape', 'radius'].includes(k)) return;
      if (o.type !== 'line' && ['lineType', 'head', 'tail', 'headScale', 'tailScale', 'linkEndSizes', 'hops'].includes(k)) return;
      if (k === 'shape' && o.shape === 'Custom') return;
      o[k] = M.clone(s[k]);
    });
  }
  App.styleOf = styleOf; App.applyStyle = applyStyle;

  function runAction(o) {
    const a = o.action;
    if (!a || a.type === 'none') return;
    if (a.type === 'url' && a.url) window.open(a.url, '_blank', 'noopener');
    if (a.type === 'canvas') { const i = App.doc.canvases.findIndex(c => c.id === a.canvas); if (i >= 0) App.switchCanvas(i); } // by id: renaming keeps the link
    if (a.type === 'next') App.switchCanvas(Math.min(App.ci + 1, App.doc.canvases.length - 1));
    if (a.type === 'prev') App.switchCanvas(Math.max(App.ci - 1, 0));
    if (a.type === 'layer') { App.doc.canvases.forEach(c => c.layers.forEach(l => { if (l.id === a.layer) l.visible = !l.visible; })); App.changed(); }
  }

  function updateCoords(p) {
    const u = M.measure(App.canvas());
    const el = $('#status-coords');
    if (el) el.textContent = `${fmt(p.x / u.f)}, ${fmt(p.y / u.f)} ${u.abbr}`;
  }

  /* ---------- keyboard ---------- */
  const setCmd = (on) => document.body.classList.toggle('cmd-down', !!on);
  // ⌥ pressed or released during a drag whose meaning depends on it: refresh the feedback without waiting for the mouse
  const altDuringDrag = (e) => { if (['Alt', 'Shift', 'Meta', 'Control'].includes(e.key) && drag && drag.last && (drag.kind === 'layout-reparent' || drag.kind === 'layout-resize')) onPointerMove({ ...drag.last, altKey: e.type === 'keydown', shiftKey: e.shiftKey, metaKey: e.metaKey, ctrlKey: e.ctrlKey, buttons: 1 }); };
  function onKeyDown(e) {
    altDuringDrag(e);
    if (e.key === 'Meta' || e.key === 'Control') setCmd(true);
    const inField = e.target.closest('input, textarea, select, [contenteditable="true"]');
    if (App.editingId) {
      // ⌃⌥←/→ kern the pair at the caret; plain ⌥ and ⇧⌥ stay the system's word moves and selections
      if (App.mdEditKey && App.mdEditKey(e)) { e.preventDefault(); return; } // Markdown: ⌘B/I/U/E, ⌘⇧X, Enter, Tab
      if (e.altKey && e.ctrlKey && !e.metaKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && App.kernAtCaret(e.key === 'ArrowRight' ? 1 : -1, e.shiftKey)) { e.preventDefault(); return; }
      if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey || App.find(App.editingId)?.gantt))) { e.preventDefault(); App.commitTextEdit(); } // a name of a Gantt is one line: Return confirms
      return;
    }
    // a slider keeps its arrow keys, but ⌘ shortcuts (⌘Z right after dragging it) still reach the app
    if (inField && !(inField.type === 'range' && (e.metaKey || e.ctrlKey))) return;
    // Enter and Space choose a focused list option or open a combobox (e.g. the arrow-head menu), not canvas shortcuts.
    if ((e.key === 'Enter' || e.key === ' ') && !e.metaKey && !e.ctrlKey && e.target.closest('[role="option"], [role="combobox"]')) return;
    if (e.key === 'Escape' && App.tool === 'multipart' && !drag) { e.preventDefault(); App.multipartToolEnd(); return; }
    if(e.key==='Escape'&&drag?.kind==='create'){drag=null;App.previewBox=null;App.ghost='';App.smartGuides=null;App.select([]);App.setTool('select');e.preventDefault();return;}
    const mod = e.metaKey || e.ctrlKey;
    if (e.key === ' ' && !spaceDown) { spaceDown = true; document.body.classList.add('space-pan'); e.preventDefault(); return; }
    if (App.pen) {
      if (e.key === 'Enter') { App.finishPen(false); return; }
      if (e.key === 'Escape') { App.pen = null; App.ghost = ''; App.renderOverlay(); window.CommandBar?.render(); return; }
    }
    if (window.UI && UI.handleShortcut(e)) { e.preventDefault(); return; }
    if (mod || e.altKey) return;
    if (e.key === 'Escape' && App.gridCopy) { App.cancelGridCopy(); return; } if (e.key === 'Escape' && App.imagePan) { App.toggleImagePan(false); return; }
    if (e.key === 'Enter' && App.gridCopy) { e.preventDefault(); App.confirmGridCopy(); return; }
    if (App.guideMode) {
      const ar = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (e.key === 'Escape') { if (App.selGuide != null) App.selectGuide(null); else App.toggleGuideMode(false); return; }
      if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); App.removeGuide(); return; }
      if (ar) { e.preventDefault(); const k = e.shiftKey ? 10 : 1; App.nudgeGuide(ar[0] * k, ar[1] * k); return; }
      if (e.key.toLowerCase() === 'g') { App.toggleGuideMode(false); return; }
      if (e.key === 'Enter') return;
    }
    if (e.key === 'Escape') { if (App.selPoint) { App.selPoint = null; App.renderOverlay(); return; } if (App.selVertex) { App.selVertex = null; App.renderOverlay(); return; } if (App.pointEdit) { App.togglePointEdit(false); return; } if (App.exitFocus()) return; App.select([]); App.setTool('select'); return; }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      if (App.selPoint && App.removeLinePoint()) return;
      if (App.pointEdit && App.selVertex && App.removeShapePoint()) return;
      App.deleteSelection(); return;
    }
    if (e.key === 'Enter' && App.selection.length === 1) { e.preventDefault(); App.beginTextEdit(App.find(App.selection[0])); return; }
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (arrows[e.key]) { e.preventDefault(); const k = e.shiftKey ? 10 : 1; App.nudge(arrows[e.key][0] * k, arrows[e.key][1] * k); return; }
    const k = e.key.toLowerCase();
    const key = (id, d) => window.Keymap ? Keymap.combo('tool:' + id, d) : d; // the user's keys (Settings ▸ Keyboard)
    if (k === key('point', 'f')) { App.togglePointEdit(); return; } // Editor punti
    if (k === key('guides', 'g')) { App.toggleGuideMode(); return; } // Linee guida
    const t = TOOLS.find(t => (t.key ? key(t.id, t.key) === k : false) || t.num === k);
    if (t) { App.setTool(t.id); }
  }
  function onKeyUp(e) {
    altDuringDrag(e);
    if (e.key === 'Meta' || e.key === 'Control') setCmd(false);
    if (e.key === ' ') { spaceDown = false; document.body.classList.remove('space-pan'); }
  }

  /* ---------- init ---------- */
  App.init = function () {
    try { localStorage.removeItem('omniclone.document.v1'); } catch (e) { /* old autosave */ }
    this.loadDefaults();
    this.applyDefaults();
    this.doc = M.newDocument();
    this.activeLayerId = this.canvas().layers[0].id;
    if (window.native) {
      native.onOpen(({ path, data }) => { const b = Uint8Array.from(atob(data || ''), c => c.charCodeAt(0)); return window.Documents?.ready ? Documents.open(b, path) : App.openBytes(b, path); });
      native.onSaveBeforeClose(async () => { if (await (window.Documents?.ready ? Documents.saveAllBeforeClose() : this.saveFile())) native.closeOK(); else native.cancelClose(); });
    } else {
      window.addEventListener('beforeunload', (e) => { if (this.dirty) { e.preventDefault(); e.returnValue = ''; } });
    }
    const svg = $('#paper');
    svg.addEventListener('pointerdown', onPointerDown);
    svg.addEventListener('pointermove', onPointerMove);
    svg.addEventListener('pointerup', onPointerUp);
    svg.addEventListener('pointercancel', onPointerUp);
    // the canvas extends visually into the grey margin; forward those clicks too
    $('#stage').addEventListener('pointerdown', (e) => { if (e.target.id === 'stage') onPointerDown(e); });
    svg.addEventListener('dblclick', (e) => {
      if (App.guideMode) return; // guide mode never touches the drawing
      if (App._penDoneAt && performance.now() - App._penDoneAt < 600) return; // the double click that just ended a polyline
      // Pointer capture can retarget the native dblclick to the root SVG.
      const target=e.target===svg?document.elementFromPoint(e.clientX,e.clientY):e.target;
      const o = target&&(target.dataset&&target.dataset.ganttName?App.find(target.dataset.ganttName):objAt(target));
      if (['select','point'].includes(App.tool)&&o?.type==='line'&&!target.closest('.line-label')&&!target.closest('.handle')){
        if(!e.shiftKey&&!e.metaKey&&!e.ctrlKey&&!App.isLocked(o)){e.preventDefault();App.select(o.id);App.addLinePoint(o,App.toPage(e));}return;
      }
      if (App.tool === 'select' && o) App.beginTextEdit(o, o.uml ? R.umlFieldAt(o, App.toPage(e)) : undefined);
      if (App.tool === 'pen' && App.pen) { App.pen.pts.pop(); App.finishPen(false); }
    });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    // keep the canvas from taking focus on mousedown (it would close the text editor right after it opens)
    $('#stage').addEventListener('mousedown', (e) => { if (!e.target.closest('#text-editor')) e.preventDefault(); });
    svg.addEventListener('pointermove', (e) => setCmd(e.metaKey || e.ctrlKey));
    window.addEventListener('blur', () => { setCmd(false); spaceDown = false; document.body.classList.remove('space-pan'); });
    $('#scroller').addEventListener('scroll', () => this.drawRulers());
    // Chromium reports trackpad pinch as Ctrl+wheel; macOS WebKit uses GestureEvent.
    // Handle both inside the drawing viewport, keeping ordinary two-finger scrolling intact.
    const scroller = $('#scroller');
    let pinch = null, lastPointer = null, motion = null, zoomFrame = 0, zoomIdle = 0;
    const validMotion = () => motion && motion.doc === this.doc && motion.canvas === this.canvas();
    const stopMotion = () => {
      cancelAnimationFrame(zoomFrame); clearTimeout(zoomIdle);
      zoomFrame = zoomIdle = 0; motion = null;
    };
    const finishZoom = () => {
      const final = validMotion() ? motion : null;
      stopMotion();
      if (!final) return;
      this.setZoom(final.target, final.anchor, { preview: true });
      this.render(); // refresh screen-sized handles, grid and layout frames once at rest
      this.listeners.forEach(fn => fn({ zoom: true }));
    };
    this.finishZoomGesture = finishZoom;
    const zoomStep = time => {
      zoomFrame = 0;
      if (!validMotion()) { stopMotion(); return; }
      const elapsed = Math.max(1, Math.min(64, time - motion.time)); motion.time = time;
      const gap = Math.log(motion.target / this.zoom);
      const next = Math.abs(gap) < .0001 ? motion.target : this.zoom * Math.exp(gap * (1 - Math.exp(-elapsed / 32)));
      this.setZoom(next, motion.anchor, { preview: true });
      if (next !== motion.target) zoomFrame = requestAnimationFrame(zoomStep);
    };
    const queueZoom = (target, anchor) => {
      if (!Number.isFinite(target) || target <= 0) return;
      if (!validMotion()) {
        stopMotion();
        motion = { doc: this.doc, canvas: this.canvas(), time: performance.now(),
          anchor: { ...anchor, point: this.toPage({ clientX: anchor.cx, clientY: anchor.cy }) } };
      }
      motion.target = Math.max(.1, Math.min(8, target));
      if (!zoomFrame) zoomFrame = requestAnimationFrame(zoomStep);
      clearTimeout(zoomIdle); zoomIdle = setTimeout(finishZoom, 140);
    };
    scroller.addEventListener('pointermove', e => { lastPointer = { cx: e.clientX, cy: e.clientY }; });
    const gestureAnchor = e => {
      const r = scroller.getBoundingClientRect();
      const p = { cx: e.clientX, cy: e.clientY };
      const inside = q => q && Number.isFinite(q.cx) && Number.isFinite(q.cy) && q.cx >= r.left && q.cx <= r.right && q.cy >= r.top && q.cy <= r.bottom;
      return inside(p) ? p : inside(lastPointer) ? lastPointer : { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    };
    scroller.addEventListener('wheel', e => {
      if (!e.ctrlKey && !e.metaKey) { finishZoom(); return; }
      e.preventDefault();
      if (pinch || !Number.isFinite(e.deltaY)) return; // avoid double scaling on engines emitting both
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? scroller.clientHeight : 1;
      const delta = Math.max(-100, Math.min(100, e.deltaY * unit));
      const base = validMotion() ? motion.target : this.zoom;
      queueZoom(base * Math.exp(-delta * .01), gestureAnchor(e));
    }, { passive: false });
    scroller.addEventListener('gesturestart', e => {
      e.preventDefault(); finishZoom();
      pinch = { zoom: this.zoom, scale: Number.isFinite(e.scale) && e.scale > 0 ? e.scale : 1, anchor: gestureAnchor(e) };
    }, { passive: false });
    scroller.addEventListener('gesturechange', e => {
      if (!pinch) return;
      e.preventDefault();
      if (Number.isFinite(e.scale) && e.scale > 0) queueZoom(pinch.zoom * e.scale / pinch.scale, pinch.anchor);
    }, { passive: false });
    scroller.addEventListener('gestureend', e => { if (pinch) e.preventDefault(); pinch = null; }, { passive: false });
    document.addEventListener('pointerdown', finishZoom, true); // commit precise geometry before editing
    window.addEventListener('keydown', finishZoom, true);
    window.addEventListener('blur', () => { finishZoom(); pinch = null; lastPointer = null; });
    window.addEventListener('resize', () => this.drawRulers());
    $('#text-editor').addEventListener('input', () => this.setDirty(true));
    $('#text-editor').addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== $('#text-editor')) this.commitTextEdit(); }, 0));
    // Keep in-progress text in the editor until commitTextEdit takes the undo snapshot.

    // drag guides out of rulers
    ['#ruler-h', '#ruler-v'].forEach(sel => {
      $(sel).addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        const axis = sel === '#ruler-h' ? 'h' : 'v';
        App.checkpoint();
        const g = { axis, pos: 0 };
        App.canvas().guides.push(g);
        drag = { kind: 'newguide', g };
        svg.setPointerCapture(e.pointerId);
      });
    });
    this.fitCanvas();
    this.render();
    this.syncWindow();
  };

  App.startGuideDrag = (d) => { drag = d; };
  App.currentDrag = () => drag; // the drag in progress, or null (js/commandbar.js: the keys of that drag)
  App.runAction = runAction;
  App.diagramChild = diagramChild;

})();
