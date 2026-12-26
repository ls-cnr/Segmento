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

/* Segmento — the Line tool and the Magnet (js/tools/tools.js). The drag goes on in js/interact/create.js (newline). */
(function () {
  'use strict';
  const M = window.Model;
  // The shape, the line or the magnet a line would join to, lit under the pointer.
  function hover(p, e, I, K) {
    const m = App.magnetAt(p), t = m ? App.find(m.id) : K.shapeAtPoint(e);
    const id = t ? t.id : App.lineNear(p)?.id || null, hm = m ? { id: m.id, magnet: m.magnet } : null;
    if (id !== App.hoverTarget || JSON.stringify(hm) !== JSON.stringify(App.hoverMagnet)) { App.hoverTarget = id; App.hoverMagnet = hm; App.renderOverlay(); }
  }
  Tools.define('line', {
    order: 3, key: 'c', num: '3', icon: 'line', rail: { order: 30, svg: () => Icons.arrowLine }, style: 'line', drag: 'newline', writes: true, deselects: true, magnets: true,
    inspector: { opens: ['path'] },
    down(p, e, I, K) {
      // a magnet near the pointer wins (shapes and lines); inside a shape without one, the line starts at its centre
      const m = App.magnetAt(p), src = m ? App.find(m.id) : K.shapeAtPoint(e);
      const start = m ? { x: m.p.x, y: m.p.y } : src ? M.center(src) : K.snapPt(p);
      K.start({ kind: 'newline', from: src && src.id, fromMagnet: m ? m.magnet : null, start, end: p, moved: false });
    },
    hover,
  });
  Tools.define('magnet', { order: 12, key: 'm', icon: 'magnet', extra: true, magnets: true, hover, down: (...a) => Tools.get(Tools.HOME).down(...a) });
})();
