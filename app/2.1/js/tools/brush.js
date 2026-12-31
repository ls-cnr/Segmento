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

/* Segmento — the Style brush and the Rubber stamp (js/tools/tools.js): the first click takes a style, or an object, the
 * next ones put it down. App.brushStyle and App.stampObj: what was taken, or null. */
(function () {
  'use strict';
  const M = window.Model;
  Tools.define('brush', {
    order: 10, key: 'w', num: '9', icon: 'brush', extra: true, state: { brushStyle: null },
    down(p, e, I, K) {
      const o = K.objAt(e.target);
      if (!o || (App.brushStyle && App.isLocked(o))) return;
      if (!App.brushStyle) { App.brushStyle = App.styleOf(o); App.notify({ tool: true }); return; }
      App.edit(() => App.applyStyle(o, App.brushStyle));
    },
  });
  Tools.define('stamp', {
    order: 11, key: 'r', num: '0', icon: 'stamp', extra: true, writes: true, state: { stampObj: null },
    down(p, e, I, K) {
      const o = K.objAt(e.target);
      if (o && !App.stampObj) { App.stampObj = M.clone(o); App.notify({ tool: true }); return; }
      if (App.stampObj) App.edit(() => {
        const [c] = App.cloneObjects([App.stampObj], 0);
        if (c.type === 'line') { const dx = p.x - c.points[0].x, dy = p.y - c.points[0].y; c.points.forEach(q => { q.x += dx; q.y += dy; }); }
        else { c.x = p.x - c.w / 2; c.y = p.y - c.h / 2; }
        App.addObject(c); App.selection = [c.id];
      });
    },
  });
})();
