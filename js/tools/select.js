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

/* Segmento — the Selection tool (js/tools/tools.js): handles, objects, groups, complex objects, the marquee. The Point
 * editor, the Divider and the Magnet use its click too. */
(function () {
  'use strict';
  const M = window.Model, R = window.Render;
  function down(p, e, I, K) {
    const { objAt } = K, target = e.target;
    let drag;
    if (target.dataset.ganttTwisty) { App.ganttToggle(target.dataset.ganttTwisty); return; } // a summary of a Gantt: closes or opens
    if (target.dataset.ganttName) { App.ganttNameClick(target.dataset.ganttName, e); return; } // a name in the column of a Gantt
    if (target.dataset.multiHandle) {
      const objs=App.selectedObjects().filter(o=>!App.isLocked(o));if(!objs.length)return;
      App.checkpoint();drag = K.start({kind:'multi-resize',h:target.dataset.handle,p0:p,box:M.bbox(objs,App.find),objs,originals:M.clone(objs),moved:false});return;
    }
    if (target.dataset.handle === 'layout-move' || target.dataset.handle === 'layout-resize') {
      const layer = App.hostById(target.dataset.layer);
      if (!layer || layer.locked || !Layout.config(layer)) return;
      App.checkpoint();
      drag = K.start(App.layoutDragState(target.dataset.handle, layer, p));
      if (target.dataset.handle === 'layout-move' && App.focusGroup === layer.id) drag.home = layer.id; // a click on it: back to the whole object
      return;
    }
    if (target.dataset.handle === 'lseg') { // orthogonal layout: a middle segment of a line moves across, the others stay orthogonal
      const o = App.find(target.dataset.id), layer = o && App.autoLayer(o);
      if (o && !App.laidOut(o)) { if (!App.isLocked(o)) { App.checkpoint(); drag = K.start(App.stretchDrag(o, +target.dataset.index)); } return; }
      if (!o || !layer || layer.locked) return;
      const k = +target.dataset.index, a = o.points[k], b = o.points[k + 1];
      App.checkpoint(); drag = K.start({ kind: 'layout-seg', o, k, horiz: Math.abs(a.y - b.y) < .01, grid: Math.max(1, +Layout.config(layer).grid || 1), moved: false });
      return;
    }
    if (target.dataset.handle === 'img-pan') { drag = K.start(App.imagePanDrag(App.find(target.dataset.id), p)); return; } // an image moved inside its shape (js/app/imagepan.js)
    if (target.dataset.handle === 'label-anchor') {
      const o = App.find(target.dataset.id);
      if (!o || App.isLocked(o)) return;
      App.checkpoint(); drag = K.start({ kind: 'label-anchor', o, moved: false });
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
        drag = K.start({ kind: 'vertex', o, ring: k, index: i + 1, moved: false, inserted: true, converted: true });
        App.render();
      } else {
        App.selVertex = { id: o.id, index: i, ring: k };
        drag = K.start({ kind: 'vertex', o, ring: k, index: i, moved: false, converted: o.shape === 'Compound' });
        App.renderOverlay();
      }
      App.notify({ selection: true });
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
          drag = K.start({ kind: 'pull', o, index, moved: false, pulled: true });
        } else drag = K.start({ kind: 'point', o, index, moved: false, reattach: reconnect && Layout.config(App.autoLayer(o)).type === 'swimlane' ? { from: o.from, to: o.to, points: M.clone(o.points) } : null });
        App.renderOverlay();
        App.notify({ selection: true });
      } else if (target.dataset.handle === 'bz') {
        drag = K.start({ kind: 'bz', o, index: +target.dataset.index, side: target.dataset.side, moved: false });
        App.selPoint = { id: o.id, index: +target.dataset.index };
      } else if (I.free && target.dataset.handle.length === 2) {
        const c = M.center(o);
        drag = K.start({ kind: 'rotate', o, c, a0: Math.atan2(p.y - c.y, p.x - c.x), r0: o.rotation || 0, moved: false });
      } else {
        drag = K.start({ kind: 'resize', o, h: target.dataset.handle, orig: { x: o.x, y: o.y, w: o.w, h: o.h }, p0: p, moved: false });
      }
      return;
    }
    const o = objAt(target);
    if (o) {
      if(o.type==='line'&&target.closest('.line-label')&&!I.constrain&&!I.free){
        App.select(o.id);if(App.isLocked(o))return;
        const box=R.lineLabelBox(o,App.find);drag = K.start({kind:'label',o,mode:box.mode,p0:p,grab:{x:box.cx-p.x,y:box.cy-p.y},moved:false});return;
      }
      const cv = App.canvas();
      if (App.isHub(o) && I.alternate && !I.constrain && !App.isLocked(o)) { // ⌥ dragging the centre of a multipart connection: a new branch
        App.select(o.id);
        drag = K.start({ kind: 'newline', from: o.id, fromMagnet: null, start: M.center(o), end: p, moved: false, hub: o.id });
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
        drag = K.start(Layout.isHeader(o) ? { kind: 'layout-lane-order', o, layer: sl, p0: p, moved: false } : { kind: 'layout-lane', o, layer: sl, p0: p, start: { x: o.x, y: o.y }, lane0: o.layoutLaneId, moved: false });
        return;
      }
      // a complex object selected as a whole moves as one (its layout follows); a click without moving enters it
      const dh = !multiCopy && !I.constrain && !I.free && !I.alternate ? App.selectedDiagram() : null;
      if (dh && M.unitOf(cv, o, App.focusGroup) === dh.id) {
        if (dh.locked || !Layout.config(dh)) return;
        App.checkpoint();
        drag = K.start(App.layoutDragState('layout-move', dh, p)); drag.focusOn = groupWasSelected ? { unit, o } : null;
        return;
      }
      if (App.selection.includes(o.id)) {
        // Locked objects stay put: with nothing movable there is no drag to start.
        // nodes and lines placed by an automatic layout do not move by hand
        // a complex object selected whole moves with the others through its layout (js/app/diagrams.js selectedHosts)
        const hosts = I.alternate || multiCopy ? [] : App.selectedHosts(), inHost = new Set(hosts.flatMap(h => h.objects.map(x => x.id)));
        const objs = App.selectedObjects().filter(x => !App.isLocked(x) && !App.laidOut(x) && !inHost.has(x.id));
        const focusOn = groupWasSelected && !I.constrain && !I.free ? { unit, o } : null;
        if (objs.length || hosts.length || focusOn) drag = K.start({ kind: 'move', p0: p, last: p, moved: false, dup: I.alternate, multi: multiCopy, objs, hosts, focusOn, pivot: wasIn && !I.constrain && !I.free && !I.alternate && !multiCopy ? o.id : null });
        else if (App.laidOut(o) && o.type !== 'line' && !App.isLocked(o) && App.selection.length === 1)
          drag = K.start({ kind: 'layout-reparent', o, p0: p, moved: false });
      }
      return;
    }
    // blank canvas → marquee; inside the frame of the complex object being edited, the parts stay editable (a marquee
    // selects them) and a plain click goes back to the whole object and its layout
    drag = K.start({ kind: 'marquee', add: I.constrain, base: I.constrain ? [...App.selection] : [] });
    App.marquee = { x1: p.x, y1: p.y, x2: p.x, y2: p.y };
    const fg = App.focusGroup && M.groupById(App.canvas(), App.focusGroup), fh = fg && fg.layout && App.host(fg.id), fb = fh && Layout.bounds(fh), fm = 16 / App.zoom;
    if (fb && p.x >= fb.x - fm && p.x <= fb.x + fb.w + fm && p.y >= fb.y - fm && p.y <= fb.y + fb.h + fm) { drag.home = fg.id; if (!I.constrain) App.select([]); }
    else if (!I.constrain) { if (App.focusGroup) { App.focusGroup = null; App.render(); } App.select([]); }
  }
  // a double click on a line adds a point there
  function onLine(p, e, target, o) {
    if (o?.type !== 'line' || target.closest('.line-label') || target.closest('.handle')) return false;
    if (!e.shiftKey && !e.metaKey && !e.ctrlKey && !App.isLocked(o)) { e.preventDefault(); App.select(o.id); App.addLinePoint(o, p); }
    return true;
  }
  Tools.define('select', {
    order: 1, key: 'v', num: '1', icon: 'select', rail: { order: 10, icon: 'near_me' }, style: null,
    // the badge of a collapsed node (found by position: the selection overlay may cover it) expands the node
    first(p) {
      const badge = window.Layout ? Layout.badgeAt(App.diagramHosts(), p, App.zoom) : null;
      if (badge) App.toggleCollapsed(badge.id);
      return !!badge;
    },
    down,
    dblclick(p, e, target, o) { if (!onLine(p, e, target, o) && o) App.beginTextEdit(o, o.uml ? R.umlFieldAt(o, p) : undefined); },
  });
  Tools.define('point', { order: 6, key: 'f', num: '6', icon: 'pointEditor', extra: true, down, dblclick: onLine, press: () => App.togglePointEdit() });
  Tools.define('divider', { order: 7, key: null, num: '7', icon: 'divider', extra: true, down });
})();
