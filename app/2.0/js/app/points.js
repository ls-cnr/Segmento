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

/* Segmento — the points of a shape (Point editor), magnets and snapping to outlines.
 * Part of the App object (js/app.js): these methods were in js/app.js until the refactoring split it by domain
 * (docs/ANALISI_REFACTORING.md §10, phase C6). Loaded right after js/app.js. */
(function () {
  const App = window.App, M = window.Model, R = window.Render;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const tr = (k, p) => I18n.t(k, p);
  Object.assign(App, {
    /* ----- point editor: the outline of the selected shape becomes editable points ----- */
    // The shape the point editor works on: exactly one unlocked shape selected.
    pointTarget() {
      if (this.selection.length !== 1) return null;
      const o = this.find(this.selection[0]);
      return o && Kinds.can(o, 'pointEdit') ? o : null; // not lines, texts, locked objects or the outline of a custom shape
    },
    togglePointEdit(on = !this.pointEdit) {
      if (on && !this.pointTarget()) on = false;
      if (on && this.guideMode) this.toggleGuideMode(false);
      this.pointEdit = on; this.selVertex = null;
      document.body.classList.toggle('point-edit', on);
      this.renderOverlay();
      this.listeners.forEach(fn => fn({ selection: true }));
      return on;
    },
    // Local (unrotated, unflipped box) ↔ page coordinates of a shape.
    shapeToPage(o, x, y) {
      if (o.flipH) x = o.w - x; if (o.flipV) y = o.h - y;
      const a = (o.rotation || 0) * Math.PI / 180, dx = x - o.w / 2, dy = y - o.h / 2;
      return { x: o.x + o.w / 2 + dx * Math.cos(a) - dy * Math.sin(a), y: o.y + o.h / 2 + dx * Math.sin(a) + dy * Math.cos(a) };
    },
    pageToShape(o, p) {
      const a = -(o.rotation || 0) * Math.PI / 180, dx = p.x - o.x - o.w / 2, dy = p.y - o.y - o.h / 2;
      let x = o.w / 2 + dx * Math.cos(a) - dy * Math.sin(a), y = o.h / 2 + dx * Math.sin(a) + dy * Math.cos(a);
      if (o.flipH) x = o.w - x; if (o.flipV) y = o.h - y;
      return { x, y };
    },
    // Editable points in local pixels: [{ x, y, s }].
    shapePoints(o) { return M.shapeVertices(o).points.map(p => ({ x: p[0] * o.w, y: p[1] * o.h, s: !!p[2] })); },
    // Editable rings of points (local pixels): [{ pts, closed }]. A combined shape has one ring per outline and hole
    // (in the order of o.polygons); any other shape has a single ring.
    pointRings(o) {
      if (o.shape === 'Compound') return (o.polygons || []).flat().map(r => ({ pts: r.map(p => ({ x: p[0] * o.w, y: p[1] * o.h, s: false })), closed: true }));
      return [{ pts: this.shapePoints(o), closed: M.shapeVertices(o).closed }];
    },
    setRingPoints(o, k, pts) {
      if (o.shape !== 'Compound') return this.setShapePoints(o, pts);
      const rings = this.pointRings(o).map(r => r.pts); rings[k] = pts;
      const b = this.refitBox(o, rings.flat());
      let n = 0;
      o.polygons = o.polygons.map(poly => poly.map(() => rings[n++].map(p => [+((p.x - b.mx) / b.w).toFixed(5), +((p.y - b.my) / b.h).toFixed(5)])));
    },
    // Refit the box around local points (pixels) without moving them on the page; returns the old-local origin and size.
    refitBox(o, pts) {
      const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
      const mx = Math.min(...xs), my = Math.min(...ys), w = Math.max(1, Math.max(...xs) - mx), h = Math.max(1, Math.max(...ys) - my);
      // flips mirror the local box: the refitted box must keep the same page position for the mirrored points
      const lx = o.flipH ? o.w - (mx + w) : mx, ly = o.flipV ? o.h - (my + h) : my;
      const a = (o.rotation || 0) * Math.PI / 180, dx = lx + w / 2 - o.w / 2, dy = ly + h / 2 - o.h / 2;
      const cx = o.x + o.w / 2 + dx * Math.cos(a) - dy * Math.sin(a), cy = o.y + o.h / 2 + dx * Math.sin(a) + dy * Math.cos(a);
      o.x = cx - w / 2; o.y = cy - h / 2; o.w = w; o.h = h;
      return { mx, my, w, h };
    },
    // The first edit turns any shape into a Custom outline with the same points (flips are baked in).
    ensureCustom(o) {
      if (o.shape === 'Custom' && !o.flipH && !o.flipV) return;
      const v = M.shapeVertices(o);
      o.points = v.points.map(p => [o.flipH ? 1 - p[0] : p[0], o.flipV ? 1 - p[1] : p[1], p[2] ? 1 : 0]);
      o.closed = v.closed; o.radius = v.radius; o.shape = 'Custom';
      delete o.flipH; delete o.flipV;
    },
    // New local points (pixels, relative to the current box): the box is refitted without moving the other points on the page.
    setShapePoints(o, pts) {
      const { mx, my, w, h } = this.refitBox(o, pts);
      o.points = pts.map(p => [+((p.x - mx) / w).toFixed(5), +((p.y - my) / h).toFixed(5), p.s ? 1 : 0]);
    },
    // Nearest magnet within reach of page point p: { id, magnet (index, or null for the centre), p }.
    magnetAt(p, exclude = []) {
      const reach = 9 / this.zoom; let best = null, bd = reach;
      for (const l of this.canvas().layers) {
        if (l.visible === false) continue;
        for (const o of l.objects) {
          if (exclude.includes(o.id) || (o.type !== 'line' && o.allowConnections === false)) continue;
          const c = M.magnetCenter(o, this.find), dc = Math.hypot(c.x - p.x, c.y - p.y);
          if (dc < bd) { bd = dc; best = { id: o.id, magnet: null, p: c }; }
          M.magnetPoints(o, this.find).forEach((m, i) => { const d = Math.hypot(m.x - p.x, m.y - p.y); if (d <= bd) { bd = d; best = { id: o.id, magnet: i, p: m }; } });
        }
      }
      return best;
    },
    // Changing a shape's magnets (or its outline) keeps every line attached to it on the new magnet nearest to its old one;
    // with no magnets left the line goes to the centre.
    keepMagnets(o, change) {
      const ends = [];
      this.allObjects().forEach(l => {
        if (l.type !== 'line') return;
        for (const k of ['from', 'to']) {
          const m = l[k + 'Magnet'];
          if (l[k] !== o.id || m == null) continue;
          const p = M.magnetPoints(o, this.find)[m];
          if (p) ends.push({ l, k, p });
        }
      });
      change();
      if (!ends.length) return;
      const pts = M.magnetPoints(o, this.find);
      ends.forEach(({ l, k, p }) => {
        let best = -1, bd = Infinity;
        pts.forEach((q, i) => { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = i; } });
        if (best < 0) delete l[k + 'Magnet']; else l[k + 'Magnet'] = best;
      });
    },
    // Option on a line point: the nearest shape outline or line within reach, as a free position (no attachment).
    outlineSnap(p, exclude = []) {
      const reach = 12 / this.zoom; let best = null;
      for (const l of this.canvas().layers) {
        if (l.visible === false) continue;
        for (const o of l.objects) {
          if (exclude.includes(o.id)) continue;
          const n = M.nearestOnOutline(o, p, this.find);
          if (n && n.d < reach && (!best || n.d < best.d)) best = { id: o.id, p: n.p, d: n.d };
        }
      }
      return best;
    },
    // Shift: p constrained to a straight direction (0°, 45°, 90°…) from origin. Returns the point and the unit direction.
    constrainFrom(origin, p) {
      const a = Math.round(Math.atan2(p.y - origin.y, p.x - origin.x) / (Math.PI / 4)) * (Math.PI / 4);
      let ux = Math.cos(a), uy = Math.sin(a);
      if (Math.abs(ux) < 1e-9) ux = 0; if (Math.abs(uy) < 1e-9) uy = 0;
      const len = (p.x - origin.x) * ux + (p.y - origin.y) * uy;
      return { q: { x: origin.x + ux * len, y: origin.y + uy * len }, u: { x: ux, y: uy } };
    },
    // Shift+Option: where the constrained direction from origin crosses a shape outline or a line, nearest to the
    // pointer p (within reach along the direction). A free point: nothing is attached.
    rayOutlineSnap(origin, u, p, exclude = []) {
      const reach = 12 / this.zoom, tp = (p.x - origin.x) * u.x + (p.y - origin.y) * u.y; let best = null;
      for (const l of this.canvas().layers) {
        if (l.visible === false) continue;
        for (const o of l.objects) {
          if (exclude.includes(o.id)) continue;
          const pts = M.pagePolyline(o, this.find);
          for (let i = 1; i < pts.length; i++) {
            const a = pts[i - 1], b = pts[i], ex = b.x - a.x, ey = b.y - a.y, den = u.x * ey - u.y * ex;
            if (Math.abs(den) < 1e-9) continue;
            const wx = a.x - origin.x, wy = a.y - origin.y, t = (wx * ey - wy * ex) / den, s = (wx * u.y - wy * u.x) / den;
            if (t <= 1e-6 || s < -1e-9 || s > 1 + 1e-9) continue;
            const d = Math.abs(t - tp);
            if (d < reach && (!best || d < best.d)) best = { id: o.id, p: { x: origin.x + u.x * t, y: origin.y + u.y * t }, d };
          }
        }
      }
      return best;
    },

    // Point on the outline halfway between point i and the next one (follows the curve).
    shapeMidpoint(pts, i, closed = true) { return M.outlineMidpoint(pts, i, closed); },
    removeShapePoint(o = this.pointTarget(), i = this.selVertex && this.selVertex.index, k = (this.selVertex && this.selVertex.ring) || 0) {
      if (!o || i == null) return false;
      const ring = this.pointRings(o)[k]; if (!ring) return false;
      if (ring.pts.length <= 3) { this.selVertex = null; this.renderOverlay(); return true; } // every outline keeps at least three points
      this.checkpoint(); if (o.shape !== 'Compound') this.ensureCustom(o);
      const cur = this.pointRings(o)[k].pts; cur.splice(i, 1); this.setRingPoints(o, k, cur);
      this.selVertex = null; this.changed();
      return true;
    },
    toggleShapePointSmooth(o, i) {
      if (o.shape === 'Compound') return; // the outlines of a combined shape are straight segments
      this.checkpoint(); this.ensureCustom(o);
      const pts = this.shapePoints(o); pts[i].s = !pts[i].s; this.setShapePoints(o, pts);
      this.selVertex = { id: o.id, index: i }; this.changed();
    },
    pointOverlay() {
      const o = this.pointEdit && this.pointTarget(); if (!o) return '';
      const z = this.zoom, sw = 1 / z, hs = 8 / z;
      const d = (M.SHAPES[o.shape] || M.SHAPES.Rectangle)(o.w, o.h, o.radius, o);
      const flip = o.flipH || o.flipV ? `transform="translate(${o.flipH ? o.w : 0} ${o.flipV ? o.h : 0}) scale(${o.flipH ? -1 : 1} ${o.flipV ? -1 : 1})"` : '';
      let s = `<g class="point-outline" transform="translate(${o.x} ${o.y})${o.rotation ? ` rotate(${o.rotation} ${o.w / 2} ${o.h / 2})` : ''}" pointer-events="none"><g ${flip}><path d="${d}" fill="none" stroke="#2f7cf6" stroke-width="${2 * sw}"/></g></g>`;
      const sv = this.selVertex && this.selVertex.id === o.id ? this.selVertex : null;
      this.pointRings(o).forEach(({ pts, closed }, k) => {
      const sel = sv && (sv.ring || 0) === k ? sv.index : -1, rk = `data-ring="${k}"`;
      const segs = closed ? pts.length : pts.length - 1;
      for (let i = 0; i < segs; i++) {
        const m = this.shapeMidpoint(pts, i, closed), q = this.shapeToPage(o, m.x, m.y);
        s += `<circle class="handle vertex-add" data-handle="vmid" ${rk} data-index="${i}" data-id="${o.id}" cx="${q.x}" cy="${q.y}" r="${3.5 / z}" fill="#fff" stroke="#2f7cf6" stroke-width="${sw}" opacity=".75"><title>${tr('shape.addPointHint')}</title></circle>`;
      }
      pts.forEach((p, i) => {
        const q = this.shapeToPage(o, p.x, p.y), on = i === sel, fill = on ? '#ff8a00' : '#2f7cf6', k = on ? 1.3 : 1;
        s += p.s
          ? `<circle class="handle vertex" data-handle="vx" ${rk} data-index="${i}" data-id="${o.id}" data-smooth="1" cx="${q.x}" cy="${q.y}" r="${hs * k / 2}" fill="${fill}" stroke="#fff" stroke-width="${1.5 * sw}"/>`
          : `<rect class="handle vertex" data-handle="vx" ${rk} data-index="${i}" data-id="${o.id}" x="${q.x - hs * k / 2}" y="${q.y - hs * k / 2}" width="${hs * k}" height="${hs * k}" fill="${fill}" stroke="#fff" stroke-width="${1.5 * sw}"/>`;
      });
      });
      return s;
    },
  });
})();
