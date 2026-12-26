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

/* Segmento — the tools that draw a shape by dragging (js/tools/tools.js): Shape, Computed, Diagram. The drag goes on in
 * js/interact/create.js. */
(function () {
  'use strict';
  const M = window.Model;
  const create = (p, K, more = {}) => { const q = K.snapPt(p); K.start({ kind: 'create', x0: q.x, y0: q.y, x1: q.x, y1: q.y, moved: false, ...more }); };
  Tools.define('shape', {
    order: 2, key: 's', num: '2', icon: 'shape', rail: { order: 20, icon: 'shapes' }, drag: 'create', writes: true, deselects: true,
    down(p, e, I, K) { create(p, K); },
  });
  // A shape drawn by a script: the button also opens the list of the scripts (js/chooser.js).
  Tools.define('computed', {
    order: 9, key: null, icon: 'computed', extra: true, drag: 'create', writes: true, deselects: true, chooser: () => 'script',
    rail: { order: 90, svg: () => Icons.computed, popup: true, press(button, choose) { choose(); window.Chooser?.flyout('script', button); } },
    down(p, e, I, K) { create(p, K, { computed: true }); },
  });
  // A click on a shape adds a child below it, joined by a line; elsewhere a shape, as with the Shape tool.
  Tools.define('diagram', {
    order: 8, key: 'd', num: '8', icon: 'diagram', extra: true, drag: 'create', writes: true,
    down(p, e, I, K) {
      const o = K.objAt(e.target);
      if (!o) create(p, K, { diagram: true });
      else if (o.type !== 'line') App.diagramChild(o);
      else Tools.get(Tools.HOME).down(p, e, I, K);
    },
  });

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
  App.diagramChild = diagramChild; // also «Add Connected Shape» of the context menu
})();
