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

/* Segmento — the Text tool (js/tools/tools.js): a click on an object edits its text, elsewhere makes a new text. */
(function () {
  'use strict';
  Tools.define('text', {
    order: 4, key: 't', num: '4', icon: 'text', rail: { order: 60, icon: 'title' }, style: 'text', drag: 'create', writes: true, deselects: true,
    inspector: { opens: ['text'] },
    down(p, e, I, K) {
      // beginTextEdit re-renders the clicked SVG node; in WebKit the following mousedown then reaches a
      // detached node and its default action moves focus to <body>, closing the editor. Cancel it here.
      e.preventDefault();
      const o = K.objAt(e.target);
      if (o) { App.select(o.id); App.beginTextEdit(o); App.toolDone(); return; }
      const t = App.edit(() => {
        const t = App.addObject(App.makeShape(p.x, p.y - 8, 40, 20, 'text', { isText: true }));
        App.selection = [t.id];
        return t;
      });
      App.beginTextEdit(App.find(t.id));
      App._freshTextId = t.id;
      App.toolDone();
    },
  });
})();
