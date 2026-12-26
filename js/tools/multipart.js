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

/* Segmento — the Multipart tool (js/tools/tools.js): a click on the source shape, then one on each target. What each
 * click does is in js/app/multipart.js. App.mpPick: { src, hub }, or null. */
(function () {
  'use strict';
  Tools.define('multipart', {
    palette: false, rail: { order: 50, svg: () => Icons.multipart }, style: 'line', writes: true, deselects: true, state: { mpPick: null },
    inspector: { title: 'rail.multipart' },
    down(p, e, I, K) { App.multipartPick(K.shapeAtPoint(e)); },
    onKey(e, drag) {
      if (e.key !== 'Escape' || drag) return false;
      e.preventDefault(); App.multipartToolEnd(); return true;
    },
    hints: ({ dragging }) => dragging ? null : [{ text: I18n.t('hint.multipartTool') }, { key: 'Esc', text: I18n.t('hint.finish') }],
  });
})();
