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

/* Segmento — handlers of the drags (js/interact/interact.js, phase C5): drawing a new shape or a new line.
 *
 * Each handler: move(drag, p, e, I, K) while the pointer moves, end(d, p, e, I, K) when it is released.
 * p: the point on the page; I: the intentions of the modifier keys (Interact.intents); K: the helpers of js/app.js.
 */
(function () {
  'use strict';
  const M = window.Model, R = window.Render, tr = (k, p) => I18n.t(k, p);
  const $ = (s, r = document) => r.querySelector(s);
  Interact
    .handler('create', {
      hints: { constrain: 'hint.keepProportions', alternate: 'hint.fromCentre', free: 'hint.noSnap' },
      move(drag, p, e, I, K) {
        const { snapPt, smartSnap, sizeBadge } = K;
        if (!App.writableLayer()) return;
        drag.moved = true;
        let { x: x1, y: y1 } = snapPt(p);
        if (I.constrain) { const s = Math.max(Math.abs(x1 - drag.x0), Math.abs(y1 - drag.y0)); x1 = drag.x0 + Math.sign(x1 - drag.x0 || 1) * s; y1 = drag.y0 + Math.sign(y1 - drag.y0 || 1) * s; }
        drag.x1 = x1; drag.y1 = y1;
        const cx=drag.x0,cy=drag.y0;
        let x=I.alternate?cx-Math.abs(x1-cx):Math.min(cx,x1),y=I.alternate?cy-Math.abs(y1-cy):Math.min(cy,y1),w=Math.abs(x1-cx)*(I.alternate?2:1),h=Math.abs(y1-cy)*(I.alternate?2:1);
        if(App.smartGuidesOn&&!I.free){const guides=smartSnap({x,y,w,h},new Set());App.smartGuides=guides.lines;if(!I.alternate){x=guides.x;y=guides.y;}}
        drag.box={x,y,w,h};App.previewBox=drag.box;
        const ghost = App.makeShape(x, y, Math.max(w, 1), Math.max(h, 1));
        ghost.id = 'ghost';
        App.ghost = `<rect class="creation-preview" x="${x}" y="${y}" width="${w}" height="${h}" fill="rgba(56,112,210,.03)" stroke="#397bd4" stroke-width="${1/App.zoom}" stroke-dasharray="${4/App.zoom} ${3/App.zoom}"/>` + sizeBadge(x+w,y+h,w,h);
        App.renderOverlay();
      },
      end(d, p, e, I, K) {
        if (!App.writableLayer()) { App.renderOverlay(); return; }
        let {x,y,w,h}=d.box||{x:Math.min(d.x0,d.x1),y:Math.min(d.y0,d.y1),w:Math.abs(d.x1-d.x0),h:Math.abs(d.y1-d.y0)};
        const cs = d.computed && window.Computed ? (window.Chooser ? Chooser.computedSpec() : Computed.create('template')) : null;
        if (!d.moved || w < 3 || h < 3) { const s = cs || App.styles.shape; w = s.w; h = s.h; x = d.x0 - w / 2; y = d.y0 - h / 2; }
        App.checkpoint();
        // the Computed tool: a Computed shape with the empty template, then the script editor
        const o = App.addObject(cs ? Object.assign(App.makeShape(x, y, w, h), cs, { w, h }) : App.makeShape(x, y, w, h));
        App.selection = [o.id];
        App.changed();
        App.toolDone();
        if (cs && !cs.computed.preset && window.ScriptEditor && (window.Chooser ? Chooser.opensEditor() : true)) ScriptEditor.open(o); // the empty script: straight to the editor; the others draw at once
      },
    })
    .handler('newline', {
      hints: { constrain: 'hint.straight', free: 'hint.toOutline', special: 'hint.straightToOutline' },
      move(drag, p, e, I, K) {
        const { snap, snapPt, lineBadge, lineRoute, shapeAtPoint } = K;
        if (!App.writableLayer()) return;
        drag.moved = true;
        if (I.constrain || I.free) {
          // Shift: straight from the start (0°, 45°, 90°…); ⌘: onto the nearest outline or line, without a magnet;
          // Shift+Option (or ⇧⌘): straight, up to where the direction crosses an outline or a line. The end stays free.
          const ex = drag.from ? [drag.from] : [];
          let q = { x: snap(p.x), y: snap(p.y) };
          App.hoverMagnet = null; App.hoverTarget = null;
          if (I.constrain) {
            const c = App.constrainFrom(drag.start, p); q = c.q;
            const sn = (I.special || I.free) && App.rayOutlineSnap(drag.start, c.u, p, ex);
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
      },
      end(d, p, e, I, K) {
        if (!App.writableLayer()) { App.renderOverlay(); return; }
        if (!d.moved || (!(d.from&&d.from===d.to)&&Math.hypot(d.end.x - d.start.x, d.end.y - d.start.y) < 4)) { App.renderOverlay(); return; }
        // a sequence diagram: no message between two activations of the same lifeline (a self message goes from an
        // activation to itself); a message dropped on the lifeline of another object destroys it (the X ends it there)
        const sd = !d.hub && d.from && App.sequenceDiagramOf(App.find(d.from)), A0 = sd && App.find(d.from);
        let lifeline = null;
        if (sd && A0 && A0.layoutPos && !A0.layoutLane) {
          const B0 = d.to && App.find(d.to);
          if (B0 && B0 !== A0 && !B0.layoutLane && B0.layoutLaneId === A0.layoutLaneId) { App.ghost = ''; App.renderOverlay(); App.toast(tr('seq.sameLane')); return; }
          if (!d.to) {
            const vert = sd.layout.orient !== 'horizontal', g = Layout.lanes(sd);
            lifeline = g && g.lanes.find(ln => ln.id !== A0.layoutLaneId && (vert ? Math.abs(d.end.x - ln.line.x1) <= 10 && d.end.y >= ln.line.y1 && d.end.y <= ln.line.y2 + 30 : Math.abs(d.end.y - ln.line.y1) <= 10 && d.end.x >= ln.line.x1 && d.end.x <= ln.line.x2 + 30));
          }
        }
        App.checkpoint();
        const hub = d.hub && App.find(d.hub);
        const made = hub ? App.makeBranch(hub, d.to && App.find(d.to), { ...d.end }) : App.makeLine({ ...d.start }, { ...d.end }, d.from, d.to);
        if (d.from && d.fromMagnet != null) made.fromMagnet = d.fromMagnet;
        if (d.to && d.toMagnet != null) made.toMagnet = d.toMagnet;
        if (lifeline) { made.to = lifeline.id; made.seqMsg = 'destroy'; delete made.toMagnet; const vert = sd.layout.orient !== 'horizontal'; made.layoutMsgAt = Math.max(0, Math.min(vert ? A0.h : A0.w, vert ? d.end.y - A0.y : d.end.x - A0.x)); }
        const ln = App.addObject(made);
        // a message of a sequence diagram: its kind and look follow (App.seqEnforce); one drawn from an activation to
        // itself is a self message, to a new activation nested in it a little further down
        const dg = App.diagramOf(ln), A = ln.from && App.find(ln.from), B = ln.to && App.find(ln.to);
        if (dg && dg.layout && dg.layout.kind === 'sequence' && A && A === B && !A.layoutLane && A.layoutPos) {
          const vert = dg.layout.orient !== 'horizontal', N = M.clone(A);
          N.id = M.uid(); N.text = ''; delete N.layoutAt;
          if (vert) N.h = 40; else N.w = 40;
          N.layoutPos = { u: A.layoutPos.u, v: Math.round(A.layoutPos.v + Math.min(20, (vert ? A.h : A.w) / 2)) };
          N.x = A.x; N.y = A.y; N.layoutAt = { x: N.x, y: N.y };
          App.addObject(N, App.host(dg.id));
          ln.to = N.id; ln.points = [ln.points[0], ln.points[ln.points.length - 1]]; delete ln.toMagnet; delete ln.fromMagnet;
        }
        App.selection = [ln.id];
        App.changed();
        App.toolDone();
      },
    });
})();
