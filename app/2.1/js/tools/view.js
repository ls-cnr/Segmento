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

/* Segmento — the tools that do not change the drawing (js/tools/tools.js): Zoom, Hand, Action browse. */
(function () {
  'use strict';
  Tools.define('zoom', {
    order: 13, key: 'z', icon: 'zoom', extra: true, style: null,
    first(p, e, I) { App.setZoom(I.alternate ? App.zoom / 1.5 : App.zoom * 1.5, { cx: e.clientX, cy: e.clientY }); return true; },
  });
  Tools.define('hand', {
    order: 14, key: null, icon: 'hand', extra: true, hint: 'Space', style: null,
    first(p, e, I, K) {
      const sc = document.querySelector('#scroller');
      K.start({ kind: 'pan', sx: e.clientX, sy: e.clientY, sl: sc.scrollLeft, st: sc.scrollTop });
      document.body.classList.add('panning');
      return true;
    },
  });
  Tools.define('browse', {
    order: 15, key: 'b', icon: 'browse', extra: true, style: null,
    down(p, e, I, K) { const o = K.objAt(e.target); if (o) runAction(o); },
  });

  function runAction(o) {
    const a = o.action;
    if (!a || a.type === 'none') return;
    if (a.type === 'url' && a.url) window.open(a.url, '_blank', 'noopener');
    if (a.type === 'canvas') { const i = App.doc.canvases.findIndex(c => c.id === a.canvas); if (i >= 0) App.switchCanvas(i); } // by id: renaming keeps the link
    if (a.type === 'next') App.switchCanvas(Math.min(App.ci + 1, App.doc.canvases.length - 1));
    if (a.type === 'prev') App.switchCanvas(Math.max(App.ci - 1, 0));
    if (a.type === 'layer') { App.doc.canvases.forEach(c => c.layers.forEach(l => { if (l.id === a.layer) l.visible = !l.visible; })); App.changed(); }
  }
  App.runAction = runAction;
})();
