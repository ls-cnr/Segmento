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

/* Segmento core — which application this is. Another application on the same core says it before loading the core:
 *
 *   window.PRODUCT = { name: 'SegmentoMap', ext: 'ocmap', store: 'segmentomap/' };
 *
 * name   written in the files (.oc, PDF, EPS) as their author program
 * ext    of its documents, without the dot; what is inside is always the .oc format
 * opens  the extensions it opens, its own first
 * store  goes before every key kept in localStorage: two applications of the same site share that storage.
 *        Segmento has none, so its users keep their settings.
 * Its texts: a file loaded after the core's js/locales adds to or replaces those of SegmentoLocales. */
(function () {
  'use strict';
  const p = { name: 'Segmento', ext: 'oc', store: '', ...window.PRODUCT };
  p.opens = p.opens || [...new Set([p.ext, 'oc', 'ogclone'])];
  p.key = (name) => p.store + name;
  p.withoutExt = (file) => { const e = p.opens.find(x => file.toLowerCase().endsWith('.' + x)); return e ? file.slice(0, -e.length - 1) : file; };
  window.Product = Object.freeze(p);
})();
