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

/* Segmento — handlers of the drags (js/interact/interact.js, phase C5): the view: moving the sheet (pan), the selection rectangle, the guides.
 *
 * Each handler: move(drag, p, e, I, K) while the pointer moves, end(d, p, e, I, K) when it is released.
 * p: the point on the page; I: the intentions of the modifier keys (Interact.intents); K: the helpers of js/app.js.
 */
(function () {
  'use strict';
  const M = window.Model, R = window.Render, tr = (k, p) => I18n.t(k, p);
  const $ = (s, r = document) => r.querySelector(s);
  // the end shared by guide, guide-rotate, guide-new
  function end_guide(d, p, e, I, K) {
    App.ghost = '';
    if (d.kind === 'guide-new' && !d.moved) { App.selectGuide(null); return; }
    if (!d.moved) { if (d.kind !== 'guide-new') M.History.undo.pop(); App.renderOverlay(); return; }
    if (d.overRuler) { App.canvas().guides.splice(d.index, 1); App.selGuide = null; }
    App.showGuideBar(); App.changed();
  }
  Interact
    .handler('pan', {
      move(drag, p, e, I, K) {
        const sc = $('#scroller');
        sc.scrollLeft = drag.sl - (e.clientX - drag.sx);
        sc.scrollTop = drag.st - (e.clientY - drag.sy);
      },
    })
    .handler('marquee', {
      move(drag, p, e, I, K) {
        App.marquee.x2 = p.x; App.marquee.y2 = p.y;
        const m = App.marquee;
        const r = { x: Math.min(m.x1, m.x2), y: Math.min(m.y1, m.y2), w: Math.abs(m.x2 - m.x1), h: Math.abs(m.y2 - m.y1) };
        const hits = App.canvas().layers.filter(l => l.visible && !l.locked).flatMap(l => l.objects).filter(o => !o.layoutHidden).filter(o => {
          const b = M.bbox([o], App.find);
          return b && b.x < r.x + r.w && b.x + b.w > r.x && b.y < r.y + r.h && b.y + b.h > r.y;
        }).map(o => o.id);
        App.selection = [...new Set([...drag.base, ...hits])];
        App.renderOverlay();
      },
      end(d, p, e, I, K) {
        const m = App.marquee; App.marquee = null;
        if (d.home && App.focusGroup === d.home && m && Math.hypot(m.x2 - m.x1, m.y2 - m.y1) * App.zoom < 4) { App.exitFocus(true); return; }
        App.select(App.selection);
      },
    })
    .handler('guide', {
      move(drag, p, e, I, K) {
        const { snap, isOverRuler } = K;
        const g = App.canvas().guides[drag.index]; if (!g) return;
        if (!drag.moved && Math.hypot(p.x - drag.p0.x, p.y - drag.p0.y) * App.zoom < 2) return;
        drag.moved = true;
        let a = { x: drag.a0.x + p.x - drag.p0.x, y: drag.a0.y + p.y - drag.p0.y };
        if (g.axis) a = { x: snap(a.x), y: snap(a.y) };
        App.setGuide(g, a, App.guideAngle(g));
        drag.overRuler = !!g.axis && isOverRuler(e, g.axis);
        App.showGuideBar(); App.renderOverlay();
      },
      end: end_guide,
    })
    .handler('guide-rotate', {
      hints: { constrain: 'hint.steps15' },
      move(drag, p, e, I, K) {
        const { angleBadge } = K;
        const g = App.canvas().guides[drag.index]; if (!g) return;
        drag.moved = true;
        const c = drag.c || (drag.c = App.guideAnchor(g));
        let ang = Math.atan2(p.y - c.y, p.x - c.x) * 180 / Math.PI;
        ang = I.constrain ? Math.round(ang / 15) * 15 : Math.round(ang * 10) / 10;
        App.setGuide(g, c, ang);
        App.ghost = angleBadge(p, App.guideAngle(g));
        App.showGuideBar(); App.renderOverlay();
      },
      end: end_guide,
    })
    .handler('guide-new', {
      hints: { constrain: 'hint.steps15' },
      move(drag, p, e, I, K) {
        const a = drag.p0;
        if (drag.index == null) {
          if (Math.hypot(p.x - a.x, p.y - a.y) * App.zoom < 5) return;
          App.checkpoint(); App.canvas().guides.push({}); drag.index = App.canvas().guides.length - 1;
        }
        drag.moved = true;
        let ang = Math.atan2(p.y - a.y, p.x - a.x) * 180 / Math.PI;
        ang = I.constrain ? Math.round(ang / 15) * 15 : Math.round(ang * 10) / 10;
        App.setGuide(App.canvas().guides[drag.index], a, ang);
        App.selGuide = drag.index; App.showGuideBar(); App.renderOverlay();
      },
      end: end_guide,
    })
    .handler('newguide', {
      move(drag, p, e, I, K) {
        drag.g.pos = drag.g.axis === 'h' ? p.y : p.x;
        App.renderOverlay();
      },
      end(d, p, e, I, K) {
        const { isOverRuler } = K;
        if (isOverRuler(e, d.g.axis)) App.canvas().guides.pop();
        App.changed();
      },
    });
})();
