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

/* Segmento — the factory of the objects (phase F4): the one place that says what every new shape, text and line has (its
 * id, its type, the fields that must be there, the default style). The tools, the importers and the scripts ask here.
 *
 *   Objects.shape(props, style)   a shape; style: the one it starts from, by default the application's
 *   Objects.text(props, style)    a text without a box
 *   Objects.line(props, style)    a line; from, to: the ids of the objects it joins
 *
 * The style given is copied, never shared; {} is no style (an importer that reads its own). props win over everything.
 * App.makeShape and App.makeLine use the styles of the document. */
(function () {
  'use strict';
  const M = window.Model;
  function make(style, fields, props) {
    const o = M.clone(style); delete o.id;
    return Object.assign(o, { id: M.uid() }, fields, props);
  }
  window.Objects = {
    shape: (props, style = M.defaultShapeStyle()) => make(style, { type: 'shape', x: 0, y: 0, w: 100, h: 60, text: '', rotation: 0 }, props),
    text: (props, style = M.defaultTextStyle()) => make(style, { type: 'shape', shape: 'Rectangle', isText: true, x: 0, y: 0, w: 60, h: 20, text: '', rotation: 0 }, props),
    line: (props, style = M.defaultLineStyle()) => make(style, { type: 'line', points: [], from: null, to: null }, props),
  };
})();
