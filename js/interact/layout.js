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

/* Segmento — handlers of the drags (js/interact/interact.js, phase C5): the parts of a complex object: moving and resizing nodes, the segments of an orthogonal line, lanes, a new parent.
 *
 * Each handler: move(drag, p, e, I, K) while the pointer moves, end(d, p, e, I, K) when it is released.
 * p: the point on the page; I: the intentions of the modifier keys (Interact.intents); K: the helpers of js/app.js.
 */
(function () {
  'use strict';
  const M = window.Model, R = window.Render, tr = (k, p) => I18n.t(k, p);
  const $ = (s, r = document) => r.querySelector(s);
  // the end shared by layout-move, layout-resize
  function end_layout_move(d, p, e, I, K) {
    App._freezeCanvas = false;
    if (d.moved) App.changed(); else { M.History.undo.pop(); if (d.focusOn) App.enterFocus(d.focusOn.unit, d.focusOn.o); else if (d.home && App.focusGroup === d.home) App.exitFocus(true); else App.renderOverlay(); }
  }
  Interact
    .handler('layout-move', {
      hints: { constrain: 'hint.oneAxis', free: 'hint.noSnap' },
      move(drag, p, e, I, K) {
        const { snap, smartSnap } = K;
        const dx = p.x - drag.p0.x, dy = p.y - drag.p0.y;
        if (!drag.moved && Math.hypot(dx, dy) * App.zoom < 3) return;
        drag.moved = true;
        const L = drag.layer.layout; App._freezeCanvas = true;
        if (drag.kind === 'layout-move') {
          // the whole diagram snaps like a shape: grid, smart guides on the other objects, ruler guides (⌘ disables)
          const bb = drag.box; let nx = bb.x + dx, ny = bb.y + dy;
          if (I.constrain) { if (Math.abs(dx) > Math.abs(dy)) ny = bb.y; else nx = bb.x; }
          App.smartGuides = null;
          if (App.canvas().grid.snap) { nx = snap(nx); ny = snap(ny); }
          else if (App.smartGuidesOn && !I.free) {
            const sg = smartSnap({ x: nx, y: ny, w: bb.w, h: bb.h }, new Set(drag.layer.objects.map(o => o.id)));
            nx = sg.x; ny = sg.y; App.smartGuides = sg.lines;
          }
          if (!I.free) { const gs = App.guideSnapBox({ x: nx, y: ny, w: bb.w, h: bb.h }); if (gs) { nx += gs.dx; ny += gs.dy; App.smartGuides = null; } }
          if (I.constrain) { if (Math.abs(dx) > Math.abs(dy)) ny = bb.y; else nx = bb.x; }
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
          if (I.alternate) {
            const sx = w / b.w, sy = h / b.h, vert = L.direction === 'TB' || L.direction === 'BT';
            drag.sizes.forEach(([n, w0, h0]) => { n.w = Math.max(4, Math.round(w0 * sx)); n.h = Math.max(4, Math.round(h0 * sy)); });
            if (L.type === 'radial') L.radius = Math.max(10, Math.round(drag.seps.radius * (sx + sy) / 2));
            else if (L.type === 'orthogonal') Layout.fit(drag.layer, w, h);
            else if (L.type === 'swimlane') { const sv = L.orient !== 'horizontal'; L.laneSize = Math.max(20, Math.round(drag.seps.laneSize * (sv ? sx : sy))); L.length = Math.max(20, Math.round(drag.seps.length * (sv ? sy : sx))); drag.laneSizes.forEach(([h, v]) => { if (v) h.layoutLaneSize = Math.max(20, Math.round(v * (sv ? sx : sy))); }); }
            else { L.rankSep = Math.max(0, Math.round(drag.seps.rankSep * (vert ? sy : sx))); L.nodeSep = Math.max(0, Math.round(drag.seps.nodeSep * (vert ? sx : sy))); }
          } else Layout.fit(drag.layer, w, h);
          App.changed();
        }
      },
      end: end_layout_move,
    })
    .handler('layout-resize', {
      hints: { alternate: 'hint.scaleNodes', free: 'hint.noSnap' },
      move: (...a) => Interact.get('layout-move').move(...a),
      end: end_layout_move,
    })
    .handler('layout-seg', {
      move(drag, p, e, I, K) {
        const v = Math.round((drag.horiz ? p.y : p.x) / drag.grid) * drag.grid, o = drag.o;
        if (o.layoutSegs?.[drag.k] === v) return;
        drag.moved = true; o.layoutSegs = { ...(o.layoutSegs || {}), [drag.k]: v };
        App._freezeCanvas = true; App.changed();
      },
      end(d, p, e, I, K) {
        App._freezeCanvas = false;
        if (d.moved) App.changed(); else { M.History.undo.pop(); App.renderOverlay(); }
      },
    })
    .handler('layout-lane', {
      hints: { free: 'hint.noSnap' },
      move(drag, p, e, I, K) {
        const { snap } = K;
        // swimlane: the node follows the pointer, kept inside the lane its centre is in
        const o = drag.o, dx = p.x - drag.p0.x, dy = p.y - drag.p0.y, z = App.zoom;
        if (!drag.moved && Math.hypot(dx, dy) * z < 3) return;
        drag.moved = true;
        let nx = drag.start.x + dx, ny = drag.start.y + dy;
        if (App.canvas().grid.snap && !I.free) { nx = snap(nx); ny = snap(ny); }
        const G0 = Layout.lanes(drag.layer), vert = G0.vert;
        App.smartGuides = null;
        if (!I.free) { // along the flow: in line with the other nodes (start, centre, end), so messages come out straight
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
      },
      end(d, p, e, I, K) {
        App._freezeCanvas = false; App.ghost = ''; App.smartGuides = null;
        if (d.moved) App.changed(); else { M.History.undo.pop(); App.renderOverlay(); }
      },
    })
    .handler('layout-lane-order', {
      move(drag, p, e, I, K) {
        // swimlane: the header slides across; a bar shows where its lane (with its nodes) will go
        const o = drag.o, dx = p.x - drag.p0.x, dy = p.y - drag.p0.y, z = App.zoom;
        if (!drag.moved && Math.hypot(dx, dy) * z < 4) return;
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
      },
      end(d, p, e, I, K) {
        App.ghost = '';
        const sibs = Layout.laneSiblings(d.layer, d.o), list = d.moved && d.others ? d.others.slice() : null;
        if (list) list.splice(d.index, 0, d.o);
        if (list && list.some((h, i) => h !== sibs[i])) { list.forEach((h, i) => { h.layoutOrder = i; }); App.changed(); }
        else { M.History.undo.pop(); App.renderOverlay(); }
      },
    })
    .handler('layout-reparent', {
      hints: { alternate: 'hint.sibling', free: 'hint.noDrop' },
      move(drag, p, e, I, K) {
        const o = drag.o, dx = p.x - drag.p0.x, dy = p.y - drag.p0.y;
        if (!drag.moved && Math.hypot(dx, dy) * App.zoom < 4) return;
        drag.moved = true;
        const t = I.free ? null : App.layoutDropTarget(o, p), z = App.zoom; drag.target = t; drag.last = { clientX: e.clientX, clientY: e.clientY };
        const no = t ? App.layoutDropBlock(o, t, I.alternate) : ''; drag.blocked = no;
        const word = String(no || tr(I.alternate ? 'layout.dropSibling' : 'layout.dropChild')).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), mark = no ? '#e5484d' : '#7a4dd8';
        App.ghost = `<rect x="${o.x + dx}" y="${o.y + dy}" width="${o.w}" height="${o.h}" fill="rgba(122,77,216,.08)" stroke="#7a4dd8" stroke-width="${1 / z}" stroke-dasharray="${4 / z} ${3 / z}" pointer-events="none"/>` +
          (t ? `<rect x="${t.x - 4 / z}" y="${t.y - 4 / z}" width="${t.w + 8 / z}" height="${t.h + 8 / z}" rx="${4 / z}" fill="none" stroke="${mark}" stroke-width="${2.5 / z}" pointer-events="none"/><text x="${t.x + t.w / 2}" y="${t.y - 9 / z}" text-anchor="middle" font-size="${11 / z}" font-family="Helvetica, Arial, sans-serif" fill="${mark}">${word}</text>` : '');
        App.renderOverlay();
      },
      end(d, p, e, I, K) {
        if (!d.moved || !d.target || !App.layoutReparent(d.o, d.target, I.alternate)) { App.ghost = ''; App.renderOverlay(); }
      },
    });
})();
