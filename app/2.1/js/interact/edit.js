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

/* Segmento — handlers of the drags (js/interact/interact.js, phase C5): changing what is selected: moving, resizing, rotating, the label of a line, the points of a shape or a line.
 *
 * Each handler: move(drag, p, e, I, K) while the pointer moves, end(d, p, e, I, K) when it is released.
 * p: the point on the page; I: the intentions of the modifier keys (Interact.intents); K: the helpers of js/app.js.
 */
(function () {
  'use strict';
  const M = window.Model, R = window.Render, tr = (k, p) => I18n.t(k, p);
  const $ = (s, r = document) => r.querySelector(s);
  // the end shared by label, move, multi-resize, vertex, resize, rotate, point, bz, pull
  function end_label(d, p, e, I, K) {
    if (d.kind === 'move') App._freezeCanvas = false;
    if (d.kind === 'point' && d.moved && d.reattach) {
      const o = d.o, key = d.index === 0 ? 'from' : 'to', t = App.find(o[key]);
      if (key === 'to' && App.hook(App.hostOf(App.find(o.from)), 'dropEnd', o, p)) {} // the rules of its complex object (a message onto another lifeline destroys that object)
      else if (!t || t.type === 'line' || Layout.isHeader(t) || App.autoLayer(t) !== App.autoLayer(o)) { o.from = d.reattach.from; o.to = d.reattach.to; o.points = d.reattach.points; }
    }
    if(d.kind==='point'&&d.moved)App.ensureSelfLoop(d.o);
    if (d.kind === 'move' && d.adopt) { App.ghost = ''; if (d.moved) App.adoptChild(d.objs[0], d.adopt.host, d.adopt.node); }
    if (d.moved || d.inserted) App.changed(); else { if (!['move','label'].includes(d.kind)) App.dropStep(); App.renderOverlay(); }
    if (d.kind === 'move' && !d.moved && d.focusOn) App.enterFocus(d.focusOn.unit, d.focusOn.o);
    if (d.kind === 'move' && !d.moved && d.pivot) App.setPivot(d.pivot); // a click on a selected object: it becomes the pivot
    if (d.kind === 'move' && d.moved && d.dup && d.origIds && (d.multi || (I.special))) App.openGridCopy(d.origIds, d.objs.map(o => o.id), d.applied.x, d.applied.y);
  }
  const isLineEnd = (drag) => drag.index === 0 || drag.index === drag.o.points.length - 1;
  // A point of an outline being dragged. Shift: in a straight line from where it was. Unless ⌘ is held it snaps to the
  // guides, or else, on each axis, to the smart guides (the other shapes and the other points of its own outline) or the grid.
  function snapVertex(drag, p, I, K, own) {
    const c = I.constrain ? App.constrainFrom(drag.from, p) : null, q = c ? c.q : p;
    App.smartGuides = null;
    if (I.free) return q;
    // with Shift only the snaps along the direction count: the others would take the point off the line
    const along = (t) => !c || Math.abs((t.x - q.x) * c.u.y - (t.y - q.y) * c.u.x) < 0.01;
    const g = App.guideSnapPoint(q);
    if (g && along(g)) return g;
    App.activeGuides = null;
    const sg = App.smartGuidesOn ? K.smartSnap({ x: q.x, y: q.y, w: 0, h: 0 }, new Set([drag.o.id]), own) : { lines: [] };
    const vert = sg.lines.find(l => l.x1 === l.x2), horz = sg.lines.find(l => l.y1 === l.y2);
    const x = vert ? sg.x : K.snap(q.x), y = horz ? sg.y : K.snap(q.y);
    const useX = !c || c.u.y === 0, useY = !c || c.u.x === 0;
    App.smartGuides = [useX && vert, useY && horz].filter(Boolean);
    return { x: useX ? x : q.x, y: useY ? y : q.y };
  }
  Interact
    .handler('move', {
      hints: { constrain: 'hint.oneAxis', alternate: 'hint.duplicate', free: 'hint.noSnap', special: 'hint.gridCopies' },
      move(drag, p, e, I, K) {
        const { snap, smartSnap } = K;
        const hosts = drag.hosts || [];
        if (!drag.objs.length && !hosts.length) return;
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
          // a layout with its own steps (a Gantt: one unit across, one row down; a summary takes what it contains)
          drag.steps = Layout.dragOf(drag.objs, (o) => App.autoLayer(o));
          if (drag.steps && drag.steps.more.length) drag.objs = [...drag.objs, ...drag.steps.more];
          drag.start = drag.objs.map(o => o.type === 'line' ? null : { x: o.x, y: o.y }); delete drag.squares;
          drag.hostStart = hosts.map(h => ({ ...(h.layout.origin || { x: 0, y: 0 }) }));
          drag.bb0 = M.bbox([...drag.objs, ...hosts.flatMap(h => h.objects)], App.find);drag.applied={x:0,y:0};
          // objects placed by their middle (Kinds, snapEdges): the middle of the first one stays on the grid
          drag.middle = !hosts.length && drag.objs.every(o => o.type !== 'line' && !Kinds.can(o, 'snapEdges')) ? M.center(drag.objs[0]) : null;
        }
        let dx = p.x - drag.p0.x, dy = p.y - drag.p0.y;
        // Shift with broken lines attached (free drawing): the place nearest the pointer where the segment from the
        // shape to the line's first vertex is horizontal or vertical (one per axis with two lines); else along an axis
        const square = I.constrain ? App.squareEnds(drag, dx, dy) : null;
        if (square) { dx = square.x; dy = square.y; }
        else if (I.constrain) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
        // target position of selection bbox, then snap
        const bb = drag.bb0;
        let nx = bb.x + dx, ny = bb.y + dy;
        App.smartGuides = null;
        if (square) {} // already exact
        else if (App.canvas().grid.snap) { const m = drag.middle; nx = m ? bb.x + snap(m.x + dx) - m.x : snap(nx); ny = m ? bb.y + snap(m.y + dy) - m.y : snap(ny); }
        else if (App.smartGuidesOn && !I.free) {
          const sg = smartSnap({ x: nx, y: ny, w: bb.w, h: bb.h }, new Set([...drag.objs, ...hosts.flatMap(h => h.objects)].map(o => o.id)));
          nx = sg.x; ny = sg.y; App.smartGuides = sg.lines;
        }
        if (!I.free && !square) { const gs = App.guideSnapBox({ x: nx, y: ny, w: bb.w, h: bb.h }); if (gs) { nx += gs.dx; ny += gs.dy; App.smartGuides = null; } }
        if (I.constrain && !square) { if (dy === 0) ny = bb.y; else nx = bb.x; }
        const desired={x:nx-bb.x,y:ny-bb.y};
        // free orthogonal graph: shapes move in grid steps, the lines are routed again at every step
        if (drag.orthoG === undefined) { drag.orthoG = Layout.step([...drag.objs.map(o => App.autoLayer(o)), ...hosts].find(l => Layout.step(l))); }
        if (drag.orthoG) { desired.x = Math.round(desired.x / drag.orthoG) * drag.orthoG; desired.y = Math.round(desired.y / drag.orthoG) * drag.orthoG; }
        if (drag.steps) { desired.x = Math.round(dx / drag.steps.U) * drag.steps.U; desired.y = Math.round(dy / drag.steps.R) * drag.steps.R; App.smartGuides = null; }
        App.moveObjects(drag.objs,desired.x-drag.applied.x,desired.y-drag.applied.y);
        hosts.forEach((h, i) => App.shiftHost(h, drag.hostStart[i], desired.x, desired.y, drag.applied));
        drag.applied=desired;
        if (drag.orthoG || hosts.length) { App._freezeCanvas = true; App.runLayerLayouts(); App.render(); }
        else App.renderTranslation(drag.objs);
        // one free shape over a node of a tree: it will become its child
        if (drag.objs.length === 1 && !drag.dup && !hosts.length) {
          const t = I.free ? null : App.freeDropTarget(drag.objs[0], p), had = !!drag.adopt; drag.adopt = t;
          if (t) {
            const z = App.zoom, n = t.node, word = tr('layout.dropChild').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
            App.ghost = `<rect x="${n.x - 4 / z}" y="${n.y - 4 / z}" width="${n.w + 8 / z}" height="${n.h + 8 / z}" rx="${4 / z}" fill="none" stroke="#7a4dd8" stroke-width="${2.5 / z}" pointer-events="none"/><text x="${n.x + n.w / 2}" y="${n.y - 9 / z}" text-anchor="middle" font-size="${11 / z}" font-family="-apple-system, Helvetica, sans-serif" fill="#7a4dd8" pointer-events="none">${word}</text>`;
            App.renderOverlay();
          } else if (had) { App.ghost = ''; App.renderOverlay(); }
        }
      },
      end: end_label,
    })
    .handler('multi-resize', {
      hints: { constrain: 'hint.keepProportions', alternate: 'hint.fromCentre' },
      move(drag, p, e, I, K) {
        const { sizeBadge } = K;
        drag.moved=true;const b=drag.box,h=drag.h;
        let x1=b.x,y1=b.y,x2=b.x+b.w,y2=b.y+b.h,dx=p.x-drag.p0.x,dy=p.y-drag.p0.y;
        if(h.includes('w'))x1+=dx;if(h.includes('e'))x2+=dx;if(h.includes('n'))y1+=dy;if(h.includes('s'))y2+=dy;
        if(I.alternate){if(h.includes('w'))x2-=dx;if(h.includes('e'))x1-=dx;if(h.includes('n'))y2-=dy;if(h.includes('s'))y1-=dy;}
        let w=Math.max(1,x2-x1),hh=Math.max(1,y2-y1);
        if(I.constrain){const ar=b.w/b.h;if(w/hh>ar)hh=w/ar;else w=hh*ar;if(h.includes('w'))x1=x2-w;if(h.includes('n'))y1=y2-hh;}
        const sx=w/(b.w||1),sy=hh/(b.h||1);
        drag.objs.forEach((o,i)=>{const old=drag.originals[i];if(App.isLocked(o))return;
          if(o.type==='line'){o.points=old.points.map(pt=>{const q={...M.clone(pt),x:x1+(pt.x-b.x)*sx,y:y1+(pt.y-b.y)*sy};if(q.h){q.h.ix*=sx;q.h.ox*=sx;q.h.iy*=sy;q.h.oy*=sy;}return q;});}
          else{o.x=x1+(old.x-b.x)*sx;o.y=y1+(old.y-b.y)*sy;o.w=old.w*sx;o.h=old.h*sy;}
        });
        App.previewBox={x:x1,y:y1,w,h:hh};App.ghost=sizeBadge(x1+w,y1+hh,w,hh);App.render();
      },
      end: end_label,
    })
    .handler('resize', {
      hints: { constrain: 'hint.keepProportions', alternate: 'hint.fromCentre' },
      move(drag, p, e, I, K) {
        const { resizeTo } = K;
        drag.moved = true;
        resizeTo(drag, p, I);
        App.render();
      },
      end: end_label,
    })
    .handler('rotate', {
      hints: { constrain: 'hint.steps15' },
      move(drag, p, e, I, K) {
        const { angleBadge } = K;
        drag.moved = true;
        const a = Math.atan2(p.y - drag.c.y, p.x - drag.c.x);
        let r = drag.r0 + (a - drag.a0) * 180 / Math.PI;
        if (I.constrain) r = Math.round(r / 15) * 15;
        r = Math.round(((r % 360) + 360) % 360 * 10) / 10;
        drag.o.rotation = r === 360 ? 0 : r;
        App.ghost = angleBadge(p, drag.o.rotation);
        App.render();
      },
      end: end_label,
    })
    .handler('label', {
      move(drag, p, e, I, K) {
        if(!drag.moved){if(Math.hypot(p.x-drag.p0.x,p.y-drag.p0.y)*App.zoom<3)return;App.checkpoint();drag.moved=true;}
        const cursor={x:p.x+drag.grab.x,y:p.y+drag.grab.y};
        // leader: the label is free on the sheet; pinned: the offset from the anchor, in the line's own frame
        if(drag.mode==='leader'){drag.o.labelAt={x:cursor.x,y:cursor.y};App.render();return;}
        if(drag.mode==='pinned'){const A=R.labelAnchor(drag.o,App.find),dx=cursor.x-A.x,dy=cursor.y-A.y,ux=Math.cos(A.a),uy=Math.sin(A.a);drag.o.labelOffset={t:dx*ux+dy*uy,n:dx*uy-dy*ux};App.render();return;}
        const route=drag.mode==='path'?R.labelTrack(drag.o,App.find).points:M.routePoints(drag.o,App.find);let length=0,best=Infinity,position=0,total=0;
        for(let i=1;i<route.length;i++)total+=Math.hypot(route[i].x-route[i-1].x,route[i].y-route[i-1].y);
        for(let i=1;i<route.length;i++){
          const a=route[i-1],b=route[i],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);if(!len)continue;
          const t=Math.max(0,Math.min(1,((cursor.x-a.x)*dx+(cursor.y-a.y)*dy)/(len*len))),d=Math.hypot(cursor.x-a.x-t*dx,cursor.y-a.y-t*dy);
          if(d<best){best=d;position=(length+t*len)/(total||1);}length+=len;
        }
        drag.o.labelPosition=position;App.render();
      },
      end: end_label,
    })
    .handler('label-anchor', {
      move(drag, p, e, I, K) {
        // the anchor slides along the line; it snaps to the vertices, the ends and the middle
        drag.moved = true;
        const o = drag.o, t = R.labelTrack(o, App.find); if (!t) return;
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
      },
      end(d, p, e, I, K) {
        if (d.moved) App.changed(); else { App.dropStep(); App.renderOverlay(); }
      },
    })
    .handler('vertex', {
      hints: { constrain: 'hint.fromStart', free: 'hint.noSnap' },
      move(drag, p, e, I, K) {
        const o = drag.o, onPage = (v) => App.shapeToPage(o, v.x, v.y);
        if (!drag.from) drag.from = onPage(App.pointRings(o)[drag.ring].pts[drag.index]);
        if (!drag.converted) { App.ensureCustom(o); drag.converted = true; }
        drag.moved = true;
        const own = App.pointRings(o).flatMap((r, k) => r.pts.filter((v, i) => k !== drag.ring || i !== drag.index).map(onPage));
        const q = snapVertex(drag, p, I, K, own);
        const pts = App.pointRings(o)[drag.ring].pts, l = App.pageToShape(o, q);
        pts[drag.index] = { ...pts[drag.index], x: l.x, y: l.y };
        App.setRingPoints(o, drag.ring, pts);
        App.render();
      },
      end: end_label,
    })
    .handler('point', {
      hints: { constrain: 'hint.straight', free: 'hint.toOutline', special: 'hint.straightToOutline' },
      move(drag, p, e, I, K) {
        const { snapPt, lineBadge, shapeAtPoint } = K;
        drag.moved = true;
        const o = drag.o, last = o.points.length - 1;
        const isEnd = drag.index === 0 || drag.index === last;
        let q = snapPt(p);
        const key = drag.index === 0 ? 'from' : 'to';
        if (isEnd && !App.autoLayer(o)) delete o[key + 'Port']; // an imported fixed end point: moving the end frees it
        if (I.constrain || I.free) {
          // Shift: the segment to the neighbouring point stays straight (0°, 45°, 90°…); ⌘: onto the nearest
          // shape outline or line, as a free point. Either way the end is not attached.
          if (isEnd) { o[key] = null; delete o[key + 'Magnet']; }
          App.hoverMagnet = null; App.hoverTarget = null;
          if (I.constrain) {
            const nb = M.lineGeometry(o, App.find).P[drag.index === 0 ? 1 : drag.index - 1];
            const c = App.constrainFrom(nb, p); q = c.q;
            // Shift+Option (or ⇧⌘): straight, and onto the outline or line that the straight direction crosses
            const sn = (I.special || I.free) && !drag.pulled && App.rayOutlineSnap(nb, c.u, p, [o.id]);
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
      },
      end: end_label,
    })
    .handler('stretch', {
      hints: { free: 'hint.noSnap' },
      move(drag, p, e, I, K) {
        const q = K.snapPt(p), raw = drag.horiz ? p.y : p.x;
        let v = drag.horiz ? q.y : q.x;
        if (I.free) v = raw;
        else { const n = drag.near.reduce((m, x) => Math.abs(x - raw) < Math.abs(m - raw) ? x : m, Infinity); if (Math.abs(n - raw) * App.zoom < 6) v = n; }
        if (v === drag.v) return;
        drag.moved = true; drag.v = v;
        M.setOrthoStretch(drag.o, drag.parts, drag.k, v);
        App.render();
      },
      end(d, p, e, I, K) {
        if (!d.moved) { App.dropStep(); App.renderOverlay(); return; }
        M.setOrthoStretch(d.o, d.parts, d.k, d.v, true); // stretches lined up again become one
        App.changed();
      },
    })
    .handler('bz', {
      hints: { alternate: 'hint.corner' },
      // the point as it was when the drag began says what Option does; an end point has a single handle, nothing to break
      hintsFor(drag) { return isLineEnd(drag) ? {} : { alternate: (drag.was ? drag.was.corner : drag.o.points[drag.index].corner) ? 'hint.smooth' : 'hint.corner' }; },
      move(drag, p, e, I, K) {
        drag.moved = true;
        const o = drag.o, i = drag.index;
        if (!drag.was) drag.was = { corner: !!o.points[i].corner, h: { ...o.points[i].h } };
        const P = M.lineGeometry(o, App.find).P[i];
        const h = o.points[i].h || (o.points[i].h = { ix: 0, iy: 0, ox: 0, oy: 0 });
        const dx = p.x - P.x, dy = p.y - P.y;
        const [mx, my, ox, oy] = drag.side === 'out' ? ['ox', 'oy', 'ix', 'iy'] : ['ix', 'iy', 'ox', 'oy'];
        h[mx] = dx; h[my] = dy;
        // Option, held at any moment of the drag, turns the point over: a smooth one breaks (the other handle stays, or
        // goes back, where it was), a corner becomes smooth again
        if (I.alternate && !drag.flipped && !isLineEnd(drag)) {
          drag.flipped = true; o.points[i].corner = !drag.was.corner;
          h[ox] = drag.was.h[ox] || 0; h[oy] = drag.was.h[oy] || 0;
        }
        if (!o.points[i].corner) { // smooth point: opposite handle stays collinear, keeps its length
          const len = Math.hypot(h[ox], h[oy]) || Math.hypot(dx, dy), l = Math.hypot(dx, dy) || 1;
          h[ox] = -dx / l * len; h[oy] = -dy / l * len;
        }
        App.render();
      },
      end: end_label,
    })
    .handler('pull', {
      move(drag, p, e, I, K) {
        drag.moved = true;
        const o = drag.o, i = drag.index;
        const P = M.lineGeometry(o, App.find).P[i];
        const dx = p.x - P.x, dy = p.y - P.y;
        o.points[i].h = { ix: -dx, iy: -dy, ox: dx, oy: dy };
        o.points[i].corner = false;
        App.render();
      },
      end: end_label,
    });
})();
