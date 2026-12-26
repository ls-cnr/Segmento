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

/* Segmento — moving an image inside its shape («Sposta immagine»).
 * A shape with an image at natural size or tiled can show only a part of it: the image keeps an offset (image.ox,
 * image.oy, in points, of the image's centre from the shape's centre; for a tile, the start of the pattern).
 * The mode is for one shape: the overlay shows the whole image dashed and dragging inside the shape moves it.
 * It ends with Esc, with the command again, or when the selection changes. */
(function () {
  const App = window.App, M = window.Model, tr = (k, p) => I18n.t(k, p);
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // a shape whose image can move: one image at natural size or tiled
  const movable = (o) => !!(o && o.type !== 'line' && o.image && o.image.src && o.image.nw && ['natural', 'tile'].includes(o.image.placement));

  Object.assign(App, {
    imagePan: null,
    imagePanTarget() {
      const o = this.imagePan && this.selection.length === 1 && this.selection[0] === this.imagePan ? this.find(this.imagePan) : null;
      return movable(o) && !this.isLocked(o) ? o : null;
    },
    toggleImagePan(on) {
      const o = this.selection.length === 1 ? this.find(this.selection[0]) : null;
      const next = on === undefined ? !this.imagePan : on;
      this.imagePan = next && movable(o) && !this.isLocked(o) ? o.id : null;
      this.renderOverlay();
      this.listeners.forEach(fn => fn({ selection: true }));
      window.CommandBar?.render();
    },
    // The dashed outline of the whole image and the surface that takes the drag (drawn over the shape's handles).
    imagePanOverlay() {
      const o = this.imagePanTarget();
      if (!o) { if (this.imagePan && !this.find(this.imagePan)) this.imagePan = null; return ''; }
      const im = o.image, z = this.zoom, k = +im.scale || 1, w = im.nw * k, h = im.nh * k;
      const cx = o.x + o.w / 2, cy = o.y + o.h / 2, ox = +im.ox || 0, oy = +im.oy || 0;
      const xf = o.rotation ? ` transform="rotate(${o.rotation} ${cx} ${cy})"` : '';
      const ix = im.placement === 'tile' ? o.x + ox : cx - w / 2 + ox, iy = im.placement === 'tile' ? o.y + oy : cy - h / 2 + oy;
      return `<g class="image-pan"${xf}>` +
        `<rect x="${ix}" y="${iy}" width="${w}" height="${h}" fill="none" stroke="#7a4dd8" stroke-width="${1 / z}" stroke-dasharray="${4 / z} ${3 / z}" pointer-events="none"/>` +
        `<rect class="handle image-pan-area" data-handle="img-pan" data-id="${o.id}" x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="rgba(122,77,216,.06)" stroke="#7a4dd8" stroke-width="${1.5 / z}" style="cursor:grab"/>` +
        `<text x="${o.x}" y="${o.y - 6 / z}" font-size="${11 / z}" font-family="-apple-system, Helvetica, sans-serif" fill="#7a4dd8" pointer-events="none">${esc(tr('img.panHint'))}</text></g>`;
    },
    imagePanDrag(o, p) {
      if (!movable(o) || this.isLocked(o)) return null;
      this.checkpoint();
      return { kind: 'image-pan', o, p0: p, ox: +o.image.ox || 0, oy: +o.image.oy || 0, moved: false };
    },
  });

  Interact.handler('image-pan', {
    move(d, p) {
      let dx = p.x - d.p0.x, dy = p.y - d.p0.y;
      if (!d.moved && Math.hypot(dx, dy) * App.zoom < 2) return;
      d.moved = true;
      // the drag in the shape's own axes: a rotated (or flipped) shape moves its image along its sides
      const a = -(d.o.rotation || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      let lx = dx * c - dy * s, ly = dx * s + dy * c;
      if (d.o.flipH) lx = -lx; if (d.o.flipV) ly = -ly;
      d.o.image.ox = Math.round((d.ox + lx) * 100) / 100; d.o.image.oy = Math.round((d.oy + ly) * 100) / 100;
      App.render();
    },
    end(d) {
      if (d.moved) App.changed(); else { M.History.undo.pop(); App.renderOverlay(); }
    },
  });

  // the selection changes: the mode ends unless the shape is still the only one selected
  App.listeners.push((ev) => { if (ev && ev.selection && App.imagePan && !(App.selection.length === 1 && App.selection[0] === App.imagePan)) { App.imagePan = null; } });

  Commands.define('image.pan', {
    label: 'img.pan', icon: 'hand', group: 'edit', checked: () => !!App.imagePan,
    applies: (sel) => sel.length === 1 && movable(sel[0]),
    enabled: (sel) => !App.isLocked(sel[0]),
    run: () => App.toggleImagePan(),
  });
  Commands.decorate('image.pan', { order: 12, important: true });
})();
