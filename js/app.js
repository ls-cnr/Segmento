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
  const baseName = (p) => String(p || 'Untitled').split(/[\\/]/).pop().replace(/(\.oc|\.ogclone|\.graffle)?(\.json)?$/i, '') || 'Untitled';

  const TOOLS = [
    { id: 'select', name: 'Selection', key: 'v', num: '1', icon: 'select' },
    { id: 'shape', name: 'Shape', key: 's', num: '2', icon: 'shape' },
    { id: 'line', name: 'Line', key: 'c', num: '3', icon: 'line' },
    { id: 'text', name: 'Text', key: 't', num: '4', icon: 'text' },
    { id: 'pen', name: 'Pen', key: 'e', num: '5', icon: 'pen' },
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
    styleKind() { return this.tool === 'line' ? 'line' : this.tool === 'text' ? 'text' : 'shape'; },
    // Objects the inspector edits: the selection, or the current tool's style when nothing is selected.
    targets() {
      const sel = this.selectedObjects();
      return sel.length ? sel : [this.styles[this.styleKind()]];
    },
    on(fn) { this.listeners.push(fn); },

    /* ----- history ----- */
    checkpoint() { M.History.push(JSON.stringify({ doc: this.doc, ci: this.ci })); },
    undo() {
      if (!M.History.undo.length) return;
      M.History.redo.push(JSON.stringify({ doc: this.doc, ci: this.ci }));
      const s = JSON.parse(M.History.undo.pop());
      this.doc = s.doc; this.ci = Math.min(s.ci, this.doc.canvases.length - 1);
      this.selection = this.selection.filter(id => this.find(id));
      this.changed();
    },
    redo() {
      if (!M.History.redo.length) return;
      M.History.undo.push(JSON.stringify({ doc: this.doc, ci: this.ci }));
      const s = JSON.parse(M.History.redo.pop());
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
        canvas: pick(c, ['mode', 'pagesX', 'pagesY', 'minPagesX', 'minPagesY', 'showPageBreaks', 'fill', 'background', 'units', 'scale', 'grid']),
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
        if (c.mode === 'fixed') { c.width = c.pagesX * M.PAGE_W; c.height = c.pagesY * M.PAGE_H; return; }
        const find = (id) => { for (const l of c.layers) { const o = l.objects.find(x => x.id === id); if (o) return o; } return null; };
        const objs = this.allObjects(c);
        // the lanes of a swimlane layout are drawn past its objects
        const withLanes = (box) => { if (!window.Layout) return box; for (const l of this.diagramHosts(c)) { const g = l.layout?.type === 'swimlane' && Layout.lanes(l); if (!g) continue; const q = g.bounds; box = box ? (() => { const x = Math.min(box.x, q.x), y = Math.min(box.y, q.y); return { x, y, w: Math.max(box.x + box.w, q.x + q.w) - x, h: Math.max(box.y + box.h, q.y + q.h) - y }; })() : q; } return box; };
        let bb = withLanes(M.bbox(objs, find));
        if (bb && c === this.canvas() && (bb.x < 0 || bb.y < 0) && !this._dragging) {
          const dx = bb.x < 0 ? Math.ceil(-bb.x / M.PAGE_W) * M.PAGE_W : 0;
          const dy = bb.y < 0 ? Math.ceil(-bb.y / M.PAGE_H) * M.PAGE_H : 0;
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
        const px = bb ? Math.ceil((bb.x + bb.w + 1) / M.PAGE_W) : 1;
        const py = bb ? Math.ceil((bb.y + bb.h + 1) / M.PAGE_H) : 1;
        c.pagesX = Math.max(isFinite(px) ? px : 1, c.minPagesX || 1, 1);
        c.pagesY = Math.max(isFinite(py) ? py : 1, c.minPagesY || 1, 1);
        c.width = c.pagesX * M.PAGE_W; c.height = c.pagesY * M.PAGE_H;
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
      $('#overlay').innerHTML = R.overlaySVG(this) + this.groupOverlay() + this.pointOverlay() + this.gridCopyOverlay() + this.guideOverlay();
      this.drawRulers();
    },
    /* ----- guide lines (Linee guida): purple lines across the whole sheet, at any angle, always in front. They are
     * edited only in guide mode and attract the points and shapes being dragged. ----- */
    GUIDE_COLOR: '#8b3dff',
    // A guide is { axis: 'h'|'v', pos } (the form the rulers make) or { angle, x, y } (any point on it, angle in degrees).
    guideLine(g) {
      const c = this.canvas();
      let p, u;
      if (g.axis === 'h') { p = { x: c.width / 2, y: g.pos }; u = { x: 1, y: 0 }; }
      else if (g.axis === 'v') { p = { x: g.pos, y: c.height / 2 }; u = { x: 0, y: 1 }; }
      else { const a = (g.angle || 0) * Math.PI / 180; p = { x: g.x, y: g.y }; u = { x: Math.cos(a), y: Math.sin(a) }; }
      return { p, u };
    },
    guideAngle(g) { return g.axis === 'h' ? 0 : g.axis === 'v' ? 90 : +(g.angle || 0); },
    // The point of the guide nearest to the middle of the sheet: where its handles sit, and the pivot for rotating it.
    guideAnchor(g) {
      const c = this.canvas(), { p, u } = this.guideLine(g), t = (c.width / 2 - p.x) * u.x + (c.height / 2 - p.y) * u.y;
      return { x: p.x + u.x * t, y: p.y + u.y * t };
    },
    // Puts guide g through point p at the given angle; horizontal and vertical guides keep the ruler form.
    setGuide(g, p, angle) {
      angle = Math.round((((angle % 180) + 180) % 180) * 100) / 100; if (angle >= 180) angle = 0;
      for (const k of ['axis', 'pos', 'angle', 'x', 'y']) delete g[k];
      if (angle === 0) Object.assign(g, { axis: 'h', pos: p.y });
      else if (angle === 90) Object.assign(g, { axis: 'v', pos: p.x });
      else Object.assign(g, { angle, x: p.x, y: p.y });
      return g;
    },
    // The part of the guide inside the sheet ({ a, b }), or null when it misses the sheet.
    guideSegment(g) {
      const c = this.canvas(), { p, u } = this.guideLine(g); let t0 = -Infinity, t1 = Infinity;
      for (const [pc, uc, max] of [[p.x, u.x, c.width], [p.y, u.y, c.height]]) {
        if (Math.abs(uc) < 1e-12) { if (pc < 0 || pc > max) return null; continue; }
        let a = -pc / uc, b = (max - pc) / uc; if (a > b) [a, b] = [b, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, b);
      }
      return t0 > t1 ? null : { a: { x: p.x + u.x * t0, y: p.y + u.y * t0 }, b: { x: p.x + u.x * t1, y: p.y + u.y * t1 } };
    },
    toggleGuideMode(on = !this.guideMode) {
      if (on) { if (this.pointEdit) this.togglePointEdit(false); if (this.tool !== 'select') this.setTool('select'); this.select([]); }
      this.guideMode = on; this.selGuide = null; this.activeGuides = null;
      document.body.classList.toggle('guide-mode', on);
      this.showGuideBar();
      this.renderOverlay();
      this.listeners.forEach(fn => fn({ selection: true }));
      return on;
    },
    selectGuide(i) { this.selGuide = i == null ? null : i; this.showGuideBar(); this.renderOverlay(); },
    removeGuide(i = this.selGuide) {
      const c = this.canvas(); if (i == null || !c.guides[i]) return false;
      this.checkpoint(); c.guides.splice(i, 1); this.selGuide = null; this.showGuideBar(); this.changed();
      return true;
    },
    // Moves the selected guide by (dx, dy), or turns it to an angle.
    nudgeGuide(dx, dy) {
      const g = this.canvas().guides[this.selGuide]; if (!g) return;
      this.checkpoint(); const a = this.guideAnchor(g); this.setGuide(g, { x: a.x + dx, y: a.y + dy }, this.guideAngle(g)); this.changed();
    },
    setGuideAngle(angle) {
      const g = this.canvas().guides[this.selGuide]; if (!g || !Number.isFinite(angle)) return;
      this.checkpoint(); this.setGuide(g, this.guideAnchor(g), angle); this.changed();
    },
    // The bar of guide mode (at the top, like the other tool bars): what to do, and the angle of the selected guide.
    showGuideBar() {
      let bar = $('#guide-bar');
      if (!this.guideMode) { if (bar) bar.hidden = true; return; }
      if (!bar) {
        bar = document.createElement('div'); bar.id = 'guide-bar'; bar.className = 'grid-copy guide-bar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('data-i18n-aria-label', 'guides.bar');
        bar.innerHTML = `<b data-i18n="guides.bar"></b><span class="guide-hint" data-guide-hint></span>
          <label data-guide-sel data-i18n-title="guides.angleTitle"><span data-i18n="guides.angle"></span> <input type="number" step="1" data-guide-angle>°</label>
          <button type="button" class="push" data-guide-del data-guide-sel data-i18n="common.delete"></button>
          <button type="button" class="push primary" data-guide-done data-i18n="common.done"></button>`;
        I18n.apply(bar);
        (document.querySelector('.editor') || document.body).appendChild(bar);
        bar.addEventListener('change', (e) => { if (e.target.matches('[data-guide-angle]')) this.setGuideAngle(+e.target.value); });
        bar.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); });
        bar.addEventListener('click', (e) => {
          if (e.target.closest('[data-guide-del]')) this.removeGuide();
          if (e.target.closest('[data-guide-done]')) this.toggleGuideMode(false);
        });
      }
      bar.hidden = false;
      const g = this.canvas().guides[this.selGuide];
      bar.querySelector('[data-guide-hint]').textContent = tr(g ? 'guides.hintSelected' : 'guides.hint');
      bar.querySelectorAll('[data-guide-sel]').forEach(el => { el.hidden = !g; });
      const inp = bar.querySelector('[data-guide-angle]');
      if (g && document.activeElement !== inp) inp.value = +this.guideAngle(g).toFixed(2);
    },
    guideOverlay() {
      const c = this.canvas(), z = this.zoom; let s = '';
      c.guides.forEach((g, i) => {
        const seg = this.guideSegment(g); if (!seg) return;
        const on = this.guideMode && this.selGuide === i, hot = this.activeGuides && this.activeGuides.includes(i);
        const L = `x1="${seg.a.x}" y1="${seg.a.y}" x2="${seg.b.x}" y2="${seg.b.y}"`;
        s += `<line class="guide${on ? ' selected' : ''}${hot ? ' hot' : ''}" data-guide="${i}" ${L} stroke="${g.color || this.GUIDE_COLOR}" stroke-width="${(on || hot ? 2 : 1) / z}" pointer-events="none"/>`;
        if (this.guideMode) s += `<line class="guide-hit" data-guide="${i}" ${L} stroke="transparent" stroke-width="${9 / z}"/>`;
      });
      const g = this.guideMode && c.guides[this.selGuide];
      if (g) {
        const a = this.guideAnchor(g), { u } = this.guideLine(g), r = { x: a.x + u.x * 70 / z, y: a.y + u.y * 70 / z }, col = g.color || this.GUIDE_COLOR;
        s += `<circle class="guide-handle" data-guide-handle="move" data-guide="${this.selGuide}" cx="${a.x}" cy="${a.y}" r="${5 / z}" fill="${col}" stroke="#fff" stroke-width="${1.5 / z}"><title>${tr('guides.dragMove')}</title></circle>`;
        s += `<circle class="guide-handle" data-guide-handle="rotate" data-guide="${this.selGuide}" cx="${r.x}" cy="${r.y}" r="${5 / z}" fill="#fff" stroke="${col}" stroke-width="${2 / z}"><title>${tr('guides.dragRotate')}</title></circle>`;
      }
      return s;
    },
    // Guides within reach of page point p: the point moved onto the nearest guide, or onto the crossing of two.
    guideSnapPoint(p) {
      const lines = this.canvas().guides.map((g, i) => ({ i, ...this.guideLine(g) }));
      if (!lines.length) return null;
      const reach = 8 / this.zoom, dist = (L, q) => (q.y - L.p.y) * L.u.x - (q.x - L.p.x) * L.u.y;
      const near = lines.map(L => ({ L, d: dist(L, p) })).filter(c => Math.abs(c.d) < reach).sort((a, b) => Math.abs(a.d) - Math.abs(b.d));
      if (!near.length) return null;
      const A = near[0].L, q = { x: p.x + A.u.y * near[0].d, y: p.y - A.u.x * near[0].d };
      for (const { L: B } of near.slice(1)) {
        const k = B.u.x * A.u.y - B.u.y * A.u.x; // u_A · n_B
        if (Math.abs(k) < 1e-6) continue;
        const t = -dist(B, q) / k, X = { x: q.x + A.u.x * t, y: q.y + A.u.y * t };
        if (Math.hypot(X.x - p.x, X.y - p.y) < reach * 1.5) { this.activeGuides = [A.i, B.i]; return X; }
      }
      this.activeGuides = [A.i];
      return q;
    },
    // Guides within reach of a box being moved (its corners, edge middles and centre): the shift that lays the box on
    // the nearest guide, and, sliding along it, on a second one.
    guideSnapBox(b) {
      const lines = this.canvas().guides.map((g, i) => ({ i, ...this.guideLine(g) }));
      if (!lines.length) return null;
      const reach = 8 / this.zoom, dist = (L, q) => (q.y - L.p.y) * L.u.x - (q.x - L.p.x) * L.u.y;
      const refs = [0, .5, 1].flatMap(fx => [0, .5, 1].map(fy => ({ x: b.x + b.w * fx, y: b.y + b.h * fy })));
      let best = null;
      for (const L of lines) for (const r of refs) { const d = dist(L, r); if (Math.abs(d) < reach && (!best || Math.abs(d) < Math.abs(best.d))) best = { L, d }; }
      if (!best) return null;
      const A = best.L; let dx = A.u.y * best.d, dy = -A.u.x * best.d, sec = null;
      for (const L of lines) {
        const k = L.u.x * A.u.y - L.u.y * A.u.x; if (Math.abs(k) < 1e-6) continue;
        for (const r of refs) { const t = -dist(L, { x: r.x + dx, y: r.y + dy }) / k; if (Math.abs(t) < reach && (!sec || Math.abs(t) < Math.abs(sec.t))) sec = { L, t }; }
      }
      if (sec) { dx += A.u.x * sec.t; dy += A.u.y * sec.t; }
      this.activeGuides = sec ? [A.i, sec.L.i] : [A.i];
      return { dx, dy };
    },
    // Nearest horizontal ('h') or vertical ('v') guide within reach of coordinate v, or null.
    guideSnapAxis(v, axis) {
      const reach = 8 / this.zoom; let best = null;
      this.canvas().guides.forEach((g, i) => { if (g.axis === axis && Math.abs(g.pos - v) < reach && (!best || Math.abs(g.pos - v) < Math.abs(best.pos - v))) best = { pos: g.pos, i }; });
      if (best) this.activeGuides = [...(this.activeGuides || []), best.i];
      return best && best.pos;
    },
    /* ----- point editor: the outline of the selected shape becomes editable points ----- */
    // The shape the point editor works on: exactly one unlocked shape selected.
    pointTarget() {
      if (this.selection.length !== 1) return null;
      const o = this.find(this.selection[0]);
      return o && Kinds.can(o, 'pointEdit') ? o : null; // not lines, texts, locked objects or the outline of a custom shape
    },
    togglePointEdit(on = !this.pointEdit) {
      if (on && !this.pointTarget()) on = false;
      if (on && this.guideMode) this.toggleGuideMode(false);
      this.pointEdit = on; this.selVertex = null;
      document.body.classList.toggle('point-edit', on);
      this.renderOverlay();
      this.listeners.forEach(fn => fn({ selection: true }));
      return on;
    },
    // Local (unrotated, unflipped box) ↔ page coordinates of a shape.
    shapeToPage(o, x, y) {
      if (o.flipH) x = o.w - x; if (o.flipV) y = o.h - y;
      const a = (o.rotation || 0) * Math.PI / 180, dx = x - o.w / 2, dy = y - o.h / 2;
      return { x: o.x + o.w / 2 + dx * Math.cos(a) - dy * Math.sin(a), y: o.y + o.h / 2 + dx * Math.sin(a) + dy * Math.cos(a) };
    },
    pageToShape(o, p) {
      const a = -(o.rotation || 0) * Math.PI / 180, dx = p.x - o.x - o.w / 2, dy = p.y - o.y - o.h / 2;
      let x = o.w / 2 + dx * Math.cos(a) - dy * Math.sin(a), y = o.h / 2 + dx * Math.sin(a) + dy * Math.cos(a);
      if (o.flipH) x = o.w - x; if (o.flipV) y = o.h - y;
      return { x, y };
    },
    // Editable points in local pixels: [{ x, y, s }].
    shapePoints(o) { return M.shapeVertices(o).points.map(p => ({ x: p[0] * o.w, y: p[1] * o.h, s: !!p[2] })); },
    // Editable rings of points (local pixels): [{ pts, closed }]. A combined shape has one ring per outline and hole
    // (in the order of o.polygons); any other shape has a single ring.
    pointRings(o) {
      if (o.shape === 'Compound') return (o.polygons || []).flat().map(r => ({ pts: r.map(p => ({ x: p[0] * o.w, y: p[1] * o.h, s: false })), closed: true }));
      return [{ pts: this.shapePoints(o), closed: M.shapeVertices(o).closed }];
    },
    setRingPoints(o, k, pts) {
      if (o.shape !== 'Compound') return this.setShapePoints(o, pts);
      const rings = this.pointRings(o).map(r => r.pts); rings[k] = pts;
      const b = this.refitBox(o, rings.flat());
      let n = 0;
      o.polygons = o.polygons.map(poly => poly.map(() => rings[n++].map(p => [+((p.x - b.mx) / b.w).toFixed(5), +((p.y - b.my) / b.h).toFixed(5)])));
    },
    // Refit the box around local points (pixels) without moving them on the page; returns the old-local origin and size.
    refitBox(o, pts) {
      const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
      const mx = Math.min(...xs), my = Math.min(...ys), w = Math.max(1, Math.max(...xs) - mx), h = Math.max(1, Math.max(...ys) - my);
      // flips mirror the local box: the refitted box must keep the same page position for the mirrored points
      const lx = o.flipH ? o.w - (mx + w) : mx, ly = o.flipV ? o.h - (my + h) : my;
      const a = (o.rotation || 0) * Math.PI / 180, dx = lx + w / 2 - o.w / 2, dy = ly + h / 2 - o.h / 2;
      const cx = o.x + o.w / 2 + dx * Math.cos(a) - dy * Math.sin(a), cy = o.y + o.h / 2 + dx * Math.sin(a) + dy * Math.cos(a);
      o.x = cx - w / 2; o.y = cy - h / 2; o.w = w; o.h = h;
      return { mx, my, w, h };
    },
    // The first edit turns any shape into a Custom outline with the same points (flips are baked in).
    ensureCustom(o) {
      if (o.shape === 'Custom' && !o.flipH && !o.flipV) return;
      const v = M.shapeVertices(o);
      o.points = v.points.map(p => [o.flipH ? 1 - p[0] : p[0], o.flipV ? 1 - p[1] : p[1], p[2] ? 1 : 0]);
      o.closed = v.closed; o.radius = v.radius; o.shape = 'Custom';
      delete o.flipH; delete o.flipV;
    },
    // New local points (pixels, relative to the current box): the box is refitted without moving the other points on the page.
    setShapePoints(o, pts) {
      const { mx, my, w, h } = this.refitBox(o, pts);
      o.points = pts.map(p => [+((p.x - mx) / w).toFixed(5), +((p.y - my) / h).toFixed(5), p.s ? 1 : 0]);
    },
    // Nearest magnet within reach of page point p: { id, magnet (index, or null for the centre), p }.
    magnetAt(p, exclude = []) {
      const reach = 9 / this.zoom; let best = null, bd = reach;
      for (const l of this.canvas().layers) {
        if (l.visible === false) continue;
        for (const o of l.objects) {
          if (exclude.includes(o.id) || (o.type !== 'line' && o.allowConnections === false)) continue;
          const c = M.magnetCenter(o, this.find), dc = Math.hypot(c.x - p.x, c.y - p.y);
          if (dc < bd) { bd = dc; best = { id: o.id, magnet: null, p: c }; }
          M.magnetPoints(o, this.find).forEach((m, i) => { const d = Math.hypot(m.x - p.x, m.y - p.y); if (d <= bd) { bd = d; best = { id: o.id, magnet: i, p: m }; } });
        }
      }
      return best;
    },
    // Changing a shape's magnets (or its outline) keeps every line attached to it on the new magnet nearest to its old one;
    // with no magnets left the line goes to the centre.
    keepMagnets(o, change) {
      const ends = [];
      this.allObjects().forEach(l => {
        if (l.type !== 'line') return;
        for (const k of ['from', 'to']) {
          const m = l[k + 'Magnet'];
          if (l[k] !== o.id || m == null) continue;
          const p = M.magnetPoints(o, this.find)[m];
          if (p) ends.push({ l, k, p });
        }
      });
      change();
      if (!ends.length) return;
      const pts = M.magnetPoints(o, this.find);
      ends.forEach(({ l, k, p }) => {
        let best = -1, bd = Infinity;
        pts.forEach((q, i) => { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = i; } });
        if (best < 0) delete l[k + 'Magnet']; else l[k + 'Magnet'] = best;
      });
    },
    // Option on a line point: the nearest shape outline or line within reach, as a free position (no attachment).
    outlineSnap(p, exclude = []) {
      const reach = 12 / this.zoom; let best = null;
      for (const l of this.canvas().layers) {
        if (l.visible === false) continue;
        for (const o of l.objects) {
          if (exclude.includes(o.id)) continue;
          const n = M.nearestOnOutline(o, p, this.find);
          if (n && n.d < reach && (!best || n.d < best.d)) best = { id: o.id, p: n.p, d: n.d };
        }
      }
      return best;
    },
    // Shift: p constrained to a straight direction (0°, 45°, 90°…) from origin. Returns the point and the unit direction.
    constrainFrom(origin, p) {
      const a = Math.round(Math.atan2(p.y - origin.y, p.x - origin.x) / (Math.PI / 4)) * (Math.PI / 4);
      let ux = Math.cos(a), uy = Math.sin(a);
      if (Math.abs(ux) < 1e-9) ux = 0; if (Math.abs(uy) < 1e-9) uy = 0;
      const len = (p.x - origin.x) * ux + (p.y - origin.y) * uy;
      return { q: { x: origin.x + ux * len, y: origin.y + uy * len }, u: { x: ux, y: uy } };
    },
    // Shift+Option: where the constrained direction from origin crosses a shape outline or a line, nearest to the
    // pointer p (within reach along the direction). A free point: nothing is attached.
    rayOutlineSnap(origin, u, p, exclude = []) {
      const reach = 12 / this.zoom, tp = (p.x - origin.x) * u.x + (p.y - origin.y) * u.y; let best = null;
      for (const l of this.canvas().layers) {
        if (l.visible === false) continue;
        for (const o of l.objects) {
          if (exclude.includes(o.id)) continue;
          const pts = M.pagePolyline(o, this.find);
          for (let i = 1; i < pts.length; i++) {
            const a = pts[i - 1], b = pts[i], ex = b.x - a.x, ey = b.y - a.y, den = u.x * ey - u.y * ex;
            if (Math.abs(den) < 1e-9) continue;
            const wx = a.x - origin.x, wy = a.y - origin.y, t = (wx * ey - wy * ex) / den, s = (wx * u.y - wy * u.x) / den;
            if (t <= 1e-6 || s < -1e-9 || s > 1 + 1e-9) continue;
            const d = Math.abs(t - tp);
            if (d < reach && (!best || d < best.d)) best = { id: o.id, p: { x: origin.x + u.x * t, y: origin.y + u.y * t }, d };
          }
        }
      }
      return best;
    },

    /* ----- shape operations (Operazioni con le forme) ----- */
    // Selected shapes, back to front (layer order, then order in the layer); null unless every selected object can take part.
    shapeOpTargets() {
      const sel = this.selectedObjects();
      if (sel.length < 2 || !sel.every(o => Kinds.can(o, 'operand') && Kinds.can(o, 'modify'))) return null; // shapes, not locked, not the parts of a closed reference
      const order = new Map(); let k = 0;
      this.canvas().layers.forEach(l => l.objects.forEach(o => order.set(o.id, k++)));
      return [...sel].sort((a, b) => order.get(a.id) - order.get(b.id));
    },
    // { union, intersection, difference: { ok, reason } } for the selection, cached until the selection or the document changes.
    shapeOpState() {
      const objs = this.shapeOpTargets();
      if (!objs) return null;
      const key = JSON.stringify(objs);
      if (this._shapeOpCache && this._shapeOpCache.key === key) return this._shapeOpCache.state;
      const state = {};
      for (const op of ['union', 'intersection', 'difference']) { const r = M.shapeOperation(objs, op); state[op] = { ok: r.ok, reason: r.reason }; }
      this._shapeOpCache = { key, state };
      return state;
    },
    // Replaces the selected shapes with one Compound shape; the originals are kept inside it to be restored.
    combineShapes(op) {
      const objs = this.shapeOpTargets(); if (!objs) return null;
      const r = M.shapeOperation(objs, op); if (!r.ok) return null;
      this.checkpoint();
      const back = objs[0], layer = this.layerOf(back.id), at = layer.objects.indexOf(back);
      const box = M.normalisePolygons(r.result);
      const o = M.clone(back);
      o.id = M.uid();
      for (const k of ['text', 'image', 'rotation', 'flipH', 'flipV', 'points', 'closed', 'textFit']) delete o[k];
      Object.assign(o, { shape: 'Compound', radius: 0, x: box.x, y: box.y, w: box.w, h: box.h, polygons: box.polygons });
      const groups = new Set(objs.map(x => x.group || null));
      if (groups.size === 1 && back.group) o.group = back.group; else delete o.group;
      const ids = new Set(objs.map(x => x.id)), links = [];
      this.allObjects().forEach(l => {
        if (l.type !== 'line') return;
        for (const k of ['from', 'to']) if (l[k] && ids.has(l[k])) {
          links.push({ line: l.id, key: k, id: l[k], magnet: l[k + 'Magnet'] ?? null });
          l[k] = o.id; delete l[k + 'Magnet'];
        }
      });
      o.combined = { op, originals: M.clone(objs), box: { x: box.x, y: box.y, w: box.w, h: box.h }, links };
      this.canvas().layers.forEach(l => { l.objects = l.objects.filter(x => !ids.has(x.id)); });
      layer.objects.splice(Math.min(at, layer.objects.length), 0, o);
      this.selection = [o.id];
      this.changed();
      return o.id;
    },
    // Puts the original shapes back, following any move or resize of the combined shape.
    restoreShapes(o = this.selectedObjects()[0]) {
      if (!o || !o.combined || this.isLocked(o)) return null;
      this.checkpoint();
      const comb = o.combined, b = comb.box, sx = o.w / (b.w || 1), sy = o.h / (b.h || 1);
      const layer = this.layerOf(o.id), at = layer.objects.indexOf(o), remap = {};
      const back = comb.originals.map(src => {
        const x = M.clone(src);
        if (this.find(x.id)) { remap[x.id] = M.uid(); x.id = remap[x.id]; } else remap[x.id] = x.id;
        x.x = o.x + (x.x - b.x) * sx; x.y = o.y + (x.y - b.y) * sy; x.w *= sx; x.h *= sy;
        if (x.group && !M.groupById(this.canvas(), x.group)) { if (o.group) x.group = o.group; else delete x.group; }
        return x;
      });
      comb.links.forEach(k => {
        const l = this.find(k.line);
        if (!l || l[k.key] !== o.id) return;
        l[k.key] = remap[k.id]; if (k.magnet != null) l[k.key + 'Magnet'] = k.magnet;
      });
      layer.objects.splice(at, 1, ...back);
      this.selection = back.map(x => x.id);
      this.changed();
      return this.selection;
    },

    /* ----- multiple copy: Shift+Option drag, then a grid of copies ----- */
    // origIds: the dragged originals; copyIds: the copy just made, dx/dy its offset.
    openGridCopy(origIds, copyIds, dx, dy) {
      const origs = origIds.map(id => this.find(id)).filter(Boolean), bb = M.bbox(origs, this.find);
      if (!bb) return;
      const horiz = Math.abs(dx) >= Math.abs(dy);
      const g = { origIds, copyIds, rows: horiz ? 1 : 2, cols: horiz ? 2 : 1, copyCell: horiz ? [0, 1] : [1, 0], at: { x: dx, y: dy } };
      if (horiz) { g.sx = Math.round(dx); g.sy = Math.round(bb.h + Math.max(0, Math.abs(dx) - bb.w)); }
      else { g.sy = Math.round(dy); g.sx = Math.round(bb.w + Math.max(0, Math.abs(dy) - bb.h)); }
      g.release = { x: dx, y: dy };
      this.gridCopy = g;
      this.placeGridCopy();
      this.showGridCopyBar();
      this.render();
    },
    // Cells of the grid other than the original, as offsets.
    gridCells(g = this.gridCopy) {
      const out = [];
      for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) if (r || c) out.push({ r, c, x: c * g.sx, y: r * g.sy });
      return out;
    },
    gridHasCopyCell(g = this.gridCopy) { return g.copyCell[0] < g.rows && g.copyCell[1] < g.cols; },
    // The copy already made follows its cell while the values change.
    placeGridCopy() {
      const g = this.gridCopy, copies = g.copyIds.map(id => this.find(id)).filter(Boolean);
      const want = { x: g.copyCell[1] * g.sx, y: g.copyCell[0] * g.sy };
      this.moveObjects(copies, want.x - g.at.x, want.y - g.at.y);
      g.at = want;
    },
    showGridCopyBar() {
      let bar = $('#grid-copy');
      if (!bar) {
        bar = document.createElement('div'); bar.id = 'grid-copy'; bar.className = 'grid-copy'; bar.setAttribute('role', 'dialog'); bar.setAttribute('data-i18n-aria-label', 'gridCopy.title');
        bar.innerHTML = `<b data-i18n="gridCopy.title"></b>
          <label data-i18n-title="gridCopy.rowsTitle"><span data-i18n="gridCopy.rows"></span> <input type="number" min="1" max="50" step="1" data-grid="rows"></label>
          <label data-i18n-title="gridCopy.colsTitle"><span data-i18n="gridCopy.cols"></span> <input type="number" min="1" max="50" step="1" data-grid="cols"></label>
          <label data-i18n-title="gridCopy.stepX">↔ <input type="number" step="any" data-grid="sx"><i data-grid-unit></i></label>
          <label data-i18n-title="gridCopy.stepY">↕ <input type="number" step="any" data-grid="sy"><i data-grid-unit></i></label>
          <span class="grid-count" data-grid-count></span>
          <button type="button" class="push" data-grid-cancel data-i18n="common.cancel"></button><button type="button" class="push primary" data-grid-ok data-i18n="common.ok"></button>`;
        I18n.apply(bar);
        (document.querySelector('.editor') || document.body).appendChild(bar);
        bar.addEventListener('input', (e) => {
          const k = e.target.dataset.grid, g = this.gridCopy; if (!k || !g) return;
          let v = +e.target.value; if (!Number.isFinite(v) || e.target.value === '') return;
          if (k === 'rows' || k === 'cols') v = Math.max(1, Math.min(50, Math.round(v)));
          else v = v * M.measure(this.canvas()).f; // the steps are typed in the area's unit
          g[k] = v; this.placeGridCopy(); this.render(); this.updateGridCopyBar();
        });
        bar.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); this.confirmGridCopy(); }
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.cancelGridCopy(); }
        });
        bar.addEventListener('click', (e) => {
          if (e.target.closest('[data-grid-ok]')) this.confirmGridCopy();
          if (e.target.closest('[data-grid-cancel]')) this.cancelGridCopy();
        });
        bar.addEventListener('pointerdown', (e) => e.stopPropagation());
      }
      bar.hidden = false;
      const u = M.measure(this.canvas());
      for (const k of ['rows', 'cols']) $(`[data-grid="${k}"]`, bar).value = this.gridCopy[k];
      for (const k of ['sx', 'sy']) $(`[data-grid="${k}"]`, bar).value = Math.round(this.gridCopy[k] / u.f * 100) / 100;
      bar.querySelectorAll('[data-grid-unit]').forEach(el => { el.textContent = u.abbr; });
      this.updateGridCopyBar();
    },
    updateGridCopyBar() {
      const g = this.gridCopy, bar = $('#grid-copy'); if (!g || !bar) return;
      const n = g.rows * g.cols - 1;
      $('[data-grid-count]', bar).textContent = n === 1 ? '1 copia' : `${n} copie`;
    },
    closeGridCopyBar() { const bar = $('#grid-copy'); if (bar) bar.hidden = true; this.gridCopy = null; },
    // Keeps only the first copy, where it was released.
    cancelGridCopy() {
      const g = this.gridCopy; if (!g) return;
      const copies = g.copyIds.map(id => this.find(id)).filter(Boolean);
      this.moveObjects(copies, g.release.x - g.at.x, g.release.y - g.at.y);
      this.closeGridCopyBar();
      this.selection = copies.map(o => o.id);
      this.changed();
    },
    confirmGridCopy() {
      const g = this.gridCopy; if (!g) return;
      const origs = g.origIds.map(id => this.find(id)).filter(Boolean);
      if (!origs.length) { this.closeGridCopyBar(); return; }
      this.checkpoint();
      const layer = this.layerOf(origs[0].id), made = [];
      const keep = this.gridHasCopyCell(g);
      for (const cell of this.gridCells(g)) {
        if (keep && cell.r === g.copyCell[0] && cell.c === g.copyCell[1]) { made.push(...g.copyIds); continue; }
        const snap = this.snapshotGroups(origs), copies = this.cloneObjects(snap.objs, 0, snap.groups);
        copies.forEach(c => this.addObject(c, layer));
        this.moveObjects(copies, cell.x, cell.y);
        made.push(...copies.map(c => c.id));
      }
      if (!keep) {
        const ids = new Set(g.copyIds);
        this.detachConnections(ids);
        this.canvas().layers.forEach(l => { l.objects = l.objects.filter(o => !ids.has(o.id)); });
      }
      this.closeGridCopyBar();
      this.selection = made.filter(id => this.find(id));
      this.changed();
    },
    // Preview: the cells still to be made, drawn faintly from the originals.
    gridCopyOverlay() {
      const g = this.gridCopy; if (!g) return '';
      const html = g.origIds.map(id => { const el = document.querySelector(`#content .obj[data-id="${id}"]`); return el ? el.outerHTML.replace(/ data-id="[^"]*"/g, '') : ''; }).join('');
      const keep = this.gridHasCopyCell(g);
      return this.gridCells(g).filter(c => !(keep && c.r === g.copyCell[0] && c.c === g.copyCell[1]))
        .map(c => `<g class="grid-ghost" data-cell="${c.r},${c.c}" transform="translate(${c.x} ${c.y})" opacity=".4" pointer-events="none">${html}</g>`).join('');
    },
    markGridCopy() {
      const g = this.gridCopy, out = g && !this.gridHasCopyCell(g) ? new Set(g.copyIds) : null;
      $$('#content .obj').forEach(el => el.classList.toggle('grid-excluded', !!out && out.has(el.dataset.id)));
    },
    // A line passing within reach of p (its magnets are shown while connecting).
    lineNear(p, exclude = []) {
      const reach = 8 / this.zoom;
      for (const o of [...this.allObjects()].reverse()) {
        if (o.type !== 'line' || exclude.includes(o.id) || this.layerOf(o.id)?.visible === false) continue;
        const r = M.routePoints(o, this.find);
        for (let i = 1; i < r.length; i++) {
          const a = r[i - 1], b = r[i], dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1;
          const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l));
          if (Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy) < reach) return o;
        }
      }
      return null;
    },
    // Point on the outline halfway between point i and the next one (follows the curve).
    shapeMidpoint(pts, i, closed = true) { return M.outlineMidpoint(pts, i, closed); },
    removeShapePoint(o = this.pointTarget(), i = this.selVertex && this.selVertex.index, k = (this.selVertex && this.selVertex.ring) || 0) {
      if (!o || i == null) return false;
      const ring = this.pointRings(o)[k]; if (!ring) return false;
      if (ring.pts.length <= 3) { this.selVertex = null; this.renderOverlay(); return true; } // every outline keeps at least three points
      this.checkpoint(); if (o.shape !== 'Compound') this.ensureCustom(o);
      const cur = this.pointRings(o)[k].pts; cur.splice(i, 1); this.setRingPoints(o, k, cur);
      this.selVertex = null; this.changed();
      return true;
    },
    toggleShapePointSmooth(o, i) {
      if (o.shape === 'Compound') return; // the outlines of a combined shape are straight segments
      this.checkpoint(); this.ensureCustom(o);
      const pts = this.shapePoints(o); pts[i].s = !pts[i].s; this.setShapePoints(o, pts);
      this.selVertex = { id: o.id, index: i }; this.changed();
    },
    pointOverlay() {
      const o = this.pointEdit && this.pointTarget(); if (!o) return '';
      const z = this.zoom, sw = 1 / z, hs = 8 / z;
      const d = (M.SHAPES[o.shape] || M.SHAPES.Rectangle)(o.w, o.h, o.radius, o);
      const flip = o.flipH || o.flipV ? `transform="translate(${o.flipH ? o.w : 0} ${o.flipV ? o.h : 0}) scale(${o.flipH ? -1 : 1} ${o.flipV ? -1 : 1})"` : '';
      let s = `<g class="point-outline" transform="translate(${o.x} ${o.y})${o.rotation ? ` rotate(${o.rotation} ${o.w / 2} ${o.h / 2})` : ''}" pointer-events="none"><g ${flip}><path d="${d}" fill="none" stroke="#2f7cf6" stroke-width="${2 * sw}"/></g></g>`;
      const sv = this.selVertex && this.selVertex.id === o.id ? this.selVertex : null;
      this.pointRings(o).forEach(({ pts, closed }, k) => {
      const sel = sv && (sv.ring || 0) === k ? sv.index : -1, rk = `data-ring="${k}"`;
      const segs = closed ? pts.length : pts.length - 1;
      for (let i = 0; i < segs; i++) {
        const m = this.shapeMidpoint(pts, i, closed), q = this.shapeToPage(o, m.x, m.y);
        s += `<circle class="handle vertex-add" data-handle="vmid" ${rk} data-index="${i}" data-id="${o.id}" cx="${q.x}" cy="${q.y}" r="${3.5 / z}" fill="#fff" stroke="#2f7cf6" stroke-width="${sw}" opacity=".75"><title>${tr('shape.addPointHint')}</title></circle>`;
      }
      pts.forEach((p, i) => {
        const q = this.shapeToPage(o, p.x, p.y), on = i === sel, fill = on ? '#ff8a00' : '#2f7cf6', k = on ? 1.3 : 1;
        s += p.s
          ? `<circle class="handle vertex" data-handle="vx" ${rk} data-index="${i}" data-id="${o.id}" data-smooth="1" cx="${q.x}" cy="${q.y}" r="${hs * k / 2}" fill="${fill}" stroke="#fff" stroke-width="${1.5 * sw}"/>`
          : `<rect class="handle vertex" data-handle="vx" ${rk} data-index="${i}" data-id="${o.id}" x="${q.x - hs * k / 2}" y="${q.y - hs * k / 2}" width="${hs * k}" height="${hs * k}" fill="${fill}" stroke="#fff" stroke-width="${1.5 * sw}"/>`;
      });
      });
      return s;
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
      this.tool = id; this.sticky = sticky;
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
      let gid = layer.diagram ? layer.id : null;
      if (layer.diagram) layer = layer.layer;
      else if (!o.group) {
        const fd = this.focusDiagram();
        if (fd && fd.layer === layer) {
          // Match the visible frame, including its constant screen-space padding.
          const box = window.Layout && Layout.bounds(fd), margin = 16 / this.zoom;
          const p = o.type === 'line' ? { x: (o.points[0].x + o.points.at(-1).x) / 2, y: (o.points[0].y + o.points.at(-1).y) / 2 } : M.center(o);
          const inside = box && p.x >= box.x - margin && p.x <= box.x + box.w + margin && p.y >= box.y - margin && p.y <= box.y + box.h + margin;
          if (inside) gid = fd.id;
          else { this.focusGroup = null; if (!this._quietOutside) this.toast(tr('diagram.outsideFrame', { name: fd.diagram?.name || tr('pane.group') })); }
        }
        if (o.type === 'line' && o.from && o.to) { const a = this.diagramOf(this.find(o.from)), b = this.diagramOf(this.find(o.to)); if (a && a === b) gid = a.id; }
      }
      if (gid) { o.group = gid; const i = layer.objects.map(x => x.group).lastIndexOf(gid); layer.objects.splice(i < 0 ? layer.objects.length : i + 1, 0, o); }
      else layer.objects.push(o);
      return o;
    },
    makeShape(x, y, w, h, kind = 'shape', extra = {}) {
      const st = M.clone(this.styles[kind]);
      delete st.id;
      return Object.assign(st, { id: M.uid(), type: 'shape', x, y, w, h, text: '', rotation: 0 }, extra);
    },
    makeLine(p1, p2, from, to) {
      const st = M.clone(this.styles.line);
      delete st.id;
      const line=Object.assign(st, { id: M.uid(), type: 'line', points: [p1, p2], from: from || null, to: to || null });
      this.ensureSelfLoop(line);return line;
    },

    /* ----- multipart connections ----- */
    // A multipart connection is a centre node (a small shape with `multipart`, drawn as a dark dot, or as a pill with
    // its label) and branches: ordinary lines from it to the shapes it joins. One branch may be the source
    // (`branch: 'source'`, no head); the others take the head of the connection (multipart.head).
    isHub(o) { return Kinds.is(o, 'hub'); },
    // In a Script, a relation is a line or the centre of a multipart connection (its type is a `multipart` relation).
    isRel(o) { return !!o && (o.type === 'line' || this.isHub(o)); },
    // The two nodes a relation joins: a line's ends; for a multipart centre, its source and its first target.
    relEnds(o) {
      if (o.type === 'line') return [this.find(o.from), this.find(o.to)];
      const bs = this.hubBranches(o), s = bs.find(l => l.branch === 'source'), t = bs.find(l => l.branch !== 'source' && l.to);
      return [s && this.find(s.to), t && this.find(t.to)];
    },
    hubBranches(hub) { return hub ? this.allObjects().filter(l => l.type === 'line' && l.from === hub.id) : []; },
    makeHub(x, y, label = '') {
      const o = this.makeShape(x - 6, y - 6, 12, 12, 'shape', { shape: 'Circle', multipart: {}, text: '' });
      o.fill = { ...o.fill, type: 'solid', color: '#1d1d1f' }; o.stroke = { ...o.stroke, color: '#1d1d1f', width: 1, pattern: 'solid' };
      o.font = { ...o.font, size: 10, bold: true, color: '#1d1d1f' }; o.shadow = null; o.magnets = null;
      if (label) { o.text = label; this.fitHub(o); }
      return o;
    },
    // The look follows the label: a dark dot without one, a white pill around it otherwise (same centre).
    fitHub(o) {
      const c = M.center(o), t = String(o.text || '').trim();
      if (t) { const w = Math.max(24, Math.ceil(R.measureText(t, { ...o.font, size: o.font?.size || 10 }).width + 14)), h = Math.max(16, Math.round((o.font?.size || 10) * 1.2 + 6)); Object.assign(o, { shape: 'Rectangle', radius: h / 2, w, h }); if (o.fill.color === '#1d1d1f') o.fill = { ...o.fill, color: '#ffffff' }; }
      else { Object.assign(o, { shape: 'Circle', radius: 0, w: 12, h: 12 }); if (o.fill.color === '#ffffff') o.fill = { ...o.fill, color: '#1d1d1f' }; }
      o.x = c.x - o.w / 2; o.y = c.y - o.h / 2;
    },
    makeBranch(hub, to, end, source = false) {
      const l = this.makeLine(M.center(hub), end || M.center(to), hub.id, to ? to.id : null);
      l.head = source ? 'none' : (hub.multipart.head || 'none'); l.tail = 'none';
      if (source) l.branch = 'source';
      if (hub.group) l.group = hub.group;
      return l;
    },
    // Joins the selected shapes with a multipart connection; the first one selected is its source.
    multipartJoin(ids = this.selection) {
      const shapes = ids.map(id => this.find(id)).filter(o => o && o.type !== 'line' && !o.multipart && !this.isLocked(o));
      if (shapes.length < 2) return null;
      const layer = this.layerOf(shapes[0].id); if (!layer || layer.locked) return null;
      this.checkpoint();
      const [src, ...tos] = shapes, a = M.center(src), cs = tos.map(o => M.center(o)), m = { x: cs.reduce((t, p) => t + p.x, 0) / cs.length, y: cs.reduce((t, p) => t + p.y, 0) / cs.length };
      const hub = this.makeHub((a.x + m.x) / 2, (a.y + m.y) / 2);
      if (src.group && shapes.every(o => o.group === src.group)) hub.group = src.group;
      this.addObject(hub, layer);
      this.addObject(this.makeBranch(hub, src, null, true), layer);
      for (const o of tos) this.addObject(this.makeBranch(hub, o), layer);
      this.selection = [hub.id];
      this.changed();
      return hub;
    },
    // A new branch from the centre node, its end free below it (to be dragged onto a shape), selected.
    multipartAdd(hub) {
      if (!this.isHub(hub) || this.isLocked(hub)) return null;
      this.checkpoint();
      const n = this.hubBranches(hub).length, c = M.center(hub), l = this.makeBranch(hub, null, { x: c.x + (n % 2 ? 1 : -1) * 20 * Math.ceil(n / 2), y: c.y + 70 });
      this.addObject(l, this.layerOf(hub.id));
      this.selection = [l.id];
      this.changed();
      return l;
    },
    setHub(hub, k, v) {
      if (!this.isHub(hub) || this.isLocked(hub)) return;
      if (k === 'label') { v = String(v ?? '').trim(); if ((hub.text || '') === v) return; this.checkpoint(); hub.text = v; this.fitHub(hub); }
      else if (k === 'head') { if ((hub.multipart.head || 'none') === v) return; this.checkpoint(); hub.multipart = { ...hub.multipart, head: v }; for (const l of this.hubBranches(hub)) if (l.branch !== 'source') l.head = v; }
      else if (k === 'source') { const l = this.find(v); if (!l || l.from !== hub.id) return; this.checkpoint(); for (const b of this.hubBranches(hub)) { if (b === l) { b.branch = 'source'; b.head = 'none'; } else if (b.branch === 'source') { delete b.branch; b.head = hub.multipart.head || 'none'; } } }
      else return;
      this.changed();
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
          if(o.from&&o.to&&!ids.has(o.from)&&!ids.has(o.to)&&o.points.length===2){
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
    ensureSelfLoop(line) {
      if(!line.from||line.from!==line.to||line.points.length!==2)return;
      const shape=this.find(line.from);if(!shape)return;
      const box=M.bbox([shape],this.find),x=box.x+box.w+50;
      line.points.splice(1,0,{x,y:box.y-40},{x,y:box.y+box.h+40});
    },
    detachEnd(line, which) {
      if (this.laidOut(line)) return; // an automatic layout keeps its arrows attached
      const r = M.routePoints(line, this.find);
      if (which === 0) { Object.assign(line.points[0], r[0]); line.from = null; }
      else { Object.assign(line.points[line.points.length - 1], r[r.length - 1]); line.to = null; }
    },
    /* ----- line control points ----- */
    selectedLine() {
      const o = this.selection.length === 1 ? this.find(this.selection[0]) : null;
      return o && o.type === 'line' ? o : null;
    },
    addLinePoint(line, p) {
      if (this.isLocked(line)) return null;
      this.checkpoint();
      const i = M.insertPoint(line, p, this.find);
      this.selPoint = { id: line.id, index: i };
      this.changed();
      return i;
    },
    removeLinePoint(line = this.selectedLine(), i = this.selPoint && this.selPoint.index) {
      if (!line || this.isLocked(line) || i == null || i <= 0 || i >= line.points.length - 1) return false;
      this.checkpoint();
      M.removePoint(line, i);
      this.selPoint = null;
      this.changed();
      return true;
    },
    setLinePointCorner(corner, line = this.selectedLine(), i = this.selPoint && this.selPoint.index) {
      if (!line || this.isLocked(line) || i == null) return;
      this.checkpoint();
      M.setPointCorner(line, i, corner, this.find);
      this.changed();
    },
    retractLineHandles(line = this.selectedLine(), i = this.selPoint && this.selPoint.index) {
      if (!line || line.lineType !== 'bezier' || this.isLocked(line) || !Number.isInteger(i) || !line.points[i]) return;
      this.checkpoint();
      M.ensureHandles(line, this.find);
      Object.assign(line.points[i].h, { ix: 0, iy: 0, ox: 0, oy: 0 });
      line.points[i].corner = true;
      this.changed();
    },
    straightenLine(line = this.selectedLine()) {
      if (!line || this.isLocked(line) || line.points.length < 3) return;
      this.checkpoint();
      line.points = [line.points[0], line.points[line.points.length - 1]];
      line.points.forEach(p => { delete p.h; delete p.corner; });
      this.selPoint = null;
      this.changed();
    },
    setLineType(type, lines = this.selectedObjects().filter(o => o.type === 'line')) {
      lines = lines.filter(o => !this.isLocked(o));
      if (!lines.length) return;
      this.checkpoint();
      lines.forEach(l => { if (type === 'bezier' && l.lineType !== 'bezier') M.ensureHandles(Object.assign(l, { lineType: 'curved' }), this.find); l.lineType = type; });
      this.changed();
    },

    lockSelection(lock) {
      this.checkpoint();
      this.selectedObjects().forEach(o => { o.locked = lock; });
      this.changed();
    },

    align(kind, toCanvas) {
      const sel = this.selectedObjects().filter(o => o.type !== 'line' && !this.isLocked(o));
      if (!sel.length) return;
      this.checkpoint();
      const c = this.canvas();
      const ref = toCanvas || sel.length === 1 ? { x: 0, y: 0, w: c.width, h: c.height } : sel[0];
      sel.forEach(o => {
        if (o === ref) return;
        if (kind === 'left') o.x = ref.x;
        if (kind === 'right') o.x = ref.x + ref.w - o.w;
        if (kind === 'hcenter') o.x = ref.x + ref.w / 2 - o.w / 2;
        if (kind === 'top') o.y = ref.y;
        if (kind === 'bottom') o.y = ref.y + ref.h - o.h;
        if (kind === 'vcenter') o.y = ref.y + ref.h / 2 - o.h / 2;
      });
      if (kind === 'spreadH' || kind === 'spreadV') {
        const h = kind === 'spreadH';
        const s = [...sel].sort((a, b) => h ? a.x - b.x : a.y - b.y);
        if (s.length > 2) {
          const first = s[0], last = s[s.length - 1];
          const total = h ? (last.x + last.w - first.x) : (last.y + last.h - first.y);
          const sizes = s.reduce((t, o) => t + (h ? o.w : o.h), 0);
          const gap = (total - sizes) / (s.length - 1);
          let pos = h ? first.x : first.y;
          s.forEach(o => { if (h) { o.x = pos; pos += o.w + gap; } else { o.y = pos; pos += o.h + gap; } });
        }
      }
      this.changed();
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

    /* ----- text editing ----- */
    beginTextEdit(o, field) {
      if (!o || this.isLocked(o)) return;
      this.commitTextEdit();
      if (o.uml) return this.beginUmlEdit(o, field || 'name');
      if (!Kinds.can(o, 'textEdit')) return; // the text of a Computed shape comes from its script; a part of a referenced custom shape is closed
      this.editingId = o.id;
      this._editStart = o.text || '';
      this.render();
      const ed = $('#text-editor');
      const z = this.zoom;
      const paper = $('#paper'), stage = $('#stage');
      const pr = paper.getBoundingClientRect(), sr = stage.getBoundingClientRect();
      const f = o.font || this.styles.shape.font;
      let x, y, w, h;
      if (o.type === 'line') {
        const box = R.lineLabelBox(o, this.find);
        w = Math.max(120, box.w); h = box.h; x = box.cx - w / 2; y = box.cy - h / 2;
        ed.style.textAlign = 'center';
        ed.style.justifyContent = 'center';
      } else {
        x = o.x; y = o.y; w = o.w; h = o.h;
        ed.style.textAlign = o.textAlign;
        ed.style.justifyContent = { top: 'flex-start', middle: 'center', bottom: 'flex-end' }[o.vAlign];
      }
      Object.assign(ed.style, {
        display: 'flex', left: (pr.left - sr.left + x * z) + 'px', top: (pr.top - sr.top + y * z) + 'px',
        width: M.autoText(o) ? 'auto' : w * z + 'px', minWidth: w * z + 'px', minHeight: h * z + 'px',
        fontFamily: `${f.family}, Helvetica, Arial, sans-serif`, fontSize: f.size * z + 'px', color: f.color,
        fontWeight: f.bold ? 700 : 400, fontStyle: f.italic ? 'italic' : 'normal',
        lineHeight: Math.max(.5,f.lineHeight||(o.type==='line'?1.4:1.2)),
        whiteSpace: o.wrap === false || M.autoText(o) ? 'pre' : 'pre-wrap',
        transform: o.rotation ? `rotate(${o.rotation}deg)` : '',
        padding: o.type === 'line' ? '' : `${R.textPad(o).y * z}px ${R.textPad(o).x * z}px`,
        letterSpacing: o.type !== 'line' && f.tracking ? f.tracking / 1000 + 'em' : '',
        fontKerning: f.kerning === false ? 'none' : '',
      });
      // kerning pairs show in the editor too; one wrapper keeps the letters a single run in the flex editor
      if (o.type !== 'line' && o.kernPairs) ed.innerHTML = `<span>${R.kernedHTML(o, o.text || '')}</span>`; else ed.textContent = o.text || '';
      ed.focus();
      const sel = window.getSelection(), range = document.createRange();
      range.selectNodeContents(ed); sel.removeAllRanges(); sel.addRange(range);
    },
    // A compartment of a UML class in the text editor: the name (one line, centred) or the members (one per line).
    beginUmlEdit(o, field) {
      if (!R.umlFields(o).includes(field)) field = 'name';
      this.editingId = o.id; this.editField = field;
      this._editStart = field === 'name' ? (o.uml.name || '') : (o.uml[field] || '');
      this.render();
      const ed = $('#text-editor'), z = this.zoom, pr = $('#paper').getBoundingClientRect(), sr = $('#stage').getBoundingClientRect();
      const b = R.umlSectionBox(o, field), f = o.font || this.styles.shape.font;
      Object.assign(ed.style, {
        display: 'flex', left: (pr.left - sr.left + b.x * z) + 'px', top: (pr.top - sr.top + b.y * z) + 'px', width: 'auto', minWidth: b.w * z + 'px', minHeight: b.h * z + 'px',
        fontFamily: `${f.family}, Helvetica, Arial, sans-serif`, fontSize: f.size * z + 'px', color: f.color, fontWeight: field === 'name' ? 700 : 400, fontStyle: 'normal',
        lineHeight: 1.3, whiteSpace: 'pre', transform: '', padding: `${6 * z}px ${8 * z}px`, letterSpacing: '', fontKerning: '',
        textAlign: field === 'name' ? 'center' : 'left', justifyContent: 'flex-start',
      });
      ed.textContent = this._editStart;
      ed.focus();
      const sel = window.getSelection(), range = document.createRange();
      range.selectNodeContents(ed); sel.removeAllRanges(); sel.addRange(range);
    },
    commitTextEdit(cancel) {
      if (!this.editingId) return;
      const ed = $('#text-editor');
      const o = this.find(this.editingId);
      if (this.editField) { // a compartment of a UML class
        const field = this.editField, txt = ed.innerText.replace(/\n+$/, '');
        ed.style.display = 'none'; this.editingId = null; this.editField = null;
        if (document.activeElement === ed) ed.blur();
        if (o && o.uml && !cancel && txt !== this._editStart) this.setUml(o, field, field === 'name' ? txt : txt.split('\n').map(l => l.replace(/\s+$/, '')).filter(l => l.trim()).join('\n'));
        else this.changed();
        return;
      }
      const txt = ed.innerText.replace(/\n$/, '');
      ed.style.display = 'none';
      this.editingId = null;
      // A text object just created by the Text tool already has its creation checkpoint:
      // typing its first content belongs to the same undo step.
      const fresh = o && this._freshTextId === o.id;
      this._freshTextId = null;
      if (document.activeElement === ed) ed.blur();
      if (fresh && o.isText && (cancel || !txt)) M.History.undo.pop();
      if (o && !cancel && txt !== this._editStart) {
        if (!fresh) this.checkpoint();
        o.text = txt;
        if (M.autoText(o)) this.autosize(o);
        else if (!o.isText && o.textFit === 'resize' && o.type !== 'line') this.autosize(o, true);
      }
      // empty free-standing text objects vanish, when left empty
      if (o && o.isText && !o.text) {
        const l = this.layerOf(o.id); l.objects = l.objects.filter(x => x !== o);
        this.selection = this.selection.filter(id => id !== o.id);
      }
      this.changed();
    },
    autosize(o, heightOnly) {
      const m = $('#measure');
      const f = o.font, pad = R.textPad(o);
      Object.assign(m.style, {
        fontFamily: `${f.family}, Helvetica, Arial, sans-serif`, fontSize: f.size + 'px',
        fontWeight: f.bold ? 700 : 400, fontStyle: f.italic ? 'italic' : 'normal', lineHeight: Math.max(.5,f.lineHeight||1.2),
        whiteSpace: heightOnly ? 'pre-wrap' : 'pre', width: heightOnly ? Math.max(1, o.w - pad.x * 2) + 'px' : 'auto',
        letterSpacing: f.tracking ? f.tracking / 1000 + 'em' : '', fontKerning: f.kerning === false ? 'none' : '',
      });
      m.innerHTML = R.kernedHTML(o, (o.text || ' ') + (o.text && o.text.endsWith('\n') ? ' ' : ''));
      const r = m.getBoundingClientRect();
      if (!heightOnly) o.w = Math.ceil(r.width + pad.x * 2 + 2);
      o.h = Math.max(heightOnly ? o.h : 0, Math.ceil(r.height + pad.y * 2));
    },
    // Kerning of one pair of letters (thousandths of an em) on a shape or text; 0 removes the pair.
    setKernPair(o, pair, value) {
      if (!o || o.type === 'line' || [...pair].length !== 2) return;
      const v = Math.round(+value || 0);
      o.kernPairs = { ...(o.kernPairs || {}) };
      if (v) o.kernPairs[pair] = v; else delete o.kernPairs[pair];
      if (!Object.keys(o.kernPairs).length) delete o.kernPairs;
      if (M.autoText(o)) this.autosize(o);
    },
    // While editing: ⌥← / ⌥→ tighten or loosen the pair of letters around the caret (⇧: in bigger steps).
    kernAtCaret(dir, big) {
      const o = this.find(this.editingId), ed = $('#text-editor'); if (!o || o.type === 'line') return false;
      const sel = window.getSelection(); if (!sel.rangeCount || !sel.isCollapsed) return false;
      // the caret's place in the typed text: a marker dropped at the caret, found in the editor's text, then removed
      const mark = document.createTextNode('\u2063'), r0 = sel.getRangeAt(0); r0.insertNode(mark);
      const withMark = ed.innerText; mark.remove(); ed.normalize();
      const at = [...withMark.slice(0, withMark.indexOf('\u2063'))].length, text = [...ed.innerText.replace(/\n$/, '')];
      if (at < 1 || at >= text.length || text[at - 1] === '\n' || text[at] === '\n') return false;
      const pair = text[at - 1] + text[at];
      this.checkpoint();
      this.setKernPair(o, pair, ((o.kernPairs && o.kernPairs[pair]) || 0) + dir * (big ? 50 : 10));
      // show the new spacing in the editor, keeping the caret where it was
      const typed = text.join('');
      ed.innerHTML = `<span>${R.kernedHTML(o, typed)}</span>`;
      let left = at; const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT); let node;
      while ((node = walker.nextNode())) { const n = [...node.data].length; if (left <= n) { const r = document.createRange(); r.setStart(node, [...node.data].slice(0, left).join('').length); r.collapse(true); sel.removeAllRanges(); sel.addRange(r); break; } left -= n; }
      this.setDirty(true);
      return true;
    },

    /* ----- pen tool ----- */
    finishPen(close) {
      const pen = this.pen; this.pen = null; this.ghost = '';
      if (!pen || pen.pts.length < 2 || !this.writableLayer()) { this.renderOverlay(); return; }
      const xs = pen.pts.map(p => p.x), ys = pen.pts.map(p => p.y);
      const x = Math.min(...xs), y = Math.min(...ys);
      const w = Math.max(1, Math.max(...xs) - x), h = Math.max(1, Math.max(...ys) - y);
      this.checkpoint();
      const o = this.makeShape(x, y, w, h, 'shape', { shape: 'Custom', closed: close, points: pen.pts.map(p => [(p.x - x) / w, (p.y - y) / h]) });
      if (!close) o.fill = Object.assign({}, o.fill, { type: 'none' });
      this.addObject(o);
      this.selection = [o.id];
      this.changed();
      this.toolDone();
    },

    /* ----- automatic layout of a layer (see js/layout.js) ----- */
    _layoutSigs: {},
    // Lays out again every layer of this canvas whose layout depends on something that changed.
    runLayerLayouts() {
      if (!window.Layout) return;
      Layout.inDiagram = (o) => !!this.diagramOf(o);
      for (const l of this.diagramHosts()) { // only complex objects have an automatic layout
        if (!Layout.config(l)) { delete this._layoutSigs[l.id]; continue; }
        if (this.isClassDiagram(l)) this.umlEnforce(l);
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
    DIAGRAM_KINDS: Object.defineProperties({}, Object.fromEntries(['hierarchical', 'radial', 'orthogonal', 'class', 'activity', 'sequence', 'script'].map(k => [k, { enumerable: true, get: () => tr('diagram.kind.' + k) }]))),
    diagramLabel(k) { return I18n.has('diagram.kind.' + k) ? tr('diagram.kind.' + k) : k; },
    diagramKind(L) { return L ? L.kind === 'script' ? 'script' : (L.type === 'swimlane' ? (L.kind === 'sequence' ? 'sequence' : 'activity') : L.type === 'orthogonal' && L.kind === 'class' ? 'class' : L.type) : null; },
    isClassDiagram(h) { return !!(h && h.layout && h.layout.type === 'orthogonal' && h.layout.kind === 'class'); },
    /* ----- UML class diagrams (an orthogonal diagram whose nodes are UML classes) ----- */
    // A UML class node at (x, y), sized to its compartments.
    umlClass(x, y, uml) {
      const o = this.makeShape(x, y, 120, 60);
      o.uml = { kind: 'class', name: 'NuovaClasse', attrs: '', ops: '', ...uml };
      o.text = ''; o.radius = 0; o.fill = { ...o.fill, type: 'solid', color: '#ffffff' };
      this.fitUml(o); return o;
    },
    fitUml(o) { if (!o || !o.uml) return; const L = R.umlLayout(o); o.w = L.w; o.h = L.h; },
    // The class diagram a node or relation belongs to.
    classDiagramOf(o) { const g = this.diagramOf(o), h = g && this.host(g.id); return this.isClassDiagram(h) ? h : null; },
    // Why a relation of this kind could not join the line's two classes (null if it can): the UML rules, and no circular inheritance.
    umlRelProblem(line, rel) {
      const a = this.find(line.from), b = this.find(line.to); if (!a || !b || !a.uml || !b.uml) return null;
      const p = M.umlRelProblem(rel, a.uml, b.uml, a === b); if (p) return p;
      if (rel === 'generalization' || rel === 'realization') { // circular inheritance: the target already inherits (through other lines) from the source
        const h = this.classDiagramOf(line), up = (id, seen) => { if (id === a.id) return true; if (seen.has(id)) return false; seen.add(id);
          return (h ? h.objects : []).some(l => l !== line && l.type === 'line' && l.from === id && ['generalization', 'realization'].includes(l.umlRel) && up(l.to, seen)); };
        if (up(b.id, new Set())) return tr('uml.problem.circular');
      }
      return null;
    },
    // Keeps a class diagram UML: shapes are classes sized to their content, and every relation has a kind whose look
    // (head, dashes) it always shows; a relation the two classes do not allow is marked (drawn in red).
    umlEnforce(h) {
      for (const o of h.objects) if (o.type !== 'line' && !o.isText && !o.uml && !o.layoutLane) { o.uml = { kind: 'class', name: (o.text || '').split('\n')[0].trim() || 'NuovaClasse', attrs: '', ops: '' }; o.text = ''; o.radius = 0; }
      for (const o of h.objects) if (o.uml) { const L = R.umlLayout(o); if (o.w !== L.w || o.h !== L.h) { o.w = L.w; o.h = L.h; } }
      for (const l of h.objects) {
        if (l.type !== 'line') continue;
        const a = this.find(l.from), b = this.find(l.to);
        if (!a || !b || !a.uml || !b.uml) { delete l.umlInvalid; continue; }
        if (!M.UML_RELS[l.umlRel]) l.umlRel = M.umlDefaultRel(a.uml, b.uml);
        const r = M.UML_RELS[l.umlRel];
        l.head = r.head; l.tail = 'none'; l.headScale = r.scale; l.stroke = { ...l.stroke, pattern: r.pattern };
        if (this.umlRelProblem(l, l.umlRel)) l.umlInvalid = true; else delete l.umlInvalid;
      }
    },
    // An optional end of an association: its multiplicity or role name ('' removes it).
    setUmlEnd(line, end, key, v) {
      if (!line || !['from', 'to'].includes(end) || !['mult', 'role'].includes(key) || this.isLocked(line)) return;
      v = String(v ?? '').trim();
      if ((line.umlEnds?.[end]?.[key] || '') === v) return;
      this.checkpoint();
      const E = line.umlEnds = line.umlEnds || {}, e = E[end] = E[end] || {};
      if (v) e[key] = v; else delete e[key];
      if (!e.mult && !e.role) delete E[end];
      if (!E.from && !E.to) delete line.umlEnds;
      this.changed();
    },
    setUmlRel(line, rel) { if (!line || !M.UML_RELS[rel] || line.umlRel === rel) return; this.checkpoint(); line.umlRel = rel; this.changed(); },
    setUml(o, key, v) {
      if (!o || !o.uml || this.isLocked(o)) return;
      if (key === 'name') v = String(v).split('\n')[0].trim() || o.uml.name;
      if (o.uml[key] === v) return;
      this.checkpoint();
      if (key === 'kind') { // a new kind takes its usual stereotype, unless the user wrote another one
        const old = M.UML_STEREOTYPES[o.uml.kind] || '';
        if ((o.uml.stereotype ?? old) === old) delete o.uml.stereotype;
      }
      o.uml[key] = v; this.fitUml(o); this.changed();
    },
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
    /* ----- Script complex objects: programmed by a domain profile (js/profile.js, docs/PROFILO_LINGUAGGIO.md) ----- */
    // The layout of a Script is the layout its profile extends (type), with kind 'script' and the profile itself:
    // { type, kind: 'script', profile: { id, version, source }, …the parameters of that layout }.
    isScript(h) { return !!(h && h.layout && h.layout.kind === 'script'); },
    // The result of reading the profile of a Script ({ ok, profile, errors, warnings }), or null while it is read.
    scriptProfile(h) { return this.isScript(h) && window.Profile ? Profile.cached(h.layout.profile.source) : null; },
    // A layout for a valid profile: the layout it extends, with the profile's parameters; the place is kept.
    scriptLayout(prev, res, source) {
      const P = res.profile, L = { ...Layout.defaultsFor(P.base), ...(P.extends === 'graph' ? { routing: 'straight' } : {}), ...P.layout, type: P.base, kind: 'script', profile: { id: P.id, version: P.version, source } };
      for (const k of ['order_by', 'rank_by', 'lane_by', 'place', 'timescale']) delete L[k]; // the profile's own rules stay in the profile
      if (prev && prev.origin && P.base !== 'swimlane') L.origin = prev.origin;
      if (prev && prev.theme && P.themes[prev.theme]) L.theme = prev.theme; // the theme chosen for this Script, while the profile has it
      return L;
    },
    // Gives a Script a new profile text (one undo step). A profile with errors is kept as written - the user's text -
    // but the Script keeps the layout of its last valid profile. Returns the result of reading it.
    async setScriptProfile(h, source) {
      if (!this.isScript(h) || h.locked) return null;
      source = String(source ?? '');
      const res = await Profile.check(source);
      this.checkpoint();
      const prev = h.layout;
      if (res.ok) {
        h.layout = this.scriptLayout(prev, res, source);
        if (h.layout.type === 'swimlane' && !h.objects.some(o => Layout.isHeader(o))) this.makeLanes(h);
        if (prev.type !== h.layout.type && prev.type !== 'orthogonal') Layout.clear(h);
        this.scriptRetype(h, res.profile);
      } else h.layout = { ...prev, profile: { ...prev.profile, source } };
      this.changed();
      return res;
    },
    // Multipart relations of a Script (phase 5 bis): a line typed with one becomes a branch of the multipart connection
    // of its source and type (made, half way, if there is none); two such connections from the same source merge.
    // The centre shows the label of the type.
    scriptMultipart(h, P) {
      const hubs = () => h.objects.filter(o => this.isHub(o));
      const drop = (id) => { const ly = h.layer; if (ly) ly.objects = ly.objects.filter(o => o.id !== id); };
      const sourceOf = (hub) => { const s = this.hubBranches(hub).find(l => l.branch === 'source'); return s && s.to; };
      // two connections of one type from one source: the second one's branches go to the first
      for (const hub of hubs()) {
        if (!hub.ptype || !h.objects.includes(hub)) continue;
        const twin = hubs().find(x => x !== hub && x.ptype === hub.ptype && sourceOf(x) && sourceOf(x) === sourceOf(hub) && h.objects.indexOf(x) < h.objects.indexOf(hub));
        if (!twin) continue;
        for (const l of this.hubBranches(hub)) { if (l.branch === 'source') { drop(l.id); continue; } l.from = twin.id; l.points[0] = M.center(twin); }
        drop(hub.id);
      }
      for (const l of h.objects.slice()) {
        if (l.type !== 'line' || !l.ptype || !P.edges[l.ptype] || !P.edges[l.ptype].multipart || this.isHub(this.find(l.from))) continue;
        const a = this.find(l.from), b = this.find(l.to); if (!a || !b) continue;
        let hub = hubs().find(x => x.ptype === l.ptype && sourceOf(x) === a.id);
        if (!hub) {
          const ca = M.center(a), cb = M.center(b);
          hub = this.makeHub((ca.x + cb.x) / 2, (ca.y + cb.y) / 2); hub.group = h.id; hub.ptype = l.ptype; hub.pattrs = { ...(l.pattrs || Profile.defaults(P.edges[l.ptype])) };
          this.addObject(hub, h);
          this.addObject(this.makeBranch(hub, a, null, true), h);
        }
        l.from = hub.id; delete l.fromMagnet; l.points = [M.center(hub), ...l.points.slice(1)]; delete l.ptype; delete l.pattrs; delete l._ptext; l.text = '';
      }
      for (const hub of hubs()) {
        const E = hub.ptype && P.edges[hub.ptype]; if (!E) continue;
        const want = E.label ? Profile.render(E.label, hub.pattrs || {}) : '';
        if ((hub.text || '') !== want) { hub.text = want; this.fitHub(hub); }
      }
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
    // Parts whose type the profile does not have (or, for a relation, does not allow between its two ends) lose it
    // with its attributes: after a new profile, or parts pasted from another Script. A relation left without a type
    // then gets the one the profile allows between its ends (scriptEnforce). only: the parts to look at (all if absent).
    scriptRetype(h, P, only = null) {
      const parts = h.objects.filter(o => !o.layoutLane && !(window.Layout && Layout.isHeader(o)) && (!only || only.has(o.id)));
      const drop = (o) => { delete o.ptype; delete o.pattrs; delete o.pown; delete o._plook; delete o._ptext; delete o._pmark; };
      let n = 0;
      for (const o of parts) if (o.type !== 'line' && !this.isHub(o) && o.ptype && !(P.nodes[o.ptype] && !P.nodes[o.ptype].abstract)) { drop(o); n++; }
      for (const o of parts) if (this.isHub(o) && o.ptype) { const E = P.edges[o.ptype], [a, b] = this.relEnds(o); if (!E || !E.multipart || (a && !E.from.includes(a.ptype)) || (b && !E.to.includes(b.ptype))) { drop(o); o.text = ''; this.fitHub(o); n++; } }
      for (const l of parts) {
        if (l.type !== 'line' || !l.ptype) continue;
        const E = P.edges[l.ptype], a = l.from && this.find(l.from), b = l.to && this.find(l.to);
        const ok = E && (!a || E.from.includes(a.ptype)) && (!b || E.to.includes(b.ptype)); // an end without a type (or a type gone) does not fit either
        if (!ok) { drop(l); n++; }
      }
      return n;
    },
    // The valid profile of a Script, or null (none read yet, or its text has errors: types are then left alone).
    scriptP(h) { const r = this.scriptProfile(h); return r && r.ok ? r.profile : null; },
    // The Script a shape or a line is part of, or null.
    scriptOf(o) { const g = o && this.diagramOf(o), h = g && this.host(g.id); return this.isScript(h) ? h : null; },
    // Keeps the objects of a Script in step with its profile (phase 1): texts and labels come from their templates -
    // a template that is one attribute ("{name}") takes back what the user types in the shape - and a line drawn
    // between two typed nodes gets the first relation type the profile allows between them.
    scriptEnforce(h) {
      const src = h.layout.profile.source;
      if (!Profile.cached(src)) { // read in the background, then once more
        if (!window.YAML || !this._profileReading) { this._profileReading = true; Profile.check(src).then(() => { this._profileReading = false; this.runLayerLayouts(); this.render(); window.ModernUI?.refresh?.(); }, () => { this._profileReading = false; }); }
        return;
      }
      const P = this.scriptP(h); if (!P) return;
      const sync = (o, T, tpl) => {
        if (!tpl) return;
        const want = Profile.render(tpl, o.pattrs || {});
        if ((o.text || '') === want) return;
        const sole = o.type !== 'line' && Profile.soleAttribute(tpl), a = sole && T.attributes[sole];
        if (a && a.type === 'text' && o._ptext !== undefined && o._ptext !== o.text) { // the user typed in the shape
          const v = Profile.fit(a, String(o.text || '').trim()); o.pattrs = { ...(o.pattrs || {}) };
          if (v === undefined) delete o.pattrs[sole]; else o.pattrs[sole] = v;
          o.text = Profile.render(tpl, o.pattrs);
        } else o.text = want;
        o._ptext = o.text;
      };
      for (const o of h.objects) {
        if (o.type === 'line' || !o.ptype || !P.nodes[o.ptype]) continue;
        const T = P.nodes[o.ptype];
        if (o._ptext === undefined) o._ptext = o.text || '';
        sync(o, T, T.text);
      }
      for (const l of h.objects) {
        if (l.type !== 'line' || this.isHub(this.find(l.from))) continue;
        const a = this.find(l.from), b = this.find(l.to);
        if (!l.ptype && a && b && a.ptype && b.ptype && P.nodes[a.ptype] && P.nodes[b.ptype]) {
          const t = Profile.edgesFor(P, a.ptype, b.ptype)[0];
          if (t) { l.ptype = t; l.pattrs = Profile.defaults(P.edges[t]); }
        }
        const E = l.ptype && P.edges[l.ptype];
        if (E) sync(l, E, E.label);
      }
      this.scriptMultipart(h, P);
      // the theme (phase 3): the style of every typed part, except what the user changed by hand
      for (const o of h.objects) if (o.ptype && !this.isHub(o) && (o.type === 'line' ? P.edges[o.ptype] : P.nodes[o.ptype])) this.scriptStyle(h, P, o);
      // the branches of a typed multipart centre: the look of its relation type (the source branch without heads)
      for (const hub of h.objects) {
        if (!this.isHub(hub) || !hub.ptype || !P.edges[hub.ptype]) continue;
        for (const l of this.hubBranches(hub)) {
          l.ptype = hub.ptype; l.pattrs = hub.pattrs || {};
          try { this.scriptStyle(h, P, l); } finally { delete l.ptype; delete l.pattrs; }
          if (l.branch === 'source') { l.head = 'none'; l.tail = 'none'; }
          l.text = ''; // the label is on the centre
        }
      }
      // containment and placement from the data (phase 5)
      this.scriptContain(h, P);
      this.scriptPlace(h, P);
      // the layout (phase 4): what the relation types and the theme tell the inherited layout
      const theme = this.scriptTheme(h, P);
      for (const l of h.objects) {
        if (l.type !== 'line') continue;
        const E = l.ptype && P.edges[l.ptype], a = this.find(l.from), b = this.find(l.to);
        if (E && E.role !== 'tree') l.layoutRole = E.role === 'ignore' ? 'ignore' : 'cross'; else delete l.layoutRole;
        const side = (n, port) => port && n && P.nodes[n.ptype] ? Profile.portSides(P, theme, n.ptype)[port] : undefined;
        const sides = E ? { from: side(a, E.ports.from), to: side(b, E.ports.to) } : {};
        if (sides.from || sides.to) l.layoutSides = Object.fromEntries(Object.entries(sides).filter(([, v]) => v)); else delete l.layoutSides;
        const join = E && Profile.look(P, theme, 'edge', l.ptype, l.pattrs || {}).join;
        if (join && l.to) l.layoutJoin = l.to + '|' + l.ptype; else delete l.layoutJoin;
      }
      // the rules (phase 2): nothing is changed, the parts in fault are marked and the Script lists them
      const graph = this.scriptGraph(h), list = Profile.problems(P, graph);
      if (P.check) list.push(...this.scriptCheck(h, P, graph));
      (this._scriptProblems = this._scriptProblems || new Map()).set(h.id, list);
      const mark = new Map();
      for (const pr of list) for (const id of pr.ids) if (mark.get(id) !== 'error') mark.set(id, pr.severity);
      for (const o of h.objects) { const m = mark.get(o.id); if (m) o._pmark = m; else delete o._pmark; }
    },
    /* ----- phase 7: the rules in Lua of a profile (check:) -----
       They run in the engine of the Computed shapes, in the background: the problems of the last run are shown until the
       next one ends, and a run happens only when the profile or the graph changed. */
    scriptCheck(h, P, graph) {
      const cache = this._luaChecks || (this._luaChecks = new Map());
      const sig = (window.Computed ? Computed.hashText(P.check + '\u0000' + JSON.stringify(graph) + '\u0000' + I18n.lang) : '');
      let c = cache.get(h.id);
      if (!c || c.sig !== sig) {
        if (!c || c.pending !== sig) {
          c = { ...(c || { problems: [] }), pending: sig }; cache.set(h.id, c);
          const lua = { nodes: graph.nodes.map(n => ({ id: n.id, type: n.ptype, attrs: n.pattrs || {}, parent: n.parent })),
            edges: graph.edges.map(e => ({ id: e.id, type: e.ptype, attrs: e.pattrs || {}, from: e.from, to: e.to })), lang: I18n.lang };
          Computed.checkProfile(P.check, lua).then((r) => {
            const now = cache.get(h.id); if (!now || now.pending !== sig) return; // a newer run is on its way
            const line = (m) => String(m).replace(/^script:(\d+):\s*/, (_, n) => tr('profile.lua.line', { line: P.checkLine + +n - 1 }) + ' ');
            const problems = r.error ? [{ code: 'lua', severity: 'error', ids: [], message: tr('profile.lua.failed', { msg: line(r.error) }) }]
              : r.problems.map(p => ({ code: 'lua', severity: p.severity, ids: p.ids.filter(id => this.find(id)), message: p.message }));
            cache.set(h.id, { sig, problems });
            this.runLayerLayouts(); this.render(); window.ModernUI?.refresh?.();
          });
        }
        return c.problems || [];
      }
      return c.problems;
    },
    /* ----- phase 5: containment and placement from the data ----- */
    // Nodes whose type is a `container` hold the nodes drawn inside them (pparent, saved): a node dropped inside one
    // becomes its child, a container moved takes its children along, grows around them and stays behind them. Only in
    // the orthogonal style, where the user places the nodes; the router lets lines cross a container's outline.
    scriptContain(h, P) {
      const nodes = h.objects.filter(o => o.type !== 'line' && !o.layoutLane && !(window.Layout && Layout.isHeader(o)));
      const isBox = (o) => !!(o.ptype && P.nodes[o.ptype] && P.nodes[o.ptype].container);
      const boxes = h.layout.type === 'orthogonal' ? nodes.filter(isBox) : [];
      if (!boxes.length) { for (const o of nodes) { delete o.pparent; delete o.layoutBox; delete o._ppos; delete o._pbox; } return; }
      const byId = new Map(nodes.map(o => [o.id, o]));
      const kids = (b) => nodes.filter(o => o.pparent === b.id);
      const below = (b, out = []) => { for (const k of kids(b)) { out.push(k); if (isBox(k)) below(k, out); } return out; };
      // 1. a container moved (not resized): its children that did not move go with it
      for (const b of boxes) {
        const last = b._pbox; if (!last || (last.x === b.x && last.y === b.y) || last.w !== b.w || last.h !== b.h) continue;
        const dx = b.x - last.x, dy = b.y - last.y;
        for (const d of below(b)) if (d._ppos && d._ppos.x === d.x && d._ppos.y === d.y) { d.x += dx; d.y += dy; d._ppos = { x: d.x, y: d.y }; }
      }
      // 2. the parent: the current one while the centre is inside it, else the smallest container around the centre
      const inBox = (o, b) => { const c = M.center(o); return c.x > b.x && c.x < b.x + b.w && c.y > b.y && c.y < b.y + b.h; };
      for (const o of nodes) {
        let p = o.pparent && byId.get(o.pparent);
        if (p && isBox(p) && inBox(o, p) && p.w * p.h > o.w * o.h) continue;
        const banned = new Set([o.id, ...(isBox(o) ? below(o).map(d => d.id) : [])]);
        p = boxes.filter(b => !banned.has(b.id) && inBox(o, b) && b.w * b.h > o.w * o.h).sort((a, b) => a.w * a.h - b.w * b.h)[0];
        if (p) o.pparent = p.id; else delete o.pparent;
      }
      // 3. containers grow around their children, the innermost first (a title row on top)
      const depth = (o) => { let d = 0, p = o; while (p && p.pparent && d < 50) { p = byId.get(p.pparent); d++; } return d; };
      for (const b of boxes.slice().sort((a, c) => depth(c) - depth(a))) {
        const ks = kids(b); if (!ks.length) continue;
        const pad = 20, top = Math.max(28, (+b.font?.size || 12) * 1.2 + 14), bb = M.bbox(ks, () => null);
        const x0 = Math.min(b.x, bb.x - pad), y0 = Math.min(b.y, bb.y - top), x1 = Math.max(b.x + b.w, bb.x + bb.w + pad), y1 = Math.max(b.y + b.h, bb.y + bb.h + pad);
        b.x = x0; b.y = y0; b.w = x1 - x0; b.h = y1 - y0;
      }
      // 4. a container's name on top, the container behind what it holds, and memory for the next time
      for (const b of boxes) { b.layoutBox = true; if (kids(b).length) b.vAlign = 'top'; }
      for (const o of nodes) if (!isBox(o)) delete o.layoutBox;
      const layer = this.layerOf(boxes[0].id);
      if (layer) for (const b of boxes.slice().sort((a, c) => depth(c) - depth(a))) {
        const list = layer.objects, i = list.indexOf(b), first = Math.min(...below(b).map(d => list.indexOf(d)).filter(k => k >= 0));
        if (i > first) { list.splice(i, 1); list.splice(first, 0, b); }
      }
      for (const o of nodes) { o._ppos = { x: o.x, y: o.y }; if (isBox(o)) o._pbox = { x: o.x, y: o.y, w: o.w, h: o.h }; }
    },
    // Days since 1970-01-01 of a date "yyyy-mm-dd" (NaN if not one), and back.
    dayOf(s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5) : NaN; },
    dateOf(d) { return new Date(d * 864e5).toISOString().slice(0, 10); },
    unitDays: (u) => u === 'week' ? 7 : u === 'month' ? 30 : 1,
    // The profile's own placement rules, before the layout: order_by (order among siblings), rank_by (same value, same
    // level), lane_by (the lane is the attribute: its value is the lane's name) and place (along the time: start and
    // length from dates and durations, with `scale` pt per `unit`).
    scriptPlace(h, P) {
      const L = P.layout || {}, nodes = h.objects.filter(o => o.type !== 'line' && o.ptype && P.nodes[o.ptype]);
      const val = (o, k) => (o.pattrs || {})[k];
      if (L.order_by) {
        const cmp = (a, b) => { const x = val(a, L.order_by), y = val(b, L.order_by); return x === y ? 0 : x === undefined ? 1 : y === undefined ? -1 : (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))); };
        nodes.slice().sort((a, b) => cmp(a, b) || (a.layoutOrder ?? 0) - (b.layoutOrder ?? 0)).forEach((o, i) => { o.layoutOrder = i; });
      }
      for (const o of nodes) { const v = L.rank_by && val(o, L.rank_by); if (v !== undefined && v !== null && v !== '' && L.rank_by) o.layoutRankKey = String(v); else delete o.layoutRankKey; }
      if (h.layout.type !== 'swimlane') return;
      // a node the user just dragged: the layout finds its new lane and place, then they go back into the attributes
      const moved = (o) => !!o.layoutAt && (Math.abs(o.x - o.layoutAt.x) > .01 || Math.abs(o.y - o.layoutAt.y) > .01);
      if (L.lane_by) {
        const lanes = () => h.objects.filter(o => o.layoutLane === 'lane');
        for (const o of nodes) {
          const v = val(o, L.lane_by); if (v === undefined || v === null || v === '' || moved(o)) continue;
          let lane = lanes().find(l => String(l.text || '').trim() === String(v));
          if (!lane) { lane = this.laneHeader(String(v), lanes()[0]); lane.layoutOrder = Math.max(-1, ...lanes().map(l => l.layoutOrder ?? 0)) + 1; this.addObject(lane, h); }
          if (o.layoutLaneId !== lane.id) { o.layoutLaneId = lane.id; if (o.layoutPos) o.layoutAt = { x: o.x, y: o.y }; }
          o._plane = lane.id;
        }
      }
      const pl = L.place; if (!pl) return;
      const unit = this.unitDays(pl.unit), scale = +pl.scale || 24, per = scale / unit; // pt per day
      const starts = nodes.map(o => this.dayOf(val(o, pl.along))).filter(Number.isFinite);
      if (!starts.length) return;
      const t0 = Math.min(h.layout.timeOrigin ?? Infinity, ...starts); h.layout.timeOrigin = t0;
      const pad = Math.max(0, +h.layout.pad || 0), vert = h.layout.orient !== 'horizontal';
      for (const o of nodes) {
        const d = this.dayOf(val(o, pl.along)); if (!Number.isFinite(d) || moved(o)) continue;
        // a bar stretched by hand: its new length is the duration
        if (pl.length && o._pplace && Math.abs((vert ? o.h : o.w) - o._pplace.len) > .5 && P.nodes[o.ptype].attributes[pl.length]) {
          const x = Profile.fit(P.nodes[o.ptype].attributes[pl.length], Math.max(0, Math.round((vert ? o.h : o.w) / per / unit * 100) / 100));
          if (x !== undefined) o.pattrs = { ...(o.pattrs || {}), [pl.length]: x };
        }
        const len = pl.length ? +val(o, pl.length) : NaN;
        if (Number.isFinite(len) && len > 0) { const L2 = Math.max(4, Math.round(len * unit * per)); if (vert) o.h = L2; else o.w = L2; }
        o.layoutPos = { u: o.layoutPos?.u ?? pad, v: Math.round(pad + (d - t0) * per) };
        o.layoutAt = { x: o.x, y: o.y }; // not moved by hand: the layout keeps layoutPos
        o._pplace = { v: o.layoutPos.v, len: vert ? o.h : o.w };
      }
    },
    // After the layout: what the user did by hand goes back into the attributes (a node dragged to another lane, a bar
    // moved or stretched along the time), and the time ruler of the Gantt.
    scriptReadBack(h) {
      const P = this.scriptP(h); if (!P) return;
      const L = P.layout || {}, nodes = h.objects.filter(o => o.type !== 'line' && o.ptype && P.nodes[o.ptype]);
      let changed = false;
      const set = (o, k, v) => { const T = P.nodes[o.ptype], a = T.attributes[k]; if (!a) return; const x = Profile.fit(a, v); if (x === undefined || JSON.stringify(x) === JSON.stringify((o.pattrs || {})[k])) return; o.pattrs = { ...(o.pattrs || {}), [k]: x }; changed = true; };
      if (h.layout.type === 'swimlane' && L.lane_by) for (const o of nodes) {
        if (!o._plane || o.layoutLaneId === o._plane) continue;
        const lane = this.find(o.layoutLaneId); if (lane) set(o, L.lane_by, String(lane.text || '').trim()); o._plane = o.layoutLaneId;
      }
      const pl = h.layout.type === 'swimlane' && L.place; delete h.layout.time;
      if (!pl || !Number.isFinite(h.layout.timeOrigin)) { if (changed) this.scriptEnforce(h); return; }
      const unit = this.unitDays(pl.unit), per = (+pl.scale || 24) / unit, pad = Math.max(0, +h.layout.pad || 0), vert = h.layout.orient !== 'horizontal';
      for (const o of nodes) {
        const was = o._pplace; if (!was || !o.layoutPos) continue;
        if (o.layoutPos.v !== was.v) set(o, pl.along, this.dateOf(h.layout.timeOrigin + Math.round((o.layoutPos.v - pad) / per)));
        const len = vert ? o.h : o.w;
        if (pl.length && Math.abs(len - was.len) > .5) set(o, pl.length, Math.max(0, Math.round(len / per / unit * 100) / 100));
      }
      // the ruler: where the time origin is on the page, from any placed node
      const ref = nodes.find(o => Number.isFinite(this.dayOf((o.pattrs || {})[pl.along])) && o.layoutPos);
      if (ref && !vert) h.layout.time = { t0: h.layout.timeOrigin, x0: ref.x - (this.dayOf(ref.pattrs[pl.along]) - h.layout.timeOrigin) * per, per, unit: (L.timescale && L.timescale.unit) || pl.unit || 'day', header: !(L.timescale && L.timescale.header === false) && !!L.timescale };
      if (changed) { this.scriptEnforce(h); this.scriptPlace(h, P); Layout.apply(h); }
    },
    // The theme of a Script: the one chosen for it, else `default`, else the first one ('' without themes).
    scriptTheme(h, P = this.scriptP(h)) {
      if (!P) return ''; const names = Object.keys(P.themes || {});
      return h.layout.theme && P.themes[h.layout.theme] ? h.layout.theme : P.themes.default ? 'default' : names[0] || '';
    },
    setScriptTheme(h, name) {
      const P = this.isScript(h) && this.scriptP(h); if (!P || h.locked || !P.themes[name] || this.scriptTheme(h, P) === name) return;
      this.checkpoint(); h.layout.theme = name; this.changed();
    },
    // A style key of the theme language read from or written on an object (§8 of docs/PROFILO_LINGUAGGIO.md).
    styleGet(o, k) {
      if (k === 'fill') return !o.fill || o.fill.type === 'none' ? 'none' : o.fill.color;
      if (k === 'stroke') return o.stroke?.color; if (k === 'width') return o.stroke?.width; if (k === 'pattern') return o.stroke?.pattern;
      if (k.startsWith('font.')) return o.font?.[k.slice(5)];
      return o[k];
    },
    styleSet(o, k, v) {
      if (k === 'fill') o.fill = v === 'none' ? { ...(o.fill || {}), type: 'none' } : { ...(o.fill || {}), type: !o.fill || o.fill.type === 'none' ? 'solid' : o.fill.type, color: v };
      else if (k === 'stroke') o.stroke = { ...(o.stroke || {}), color: v };
      else if (k === 'width') o.stroke = { ...(o.stroke || {}), width: v };
      else if (k === 'pattern') o.stroke = { ...(o.stroke || {}), pattern: v };
      else if (k.startsWith('font.')) o.font = { ...(o.font || {}), [k.slice(5)]: v };
      else o[k] = v;
    },
    // A colour of a theme: "#rgb", "#rrggbb", or a role of the document's style (fill, stroke, text, series.N).
    themeColor(v) {
      if (typeof v !== 'string') return v;
      if (/^#[0-9a-f]{3}$/i.test(v)) return '#' + v.slice(1).split('').map(c => c + c).join('').toLowerCase();
      if (v === 'fill') { const f = this.styles.shape.fill; return f && f.type !== 'none' ? f.color : '#ffffff'; }
      if (v === 'stroke') return this.styles.shape.stroke?.color || '#000000';
      if (v === 'text') return this.styles.shape.font?.color || '#000000';
      const m = /^series\.(\d+)$/.exec(v);
      if (m) { const S = window.Computed && Computed.series ? Computed.series() : ['#007aff']; return S[(+m[1] - 1) % S.length]; }
      return v;
    },
    // The theme's style on one part of a Script. Only the keys some theme of the profile sets are kept in line; one the
    // user changed by hand (it differs from what the theme last wrote, kept in _plook) is theirs (pown) until they ask
    // for the theme's style again.
    scriptStyle(h, P, o) {
      const kind = o.type === 'line' ? 'edge' : 'node';
      const keys = Profile.themedKeys(P, kind); if (!keys.size && !(kind === 'edge' && P.edges[o.ptype]?.ports && Object.keys(P.edges[o.ptype].ports).length)) return;
      const lk = Profile.look(P, this.scriptTheme(h, P), kind, o.ptype, o.pattrs || {});
      const base = kind === 'edge' ? M.defaultLineStyle() : M.defaultShapeStyle();
      const want = {};
      // compartments or a Computed shape (§8): the node is drawn by a script, unless the user chose its shape by hand
      const drawn = kind === 'node' && !(o.pown || []).includes('shape') && (lk.shape === 'compartments' || lk.shape === 'computed' || (lk.computed && lk.shape === undefined) || Array.isArray(lk.compartments) && lk.shape === undefined);
      if (kind === 'node') this.scriptDrawn(o, drawn ? lk : null);
      for (const k of keys) {
        let v = k.startsWith('font.') ? lk.font?.[k.slice(5)] : lk[k];
        if (k === 'shape' && drawn) continue;
        if (k === 'shape' && v !== undefined && !M.SHAPE_NAMES.includes(v)) v = undefined;
        if (k === 'size' || k === 'computed' || k === 'compartments' || k === 'join') continue;
        if (v === undefined) v = k === 'shape' ? 'Rectangle' : this.styleGet(base, k);
        if (['fill', 'stroke', 'font.color'].includes(k)) v = this.themeColor(v);
        if (v !== undefined) want[k] = v;
      }
      if (kind === 'edge') { // the magnets of the theme's ports, where the layout leaves the ends to the magnets
        const E = P.edges[o.ptype], base = h.layout.type, theme = this.scriptTheme(h, P);
        if (E.ports && (E.ports.from || E.ports.to) && !['orthogonal', 'swimlane'].includes(base)) {
          const SIDE = { top: 0, right: 1, bottom: 2, left: 3 };
          const idx = (n, port) => { if (!port || !n || !P.nodes[n.ptype]) return undefined; const s = Profile.portSides(P, theme, n.ptype)[port];
            const four = n.shape === 'Computed' ? n.computed?.preset === 'compartments' : M.MAGNET_SETS && (n.magnets == null || String(n.magnets) === '4'); return s && four ? SIDE[s] : undefined; };
          const f = idx(this.find(o.from), E.ports.from), t = idx(this.find(o.to), E.ports.to);
          if (f !== undefined) want.fromMagnet = f; if (t !== undefined) want.toMagnet = t;
        }
      }
      const own = new Set(o.pown || []), last = o._plook || {};
      for (const [k, v] of Object.entries(want)) {
        if (own.has(k)) continue;
        const cur = this.styleGet(o, k);
        if (k in last && JSON.stringify(cur) !== JSON.stringify(last[k])) { own.add(k); continue; } // changed by hand
        if (JSON.stringify(cur) !== JSON.stringify(v)) this.styleSet(o, k, v);
      }
      if (own.size) o.pown = [...own].sort(); else delete o.pown;
      o._plook = Object.fromEntries(Object.keys(want).filter(k => !own.has(k)).map(k => [k, this.styleGet(o, k)]));
    },
    // A node of a Script drawn by a script of its theme: compartments (lines from its attributes) or a Computed shape
    // that gets the attributes as props.attrs. lk null: a node the theme no longer draws so goes back to a plain shape.
    scriptDrawn(o, lk) {
      const C = window.Computed;
      if (!lk) { if (o.shape === 'Computed' && o.computed && o.ptype) { delete o.computed; o.shape = 'Rectangle'; } return; }
      if (!C) return;
      const at = o.pattrs || {};
      let comp;
      if (Array.isArray(lk.compartments) || lk.shape === 'compartments') {
        const sections = (lk.compartments || ['{name}']).map((c, i) => {
          if (typeof c === 'string') return { lines: [{ t: Profile.render(c, at), b: i === 0, c: true }] };
          if (c && c.list) return { lines: (Array.isArray(at[c.list]) ? at[c.list] : []).map(row => ({ t: Profile.render(c.row || '', row || {}), b: false, c: false })) };
          if (c && c.text) return { lines: Profile.render(c.text, at).split('\n').filter(x => x.trim()).map(t => ({ t, b: false, c: !!c.center })) };
          return { lines: [] };
        });
        comp = { api: C.API, preset: 'compartments', presetVersion: 1, props: { sections, radius: lk.radius || 0 }, data: { columns: [], rows: [] } };
        // the size the lines need, as the script lays them out (8 pt sides, 4 pt above and below, 1.2 lines)
        const f = { family: o.font?.family || 'Helvetica', size: +o.font?.size || 12 }, lh = f.size * 1.2;
        let w = 0, hh = 0;
        for (const s of sections) { hh += 8 + (s.lines.length ? s.lines.length * lh : lh / 2); for (const l of s.lines) w = Math.max(w, R.measureText(l.t, { ...f, bold: l.b }).width + 16); }
        o.w = Math.max(Math.ceil(w / 10) * 10, lk.size?.w || 0, 80); o.h = Math.max(Math.ceil(hh), lk.size?.h || 0);
      } else {
        const c = lk.computed || {};
        comp = { api: C.API, ...(c.source ? { source: c.source } : { preset: c.preset, presetVersion: 1 }), props: { ...(c.props || {}), attrs: at }, data: o.computed?.data || { columns: [], rows: [] } };
      }
      if (o.shape !== 'Computed' || JSON.stringify(o.computed) !== JSON.stringify(comp)) { o.shape = 'Computed'; o.computed = comp; }
    },
    // The theme's style again on parts of a Script (all of them without ids): what the user changed by hand goes.
    scriptRestyle(h, ids) {
      const os = h.objects.filter(o => o.pown && (!ids || ids.includes(o.id)) && !this.isLocked(o)); if (!os.length) return;
      this.checkpoint(); for (const o of os) { delete o.pown; delete o._plook; } this.changed();
    },
    // The nodes and relations of a Script as the rules see them (lane headers and free texts are not part of it).
    scriptGraph(h) {
      const nodes = [], edges = [], hubs = new Set(h.objects.filter(o => this.isHub(o)).map(o => o.id));
      for (const o of h.objects) {
        if (hubs.has(o.id)) { // its branches: from the source to each target, with the type and attributes of the centre
          if (!o.ptype) continue;
          const bs = this.hubBranches(o), s = bs.find(l => l.branch === 'source');
          for (const l of bs) if (l.branch !== 'source') edges.push({ id: l.id, ptype: o.ptype, pattrs: o.pattrs || {}, from: s ? s.to || null : null, to: l.to || null });
          continue;
        }
        if (o.type === 'line' && hubs.has(o.from)) continue;
        if (o.type === 'line') edges.push({ id: o.id, ptype: o.ptype || null, pattrs: o.pattrs || {}, from: o.from || null, to: o.to || null });
        else if (!o.isText && !o.layoutLane && !(window.Layout && Layout.isHeader(o))) nodes.push({ id: o.id, ptype: o.ptype || null, pattrs: o.pattrs || {}, parent: o.pparent || null });
      }
      return { nodes, edges };
    },
    // The problems of a Script ([] when its profile cannot be read), and those of one of its parts.
    scriptProblems(h) { return (this.isScript(h) && this.scriptP(h) && this._scriptProblems && this._scriptProblems.get(h.id)) || []; },
    partProblems(o) { const h = this.scriptOf(o); return h ? this.scriptProblems(h).filter(p => p.ids.includes(o.id)) : []; },
    // Drawing a line from one node of a Script to another: the message of the error rule it would break, or ''.
    scriptBlocks(fromId, toId) {
      const a = this.find(fromId), b = this.find(toId), h = a && this.scriptOf(a);
      if (!h || !b || this.scriptOf(b) !== h) return '';
      const P = this.scriptP(h); return P ? Profile.blocks(P, this.scriptGraph(h), a, b) : '';
    },
    // The starting attributes of a new node: the defaults, and for the first required text attribute (else "name")
    // the type's name and a number ("Servizio 2").
    scriptStartAttrs(h, P, type) {
      const T = P.nodes[type], at = Profile.defaults(T);
      const key = Object.keys(T.attributes).find(k => T.attributes[k].type === 'text' && T.attributes[k].required) || (T.attributes.name?.type === 'text' ? 'name' : null);
      if (key && at[key] === undefined) {
        const base = Profile.typeLabel(T), used = new Set(h.objects.filter(o => o.pattrs).map(o => o.pattrs[key]));
        let n = h.objects.filter(o => o.ptype === type).length + 1; while (used.has(`${base} ${n}`)) n++;
        at[key] = `${base} ${n}`;
      }
      return at;
    },
    // Gives a shape a node type: the look of the type (shape, corners, size) and its starting attributes.
    scriptTypeShape(h, P, o, type) {
      const look = Profile.look(P, this.scriptTheme(h, P), 'node', type);
      if (look.shape && M.SHAPE_NAMES.includes(look.shape)) o.shape = look.shape;
      if (look.radius !== undefined) o.radius = look.radius;
      if (look.size) { if (look.size.w) o.w = look.size.w; if (look.size.h) o.h = look.size.h; }
      o.pattrs = this.scriptStartAttrs(h, P, type); o.ptype = type; // numbered before it counts itself
      const T = P.nodes[type]; if (T.text) { o.text = Profile.render(T.text, o.pattrs); o._ptext = o.text; }
      return o;
    },
    // A new node of a profile type in a Script, centred at p (a click or a drop from the palette); selected.
    scriptAddNode(h, type, p) {
      const P = this.scriptP(h); if (!P || !P.nodes[type] || P.nodes[type].abstract || h.locked) return null;
      this.checkpoint();
      const o = this.scriptTypeShape(h, P, this.makeShape(0, 0, 120, 60), type);
      o.x = Math.round(p.x - o.w / 2); o.y = Math.round(p.y - o.h / 2);
      this.addObject(o, h);
      this.selection = [o.id];
      this.changed();
      return o;
    },
    // A node just made by the layout's own commands (+ Node, + Child, + Sibling): the type of the node it was made from,
    // if its parent may be linked to it (a sibling); else the type its parent's tree relation leads to; else the type
    // of the node it was made from, or the first one of the profile.
    scriptTypeNew(h, o, src) {
      const P = this.isScript(h) && this.scriptP(h); if (!P || !o || o.type === 'line' || o.layoutLane) return;
      const inLine = h.objects.find(l => l.type === 'line' && l.to === o.id), parent = inLine && this.find(inLine.from);
      const like = src && P.nodes[src.ptype] && !P.nodes[src.ptype].abstract ? src.ptype : null;
      let type = null;
      if (parent && P.nodes[parent.ptype]) type = like && Profile.edgesFor(P, parent.ptype, like).length ? like : Profile.childType(P, parent.ptype);
      if (!type) type = like;
      if (!type) type = P.concrete[0];
      if (type) this.scriptTypeShape(h, P, o, type);
    },
    // The type of a node or a relation of a Script ('' makes it untyped): attributes it keeps, defaults for the rest.
    setPType(o, type) {
      const h = this.scriptOf(o), P = h && this.scriptP(h); if (!P || this.isLocked(o) || (o.ptype || '') === (type || '')) return;
      const rel = this.isRel(o), T = type ? (rel ? P.edges[type] : P.nodes[type]) : null;
      if (type && (!T || (this.isHub(o) && !T.multipart))) return;
      this.checkpoint();
      if (!T) { delete o.ptype; delete o.pattrs; this.changed(); return; }
      const old = o.pattrs || {}, at = rel ? Profile.defaults(T) : this.scriptStartAttrs(h, P, type);
      for (const [k, a] of Object.entries(T.attributes)) { const v = Profile.fit(a, old[k]); if (v !== undefined) at[k] = v; }
      o.ptype = type; o.pattrs = at;
      const tpl = rel ? T.label : T.text; if (tpl) { o.text = Profile.render(tpl, at); o._ptext = o.text; }
      if (this.isHub(o)) this.fitHub(o);
      this.changed();
    },
    // One attribute of a node or a relation of a Script (undefined removes it); live: a slider still moving.
    setPAttr(o, name, value, live) {
      const h = this.scriptOf(o), P = h && this.scriptP(h); if (!P || this.isLocked(o) || !o.ptype) return;
      const T = this.isRel(o) ? P.edges[o.ptype] : P.nodes[o.ptype], a = T && T.attributes[name]; if (!a) return;
      const v = Profile.fit(a, value);
      if (v === undefined && value !== undefined && value !== null && value !== '') { this.render(); return; } // a value that does not fit: the old one stays
      if (JSON.stringify(v) === JSON.stringify((o.pattrs || {})[name])) return;
      if (this._pattrGesture !== o.id + name) this.checkpoint();
      this._pattrGesture = live ? o.id + name : null;
      o.pattrs = { ...(o.pattrs || {}) };
      if (v === undefined) delete o.pattrs[name]; else o.pattrs[name] = v;
      const tpl = o.type === 'line' ? T.label : T.text; if (tpl) { o.text = Profile.render(tpl, o.pattrs); o._ptext = o.text; }
      this.changed();
    },
    // The reason a rule refuses what is being drawn, beside the cursor (e: the pointer event; null hides it).
    ruleTip(e, msg) {
      let tip = document.getElementById('rule-tip');
      if (!e || !msg) { if (tip) tip.hidden = true; return; }
      if (!tip) { tip = document.createElement('div'); tip.id = 'rule-tip'; tip.className = 'rule-tip'; tip.setAttribute('role', 'status'); document.body.append(tip); }
      tip.textContent = msg; tip.hidden = false;
      tip.style.left = (e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 18) + 'px';
    },
    // The Script whose node types the palette shows: the selected one, the one being edited, or the one of the selection.
    paletteScript() {
      const d = this.selectedDiagram && this.selectedDiagram(); if (this.isScript(d)) return d;
      const w = this.workingLayoutLayer && this.workingLayoutLayer(); if (this.isScript(w)) return w;
      const o = this.selectedObjects()[0]; return o ? this.scriptOf(o) : null;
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
      if (SP) { // a node of the first type that starts a tree relation, and two of the types it leads to
        const h = this.host(gid), tree = Object.values(SP.edges).find(e => e.role === 'tree' && e.from.length && e.to.length) || Object.values(SP.edges).find(e => e.from.length && e.to.length);
        const typed = (type, x, y) => { const o = put(this.makeShape(p.x + x, p.y + y, 120, 60)); this.scriptTypeShape(h, SP, o, type); return o; };
        if (type === 'swimlane') for (let i = 0; i < 3; i++) { const hd = this.laneHeader(tr('diagram.lane', { n: i + 1 })); Object.assign(hd, { layoutOrder: i, x: p.x + i * 200, y: p.y, w: 200, h: 40 }); put(hd); }
        if (tree) {
          const r = typed(tree.from[0], 0, 0), kids = [tree.to[0], tree.to[1] || tree.to[0]];
          kids.forEach((t, i) => { const k = typed(t, i * 160, 140), l = link(r, k); l.ptype = tree.name; l.pattrs = Profile.defaults(tree); if (tree.label) l.text = Profile.render(tree.label, l.pattrs); });
        } else if (SP.concrete.length) typed(SP.concrete[0], 0, 0);
      } else if (type === 'swimlane') {
        for (let i = 0; i < 3; i++) { const h = this.laneHeader(tr('diagram.lane', { n: i + 1 })); Object.assign(h, { layoutOrder: i, x: p.x + i * 200, y: p.y, w: 200, h: 40 }); put(h); }
      } else if (kind === 'class') { // an interface, a class that implements it and one associated with it
        const x = Math.round(p.x / 10) * 10, y = Math.round(p.y / 10) * 10;
        const i = put(this.umlClass(x + 260, y, { kind: 'interface', name: tr('diagram.uml.payable'), ops: tr('diagram.uml.payableOps') }));
        const o = put(this.umlClass(x + 260, y + 140, { name: tr('diagram.uml.order'), attrs: tr('diagram.uml.orderAttrs'), ops: tr('diagram.uml.orderOps') }));
        const k = put(this.umlClass(x, y + 140, { name: tr('diagram.uml.customer'), attrs: tr('diagram.uml.customerAttrs'), ops: tr('diagram.uml.customerOps') }));
        k.y = o.y + Math.round((o.h - k.h) / 20) * 10; // centred on Ordine: the association runs straight
        i.x = o.x + Math.round((o.w - i.w) / 20) * 10;  // the interface right above the class that realises it
        link(o, i).umlRel = 'realization'; const ko = link(k, o); ko.umlRel = 'association'; ko.umlEnds = { from: { mult: '1' }, to: { mult: '0..*', role: tr('diagram.uml.ordersRole') } };
      } else if (type === 'orthogonal') {
        const a = node(0, 0, tr('diagram.sample.a')), b = node(220, 0, tr('diagram.sample.b')); link(a, b);
      } else {
        const r = node(0, 0, tr(type === 'radial' ? 'diagram.sample.center' : 'diagram.sample.root'));
        (type === 'radial' ? ['one', 'two', 'three', 'four'].map(k => tr('diagram.sample.' + k)) : [1, 2].map(n => tr('diagram.sample.child', { n }))).forEach((t, i) => link(r, node(i * 120, 120, t)));
      }
      this.selection = this.host(gid).objects.map(o => o.id);
      this.changed();
      return gid;
    },
    // A complex object becomes an ordinary drawing (a plain group): every part can be edited, nothing is automatic any more.
    // What the layout draws by itself (lane bodies, lifelines, pools) becomes shapes of the drawing, behind the rest.
    convertDiagram(h) {
      if (!h || h.locked) return false;
      this.checkpoint();
      const drawn = this.lanesAsShapes(h), layer = h.layer, first = layer.objects.findIndex(o => o.group === h.id);
      drawn.forEach(o => { o.group = h.id; });
      layer.objects.splice(first, 0, ...drawn);
      Layout.clear(h); h.layout = null; delete this._layoutSigs[h.id];
      this.selection = h.objects.map(o => o.id);
      this.changed(); return true;
    },
    // The lanes of a swimlane layout as ordinary shapes, drawn as the layout draws them.
    lanesAsShapes(h) {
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
        } else out.push(box(ln.body, o, tint(o), sw(o)));
      });
      g.pools.forEach(p => out.push(box(p.box, p.header, null, sw(p.header) * 1.5)));
      return out;
    },
    // The whole complex object moves: its origin (or, for a free graph, its shapes).
    shiftDiagram(h, dx, dy) {
      const L = h.layout;
      if (L.type === 'orthogonal') h.objects.forEach(o => { if (o.type !== 'line') { o.x += dx; o.y += dy; } });
      else if (L.origin) L.origin = { x: L.origin.x + dx, y: L.origin.y + dy };
      if (L.center) L.center = { x: L.center.x + dx, y: L.center.y + dy };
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
      if (['rankSep', 'nodeSep', 'radius', 'gap', 'grid', 'minDist', 'bendPenalty', 'laneSize', 'headerSize', 'length'].includes(k)) v = Math.max(0, +v || 0);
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
          if (!n) break;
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

    /* ----- files ----- */
    // A snapshot of the document (to compare states); the file itself is written by documentBytes.
    serialize() { return JSON.stringify(this.doc); },
    resetHistory() { M.History.undo.length = 0; M.History.redo.length = 0; },
    // Read a file's bytes: an .oc document, or an .graffle file to import (res.imported). Throws an Error whose
    // message completes "“name” …" (e.ogclone / e.graffle) when the file cannot be read.
    async readBytes(bytes, name) {
      if (window.Graffle && Graffle.sniff(bytes)) return Graffle.read(bytes, baseName(name));
      return window.OgClone.read(bytes);
    },
    // Read an .oc file (bytes) and open it in this window; an .graffle file opens as a new, unsaved document.
    // Returns true when it opened.
    async openBytes(bytes, filePath, handle, name) {
      let res;
      try { res = await this.readBytes(bytes, filePath || (handle && handle.name) || name); } catch (e) {
        alert(`“${baseName(filePath || (handle && handle.name) || name)}” ${e.ogclone || e.graffle ? e.message : 'non si può aprire: ' + e.message}`);
        return false;
      }
      if (res.imported) return this.loadDocument(res, null, null, filePath || (handle && handle.name) || name);
      return this.loadDocument(res, filePath, handle, name);
    },
    // Replace this window's document with one read by OgClone.read: { doc, warnings, manifest }.
    loadDocument(res, filePath, handle, name) {
      const d = res && res.doc;
      if (!d || !Array.isArray(d.canvases) || !d.canvases.length) return false;
      M.upgradeShadows(d);
      this.commitTextEdit();
      const vc = d.view && d.canvases.findIndex(c => c.id === d.view.canvas);
      this.doc = d; this.ci = vc > 0 ? vc : 0; this.selection = []; this.selPoint = null;
      this.resetHistory();
      this.activeLayerId = this.canvas().layers[0].id;
      this.filePath = filePath || null; this.fileHandle = handle || null;
      this.fileCreated = (res.manifest && res.manifest.created) || null;
      if (filePath || handle || name) this.doc.title = baseName(filePath || (handle && handle.name) || name);
      // repaired on opening: the document counts as modified, and the repairs are listed; an imported document
      // is new: it has no file of its own until it is saved
      this.dirty = !!(res.imported || (res.warnings && res.warnings.length));
      this.changed({ canvasSwitch: true, clean: true });
      this.applyView();
      this.syncWindow();
      if (res.imported) this.importReport(this.doc.title, res);
      else if (res.warnings && res.warnings.length) this.openReport(this.doc.title, res.warnings);
      return true;
    },
    // What an import from another program could only approximate.
    importReport(title, res) {
      const back = document.createElement('div'); back.className = 'modal-back modern-modal open-report import-report';
      const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
      const n = this.doc.canvases.length, objs = this.doc.canvases.reduce((k, c) => k + c.layers.reduce((j, l) => j + l.objects.length, 0), 0);
      const w = res.warnings || [];
      back.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(tr('import.dialog'))}"><div class="modal-title">${esc(tr('import.title', { title, format: res.imported.format }))}</div>` +
        `<div class="modal-body"><p>${esc(tr(n === 1 ? 'import.areas1' : 'import.areas', { n }))}, ${esc(tr(objs === 1 ? 'import.objects1' : 'import.objects', { n: objs }))}.</p>` +
        (w.length ? `<p>${esc(tr('import.approximated'))}</p><ul>${w.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p>${esc(tr('import.complete'))}</p>`) +
        `<p>${esc(tr('import.newDocument'))}</p></div>` +
        `<div class="modal-btns"><button class="push primary">${esc(tr('common.ok'))}</button></div></div>`;
      document.body.append(back);
      const close = () => back.remove();
      back.querySelector('button').onclick = close;
      back.onclick = (e) => { if (e.target === back) close(); };
      back.querySelector('button').focus();
      return back;
    },
    // What was repaired while opening a file (§10 of the format).
    openReport(title, warnings) {
      const back = document.createElement('div'); back.className = 'modal-back modern-modal open-report';
      const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
      back.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(tr('repair.dialog'))}"><div class="modal-title">${esc(tr('repair.title', { title }))}</div>` +
        `<div class="modal-body"><ul>${warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul><p>${esc(tr('repair.modified'))}</p></div>` +
        `<div class="modal-btns"><button class="push primary">${esc(tr('common.ok'))}</button></div></div>`;
      document.body.append(back);
      const ok = back.querySelector('button'); ok.onclick = () => back.remove(); ok.focus();
    },
    /* ----- where the user left the document: zoom and scroll of each area, and the active area ----- */
    // scrolling in points of the area from its top-left corner
    recordView() {
      const sc = $('#scroller'), paper = $('#paper'); const c = this.canvas();
      if (!sc || !paper || !c) return;
      const sr = sc.getBoundingClientRect(), pr = paper.getBoundingClientRect();
      const r = (v) => Math.round(v * 100) / 100;
      c.view = { zoom: r(this.zoom), scrollX: r((sr.left - pr.left) / this.zoom), scrollY: r((sr.top - pr.top) / this.zoom) };
      this.doc.view = { canvas: c.id };
    },
    applyView() {
      const v = this.canvas().view;
      if (!v || !(v.zoom >= 0.1 && v.zoom <= 8) || !Number.isFinite(v.scrollX) || !Number.isFinite(v.scrollY)) return;
      const sc = $('#scroller'); if (!sc) return;
      this.zoom = v.zoom; this.render();
      const sr = sc.getBoundingClientRect(), pr = $('#paper').getBoundingClientRect();
      sc.scrollLeft += (pr.left + v.scrollX * v.zoom) - sr.left;
      sc.scrollTop += (pr.top + v.scrollY * v.zoom) - sr.top;
      this.drawRulers();
      this.listeners.forEach(fn => fn({ zoom: true }));
    },
    // A blank sheet with the default settings.
    blankDocument() {
      this.commitTextEdit();
      this.applyDefaults();
      this.doc = M.newDocument(); this.ci = 0; this.selection = []; this.selPoint = null;
      this.resetHistory();
      this.activeLayerId = this.canvas().layers[0].id;
      this.filePath = null; this.fileHandle = null; this.dirty = false;
      this.changed({ canvasSwitch: true, clean: true });
      this.syncWindow();
    },
    newDocument() {
      if (window.native) { native.newWindow(); return; }
      if (this.dirty && !confirm(tr('doc.discardConfirm'))) return;
      this.blankDocument();
    },
    async openFile() {
      if (window.native) { await native.open(); return; } // the app routes the file to a window
      const openIt = (bytes, h, name) => window.Documents?.ready ? Documents.open(bytes, null, h, name) : this.openBytes(bytes, null, h, name);
      if (window.showOpenFilePicker) {
        try {
          const [h] = await window.showOpenFilePicker({ types: [{ description: tr('file.segmentoDocument'), accept: { [window.OgClone.MIME]: ['.oc', '.ogclone'] } }, { description: tr('file.graffleDocument'), accept: { 'application/octet-stream': ['.graffle'] } }] });
          const f = await h.getFile();
          await openIt(new Uint8Array(await f.arrayBuffer()), h, f.name);
        } catch (e) { if (e.name !== 'AbortError') alert(e.message); }
        return;
      }
      const inp = document.createElement('input');
      inp.type = 'file'; // no accept filter: Safari greys out unknown extensions such as .oc; the content is checked on load
      inp.onchange = async () => { const f = inp.files[0]; if (f) await openIt(new Uint8Array(await f.arrayBuffer()), null, f.name); };
      inp.click();
    },
    // The document as an .oc file (bytes), with the view and a preview of the first area.
    async documentBytes(doc) {
      if (!doc) { this.recordView(); doc = M.clone(this.doc); }
      let preview = null;
      try { preview = window.Exporter && Exporter.previewPNG ? await Exporter.previewPNG(doc.canvases[0]) : null; } catch (e) { preview = null; }
      if (!this.fileCreated) this.fileCreated = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
      return window.OgClone.write(doc, { created: this.fileCreated, preview });
    },
    // Returns true only when the current document is fully saved, including pending edits.
    async saveFile(asAs) {
      this.commitTextEdit();
      const savedDoc = this.doc;
      const createdBefore = this.fileCreated;
      try {
        this.recordView();
        const content = this.serialize(); // what is saved, to tell apart the edits made while writing
        const data = await this.documentBytes(JSON.parse(content));
        if (window.native) {
          const p = !asAs && this.filePath
            ? await native.writeDocument(this.filePath, data)
            : await native.saveDocument({ suggestedName: this.doc.title, data, currentPath: this.filePath });
          if (!p) { this.fileCreated = createdBefore; return false; }
          if (this.doc !== savedDoc) return false;
          this.filePath = p;
        } else if (window.showSaveFilePicker) {
          let h = !asAs && this.fileHandle;
          if (!h) h = await window.showSaveFilePicker({ suggestedName: `${this.doc.title}.oc`, types: [{ description: tr('file.segmentoDocument'), accept: { [window.OgClone.MIME]: ['.oc'] } }] });
          const w = await h.createWritable(); await w.write(data); await w.close();
          if (this.doc !== savedDoc) return false;
          this.fileHandle = h;
        } else this.download(`${this.doc.title}.oc`, data, window.OgClone.MIME);
        if (data.length > 200 * 1024 * 1024) alert(tr('file.tooLarge', { mb: Math.round(data.length / 1048576) }));
        if (this.doc !== savedDoc) return false;
        const pendingText = this.editingId && $('#text-editor').innerText.replace(/\n$/, '') !== this._editStart;
        const unchanged = this.serialize() === content && !pendingText;
        if (this.filePath) this.doc.title = baseName(this.filePath);
        else if (this.fileHandle) this.doc.title = baseName(this.fileHandle.name);
        this.dirty = !unchanged;
        this.syncWindow();
        this.listeners.forEach(fn => fn({}));
        // A close-after-save must not close over edits made while the write was pending.
        return unchanged;
      } catch (e) {
        if (e.name !== 'AbortError') alert(tr('file.saveFailed', { message: e.message }));
        return false;
      }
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

  function onPointerDown(e) {
    if (App.gridCopy) App.cancelGridCopy();
    suppressSnap = e.metaKey || e.ctrlKey;
    if (e.button === 2) return;
    const svg = $('#paper');
    if (App.editingId && e.target.closest('#text-editor')) return;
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
      App.setZoom(e.altKey ? App.zoom / 1.5 : App.zoom * 1.5, { cx: e.clientX, cy: e.clientY });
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
    if (['shape', 'diagram', 'line', 'text', 'pen', 'stamp', 'computed'].includes(tool) && !App.writableLayer()) return;
    if (tool === 'object') { // a complex object (diagram with an automatic layout) where the click is
      App.createDiagram(App.objectKind || 'hierarchical', snapPt(p)); App.toolDone(); return;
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
      const q = { x: snap(p.x), y: snap(p.y) };
      if (!App.pen) App.pen = { pts: [q] };
      else {
        const f = App.pen.pts[0];
        if (App.pen.pts.length > 2 && Math.hypot(f.x - q.x, f.y - q.y) < 6 / App.zoom) { App.finishPen(true); return; }
        App.pen.pts.push(q);
      }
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
      if (!o || !layer || layer.locked) return;
      const k = +target.dataset.index, a = o.points[k], b = o.points[k + 1];
      App.checkpoint(); drag = { kind: 'layout-seg', o, k, horiz: Math.abs(a.y - b.y) < .01, grid: Math.max(1, +Layout.config(layer).grid || 1), moved: false };
      return;
    }
    if (target.dataset.handle === 'label-anchor') {
      const o = App.find(target.dataset.id);
      if (!o || App.isLocked(o)) return;
      App.checkpoint(); drag = { kind: 'label-anchor', o, moved: false };
      return;
    }
    if (target.dataset.handle === 'vx' || target.dataset.handle === 'vmid') {
      const o = App.find(target.dataset.id), i = +target.dataset.index, k = +target.dataset.ring || 0;
      if (!o || App.isLocked(o)) return;
      if (target.dataset.handle === 'vx' && e.altKey) { App.toggleShapePointSmooth(o, i); return; } // ⌥-clic: angolo ↔ curva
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
      const reconnect = o.type === 'line' && target.dataset.handle === 'pt' && Layout.config(App.autoLayer(o) || {})?.type === 'orthogonal' && [0, o.points.length - 1].includes(+target.dataset.index);
      if (o.type === 'line' && App.laidOut(o) && !reconnect) return;
      App.checkpoint();
      if (target.dataset.handle === 'pt') {
        const index = +target.dataset.index;
        App.selPoint = { id: o.id, index };
        if (e.altKey && o.lineType === 'bezier') {
          // Option-drag on a Bézier point pulls out a fresh pair of symmetric handles
          M.ensureHandles(o, App.find);
          drag = { kind: 'pull', o, index, moved: false, pulled: true };
        } else drag = { kind: 'point', o, index, moved: false };
        App.renderOverlay();
        App.listeners.forEach(fn => fn({ selection: true }));
      } else if (target.dataset.handle === 'bz') {
        drag = { kind: 'bz', o, index: +target.dataset.index, side: target.dataset.side, moved: false };
        App.selPoint = { id: o.id, index: +target.dataset.index };
      } else if ((e.metaKey || e.ctrlKey) && target.dataset.handle.length === 2) {
        const c = M.center(o);
        drag = { kind: 'rotate', o, c, a0: Math.atan2(p.y - c.y, p.x - c.x), r0: o.rotation || 0, moved: false };
      } else {
        drag = { kind: 'resize', o, h: target.dataset.handle, orig: { x: o.x, y: o.y, w: o.w, h: o.h }, p0: p, moved: false };
      }
      return;
    }
    const o = objAt(target);
    if (o) {
      if(o.type==='line'&&target.closest('.line-label')&&!e.shiftKey&&!e.metaKey&&!e.ctrlKey){
        App.select(o.id);if(App.isLocked(o))return;
        const box=R.lineLabelBox(o,App.find);drag={kind:'label',o,mode:box.mode,p0:p,grab:{x:box.cx-p.x,y:box.cy-p.y},moved:false};return;
      }
      const cv = App.canvas();
      if (App.isHub(o) && e.altKey && !e.shiftKey && !App.isLocked(o)) { // ⌥ dragging the centre of a multipart connection: a new branch
        App.select(o.id);
        drag = { kind: 'newline', from: o.id, fromMagnet: null, start: M.center(o), end: p, moved: false, hub: o.id };
        return;
      }
      if (App.focusGroup && M.unitOf(cv, o, App.focusGroup) === null) App.exitFocus(false); // a click outside the group ends the focus
      const unit = M.unitOf(cv, o, App.focusGroup), unitIds = M.unitObjects(cv, unit).map(x => x.id);
      const groupWasSelected = M.isGroupId(cv, unit) && App.selection.length === unitIds.length && unitIds.every(id => App.selection.includes(id));
      const multiCopy = e.shiftKey && e.altKey && !e.metaKey; // Shift+Option drag: multiple copy, never a selection toggle
      if (multiCopy) { if (!App.selection.includes(o.id)) App.select(o.id); }
      else if (e.shiftKey || e.metaKey) {
        if (unitIds.every(id => App.selection.includes(id))) App.select(App.selection.filter(id => !unitIds.includes(id)), false, { raw: true });
        else App.select(unitIds, true, { raw: true });
      } else if (!App.selection.includes(o.id)) App.select(o.id);
      const sl = App.selection.length === 1 && App.selection[0] === o.id && !e.altKey && !App.isLocked(o) && App.autoLayer(o);
      if (sl && !sl.locked && Layout.config(sl).type === 'swimlane' && Layout.graph(sl).ids.has(o.id)) {
        App.checkpoint();
        drag = Layout.isHeader(o) ? { kind: 'layout-lane-order', o, layer: sl, p0: p, moved: false } : { kind: 'layout-lane', o, layer: sl, p0: p, start: { x: o.x, y: o.y }, lane0: o.layoutLaneId, moved: false };
        return;
      }
      // a complex object selected as a whole moves as one (its layout follows); a click without moving enters it
      const dh = !multiCopy && !e.shiftKey && !e.metaKey && !e.altKey ? App.selectedDiagram() : null;
      if (dh && M.unitOf(cv, o, App.focusGroup) === dh.id) {
        if (dh.locked || !Layout.config(dh)) return;
        App.checkpoint();
        drag = App.layoutDragState('layout-move', dh, p); drag.focusOn = groupWasSelected ? { unit, o } : null;
        return;
      }
      if (App.selection.includes(o.id)) {
        // Locked objects stay put: with nothing movable there is no drag to start.
        // nodes and lines placed by an automatic layout do not move by hand
        const objs = App.selectedObjects().filter(x => !App.isLocked(x) && !App.laidOut(x));
        const focusOn = groupWasSelected && !e.shiftKey && !e.metaKey ? { unit, o } : null;
        if (objs.length || focusOn) drag = { kind: 'move', p0: p, last: p, moved: false, dup: e.altKey, multi: multiCopy, objs, focusOn };
        else if (App.laidOut(o) && o.type !== 'line' && !App.isLocked(o) && App.selection.length === 1)
          drag = { kind: 'layout-reparent', o, p0: p, moved: false };
      }
      return;
    }
    // blank canvas → marquee; inside the frame of the complex object being edited, the parts stay editable (a marquee
    // selects them) and a plain click goes back to the whole object and its layout
    drag = { kind: 'marquee', add: e.shiftKey, base: e.shiftKey ? [...App.selection] : [] };
    App.marquee = { x1: p.x, y1: p.y, x2: p.x, y2: p.y };
    const fg = App.focusGroup && M.groupById(App.canvas(), App.focusGroup), fh = fg && fg.layout && App.host(fg.id), fb = fh && Layout.bounds(fh), fm = 16 / App.zoom;
    if (fb && p.x >= fb.x - fm && p.x <= fb.x + fb.w + fm && p.y >= fb.y - fm && p.y <= fb.y + fb.h + fm) { drag.home = fg.id; if (!e.shiftKey) App.select([]); }
    else if (!e.shiftKey) { if (App.focusGroup) { App.focusGroup = null; App.render(); } App.select([]); }
  }

  function onPointerMove(e) {
    suppressSnap = e.metaKey || e.ctrlKey;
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
    switch (drag.kind) {
      case 'pan': {
        const sc = $('#scroller');
        sc.scrollLeft = drag.sl - (e.clientX - drag.sx);
        sc.scrollTop = drag.st - (e.clientY - drag.sy);
        break;
      }
      case 'create': {
        if (!App.writableLayer()) break;
        drag.moved = true;
        let { x: x1, y: y1 } = snapPt(p);
        if (e.shiftKey) { const s = Math.max(Math.abs(x1 - drag.x0), Math.abs(y1 - drag.y0)); x1 = drag.x0 + Math.sign(x1 - drag.x0 || 1) * s; y1 = drag.y0 + Math.sign(y1 - drag.y0 || 1) * s; }
        drag.x1 = x1; drag.y1 = y1;
        const cx=drag.x0,cy=drag.y0;
        let x=e.altKey?cx-Math.abs(x1-cx):Math.min(cx,x1),y=e.altKey?cy-Math.abs(y1-cy):Math.min(cy,y1),w=Math.abs(x1-cx)*(e.altKey?2:1),h=Math.abs(y1-cy)*(e.altKey?2:1);
        if(App.smartGuidesOn&&!suppressSnap){const guides=smartSnap({x,y,w,h},new Set());App.smartGuides=guides.lines;if(!e.altKey){x=guides.x;y=guides.y;}}
        drag.box={x,y,w,h};App.previewBox=drag.box;
        const ghost = App.makeShape(x, y, Math.max(w, 1), Math.max(h, 1));
        ghost.id = 'ghost';
        App.ghost = `<rect class="creation-preview" x="${x}" y="${y}" width="${w}" height="${h}" fill="rgba(56,112,210,.03)" stroke="#397bd4" stroke-width="${1/App.zoom}" stroke-dasharray="${4/App.zoom} ${3/App.zoom}"/>` + sizeBadge(x+w,y+h,w,h);
        App.renderOverlay();
        break;
      }
      case 'newline': {
        if (!App.writableLayer()) break;
        drag.moved = true;
        if (e.shiftKey || (e.altKey && !drag.hub)) { // a branch dragged out of a multipart centre with ⌥ attaches as usual
          // Shift: straight from the start (0°, 45°, 90°…); Option: onto the nearest outline or line; Shift+Option: both,
          // where the straight direction crosses an outline or a line. The end stays free (not attached).
          const ex = drag.from ? [drag.from] : [];
          let q = { x: snap(p.x), y: snap(p.y) };
          App.hoverMagnet = null; App.hoverTarget = null;
          if (e.shiftKey) {
            const c = App.constrainFrom(drag.start, p); q = c.q;
            const sn = e.altKey && App.rayOutlineSnap(drag.start, c.u, p, ex);
            if (sn) { q = sn.p; App.hoverTarget = sn.id; }
          } else {
            const sn = App.outlineSnap(p, ex);
            if (sn) { q = { x: sn.p.x, y: sn.p.y }; App.hoverTarget = sn.id; }
          }
          drag.end = q; drag.to = null; drag.toMagnet = null;
        } else {
        let m = App.magnetAt(p), t = m ? App.find(m.id) : shapeAtPoint(e);
        // a Script: an error rule refuses the attachment, and says why beside the cursor
        const refused = t && drag.from && t.type !== 'line' ? App.scriptBlocks(drag.from, t.id) : '';
        App.ruleTip(refused ? e : null, refused);
        if (refused) { m = null; t = null; }
        App.hoverTarget = t ? t.id : App.lineNear(p)?.id || null; App.hoverMagnet = m ? { id: m.id, magnet: m.magnet } : null;
        drag.end = m ? { x: m.p.x, y: m.p.y } : t ? M.center(t) : snapPt(p);
        drag.to = t ? t.id : null; drag.toMagnet = m ? m.magnet : null;
        }
        const ln = App.makeLine({ ...drag.start }, { ...drag.end }, drag.from, drag.to);
        ln.id = 'ghostline'; ln.fromMagnet = drag.fromMagnet; ln.toMagnet = drag.toMagnet;
        App.ghost = R.lineSVG(ln, { find: App.find, zoom: App.zoom, pfx: 'g' }) + lineBadge(lineRoute(ln, drag.start, drag.end));
        App.renderOverlay();
        break;
      }
      case 'label': {
        if(!drag.moved){if(Math.hypot(p.x-drag.p0.x,p.y-drag.p0.y)*App.zoom<3)return;App.checkpoint();drag.moved=true;}
        const cursor={x:p.x+drag.grab.x,y:p.y+drag.grab.y};
        // leader: the label is free on the sheet; pinned: the offset from the anchor, in the line's own frame
        if(drag.mode==='leader'){drag.o.labelAt={x:cursor.x,y:cursor.y};App.render();break;}
        if(drag.mode==='pinned'){const A=R.labelAnchor(drag.o,App.find),dx=cursor.x-A.x,dy=cursor.y-A.y,ux=Math.cos(A.a),uy=Math.sin(A.a);drag.o.labelOffset={t:dx*ux+dy*uy,n:dx*uy-dy*ux};App.render();break;}
        const route=drag.mode==='path'?R.labelTrack(drag.o,App.find).points:M.routePoints(drag.o,App.find);let length=0,best=Infinity,position=0,total=0;
        for(let i=1;i<route.length;i++)total+=Math.hypot(route[i].x-route[i-1].x,route[i].y-route[i-1].y);
        for(let i=1;i<route.length;i++){
          const a=route[i-1],b=route[i],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);if(!len)continue;
          const t=Math.max(0,Math.min(1,((cursor.x-a.x)*dx+(cursor.y-a.y)*dy)/(len*len))),d=Math.hypot(cursor.x-a.x-t*dx,cursor.y-a.y-t*dy);
          if(d<best){best=d;position=(length+t*len)/(total||1);}length+=len;
        }
        drag.o.labelPosition=position;App.render();break;
      }
      case 'move': {
        if (!drag.objs.length) return;
        if (!drag.moved) {
          if (Math.hypot(p.x - drag.p0.x, p.y - drag.p0.y) * App.zoom < 3) return;
          drag.moved = true;
          App.checkpoint();
          if (drag.dup) {
            const snap = App.snapshotGroups(drag.objs), copies = App.cloneObjects(snap.objs, 0, snap.groups);
            copies.forEach(c => App.addObject(c, App.layerOf(drag.objs[0].id)));
            drag.origIds = drag.objs.map(o => o.id);
            drag.objs = copies; App.selection = copies.map(c => c.id);
          }
          drag.start = drag.objs.map(o => o.type === 'line' ? null : { x: o.x, y: o.y }); delete drag.squares;
          drag.bb0 = M.bbox(drag.objs, App.find);drag.applied={x:0,y:0};
        }
        let dx = p.x - drag.p0.x, dy = p.y - drag.p0.y;
        // Shift with broken lines attached (free drawing): the place nearest the pointer where the segment from the
        // shape to the line's first vertex is horizontal or vertical (one per axis with two lines); else along an axis
        const square = e.shiftKey ? App.squareEnds(drag, dx, dy) : null;
        if (square) { dx = square.x; dy = square.y; }
        else if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
        // target position of selection bbox, then snap
        const bb = drag.bb0;
        let nx = bb.x + dx, ny = bb.y + dy;
        App.smartGuides = null;
        if (square) {} // already exact
        else if (App.canvas().grid.snap) { nx = snap(nx); ny = snap(ny); }
        else if (App.smartGuidesOn && !e.metaKey) {
          const sg = smartSnap({ x: nx, y: ny, w: bb.w, h: bb.h }, new Set(drag.objs.map(o => o.id)));
          nx = sg.x; ny = sg.y; App.smartGuides = sg.lines;
        }
        if (!suppressSnap && !square) { const gs = App.guideSnapBox({ x: nx, y: ny, w: bb.w, h: bb.h }); if (gs) { nx += gs.dx; ny += gs.dy; App.smartGuides = null; } }
        if (e.shiftKey && !square) { if (dy === 0) ny = bb.y; else nx = bb.x; }
        const desired={x:nx-bb.x,y:ny-bb.y};
        // free orthogonal graph: shapes move in grid steps, the lines are routed again at every step
        if (drag.orthoG === undefined) { const ls = drag.objs.map(o => App.autoLayer(o)).filter(l => l && Layout.config(l).type === 'orthogonal'); drag.orthoG = ls.length ? Math.max(1, +Layout.config(ls[0]).grid || 10) : 0; }
        if (drag.orthoG) { desired.x = Math.round(desired.x / drag.orthoG) * drag.orthoG; desired.y = Math.round(desired.y / drag.orthoG) * drag.orthoG; }
        App.moveObjects(drag.objs,desired.x-drag.applied.x,desired.y-drag.applied.y);
        drag.applied=desired;
        if (drag.orthoG) { App._freezeCanvas = true; App.runLayerLayouts(); App.render(); }
        else App.renderTranslation(drag.objs);
        // one free shape over a node of a tree: it will become its child
        if (drag.objs.length === 1 && !drag.dup) {
          const t = App.freeDropTarget(drag.objs[0], p), had = !!drag.adopt; drag.adopt = t;
          if (t) {
            const z = App.zoom, n = t.node, word = tr('layout.dropChild').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
            App.ghost = `<rect x="${n.x - 4 / z}" y="${n.y - 4 / z}" width="${n.w + 8 / z}" height="${n.h + 8 / z}" rx="${4 / z}" fill="none" stroke="#7a4dd8" stroke-width="${2.5 / z}" pointer-events="none"/><text x="${n.x + n.w / 2}" y="${n.y - 9 / z}" text-anchor="middle" font-size="${11 / z}" font-family="-apple-system, Helvetica, sans-serif" fill="#7a4dd8" pointer-events="none">${word}</text>`;
            App.renderOverlay();
          } else if (had) { App.ghost = ''; App.renderOverlay(); }
        }
        break;
      }
      case 'multi-resize': {
        drag.moved=true;const b=drag.box,h=drag.h;
        let x1=b.x,y1=b.y,x2=b.x+b.w,y2=b.y+b.h,dx=p.x-drag.p0.x,dy=p.y-drag.p0.y;
        if(h.includes('w'))x1+=dx;if(h.includes('e'))x2+=dx;if(h.includes('n'))y1+=dy;if(h.includes('s'))y2+=dy;
        if(e.altKey){if(h.includes('w'))x2-=dx;if(h.includes('e'))x1-=dx;if(h.includes('n'))y2-=dy;if(h.includes('s'))y1-=dy;}
        let w=Math.max(1,x2-x1),hh=Math.max(1,y2-y1);
        if(e.shiftKey){const ar=b.w/b.h;if(w/hh>ar)hh=w/ar;else w=hh*ar;if(h.includes('w'))x1=x2-w;if(h.includes('n'))y1=y2-hh;}
        const sx=w/(b.w||1),sy=hh/(b.h||1);
        drag.objs.forEach((o,i)=>{const old=drag.originals[i];if(App.isLocked(o))return;
          if(o.type==='line'){o.points=old.points.map(pt=>{const q={...M.clone(pt),x:x1+(pt.x-b.x)*sx,y:y1+(pt.y-b.y)*sy};if(q.h){q.h.ix*=sx;q.h.ox*=sx;q.h.iy*=sy;q.h.oy*=sy;}return q;});}
          else{o.x=x1+(old.x-b.x)*sx;o.y=y1+(old.y-b.y)*sy;o.w=old.w*sx;o.h=old.h*sy;}
        });
        App.previewBox={x:x1,y:y1,w,h:hh};App.ghost=sizeBadge(x1+w,y1+hh,w,hh);App.render();break;
      }
      case 'vertex': {
        const o = drag.o;
        if (!drag.converted) { App.ensureCustom(o); drag.converted = true; }
        drag.moved = true;
        const q = suppressSnap ? p : snapPt(p);
        const pts = App.pointRings(o)[drag.ring].pts, l = App.pageToShape(o, q);
        pts[drag.index] = { ...pts[drag.index], x: l.x, y: l.y };
        App.setRingPoints(o, drag.ring, pts);
        App.render();
        break;
      }
      case 'resize': {
        drag.moved = true;
        resizeTo(drag, p, e);
        App.render();
        break;
      }
      case 'rotate': {
        drag.moved = true;
        const a = Math.atan2(p.y - drag.c.y, p.x - drag.c.x);
        let r = drag.r0 + (a - drag.a0) * 180 / Math.PI;
        if (e.shiftKey) r = Math.round(r / 15) * 15;
        r = Math.round(((r % 360) + 360) % 360 * 10) / 10;
        drag.o.rotation = r === 360 ? 0 : r;
        App.ghost = angleBadge(p, drag.o.rotation);
        App.render();
        break;
      }
      case 'point': {
        drag.moved = true;
        const o = drag.o, last = o.points.length - 1;
        const isEnd = drag.index === 0 || drag.index === last;
        let q = snapPt(p);
        const key = drag.index === 0 ? 'from' : 'to';
        if (isEnd && !App.autoLayer(o)) delete o[key + 'Port']; // an imported fixed end point: moving the end frees it
        if (e.shiftKey || (e.altKey && !drag.pulled)) {
          // Shift: the segment to the neighbouring point stays straight (0°, 45°, 90°…); Option: onto the nearest
          // shape outline or line, as a free point. Either way the end is not attached.
          if (isEnd) { o[key] = null; delete o[key + 'Magnet']; }
          App.hoverMagnet = null; App.hoverTarget = null;
          if (e.shiftKey) {
            const nb = M.lineGeometry(o, App.find).P[drag.index === 0 ? 1 : drag.index - 1];
            const c = App.constrainFrom(nb, p); q = c.q;
            // Shift+Option: straight, and onto the outline or line that the straight direction crosses
            const sn = e.altKey && !drag.pulled && App.rayOutlineSnap(nb, c.u, p, [o.id]);
            if (sn) { q = sn.p; App.hoverTarget = sn.id; }
          } else {
            const sn = App.outlineSnap(p, [o.id]);
            if (sn) { q = { x: sn.p.x, y: sn.p.y }; App.hoverTarget = sn.id; }
          }
        } else if (isEnd) {
          const m = App.magnetAt(p, [o.id]), t = m ? App.find(m.id) : shapeAtPoint(e);
          App.hoverTarget = t ? t.id : App.lineNear(p, [o.id])?.id || null; App.hoverMagnet = m ? { id: m.id, magnet: m.magnet } : null;
          o[key] = t ? t.id : null;
          if (m && m.magnet != null) o[key + 'Magnet'] = m.magnet; else delete o[key + 'Magnet'];
          if (m) q = { x: m.p.x, y: m.p.y };
        }
        const pt = o.points[drag.index];
        pt.x = q.x; pt.y = q.y;
        { // length and angle of the segment being dragged, like the size of a shape
          const P = M.lineGeometry(o, App.find).P, i = Math.min(drag.index, P.length - 1), nb = P[i === 0 ? 1 : i - 1];
          App.ghost = nb ? lineBadge([nb, P[i]]) : '';
        }
        App.render();
        break;
      }
      case 'bz': {
        drag.moved = true;
        const o = drag.o, i = drag.index;
        const P = M.lineGeometry(o, App.find).P[i];
        const h = o.points[i].h || (o.points[i].h = { ix: 0, iy: 0, ox: 0, oy: 0 });
        const dx = p.x - P.x, dy = p.y - P.y;
        const [mx, my, ox, oy] = drag.side === 'out' ? ['ox', 'oy', 'ix', 'iy'] : ['ix', 'iy', 'ox', 'oy'];
        h[mx] = dx; h[my] = dy;
        if (e.altKey) o.points[i].corner = true; // Option breaks the tangent
        else if (!o.points[i].corner) { // smooth point: opposite handle stays collinear, keeps its length
          const len = Math.hypot(h[ox], h[oy]) || Math.hypot(dx, dy), l = Math.hypot(dx, dy) || 1;
          h[ox] = -dx / l * len; h[oy] = -dy / l * len;
        }
        App.render();
        break;
      }
      case 'pull': {
        drag.moved = true;
        const o = drag.o, i = drag.index;
        const P = M.lineGeometry(o, App.find).P[i];
        const dx = p.x - P.x, dy = p.y - P.y;
        o.points[i].h = { ix: -dx, iy: -dy, ox: dx, oy: dy };
        o.points[i].corner = false;
        App.render();
        break;
      }
      case 'guide': {
        const g = App.canvas().guides[drag.index]; if (!g) break;
        if (!drag.moved && Math.hypot(p.x - drag.p0.x, p.y - drag.p0.y) * App.zoom < 2) break;
        drag.moved = true;
        let a = { x: drag.a0.x + p.x - drag.p0.x, y: drag.a0.y + p.y - drag.p0.y };
        if (g.axis) a = { x: snap(a.x), y: snap(a.y) };
        App.setGuide(g, a, App.guideAngle(g));
        drag.overRuler = !!g.axis && isOverRuler(e, g.axis);
        App.showGuideBar(); App.renderOverlay();
        break;
      }
      case 'layout-move': case 'layout-resize': {
        const dx = p.x - drag.p0.x, dy = p.y - drag.p0.y;
        if (!drag.moved && Math.hypot(dx, dy) * App.zoom < 3) break;
        drag.moved = true;
        const L = drag.layer.layout; App._freezeCanvas = true;
        if (drag.kind === 'layout-move') {
          // the whole diagram snaps like a shape: grid, smart guides on the other objects, ruler guides (⌘ disables)
          const bb = drag.box; let nx = bb.x + dx, ny = bb.y + dy;
          if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) ny = bb.y; else nx = bb.x; }
          App.smartGuides = null;
          if (App.canvas().grid.snap) { nx = snap(nx); ny = snap(ny); }
          else if (App.smartGuidesOn && !suppressSnap) {
            const sg = smartSnap({ x: nx, y: ny, w: bb.w, h: bb.h }, new Set(drag.layer.objects.map(o => o.id)));
            nx = sg.x; ny = sg.y; App.smartGuides = sg.lines;
          }
          if (!suppressSnap) { const gs = App.guideSnapBox({ x: nx, y: ny, w: bb.w, h: bb.h }); if (gs) { nx += gs.dx; ny += gs.dy; App.smartGuides = null; } }
          if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) ny = bb.y; else nx = bb.x; }
          if (L.type === 'orthogonal') { // positions are the user's: everything shifts, in grid steps
            const gs = L.type === 'orthogonal' ? Math.max(1, +L.grid || 10) : 1, ax = Math.round((nx - bb.x) / gs) * gs, ay = Math.round((ny - bb.y) / gs) * gs, ddx = ax - (drag.applied?.x || 0), ddy = ay - (drag.applied?.y || 0);
            drag.layer.objects.forEach(o => { if (o.type !== 'line') { o.x += ddx; o.y += ddy; } });
            if (L.center) L.center = { x: L.center.x + ddx, y: L.center.y + ddy };
            drag.applied = { x: ax, y: ay };
          } else L.origin = { x: Math.round(drag.origin.x + nx - bb.x), y: Math.round(drag.origin.y + ny - bb.y) };
          App.changed();
        }
        else {
          // plain: only the distances change (the arrows get longer); with ⌥ the nodes scale too
          const b = drag.box, w = Math.max(20, b.w + dx), h = Math.max(20, b.h + dy);
          drag.last = { clientX: e.clientX, clientY: e.clientY };
          drag.sizes.forEach(([n, w0, h0, x0, y0]) => { n.w = w0; n.h = h0; if (L.type !== 'swimlane') { n.x = x0; n.y = y0; } }); // swimlane nodes keep their place in the lane
          drag.laneSizes.forEach(([h, v]) => { if (v == null) delete h.layoutLaneSize; else h.layoutLaneSize = v; });
          for (const [k, v] of Object.entries(drag.seps)) if (v != null) L[k] = v;
          if (e.altKey) {
            const sx = w / b.w, sy = h / b.h, vert = L.direction === 'TB' || L.direction === 'BT';
            drag.sizes.forEach(([n, w0, h0]) => { n.w = Math.max(4, Math.round(w0 * sx)); n.h = Math.max(4, Math.round(h0 * sy)); });
            if (L.type === 'radial') L.radius = Math.max(10, Math.round(drag.seps.radius * (sx + sy) / 2));
            else if (L.type === 'orthogonal') Layout.fit(drag.layer, w, h);
            else if (L.type === 'swimlane') { const sv = L.orient !== 'horizontal'; L.laneSize = Math.max(20, Math.round(drag.seps.laneSize * (sv ? sx : sy))); L.length = Math.max(20, Math.round(drag.seps.length * (sv ? sy : sx))); drag.laneSizes.forEach(([h, v]) => { if (v) h.layoutLaneSize = Math.max(20, Math.round(v * (sv ? sx : sy))); }); }
            else { L.rankSep = Math.max(0, Math.round(drag.seps.rankSep * (vert ? sy : sx))); L.nodeSep = Math.max(0, Math.round(drag.seps.nodeSep * (vert ? sx : sy))); }
          } else Layout.fit(drag.layer, w, h);
          App.changed();
        }
        break;
      }
      case 'layout-seg': {
        const v = Math.round((drag.horiz ? p.y : p.x) / drag.grid) * drag.grid, o = drag.o;
        if (o.layoutSegs?.[drag.k] === v) break;
        drag.moved = true; o.layoutSegs = { ...(o.layoutSegs || {}), [drag.k]: v };
        App._freezeCanvas = true; App.changed();
        break;
      }
      case 'layout-lane': { // swimlane: the node follows the pointer, kept inside the lane its centre is in
        const o = drag.o, dx = p.x - drag.p0.x, dy = p.y - drag.p0.y, z = App.zoom;
        if (!drag.moved && Math.hypot(dx, dy) * z < 3) break;
        drag.moved = true;
        let nx = drag.start.x + dx, ny = drag.start.y + dy;
        if (App.canvas().grid.snap && !suppressSnap) { nx = snap(nx); ny = snap(ny); }
        const G0 = Layout.lanes(drag.layer), vert = G0.vert;
        App.smartGuides = null;
        if (!suppressSnap) { // along the flow: in line with the other nodes (start, centre, end), so messages come out straight
          const mine = vert ? [ny, ny + o.h / 2, ny + o.h] : [nx, nx + o.w / 2, nx + o.w], reach = 6 / z; let best = null;
          Layout.graph(drag.layer).nodes.forEach(n => { if (n === o || Layout.isHeader(n)) return;
            const theirs = vert ? [n.y, n.y + n.h / 2, n.y + n.h] : [n.x, n.x + n.w / 2, n.x + n.w];
            mine.forEach((m, i) => { const d = theirs[i] - m; if (Math.abs(d) < reach && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, at: theirs[i] }; }); });
          if (best) { if (vert) ny += best.d; else nx += best.d; const b = G0.bounds; App.smartGuides = [vert ? { x1: b.x, y1: best.at, x2: b.x + b.w, y2: best.at } : { x1: best.at, y1: b.y, x2: best.at, y2: b.y + b.h }]; }
        }
        o.x = Math.round(nx); o.y = Math.round(ny);
        App._freezeCanvas = true; App.changed();
        const G1 = Layout.lanes(drag.layer), ln = G1 && G1.lanes.find(l => l.id === o.layoutLaneId);
        if (ln) {
          const b = ln.body, name = String(ln.header.text || 'Corsia').split('\n')[0].replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
          App.ghost = `<rect class="lane-target" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="rgba(122,77,216,.06)" stroke="#7a4dd8" stroke-width="${2 / z}" pointer-events="none"/>` +
            (o.layoutLaneId !== drag.lane0 ? `<text class="lane-target-label" x="${o.x + o.w / 2}" y="${o.y - 8 / z}" text-anchor="middle" font-size="${11 / z}" font-family="Helvetica, Arial, sans-serif" fill="#7a4dd8">→ ${name}</text>` : '');
        } else App.ghost = '';
        App.renderOverlay();
        break;
      }
      case 'layout-lane-order': { // swimlane: the header slides across; a bar shows where its lane (with its nodes) will go
        const o = drag.o, dx = p.x - drag.p0.x, dy = p.y - drag.p0.y, z = App.zoom;
        if (!drag.moved && Math.hypot(dx, dy) * z < 4) break;
        drag.moved = true;
        const G = Layout.lanes(drag.layer), vert = G.vert, box = (h) => M.bbox([h], App.find), at = vert ? p.x : p.y;
        const others = Layout.laneSiblings(drag.layer, o).filter(h => h !== o);
        let i = others.findIndex(h => { const b = box(h); return at < (vert ? b.x + b.w / 2 : b.y + b.h / 2); }); if (i < 0) i = others.length;
        drag.others = others; drag.index = i;
        const ob = box(o), ref = others[i] ? box(others[i]) : others[i - 1] ? box(others[i - 1]) : ob, b = G.bounds;
        const pos = others[i] ? (vert ? ref.x : ref.y) : (vert ? ref.x + ref.w : ref.y + ref.h);
        App.ghost = `<rect x="${ob.x + (vert ? dx : 0)}" y="${ob.y + (vert ? 0 : dy)}" width="${ob.w}" height="${ob.h}" fill="rgba(122,77,216,.12)" stroke="#7a4dd8" stroke-width="${1 / z}" stroke-dasharray="${4 / z} ${3 / z}" pointer-events="none"/>` +
          (vert ? `<line class="lane-insert" x1="${pos}" y1="${b.y}" x2="${pos}" y2="${b.y + b.h}" stroke="#7a4dd8" stroke-width="${3 / z}" pointer-events="none"/>` : `<line class="lane-insert" x1="${b.x}" y1="${pos}" x2="${b.x + b.w}" y2="${pos}" stroke="#7a4dd8" stroke-width="${3 / z}" pointer-events="none"/>`);
        App.renderOverlay();
        break;
      }
      case 'layout-reparent': {
        const o = drag.o, dx = p.x - drag.p0.x, dy = p.y - drag.p0.y;
        if (!drag.moved && Math.hypot(dx, dy) * App.zoom < 4) break;
        drag.moved = true;
        const t = App.layoutDropTarget(o, p), z = App.zoom; drag.target = t; drag.last = { clientX: e.clientX, clientY: e.clientY };
        const no = t ? App.layoutDropBlock(o, t, e.altKey) : ''; drag.blocked = no;
        const word = String(no || tr(e.altKey ? 'layout.dropSibling' : 'layout.dropChild')).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), mark = no ? '#e5484d' : '#7a4dd8';
        App.ghost = `<rect x="${o.x + dx}" y="${o.y + dy}" width="${o.w}" height="${o.h}" fill="rgba(122,77,216,.08)" stroke="#7a4dd8" stroke-width="${1 / z}" stroke-dasharray="${4 / z} ${3 / z}" pointer-events="none"/>` +
          (t ? `<rect x="${t.x - 4 / z}" y="${t.y - 4 / z}" width="${t.w + 8 / z}" height="${t.h + 8 / z}" rx="${4 / z}" fill="none" stroke="${mark}" stroke-width="${2.5 / z}" pointer-events="none"/><text x="${t.x + t.w / 2}" y="${t.y - 9 / z}" text-anchor="middle" font-size="${11 / z}" font-family="Helvetica, Arial, sans-serif" fill="${mark}">${word}</text>` : '');
        App.renderOverlay();
        break;
      }
      case 'label-anchor': {
        // the anchor slides along the line; it snaps to the vertices, the ends and the middle
        drag.moved = true;
        const o = drag.o, t = R.labelTrack(o, App.find); if (!t) break;
        let best = null;
        for (let i = 1; i < t.points.length; i++) {
          const a = t.points[i - 1], b = t.points[i], dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1;
          const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)), d = Math.hypot(a.x + dx * k - p.x, a.y + dy * k - p.y);
          if (!best || d < best.d) best = { d, s: a.s + (b.s - a.s) * k };
        }
        let s = best.s; const reach = 8 / App.zoom, stops = [0, t.length / 2, t.length];
        M.routePoints(o, App.find).forEach(v => { const q = t.points.reduce((m, x) => { const d = Math.hypot(x.x - v.x, x.y - v.y); return d < m.d ? { d, s: x.s } : m; }, { d: Infinity, s: 0 }); if (q.d < 1) stops.push(q.s); });
        for (const st of stops) if (Math.abs(st - s) < reach) { s = st; break; }
        o.labelPosition = t.length ? s / t.length : .5;
        App.render();
        break;
      }
      case 'guide-rotate': {
        const g = App.canvas().guides[drag.index]; if (!g) break;
        drag.moved = true;
        const c = drag.c || (drag.c = App.guideAnchor(g));
        let ang = Math.atan2(p.y - c.y, p.x - c.x) * 180 / Math.PI;
        ang = e.shiftKey ? Math.round(ang / 15) * 15 : Math.round(ang * 10) / 10;
        App.setGuide(g, c, ang);
        App.ghost = angleBadge(p, App.guideAngle(g));
        App.showGuideBar(); App.renderOverlay();
        break;
      }
      case 'guide-new': {
        const a = drag.p0;
        if (drag.index == null) {
          if (Math.hypot(p.x - a.x, p.y - a.y) * App.zoom < 5) break;
          App.checkpoint(); App.canvas().guides.push({}); drag.index = App.canvas().guides.length - 1;
        }
        drag.moved = true;
        let ang = Math.atan2(p.y - a.y, p.x - a.x) * 180 / Math.PI;
        ang = e.shiftKey ? Math.round(ang / 15) * 15 : Math.round(ang * 10) / 10;
        App.setGuide(App.canvas().guides[drag.index], a, ang);
        App.selGuide = drag.index; App.showGuideBar(); App.renderOverlay();
        break;
      }
      case 'newguide': {
        drag.g.pos = drag.g.axis === 'h' ? p.y : p.x;
        App.renderOverlay();
        break;
      }
      case 'marquee': {
        App.marquee.x2 = p.x; App.marquee.y2 = p.y;
        const m = App.marquee;
        const r = { x: Math.min(m.x1, m.x2), y: Math.min(m.y1, m.y2), w: Math.abs(m.x2 - m.x1), h: Math.abs(m.y2 - m.y1) };
        const hits = App.canvas().layers.filter(l => l.visible && !l.locked).flatMap(l => l.objects).filter(o => !o.layoutHidden).filter(o => {
          const b = M.bbox([o], App.find);
          return b && b.x < r.x + r.w && b.x + b.w > r.x && b.y < r.y + r.h && b.y + b.h > r.y;
        }).map(o => o.id);
        App.selection = [...new Set([...drag.base, ...hits])];
        App.renderOverlay();
        break;
      }
    }
  }

  function onPointerUp(e) {
    if (!drag) return;
    const d = drag; drag = null;
    const p = App.toPage(e);
    App.hoverTarget = null; App.hoverMagnet = null; App.smartGuides = null; App.ghost = ''; App.previewBox=null; App.ruleTip(null);
    document.body.classList.remove('panning');
    switch (d.kind) {
      case 'create': {
        if (!App.writableLayer()) { App.renderOverlay(); break; }
        let {x,y,w,h}=d.box||{x:Math.min(d.x0,d.x1),y:Math.min(d.y0,d.y1),w:Math.abs(d.x1-d.x0),h:Math.abs(d.y1-d.y0)};
        const cs = d.computed && window.Computed ? Computed.create('template') : null;
        if (!d.moved || w < 3 || h < 3) { const s = cs || App.styles.shape; w = s.w; h = s.h; x = d.x0 - w / 2; y = d.y0 - h / 2; }
        App.checkpoint();
        // the Computed tool: a Computed shape with the empty template, then the script editor
        const o = App.addObject(cs ? Object.assign(App.makeShape(x, y, w, h), cs, { w, h }) : App.makeShape(x, y, w, h));
        App.selection = [o.id];
        App.changed();
        App.toolDone();
        if (cs && window.ScriptEditor) ScriptEditor.open(o);
        break;
      }
      case 'newline': {
        if (!App.writableLayer()) { App.renderOverlay(); break; }
        if (!d.moved || (!(d.from&&d.from===d.to)&&Math.hypot(d.end.x - d.start.x, d.end.y - d.start.y) < 4)) { App.renderOverlay(); break; }
        App.checkpoint();
        const hub = d.hub && App.find(d.hub);
        const made = hub ? App.makeBranch(hub, d.to && App.find(d.to), { ...d.end }) : App.makeLine({ ...d.start }, { ...d.end }, d.from, d.to);
        if (d.from && d.fromMagnet != null) made.fromMagnet = d.fromMagnet;
        if (d.to && d.toMagnet != null) made.toMagnet = d.toMagnet;
        const ln = App.addObject(made);
        // a message of a sequence diagram (between two activations): it points to where it goes
        const dg = App.diagramOf(ln), A = ln.from && App.find(ln.from), B = ln.to && App.find(ln.to);
        if (dg && dg.layout.kind === 'sequence' && A && B && !A.layoutLane && !B.layoutLane && (!ln.head || ln.head === 'none')) ln.head = 'filledArrow';
        App.selection = [ln.id];
        App.changed();
        App.toolDone();
        break;
      }
      case 'label':
      case 'move':
        if (d.kind === 'move') App._freezeCanvas = false;
        // falls through
      case 'multi-resize':
      case 'vertex':
      case 'resize':
      case 'rotate':
      case 'point':
      case 'bz':
      case 'pull':
        if(d.kind==='point'&&d.moved)App.ensureSelfLoop(d.o);
        if (d.kind === 'move' && d.adopt) { App.ghost = ''; if (d.moved) App.adoptChild(d.objs[0], d.adopt.host, d.adopt.node); }
        if (d.moved || d.inserted) App.changed(); else { if (!['move','label'].includes(d.kind)) M.History.undo.pop(); App.renderOverlay(); }
        if (d.kind === 'move' && !d.moved && d.focusOn) App.enterFocus(d.focusOn.unit, d.focusOn.o);
        if (d.kind === 'move' && d.moved && d.dup && d.origIds && (d.multi || (e.shiftKey && e.altKey))) App.openGridCopy(d.origIds, d.objs.map(o => o.id), d.applied.x, d.applied.y);
        break;
      case 'label-anchor':
        if (d.moved) App.changed(); else { M.History.undo.pop(); App.renderOverlay(); }
        break;
      case 'layout-move': case 'layout-resize':
        App._freezeCanvas = false;
        if (d.moved) App.changed(); else { M.History.undo.pop(); if (d.focusOn) App.enterFocus(d.focusOn.unit, d.focusOn.o); else if (d.home && App.focusGroup === d.home) App.exitFocus(true); else App.renderOverlay(); }
        break;
      case 'layout-seg':
        App._freezeCanvas = false;
        if (d.moved) App.changed(); else { M.History.undo.pop(); App.renderOverlay(); }
        break;
      case 'layout-lane':
        App._freezeCanvas = false; App.ghost = ''; App.smartGuides = null;
        if (d.moved) App.changed(); else { M.History.undo.pop(); App.renderOverlay(); }
        break;
      case 'layout-lane-order': {
        App.ghost = '';
        const sibs = Layout.laneSiblings(d.layer, d.o), list = d.moved && d.others ? d.others.slice() : null;
        if (list) list.splice(d.index, 0, d.o);
        if (list && list.some((h, i) => h !== sibs[i])) { list.forEach((h, i) => { h.layoutOrder = i; }); App.changed(); }
        else { M.History.undo.pop(); App.renderOverlay(); }
        break;
      }
      case 'layout-reparent':
        if (!d.moved || !d.target || !App.layoutReparent(d.o, d.target, e.altKey)) { App.ghost = ''; App.renderOverlay(); }
        break;
      case 'guide':
      case 'guide-rotate':
      case 'guide-new':
        App.ghost = '';
        if (d.kind === 'guide-new' && !d.moved) { App.selectGuide(null); break; }
        if (!d.moved) { if (d.kind !== 'guide-new') M.History.undo.pop(); App.renderOverlay(); break; }
        if (d.overRuler) { App.canvas().guides.splice(d.index, 1); App.selGuide = null; }
        App.showGuideBar(); App.changed();
        break;
      case 'newguide':
        if (isOverRuler(e, d.g.axis)) App.canvas().guides.pop();
        App.changed();
        break;
      case 'marquee': {
        const m = App.marquee; App.marquee = null;
        if (d.home && App.focusGroup === d.home && m && Math.hypot(m.x2 - m.x1, m.y2 - m.y1) * App.zoom < 4) { App.exitFocus(true); break; }
        App.select(App.selection);
        break;
      }
      default:
        App.renderOverlay();
    }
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

  function resizeTo(d, p, e) {
    const o = d.o, s = d.orig, h = d.h;
    const theta = o.rotation || 0;
    const c0 = { x: s.x + s.w / 2, y: s.y + s.h / 2 };
    let x1 = s.x, y1 = s.y, x2 = s.x + s.w, y2 = s.y + s.h;
    const lp = theta ? rot(p, c0, -theta) : p;
    const start=theta?rot(d.p0,c0,-theta):d.p0;
    const rx=lp.x-(h.includes('w')?start.x-s.x:h.includes('e')?start.x-s.x-s.w:0), ry=lp.y-(h.includes('n')?start.y-s.y:h.includes('s')?start.y-s.y-s.h:0);
    let px=snap(rx), py=snap(ry);
    if (!theta && !suppressSnap) { // guides attract the dragged corner, or the dragged edge
      const ex=h.includes('w')||h.includes('e'), ey=h.includes('n')||h.includes('s');
      if (ex && ey) { const g = App.guideSnapPoint({ x: rx, y: ry }); if (g) { px = g.x; py = g.y; } }
      else if (ex) { const v = App.guideSnapAxis(rx, 'v'); if (v != null) px = v; }
      else if (ey) { const v = App.guideSnapAxis(ry, 'h'); if (v != null) py = v; }
    }
    if (h.includes('w')) x1 = px; if (h.includes('e')) x2 = px;
    if (h.includes('n')) y1 = py; if (h.includes('s')) y2 = py;
    if (e.altKey) { // from centre
      const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
      if (h.includes('w')) x2 = 2 * cx - x1; if (h.includes('e')) x1 = 2 * cx - x2;
      if (h.includes('n')) y2 = 2 * cy - y1; if (h.includes('s')) y1 = 2 * cy - y2;
    }
    let w = x2 - x1, hh = y2 - y1;
    if (e.shiftKey || o.keepAspect) {
      const ar = s.w / s.h;
      if (h === 'n' || h === 's') w = hh * ar;
      else if (h === 'e' || h === 'w') hh = w / ar;
      else if (Math.abs(w) / ar > Math.abs(hh)) hh = Math.sign(hh || 1) * Math.abs(w) / ar; else w = Math.sign(w || 1) * Math.abs(hh) * ar;
      if (h.includes('w')) x1 = x2 - w; else x2 = x1 + w;
      if (h.includes('n')) y1 = y2 - hh; else y2 = y1 + hh;
      if (h === 'n' || h === 's') { x1 = s.x + s.w / 2 - w / 2; }
      if (h === 'e' || h === 'w') { y1 = s.y + s.h / 2 - hh / 2; }
    }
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
  function smartSnap(b, exclude) {
    const T = 5 / App.zoom;
    const others = App.allObjects().filter(o => o.type !== 'line' && !exclude.has(o.id));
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
  const altDuringDrag = (e) => { if (e.key === 'Alt' && drag && drag.last && (drag.kind === 'layout-reparent' || drag.kind === 'layout-resize')) onPointerMove({ ...drag.last, altKey: e.type === 'keydown', shiftKey: e.shiftKey, metaKey: e.metaKey, ctrlKey: e.ctrlKey, buttons: 1 }); };
  function onKeyDown(e) {
    altDuringDrag(e);
    if (e.key === 'Meta' || e.key === 'Control') setCmd(true);
    const inField = e.target.closest('input, textarea, select, [contenteditable="true"]');
    if (App.editingId) {
      if (e.altKey && !e.metaKey && !e.ctrlKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && App.kernAtCaret(e.key === 'ArrowRight' ? 1 : -1, e.shiftKey)) { e.preventDefault(); return; }
      if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); App.commitTextEdit(); }
      return;
    }
    // a slider keeps its arrow keys, but ⌘ shortcuts (⌘Z right after dragging it) still reach the app
    if (inField && !(inField.type === 'range' && (e.metaKey || e.ctrlKey))) return;
    // Enter and Space choose a focused list option or open a combobox (e.g. the arrow-head menu), not canvas shortcuts.
    if ((e.key === 'Enter' || e.key === ' ') && !e.metaKey && !e.ctrlKey && e.target.closest('[role="option"], [role="combobox"]')) return;
    if(e.key==='Escape'&&drag?.kind==='create'){drag=null;App.previewBox=null;App.ghost='';App.smartGuides=null;App.select([]);App.setTool('select');e.preventDefault();return;}
    const mod = e.metaKey || e.ctrlKey;
    if (e.key === ' ' && !spaceDown) { spaceDown = true; document.body.classList.add('space-pan'); e.preventDefault(); return; }
    if (App.pen) {
      if (e.key === 'Enter') { App.finishPen(false); return; }
      if (e.key === 'Escape') { App.pen = null; App.ghost = ''; App.renderOverlay(); return; }
    }
    if (window.UI && UI.handleShortcut(e)) { e.preventDefault(); return; }
    if (mod || e.altKey) return;
    if (e.key === 'Escape' && App.gridCopy) { App.cancelGridCopy(); return; }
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
    if (k === 'f') { App.togglePointEdit(); return; } // Editor punti
    if (k === 'g') { App.toggleGuideMode(); return; } // Linee guida
    const t = TOOLS.find(t => t.key === k || t.num === k);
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
      // Pointer capture can retarget the native dblclick to the root SVG.
      const target=e.target===svg?document.elementFromPoint(e.clientX,e.clientY):e.target;
      const o = target&&objAt(target);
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
  App.runAction = runAction;
  App.diagramChild = diagramChild;

  // Kinds that this file still owns (js/kinds.js; phase C6 moves them to their own modules). The order is the one
  // the inspector has always followed: a multipart centre, then a Computed shape (js/computed.js), a UML class, a part
  // of a Script, a UML relation; a part of a Script that is also a multipart centre or a Computed shape is a part first.
  const inScript = (o) => !o.isText && !o.layoutLane && !!App.scriptOf(o);
  // Neither has points of its own to edit: the Point editor would turn a class into a loose outline over its
  // compartments, and the centre of a multipart connection into a blot away from its branches.
  Kinds.trait('hub', { match: o => o.type !== 'line' && !!o.multipart, caps: { pointEdit: false } })
    .trait('uml', { match: o => !!o.uml, caps: { pointEdit: false } })
    .kind('hub', { order: 90, match: o => Kinds.is(o, 'hub') && !(o.ptype && App.scriptOf(o)) })
    .kind('umlclass', { order: 70, match: o => !!o.uml })
    .kind('phub', { order: 60, match: o => Kinds.is(o, 'hub') && inScript(o) })
    .kind('pline', { order: 60, match: o => o.type === 'line' && inScript(o) })
    .kind('pnode', { order: 59, match: o => inScript(o) })
    .kind('umlline', { order: 50, match: o => o.type === 'line' && !!o.umlRel && !!App.classDiagramOf(o) });

  // Commands of the objects whose code lives here until phase C6 (js/commands.js).
  const detach = (which) => () => { const field = which ? 'to' : 'from', lines = App.selectedObjects().filter(o => o.type === 'line' && !App.isLocked(o) && !App.laidOut(o) && o[field]); if (!lines.length) return; App.checkpoint(); for (const line of lines) App.detachEnd(line, which); App.changed(); };
  Commands.define('line.detachFrom', { label: 'line.detachFrom', group: 'edit', run: detach(0) });
  Commands.define('line.detachTo', { label: 'line.detachTo', group: 'edit', run: detach(1) });
  Commands.define('multipart.addBranch', { label: 'multipart.add', group: 'structure', applies: (sel) => sel.length === 1 && App.isHub(sel[0]), run: (sel) => App.multipartAdd(sel[0]) });
  Commands.define('multipart.join', { label: 'multipart.join', group: 'structure', run: () => App.multipartJoin() });
  for (const op of ['union', 'difference', 'intersection']) Commands.define('shape.' + op, { label: 'shapeop.' + op, group: 'structure', run: () => App.combineShapes(op) });
  Commands.define('shape.restore', { label: 'compound.restore', group: 'structure', run: () => App.restoreShapes() });
  Commands.define('diagram.editParts', { label: 'diagram.editParts', group: 'structure', applies: () => !!App.selectedDiagram(), run: () => App.enterFocus(App.selectedDiagram().id) });
  Commands.define('diagram.exitParts', { label: 'diagram.exitParts', group: 'structure', run: () => App.exitFocus() });
  // The layout bar's operations and parameters.
  for (const op of ['add-child', 'add-node', 'add-sibling', 'branch-axis', 'collapse', 'compact', 'focus', 'reset', 'root-auto', 'lane-add', 'lane-detach', 'pool-add', 'pool-remove'])
    Commands.define('layout.' + op, { label: 'lb.op.' + op, group: 'structure', run: () => App.layoutOp(op) });
  Commands.define('layout.set', { label: 'layout.set', group: 'structure', run: (sel, k, v) => App.setLayoutParam(App.workingLayoutLayer(), k, v) });
  Commands.define('diagram.convert', { label: 'diagram.convert', group: 'structure', applies: () => !!App.selectedDiagram(), run: () => App.convertDiagram(App.selectedDiagram()) });
})();
